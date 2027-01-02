import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Inbox,
  LifeBuoy,
  Lock,
  Paperclip,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import PageHeader from '../components/layout/PageHeader';
import { useAuth } from '../../contexts/AuthContext';
import { handleApiError } from '../../api/client';
import {
  ticketService,
  type CustomerTicket,
  type CustomerTicketMessage,
  type TicketAttachment,
  type TicketPriority,
} from '../../api/services/ticketService';
import { isPublicDemo } from '../utils/demoMode';
import { DEMO_CUSTOMER_TICKETS, DEMO_TICKET_MESSAGES } from '../data/demo/tickets';
import {
  ACCEPTED_TICKET_EXTENSIONS,
  TicketAttachmentList,
  formatTicketAge,
  formatTicketDate,
  priorityBadgeClass,
  statusBadgeClass,
} from '../components/tickets/ticketUiHelpers';

interface SupportTicketsPageProps {
  onNavigate?: (viewId: string) => void;
}

export default function SupportTicketsPage({ onNavigate }: SupportTicketsPageProps) {
  const { admin, account, isDemo } = useAuth();
  const demoMode = isDemo || isPublicDemo();
  const hasCustomerAccount = Boolean(admin?.CustomerID || account?.CustomerID);

  const [tickets, setTickets] = useState<CustomerTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTicket, setActiveTicket] = useState<CustomerTicket | null>(null);
  const [messages, setMessages] = useState<CustomerTicketMessage[]>([]);

  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'waiting_on_customer' | 'resolved' | 'closed'>('all');
  const [search, setSearch] = useState('');

  // Create modal state
  const [showCreate, setShowCreate] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newPriority, setNewPriority] = useState<TicketPriority>('normal');
  const [newBody, setNewBody] = useState('');
  const [newFiles, setNewFiles] = useState<File[]>([]);

  useEffect(() => {
    const applyCreateQuery = () => {
      if (typeof window === 'undefined') return;
      const qs = new URLSearchParams(window.location.search);
      if (qs.get('new') !== '1') return;
      const subject = qs.get('subject')?.trim();
      const body = qs.get('body')?.trim();
      const priority = qs.get('priority')?.trim() as TicketPriority | undefined;
      if (subject) setNewSubject(subject.slice(0, 300));
      if (body) setNewBody(body.slice(0, 10000));
      if (priority && ['low', 'normal', 'high', 'urgent'].includes(priority)) {
        setNewPriority(priority);
      }
      setShowCreate(true);
    };

    applyCreateQuery();
    window.addEventListener('antitode:locationchange', applyCreateQuery);
    return () => window.removeEventListener('antitode:locationchange', applyCreateQuery);
  }, []);
  const createFileInputRef = useRef<HTMLInputElement>(null);

  // Reply state
  const [replyBody, setReplyBody] = useState('');
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const replyFileInputRef = useRef<HTMLInputElement>(null);

  // Reopen modal state
  const [showReopen, setShowReopen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  useEffect(() => {
    if (!showCreate && !showReopen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !submitting) {
        setShowCreate(false);
        setShowReopen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCreate, showReopen, submitting]);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const loadTickets = useCallback(async (preferredId?: string) => {
    if (demoMode) {
      setTickets(DEMO_CUSTOMER_TICKETS);
      const target = preferredId || DEMO_CUSTOMER_TICKETS[0]?.id || null;
      setSelectedId(target);
      if (target) {
        const found = DEMO_CUSTOMER_TICKETS.find((t) => t.id === target) ?? null;
        setActiveTicket(found);
        setMessages(DEMO_TICKET_MESSAGES[target] ?? []);
      }
      return;
    }
    if (!hasCustomerAccount) {
      setTickets([]);
      return;
    }

    setLoadingList(true);
    setError(null);
    try {
      const list = await ticketService.listCustomerTickets();
      setTickets(list);
      const targetId = preferredId || (selectedId && list.some((t) => t.id === selectedId) ? selectedId : list[0]?.id ?? null);
      setSelectedId(targetId);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setLoadingList(false);
    }
  }, [demoMode, hasCustomerAccount, selectedId]);

  const loadDetail = useCallback(async (id: string | null) => {
    if (!id) {
      setActiveTicket(null);
      setMessages([]);
      return;
    }
    if (demoMode) {
      setActiveTicket(DEMO_CUSTOMER_TICKETS.find((t) => t.id === id) ?? null);
      setMessages(DEMO_TICKET_MESSAGES[id] ?? []);
      return;
    }
    if (!hasCustomerAccount) return;

    setLoadingDetail(true);
    setError(null);
    try {
      const detail = await ticketService.getCustomerTicket(id);
      setActiveTicket(detail.ticket);
      setMessages(detail.messages);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setLoadingDetail(false);
    }
  }, [demoMode, hasCustomerAccount]);

  useEffect(() => {
    const deepTicket =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('ticket')?.trim() || undefined
        : undefined;
    void loadTickets(deepTicket);
  }, [demoMode, hasCustomerAccount]);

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
    if (selectedId) {
      void loadDetail(selectedId);
    } else {
      setActiveTicket(null);
      setMessages([]);
    }
  }, [selectedId, loadDetail]);

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter === 'open') {
        if (!['new', 'assigned', 'reopened', 'waiting_on_customer'].includes(t.status)) return false;
      } else if (statusFilter !== 'all' && t.status !== statusFilter) {
        return false;
      }
      if (q && !t.subject.toLowerCase().includes(q) && !t.reference_code.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tickets, statusFilter, search]);

  const summaryCounts = useMemo(() => {
    let open = 0;
    let waiting = 0;
    let resolved = 0;
    for (const t of tickets) {
      if (t.status === 'waiting_on_customer') waiting++;
      if (t.status === 'resolved') resolved++;
      if (['new', 'assigned', 'reopened', 'waiting_on_customer'].includes(t.status)) open++;
    }
    return { open, waiting, resolved };
  }, [tickets]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (demoMode) {
      setError('Submitting tickets is disabled in public demo mode.');
      return;
    }
    if (!newSubject.trim() || !newBody.trim()) {
      setError('Please enter both a subject and message description.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await ticketService.createCustomerTicket({
        subject: newSubject.trim(),
        body: newBody.trim(),
        priority: newPriority,
        files: newFiles,
      });
      setShowCreate(false);
      setNewSubject('');
      setNewBody('');
      setNewPriority('normal');
      setNewFiles([]);
      flash(`Created ${created.ticket.reference_code}. Any sensitive evidence fields were redacted automatically.`);
      await loadTickets(created.ticket.id);
      setSelectedId(created.ticket.id);
      setActiveTicket(created.ticket);
      setMessages(created.messages);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || demoMode) return;
    if (!replyBody.trim() && replyFiles.length === 0) {
      setError('Enter a reply message or attach at least one file.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await ticketService.replyCustomerTicket(activeTicket.id, {
        body: replyBody.trim(),
        files: replyFiles,
      });
      setReplyBody('');
      setReplyFiles([]);
      setActiveTicket(res.ticket);
      setMessages((prev) => [...prev, res.message].sort((a, b) => a.seq - b.seq));
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      flash('Reply sent cleanly.');
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReopenConfirm = async () => {
    if (!activeTicket || demoMode) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await ticketService.reopenCustomerTicket(
        activeTicket.id,
        reopenReason.trim() || undefined
      );
      setShowReopen(false);
      setReopenReason('');
      setActiveTicket(res.ticket);
      if (res.message) {
        setMessages((prev) => [...prev, res.message!].sort((a, b) => a.seq - b.seq));
      }
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      flash(`${res.ticket.reference_code} reopened and returned to its assigned security engineer.`);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (att: TicketAttachment) => {
    if (!activeTicket || demoMode) return;
    try {
      await ticketService.downloadAttachment('customer', activeTicket.id, att.id, att.original_name);
    } catch (err) {
      setError(handleApiError(err));
    }
  };

  const handleRefresh = async () => {
    await loadTickets();
    if (selectedId) {
      await loadDetail(selectedId);
    }
  };

  const openFollowUpModal = (ticket: CustomerTicket) => {
    setError(null);
    setNewSubject(`Follow-up (${ticket.reference_code}): ${ticket.subject}`.slice(0, 300));
    setNewPriority(ticket.priority);
    setShowCreate(true);
  };

  if (!demoMode && !hasCustomerAccount) {
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto custom-scrollbar bg-[var(--at-bg)]">
        <PageHeader
          breadcrumbs={[{ label: 'System' }, { label: 'Support Tickets' }]}
          title="Support Tickets"
          description="Customer support portal (tenant-scoped)"
        />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-[var(--at-border)] bg-[var(--at-surface)] p-7 text-center">
            <div className="w-12 h-12 mx-auto rounded-xl border border-accent/30 bg-accent/10 text-accent flex items-center justify-center mb-4">
              <Inbox size={22} />
            </div>
            <h2 className="text-lg font-semibold text-[var(--at-text)] mb-2">Platform Staff Session</h2>
            <p className="text-xs leading-5 text-[var(--at-muted)] mb-5">
              Customer tickets are strictly isolated per customer tenant account. Use the Staff Support Queue to triage, note, reply to, and resolve customer tickets.
            </p>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('support_queue')}
                className="at-btn at-btn-primary w-full justify-center"
              >
                Open Staff Support Queue
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--at-bg)]">
      <PageHeader
        breadcrumbs={[{ label: 'System' }, { label: 'Support Tickets' }]}
        title="Support Tickets"
        description={`${summaryCounts.open} open · ${summaryCounts.waiting} awaiting your reply · ${summaryCounts.resolved} resolved`}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              className="at-btn at-btn-secondary at-btn-sm"
              disabled={loadingList || loadingDetail}
            >
              <RefreshCw size={13} className={loadingList || loadingDetail ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              type="button"
              disabled={demoMode}
              onClick={() => {
                setError(null);
                setShowCreate(true);
              }}
              className="at-btn at-btn-primary at-btn-sm"
              title={demoMode ? 'Read-only preview in public demo' : 'Open a new support ticket'}
            >
              <Plus size={13} />
              New Ticket
            </button>
          </div>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2 w-full">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--at-muted)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search tickets" placeholder="Search reference or subject"
                className="w-full rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-surface)] pl-9 pr-3 py-1.5 text-xs text-[var(--at-text)] placeholder:text-[var(--at-muted)] focus:border-accent focus:outline-none"
              />
            </div>

            <div className="ticket-filters flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'open', label: 'Open' },
                  { id: 'waiting_on_customer', label: 'Needs Reply' },
                  { id: 'resolved', label: 'Resolved' },
                  { id: 'closed', label: 'Closed' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={statusFilter === f.id}
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-mono transition-colors ${
                    statusFilter === f.id
                      ? 'border-accent/50 bg-accent/15 text-accent font-semibold'
                      : 'border-[var(--at-border)] bg-[var(--at-surface)] text-[var(--at-muted)] hover:text-[var(--at-text)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        }
      />

      {demoMode && (
        <div className="mx-4 sm:mx-6 mt-3 flex items-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-400 font-mono">
          <ShieldCheck size={14} className="shrink-0" />
          <span>Read-only public demo preview. Sign in with your customer workspace account to submit and track live support tickets.</span>
        </div>
      )}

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

      {/* Main Master-Detail Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-4 p-4 sm:p-6 overflow-hidden">
        {/* Left pane: Ticket List */}
        <div
          className={`${
            selectedId ? 'hidden lg:flex' : 'flex'
          } flex-col min-h-0 rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] overflow-hidden`}
        >
          <div className="px-4 py-3 border-b border-[var(--at-border)] flex items-center justify-between text-xs font-mono text-[var(--at-muted)]">
            <span>YOUR TICKETS ({filteredTickets.length})</span>
            <span className="text-[10px]">Tenant Isolated</span>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-[var(--at-border)]">
            {filteredTickets.length === 0 ? (
              <div className="p-8 text-center">
                <LifeBuoy size={28} className="mx-auto mb-3 text-[var(--at-muted)] opacity-60" />
                <div className="text-sm font-medium text-[var(--at-text)] mb-1">No matching tickets</div>
                <p className="text-xs text-[var(--at-muted)] mb-4">
                  Need help with sensor setup, ingestion, or billing? Open a tracked support ticket instead of emailing manually.
                </p>
                {!demoMode && (
                  <button
                    type="button"
                    onClick={() => setShowCreate(true)}
                    className="at-btn at-btn-primary at-btn-sm"
                  >
                    <Plus size={13} /> Open Support Ticket
                  </button>
                )}
              </div>
            ) : (
              filteredTickets.map((t) => {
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
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono text-[11px] font-semibold text-accent">
                        {t.reference_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold ${priorityBadgeClass(t.priority)}`}
                      >
                        {t.priority.toUpperCase()}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-[var(--at-text)] line-clamp-2 mb-2">
                      {t.subject}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-mono ${statusBadgeClass(t.status)}`}
                      >
                        {t.display_status}
                      </span>
                      <span className="text-[11px] text-[var(--at-muted)] font-mono">
                        {t.reply_count} {t.reply_count === 1 ? 'reply' : 'replies'} · {formatTicketAge(t.last_activity_at)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right pane: Ticket Thread */}
        <div
          className={`${
            selectedId ? 'flex' : 'hidden lg:flex'
          } flex-col min-h-0 rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] overflow-hidden`}
        >
          {!activeTicket ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[var(--at-muted)]">
              <LifeBuoy size={32} className="mb-3 opacity-50" />
              <div className="text-sm font-medium text-[var(--at-text)]">Select a ticket to inspect</div>
              <p className="text-xs mt-1 max-w-sm">
                View ordered replies, download redacted diagnostic attachments, or reopen a resolved issue within 7 days.
              </p>
            </div>
          ) : (
            <>
              {/* Thread header */}
              <div className="px-4 sm:px-6 py-4 border-b border-[var(--at-border)] bg-[var(--at-surface-raised)] shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      className="lg:hidden inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--at-border)] text-xs font-mono text-[var(--at-text)]"
                      aria-label="Back to ticket list"
                    >
                      <ArrowLeft size={13} />
                      Back
                    </button>
                    <span className="font-mono text-xs font-bold text-accent">{activeTicket.reference_code}</span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold ${statusBadgeClass(activeTicket.status)}`}
                    >
                      {activeTicket.display_status}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold ${priorityBadgeClass(activeTicket.priority)}`}
                    >
                      {activeTicket.priority.toUpperCase()}
                    </span>
                  </div>

                  {activeTicket.can_reopen && !demoMode && (
                    <button
                      type="button"
                      onClick={() => setShowReopen(true)}
                      className="at-btn at-btn-secondary at-btn-sm"
                    >
                      <RotateCcw size={13} />
                      Reopen Ticket
                    </button>
                  )}
                </div>

                <h3 className="text-base sm:text-lg font-semibold text-[var(--at-text)] mt-2">
                  {activeTicket.subject}
                </h3>
                <div className="text-[11px] font-mono text-[var(--at-muted)] mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  <span>Opened {formatTicketDate(activeTicket.created_at)}</span>
                  <span>Last activity {formatTicketAge(activeTicket.last_activity_at)}</span>
                  {activeTicket.reopened_at && (
                    <span className="text-amber-400">Reopened {formatTicketDate(activeTicket.reopened_at)}</span>
                  )}
                </div>
              </div>

              {/* Lifecycle notice banners */}
              {activeTicket.status === 'resolved' && (
                <div className="mx-4 sm:mx-6 mt-3 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-400 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock size={14} className="shrink-0" />
                    <span>
                      Marked <strong>Resolved</strong> on {formatTicketDate(activeTicket.resolved_at)}.{' '}
                      {activeTicket.can_reopen
                        ? `Reopen window remains open until ${formatTicketDate(activeTicket.closes_at)}.`
                        : '7-day reopen window closed.'}
                    </span>
                  </div>
                </div>
              )}

              {activeTicket.status === 'closed' && (
                <div className="mx-4 sm:mx-6 mt-3 rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-bg)] px-3.5 py-2.5 text-xs text-[var(--at-muted)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Lock size={14} className="shrink-0" />
                    <span>
                      This ticket closed permanently after the 7-day window ({formatTicketDate(activeTicket.closed_at)}) and is read-only.
                    </span>
                  </div>
                  {!demoMode && (
                    <button
                      type="button"
                      onClick={() => openFollowUpModal(activeTicket)}
                      className="text-accent font-mono font-semibold hover:underline"
                    >
                      Open Follow-Up Ticket
                    </button>
                  )}
                </div>
              )}

              {/* Messages Thread */}
              <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-4">
                {loadingDetail ? (
                  <div className="text-xs font-mono text-[var(--at-muted)]">Loading thread…</div>
                ) : (
                  messages.map((msg) => {
                    const isStaff = msg.author_role === 'staff';
                    return (
                      <div
                        key={msg.id}
                        className={`rounded-xl border p-4 ${
                          isStaff
                            ? 'border-accent/35 bg-accent/5'
                            : 'border-[var(--at-border)] bg-[var(--at-surface-raised)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--at-bg)] border border-[var(--at-border)] text-[var(--at-muted)]">
                              #{msg.seq}
                            </span>
                            <span className="text-xs font-semibold text-[var(--at-text)]">
                              {msg.author_label}
                            </span>
                            <span
                              className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                                isStaff
                                  ? 'border-accent/40 text-accent bg-accent/10'
                                  : 'border-[var(--at-border)] text-[var(--at-muted)]'
                              }`}
                            >
                              {isStaff ? 'SECURITY TEAM' : 'CUSTOMER'}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-[var(--at-muted)]">
                            {formatTicketDate(msg.created_at)}
                          </span>
                        </div>
                        <div className="text-sm leading-relaxed text-[var(--at-text-secondary)] whitespace-pre-wrap break-words">
                          {msg.body}
                        </div>
                        <TicketAttachmentList
                          attachments={msg.attachments}
                          onDownload={handleDownload}
                          disabled={demoMode}
                        />
                      </div>
                    );
                  })
                )}
              </div>

              {/* Customer Reply Composer */}
              {activeTicket.can_reply && !demoMode && (
                <form
                  onSubmit={handleReplySubmit}
                  className="p-4 sm:p-5 border-t border-[var(--at-border)] bg-[var(--at-surface-raised)] space-y-3 shrink-0"
                >
                  <textarea
                    rows={3}
                    maxLength={20000}
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Write a reply to ANTITODE security support..."
                    className="w-full rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-bg)] px-3 py-2 text-sm text-[var(--at-text)] placeholder:text-[var(--at-muted)] focus:border-accent focus:outline-none resize-y"
                  />

                  {replyFiles.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {replyFiles.map((f, idx) => (
                        <span
                          key={`${f.name}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--at-border-strong)] bg-[var(--at-bg)] px-2 py-1 text-xs font-mono text-[var(--at-text)]"
                        >
                          {f.name}
                          <button
                            type="button"
                            onClick={() =>
                              setReplyFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remove ${f.name}`}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <input
                        ref={replyFileInputRef}
                        type="file"
                        multiple
                        accept={ACCEPTED_TICKET_EXTENSIONS}
                        className="sr-only"
                        onChange={(e) => {
                          const picked = Array.from(e.target.files ?? []);
                          if (picked.length) setReplyFiles((prev) => [...prev, ...picked].slice(0, 5));
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => replyFileInputRef.current?.click()}
                        className="at-btn at-btn-secondary at-btn-sm"
                      >
                        <Paperclip size={13} />
                        Attach Evidence
                      </button>
                      <span className="text-[11px] text-[var(--at-muted)] hidden sm:inline">
                        PII, credentials &amp; internal IPs auto-redacted server-side
                      </span>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="at-btn at-btn-primary at-btn-sm"
                    >
                      <Send size={13} />
                      {submitting ? 'Sending…' : 'Send Reply'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create Ticket Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => !submitting && setShowCreate(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Create support ticket"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-[var(--at-border-strong)] bg-[var(--at-surface)] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--at-border)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <LifeBuoy size={18} className="text-accent" />
                <h3 className="text-base font-semibold text-[var(--at-text)]">Open Support Ticket</h3>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowCreate(false)}
                className="text-[var(--at-muted)] hover:text-[var(--at-text)]"
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--at-muted)] mb-1">
                  Subject
                </label>
                <input
                  required
                  maxLength={300}
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="Short summary (e.g. Shipper TLS error on node-3)"
                  className="w-full rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-bg)] px-3 py-2 text-sm text-[var(--at-text)] focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--at-muted)] mb-1">
                  Priority
                </label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as TicketPriority)}
                  className="w-full rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-bg)] px-3 py-2 text-sm text-[var(--at-text)] focus:border-accent focus:outline-none"
                >
                  <option value="low">Low — Question or minor guidance</option>
                  <option value="normal">Normal — Standard troubleshooting</option>
                  <option value="high">High — Production telemetry degraded</option>
                  <option value="urgent">Urgent — Security incident or complete outage</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--at-muted)] mb-1">
                  Details
                </label>
                <textarea
                  required
                  rows={5}
                  maxLength={20000}
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  placeholder="Describe the issue, impacted servers/sensors, and steps already taken..."
                  className="w-full rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-bg)] px-3 py-2 text-sm text-[var(--at-text)] focus:border-accent focus:outline-none"
                />
              </div>

              <div className="rounded-lg border border-[var(--at-border)] bg-[var(--at-bg)] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-[var(--at-text-secondary)]">
                    <ShieldCheck size={14} className="text-emerald-400 shrink-0" />
                    <span>Attachments are scrubbed server-side before staff access</span>
                  </div>
                  <input
                    ref={createFileInputRef}
                    type="file"
                    multiple
                    accept={ACCEPTED_TICKET_EXTENSIONS}
                    className="sr-only"
                    onChange={(e) => {
                      const picked = Array.from(e.target.files ?? []);
                      if (picked.length) setNewFiles((prev) => [...prev, ...picked].slice(0, 5));
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => createFileInputRef.current?.click()}
                    className="at-btn at-btn-secondary at-btn-sm"
                  >
                    <Paperclip size={13} /> Add Files
                  </button>
                </div>
                {newFiles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {newFiles.map((f, idx) => (
                      <span
                        key={`${f.name}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded border border-[var(--at-border-strong)] px-2 py-0.5 text-[11px] font-mono text-[var(--at-text)]"
                      >
                        {f.name}
                        <button
                          type="button"
                          onClick={() => setNewFiles((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowCreate(false)}
                  className="at-btn at-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="at-btn at-btn-primary"
                >
                  {submitting ? 'Submitting…' : 'Submit Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reopen Confirmation Modal */}
      {showReopen && activeTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => !submitting && setShowReopen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Reopen support ticket"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--at-border-strong)] bg-[var(--at-surface)] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--at-text)]">
                Reopen {activeTicket.reference_code}
              </h3>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowReopen(false)}
                className="text-[var(--at-muted)]"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[var(--at-muted)] leading-5">
              Reopening returns this ticket directly to the previously assigned security engineer so you do not start triage over.
            </p>
            <textarea
              rows={3}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Optional note explaining why the issue needs follow-up..."
              className="w-full rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-bg)] px-3 py-2 text-sm text-[var(--at-text)] focus:border-accent focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowReopen(false)}
                className="at-btn at-btn-secondary at-btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleReopenConfirm()}
                className="at-btn at-btn-primary at-btn-sm"
              >
                <RotateCcw size={13} />
                {submitting ? 'Reopening…' : 'Confirm Reopen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
