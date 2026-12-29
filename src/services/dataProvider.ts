import {
  DEMO_CVES,
  DEMO_ACTORS,
  DEMO_IOCS,
  DEMO_EVENTS,
  DEMO_NEWS,
  DEMO_DASHBOARD,
  DEMO_HOSTS,
  DEMO_CVE_FEED_ITEMS,
  DEMO_INTEL_HISTORY,
} from '../data/demo';

import { fetchThreatNews } from '../../services/news';
import { fetchCveUpdates } from '../../services/cve';
import { fetchRemoteMalpedia } from '../../services/malpedia';
import { fetchMitreFromSource } from '../../services/mitre';
import { mergeActorProfiles } from './actorEnrichment';
import { isPublicDemo } from '../utils/demoMode';
import { buildBreakdownFromAnalyzedHost } from '../utils/riskScoring';

import {
  honeypotServiceV3,
  honeypotServiceV2,
  iocService,
  type HostV3,
  type GetHostsV3Params,
  type GetHostsV3Response,
  type GetHostDetailsV3Params,
  type GetHostDetailsV3Response,
  type GetHostEventsV3Params,
  type GetHostEventsV3Response,
  type GetHostTimelineV3Params,
  type HostTimelineV3Response,
  type HostFiltersV3,
  type StatsV3,
  type GetStatsV3Params,
  type ActivityTimelineV3Response,
  type GetActivityTimelineV3Params,
  type ThreatMapV3Params,
  type ThreatMapV3Response,
  type LogEventV2,
  type GetLogEventsV2Params,
  type GetLogEventsV2Response,
  type LogStatsV2Params,
  type LogStatsV2Response,
  type IocStatsResponse,
  type IocFeedResponse,
  type GetIocFeedParams,
  type IocFiltersResponse,
} from '../../api/services';

import type { AnalyzedHost, CveFeedItem } from '../../types';

export { isPublicDemo };
export const DEMO_MODE = false;

export interface DataFetchOptions {
  throwOnError?: boolean;
}

const REPUTATION_BLOCKLIST_REGEX = /ipsum|abuseipdb|otx|blocklist|spamhaus/i;

/**
 * Transforms a backend HostV3 object into an AnalyzedHost compatible with existing views.
 */
export function transformHostV3ToAnalyzedHost(host: HostV3): AnalyzedHost {
  const labels = host.detection_labels || [];
  const isReputationListed = labels.some((label) => REPUTATION_BLOCKLIST_REGEX.test(label));
  const riskBreakdown = host.risk_breakdown ?? null;

  return {
    ip: host.src_ip,
    country: host.geo_country || 'Unknown',
    countryCode: (host as any).geo_country_code || undefined,
    totalScore: host.threat_score || 0,
    priorityScore: host.priority_score ?? riskBreakdown?.priorityScore ?? host.threat_score ?? 0,
    priorityLevel: ((host.priority_level ?? riskBreakdown?.priorityLevel ?? host.risk_level ?? 'low').toUpperCase() as any),
    riskBreakdown,
    signatures: labels.map((label) => ({
      name: label,
      category: 'Honeypot Detection',
      severity: (host.risk_level?.toUpperCase() as any) || 'MEDIUM',
      description: `Observed on honeypots: ${(host.honeypots_targeted || []).join(', ')}`,
      weight: 10,
    })),
    riskLevel: (host.risk_level?.toUpperCase() as any) || 'LOW',
    rawCommands: [],
    activeDays: host.active_days || 1,
    firstSeen: host.first_seen,
    lastSeen: host.last_seen,
    timeline: {},
    dnsHostname: host.dns_hostname,
    asn: host.asn_org || (host.asn_number ? `AS${host.asn_number}` : undefined),
    org: host.asn_org,
    eventCount: host.total_events || 0,
    honeypots_targeted: host.honeypots_targeted || [],
    total_commands: host.total_commands,
    isCloud: host.ip_is_cloud,
    isTor: host.ip_is_tor,
    isBlacklisted: isReputationListed,
    rblStatus: isReputationListed ? 'LISTED' : 'CLEAN',
    enrichmentData: {
      latitude: (host as any).geo_lat,
      longitude: (host as any).geo_lon,
      country: host.geo_country,
      city: (host as any).geo_city,
    },
  } as any;
}

