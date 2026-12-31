import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Timer,
  XCircle,
} from 'lucide-react';
import {
  serviceHealthService,
  type DependencyCheck,
  type DependencyStatus,
  type EvaluatedWorker,
  type ServiceHealthReport,
  type WorkerHealthStatus,
} from '../../api/services/serviceHealthService';

function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (min < 60) return remSec > 0 ? `${min}m ${remSec}s` : `${min}m`;
  const hr = Math.floor(min / 60);
  const remMin = min % 60;
  if (hr < 24) return remMin > 0 ? `${hr}h ${remMin}m` : `${hr}h`;
  const days = Math.floor(hr / 24);
  return `${days}d ${hr % 24}h`;
}

function formatSeconds(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return '—';
  return formatDurationMs(sec * 1000);
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function statusPillClasses(status: DependencyStatus | WorkerHealthStatus | ServiceHealthReport['status']): string {
  switch (status) {
    case 'ok':
    case 'healthy':
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
    case 'degraded':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/40';
    case 'down':
      return 'bg-rose-500/15 text-rose-400 border-rose-500/40';
    case 'starting':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    case 'disabled':
    case 'unknown':
    default:
      return 'bg-neutral-800/80 text-neutral-400 border-neutral-700';
  }
}

function dependencyDisplayLabel(status: DependencyStatus, configured?: boolean): string {
  if (configured === false) return 'Not configured';
  if (status === 'ok') return 'Healthy';
  if (status === 'degraded') return 'Degraded';
  if (status === 'down') return 'Outage';
  return 'Unknown';
}

function workerDisplayLabel(worker: EvaluatedWorker): string {
  if (worker.status === 'healthy') return 'Healthy';
  if (worker.status === 'degraded') return worker.delayed ? 'Degraded · Delayed' : 'Degraded';
  if (worker.status === 'starting') return 'Starting';
  return 'Disabled';
}

interface DependencyCardProps {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  check: DependencyCheck;
}

const DependencyCard: React.FC<DependencyCardProps> = ({ title, subtitle, icon, check }) => (
  <div className="rounded-xl border border-neutral-800 bg-[#0c0d10] p-4 flex flex-col justify-between gap-3">
    <div className="flex items-start justify-between gap-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-300 shrink-0">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate">{title}</div>
          <div className="text-[11px] font-mono text-neutral-500 truncate">{subtitle}</div>
        </div>
      </div>
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider border shrink-0 ${statusPillClasses(
          check.status
        )}`}
      >
        {dependencyDisplayLabel(check.status, check.configured)}
      </span>
    </div>

    <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-800/70 text-[11px] font-mono">
      <span className="text-neutral-400 truncate" title={check.detail}>
        {check.detail}
      </span>
      <span className="text-neutral-300 shrink-0">
        {check.latencyMs !== null ? `${check.latencyMs}ms` : '—'}
      </span>
    </div>
  </div>
);

export const ServiceHealthView: React.FC = () => {
  const [report, setReport] = useState<ServiceHealthReport | null>(() => serviceHealthService.getCached().report);
  const [error, setError] = useState<string | null>(() => serviceHealthService.getCached().error);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [workerFilter, setWorkerFilter] = useState<'all' | 'degraded' | 'healthy' | 'disabled'>('all');
  const [search, setSearch] = useState('');

  const load = useCallback(async (force = true) => {
    setLoading(true);
    const snap = await serviceHealthService.fetchHealth(force);
    setReport(snap.report);
    setError(snap.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    load(false);
    const unsubscribe = serviceHealthService.subscribe((snap) => {
      setReport(snap.report);
      setError(snap.error);
    });
    return unsubscribe;
  }, [load]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      load(true);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, load]);

  const filteredWorkers = useMemo(() => {
    const workers = report?.workers ?? [];
    const query = search.trim().toLowerCase();
    return workers.filter((w) => {
      if (workerFilter === 'degraded' && w.status !== 'degraded') return false;
      if (workerFilter === 'healthy' && w.status !== 'healthy') return false;
      if (workerFilter === 'disabled' && w.status !== 'disabled') return false;
      if (!query) return true;
      return (
        w.label.toLowerCase().includes(query) ||
        w.name.toLowerCase().includes(query) ||
        w.category.toLowerCase().includes(query) ||
        w.reason.toLowerCase().includes(query)
      );
    });
  }, [report, workerFilter, search]);

  const bannerTheme = useMemo(() => {
    if (!report) {
      return {
        wrapper: 'border-neutral-800 bg-[#0c0d10]',
        icon: <Activity size={20} className="text-neutral-400" />,
        badge: 'bg-neutral-800 text-neutral-300 border-neutral-700',
        title: 'Checking Platform Telemetry…',
      };
    }
    if (report.status === 'down') {
      return {
        wrapper: 'border-rose-500/40 bg-rose-950/20',
        icon: <XCircle size={20} className="text-rose-400" />,
        badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
        title: 'Platform Outage Detected',
      };
    }
    if (report.status === 'degraded') {
      return {
        wrapper: 'border-amber-500/40 bg-amber-950/20',
        icon: <AlertTriangle size={20} className="text-amber-300" />,
        badge: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
        title: 'Shared Pipeline Degraded (API Healthy)',
      };
    }
    return {
      wrapper: 'border-emerald-500/30 bg-emerald-950/15',
      icon: <CheckCircle2 size={20} className="text-emerald-400" />,
      badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      title: 'All Shared Services Operational',
    };
  }, [report]);

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-[1440px] mx-auto">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <Activity size={20} className="text-accent shrink-0" />
            <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Platform Service Health
            </h1>
          </div>
          <p className="text-xs text-neutral-400">
            Track API availability, datastore health, telemetry ingestion lag, and background workers before escalating customer incidents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-neutral-800 bg-neutral-950 text-xs font-mono text-neutral-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="accent-[var(--color-accent)]"
            />
            <span>Auto-refresh (30s)</span>
          </label>
          <button
            type="button"
            onClick={() => load(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-700 bg-neutral-900 hover:bg-neutral-800 text-xs font-mono text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>{loading ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* API Error Alert */}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-mono text-rose-300 flex items-center gap-2.5">
          <ShieldAlert size={16} className="shrink-0" />
          <span>Failed to fetch service health: {error}</span>
        </div>
      )}

      {/* Overall Diagnosis Banner */}
      <div className={`rounded-xl border p-4 sm:p-5 ${bannerTheme.wrapper}`}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 shrink-0">{bannerTheme.icon}</div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-white">{bannerTheme.title}</h2>
                {report && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider border ${bannerTheme.badge}`}
                  >
                    {report.status}
                  </span>
                )}
                {report?.backgroundJobsDisabled && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider border bg-amber-500/15 text-amber-300 border-amber-500/40">
                    Jobs Disabled
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-300 leading-relaxed">
                {report?.summary ?? 'Waiting for initial response from /AdminRoutes/platform/service-health.'}
              </p>
            </div>
          </div>

          {report && (
            <div className="grid grid-cols-3 sm:flex sm:items-center gap-3 sm:gap-5 pt-2 lg:pt-0 border-t lg:border-t-0 border-neutral-800/70 text-[11px] font-mono shrink-0">
              <div>
                <div className="text-neutral-500">Workers OK</div>
                <div className="text-white font-bold">
                  {report.counts.workersHealthy}/{report.counts.workersTotal}
                </div>
              </div>
              <div>
                <div className="text-neutral-500">Degraded</div>
                <div className={report.counts.workersDegraded > 0 ? 'text-amber-300 font-bold' : 'text-white font-bold'}>
                  {report.counts.workersDegraded}
                </div>
              </div>
              <div>
                <div className="text-neutral-500">API Uptime</div>
                <div className="text-white font-bold">{formatSeconds(report.uptimeSeconds)}</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Shared Dependencies */}
      {report && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <DependencyCard
            title="REST API"
            subtitle="HTTP handler & auth"
            icon={<Server size={15} />}
            check={report.dependencies.api}
          />
          <DependencyCard
            title="PostgreSQL"
            subtitle="Accounts, RBAC & fleet"
            icon={<Database size={15} />}
            check={report.dependencies.postgres}
          />
          <DependencyCard
            title="ClickHouse"
            subtitle="Telemetry & IOC store"
            icon={<Cpu size={15} />}
            check={report.dependencies.clickhouse}
          />
          <DependencyCard
            title="Portainer"
            subtitle="Container edge control"
            icon={<Clock size={15} />}
            check={report.dependencies.portainer}
          />
        </div>
      )}

      {/* Ingestion Lag & Fleet Telemetry */}
      {report && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Ingestion Lag Panel */}
          <div className="rounded-xl border border-neutral-800 bg-[#0c0d10] p-4 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">Telemetry Ingestion &amp; Processing Lag</h3>
                <p className="text-[11px] font-mono text-neutral-400 mt-0.5">{report.ingestion.reason}</p>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider border shrink-0 ${statusPillClasses(
                  report.ingestion.status
                )}`}
              >
                {dependencyDisplayLabel(report.ingestion.status)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
              <div className="rounded-lg bg-neutral-950 border border-neutral-800/80 p-3">
                <div className="text-[10px] text-neutral-500 uppercase">Events (15m)</div>
                <div className="text-base font-bold text-white mt-0.5">{report.ingestion.eventsLast15m}</div>
              </div>
              <div className="rounded-lg bg-neutral-950 border border-neutral-800/80 p-3">
                <div className="text-[10px] text-neutral-500 uppercase">Last Ingest Age</div>
                <div className="text-base font-bold text-white mt-0.5">
                  {formatSeconds(report.ingestion.secondsSinceLastIngest)}
                </div>
              </div>
              <div className="rounded-lg bg-neutral-950 border border-neutral-800/80 p-3">
                <div className="text-[10px] text-neutral-500 uppercase">Avg / Max Lag (15m)</div>
                <div className="text-sm font-bold text-white mt-1">
                  {formatDurationMs(report.ingestion.avgIngestLagMsLast15m)} /{' '}
                  {formatDurationMs(report.ingestion.maxIngestLagMsLast15m)}
                </div>
              </div>
              <div className="rounded-lg bg-neutral-950 border border-neutral-800/80 p-3">
                <div className="text-[10px] text-neutral-500 uppercase">Pending Agg (1h)</div>
                <div
                  className={`text-base font-bold mt-0.5 ${
                    report.ingestion.pendingAggregationIpsLastHour > 0 ? 'text-amber-300' : 'text-white'
                  }`}
                >
                  {report.ingestion.pendingAggregationIpsLastHour} IPs
                </div>
              </div>
              <div className="rounded-lg bg-neutral-950 border border-neutral-800/80 p-3">
                <div className="text-[10px] text-neutral-500 uppercase">Oldest Pending Age</div>
                <div className="text-base font-bold text-white mt-0.5">
                  {formatSeconds(report.ingestion.oldestPendingAggregationSeconds)}
                </div>
              </div>
              <div className="rounded-lg bg-neutral-950 border border-neutral-800/80 p-3">
                <div className="text-[10px] text-neutral-500 uppercase">Last Aggregation</div>
                <div className="text-base font-bold text-white mt-0.5">
                  {formatSeconds(report.ingestion.secondsSinceLastAggregation)}
                </div>
              </div>
            </div>

            {report.ingestion.lastRuntimeError && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] font-mono text-rose-300">
                Last batch error ({formatTime(report.ingestion.lastRuntimeErrorAt)}):{' '}
                {report.ingestion.lastRuntimeError}
              </div>
            )}
          </div>

          {/* Fleet Coverage & Runtime Batches */}
          <div className="rounded-xl border border-neutral-800 bg-[#0c0d10] p-4 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-white">Sensor Fleet &amp; Pipeline Counters</h3>
              <p className="text-[11px] font-mono text-neutral-400 mt-0.5">
                Compare global shipper heartbeats against individual tenant outages.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
              <div className="rounded-lg bg-neutral-950 border border-neutral-800/80 p-3">
                <div className="text-[10px] text-neutral-500 uppercase">Active Shippers</div>
                <div className="text-base font-bold text-white mt-0.5">{report.ingestion.activeShippers}</div>
              </div>
              <div className="rounded-lg bg-neutral-950 border border-neutral-800/80 p-3">
                <div className="text-[10px] text-neutral-500 uppercase">Reporting (15m)</div>
                <div className="text-base font-bold text-emerald-400 mt-0.5">
                  {report.ingestion.reportingShippersLast15m}
                </div>
              </div>
              <div className="rounded-lg bg-neutral-950 border border-neutral-800/80 p-3">
                <div className="text-[10px] text-neutral-500 uppercase">Stale Shippers</div>
                <div
                  className={`text-base font-bold mt-0.5 ${
                    report.ingestion.staleShippers > 0 ? 'text-amber-300' : 'text-white'
                  }`}
                >
                  {report.ingestion.staleShippers}
                </div>
              </div>
              <div className="rounded-lg bg-neutral-950 border border-neutral-800/80 p-3">
                <div className="text-[10px] text-neutral-500 uppercase">Agents Online</div>
                <div className="text-base font-bold text-emerald-400 mt-0.5">{report.ingestion.onlineAgents}</div>
              </div>
              <div className="rounded-lg bg-neutral-950 border border-neutral-800/80 p-3">
                <div className="text-[10px] text-neutral-500 uppercase">Agents Offline / Err</div>
                <div
                  className={`text-base font-bold mt-0.5 ${
                    report.ingestion.offlineAgents + report.ingestion.errorAgents > 0
                      ? 'text-amber-300'
                      : 'text-white'
                  }`}
                >
                  {report.ingestion.offlineAgents} / {report.ingestion.errorAgents}
                </div>
              </div>
              <div className="rounded-lg bg-neutral-950 border border-neutral-800/80 p-3">
                <div className="text-[10px] text-neutral-500 uppercase">Ingest Batches</div>
                <div className="text-sm font-bold text-white mt-1">
                  {report.ingestion.runtimeBatchesSucceeded} ok /{' '}
                  <span className={report.ingestion.runtimeBatchesFailed > 0 ? 'text-rose-400' : 'text-neutral-400'}>
                    {report.ingestion.runtimeBatchesFailed} fail
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Background Workers Section */}
      {report && (
        <div className="rounded-xl border border-neutral-800 bg-[#0c0d10] p-4 space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-2">
              <Timer size={16} className="text-accent shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-white">Background Workers</h3>
                <p className="text-[11px] font-mono text-neutral-400">
                  Workers turn degraded when overdue past their staleness threshold or after consecutive failures.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter workers…"
                  className="w-full sm:w-48 pl-8 pr-3 py-1.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs font-mono text-white focus:border-accent focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {(['all', 'degraded', 'healthy', 'disabled'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setWorkerFilter(tab)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono capitalize border transition-colors cursor-pointer ${
                      workerFilter === tab
                        ? 'bg-accent/15 text-accent border-accent/40'
                        : 'bg-neutral-950 text-neutral-400 border-neutral-800 hover:text-white'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredWorkers.length === 0 ? (
            <div className="py-8 text-center text-xs font-mono text-neutral-500">
              No workers match the active filter.
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {filteredWorkers.map((w) => (
                  <div
                    key={w.name}
                    className="rounded-lg border border-neutral-800 bg-neutral-950 p-3 space-y-2 text-xs font-mono"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-sans text-sm font-semibold text-white">{w.label}</div>
                        <div className="text-[10px] text-neutral-500">
                          {w.name} · {w.category}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] uppercase border shrink-0 ${statusPillClasses(
                          w.status
                        )}`}
                      >
                        {workerDisplayLabel(w)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-neutral-400 pt-1">
                      <div>Interval: {formatDurationMs(w.expectedIntervalMs)}</div>
                      <div>Lag: {formatDurationMs(w.lagMs)} / {formatDurationMs(w.staleAfterMs)}</div>
                      <div>Runs: {w.runCount} ({w.failureCount} fail)</div>
                      <div>Last OK: {formatTime(w.lastSuccessAt)}</div>
                    </div>
                    <div className="text-[11px] text-neutral-300 pt-1 border-t border-neutral-800/80">
                      {w.reason}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <table data-records="ServiceHealth" className="w-full text-left border-collapse text-xs font-mono">
                  <thead>
                    <tr className="border-b border-neutral-800 text-[10px] uppercase tracking-wider text-neutral-500">
                      <th className="py-2.5 pr-4">Worker</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 pr-4">Cadence</th>
                      <th className="py-2.5 pr-4">Lag / Threshold</th>
                      <th className="py-2.5 pr-4">Last Success</th>
                      <th className="py-2.5 pr-4">Runs / Fails</th>
                      <th className="py-2.5">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/70">
                    {filteredWorkers.map((w) => (
                      <tr key={w.name} className="hover:bg-neutral-900/40">
                        <td data-field="Worker" className="py-3 pr-4">
                          <div className="font-sans text-xs font-semibold text-white">{w.label}</div>
                          <div className="text-[10px] text-neutral-500">
                            {w.name} · {w.category}
                          </div>
                        </td>
                        <td data-field="Status" className="py-3 pr-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider border ${statusPillClasses(
                              w.status
                            )}`}
                          >
                            {workerDisplayLabel(w)}
                          </span>
                        </td>
                        <td data-field="Cadence" className="py-3 pr-4 text-neutral-300 whitespace-nowrap">
                          {formatDurationMs(w.expectedIntervalMs)}
                        </td>
                        <td data-field="Lag / Threshold" className="py-3 pr-4 whitespace-nowrap">
                          <span className={w.delayed ? 'text-amber-300 font-semibold' : 'text-neutral-300'}>
                            {formatDurationMs(w.lagMs)}
                          </span>
                          <span className="text-neutral-500"> / {formatDurationMs(w.staleAfterMs)}</span>
                        </td>
                        <td data-field="Last Success" className="py-3 pr-4 text-neutral-300 whitespace-nowrap">
                          {formatTime(w.lastSuccessAt)}
                        </td>
                        <td data-field="Runs / Fails" className="py-3 pr-4 whitespace-nowrap">
                          <span className="text-neutral-200">{w.runCount}</span>
                          <span className="text-neutral-500"> / </span>
                          <span className={w.failureCount > 0 ? 'text-rose-400 font-semibold' : 'text-neutral-400'}>
                            {w.failureCount}
                          </span>
                        </td>
                        <td data-field="Detail" className="py-3 text-neutral-300 max-w-sm truncate" title={w.reason}>
                          {w.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Recent Failed Jobs Log */}
      {report && (
        <div className="rounded-xl border border-neutral-800 bg-[#0c0d10] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">Recent Failed Background Jobs</h3>
              <p className="text-[11px] font-mono text-neutral-400">
                Retains the most recent job execution errors captured since backend startup.
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono border border-neutral-800 bg-neutral-950 text-neutral-300">
              {report.failedJobs.length} recorded
            </span>
          </div>

          {report.failedJobs.length === 0 ? (
            <div className="py-6 text-center text-xs font-mono text-neutral-500 border border-dashed border-neutral-800 rounded-lg">
              No failed background jobs recorded.
            </div>
          ) : (
            <div className="space-y-2">
              {report.failedJobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-lg border border-rose-500/25 bg-rose-950/10 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs font-mono"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-sans font-semibold text-white">{job.label}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-neutral-400">
                        {job.category}
                      </span>
                      {job.count && job.count > 1 && (
                        <span className="text-[10px] text-rose-300">({job.count} errors)</span>
                      )}
                    </div>
                    <div className="text-[11px] text-rose-300 break-words">{job.error}</div>
                  </div>
                  <div className="text-[11px] text-neutral-400 shrink-0 sm:text-right">
                    <div>{formatTime(job.failedAt)}</div>
                    {job.durationMs !== null && <div>Duration: {formatDurationMs(job.durationMs)}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ServiceHealthView;
