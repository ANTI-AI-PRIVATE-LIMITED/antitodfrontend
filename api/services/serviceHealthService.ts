import api from '../client';
import { API_ENDPOINTS } from '../../config/config';

export type ServiceOverallStatus = 'ok' | 'degraded' | 'down';
export type DependencyStatus = 'ok' | 'degraded' | 'down' | 'unknown';
export type WorkerHealthStatus = 'healthy' | 'degraded' | 'starting' | 'disabled';
export type IncidentScope =
  | 'shared_healthy_check_customer'
  | 'platform_degraded'
  | 'platform_down';

export interface DependencyCheck {
  status: DependencyStatus;
  latencyMs: number | null;
  detail: string;
  checkedAt: string;
  configured?: boolean;
  version?: string;
}

export interface EvaluatedWorker {
  name: string;
  label: string;
  category: string;
  status: WorkerHealthStatus;
  delayed: boolean;
  reason: string;
  expectedIntervalMs: number;
  staleAfterMs: number;
  lagMs: number | null;
  running: boolean;
  runningForMs: number | null;
  lastStartedAt: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastDurationMs: number | null;
  runCount: number;
  successCount: number;
  failureCount: number;
  consecutiveFailures: number;
  lastError: string | null;
  lastResultSummary: string | null;
  disableReason: string | null;
}

export interface FailedJobRecord {
  id: string;
  worker: string;
  label: string;
  category: string;
  failedAt: string;
  durationMs: number | null;
  error: string;
  count?: number;
}

export interface IngestionHealth {
  status: DependencyStatus;
  reason: string;
  eventsLast15m: number;
  lastIngestAt: string | null;
  secondsSinceLastIngest: number | null;
  lastEventTimestampAt: string | null;
  avgIngestLagMsLast15m: number | null;
  maxIngestLagMsLast15m: number | null;
  pendingAggregationIpsLastHour: number;
  oldestPendingAggregationSeconds: number | null;
  lastAggregatedAt: string | null;
  secondsSinceLastAggregation: number | null;
  activeShippers: number;
  reportingShippersLast15m: number;
  staleShippers: number;
  onlineAgents: number;
  offlineAgents: number;
  pendingAgents: number;
  errorAgents: number;
  runtimeBatchesSucceeded: number;
  runtimeBatchesFailed: number;
  runtimeEventsIngested: number;
  lastRuntimeIngestAt: string | null;
  lastRuntimeErrorAt: string | null;
  lastRuntimeError: string | null;
}

export interface ServiceHealthReport {
  status: ServiceOverallStatus;
  incidentScope: IncidentScope;
  summary: string;
  checkedAt: string;
  uptimeSeconds: number;
  backgroundJobsDisabled: boolean;
  counts: {
    workersTotal: number;
    workersHealthy: number;
    workersDegraded: number;
    workersStarting: number;
    workersDisabled: number;
    failedJobsRecorded: number;
  };
  dependencies: {
    api: DependencyCheck;
    postgres: DependencyCheck;
    clickhouse: DependencyCheck;
    portainer: DependencyCheck;
  };
  ingestion: IngestionHealth;
  workers: EvaluatedWorker[];
  failedJobs: FailedJobRecord[];
}

export interface ServiceHealthSnapshot {
  report: ServiceHealthReport | null;
  error: string | null;
  fetchedAt: number;
}

export interface StatusPresentation {
  tone: 'ok' | 'degraded' | 'down' | 'neutral';
  headerLabel: string;
  sidebarTitle: string;
  sidebarSubtitle: string;
  ingestionLabel: string;
}

const CACHE_TTL_MS = 15_000;

let cachedSnapshot: ServiceHealthSnapshot = {
  report: null,
  error: null,
  fetchedAt: 0,
};
let inFlightRequest: Promise<ServiceHealthSnapshot> | null = null;
const listeners = new Set<(snapshot: ServiceHealthSnapshot) => void>();

