import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Inbox,
  Lock,
  MessageSquare,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import PageHeader from '../components/layout/PageHeader';
import { OnboardingFunnelPills } from '../components/dashboard/OnboardingProgressCard';
import {
  onboardingService,
  type OnboardingStage,
  type StaffOnboardingOverviewResponse,
} from '../../api/services/onboardingService';
import { useAuth } from '../../contexts/AuthContext';
import { handleApiError } from '../../api/client';
import {
  ticketService,
  type StaffTicket,
  type StaffTicketMessage,
  type TicketAuditEntry,
  type TicketAttachment,
} from '../../api/services/ticketService';
import {
  ACCEPTED_TICKET_EXTENSIONS,
  TicketAttachmentList,
  formatTicketAge,
  formatTicketDate,
  priorityBadgeClass,
  statusBadgeClass,
} from '../components/tickets/ticketUiHelpers';

type ComposerChannel = 'reply' | 'internal_note';

export default function StaffSupportQueuePage() {
  const { admin } = useAuth();
  const [tickets, setTickets] = useState<StaffTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTicket, setActiveTicket] = useState<StaffTicket | null>(null);
  const [messages, setMessages] = useState<StaffTicketMessage[]>([]);
  const [auditLogs, setAuditLogs] = useState<TicketAuditEntry[]>([]);
  const [showAudit, setShowAudit] = useState(false);

  const [statusFilter, setStatusFilter] = useState<string>('open');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Separate explicit mode boundary between Customer Reply and Internal Staff Note
  const [channel, setChannel] = useState<ComposerChannel>('reply');
  const [composerBody, setComposerBody] = useState('');
  const [composerFiles, setComposerFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Resolve modal
  const [showResolve, setShowResolve] = useState(false);
  const [resolutionReply, setResolutionReply] = useState('');

  // Reassign confirmation (claiming an already-claimed ticket away from its current owner)
  const [showReassignConfirm, setShowReassignConfirm] = useState(false);

  // View toggle between Ticket Queue and Customer Onboarding Funnel
  const [queueTab, setQueueTab] = useState<'tickets' | 'onboarding'>('tickets');
  const [onboardingFunnel, setOnboardingFunnel] = useState<StaffOnboardingOverviewResponse | null>(null);
  const [onboardingLoading, setOnboardingLoading] = useState(false);
  const [onboardingStage, setOnboardingStage] = useState<'all' | OnboardingStage>('all');
  const [onboardingSearch, setOnboardingSearch] = useState('');

  const loadOnboardingFunnel = useCallback(async () => {
    setOnboardingLoading(true);
    try {
      const res = await onboardingService.listStaffProgress({
        stage: onboardingStage !== 'all' ? onboardingStage : undefined,
        search: onboardingSearch.trim() || undefined,
      });
      setOnboardingFunnel(res);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setOnboardingLoading(false);
    }
  }, [onboardingStage, onboardingSearch]);

  useEffect(() => {
    if (queueTab === 'onboarding') {
      void loadOnboardingFunnel();
    }
  }, [queueTab, loadOnboardingFunnel]);

  useEffect(() => {
    if (!showResolve && !showReassignConfirm) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !submitting) {
        setShowResolve(false);
        setShowReassignConfirm(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showResolve, showReassignConfirm, submitting]);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  const loadQueue = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const list = await ticketService.listStaffTickets({
        status: statusFilter,
        assignee: assigneeFilter,
        priority: priorityFilter,
        search: debouncedSearch.trim() || undefined,
      });
      setTickets(list);
      const deepTicket =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('ticket')?.trim() || undefined
          : undefined;
      setSelectedId((cur) => {
        if (deepTicket) return deepTicket;
        return cur && list.some((t) => t.id === cur) ? cur : list[0]?.id ?? null;
      });
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setLoadingList(false);
    }
  }, [statusFilter, assigneeFilter, priorityFilter, debouncedSearch]);

  const loadDetail = useCallback(async (id: string | null) => {
    if (!id) {
      setActiveTicket(null);
      setMessages([]);
      setAuditLogs([]);
      return;
    }
    setLoadingDetail(true);
    setError(null);
    try {
      const detail = await ticketService.getStaffTicket(id);
      setActiveTicket(detail.ticket);
      setMessages(detail.messages);
      setAuditLogs(detail.auditLogs);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    const onLoc = () => {
      const deepTicket = new URLSearchParams(window.location.search).get('ticket')?.trim();
      if (deepTicket) {
        setSelectedId(deepTicket);
      }
    };
    window.addEventListener('antitode:locationchange', onLoc);
    window.addEventListener('popstate', onLoc);
    return () => {
      window.removeEventListener('antitode:locationchange', onLoc);
      window.removeEventListener('popstate', onLoc);
    };
  }, []);

  useEffect(() => {
    // Reset the composer to the safe default (public reply) on every ticket switch so an
    // internal-note selection never silently carries over to the next ticket's composer.
    setChannel('reply');
    setComposerBody('');
    setComposerFiles([]);
    if (selectedId) {
      void loadDetail(selectedId);
    } else {
      setActiveTicket(null);
      setMessages([]);
      setAuditLogs([]);
    }
  }, [selectedId, loadDetail]);

  const stats = useMemo(() => {
    let unassigned = 0;
    let urgentHigh = 0;
    let assignedToMe = 0;
    for (const t of tickets) {
      if (!t.assignee_id && t.status !== 'closed') unassigned++;
      if ((t.priority === 'urgent' || t.priority === 'high') && t.status !== 'closed') urgentHigh++;
      if (t.assignee_id && admin?.AdminID && t.assignee_id === admin.AdminID) assignedToMe++;
    }
    return { total: tickets.length, unassigned, urgentHigh, assignedToMe };
  }, [tickets, admin?.AdminID]);

  const handleClaim = async () => {
    if (!activeTicket) return;
    const isReassign = Boolean(activeTicket.assignee_id && activeTicket.assignee_id !== admin?.AdminID);
    setSubmitting(true);
    setError(null);
    try {
      const updated = await ticketService.claimStaffTicket(activeTicket.id, { reassign: isReassign });
      setActiveTicket(updated);
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      await loadDetail(updated.id);
      flash(
        isReassign
          ? `Reassigned ${updated.reference_code} to you.`
          : `Claimed ${updated.reference_code}.`
      );
    } catch (err) {
      setError(handleApiError(err));
      await Promise.all([loadQueue(), loadDetail(activeTicket.id)]);
    } finally {
      setSubmitting(false);
    }
  };

  const handleComposerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket) return;
    if (!composerBody.trim() && composerFiles.length === 0) {
      setError('Enter a message or attach a file.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res =
        channel === 'internal_note'
          ? await ticketService.addStaffInternalNote(activeTicket.id, {
              body: composerBody.trim(),
              files: composerFiles,
            })
          : await ticketService.replyStaffTicket(activeTicket.id, {
              body: composerBody.trim(),
              files: composerFiles,
            });
      setComposerBody('');
      setComposerFiles([]);
      setActiveTicket(res.ticket);
      setMessages((prev) => [...prev, res.message].sort((a, b) => a.seq - b.seq));
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      await loadDetail(res.ticket.id);
      flash(
        channel === 'internal_note'
          ? 'Saved internal staff note (never exposed to customer).'
          : 'Sent customer reply & notified tenant.'
      );
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolveSubmit = async () => {
    if (!activeTicket) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await ticketService.resolveStaffTicket(
        activeTicket.id,
        resolutionReply.trim() || undefined
      );
      setShowResolve(false);
      setResolutionReply('');
      setActiveTicket(updated);
      await loadQueue();
      await loadDetail(updated.id);
      flash(`${updated.reference_code} marked Resolved (7-day reopen window active).`);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (att: TicketAttachment) => {
    if (!activeTicket) return;
    try {
      await ticketService.downloadAttachment('staff', activeTicket.id, att.id, att.original_name);
    } catch (err) {
      setError(handleApiError(err));
    }
  };

  const handleRefreshQueue = async () => {
    if (queueTab === 'onboarding') {
      await loadOnboardingFunnel();
      return;
    }
    await loadQueue();
    if (selectedId) {
      await loadDetail(selectedId);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--at-bg)]">
      <PageHeader
        breadcrumbs={[{ label: 'System' }, { label: 'Support Queue' }]}
        title="Platform Support Queue"
        description={
          queueTab === 'onboarding' && onboardingFunnel
            ? `${onboardingFunnel.counts.total} accounts · ${onboardingFunnel.counts.pending_server_connection} awaiting server · ${onboardingFunnel.counts.pending_first_event} awaiting first event`
            : `${stats.total} matching · ${stats.unassigned} unassigned · ${stats.urgentHigh} urgent/high · ${stats.assignedToMe} assigned to you`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div role="tablist" aria-label="Support workspace view" className="inline-flex rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-bg)] p-0.5">
              <button
                type="button"
                role="tab"
                aria-selected={queueTab === 'tickets'}
                onClick={() => setQueueTab('tickets')}
                className={`px-3 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer ${
                  queueTab === 'tickets'
                    ? 'bg-accent text-white font-semibold'
                    : 'text-[var(--at-muted)] hover:text-[var(--at-text)]'
                }`}
              >
                Ticket Queue
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={queueTab === 'onboarding'}
                onClick={() => setQueueTab('onboarding')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono transition-colors cursor-pointer ${
                  queueTab === 'onboarding'
                    ? 'bg-accent text-white font-semibold'
                    : 'text-[var(--at-muted)] hover:text-[var(--at-text)]'
                }`}
              >
                <Activity size={12} />
                Onboarding Funnel
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleRefreshQueue()}
              disabled={loadingList || loadingDetail || onboardingLoading}
              className="at-btn at-btn-secondary at-btn-sm"
            >
              <RefreshCw
                size={13}
                className={loadingList || loadingDetail || onboardingLoading ? 'animate-spin' : ''}
              />
              Refresh
            </button>
          </div>
        }
        filters={
          queueTab === 'onboarding' ? (
            <div className="flex flex-wrap items-center gap-2 w-full">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--at-muted)]" />
                <input
                  type="search"
                  value={onboardingSearch}
                  onChange={(e) => setOnboardingSearch(e.target.value)}
                  aria-label="Search onboarding queue" placeholder="Search customer, email or stage"
                  className="w-full rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-surface)] pl-9 pr-3 py-1.5 text-xs text-[var(--at-text)] placeholder:text-[var(--at-muted)] focus:border-accent focus:outline-none"
                />
              </div>
              <select
                value={onboardingStage}
                onChange={(e) => setOnboardingStage(e.target.value as 'all' | OnboardingStage)}
                aria-label="Onboarding stage filter"
                className="rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-surface)] px-2.5 py-1.5 text-xs text-[var(--at-text)] focus:border-accent focus:outline-none"
              >
                <option value="all">All Activation Stages</option>
                <option value="pending_email_verification">Stopped: Email Verification</option>
                <option value="pending_server_connection">Stopped: Server Connection</option>
                <option value="pending_first_event">Stopped: First Event</option>
                <option value="activated">Activated</option>
              </select>
            </div>
          ) : (
          <div className="flex flex-wrap items-center gap-2 w-full">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--at-muted)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search support queue" placeholder="Search ticket, subject or customer"
                className="w-full rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-surface)] pl-9 pr-3 py-1.5 text-xs text-[var(--at-text)] placeholder:text-[var(--at-muted)] focus:border-accent focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Queue status filter"
              className="rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-surface)] px-2.5 py-1.5 text-xs text-[var(--at-text)] focus:border-accent focus:outline-none"
            >
              <option value="open">Open Queue</option>
              <option value="new">New</option>
              <option value="assigned">Assigned</option>
              <option value="waiting_on_customer">Waiting on Customer</option>
              <option value="reopened">Reopened</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
              <option value="all">All Statuses</option>
            </select>

            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              aria-label="Queue assignee filter"
              className="rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-surface)] px-2.5 py-1.5 text-xs text-[var(--at-text)] focus:border-accent focus:outline-none"
            >
              <option value="all">All Assignees</option>
              <option value="unassigned">Unassigned Only</option>
              <option value="me">Assigned to Me</option>
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              aria-label="Queue priority filter"
              className="rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-surface)] px-2.5 py-1.5 text-xs text-[var(--at-text)] focus:border-accent focus:outline-none"
            >
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="normal">Normal</option>
              <option value="low">Low</option>
            </select>
          </div>
          )
        }
      />

      {error && (
        <div className="mx-4 sm:mx-6 mt-3 flex items-center gap-2 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-400">
          <AlertCircle size={14} className="shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
            <X size={13} />
          </button>
        </div>
      )}

      {notice && (
        <div className="mx-4 sm:mx-6 mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400">
          <CheckCircle2 size={14} className="shrink-0" />
          <span className="flex-1">{notice}</span>
        </div>
      )}

      {queueTab === 'onboarding' ? (
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-4">
          {onboardingFunnel && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                { key: 'all' as const, label: 'Total Customers', value: onboardingFunnel.counts.total },
                { key: 'pending_email_verification' as const, label: 'Stopped: Email', value: onboardingFunnel.counts.pending_email_verification },
                { key: 'pending_server_connection' as const, label: 'Stopped: Server', value: onboardingFunnel.counts.pending_server_connection },
                { key: 'pending_first_event' as const, label: 'Stopped: 1st Event', value: onboardingFunnel.counts.pending_first_event },
                { key: 'activated' as const, label: 'Activated', value: onboardingFunnel.counts.activated },
              ].map((card) => (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => setOnboardingStage(card.key)}
                  className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                    onboardingStage === card.key
                      ? 'border-accent/50 bg-accent/10'
                      : 'border-[var(--at-border)] bg-[var(--at-surface)] hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--at-muted)]">
                    {card.label}
                  </div>
                  <div className="text-xl font-bold text-[var(--at-text)] font-mono mt-1 tabular-nums">
                    {card.value}
                  </div>
                </button>
              ))}
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)]">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[var(--at-bg)] text-[var(--at-muted)] text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Activation Funnel / Where They Stopped</th>
                  <th className="px-4 py-3">Verified Email</th>
                  <th className="px-4 py-3">1st Server Connected</th>
                  <th className="px-4 py-3">1st Event Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--at-border)]">
                {onboardingLoading && !onboardingFunnel ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[var(--at-muted)]">
                      Loading customer onboarding funnel...
                    </td>
                  </tr>
                ) : (onboardingFunnel?.customers ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[var(--at-muted)]">
                      No customers match this onboarding filter.
                    </td>
                  </tr>
                ) : (
                  (onboardingFunnel?.customers ?? []).map((row) => (
                    <tr key={row.customerId} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="font-sans font-semibold text-sm text-[var(--at-text)]">
                          {row.customerName}
                        </div>
                        <div className="text-[11px] text-[var(--at-muted)]">
                          {row.primaryEmail || row.customerId}
                        </div>
                      </td>
                      <td className="px-4 py-3 uppercase text-[11px] text-[var(--at-text-secondary)]">
                        {row.plan} · {row.planStatus}
                      </td>
                      <td className="px-4 py-3">
                        <OnboardingFunnelPills progress={row} />
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[var(--at-text-secondary)]">
                        {row.emailVerifiedAt ? formatTicketDate(row.emailVerifiedAt) : '—'}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[var(--at-text-secondary)]">
                        {row.firstServerConnectedAt
                          ? `${formatTicketDate(row.firstServerConnectedAt)}${
                              row.firstServerId ? ` (${row.firstServerId})` : ''
                            }`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[var(--at-text-secondary)]">
                        {row.firstEventReceivedAt
                          ? `${formatTicketDate(row.firstEventReceivedAt)}${
                              row.firstEventServerId ? ` (${row.firstEventServerId})` : ''
                            }`
                          : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] gap-4 p-4 sm:p-6 overflow-hidden">
        {/* Queue list */}
        <div
          className={`${
            selectedId ? 'hidden lg:flex' : 'flex'
          } flex-col min-h-0 rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] overflow-hidden`}
        >
          <div className="px-4 py-3 border-b border-[var(--at-border)] flex items-center justify-between text-xs font-mono text-[var(--at-muted)]">
            <span>PRIORITY / AGE QUEUE ({tickets.length})</span>
            <span className="text-[10px]">Staff Only</span>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-[var(--at-border)]">
            {tickets.length === 0 ? (
              <div className="p-8 text-center text-[var(--at-muted)]">
                <Inbox size={28} className="mx-auto mb-3 opacity-60" />
                <div className="text-sm font-medium text-[var(--at-text)]">Queue is clear</div>
                <p className="text-xs mt-1">No customer tickets match your current filters.</p>
              </div>
            ) : (
              tickets.map((t) => {
                const isSelected = t.id === selectedId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full text-left p-4 transition-colors hover:bg-[var(--at-surface-hover)] ${
                      isSelected ? 'bg-accent/10 border-l-2 border-l-accent' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono text-[11px] font-bold text-accent">
                        {t.reference_code}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {t.reopened_at && (
                          <span className="px-1.5 py-0.5 rounded border border-amber-500/40 bg-amber-500/15 text-amber-400 text-[9px] font-mono font-semibold">
                            REOPENED
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold ${priorityBadgeClass(t.priority)}`}
                        >
                          {t.priority.toUpperCase()}
                        </span>
                      </div>
                    </div>

                    <div className="text-sm font-medium text-[var(--at-text)] line-clamp-2 mb-1.5">
                      {t.subject}
                    </div>

                    <div className="text-[11px] text-[var(--at-muted)] font-mono truncate mb-2">
                      {t.account_name || t.account_id} · {t.created_by_email}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-mono ${statusBadgeClass(t.status)}`}
                      >
                        {t.status}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--at-muted)]">
                        {t.assignee_email ? t.assignee_email.split('@')[0] : 'Unassigned'} · {formatTicketAge(t.created_at)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Active Ticket Inspector */}
        <div
          className={`${
            selectedId ? 'flex' : 'hidden lg:flex'
          } flex-col min-h-0 rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] overflow-hidden`}
        >
          {!activeTicket ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[var(--at-muted)]">
              <Inbox size={32} className="mb-3 opacity-50" />
              <div className="text-sm font-medium text-[var(--at-text)]">Select a ticket from the queue</div>
              <p className="text-xs mt-1 max-w-sm">
                Claim tickets, collaborate via private internal notes, send customer replies, and track status changes.
              </p>
            </div>
          ) : (
            <>
              {/* Staff Header & Actions */}
              <div className="px-4 sm:px-6 py-4 border-b border-[var(--at-border)] bg-[var(--at-surface-raised)] shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      className="lg:hidden inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--at-border)] text-xs font-mono text-[var(--at-text)]"
                      aria-label="Back to queue"
                    >
                      <ArrowLeft size={13} />
                      Back
                    </button>
                    <span className="font-mono text-xs font-bold text-accent">{activeTicket.reference_code}</span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold ${statusBadgeClass(activeTicket.status)}`}
                    >
                      {activeTicket.status}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold ${priorityBadgeClass(activeTicket.priority)}`}
                    >
                      {activeTicket.priority.toUpperCase()}
                    </span>
                    {activeTicket.reopened_at && (
                      <span className="px-2 py-0.5 rounded border border-amber-500/40 bg-amber-500/15 text-amber-400 text-[10px] font-mono font-semibold">
                        Reopened
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {activeTicket.status !== 'closed' && activeTicket.assignee_id !== admin?.AdminID && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          activeTicket.assignee_id ? setShowReassignConfirm(true) : void handleClaim()
                        }
                        className="at-btn at-btn-secondary at-btn-sm"
                      >
                        <UserCheck size={13} />
                        {activeTicket.assignee_id ? 'Reassign to Me' : 'Claim Ticket'}
                      </button>
                    )}

                    {activeTicket.status !== 'resolved' && activeTicket.status !== 'closed' && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setShowResolve(true)}
                        className="at-btn at-btn-primary at-btn-sm"
                      >
                        <CheckCircle2 size={13} />
                        Resolve Ticket
                      </button>
                    )}
                  </div>
                </div>

                <h3 className="text-base sm:text-lg font-semibold text-[var(--at-text)] mt-2">
                  {activeTicket.subject}
                </h3>

                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-[var(--at-muted)]">
                  <span>
                    Tenant: <strong className="text-[var(--at-text-secondary)]">{activeTicket.account_name || activeTicket.account_id}</strong> ({activeTicket.created_by_email})
                  </span>
                  <span>
                    Owner: <strong className="text-[var(--at-text-secondary)]">{activeTicket.assignee_email || 'Unassigned'}</strong>
                  </span>
                  <span>Age: {formatTicketAge(activeTicket.created_at)}</span>
                  {activeTicket.closes_at && activeTicket.status === 'resolved' && (
                    <span className="text-emerald-400">Auto-closes {formatTicketDate(activeTicket.closes_at)}</span>
                  )}
                </div>

                {activeTicket.account_onboarding && (
                  <div className="mt-3 pt-3 border-t border-[var(--at-border)]">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--at-muted)] mb-1.5">
                      Customer Activation Progress
                    </div>
                    <OnboardingFunnelPills progress={activeTicket.account_onboarding} />
                  </div>
                )}
              </div>

              {/* Scrollable Thread + Activity History */}
              <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-4">
                {loadingDetail ? (
                  <div className="text-xs font-mono text-[var(--at-muted)]">Loading ticket timeline…</div>
                ) : (
                  messages.map((msg) => {
                    const isNote = msg.message_type === 'internal_note';
                    const isStaff = msg.author_role === 'staff';
                    return (
                      <div
                        key={msg.id}
                        className={`rounded-xl p-4 ${
                          isNote
                            ? 'border-2 border-dashed border-amber-500/45 bg-amber-500/10'
                            : isStaff
                              ? 'border border-accent/35 bg-accent/5'
                              : 'border border-[var(--at-border)] bg-[var(--at-surface-raised)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--at-bg)] border border-[var(--at-border)] text-[var(--at-muted)]">
                              #{msg.seq}
                            </span>
                            <span className="text-xs font-semibold text-[var(--at-text)]">
                              {msg.author_email}
                            </span>
                            {isNote ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded border border-amber-500/45 bg-amber-500/20 text-amber-400">
                                <Lock size={10} />
                                INTERNAL STAFF NOTE · NEVER SHOWN TO CUSTOMER
                              </span>
                            ) : (
                              <span
                                className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                                  isStaff
                                    ? 'border-accent/40 text-accent bg-accent/10'
                                    : 'border-[var(--at-border)] text-[var(--at-muted)]'
                                }`}
                              >
                                {isStaff ? 'PUBLIC STAFF REPLY' : 'CUSTOMER'}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-[var(--at-muted)]">
                            {formatTicketDate(msg.created_at)}
                          </span>
                        </div>

                        <div className="text-sm leading-relaxed text-[var(--at-text-secondary)] whitespace-pre-wrap break-words">
                          {msg.body}
                        </div>

                        <TicketAttachmentList attachments={msg.attachments} onDownload={handleDownload} />
                      </div>
                    );
                  })
                )}

                {/* #33 Audit History */}
                <div className="rounded-xl border border-[var(--at-border)] bg-[var(--at-bg)] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAudit((v) => !v)}
                    className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-mono text-[var(--at-text-secondary)] hover:bg-[var(--at-surface-hover)]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <History size={13} className="text-accent" />
                      Security Activity History ({auditLogs.length} events)
                    </span>
                    {showAudit ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>

                  {showAudit && (
                    <div className="border-t border-[var(--at-border)] divide-y divide-[var(--at-border)]">
                      {auditLogs.map((a) => (
                        <div key={a.AuditId} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="px-1.5 py-0.5 rounded border border-[var(--at-border-strong)] font-mono text-[10px] text-accent">
                              {a.Action}
                            </span>
                            <span className="text-[var(--at-text-secondary)] truncate">{a.Summary}</span>
                          </div>
                          <span className="font-mono text-[10px] text-[var(--at-muted)]">
                            {formatTicketDate(a.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Dual-Lane Composer */}
              {activeTicket.status !== 'closed' ? (
                <form
                  onSubmit={handleComposerSubmit}
                  className={`p-4 sm:p-5 border-t bg-[var(--at-surface-raised)] space-y-3 shrink-0 ${
                    channel === 'internal_note'
                      ? 'border-amber-500/40'
                      : 'border-[var(--at-border)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-bg)] p-0.5">
                      <button
                        type="button"
                        onClick={() => setChannel('reply')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono transition-colors ${
                          channel === 'reply'
                            ? 'bg-accent text-white font-semibold'
                            : 'text-[var(--at-muted)] hover:text-[var(--at-text)]'
                        }`}
                      >
                        <MessageSquare size={12} />
                        Public Reply
                      </button>
                      <button
                        type="button"
                        onClick={() => setChannel('internal_note')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono transition-colors ${
                          channel === 'internal_note'
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 font-semibold'
                            : 'text-[var(--at-muted)] hover:text-[var(--at-text)]'
                        }`}
                      >
                        <Lock size={12} />
                        Internal Note
                      </button>
                    </div>

                    <span
                      className={`text-[11px] font-mono ${
                        channel === 'internal_note' ? 'text-amber-400' : 'text-[var(--at-muted)]'
                      }`}
                    >
                      {channel === 'internal_note'
                        ? 'Private staff lane — never sent to customer or email'
                        : 'Emails customer & moves ticket to Waiting on Customer'}
                    </span>
                  </div>

                  <textarea
                    rows={3}
                    maxLength={20000}
                    value={composerBody}
                    onChange={(e) => setComposerBody(e.target.value)}
                    placeholder={
                      channel === 'internal_note'
                        ? 'Write a private staff triage note...'
                        : 'Write a response visible to the customer...'
                    }
                    className={`w-full rounded-lg border bg-[var(--at-bg)] px-3 py-2 text-sm text-[var(--at-text)] placeholder:text-[var(--at-muted)] focus:outline-none resize-y ${
                      channel === 'internal_note'
                        ? 'border-amber-500/45 focus:border-amber-400'
                        : 'border-[var(--at-border-strong)] focus:border-accent'
                    }`}
                  />

                  {composerFiles.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {composerFiles.map((f, idx) => (
                        <span
                          key={`${f.name}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--at-border-strong)] bg-[var(--at-bg)] px-2 py-1 text-xs font-mono text-[var(--at-text)]"
                        >
                          {f.name}
                          <button
                            type="button"
                            onClick={() =>
                              setComposerFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept={ACCEPTED_TICKET_EXTENSIONS}
                        className="sr-only"
                        onChange={(e) => {
                          const picked = Array.from(e.target.files ?? []);
                          if (picked.length) setComposerFiles((prev) => [...prev, ...picked].slice(0, 5));
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="at-btn at-btn-secondary at-btn-sm"
                      >
                        <Paperclip size={13} />
                        Attach
                      </button>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--at-muted)]">
                        <ShieldCheck size={12} className="text-emerald-400" />
                        Server-side redaction active
                      </span>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className={`at-btn at-btn-sm ${
                        channel === 'internal_note'
                          ? 'border border-amber-500/50 bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 font-semibold'
                          : 'at-btn-primary'
                      }`}
                    >
                      {channel === 'internal_note' ? <Lock size={13} /> : <Send size={13} />}
                      {submitting
                        ? 'Saving…'
                        : channel === 'internal_note'
                          ? 'Save Internal Note'
                          : 'Send Reply to Customer'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="px-4 py-3 border-t border-[var(--at-border)] bg-[var(--at-bg)] text-xs font-mono text-[var(--at-muted)] flex items-center gap-2 shrink-0">
                  <Lock size={13} />
                  Ticket closed after the 7-day post-resolution window — thread is read-only.
                </div>
              )}
            </>
          )}
        </div>
      </div>
      )}

      {/* Resolve Confirmation Modal */}
      {showResolve && activeTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => !submitting && setShowResolve(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Resolve support ticket"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--at-border-strong)] bg-[var(--at-surface)] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--at-text)]">
                Resolve {activeTicket.reference_code}
              </h3>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowResolve(false)}
                className="text-[var(--at-muted)]"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[var(--at-muted)] leading-5">
              Resolving notifies the customer and starts a 7-day reopen window before automatic closure.
            </p>
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--at-muted)] mb-1">
                Optional closing reply (sent to customer)
              </label>
              <textarea
                rows={3}
                value={resolutionReply}
                onChange={(e) => setResolutionReply(e.target.value)}
                placeholder="Summarize the resolution for the customer, or leave blank..."
                className="w-full rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-bg)] px-3 py-2 text-sm text-[var(--at-text)] focus:border-accent focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowResolve(false)}
                className="at-btn at-btn-secondary at-btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleResolveSubmit()}
                className="at-btn at-btn-primary at-btn-sm"
              >
                <CheckCircle2 size={13} />
                {submitting ? 'Resolving…' : 'Confirm Resolve'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reassign Confirmation Modal */}
      {showReassignConfirm && activeTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => !submitting && setShowReassignConfirm(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Reassign support ticket"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--at-border-strong)] bg-[var(--at-surface)] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--at-text)]">
                Reassign {activeTicket.reference_code}
              </h3>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowReassignConfirm(false)}
                className="text-[var(--at-muted)]"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[var(--at-muted)] leading-5">
              This ticket is currently owned by{' '}
              <strong className="text-[var(--at-text-secondary)]">
                {activeTicket.assignee_email || activeTicket.assignee_id}
              </strong>
              . Reassigning it to yourself takes over active triage and is recorded in the audit
              trail.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowReassignConfirm(false)}
                className="at-btn at-btn-secondary at-btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setShowReassignConfirm(false);
                  void handleClaim();
                }}
                className="at-btn at-btn-primary at-btn-sm"
              >
                <UserCheck size={13} />
                {submitting ? 'Reassigning…' : 'Confirm Reassign'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
