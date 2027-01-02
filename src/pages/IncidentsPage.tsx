import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Clock,
  Plus,
  RefreshCw,
  Siren,
  User,
  X,
} from 'lucide-react';
import WorkspaceState from '../components/common/WorkspaceState';
import PageHeader from '../components/layout/PageHeader';
import { useAuth } from '../../contexts/AuthContext';
import { handleApiError } from '../../api/client';
import { isPublicDemo } from '../utils/demoMode';
import { computeClientRiskBreakdown } from '../utils/riskScoring';
import { RiskScoreBreakdownCard } from '../components/risk/RiskScoreBreakdownCard';
import { agentService, type ServerOverviewItem } from '../../api/services/agentService';
import {
  incidentsService,
  type CaseDetailResponse,
  type CaseSeverity,
  type CaseStatus,
  type CaseSummary,
} from '../../api/services/incidentsService';
import { rbacService, type RbacUser } from '../../api/services/rbacService';

interface IncidentsPageProps {
  onNavigate?: (viewId: string) => void;
}

type StatusTab = 'all' | CaseStatus;

const STATUS_TABS: Array<{ id: StatusTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'investigating', label: 'Investigating' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'closed', label: 'Closed' },
];

const SEVERITIES: CaseSeverity[] = ['low', 'medium', 'high', 'critical'];
const STATUSES: CaseStatus[] = ['open', 'investigating', 'resolved', 'closed', 'reopened'];

function severityBadgeClass(sev: CaseSeverity): string {
  switch (sev) {
    case 'critical':
      return 'bg-red-950/80 text-red-300 border-red-500/40';
    case 'high':
      return 'bg-amber-950/80 text-amber-300 border-amber-500/40';
    case 'medium':
      return 'bg-yellow-950/70 text-yellow-300 border-yellow-500/35';
    default:
      return 'bg-sky-950/70 text-sky-300 border-sky-500/35';
  }
}

function statusBadgeClass(status: CaseStatus): string {
  switch (status) {
    case 'open':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/35';
    case 'investigating':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    case 'resolved':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    case 'closed':
      return 'bg-neutral-500/15 text-neutral-400 border-neutral-500/35';
    default:
      return 'bg-purple-500/15 text-purple-300 border-purple-500/35';
  }
}

