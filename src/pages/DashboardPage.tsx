import { useEffect, useState, useMemo, useCallback } from 'react';

import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  Database,
  Globe2,
  Hash,
  Network,
  Radio,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Target,
  Users,
} from 'lucide-react';

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import type {
  AnalyzedHost,
  CveFeedItem,
  ThreatNewsItem,
} from '../../types';

import { dataProvider } from '../services/dataProvider';
import type { ActivityTimelineV3Response, LogEventV2, StatsV3 } from '../../api/services';
import { isPublicDemo } from '../utils/demoMode';
import EmptyState from '../components/common/EmptyState';
import PageHeader from '../components/layout/PageHeader';
import PlanUsageBanner from '../components/dashboard/PlanUsageBanner';
import { billingService } from '../../api/services/billingService';
import { agentService } from '../../api/services/agentService';

interface DashboardProps {
  onNavigate: (id: string) => void;
  results: AnalyzedHost[];
  newsItems: ThreatNewsItem[];
  cveFeedItems: CveFeedItem[];
}

type SeverityBucket =
  | 'critical'
  | 'high'
  | 'medium'
  | 'low';

interface TimelineBucket {
  hour: string;
  critical: number;
  high: number;
  medium: number;
  low: number;
}

const numberFormatter =
  new Intl.NumberFormat('en-US');

function hourKey(date: Date): string {
  return `${String(date.getHours()).padStart(
    2,
    '0',
  )}:00`;
}

function parseUtcTimestamp(value: string | number | undefined | null): Date | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  // ClickHouse DateTime/DateTime64 strings without timezone ("YYYY-MM-DD HH:MM:SS") are UTC.
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
  const normalized = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(trimmed) && !hasZone
    ? `${trimmed.replace(' ', 'T')}Z`
    : trimmed;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizeAsnLabel(raw?: string | number | null): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === 'unknown' || lower === 'unknown asn' || lower === 'n/a' || trimmed === '0') {
    return null;
  }
  return trimmed;
}

const FRESHNESS_STALE_MS = 48 * 60 * 60 * 1000;

function computeFeedFreshness(timestamps: number[]) {
  const valid = timestamps.filter((ts) => Number.isFinite(ts) && ts > 0);
  if (valid.length === 0) {
    return { new24h: 0, latestTs: null as number | null, isStale: false, label: 'No records' };
  }
  const now = Date.now();
  const cutoff24h = now - 24 * 60 * 60 * 1000;
  const new24h = valid.filter((ts) => ts >= cutoff24h).length;
  const latestTs = Math.max(...valid);
  const ageMs = Math.max(0, now - latestTs);
  const isStale = ageMs > FRESHNESS_STALE_MS;
  const label = isStale
    ? `Stale · ${new Date(latestTs).toLocaleDateString('en-US', { month: 'short', day: '2-digit' })}`
    : `Updated ${formatRelativeTime(new Date(latestTs).toISOString())}`;
  return { new24h, latestTs, isStale, label };
}

function formatDateTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatRelativeTime(value: string): string {
  const timestamp = new Date(value).getTime();

  if (Number.isNaN(timestamp)) {
    return '—';
  }

  const seconds = Math.max(
    0,
    Math.floor(
      (Date.now() - timestamp) / 1000,
    ),
  );

  if (seconds < 60) {
    return `${seconds}s ago`;
  }

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `${minutes}m ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours}h ago`;
  }

  return `${Math.floor(hours / 24)}d ago`;
}

function eventSeverityFromScore(
  score: number,
): SeverityBucket {
  if (score >= 80) {
    return 'critical';
  }

  if (score >= 50) {
    return 'high';
  }

  if (score >= 20) {
    return 'medium';
  }

  return 'low';
}

function eventSeverityFromEvent(
  event: Pick<LogEventV2, 'risk_level' | 'threat' | 'severity' | 'threat_score'>,
): SeverityBucket {
  const raw = String(
    event.risk_level ??
    event.threat?.risk_level ??
    event.severity ??
    '',
  )
    .trim()
    .toLowerCase();

  if (
    raw === 'critical' ||
    raw === 'high' ||
    raw === 'medium' ||
    raw === 'low'
  ) {
    return raw;
  }

  return eventSeverityFromScore(
    event.threat_score ??
    event.threat?.threat_score ??
    0,
  );
}

function prettyEventType(
  eventType: string,
): string {
  return eventType
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase(),
    );
}

function getEventId(
  event: {
    event_id: string;
    id?: string;
  },
  index: number,
): string {
  return (
    event.event_id ||
    event.id ||
    `event-${index}`
  );
}

