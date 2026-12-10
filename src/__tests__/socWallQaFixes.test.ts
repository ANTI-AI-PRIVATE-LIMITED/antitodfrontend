import { describe, expect, it } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeCountryCode, projectLonLatToPercent, resolveCountryCoords, resolveCountryPlotPosition } from '../utils/geoCountries';
import { classifyIntelCriticality } from '../../components/views/BigScreenView';

const ROOT = path.resolve(__dirname, '../../');

describe('SOC Wall QA W-01..W-10 Frontend Fixes', () => {
  it('resolveCountryCoords maps both ISO codes and full country names globally (W-06)', () => {
    expect(normalizeCountryCode('United States')).toBe('US');
    expect(normalizeCountryCode('Russia')).toBe('RU');
    expect(normalizeCountryCode('uk')).toBe('GB');

    expect(resolveCountryCoords('United States')).toEqual([-95.7, 37.0]);
    expect(resolveCountryCoords('Singapore')).toEqual([103.8, 1.4]);
    expect(resolveCountryCoords('ZA')).toEqual([22.9, -30.5]);
    expect(resolveCountryCoords('UnknownPlaceXYZ')).toBeNull();
  });

  it('classifyIntelCriticality avoids false CRITICAL tags on non-incident defense/infrastructure articles (W-07)', () => {
    expect(
      classifyIntelCriticality({
        title: 'Critical Infrastructure Resilience & Ransomware Prevention Guide 2026',
        description: 'Best practices and backup strategies for protecting healthcare systems.',
        category: 'General',
      } as any),
    ).toBe('INFO');

    expect(
      classifyIntelCriticality({
        title: 'Zero-day exploit actively exploited in the wild against edge routers',
        description: 'CISA added CVE-2026-9999 (CVSS 9.8) after active exploitation.',
        category: 'Vulnerability',
      } as any),
    ).toBe('CRITICAL');

    expect(
      classifyIntelCriticality({
        title: 'LockBit ransomware attack hits regional logistics firm',
        description: 'Operators claim data exfiltration and extortion.',
        category: 'Ransomware',
      } as any),
    ).toBe('CRITICAL');
  });

  it('AttackMapView eliminates fake random timestamps/IPs/target offsets and hardcoded COLLECTION HQ (W-01, W-05, W-09, W-10)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'components/views/AttackMapView.tsx'), 'utf8');
    const globeSrc = fs.readFileSync(path.join(ROOT, 'components/views/ThreeGlobeView.tsx'), 'utf8');
    const pageSrc = fs.readFileSync(path.join(ROOT, 'src/pages/AttackMapPage.tsx'), 'utf8');

    expect(src).not.toContain('sort(() => Math.random() - 0.5)');
    expect(src).not.toContain('(Math.random() * 360) - 180');
    expect(src).not.toContain("timestamp: new Date().toLocaleTimeString()");
    expect(src).not.toContain("'COLLECTION HQ'");
    expect(src).toContain('sensorTargets');
    expect(src).toContain('honeypotEvents');
    expect(src).toContain("document.visibilityState === 'hidden'");
    expect(src).toContain('Simulated Demo Telemetry');
    expect(src).toContain('No Honeypot Telemetry Yet');

    expect(globeSrc).not.toContain('<div><strong>Target:</strong> Collection HQ</div>');
    expect(globeSrc).toContain('arc.targetLabel');

    expect(pageSrc).toContain('threatMapData?.targets?.[0]');
    expect(pageSrc).toContain('DEMO SENSOR HUB (US-EAST)');
  });

  it('LiveThreatFeed ingests real customer honeypotEvents and fixes timer thrash (W-03, W-08, W-09, W-10)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'components/widgets/LiveThreatFeed.tsx'), 'utf8');

    expect(src).toContain('honeypotEvents');
    expect(src).toContain("type: 'HONEYPOT'");
    expect(src).toContain("timeZoneName: 'short'");
    expect(src).not.toContain('[fullQueue, isPaused, stream.length]');
    expect(src).toContain('[fullQueue, isPaused]');
    expect(src).toContain('No live attacks or intel events yet');
  });

  it('BigScreenView isolates 1s clock, reads full /v3/stats counts, exposes missing feeds, and wires live events (W-02, W-04, W-08, W-09)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'components/views/BigScreenView.tsx'), 'utf8');

    expect(src).toContain('const SocWallClock');
    expect(src).toContain('dataProvider.getStats');
    expect(src).toContain('dataProvider.getAttackEvents');
    expect(src).toContain('honeypotServiceV3.getThreatMap');
    expect(src).toContain('degradedFeeds');
    expect(src).toContain('classifyIntelCriticality');
    expect(src).toContain('Critical Hosts');
    expect(src).toContain('High-Risk Hosts');
    expect(src).toContain("timeZoneName: 'short'");
    expect(src).toContain('sortedLiveEvents');
    expect(src).toContain("'0 (Offline)'");
  });

  it('calibrates /threat-map 2D coordinates, HQ target, origin count, timezone, and ViewRouter SSLBL prop', () => {
    const usPlot = resolveCountryPlotPosition('US');
    const inPlot = resolveCountryPlotPosition('IN');
    const frPlot = resolveCountryPlotPosition('FR');
    const usEastHq = projectLonLatToPercent(-77.4, 39.0);

    expect(usPlot?.layout).toEqual({ left: 21.7, top: 33.6 });
    expect(inPlot?.layout).toEqual({ left: 71.5, top: 43.6 });
    expect(frPlot?.layout).toEqual({ left: 48.2, top: 31.1 });
    expect(usEastHq.left).toBeLessThan(30);
    expect(usEastHq.top).toBeLessThan(40);

    const mapPageSrc = fs.readFileSync(path.join(ROOT, 'src/pages/AttackMapPage.tsx'), 'utf8');
    const viewRouterSrc = fs.readFileSync(path.join(ROOT, 'src/components/ViewRouter.tsx'), 'utf8');
    const feedSrc = fs.readFileSync(path.join(ROOT, 'components/widgets/LiveThreatFeed.tsx'), 'utf8');

    expect(mapPageSrc).toContain('resolvedHqTarget.layout');
    expect(mapPageSrc).not.toContain('at-map-route route-one');
    expect(mapPageSrc).toContain('Object.keys(countryCounts).length');
    expect(mapPageSrc).toContain("timeZoneName: 'short'");
    expect(viewRouterSrc).toContain('sslBlItems={sslBlItems}');
    expect(feedSrc).toContain('fullQueue.slice(nextOffset, nextOffset + 12)');
  });
});