function formatAge(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function formatFullTimestamp(iso: string | null): string {
  if (!iso) return 'Unknown';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildDemoIncidents(): CaseSummary[] {
  const critBreakdown = computeClientRiskBreakdown({
    entityType: 'incident',
    entityValue: 'demo-case-crit',
    signals: [
      { signalType: 'ssh_bruteforce', label: 'SSH Brute Force', weight: 30 },
      { signalType: 'reverse_shell', label: 'Reverse Shell', weight: 35 },
    ],
    fallbackSeverity: 'high',
    telemetry: { totalEvents: 38, uniqueSessions: 5, commandCount: 2, honeypotsTargetedCount: 2, hasGeo: true, hasAsn: true },
    externalIntel: { abuseipdbChecked: true, abuseConfidenceScore: 92, otxChecked: true, otxPulseCount: 2 },
    affectedAssets: [
      {
        serverId: 'demo-edge-sensor-01',
        hostname: 'us-west-honeypot-01',
        importance: 'critical',
        role: 'Primary Production Edge',
        matchedBy: 'incident_asset',
      },
    ],
  });
  const unclassifiedBreakdown = computeClientRiskBreakdown({
    entityType: 'incident',
    entityValue: 'demo-case-unset',
    signals: [{ signalType: 'ssh_bruteforce', label: 'SSH Brute Force', weight: 30 }],
    fallbackSeverity: 'high',
    telemetry: { totalEvents: 6, uniqueSessions: 1, commandCount: 0, honeypotsTargetedCount: 1, hasGeo: true, hasAsn: false },
    externalIntel: null,
    affectedAssets: [
      {
        serverId: 'demo-edge-sensor-02',
        hostname: 'eu-central-decoy-02',
        importance: null,
        role: null,
        matchedBy: 'incident_asset',
      },
    ],
  });

  return [
    {
      caseId: 'demo-case-crit',
      customerId: 'demo-sandbox',
      title: 'Reverse shell & SSH burst from 185.15.20.10 targeting prod edge',
      severity: 'high',
      status: 'investigating',
      ownerAdminId: 'demo@xyberah.com',
      createdByAdminId: 'demo@xyberah.com',
      resolutionNotes: null,
      affectedServerId: 'demo-edge-sensor-01',
      sourceIp: '185.15.20.10',
      affectedServer: {
        serverId: 'demo-edge-sensor-01',
        hostname: 'us-west-honeypot-01',
        importance: 'critical',
        role: 'Primary Production Edge',
      },
      priorityScore: critBreakdown.priorityScore,
      priorityLevel: critBreakdown.priorityLevel,
      riskBreakdown: critBreakdown,
      createdAt: '2026-12-28T08:30:00.000Z',
      updatedAt: '2026-12-29T09:10:00.000Z',
      resolvedAt: null,
      closedAt: null,
    },
    {
      caseId: 'demo-case-unset',
      customerId: 'demo-sandbox',
      title: 'Repeated SSH login probes from 193.187.112.44 on eu-central-decoy-02',
      severity: 'high',
      status: 'open',
      ownerAdminId: null,
      createdByAdminId: 'demo@xyberah.com',
      resolutionNotes: null,
      affectedServerId: 'demo-edge-sensor-02',
      sourceIp: '193.187.112.44',
      affectedServer: {
        serverId: 'demo-edge-sensor-02',
        hostname: 'eu-central-decoy-02',
        importance: null,
        role: null,
      },
      priorityScore: unclassifiedBreakdown.priorityScore,
      priorityLevel: unclassifiedBreakdown.priorityLevel,
      riskBreakdown: unclassifiedBreakdown,
      createdAt: '2026-12-29T07:15:00.000Z',
      updatedAt: '2026-12-29T07:15:00.000Z',
      resolvedAt: null,
      closedAt: null,
    },
  ];
}

export default function IncidentsPage({ onNavigate }: IncidentsPageProps) {
  const { admin } = useAuth();
  const demoMode = isPublicDemo();
  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [sortByPriority, setSortByPriority] = useState(true);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [servers, setServers] = useState<ServerOverviewItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loadingList, setLoadingList] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CaseDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [teammates, setTeammates] = useState<RbacUser[]>([]);
  const [showAssignMenu, setShowAssignMenu] = useState(false);
  const assignMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showAssignMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (assignMenuRef.current && !assignMenuRef.current.contains(e.target as Node)) {
        setShowAssignMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAssignMenu(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showAssignMenu]);
  const [noteText, setNoteText] = useState('');
  const [resolutionDraft, setResolutionDraft] = useState('');
  const [pendingStatus, setPendingStatus] = useState<CaseStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSeverity, setNewSeverity] = useState<CaseSeverity>('medium');
  const [newServerId, setNewServerId] = useState('');
  const [newSourceIp, setNewSourceIp] = useState('');

  const [listFailed, setListFailed] = useState(false);
  const listRequest = useRef(0);
  const loadCases = useCallback(async () => {
    const request = ++listRequest.current;
    if (demoMode) {
      const sample = buildDemoIncidents().filter((c) => statusTab === 'all' || c.status === statusTab);
      if (sortByPriority) {
        sample.sort((a, b) => (b.priorityScore ?? 0) - (a.priorityScore ?? 0));
      } else {
        sample.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      }
      setCases(sample);
      setTotal(sample.length);
      setListFailed(false);
      setLoadingList(false);
      setError(null);
      return;
    }
    setLoadingList(true);
    setListFailed(false);
    setError(null);
    try {
      const result = await incidentsService.list({
        status: statusTab === 'all' ? undefined : statusTab,
        sortBy: sortByPriority ? 'priority' : 'recent',
        limit: 50,
      });
      if (request !== listRequest.current) return;
      setCases(result.cases);
      setTotal(result.total);
    } catch (err) {
      if (request !== listRequest.current) return;
      setListFailed(true);
      setError(handleApiError(err));
    } finally {
      if (request === listRequest.current) setLoadingList(false);
    }
  }, [demoMode, sortByPriority, statusTab]);

  useEffect(() => {
    void loadCases();
  }, [loadCases]);

  useEffect(() => {
    if (demoMode) return;
    rbacService
      .listUsers()
      .then(setTeammates)
      .catch(() => setTeammates([]));
    agentService
      .getServersOverview()
      .then((res) => setServers(res.servers || []))
      .catch(() => setServers([]));
  }, [demoMode]);

  const detailRequest = useRef(0);
  const loadDetail = useCallback(async (caseId: string) => {
    const request = ++detailRequest.current;
    if (demoMode) {
      const match = buildDemoIncidents().find((c) => c.caseId === caseId) ?? null;
      if (match) {
        setDetail({
          case: match,
          timeline: [
            {
              auditId: 'demo-aud-1',
              action: 'case.create',
              actorAdminId: 'demo',
              actorEmail: 'demo@xyberah.com',
              summary: `Opened case "${match.title}" (${match.severity})`,
              before: null,
              after: null,
              createdAt: match.createdAt,
            },
          ],
          linkedAlerts: [],
        });
        setResolutionDraft('');
      } else {
        setDetail(null);
      }
      setLoadingDetail(false);
      return;
    }
    setLoadingDetail(true);
    try {
      const result = await incidentsService.get(caseId);
      if (request !== detailRequest.current) return;
      setDetail(result);
      setResolutionDraft(result.case.resolutionNotes ?? '');
    } catch (err) {
      if (request === detailRequest.current) setError(handleApiError(err));
    } finally {
      if (request === detailRequest.current) setLoadingDetail(false);
    }
  }, [demoMode]);

  useEffect(() => {
    setDetail(null);
    if (selectedId) void loadDetail(selectedId);
    return () => { detailRequest.current++; };
  }, [selectedId, loadDetail]);

  const stats = useMemo(() => {
    const open = cases.filter((c) => c.status === 'open').length;
    const investigating = cases.filter((c) => c.status === 'investigating').length;
    return { total, open, investigating };
  }, [cases, total]);

  const handleCreate = async () => {
    if (!newTitle.trim() || demoMode) return;
    setBusy(true);
    try {
      const created = await incidentsService.create({
        title: newTitle.trim(),
        severity: newSeverity,
        affectedServerId: newServerId || null,
        sourceIp: newSourceIp.trim() || null,
      });
      setShowCreate(false);
      setNewTitle('');
      setNewSeverity('medium');
      setNewServerId('');
      setNewSourceIp('');
      await loadCases();
      setSelectedId(created.caseId);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const refreshAfterMutation = async (caseId: string) => {
    await Promise.all([loadCases(), loadDetail(caseId)]);
  };

  const handleAssign = async (ownerAdminId: string | null) => {
    if (!detail) return;
    setBusy(true);
    setShowAssignMenu(false);
    try {
      await incidentsService.assign(detail.case.caseId, ownerAdminId);
      await refreshAfterMutation(detail.case.caseId);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSeverity = async (severity: CaseSeverity) => {
    if (!detail) return;
    setBusy(true);
    try {
      await incidentsService.updateSeverity(detail.case.caseId, severity);
      await refreshAfterMutation(detail.case.caseId);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const requestStatus = (status: CaseStatus) => {
    if (status === 'resolved' || status === 'closed') {
      setPendingStatus(status);
      return;
    }
    void commitStatus(status);
  };

  const commitStatus = async (status: CaseStatus, notes?: string) => {
    if (!detail) return;
    setBusy(true);
    try {
      await incidentsService.updateStatus(detail.case.caseId, status, notes);
      setPendingStatus(null);
      await refreshAfterMutation(detail.case.caseId);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAddNote = async () => {
    if (!detail || !noteText.trim()) return;
    setBusy(true);
    try {
      await incidentsService.addNote(detail.case.caseId, noteText.trim());
      setNoteText('');
      await loadDetail(detail.case.caseId);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const ownerLabel = (ownerAdminId: string | null): string => {
    if (!ownerAdminId) return 'Unassigned';
    const match = teammates.find((t) => t.AdminID === ownerAdminId);
    if (match) return match.AdminEmail;
    if (admin?.AdminID === ownerAdminId) return 'You';
    return ownerAdminId;
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--at-bg)]">
      <PageHeader
        breadcrumbs={[{ label: 'System' }, { label: 'Incident Management' }]}
        title="Incident Management"
        description={`${stats.total} cases · ${stats.open} open · ${stats.investigating} investigating`}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadCases()}
              disabled={loadingList}
              className="at-btn at-btn-secondary at-btn-sm"
            >
              <RefreshCw size={13} className={loadingList ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button type="button" onClick={() => setShowCreate(true)} className="at-btn at-btn-primary at-btn-sm">
              <Plus size={13} />
              New Case
            </button>
          </div>
        }
      />

      {error && (
        <div className="mx-4 sm:mx-6 mt-3 flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          <AlertTriangle size={14} />
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="ml-auto">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="case-tabs flex-wrap" aria-label="Filter by case status" role="group">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={statusTab === tab.id}
            onClick={() => {
              if (tab.id !== statusTab) {
                setSelectedId(null);
                setCases([]);
                setStatusTab(tab.id);
              }
            }}
            className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${
              statusTab === tab.id
                ? 'bg-[var(--at-accent)]/15 border-[var(--at-accent)]/40 text-[var(--at-text)]'
                : 'bg-transparent border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setSortByPriority((v) => !v)}
          className={`ml-auto px-3 py-1.5 text-xs rounded-lg border font-mono transition-colors ${
            sortByPriority
              ? 'bg-[var(--at-accent)]/15 border-[var(--at-accent)]/40 text-[var(--at-text)]'
              : 'bg-transparent border-[var(--at-border)] text-neutral-400 hover:text-neutral-200'
          }`}
          title="Order incidents by combined Severity + Source Confidence + Asset Importance"
        >
          Sort: {sortByPriority ? 'Priority First' : 'Most Recent'}
        </button>
      </div>

      <div className={`case-workspace${selectedId ? ' has-selection' : ''}${!cases.length && !selectedId ? ' is-empty' : ''}`}>
        <div className="rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-[var(--at-border)]">
            {cases.length === 0 && (loadingList ? (
              <div className="workspace-state" role="status">Loading cases…</div>
            ) : listFailed ? (
              <WorkspaceState icon={<AlertTriangle />} title="Cases unavailable" description="Check your connection and try loading cases again.">
                <button className="at-btn at-btn-secondary" onClick={() => void loadCases()}>Try again</button>
              </WorkspaceState>
            ) : statusTab === 'all' ? (
              <WorkspaceState icon={<Siren />} title="No cases yet" description="Create a case to link alerts, assign an owner and track the response in a shared timeline.">
                <button className="at-btn at-btn-secondary" onClick={() => setShowCreate(true)}><Plus size={15} /> Create a case</button>
              </WorkspaceState>
            ) : (
              <WorkspaceState icon={<Check />} title="No matching cases" description="There are no cases with this status.">
                <button className="at-btn at-btn-secondary" onClick={() => setStatusTab('all')}>View all cases</button>
              </WorkspaceState>
            ))}
            {cases.map((c) => (
              <button
                key={c.caseId}
                type="button"
                aria-pressed={selectedId === c.caseId}
                onClick={() => setSelectedId(c.caseId)}
                className={`w-full text-left p-3 hover:bg-white/[0.03] transition-colors ${
                  selectedId === c.caseId ? 'bg-white/[0.05]' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-[var(--at-text)] line-clamp-2">{c.title}</span>
                  {typeof c.priorityScore === 'number' ? (
                    <span className="shrink-0 px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono font-bold text-white tabular-nums">
                      P{c.priorityScore}
                    </span>
                  ) : (
                    <Siren size={14} className="shrink-0 mt-0.5 text-neutral-500" />
                  )}
                </div>
                <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono uppercase ${severityBadgeClass(c.severity)}`}>
                    {c.severity}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono uppercase ${statusBadgeClass(c.status)}`}>
                    {c.status}
                  </span>
                  {c.affectedServer && (
                    <span className="px-1.5 py-0.5 rounded border border-white/10 bg-white/[0.03] text-[10px] font-mono text-neutral-300">
                      {c.affectedServer.hostname} ({c.affectedServer.importance?.toUpperCase() || 'UNSET'})
                    </span>
                  )}
                  <span className="ml-auto text-[10px] text-neutral-500 flex items-center gap-1">
                    <Clock size={10} />
                    {formatAge(c.createdAt)}
                  </span>
                </div>
                <div className="mt-1 text-[10px] text-neutral-500 flex items-center gap-1">
                  <User size={10} />
                  {ownerLabel(c.ownerAdminId)}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] flex flex-col overflow-hidden">
          {selectedId && (
            <div className="case-back-bar shrink-0 border-b border-[var(--at-border)] px-3 py-2">
              <button
                type="button"
                className="case-back at-btn at-btn-ghost at-btn-sm"
                onClick={() => setSelectedId(null)}
              >
                ← Back to cases
              </button>
            </div>
          )}
          {!selectedId ? (
            <div className="flex-1 flex items-center justify-center text-sm text-neutral-500">
              Select a case to view its shared timeline.
            </div>
          ) : loadingDetail && detail?.case.caseId !== selectedId ? (
            <div className="flex-1 flex items-center justify-center text-sm text-neutral-500">Loading case…</div>
          ) : detail?.case.caseId === selectedId ? (
            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-[var(--at-text)]">{detail.case.title}</h2>
                <div className="mt-2 flex items-center gap-2 flex-wrap">
                  <span className={`px-2 py-1 rounded border text-xs font-mono uppercase ${statusBadgeClass(detail.case.status)}`}>
                    {detail.case.status}
                  </span>
                  <div className="relative">
                    <select
                      value={detail.case.severity}
                      disabled={busy}
                      onChange={(e) => void handleSeverity(e.target.value as CaseSeverity)}
                      className="px-2 py-1 rounded border text-xs font-mono uppercase bg-transparent cursor-pointer border-[var(--at-border)] text-[var(--at-text)]"
                    >
                      {SEVERITIES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 flex-wrap text-xs">
                <div className="relative" ref={assignMenuRef}>
                  <button
                    type="button"
                    aria-expanded={showAssignMenu}
                    onClick={() => setShowAssignMenu((v) => !v)}
                    className="at-btn at-btn-secondary at-btn-sm"
                  >
                    <User size={13} />
                    {ownerLabel(detail.case.ownerAdminId)}
                    <ChevronDown size={12} />
                  </button>
                  {showAssignMenu && (
                    <div className="absolute left-0 top-full z-20 mt-1 w-56 rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-surface-raised)] shadow-2xl p-1 max-h-64 overflow-y-auto">
                      {admin?.AdminID && (
                        <button
                          type="button"
                          onClick={() => void handleAssign(admin.AdminID)}
                          className="w-full text-left px-2 py-1.5 rounded text-xs hover:bg-white/[0.06] text-[var(--at-text)]"
                        >
                          Assign to me
                        </button>
                      )}
                      {teammates
                        .filter((t) => t.AdminID !== admin?.AdminID)
                        .map((t) => (
                          <button
                            key={t.AdminID}
                            type="button"
                            onClick={() => void handleAssign(t.AdminID)}
                            className="w-full text-left px-2 py-1.5 rounded text-xs hover:bg-white/[0.06] text-neutral-300"
                          >
                            {t.AdminEmail}
                          </button>
                        ))}
                      {detail.case.ownerAdminId && (
                        <button
                          type="button"
                          onClick={() => void handleAssign(null)}
                          className="w-full text-left px-2 py-1.5 rounded text-xs hover:bg-white/[0.06] text-neutral-500 border-t border-[var(--at-border)] mt-1 pt-1.5"
                        >
                          Unassign
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap sm:ml-auto">
                  {STATUSES.filter((s) => s !== detail.case.status).map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={busy}
                      onClick={() => requestStatus(s)}
                      className="at-btn at-btn-secondary at-btn-sm capitalize"
                    >
                      Mark {s}
                    </button>
                  ))}
                </div>
              </div>

              {pendingStatus && (
                <div className="rounded-lg border border-[var(--at-border)] bg-white/[0.03] p-3 space-y-2">
                  <label className="text-xs text-neutral-400">
                    Resolution notes — required so teammates can see why this case was {pendingStatus}
                  </label>
                  <textarea
                    value={resolutionDraft}
                    onChange={(e) => setResolutionDraft(e.target.value)}
                    rows={3}
                    className="w-full rounded-lg bg-black/20 border border-[var(--at-border)] p-2 text-xs text-[var(--at-text)]"
                    placeholder="e.g. Confirmed internal pentest, not an attack."
                  />
                  <div className="flex gap-2 justify-end">
                    <button type="button" onClick={() => setPendingStatus(null)} className="at-btn at-btn-secondary at-btn-sm">
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!resolutionDraft.trim() || busy}
                      onClick={() => void commitStatus(pendingStatus, resolutionDraft)}
                      className="at-btn at-btn-primary at-btn-sm"
                    >
                      <Check size={13} />
                      Confirm
                    </button>
                  </div>
                </div>
              )}

              {detail.case.riskBreakdown && (
                <RiskScoreBreakdownCard
                  breakdown={detail.case.riskBreakdown}
                  onOpenInfrastructure={onNavigate ? () => onNavigate('infrastructure') : undefined}
                />
              )}

              {detail.linkedAlerts.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wide mb-2">Linked alerts</h3>
                  <div className="space-y-1.5">
                    {detail.linkedAlerts.map((a) => (
                      <div
                        key={a.notificationId}
                        className="text-xs rounded-lg border border-[var(--at-border)] bg-white/[0.02] px-2.5 py-1.5 flex items-center gap-2"
                      >
                        <span className="text-neutral-300">{a.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wide mb-2">Shared timeline</h3>
                <div className="space-y-2">
                  {detail.timeline.map((e) => (
                    <div key={e.auditId} className="case-activity">
                      <div className="text-neutral-300">{e.summary}</div>
                      <div className="text-[10px] text-neutral-500 mt-0.5">
                        {e.actorEmail} · {formatFullTimestamp(e.createdAt)}
                      </div>
                    </div>
                  ))}
                  {detail.timeline.length === 0 && <div className="text-xs text-neutral-500">No activity yet.</div>}
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add a progress note…"
                  className="flex-1 rounded-lg bg-black/20 border border-[var(--at-border)] px-3 py-1.5 text-xs text-[var(--at-text)]"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleAddNote();
                  }}
                />
                <button
                  type="button"
                  disabled={!noteText.trim() || busy}
                  onClick={() => void handleAddNote()}
                  className="at-btn at-btn-secondary at-btn-sm"
                >
                  Add note
                </button>
              </div>
            </div>
          ) : (
            <WorkspaceState icon={<AlertTriangle />} title="Case unavailable" description="Try loading this case again.">
              <button className="at-btn at-btn-secondary" onClick={() => void loadDetail(selectedId)}>Try again</button>
            </WorkspaceState>
          )}
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--at-text)]">New case</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X size={16} className="text-neutral-400" />
              </button>
            </div>
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Repeated SSH brute force from 203.0.113.5"
              className="w-full rounded-lg bg-black/20 border border-[var(--at-border)] px-3 py-2 text-sm text-[var(--at-text)]"
              autoFocus
            />
            <select
              value={newSeverity}
              onChange={(e) => setNewSeverity(e.target.value as CaseSeverity)}
              className="w-full rounded-lg bg-black/20 border border-[var(--at-border)] px-3 py-2 text-sm text-[var(--at-text)]"
            >
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {servers.length > 0 && (
              <select
                value={newServerId}
                onChange={(e) => setNewServerId(e.target.value)}
                className="w-full rounded-lg bg-black/20 border border-[var(--at-border)] px-3 py-2 text-sm text-[var(--at-text)]"
              >
                <option value="">Target server (optional for asset weighting)</option>
                {servers.map((srv) => (
                  <option key={srv.ServerId} value={srv.ServerId}>
                    {srv.Hostname} — {srv.AssetImportance ? srv.AssetImportance.toUpperCase() : 'Unclassified'}
                  </option>
                ))}
              </select>
            )}
            <input
              value={newSourceIp}
              onChange={(e) => setNewSourceIp(e.target.value)}
              placeholder="Source IP (optional, e.g. 203.0.113.5)"
              className="w-full rounded-lg bg-black/20 border border-[var(--at-border)] px-3 py-2 text-sm font-mono text-[var(--at-text)]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="at-btn at-btn-secondary at-btn-sm">
                Cancel
              </button>
              <button
                type="button"
                disabled={!newTitle.trim() || busy}
                onClick={() => void handleCreate()}
                className="at-btn at-btn-primary at-btn-sm"
              >
                Create case
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