export default function DashboardPage({
  onNavigate
}: Omit<DashboardProps, 'results' | 'newsItems' | 'cveFeedItems'>) {
  const [results, setResults] = useState<AnalyzedHost[]>([]);
  const [newsItems, setNewsItems] = useState<ThreatNewsItem[]>([]);
  const [cveFeedItems, setCveFeedItems] = useState<CveFeedItem[]>([]);
  const [stats, setStats] = useState<StatsV3 | null>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [activityTimeline, setActivityTimeline] = useState<ActivityTimelineV3Response | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [serverHoneypotCount, setServerHoneypotCount] = useState<number | null>(null);
  const [inventoryStatus, setInventoryStatus] = useState<'loading' | 'connected' | 'empty' | 'unavailable'>('loading');
  const [feedErrors, setFeedErrors] = useState<{
    stats: boolean;
    hosts: boolean;
    news: boolean;
    cves: boolean;
    events: boolean;
    timeline: boolean;
  }>({
    stats: false,
    hosts: false,
    news: false,
    cves: false,
    events: false,
    timeline: false,
  });
  const hasConnectedServers = inventoryStatus === 'connected';

  useEffect(() => {
    if (isPublicDemo()) return;
    let mounted = true;

    void Promise.allSettled([billingService.getUsage(), agentService.getServersOverview()])
      .then(([billing, overview]) => {
        if (!mounted) return;
        const usage = billing.status === 'fulfilled' ? billing.value : null;
        const count = usage?.usage?.honeypots?.used ?? usage?.usage?.servers?.used;
        const servers = overview.status === 'fulfilled' ? overview.value?.servers : undefined;

        if (typeof count === 'number') {
          setServerHoneypotCount(count);
        } else if (Array.isArray(servers)) {
          setServerHoneypotCount(servers.length);
        }

        if (usage?.platform || (typeof count === 'number' && count > 0) || (servers?.length ?? 0) > 0) {
          setInventoryStatus('connected');
        } else if (count === 0 && Array.isArray(servers)) {
          setInventoryStatus('empty');
        } else {
          setInventoryStatus('unavailable');
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  const fetchDashboardData = useCallback(async (isRefresh = false) => {
    if (!isRefresh) setIsLoading(true);
    // Quantize the 24h boundary to the minute on initial loads so the backend responseCache hits across route returns.
    const anchorMs = isRefresh ? Date.now() : Math.floor(Date.now() / 60_000) * 60_000;
    const windowStartIso = new Date(anchorMs - 24 * 60 * 60 * 1000).toISOString();

    const statsPromise = dataProvider.getStats({ start_time: windowStartIso }, { throwOnError: true });
    const hostsPromise = dataProvider.getHosts({ sort_by: 'threat_score', sort_order: 'desc', limit: 100 }, { throwOnError: true });
    const eventsPromise = dataProvider.getAttackEvents({ start_time: windowStartIso, limit: 50 }, { throwOnError: true });
    const timelinePromise = dataProvider.getActivityTimeline({ granularity: 'hour', start_time: windowStartIso }, { throwOnError: true });
    const newsPromise = dataProvider.getNews({ throwOnError: true });
    const cvesPromise = dataProvider.getCveFeeds({ throwOnError: true });

    // Stream each section onto the dashboard as soon as its own response resolves instead of blocking on NVD/RSS.
    statsPromise.then(
      (v) => {
        setStats(v);
        setFeedErrors((prev) => ({ ...prev, stats: false }));
      },
      () => {
        setStats(null);
        setFeedErrors((prev) => ({ ...prev, stats: true }));
      },
    );
    hostsPromise.then(
      (v) => {
        setResults(v || []);
        setFeedErrors((prev) => ({ ...prev, hosts: false }));
      },
      () => {
        setResults([]);
        setFeedErrors((prev) => ({ ...prev, hosts: true }));
      },
    );
    eventsPromise.then(
      (v) => {
        setEvents(v || []);
        setFeedErrors((prev) => ({ ...prev, events: false }));
      },
      () => {
        setEvents([]);
        setFeedErrors((prev) => ({ ...prev, events: true }));
      },
    );
    timelinePromise.then(
      (v) => {
        setActivityTimeline(v || null);
        setFeedErrors((prev) => ({ ...prev, timeline: false }));
      },
      () => {
        setActivityTimeline(null);
        setFeedErrors((prev) => ({ ...prev, timeline: true }));
      },
    );
    newsPromise.then(
      (v) => {
        setNewsItems(v || []);
        setFeedErrors((prev) => ({ ...prev, news: false }));
      },
      () => {
        setNewsItems([]);
        setFeedErrors((prev) => ({ ...prev, news: true }));
      },
    );
    cvesPromise.then(
      (v) => {
        setCveFeedItems(v || []);
        setFeedErrors((prev) => ({ ...prev, cves: false }));
      },
      () => {
        setCveFeedItems([]);
        setFeedErrors((prev) => ({ ...prev, cves: true }));
      },
    );

    try {
      // Clear initial loading state as soon as the core ClickHouse telemetry calls complete (without waiting on NVD/RSS).
      await Promise.allSettled([statsPromise, hostsPromise, eventsPromise, timelinePromise]);
      if (!isRefresh) setIsLoading(false);

      const [statsRes, hostsRes, newsRes, cvesRes, eventsRes, timelineRes] = await Promise.allSettled([
        statsPromise,
        hostsPromise,
        newsPromise,
        cvesPromise,
        eventsPromise,
        timelinePromise,
      ]);

      setFeedErrors({
        stats: statsRes.status === 'rejected',
        hosts: hostsRes.status === 'rejected',
        news: newsRes.status === 'rejected',
        cves: cvesRes.status === 'rejected',
        events: eventsRes.status === 'rejected',
        timeline: timelineRes.status === 'rejected',
      });
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboardData();
  }, [fetchDashboardData]);

  const isLoadingEvents = isLoading;
  const refresh = () => fetchDashboardData(true);

  const safeEvents = events ?? [];

  const hostMetrics = useMemo(() => {
    const riskBuckets = stats?.hosts_by_risk ?? [];
    const hasStatsRisk = Boolean(stats && !feedErrors.stats && (riskBuckets.length > 0 || stats.total_hosts === 0));

    if (hasStatsRisk && stats) {
      const findRisk = (level: string) =>
        riskBuckets.find((r) => String(r.risk_level || '').toLowerCase() === level)?.count ?? 0;
      const blacklistedFallback = results.filter(
        (host) => host.rblStatus === 'LISTED' || host.isBlacklisted,
      ).length;
      const countriesFallback = new Set(
        results.map((host) => host.country).filter(Boolean),
      ).size;

      return {
        critical: findRisk('critical'),
        high: findRisk('high'),
        medium: findRisk('medium'),
        low: findRisk('low'),
        blacklisted: typeof stats.blacklisted_hosts === 'number' ? stats.blacklisted_hosts : blacklistedFallback,
        countries: typeof stats.total_countries === 'number' ? stats.total_countries : countriesFallback,
      };
    }

    const critical = results.filter((host) => host.riskLevel === 'CRITICAL').length;
    const high = results.filter((host) => host.riskLevel === 'HIGH').length;
    const medium = results.filter((host) => host.riskLevel === 'MEDIUM').length;
    const low = results.filter((host) => host.riskLevel === 'LOW').length;
    const blacklisted = results.filter((host) => host.rblStatus === 'LISTED' || host.isBlacklisted).length;
    const countries = new Set(results.map((host) => host.country).filter(Boolean)).size;

    return {
      critical,
      high,
      medium,
      low,
      blacklisted,
      countries,
    };
  }, [results, stats, feedErrors.stats]);

  const timeline = useMemo<TimelineBucket[]>(
    () => {
      const buckets = new Map<string, TimelineBucket>();

      for (let index = 23; index >= 0; index -= 1) {
        const date = new Date();
        date.setMinutes(0, 0, 0);
        date.setHours(date.getHours() - index);
        const key = hourKey(date);
        buckets.set(key, {
          hour: key,
          critical: 0,
          high: 0,
          medium: 0,
          low: 0,
        });
      }

      if (activityTimeline?.buckets && activityTimeline.buckets.length > 0) {
        for (const b of activityTimeline.buckets) {
          const parsed = parseUtcTimestamp(b.time);
          if (!parsed) continue;
          const bucket = buckets.get(hourKey(parsed));
          if (!bucket) continue;
          bucket.critical += Number(b.critical ?? 0);
          bucket.high += Number(b.high ?? 0);
          bucket.medium += Number(b.medium ?? 0);
          bucket.low += Number(b.low ?? 0);
        }
        return Array.from(buckets.values());
      }

      for (const event of safeEvents) {
        const date = parseUtcTimestamp(event.timestamp);
        if (!date) continue;
        const bucket = buckets.get(hourKey(date));
        if (!bucket) continue;
        const severity = eventSeverityFromEvent(event);
        bucket[severity] += 1;
      }

      return Array.from(buckets.values());
    },
    [safeEvents, activityTimeline],
  );

  const attackGeo = useMemo(() => {
    const counts =
      safeEvents.reduce<
        Record<string, number>
      >((accumulator, event) => {
        const country =
          event.country ||
          event.geo_country;

        if (!country) {
          return accumulator;
        }

        accumulator[country] =
          (accumulator[country] ?? 0) + 1;

        return accumulator;
      }, {});

    // Older events were stored without geo; fall back to the analysed hosts, which are enriched.
    if (Object.keys(counts).length === 0) {
      for (const h of results) {
        if (h.country) {
          counts[h.country] = (counts[h.country] ?? 0) + 1;
        }
      }
    }

    return Object.entries(counts)
      .sort(
        (a, b) => b[1] - a[1],
      )
      .slice(0, 6);
  }, [safeEvents, results]);

  const { topAsns, totalAsns } = useMemo(() => {
    if (stats && !feedErrors.stats && Array.isArray(stats.top_asns) && stats.top_asns.length > 0) {
      const ranked: Array<[string, number]> = stats.top_asns
        .filter((item) => Boolean(normalizeAsnLabel(item.asn)))
        .slice(0, 5)
        .map((item) => [item.asn, item.count]);
      return {
        topAsns: ranked,
        totalAsns: typeof stats.total_asns === 'number' ? stats.total_asns : ranked.length,
      };
    }

    const hostAsnByIp = new Map<string, string>();
    for (const h of results) {
      const label = normalizeAsnLabel(h.org || h.asn);
      if (label && h.ip) hostAsnByIp.set(h.ip, label);
    }

    const counts: Record<string, number> = {};
    for (const event of safeEvents) {
      const label =
        normalizeAsnLabel(event.asn) ||
        normalizeAsnLabel(event.asn_org) ||
        (event.asn_number ? normalizeAsnLabel(`AS${event.asn_number}`) : null) ||
        (event.src_ip ? hostAsnByIp.get(event.src_ip) ?? null : null);
      if (!label) continue;
      counts[label] = (counts[label] ?? 0) + 1;
    }

    // Fall back to analyzed hosts if events had no inline ASN enrichment.
    if (Object.keys(counts).length === 0) {
      for (const h of results) {
        const label = normalizeAsnLabel(h.org || h.asn);
        if (label) counts[label] = (counts[label] ?? 0) + 1;
      }
    }

    const allEntries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return {
      topAsns: allEntries.slice(0, 5),
      totalAsns: allEntries.length,
    };
  }, [safeEvents, results, stats, feedErrors.stats]);

  const recentCritical = useMemo(() => {
    return [...safeEvents]
      .filter((event) => eventSeverityFromEvent(event) === 'critical')
      .sort(
        (a, b) =>
          (parseUtcTimestamp(b.timestamp)?.getTime() ?? 0) -
          (parseUtcTimestamp(a.timestamp)?.getTime() ?? 0),
      )
      .slice(0, 5);
  }, [safeEvents]);

  const recentHoneypot = useMemo(() => {
    return [...safeEvents]
      .sort(
        (a, b) =>
          (parseUtcTimestamp(b.timestamp)?.getTime() ?? 0) -
          (parseUtcTimestamp(a.timestamp)?.getTime() ?? 0),
      )
      .slice(0, 7);
  }, [safeEvents]);

  const priorityHosts = useMemo(() => {
    return [...results]
      .filter(
        (host) =>
          host.riskLevel ===
          'CRITICAL' ||
          host.riskLevel === 'HIGH',
      )
      .sort(
        (a, b) =>
          b.totalScore -
          a.totalScore,
      )
      .slice(0, 5);
  }, [results]);

  const newsFreshness = useMemo(
    () =>
      computeFeedFreshness(
        newsItems.map((n) => n.timestamp || parseUtcTimestamp(n.published || n.date)?.getTime() || 0),
      ),
    [newsItems],
  );

  const cveFreshness = useMemo(
    () =>
      computeFeedFreshness(
        cveFeedItems.map((c) => parseUtcTimestamp(c.pubDate)?.getTime() || 0),
      ),
    [cveFeedItems],
  );

  const intelCount = newsItems.length + cveFeedItems.length;
  const intelNew24h = newsFreshness.new24h + cveFreshness.new24h;
  const intelIsStale =
    (newsFreshness.latestTs !== null && newsFreshness.isStale) ||
    (cveFreshness.latestTs !== null && cveFreshness.isStale);

  const totalEvents =
    stats && !feedErrors.stats
      ? stats.total_events
      : activityTimeline && !feedErrors.timeline && activityTimeline.total_events > 0
        ? activityTimeline.total_events
        : safeEvents.length;

  const totalHosts =
    stats && !feedErrors.stats
      ? stats.total_hosts
      : results.length;

  const hostsDataUnavailable = feedErrors.hosts && feedErrors.stats;
  const eventsDataUnavailable = feedErrors.events && feedErrors.stats;
  const timelineDataUnavailable = feedErrors.timeline && feedErrors.events;

  const failedFeedLabels = useMemo(() => {
    const labels: string[] = [];
    if (feedErrors.stats) labels.push('Statistics');
    if (feedErrors.hosts) labels.push('Host analysis');
    if (feedErrors.events) labels.push('Telemetry events');
    if (feedErrors.timeline) labels.push('Activity timeline');
    if (feedErrors.news) labels.push('Threat news');
    if (feedErrors.cves) labels.push('CVE feeds');
    return labels;
  }, [feedErrors]);

  const totalHighValue =
    hostMetrics.critical +
    hostMetrics.high;

  const postureTotal = Math.max(
    totalHosts,
    1,
  );

  const criticalPct = Math.round(
    (hostMetrics.critical /
      postureTotal) *
    100,
  );

  const highPct = Math.round(
    (hostMetrics.high /
      postureTotal) *
    100,
  );

  const mediumPct = Math.round(
    (hostMetrics.medium /
      postureTotal) *
    100,
  );

  const lowPct = totalHosts === 0
    ? 0
    : Math.max(
        0,
        100 -
        criticalPct -
        highPct -
        mediumPct,
      );

  const severityCounts = [
    {
      key: 'critical',
      label: 'Critical',
      value: hostMetrics.critical,
      colorClass: 'critical',
    },
    {
      key: 'high',
      label: 'High',
      value: hostMetrics.high,
      colorClass: 'high',
    },
    {
      key: 'medium',
      label: 'Medium',
      value: hostMetrics.medium,
      colorClass: 'medium',
    },
    {
      key: 'low',
      label: 'Low',
      value: hostMetrics.low,
      colorClass: 'low',
    },
  ];

  const distinctDataSources =
    stats && !feedErrors.stats && typeof stats.total_data_sources === 'number'
      ? stats.total_data_sources
      : new Set(
          results
            .map((host) => host.org || host.asn)
            .filter(Boolean),
        ).size;

  const deployedHoneypotCount = useMemo(() => {
    const list = new Set(safeEvents.map((e) => e.honeypot).filter(Boolean));
    if (isPublicDemo()) {
      return Math.max(list.size, 2);
    }
    if (typeof serverHoneypotCount === 'number') {
      return serverHoneypotCount;
    }
    return list.size;
  }, [safeEvents, serverHoneypotCount]);

  const noHoneypotData = !isPublicDemo() && !hasConnectedServers && deployedHoneypotCount === 0 && !hostsDataUnavailable && !eventsDataUnavailable;
  const showHoneypotSkeleton = noHoneypotData && (isLoading || inventoryStatus === 'loading');
  const showHoneypotOnboarding = noHoneypotData && !showHoneypotSkeleton && inventoryStatus === 'empty';

  return (
    <div className="at-dashboard at-dashboard-v2">
      <PageHeader
        breadcrumbs={[
          { label: 'Operations' },
          { label: 'Dashboard' },
        ]}
        title="Command Center"
        description="A live operational view of threats, exposed infrastructure, telemetry and intelligence coverage."
        timeRange="Last 24 Hours"
        actions={
          <div className="at-dashboard-header-actions">
            <button
              type="button"
              className="at-btn at-btn-secondary"
              onClick={() =>
                void refresh()
              }
              disabled={isLoadingEvents}
            >
              <RefreshCw
                size={14}
                className={
                  isLoadingEvents
                    ? 'at-spin'
                    : ''
                }
              />
              Refresh
            </button>

            <button
              type="button"
              className="at-btn at-btn-primary"
              onClick={() =>
                onNavigate(
                  'soc_wall',
                )
              }
            >
              <Radio size={14} />
              Open SOC Wall
            </button>
          </div>
        }
      />

      <div className="at-dashboard-scroll custom-scrollbar">
        <div className="at-dashboard-content">

          {/* ---------------------------------------------------------------- */}
          {/* Subscription plan, honeypot quotas & upgrade notice (Task #74)   */}
          {/* ---------------------------------------------------------------- */}
          <PlanUsageBanner
            honeypotCount={deployedHoneypotCount}
            eventCount={totalEvents}
            onNavigateToBilling={() => onNavigate('billing')}
          />

          {failedFeedLabels.length > 0 && (
            <div
              role="alert"
              className="at-saas-panel mb-5 flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              style={{
                borderColor: 'rgba(239, 68, 68, 0.35)',
                background: 'rgba(239, 68, 68, 0.08)',
              }}
            >
              <div className="flex items-center gap-2.5 text-sm">
                <AlertTriangle size={16} className="shrink-0 text-red-400" />
                <div>
                  <strong className="text-red-200">Partial telemetry failure: </strong>
                  <span className="text-neutral-300">
                    Unable to load {failedFeedLabels.join(', ')}. Showing available feeds only.
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="at-btn at-btn-secondary at-btn-sm"
                onClick={() => void refresh()}
                disabled={isLoadingEvents}
              >
                <RefreshCw size={12} className={isLoadingEvents ? 'at-spin' : ''} />
                Retry
              </button>
            </div>
          )}

          {showHoneypotSkeleton && (
            <div role="status" className="mb-5 rounded-lg border border-neutral-800 bg-neutral-900/60 p-6">
              <span className="sr-only">Loading honeypot status</span>
              <div aria-hidden="true" className="space-y-3 motion-safe:animate-pulse">
                <div className="h-5 w-44 max-w-full rounded bg-neutral-700/60" />
                <div className="h-3 w-96 max-w-full rounded bg-neutral-800" />
                <div className="h-9 w-36 max-w-full rounded bg-neutral-800" />
              </div>
            </div>
          )}
          {showHoneypotOnboarding && (
            <EmptyState
              title="No Honeypots Connected Yet"
              description="Deploy your first honeypot shipper or connect a server node to begin intercepting live adversary traffic, scanning attacks, and compiling threat intelligence."
              actionLabel="Connect Your First Honeypot"
              onAction={() => onNavigate('infrastructure')}
              secondaryLabel="Explore SOC Documentation"
              onSecondaryAction={() => onNavigate('help')}
            />
          )}

          {/* ---------------------------------------------------------------- */}
          {/* Executive overview                                                */}
          {/* ---------------------------------------------------------------- */}

          <section className="at-dashboard-overview-strip">
            <button
              type="button"
              className="at-overview-card at-overview-card-danger"
              onClick={() =>
                onNavigate('analysis')
              }
            >
              <div className="at-overview-topline">
                <span>
                  Critical hosts
                </span>
                <ShieldAlert size={15} />
              </div>

              <strong>
                {hostsDataUnavailable
                  ? '—'
                  : numberFormatter.format(hostMetrics.critical)}
              </strong>

              <div className="at-overview-bottomline">
                <span>
                  {hostsDataUnavailable
                    ? 'Host data unavailable'
                    : `${criticalPct}% of analyzed hosts`}
                </span>
                <ChevronRight size={13} />
              </div>
            </button>

            <button
              type="button"
              className="at-overview-card"
              onClick={() =>
                onNavigate(
                  'honeypot_logs',
                )
              }
            >
              <div className="at-overview-topline">
                <span>
                  Telemetry events
                </span>
                <Activity size={15} />
              </div>

              <strong>
                {eventsDataUnavailable
                  ? '—'
                  : numberFormatter.format(totalEvents)}
              </strong>

              <div className="at-overview-bottomline">
                <span>
                  {eventsDataUnavailable
                    ? 'Telemetry feed unavailable'
                    : 'Last 24 hours'}
                </span>
                <ChevronRight size={13} />
              </div>
            </button>

            <button
              type="button"
              className="at-overview-card"
              onClick={() =>
                onNavigate('iocs')
              }
            >
              <div className="at-overview-topline">
                <span>
                  Blacklisted IPs
                </span>
                <ShieldBan size={15} />
              </div>

              <strong>
                {hostsDataUnavailable
                  ? '—'
                  : numberFormatter.format(hostMetrics.blacklisted)}
              </strong>

              <div className="at-overview-bottomline">
                <span>
                  {hostsDataUnavailable
                    ? 'Host data unavailable'
                    : 'Current blocklist matches'}
                </span>
                <ChevronRight size={13} />
              </div>
            </button>

            <button
              type="button"
              className="at-overview-card"
              onClick={() =>
                onNavigate('news')
              }
            >
              <div className="at-overview-topline">
                <span>
                  Intel coverage
                </span>
                <Database size={15} />
              </div>

              <strong>
                {feedErrors.news && feedErrors.cves
                  ? '—'
                  : numberFormatter.format(intelCount)}
              </strong>

              <div className="at-overview-bottomline">
                <span>
                  {feedErrors.news && feedErrors.cves
                    ? 'Intel feeds unavailable'
                    : `${intelNew24h} new (24h) · ${newsItems.length} news · ${cveFeedItems.length} CVE${intelIsStale ? ' · Stale' : ''}`}
                </span>
                <ChevronRight size={13} />
              </div>
            </button>
          </section>

          {/* ---------------------------------------------------------------- */}
          {/* Posture + operational pulse                                      */}
          {/* ---------------------------------------------------------------- */}

          <section className="at-dashboard-hero-grid">

            <article className="at-saas-panel at-posture-card">
              <div className="at-saas-panel-header at-panel-header-large">
                <div>
                  <span className="at-eyebrow">
                    THREAT POSTURE
                  </span>

                  <h3>
                    Current security posture
                  </h3>

                  <p>
                    Risk distribution across the
                    analyzed host population.
                  </p>
                </div>

                <button
                  type="button"
                  className="at-dashboard-text-action"
                  onClick={() =>
                    onNavigate('analysis')
                  }
                >
                  Inspect hosts
                  <ArrowUpRight size={13} />
                </button>
              </div>

              <div className="at-posture-body">
                <div className="at-posture-main-number">
                  <span className="at-posture-icon">
                    <ShieldAlert size={18} />
                  </span>

                  <div>
                    <strong>
                      {hostsDataUnavailable
                        ? '—'
                        : numberFormatter.format(totalHighValue)}
                    </strong>

                    <span>
                      high-priority hosts
                    </span>
                  </div>
                </div>

                <div
                  className="at-posture-segmented-bar"
                  aria-label="Risk distribution"
                >
                  <span
                    className="critical"
                    style={{
                      width: `${criticalPct}%`,
                    }}
                  />

                  <span
                    className="high"
                    style={{
                      width: `${highPct}%`,
                    }}
                  />

                  <span
                    className="medium"
                    style={{
                      width: `${mediumPct}%`,
                    }}
                  />

                  <span
                    className="low"
                    style={{
                      width: `${lowPct}%`,
                    }}
                  />
                </div>

                <div className="at-posture-stats">
                  {severityCounts.map(
                    (item) => (
                      <button
                        key={item.key}
                        type="button"
                        className="at-posture-stat"
                        onClick={() =>
                          onNavigate(
                            'analysis',
                          )
                        }
                      >
                        <span
                          className={`at-severity-dot ${item.colorClass}`}
                        />

                        <span>
                          {item.label}
                        </span>

                        <strong>
                          {hostsDataUnavailable
                            ? '—'
                            : numberFormatter.format(item.value)}
                        </strong>
                      </button>
                    ),
                  )}
                </div>
              </div>

              <div className="at-posture-footer">
                <div>
                  <span>
                    Observed countries
                  </span>
                  <strong>
                    {hostsDataUnavailable
                      ? '—'
                      : numberFormatter.format(hostMetrics.countries)}
                  </strong>
                </div>

                <div>
                  <span>
                    Active events
                  </span>
                  <strong>
                    {eventsDataUnavailable
                      ? '—'
                      : numberFormatter.format(totalEvents)}
                  </strong>
                </div>

                <div>
                  <span>
                    Blocklist matches
                  </span>
                  <strong>
                    {hostsDataUnavailable
                      ? '—'
                      : numberFormatter.format(hostMetrics.blacklisted)}
                  </strong>
                </div>

                <div>
                  <span>
                    Data sources
                  </span>
                  <strong>
                    {hostsDataUnavailable
                      ? '—'
                      : numberFormatter.format(distinctDataSources)}
                  </strong>
                </div>
              </div>
            </article>

            <article className="at-saas-panel at-ops-pulse-card">
              <div className="at-saas-panel-header at-panel-header-large">
                <div>
                  <span className="at-eyebrow">
                    OPERATIONS PULSE
                  </span>

                  <h3>
                    Workspace activity
                  </h3>
                </div>

                <span className="at-live-pill">
                  <i />
                  Live
                </span>
              </div>

              <div className="at-pulse-list">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate('analysis')
                  }
                >
                  <span className="at-pulse-icon">
                    <Users size={15} />
                  </span>

                  <span>
                    <strong>
                      Analyzed hosts
                    </strong>

                    <small>
                      Current analysis dataset
                    </small>
                  </span>

                  <b>
                    {hostsDataUnavailable
                      ? '—'
                      : numberFormatter.format(totalHosts)}
                  </b>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      'honeypot_logs',
                    )
                  }
                >
                  <span className="at-pulse-icon">
                    <Activity size={15} />
                  </span>

                  <span>
                    <strong>
                      Telemetry
                    </strong>

                    <small>
                      Honeypot events (24h)
                    </small>
                  </span>

                  <b>
                    {eventsDataUnavailable
                      ? '—'
                      : numberFormatter.format(totalEvents)}
                  </b>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onNavigate('iocs')
                  }
                >
                  <span className="at-pulse-icon">
                    <Target size={15} />
                  </span>

                  <span>
                    <strong>
                      Blocked sources
                    </strong>

                    <small>
                      Blocklist matches
                    </small>
                  </span>

                  <b>
                    {hostsDataUnavailable
                      ? '—'
                      : numberFormatter.format(hostMetrics.blacklisted)}
                  </b>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onNavigate('news')
                  }
                >
                  <span className="at-pulse-icon">
                    <Hash size={15} />
                  </span>

                  <span>
                    <strong>
                      Intel records
                    </strong>

                    <small>
                      News + CVE ({intelNew24h} new in 24h)
                    </small>
                  </span>

                  <b>
                    {feedErrors.news && feedErrors.cves
                      ? '—'
                      : numberFormatter.format(intelCount)}
                  </b>
                </button>
              </div>
            </article>
          </section>

          {/* ---------------------------------------------------------------- */}
          {/* Main analytics                                                     */}
          {/* ---------------------------------------------------------------- */}

          <section className="at-dashboard-main-grid">

            <article className="at-saas-panel at-chart-panel">
              <div className="at-saas-panel-header at-panel-header-large">
                <div>
                  <span className="at-eyebrow">
                    THREAT ACTIVITY
                  </span>

                  <h3>
                    Telemetry volume by severity
                  </h3>

                  <p>
                    Last 24 hours · bucketed by hour.
                  </p>
                </div>

                <div className="at-chart-legend at-chart-legend-large">
                  <span>
                    <i className="critical" />
                    Critical
                  </span>

                  <span>
                    <i className="high" />
                    High
                  </span>

                  <span>
                    <i className="medium" />
                    Medium
                  </span>

                  <span>
                    <i className="low" />
                    Low
                  </span>
                </div>
              </div>

              <div className="at-chart-wrap at-chart-wrap-large">
                {timelineDataUnavailable ? (
                  <div className="at-dashboard-chart-empty" style={{ minHeight: '260px' }}>
                    <AlertTriangle size={28} className="text-red-400" />
                    <strong>Unable to load threat timeline</strong>
                    <span>The timeline API failed to respond. Retry to load hourly severity activity.</span>
                    <button
                      type="button"
                      className="at-btn at-btn-secondary at-btn-sm mt-2"
                      onClick={() => void refresh()}
                    >
                      Retry
                    </button>
                  </div>
                ) : totalEvents === 0 && !isPublicDemo() && (isLoading || inventoryStatus === 'loading') ? (
                  <div role="status" className="flex min-h-[260px] items-end gap-3 px-6 py-5">
                    <span className="sr-only">Loading honeypot activity</span>
                    {[24, 42, 34, 65, 48, 76, 56, 84].map(height => (
                      <span key={height} aria-hidden="true" className="flex-1 rounded-t bg-neutral-800 motion-safe:animate-pulse" style={{ height: height * 2 }} />
                    ))}
                  </div>
                ) : totalEvents === 0 && !isPublicDemo() ? (
                  <div
                    style={{
                      height: '100%',
                      minHeight: '260px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      textAlign: 'center',
                      padding: '32px 20px',
                    }}
                  >
                    <ShieldAlert
                      size={36}
                      style={{
                        color: 'var(--at-text-tertiary, #64748b)',
                        marginBottom: '12px',
                        opacity: 0.85,
                      }}
                    />
                    <div
                      style={{
                        fontSize: '15px',
                        fontWeight: 600,
                        color: 'var(--at-text-primary, #f8fafc)',
                        marginBottom: '6px',
                      }}
                    >
                      {hasConnectedServers || deployedHoneypotCount > 0
                        ? 'Awaiting Inbound Adversary Traffic'
                        : inventoryStatus === 'unavailable' ? 'Honeypot activity unavailable' : 'No Honeypot Activity Yet'}
                    </div>
                    <div
                      style={{
                        fontSize: '13px',
                        color: 'var(--at-text-secondary, #94a3b8)',
                        maxWidth: '380px',
                        marginBottom: '16px',
                        lineHeight: 1.5,
                      }}
                    >
                      {hasConnectedServers || deployedHoneypotCount > 0
                        ? 'Your honeypot node is connected and listening on network interfaces. Once adversary traffic or port scans hit your honeypot, hourly attack volume will graph here.'
                        : inventoryStatus === 'unavailable' ? 'Reload this page to check the latest activity.' : 'Once your honeypots begin receiving traffic, hourly attack distribution and threat severity spikes will appear here.'}
                    </div>
                    {hasConnectedServers || deployedHoneypotCount > 0 ? (
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '6px 14px',
                          borderRadius: '6px',
                          border: '1px solid rgba(255, 255, 255, 0.1)',
                          backgroundColor: 'rgba(255, 255, 255, 0.04)',
                          fontSize: '12px',
                          fontFamily: 'monospace',
                          color: '#e2e8f0',
                        }}
                      >
                        <span
                          style={{
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            backgroundColor: '#34d399',
                            boxShadow: '0 0 8px #34d399',
                          }}
                        />
                        SENSOR ACTIVE &amp; LISTENING
                      </div>
                    ) : showHoneypotOnboarding && (
                      <button
                        type="button"
                        className="at-btn at-btn-primary at-btn-sm"
                        onClick={() => onNavigate('infrastructure')}
                      >
                        Connect Your First Honeypot
                      </button>
                    )}
                  </div>
                ) : (
                  <ResponsiveContainer
                    width="100%"
                    height="100%"
                    minWidth={1}
                    minHeight={220}
                    initialDimension={{ width: 640, height: 276 }}
                    debounce={50}
                  >
                  <AreaChart
                    data={timeline}
                    margin={{
                      top: 12,
                      right: 18,
                      left: -24,
                      bottom: 0,
                    }}
                  >
                    <defs>
                      <linearGradient
                        id="atCriticalFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#ef4444"
                          stopOpacity={0.18}
                        />

                        <stop
                          offset="100%"
                          stopColor="#ef4444"
                          stopOpacity={0}
                        />
                      </linearGradient>

                      <linearGradient
                        id="atHighFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#f97316"
                          stopOpacity={0.14}
                        />

                        <stop
                          offset="100%"
                          stopColor="#f97316"
                          stopOpacity={0}
                        />
                      </linearGradient>

                      <linearGradient
                        id="atMediumFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#a97816"
                          stopOpacity={0.12}
                        />

                        <stop
                          offset="100%"
                          stopColor="#a97816"
                          stopOpacity={0}
                        />
                      </linearGradient>

                      <linearGradient
                        id="atLowFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#6e6e6e"
                          stopOpacity={0.1}
                        />

                        <stop
                          offset="100%"
                          stopColor="#6e6e6e"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>

                    <CartesianGrid
                      stroke="rgba(255,255,255,0.045)"
                      vertical={false}
                    />

                    <XAxis
                      dataKey="hour"
                      tick={{
                        fill: '#6f737c',
                        fontSize: 10,
                      }}
                      axisLine={false}
                      tickLine={false}
                      interval={3}
                    />

                    <YAxis
                      tick={{
                        fill: '#5d626b',
                        fontSize: 10,
                      }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />

                    <Tooltip
                      cursor={{
                        stroke:
                          'rgba(229,72,77,0.30)',
                      }}
                      contentStyle={{
                        background:
                          '#111216',
                        border:
                          '1px solid #2a2b30',
                        borderRadius: 8,
                        color: '#f4f4f5',
                        fontSize: 11,
                      }}
                      labelStyle={{
                        color: '#a1a1aa',
                        marginBottom: 5,
                      }}
                    />

                    <Area
                      type="monotone"
                      dataKey="low"
                      name="Low"
                      stroke="#6e6e6e"
                      fill="url(#atLowFill)"
                      strokeWidth={1.2}
                    />

                    <Area
                      type="monotone"
                      dataKey="medium"
                      name="Medium"
                      stroke="#a97816"
                      fill="url(#atMediumFill)"
                      strokeWidth={1.3}
                    />

                    <Area
                      type="monotone"
                      dataKey="high"
                      name="High"
                      stroke="#f97316"
                      fill="url(#atHighFill)"
                      strokeWidth={1.4}
                    />

                    <Area
                      type="monotone"
                      dataKey="critical"
                      name="Critical"
                      stroke="#ef4444"
                      fill="url(#atCriticalFill)"
                      strokeWidth={1.6}
                    />
                  </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </article>

            <article className="at-saas-panel at-feed-panel">
              <div className="at-saas-panel-header at-panel-header-large">
                <div>
                  <span className="at-eyebrow">
                    LIVE TELEMETRY
                  </span>

                  <h3>
                    Latest high-value events
                  </h3>
                </div>

                <button
                  type="button"
                  className="at-dashboard-text-action"
                  onClick={() =>
                    onNavigate(
                      'honeypot_logs',
                    )
                  }
                >
                  Full log
                  <ArrowUpRight size={13} />
                </button>
              </div>

              <div className="at-feed-list">
                {(
                  recentCritical.length > 0
                    ? recentCritical
                    : recentHoneypot.slice(
                      0,
                      5,
                    )
                ).map(
                  (event, index) => {
                    const score =
                      event.threat_score ??
                      event.threat
                        ?.threat_score ??
                      0;

                    const severity = eventSeverityFromEvent(event);

                    return (
                      <button
                        type="button"
                        className="at-feed-row"
                        key={getEventId(
                          event,
                          index,
                        )}
                        onClick={() =>
                          onNavigate(
                            'honeypot_logs',
                          )
                        }
                      >
                        <span
                          className={`at-feed-dot ${severity}`}
                        />

                        <span className="at-feed-copy">
                          <strong>
                            {prettyEventType(
                              event.event_type,
                            )}
                          </strong>

                          <span>
                            {event.src_ip}
                            {event.country
                              ? ` · ${event.country}`
                              : ''}
                          </span>
                        </span>

                        <span className="at-feed-right">
                          <b>
                            {score || '—'}
                          </b>

                          <small>
                            {formatRelativeTime(
                              event.timestamp,
                            )}
                          </small>
                        </span>
                      </button>
                    );
                  },
                )}

                {recentCritical.length === 0 &&
                  recentHoneypot.length ===
                  0 && (
                    <div className="at-dashboard-inline-empty at-dashboard-inline-empty-large">
                      {feedErrors.events ? (
                        <>
                          <AlertTriangle size={18} className="text-red-400" />
                          <strong>Unable to load live telemetry</strong>
                          <span>Telemetry events endpoint failed to respond.</span>
                        </>
                      ) : (
                        <>
                          <Activity size={18} />

                          <strong>
                            No events in the current
                            window
                          </strong>

                          <span>
                            Telemetry will appear here as
                            events arrive.
                          </span>
                        </>
                      )}
                    </div>
                  )}
              </div>
            </article>
          </section>

          {/* ---------------------------------------------------------------- */}
          {/* Priority + geography                                             */}
          {/* ---------------------------------------------------------------- */}

          <section className="at-dashboard-secondary-grid">

            <article className="at-saas-panel">
              <div className="at-saas-panel-header">
                <div>
                  <span className="at-eyebrow">
                    PRIORITY REVIEW
                  </span>

                  <h3>
                    Hosts requiring attention
                  </h3>
                </div>

                <button
                  type="button"
                  className="at-dashboard-text-action"
                  onClick={() =>
                    onNavigate('analysis')
                  }
                >
                  Open analysis
                  <ArrowUpRight size={13} />
                </button>
              </div>

              <div className="at-priority-list">
                {priorityHosts.map(
                  (host) => (
                    <button
                      key={host.ip}
                      type="button"
                      className="at-priority-row"
                      onClick={() =>
                        onNavigate(
                          'analysis',
                        )
                      }
                    >
                      <span
                        className={`at-priority-score ${host.riskLevel.toLowerCase()}`}
                      >
                        {Math.round(
                          host.totalScore,
                        )}
                      </span>

                      <span className="at-priority-main">
                        <strong>
                          {host.ip}
                        </strong>

                        <span>
                          {host.country ||
                            'Unknown location'}
                          {host.asn
                            ? ` · ${host.asn}`
                            : ''}
                        </span>
                      </span>

                      <span
                        className={`at-dashboard-severity-badge ${host.riskLevel.toLowerCase()}`}
                      >
                        {host.riskLevel}
                      </span>
                    </button>
                  ),
                )}

                {priorityHosts.length ===
                  0 && (
                    <div className="at-dashboard-inline-empty">
                      {feedErrors.hosts ? (
                        <>
                          <AlertTriangle size={18} className="text-red-400" />
                          <strong>Unable to load host analysis</strong>
                          <span>Host scoring endpoint failed to respond.</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck size={18} />

                          <strong>
                            No high-priority hosts
                          </strong>

                          <span>
                            The current analysis dataset
                            contains no critical or high-risk
                            hosts.
                          </span>
                        </>
                      )}
                    </div>
                  )}
              </div>
            </article>

            <article className="at-saas-panel">
              <div className="at-saas-panel-header">
                <div>
                  <span className="at-eyebrow">
                    ORIGIN INTELLIGENCE
                  </span>

                  <h3>
                    Top attack origins
                  </h3>
                </div>

                <Globe2
                  size={16}
                  className="at-saas-panel-icon"
                />
              </div>

              <div className="at-origin-list">
                {attackGeo.map(
                  (
                    [country, count],
                    index,
                  ) => {
                    const max =
                      attackGeo[0]?.[1] ||
                      1;

                    return (
                      <button
                        key={country}
                        type="button"
                        className="at-origin-row"
                        onClick={() =>
                          onNavigate(
                            'honeypot_logs',
                          )
                        }
                      >
                        <span className="at-origin-rank">
                          {String(
                            index + 1,
                          ).padStart(
                            2,
                            '0',
                          )}
                        </span>

                        <span className="at-origin-main">
                          <strong>
                            {country}
                          </strong>

                          <span className="at-origin-bar">
                            <i
                              style={{
                                width: `${Math.max(
                                  8,
                                  (count / max) *
                                  100,
                                )}%`,
                              }}
                            />
                          </span>
                        </span>

                        <b>
                          {count}
                        </b>
                      </button>
                    );
                  },
                )}

                {attackGeo.length ===
                  0 && (
                    <div className="at-dashboard-inline-empty">
                      {feedErrors.events && feedErrors.hosts ? (
                        <>
                          <AlertTriangle size={18} className="text-red-400" />
                          <strong>Unable to load origin data</strong>
                          <span>Source geo telemetry could not be retrieved.</span>
                        </>
                      ) : (
                        <>
                          <Globe2 size={18} />

                          <strong>
                            No origin data
                          </strong>

                          <span>
                            Source geography will populate as
                            events are enriched.
                          </span>
                        </>
                      )}
                    </div>
                  )}
              </div>
            </article>
          </section>

          {/* ---------------------------------------------------------------- */}
          {/* Recent telemetry table                                            */}
          {/* ---------------------------------------------------------------- */}

          <section className="at-saas-panel at-dashboard-table-card">
            <div className="at-saas-panel-header at-panel-header-large">
              <div>
                <span className="at-eyebrow">
                  RECENT ACTIVITY
                </span>

                <h3>
                  Latest honeypot telemetry
                </h3>

                <p>
                  Most recent events enriched by the
                  active telemetry pipeline.
                </p>
              </div>

              <button
                type="button"
                className="at-dashboard-text-action"
                onClick={() =>
                  onNavigate(
                    'honeypot_logs',
                  )
                }
              >
                Open full logs
                <ArrowUpRight size={13} />
              </button>
            </div>

            {recentHoneypot.length >
              0 ? (
              <div className="at-dashboard-table-wrap">
                <table className="at-dashboard-table at-dashboard-table-modern">
                  <thead>
                    <tr>
                      <th>
                        Severity
                      </th>

                      <th>
                        Source
                      </th>

                      <th>
                        Event
                      </th>

                      <th>
                        Honeypot
                      </th>

                      <th>
                        Location
                      </th>

                      <th>
                        Observed
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {recentHoneypot.map(
                      (
                        event,
                        index,
                      ) => {
                        const score =
                          event.threat_score ??
                          event.threat
                            ?.threat_score ??
                          0;

                        const severity = eventSeverityFromEvent(event);

                        return (
                          <tr
                            key={getEventId(
                              event,
                              index,
                            )}
                            onClick={() =>
                              onNavigate(
                                'honeypot_logs',
                              )
                            }
                          >
                            <td>
                              <span
                                className={`at-dashboard-severity-badge ${severity}`}
                              >
                                {severity}
                              </span>
                            </td>

                            <td>
                              <strong className="at-dashboard-code-strong">
                                {event.src_ip}
                              </strong>
                            </td>

                            <td>
                              <span>
                                {prettyEventType(
                                  event.event_type,
                                )}
                              </span>
                            </td>

                            <td>
                              <code>
                                {event.honeypot ||
                                  '—'}
                              </code>
                            </td>

                            <td>
                              {event.country ||
                                event.geo_city ||
                                '—'}
                            </td>

                            <td>
                              <time
                                title={formatDateTime(
                                  event.timestamp,
                                )}
                              >
                                {formatRelativeTime(
                                  event.timestamp,
                                )}
                              </time>
                            </td>
                          </tr>
                        );
                      },
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="at-dashboard-table-empty at-dashboard-table-empty-large">
                {feedErrors.events ? (
                  <>
                    <AlertTriangle size={20} className="text-red-400" />
                    <strong>Unable to load telemetry logs</strong>
                    <span>Failed to fetch recent events from the backend. Retry to refresh.</span>
                  </>
                ) : (
                  <>
                    <Activity size={20} />

                    <strong>
                      No recent telemetry
                    </strong>

                    <span>
                      Event records will appear here as
                      honeypot activity is collected.
                    </span>
                  </>
                )}
              </div>
            )}
          </section>

          {/* ---------------------------------------------------------------- */}
          {/* Intelligence coverage                                             */}
          {/* ---------------------------------------------------------------- */}

          <section className="at-dashboard-intelligence-grid">
            <button
              type="button"
              className="at-intel-module-card"
              onClick={() =>
                onNavigate('news')
              }
            >
              <span className="at-intel-module-icon">
                <Globe2 size={16} />
              </span>

              <span className="at-intel-module-copy">
                <small>
                  Threat intelligence
                </small>

                <strong>
                  {feedErrors.news
                    ? '—'
                    : numberFormatter.format(newsItems.length)}
                </strong>

                <em>
                  {feedErrors.news
                    ? 'News feed unavailable'
                    : `${newsFreshness.new24h} new (24h) · ${newsFreshness.label}`}
                </em>
              </span>

              <ArrowUpRight size={14} />
            </button>

            <button
              type="button"
              className="at-intel-module-card"
              onClick={() =>
                onNavigate('cve')
              }
            >
              <span className="at-intel-module-icon">
                <ShieldAlert size={16} />
              </span>

              <span className="at-intel-module-copy">
                <small>
                  Vulnerability feed
                </small>

                <strong>
                  {feedErrors.cves
                    ? '—'
                    : numberFormatter.format(cveFeedItems.length)}
                </strong>

                <em>
                  {feedErrors.cves
                    ? 'CVE feed unavailable'
                    : `${cveFreshness.new24h} new (24h) · ${cveFreshness.label}`}
                </em>
              </span>

              <ArrowUpRight size={14} />
            </button>

            <button
              type="button"
              className="at-intel-module-card"
              onClick={() =>
                onNavigate('infrastructure')
              }
            >
              <span className="at-intel-module-icon">
                <Network size={16} />
              </span>

              <span className="at-intel-module-copy">
                <small>
                  Infrastructure
                </small>

                <strong>
                  {hostsDataUnavailable && eventsDataUnavailable
                    ? '—'
                    : numberFormatter.format(totalAsns)}
                </strong>

                <em>
                  {topAsns.length > 0
                    ? `Top ASNs: ${topAsns.slice(0, 2).map(([asn]) => asn).join(', ')}`
                    : 'Observed source ASN groups'}
                </em>
              </span>

              <ArrowUpRight size={14} />
            </button>

            <button
              type="button"
              className="at-intel-module-card"
              onClick={() =>
                onNavigate('analysis')
              }
            >
              <span className="at-intel-module-icon">
                <BarChart3 size={16} />
              </span>

              <span className="at-intel-module-copy">
                <small>
                  Analysis coverage
                </small>

                <strong>
                  {hostsDataUnavailable
                    ? '—'
                    : numberFormatter.format(totalHosts)}
                </strong>

                <em>
                  {hostsDataUnavailable
                    ? 'Host data unavailable'
                    : 'Analyzed hosts in workspace'}
                </em>
              </span>

              <ArrowUpRight size={14} />
            </button>
          </section>

          {/* ---------------------------------------------------------------- */}
          {/* Quick operations                                                  */}
          {/* ---------------------------------------------------------------- */}

          <section className="at-dashboard-utility-row">
            <div className="at-dashboard-utility-copy">
              <span className="at-eyebrow">
                QUICK OPERATIONS
              </span>

              <strong>
                Move directly into an investigation
                surface.
              </strong>
            </div>

            <div className="at-dashboard-utility-actions">
              <button
                type="button"
                onClick={() =>
                  onNavigate('analysis')
                }
              >
                <Target size={14} />
                Log Analysis
              </button>

              <button
                type="button"
                onClick={() =>
                  onNavigate('iocs')
                }
              >
                <Hash size={14} />
                IOC Manager
              </button>

              <button
                type="button"
                onClick={() =>
                  onNavigate('cve')
                }
              >
                <ShieldAlert size={14} />
                Vulnerabilities
              </button>

              <button
                type="button"
                onClick={() =>
                  onNavigate('nettools')
                }
              >
                <Network size={14} />
                Network Tools
              </button>

              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    'honeypot_logs',
                  )
                }
              >
                <Server size={14} />
                Honeypot Logs
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
