import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import api from '../../api/client';
import { dataProvider, transformHostV3ToAnalyzedHost } from '../services/dataProvider';
import { honeypotServiceV3 } from '../../api/services';

const ROOT = path.resolve(__dirname, '../../');

describe('Dashboard QA D-01..D-10 Frontend Fixes', () => {
  const origWindow = (globalThis as any).window;
  const origSessionStorage = (globalThis as any).sessionStorage;
  const origLocalStorage = (globalThis as any).localStorage;
  const spies: Array<{ mockRestore: () => void }> = [];

  afterEach(() => {
    while (spies.length) spies.pop()?.mockRestore();
    if (origWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = origWindow;
    if (origSessionStorage === undefined) delete (globalThis as any).sessionStorage;
    else (globalThis as any).sessionStorage = origSessionStorage;
    if (origLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = origLocalStorage;
  });

  it('transformHostV3ToAnalyzedHost derives rblStatus LISTED from reputation blocklist labels (D-03)', () => {
    const listedHost = transformHostV3ToAnalyzedHost({
      src_ip: '198.51.100.10',
      first_seen: '2026-12-09T00:00:00Z',
      last_seen: '2026-12-10T00:00:00Z',
      active_days: 2,
      activity_dates: ['2026-12-09', '2026-12-10'],
      total_events: 15,
      total_commands: null,
      unique_sessions: 3,
      threat_score: 85,
      risk_level: 'critical',
      detection_labels: ['SSH Brute Force', 'Reported on AbuseIPDB'],
      geo_country: 'RU',
      geo_city: 'Moscow',
      geo_lat: 55.75,
      geo_lon: 37.61,
      asn_number: 4842,
      asn_org: 'AS4842',
      ip_is_cloud: false,
      ip_is_tor: false,
      ip_is_private: false,
      honeypots_targeted: ['cowrie'],
      last_updated: '2026-12-10T00:00:00Z',
      dns_hostname: null,
    });

    const cleanHost = transformHostV3ToAnalyzedHost({
      src_ip: '203.0.113.20',
      first_seen: '2026-12-10T00:00:00Z',
      last_seen: '2026-12-10T00:00:00Z',
      active_days: 1,
      activity_dates: ['2026-12-10'],
      total_events: 2,
      total_commands: null,
      unique_sessions: 1,
      threat_score: 10,
      risk_level: 'low',
      detection_labels: ['SSH Scan'],
      geo_country: 'US',
      geo_city: 'Austin',
      geo_lat: 30.26,
      geo_lon: -97.74,
      asn_number: 15169,
      asn_org: 'Google LLC',
      ip_is_cloud: true,
      ip_is_tor: false,
      ip_is_private: false,
      honeypots_targeted: ['cowrie'],
      last_updated: '2026-12-10T00:00:00Z',
      dns_hostname: null,
    });

    expect(listedHost.rblStatus).toBe('LISTED');
    expect(listedHost.isBlacklisted).toBe(true);
    expect(cleanHost.rblStatus).toBe('CLEAN');
    expect(cleanHost.isBlacklisted).toBe(false);
  });

  it('dataProvider propagates errors when throwOnError is true instead of returning fake empty data (D-10)', async () => {
    (globalThis as any).window = { location: { search: '', pathname: '/dashboard' } };
    (globalThis as any).sessionStorage = { getItem: () => null };
    (globalThis as any).localStorage = { getItem: () => null };

    const getSpy = spyOn(api, 'get').mockRejectedValue(new Error('503 Upstream Error'));
    spies.push(getSpy);

    await expect(dataProvider.getHosts(undefined, { throwOnError: true })).rejects.toThrow('503 Upstream Error');
    await expect(dataProvider.getStats(undefined, { throwOnError: true })).rejects.toThrow('503 Upstream Error');
    await expect(dataProvider.getActivityTimeline(undefined, { throwOnError: true })).rejects.toThrow('503 Upstream Error');
    await expect(dataProvider.getAttackEvents(undefined, { throwOnError: true })).rejects.toThrow('503 Upstream Error');

    // Backward-compatible default remains non-throwing for callers expecting empty fallback
    await expect(dataProvider.getHosts()).resolves.toEqual([]);
  });

  it('honeypotServiceV3.getStats forwards start_time query params for 24h window consistency (D-02, D-04)', async () => {
    const getSpy = spyOn(api, 'get').mockResolvedValue({
      data: { total_hosts: 120, total_events: 540, hosts_by_risk: [], top_countries: [] },
    } as any);
    spies.push(getSpy);

    await honeypotServiceV3.getStats({ start_time: '2026-12-09T12:00:00.000Z' });
    expect(getSpy).toHaveBeenCalledWith(expect.any(String), {
      params: { start_time: '2026-12-09T12:00:00.000Z' },
    });
  });

  it('DashboardPage eliminates wasted metrics/limit=6 call, avoids fake high fallback, converts UTC buckets, excludes Unknown ASN, and handles errors cleanly (D-01..D-10)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/pages/DashboardPage.tsx'), 'utf8');
    const bannerSrc = fs.readFileSync(path.join(ROOT, 'src/components/dashboard/PlanUsageBanner.tsx'), 'utf8');

    // D-09: No unused getDashboardMetrics() call
    expect(src).not.toContain('getDashboardMetrics');
    // D-01: Never map total_events into high, include activityTimeline in useMemo deps, unstacked Areas
    expect(src).not.toContain('b.high ?? (b.total_events > 0 ? b.total_events : 0)');
    expect(src).toContain('[safeEvents, activityTimeline]');
    expect(src).not.toContain('stackId="1"');
    // D-02 & D-03: Real totals come from stats (not events.length or 100 hosts)
    expect(src).toContain('stats.total_events');
    expect(src).toContain('stats.total_hosts');
    expect(src).toContain('stats?.hosts_by_risk');
    // D-04: Explicit 24h start_time aligned across stats, events, and timeline
    expect(src).toContain('start_time: windowStartIso');
    // D-05: UTC-aware parser instead of b.time.slice(11, 16)
    expect(src).not.toContain('b.time.slice(11, 16)');
    expect(src).toContain('parseUtcTimestamp');
    // D-06: Honeypot count never falls back to results.length, PlanUsageBanner trusts serverUsage when loaded
    expect(src).not.toContain('list.size > 0 ? list.size : results.length');
    expect(bannerSrc).toContain('serverUsage !== null ? serverUsage.used : honeypotCount');
    // D-07: Intel 24h & freshness indicators
    expect(src).toContain('computeFeedFreshness');
    // D-08: Unknown ASN never used to dominate Top ASNs
    expect(src).toContain('normalizeAsnLabel');
    expect(src).not.toContain(": 'Unknown ASN'");
    // D-10: Per-feed error tracking + UI alert instead of silent "no data"
    expect(src).toContain('Promise.allSettled');
    expect(src).toContain('Partial telemetry failure');
    expect(src).toContain('Unable to load threat timeline');
    // Latency: core telemetry clears loading before external CVE/news settle
    expect(src).toContain('Promise.allSettled([statsPromise, hostsPromise, eventsPromise, timelinePromise])');
  });

  it('billingService.getUsage deduplicates concurrent callers and uses short TTL cache until invalidated', async () => {
    const { billingService, invalidateBillingUsageCache } = await import('../../api/services/billingService');
    invalidateBillingUsageCache();

    let resolveGet!: (v: any) => void;
    const getSpy = spyOn(api, 'get').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveGet = resolve;
        }) as any,
    );
    spies.push(getSpy);

    const p1 = billingService.getUsage();
    const p2 = billingService.getUsage();
    expect(getSpy).toHaveBeenCalledTimes(1);

    resolveGet({ data: { plan: { id: 'pro', label: 'Pro', status: 'active', active: true } } });
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.plan?.id).toBe('pro');
    expect(r2.plan?.id).toBe('pro');

    // Subsequent call within TTL reuses cached response
    const r3 = await billingService.getUsage();
    expect(r3.plan?.id).toBe('pro');
    expect(getSpy).toHaveBeenCalledTimes(1);

    invalidateBillingUsageCache();
  });
});