function notifyListeners(snapshot: ServiceHealthSnapshot): void {
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function getStatusPresentation(
  report: ServiceHealthReport | null,
  opts?: { error?: string | null; isDemo?: boolean; isCustomer?: boolean }
): StatusPresentation {
  if (opts?.isDemo) {
    return {
      tone: 'ok',
      headerLabel: 'Demo Mode',
      sidebarTitle: 'Simulated',
      sidebarSubtitle: 'Public demo telemetry',
      ingestionLabel: 'Simulated',
    };
  }

  if (opts?.isCustomer) {
    return {
      tone: 'ok',
      headerLabel: 'Connected',
      sidebarTitle: 'Workspace',
      sidebarSubtitle: 'Tenant services active',
      ingestionLabel: 'Connected',
    };
  }

  if (opts?.error && !report) {
    return {
      tone: 'down',
      headerLabel: 'Unreachable',
      sidebarTitle: 'API Offline',
      sidebarSubtitle: 'Service health check failed',
      ingestionLabel: 'Unavailable',
    };
  }

  if (!report) {
    return {
      tone: 'neutral',
      headerLabel: 'Checking…',
      sidebarTitle: 'Checking…',
      sidebarSubtitle: 'Inspecting shared pipeline',
      ingestionLabel: 'Checking…',
    };
  }

  if (report.status === 'down') {
    return {
      tone: 'down',
      headerLabel: 'Outage',
      sidebarTitle: 'Platform Down',
      sidebarSubtitle: 'Shared datastore unreachable',
      ingestionLabel: report.ingestion.status === 'down' ? 'Unavailable' : 'Stopped',
    };
  }

  if (report.status === 'degraded') {
    const degradedCount = report.counts.workersDegraded;
    const subParts: string[] = [];
    if (degradedCount > 0) subParts.push(`${degradedCount} worker${degradedCount > 1 ? 's' : ''} degraded`);
    if (report.ingestion.status === 'degraded') subParts.push('ingestion lag');
    if (report.dependencies.portainer.status === 'down') subParts.push('Portainer offline');
    return {
      tone: 'degraded',
      headerLabel: 'Degraded',
      sidebarTitle: 'Degraded',
      sidebarSubtitle: subParts.length ? subParts.join(' · ') : 'Shared pipeline issue',
      ingestionLabel:
        report.ingestion.status === 'ok'
          ? 'Active'
          : report.ingestion.status === 'degraded'
          ? 'Degraded'
          : 'Unavailable',
    };
  }

  return {
    tone: 'ok',
    headerLabel: 'Operational',
    sidebarTitle: 'Operational',
    sidebarSubtitle: `${report.counts.workersHealthy}/${report.counts.workersTotal} workers healthy`,
    ingestionLabel: report.ingestion.eventsLast15m > 0 ? 'Active' : 'Idle (OK)',
  };
}

export function clearServiceHealthCache(): void {
  cachedSnapshot = { report: null, error: null, fetchedAt: 0 };
  inFlightRequest = null;
}

export const serviceHealthService = {
  getCached(): ServiceHealthSnapshot {
    return cachedSnapshot;
  },

  subscribe(listener: (snapshot: ServiceHealthSnapshot) => void): () => void {
    listeners.add(listener);
    if (cachedSnapshot.fetchedAt > 0) {
      listener(cachedSnapshot);
    }
    return () => {
      listeners.delete(listener);
    };
  },

  async fetchHealth(force = false): Promise<ServiceHealthSnapshot> {
    const now = Date.now();
    if (!force && cachedSnapshot.report && now - cachedSnapshot.fetchedAt < CACHE_TTL_MS) {
      return cachedSnapshot;
    }

    if (inFlightRequest) {
      return inFlightRequest;
    }

    inFlightRequest = (async () => {
      try {
        const res = await api.get<ServiceHealthReport>(API_ENDPOINTS.PLATFORM_SERVICE_HEALTH);
        cachedSnapshot = {
          report: res.data,
          error: null,
          fetchedAt: Date.now(),
        };
      } catch (err: any) {
        const message =
          err?.response?.data?.message || err?.message || 'Unable to reach service health endpoint';
        cachedSnapshot = {
          report: force ? null : cachedSnapshot.report,
          error: message,
          fetchedAt: Date.now(),
        };
      } finally {
        inFlightRequest = null;
        notifyListeners(cachedSnapshot);
      }
      return cachedSnapshot;
    })();

    return inFlightRequest;
  },
};