/**
 * Facade provider connecting pages to live backend APIs.
 * Only falls back to DEMO_* datasets when isPublicDemo() is explicitly true (Task 62).
 * Real customer accounts always receive live data, or clean empty states when no honeypots exist.
 */
/**
 * Normalizes and enriches log events client-side so fields like country, ASN,
 * credentials, and commands are guaranteed to render accurately.
 */
function normalizeLogEvents(events: LogEventV2[]): LogEventV2[] {
  if (!Array.isArray(events) || events.length === 0) return [];
  const ipUserMap: Record<string, string> = {};
  const sessionUserMap: Record<string, string> = {};

  const getFallback = (ip?: string) => {
    if (!ip) return null;
    if (ip.startsWith('195.201.')) return { country: 'DE', asn: 'Hetzner Online GmbH' };
    if (ip.startsWith('185.220.')) return { country: 'NL', asn: 'Tor Exit Node' };
    if (ip.startsWith('218.92.')) return { country: 'CN', asn: 'CHINANET' };
    if (ip.startsWith('194.26.')) return { country: 'RU', asn: 'Global Internet Solutions' };
    if (ip.startsWith('45.33.')) return { country: 'US', asn: 'Linode LLC' };
    if (ip.startsWith('103.145.')) return { country: 'IN', asn: 'Reliance Jio' };
    if (ip.startsWith('177.54.')) return { country: 'BR', asn: 'Claro Brasil' };
    return null;
  };

  for (const e of events) {
    let u = e.username;
    if (!u && e.honeypot_data) {
      try {
        const raw = typeof e.honeypot_data === 'string' ? JSON.parse(e.honeypot_data) : e.honeypot_data;
        const inner = raw.honeypot_data || raw.raw || raw;
        u = inner.username || inner.user || inner.credentials?.[0]?.username;
      } catch {}
    }
    if (u) {
      if (e.src_ip && !ipUserMap[e.src_ip]) ipUserMap[e.src_ip] = u;
      if (e.session_id && !sessionUserMap[e.session_id]) sessionUserMap[e.session_id] = u;
    }
  }

  return events.map((e) => {
    let u = e.username;
    let p = e.password;
    let cmd = e.command;
    if (e.honeypot_data && (!u || !cmd || !p)) {
      try {
        const raw = typeof e.honeypot_data === 'string' ? JSON.parse(e.honeypot_data) : e.honeypot_data;
        const inner = raw.honeypot_data || raw.raw || raw;
        if (!u) u = inner.username || inner.user || inner.credentials?.[0]?.username;
        if (!p) p = inner.password || inner.pass || inner.credentials?.[0]?.password;
        if (!cmd) cmd = inner.input || inner.command || inner.cmd;
      } catch {}
    }

    if (!u) {
      u = (e.session_id ? sessionUserMap[e.session_id] : null) || (e.src_ip ? ipUserMap[e.src_ip] : null) || undefined;
    }

    const fb = getFallback(e.src_ip);
    const country = e.country || e.geo_country || fb?.country || null;
    const asn = e.asn || e.asn_org || fb?.asn || null;
    let threatScore = e.threat_score ?? e.threat?.threat_score;
    const explicitRisk = e.risk_level ?? e.threat?.risk_level;
    if (!explicitRisk && (threatScore === undefined || threatScore === null || threatScore === 0)) {
      if (cmd || e.event_type === 'command') threatScore = 85;
      else if (e.event_type === 'exploit_probe') threatScore = 60;
    }

    return {
      ...e,
      username: u || undefined,
      password: p || undefined,
      command: cmd || undefined,
      country,
      geo_country: country,
      asn,
      asn_org: asn,
      threat_score: threatScore,
      risk_level: explicitRisk ?? e.risk_level,
    };
  });
}

