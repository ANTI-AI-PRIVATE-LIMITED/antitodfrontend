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

export default function IncidentsPage({ onNavigate: _onNavigate }: IncidentsPageProps) {
  const { admin } = useAuth();
  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [cases, setCases] = useState<CaseSummary[]>([]);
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

  const [listFailed, setListFailed] = useState(false);
  const listRequest = useRef(0);
  const loadCases = useCallback(async () => {
    const request = ++listRequest.current;
    setLoadingList(true);
    setListFailed(false);
    setError(null);
    try {
      const result = await incidentsService.list({
        status: statusTab === 'all' ? undefined : statusTab,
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
  }, [statusTab]);

  useEffect(() => {
    void loadCases();
  }, [loadCases]);

  useEffect(() => {
    rbacService
      .listUsers()
      .then(setTeammates)
      .catch(() => setTeammates([]));
  }, []);

  const detailRequest = useRef(0);
  const loadDetail = useCallback(async (caseId: string) => {
    const request = ++detailRequest.current;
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
  }, []);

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
    if (!newTitle.trim()) return;
    setBusy(true);
    try {
      const created = await incidentsService.create({ title: newTitle.trim(), severity: newSeverity });
      setShowCreate(false);
      setNewTitle('');
      setNewSeverity('medium');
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

      <div className="case-tabs" aria-label="Filter by case status" role="group">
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
                  <Siren size={14} className="shrink-0 mt-0.5 text-neutral-500" />
                </div>
                <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono uppercase ${severityBadgeClass(c.severity)}`}>
                    {c.severity}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono uppercase ${statusBadgeClass(c.status)}`}>
                    {c.status}
                  </span>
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
          {selectedId && <button type="button" className="case-back at-btn at-btn-ghost" onClick={() => setSelectedId(null)}>← Back to cases</button>}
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

                <div className="flex items-center gap-1 ml-auto">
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