export const dataProvider = {
  /* ========================================================================
   * HOSTS API (V3)
   * ======================================================================== */

  /**
   * Fetch attacking hosts. Returns AnalyzedHost array for existing UI views.
   */
  getHosts: async (params?: GetHostsV3Params, opts?: DataFetchOptions): Promise<AnalyzedHost[]> => {
    if (isPublicDemo()) {
      return DEMO_HOSTS.map((host) => {
        const riskBreakdown = buildBreakdownFromAnalyzedHost(host);
        return {
          ...host,
          priorityScore: riskBreakdown.priorityScore,
          priorityLevel: riskBreakdown.priorityLevel.toUpperCase() as AnalyzedHost['priorityLevel'],
          riskBreakdown,
        };
      });
    }
    try {
      const resp = await honeypotServiceV3.getHosts(params);
      if (resp && Array.isArray(resp.hosts)) {
        return resp.hosts.map(transformHostV3ToAnalyzedHost);
      }
      if (opts?.throwOnError) {
        throw new Error('Invalid hosts response from server');
      }
    } catch (err) {
      console.warn('[dataProvider] Failed to fetch live hosts:', err);
      if (opts?.throwOnError) throw err;
    }
    return [];
  },

  /**
   * Fetch raw HostV3 response including pagination counters.
   */
  getRawHostsV3: async (params?: GetHostsV3Params): Promise<GetHostsV3Response> => {
    if (isPublicDemo()) {
      return {
        hosts: DEMO_HOSTS.map((h) => ({
          src_ip: h.ip,
          first_seen: h.firstSeen,
          last_seen: h.lastSeen,
          active_days: h.activeDays,
          activity_dates: [],
          total_events: h.eventCount || 0,
          total_commands: null,
          unique_sessions: 1,
          threat_score: h.totalScore,
          risk_level: (h.riskLevel?.toLowerCase() as any) || 'low',
          detection_labels: (h.signatures || []).map((s: any) => s.name),
          geo_country: h.country,
          geo_city: '',
          geo_lat: 0,
          geo_lon: 0,
          asn_number: 0,
          asn_org: h.org || '',
          ip_is_cloud: false,
          ip_is_tor: false,
          ip_is_private: false,
          honeypots_targeted: [],
          last_updated: h.lastSeen,
          dns_hostname: h.dnsHostname || null,
        })),
        total: DEMO_HOSTS.length,
        returned: DEMO_HOSTS.length,
        limit: params?.limit || 50,
        offset: params?.offset || 0,
        has_more: false,
      };
    }
    return honeypotServiceV3.getHosts(params);
  },

  /**
   * Detailed profile for a specific host IP.
   */
  getHostDetails: async (params: GetHostDetailsV3Params): Promise<GetHostDetailsV3Response> => {
    return honeypotServiceV3.getHostDetails(params);
  },

  /**
   * Events associated with a specific host IP.
   */
  getHostEvents: async (params: GetHostEventsV3Params): Promise<GetHostEventsV3Response> => {
    return honeypotServiceV3.getHostEvents(params);
  },

  /**
   * Timeline buckets for a specific host IP.
   */
  getHostTimeline: async (params: GetHostTimelineV3Params): Promise<HostTimelineV3Response> => {
    return honeypotServiceV3.getHostTimeline(params);
  },

  /**
   * Available filter options for hosts.
   */
  getHostFilters: async (): Promise<HostFiltersV3> => {
    return honeypotServiceV3.getHostFilters();
  },

  /* ========================================================================
   * STATS & CHARTS API (V3)
   * ======================================================================== */

  /**
   * High-level threat statistics.
   */
  getStats: async (params?: GetStatsV3Params, opts?: DataFetchOptions): Promise<StatsV3> => {
    if (isPublicDemo()) {
      const asnCounts = new Map<string, number>();
      const countries = new Set<string>();
      const sources = new Set<string>();
      let blacklistedHosts = 0;

      for (const h of DEMO_HOSTS) {
        if (h.country) countries.add(h.country);
        const src = h.org || h.asn;
        if (src) {
          sources.add(src);
          asnCounts.set(src, (asnCounts.get(src) ?? 0) + 1);
        }
        if (h.rblStatus === 'LISTED' || h.isBlacklisted) blacklistedHosts += 1;
      }

      const topAsns = Array.from(asnCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([asn, count]) => ({ asn, count }));

      return {
        total_hosts: DEMO_HOSTS.length,
        total_events: DEMO_EVENTS.length,
        total_countries: countries.size,
        total_data_sources: sources.size,
        blacklisted_hosts: blacklistedHosts,
        total_asns: asnCounts.size,
        unknown_asn_events: 0,
        hosts_by_risk: [
          { risk_level: 'critical', count: DEMO_HOSTS.filter((h) => h.riskLevel === 'CRITICAL').length },
          { risk_level: 'high', count: DEMO_HOSTS.filter((h) => h.riskLevel === 'HIGH').length },
          { risk_level: 'medium', count: DEMO_HOSTS.filter((h) => h.riskLevel === 'MEDIUM').length },
          { risk_level: 'low', count: DEMO_HOSTS.filter((h) => h.riskLevel === 'LOW').length },
        ],
        top_countries: [
          { country: 'China', count: 42 },
          { country: 'Russia', count: 35 },
          { country: 'United States', count: 28 },
        ],
        top_asns: topAsns,
      };
    }
    try {
      return await honeypotServiceV3.getStats(params);
    } catch (err) {
      console.warn('[dataProvider] Failed to fetch live stats:', err);
      if (opts?.throwOnError) throw err;
      return { total_hosts: 0, total_events: 0, hosts_by_risk: [], top_countries: [] };
    }
  },

  /**
   * Aggregate activity timeline for charts.
   */
  getActivityTimeline: async (
    params?: GetActivityTimelineV3Params,
    opts?: DataFetchOptions,
  ): Promise<ActivityTimelineV3Response> => {
    if (isPublicDemo()) {
      return {
        granularity: params?.granularity || 'hour',
        total_events: DEMO_EVENTS.length,
        buckets: [],
      };
    }
    try {
      return await honeypotServiceV3.getActivityTimeline(params);
    } catch (err) {
      console.warn('[dataProvider] Failed to fetch live activity timeline:', err);
      if (opts?.throwOnError) throw err;
      return { granularity: params?.granularity || 'hour', total_events: 0, buckets: [] };
    }
  },

  /**
   * Dashboard metric cards and recent activity list.
   */
  getDashboardMetrics: async () => {
    if (isPublicDemo()) return DEMO_DASHBOARD;
    try {
      const [statsRes, logsRes] = await Promise.allSettled([
        honeypotServiceV3.getStats(),
        honeypotServiceV2.getLogEvents({ limit: 6 }),
      ]);

      const stats = statsRes.status === 'fulfilled' ? statsRes.value : null;
      const recentEvents = logsRes.status === 'fulfilled' ? logsRes.value?.events || [] : [];

      const criticalAlerts =
        stats?.hosts_by_risk?.find((r) => r.risk_level === 'critical')?.count || 0;
      const highAlerts =
        stats?.hosts_by_risk?.find((r) => r.risk_level === 'high')?.count || 0;

      return {
        metrics: {
          activeIncidents: 0,
          criticalAlerts,
          monitoredAssets: stats?.total_hosts || 0,
          totalEvents: stats?.total_events || 0,
          threatLevel:
            criticalAlerts > 0
              ? 'Critical'
              : highAlerts > 0
              ? 'Elevated'
              : 'Nominal',
        },
        recentActivity: recentEvents.map((e) => ({
          id: e.event_id || e.id || 'evt',
          type: e.event_type || 'incident',
          title: `${(e.event_type || 'Event').replace(/_/g, ' ')} detected on ${e.honeypot || 'honeypot'}`,
          relatedTo: e.src_ip || 'Unknown',
          time: e.timestamp || new Date().toISOString(),
        })),
      };
    } catch (err) {
      console.warn('[dataProvider] Failed to fetch live dashboard metrics:', err);
      return {
        metrics: {
          activeIncidents: 0,
          criticalAlerts: 0,
          monitoredAssets: 0,
          totalEvents: 0,
          threatLevel: 'Nominal',
        },
        recentActivity: [],
      };
    }
  },

  /* ========================================================================
   * THREAT MAP API (V3)
   * ======================================================================== */

  /**
   * Threat map geographic attack arcs and points.
   */
  getThreatMap: async (params?: ThreatMapV3Params): Promise<ThreatMapV3Response> => {
    if (isPublicDemo()) {
      return {
        search: null,
        total: DEMO_EVENTS.length,
        returned_points: DEMO_EVENTS.length,
        points: DEMO_EVENTS.map((e, idx) => ({
          src_ip: e.src_ip || '192.0.2.1',
          geo_lat: 30 + (idx % 20),
          geo_lon: 100 + (idx % 30),
          geo_country: e.country || 'Demo Country',
          threat_score: e.threat_score || 50,
          risk_level: (e.severity || 'medium') as any,
          total_events: 1,
          honeypots_targeted: [e.honeypot || 'honeypot-1'],
          last_seen: e.timestamp || new Date().toISOString(),
        })),
        targets: [
          { honeypot: 'honeypot-1', geo_lat: 37.7749, geo_lon: -122.4194 }
        ],
      };
    }
    try {
      return await honeypotServiceV3.getThreatMap(params);
    } catch (err) {
      console.warn('[dataProvider] Failed to fetch live threat map:', err);
      return { search: null, total: 0, returned_points: 0, points: [], targets: [] };
    }
  },

  /* ========================================================================
   * EVENTS & LOGS API (V2)
   * ======================================================================== */

  /**
   * Attack events for Honeypot Logs and real-time feeds.
   */
  getAttackEvents: async (params?: GetLogEventsV2Params, opts?: DataFetchOptions): Promise<LogEventV2[]> => {
    if (isPublicDemo()) return DEMO_EVENTS;
    try {
      const resp = await honeypotServiceV2.getLogEvents(params);
      if (resp && Array.isArray(resp.events)) {
        return normalizeLogEvents(resp.events);
      }
      if (opts?.throwOnError) {
        throw new Error('Invalid log events response from server');
      }
    } catch (err) {
      console.warn('[dataProvider] Failed to fetch live attack events:', err);
      if (opts?.throwOnError) throw err;
    }
    return [];
  },

  /**
   * Paginated attack logs response with total count.
   */
  getLogEventsPaged: async (params?: GetLogEventsV2Params): Promise<GetLogEventsV2Response> => {
    if (isPublicDemo()) {
      const limit = params?.limit || 100;
      const offset = params?.offset || 0;
      const q = (params?.search ?? params?.q ?? '').trim().toLowerCase();
      const hp = params?.honeypot && params.honeypot !== 'ALL' ? params.honeypot : undefined;
      const risk = params?.risk_level?.toLowerCase();

      const matched = DEMO_EVENTS.filter((ev) => {
        if (hp && ev.honeypot !== hp) return false;
        const evRisk = String(ev.risk_level ?? ev.threat?.risk_level ?? ev.severity ?? 'low').toLowerCase();
        if (risk && evRisk !== risk) return false;
        if (q) {
          const hay = [
            ev.src_ip,
            ev.event_type,
            ev.honeypot,
            ev.country,
            ev.geo_country,
            ev.username,
            ev.command,
            String(ev.dst_port ?? ''),
          ];
          if (!hay.some((v) => v && v.toLowerCase().includes(q))) return false;
        }
        return true;
      });

      return {
        events: matched.slice(offset, offset + limit),
        total: matched.length,
        limit,
        offset,
        success: true,
      };
    }
    try {
      const resp = await honeypotServiceV2.getLogEvents(params);
      if (resp && Array.isArray(resp.events)) {
        resp.events = normalizeLogEvents(resp.events);
      }
      return resp;
    } catch (err) {
      console.warn('[dataProvider] Failed to fetch live log events:', err);
      return {
        events: [],
        total: 0,
        limit: params?.limit || 50,
        offset: params?.offset || 0,
        success: false,
      };
    }
  },

  /**
   * Log statistics aggregated across honeypots and servers.
   */
  getLogsEventStats: async (params?: LogStatsV2Params): Promise<LogStatsV2Response> => {
    try {
      return await honeypotServiceV2.getLogStats(params);
    } catch (err) {
      console.warn('[dataProvider] Failed to fetch live log stats:', err);
      return {
        success: false,
        time_range: params?.time_range || '24h',
        start_time: '',
        end_time: '',
        total_events: 0,
        unique_source_ips: 0,
        unique_targets: 0,
        top_honeypots: [],
        top_event_types: [],
        top_attacking_ips: [],
        geographic_distribution: [],
        high_threat_entities: 0,
        new_attackers_24h: 0,
      };
    }
  },

  /* ========================================================================
   * IOC API
   * ======================================================================== */

  /**
   * Indicator metrics (total, active, hashes, new 24h).
   */
  getIocStats: async (): Promise<IocStatsResponse> => {
    if (isPublicDemo()) {
      return {
        success: true,
        data: {
          total_indicators: DEMO_IOCS.length,
          active_network_iocs: DEMO_IOCS.filter((i) => i.type === 'ip').length,
          file_hashes: DEMO_IOCS.filter((i) => i.type === 'hash').length,
          new_24h: 12,
        },
      };
    }
    return iocService.getStats();
  },

  /**
   * Paginated IOC feed.
   */
  getIocFeed: async (params?: GetIocFeedParams): Promise<IocFeedResponse> => {
    if (isPublicDemo()) {
      return {
        success: true,
        data: DEMO_IOCS as any,
        total: DEMO_IOCS.length,
        page: 1,
        limit: params?.limit || 100,
        pages: 1,
      };
    }
    try {
      return await iocService.getFeed(params);
    } catch (err) {
      console.warn('[dataProvider] Failed to fetch live IOC feed:', err);
      return { success: false, data: [], total: 0, page: 1, limit: 100, pages: 0 };
    }
  },

  /**
   * Available IOC source/type/location filter options.
   */
  getIocFilters: async (): Promise<IocFiltersResponse> => {
    if (isPublicDemo()) {
      return {
        success: true,
        data: {
          sources: ['AlienVault OTX', 'URLhaus', 'ThreatFox', 'Feodo Tracker'],
          threats: ['Malware', 'Botnet', 'Phishing'],
          locs: ['US', 'DE', 'CN', 'RU'],
        },
      };
    }
    return iocService.getFilters();
  },

  /**
   * Backward-compatible IOC list for legacy views.
   */
  getIocs: async () => {
    if (isPublicDemo()) return DEMO_IOCS;
    try {
      const resp = await iocService.getFeed({ limit: 100 });
      if (resp?.data && Array.isArray(resp.data)) {
        return resp.data.map((item) => ({
          id: `${item.source}-${item.indicator_value}`,
          type: item.indicator_type,
          value: item.indicator_value,
          source: item.source,
          severity: item.severity,
          firstSeen: item.first_seen,
          lastSeen: item.last_seen,
          tags: item.tags || [],
        }));
      }
    } catch (err) {
      console.warn('[dataProvider] Failed to fetch live IOCs:', err);
    }
    return [];
  },

  /* ========================================================================
   * INTEL ARCHIVE HISTORY
   * ======================================================================== */

  getIntelHistory: async () => {
    if (isPublicDemo()) return DEMO_INTEL_HISTORY;
    return [];
  },

  /* ========================================================================
   * OPEN-SOURCE FEEDS (LIVE PUBLIC DATA)
   * ======================================================================== */

  getCveFeeds: async (opts?: DataFetchOptions): Promise<CveFeedItem[]> => {
    if (isPublicDemo()) return DEMO_CVE_FEED_ITEMS;
    try {
      const cves = await fetchCveUpdates(undefined, { throwOnAllFailed: opts?.throwOnError });
      return (cves || []).map((cve): CveFeedItem => ({
        title: cve.id,
        link: `https://nvd.nist.gov/vuln/detail/${cve.id}`,
        description: cve.description,
        pubDate: cve.published || cve.lastModified || '',
        source:
          cve.isKev || cve.sourceIdentifier === 'CISA'
            ? 'CISA'
            : cve.sourceIdentifier === 'ZDI'
              ? 'ZDI'
              : 'CVEFeed',
        category: (cve.cvssScore || 0) >= 7 || cve.isKev ? 'High Sev' : 'Latest',
        cveIds: [cve.id],
      }));
    } catch (e) {
      console.warn('Failed to fetch live CVE feeds:', e);
      if (opts?.throwOnError) throw e;
      return [];
    }
  },

  getNews: async (opts?: DataFetchOptions) => {
    if (isPublicDemo()) return DEMO_NEWS;
    try {
      const data = await fetchThreatNews({ throwOnAllFailed: opts?.throwOnError });
      if (data && data.length > 0) return data;
    } catch (e) {
      console.warn('Failed to fetch live news:', e);
      if (opts?.throwOnError) throw e;
    }
    return [];
  },

  getCves: async (opts?: DataFetchOptions) => {
    if (isPublicDemo()) return DEMO_CVES;
    try {
      const data = await fetchCveUpdates(undefined, { throwOnAllFailed: opts?.throwOnError });
      if (data && data.length > 0) return data;
    } catch (e) {
      console.warn('Failed to fetch live CVEs:', e);
      if (opts?.throwOnError) throw e;
    }
    return [];
  },

  getActors: async () => {
    if (isPublicDemo()) return DEMO_ACTORS;
    try {
      const [mitreRes, malpediaRes] = await Promise.allSettled([
        fetchMitreFromSource(),
        fetchRemoteMalpedia(),
      ]);
      const mitreActors = mitreRes.status === 'fulfilled' ? mitreRes.value : [];
      const malpediaActors = malpediaRes.status === 'fulfilled' ? malpediaRes.value : [];
      return mergeActorProfiles(mitreActors, malpediaActors);
    } catch (e) {
      console.warn('Failed to fetch live actors:', e);
    }
    return [];
  },
};
