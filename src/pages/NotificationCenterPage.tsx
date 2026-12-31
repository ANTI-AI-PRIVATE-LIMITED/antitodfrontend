import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  Eye,
  Inbox,
  LifeBuoy,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import PageHeader from '../components/layout/PageHeader';
import {
  notificationsStore,
  type NotificationsStoreSnapshot,
} from '../../api/services/notificationsStore';
import {
  type NotificationCategory,
  type NotificationInboxItem,
  type NotificationSeverity,
} from '../../api/services/notificationsService';
import { formatRelativeAge } from '../../api/services/serverHealthAlertsStore';

interface NotificationCenterPageProps {
  onNavigate?: (viewId: string) => void;
}

type CategoryTab = 'all' | NotificationCategory;

const CATEGORY_TABS: Array<{ id: CategoryTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'threat', label: 'Threats' },
  { id: 'health', label: 'Health' },
  { id: 'agent', label: 'Agents' },
  { id: 'watchlist', label: 'Watchlists' },
  { id: 'ticket', label: 'Support' },
  { id: 'system', label: 'System' },
];

const PAGE_LIMIT = 25;

function categoryMeta(cat: NotificationCategory): { label: string; icon: React.ReactNode; badgeClass: string; iconClass: string } {
  const neutralPill = 'bg-white/[0.04] text-neutral-300 border-white/15';
  switch (cat) {
    case 'threat':
      return {
        label: 'Threat',
        icon: <ShieldAlert size={14} />,
        badgeClass: neutralPill,
        iconClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
      };
    case 'health':
      return {
        label: 'Health',
        icon: <Activity size={14} />,
        badgeClass: neutralPill,
        iconClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      };
    case 'agent':
      return {
        label: 'Agent',
        icon: <Server size={14} />,
        badgeClass: neutralPill,
        iconClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
      };
    case 'watchlist':
      return {
        label: 'Watchlist',
        icon: <Eye size={14} />,
        badgeClass: neutralPill,
        iconClass: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
      };
    case 'ticket':
      return {
        label: 'Support',
        icon: <LifeBuoy size={14} />,
        badgeClass: neutralPill,
        iconClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
      };
    default:
      return {
        label: 'System',
        icon: <Sparkles size={14} />,
        badgeClass: neutralPill,
        iconClass: 'bg-neutral-500/15 text-neutral-300 border-neutral-500/35',
      };
  }
}

function severityBadgeClass(sev: NotificationSeverity): string {
  switch (sev) {
    case 'critical':
      return 'bg-red-950/80 text-red-300 border-red-500/40';
    case 'high':
      return 'bg-amber-950/80 text-amber-300 border-amber-500/40';
    case 'medium':
      return 'bg-yellow-950/70 text-yellow-300 border-yellow-500/35';
    case 'low':
      return 'bg-sky-950/70 text-sky-300 border-sky-500/35';
    default:
      return 'bg-emerald-950/70 text-emerald-300 border-emerald-500/35';
  }
}

function formatFullTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export default function NotificationCenterPage({ onNavigate }: NotificationCenterPageProps) {
  const [snap, setSnap] = useState<NotificationsStoreSnapshot>(() =>
    notificationsStore.getCached()
  );
  const [categoryFilter, setCategoryFilter] = useState<CategoryTab>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | NotificationSeverity>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setOffset(0);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const unsubscribe = notificationsStore.subscribe(setSnap);
    return unsubscribe;
  }, []);

  const loadInbox = useCallback(
    async (force = true) => {
      await notificationsStore.fetch(force, {
        category: categoryFilter,
        severity: severityFilter,
        unreadOnly,
        search: debouncedSearch || undefined,
        limit: PAGE_LIMIT,
        offset,
      });
    },
    [categoryFilter, severityFilter, unreadOnly, debouncedSearch, offset]
  );

  useEffect(() => {
    void loadInbox(true);
  }, [loadInbox]);

  const summary = snap.summary ?? snap.data;
  const unreadCount = summary?.unreadCount ?? 0;
  const criticalHighUnread =
    (summary?.bySeverity?.critical ?? 0) + (summary?.bySeverity?.high ?? 0);
  const items = snap.data?.notifications ?? [];
  const total = snap.data?.total ?? items.length;

  const categoryCounts = useMemo(() => {
    return summary?.byCategory ?? {
      health: 0,
      agent: 0,
      threat: 0,
      watchlist: 0,
      ticket: 0,
      system: 0,
    };
  }, [summary]);

  const visibleUnreadCount =
    categoryFilter === 'all' ? unreadCount : categoryCounts[categoryFilter] ?? 0;

  const hasActiveFilters =
    categoryFilter !== 'all' ||
    severityFilter !== 'all' ||
    unreadOnly ||
    debouncedSearch.length > 0;

  const clearAllFilters = () => {
    setCategoryFilter('all');
    setSeverityFilter('all');
    setUnreadOnly(false);
    setSearch('');
    setDebouncedSearch('');
    setOffset(0);
  };

  const handleMarkRead = async (notificationId: string) => {
    setBusyId(notificationId);
    try {
      await notificationsStore.markRead(notificationId);
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenRecord = async (item: NotificationInboxItem) => {
    if (!item.read) {
      await handleMarkRead(item.NotificationId);
    }
    if (item.LinkPath && onNavigate) {
      onNavigate(item.LinkPath);
    }
  };

  const handleMarkAll = async () => {
    setMarkingAll(true);
    try {
      await notificationsStore.markAllRead(categoryFilter);
      await loadInbox(true);
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-y-auto custom-scrollbar bg-[var(--at-bg)]">
      <PageHeader
        breadcrumbs={[{ label: 'System' }, { label: 'Notification Center' }]}
        title="Notification Center"
        description="Durable account inbox with severity triage, direct record links, and cross-device read state"
        actions={
          <div className="flex items-center gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/integrations?tab=alert-rules')}
                className="at-btn at-btn-ghost flex items-center gap-1.5 text-xs border border-[var(--at-border)]"
              >
                <Sparkles size={13} className="text-accent" />
                Alert Rules
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadInbox(true)}
              disabled={snap.loading}
              className="at-btn at-btn-ghost flex items-center gap-1.5 text-xs"
            >
              <RefreshCw size={13} className={snap.loading ? 'animate-spin' : ''} />
              Refresh
            </button>
            {visibleUnreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAll()}
                disabled={markingAll}
                className="at-btn at-btn-primary flex items-center gap-1.5 text-xs"
              >
                <CheckCheck size={14} />
                {markingAll ? 'Updating...' : categoryFilter === 'all' ? 'Mark all read' : `Mark ${categoryFilter} read`}
              </button>
            )}
          </div>
        }
      />

      <div className="p-4 sm:p-6 space-y-5 max-w-6xl w-full mx-auto">
        {/* KPI strip */}
        <div className="inbox-summary grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--at-muted)]">
                Unread in Inbox
              </span>
              <div className="text-2xl font-bold text-[var(--at-text)] mt-1 tabular-nums">
                {unreadCount}
              </div>
              <span className="text-[11px] text-[var(--at-muted)]">
                Synced across all signed-in devices
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg border border-accent/30 bg-accent/10 text-accent flex items-center justify-center">
              <Bell size={18} />
            </div>
          </div>

          <div className="rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--at-muted)]">
                Critical &amp; High Unread
              </span>
              <div className="text-2xl font-bold text-[var(--at-text)] mt-1 tabular-nums">
                {criticalHighUnread}
              </div>
              <span className="text-[11px] text-[var(--at-muted)]">
                {summary?.bySeverity?.critical ?? 0} critical · {summary?.bySeverity?.high ?? 0} high
              </span>
            </div>
            <div
              className={`w-10 h-10 rounded-lg border flex items-center justify-center ${
                criticalHighUnread > 0
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                  : 'border-[var(--at-border)] bg-[var(--at-surface-2)] text-[var(--at-muted)]'
              }`}
            >
              <AlertTriangle size={18} />
            </div>
          </div>

          <div className="rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--at-muted)]">
                Matching Events
              </span>
              <div className="text-2xl font-bold text-[var(--at-text)] mt-1 tabular-nums">
                {total}
              </div>
              <span className="text-[11px] text-[var(--at-muted)]">
                {items.length > 0
                  ? `Latest ${formatRelativeAge(items[0].CreatedAt)}`
                  : hasActiveFilters
                  ? 'No matching events'
                  : 'No active backlog'}
              </span>
            </div>
            <div className="w-10 h-10 rounded-lg border border-[var(--at-border)] bg-[var(--at-surface-2)] text-[var(--at-muted)] flex items-center justify-center">
              <Inbox size={18} />
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] p-3.5 space-y-3">
          <div role="tablist" aria-label="Notification categories" className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_TABS.map((tab) => {
              const active = categoryFilter === tab.id;
              const badge = tab.id === 'all' ? unreadCount : categoryCounts[tab.id] ?? 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setCategoryFilter(tab.id);
                    setOffset(0);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 cursor-pointer ${
                    active
                      ? 'bg-accent/15 text-accent border-accent/40'
                      : 'bg-transparent text-[var(--at-muted)] border-transparent hover:bg-white/5 hover:text-[var(--at-text)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {badge > 0 && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                        active
                          ? 'bg-accent text-white'
                          : 'bg-white/10 text-[var(--at-text)]'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--at-muted)] pointer-events-none"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search notifications" placeholder="Search title, server, IP or ticket"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[var(--at-bg)] border border-[var(--at-border)] text-xs text-[var(--at-text)] placeholder:text-[var(--at-muted)] focus:outline-none focus:border-accent"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Filter by severity"
                value={severityFilter}
                onChange={(e) => {
                  setSeverityFilter(e.target.value as 'all' | NotificationSeverity);
                  setOffset(0);
                }}
                className="px-3 py-2 rounded-lg bg-[var(--at-bg)] border border-[var(--at-border)] text-xs text-[var(--at-text)] focus:outline-none focus:border-accent"
              >
                <option value="all">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
                <option value="info">Info</option>
              </select>

              <button
                type="button"
                aria-pressed={unreadOnly}
                onClick={() => {
                  setUnreadOnly((v) => !v);
                  setOffset(0);
                }}
                className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  unreadOnly
                    ? 'bg-accent/15 text-accent border-accent/40'
                    : 'bg-[var(--at-bg)] text-[var(--at-muted)] border-[var(--at-border)] hover:text-[var(--at-text)]'
                }`}
              >
                Unread only
              </button>
            </div>
          </div>
        </div>

        {/* Error notice */}
        {snap.error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300 flex items-center justify-between gap-3">
            <span>{snap.error}</span>
            <button
              type="button"
              onClick={() => void loadInbox(true)}
              className="underline font-mono text-[11px] cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Inbox rows */}
        <div className="rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] overflow-hidden">
          {snap.loading && items.length === 0 ? (
            <div className="py-14 text-center text-xs text-[var(--at-muted)] font-mono">
              Loading notifications...
            </div>
          ) : items.length === 0 ? (
            <div className="py-14 px-6 flex flex-col items-center justify-center text-center">
              <div className="w-11 h-11 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mb-3">
                <CheckCircle2 size={20} />
              </div>
              <h3 className="text-sm font-semibold text-[var(--at-text)]">
                {unreadOnly && categoryFilter === 'all'
                  ? 'No unread notifications'
                  : 'No matching notifications'}
              </h3>
              <p className="text-xs text-[var(--at-muted)] mt-1 max-w-md">
                {categoryFilter !== 'all'
                  ? `No ${unreadOnly ? 'unread ' : ''}${categoryFilter} events matched your filters.`
                  : unreadOnly
                  ? 'Everything matching this view has already been read across your devices.'
                  : 'Threat spikes, server health transitions, agent connections, and ticket replies appear here as a durable event trail.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-3 px-3 py-1.5 rounded-lg border border-[var(--at-border)] bg-white/5 hover:bg-white/10 text-xs text-[var(--at-text)] cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[var(--at-border)]">
              {items.map((item) => {
                const cat = categoryMeta(item.Category);
                const busy = busyId === item.NotificationId;
                return (
                  <div
                    key={item.NotificationId}
                    className={`p-4 transition-colors flex flex-col sm:flex-row sm:items-start gap-3 ${
                      item.read
                        ? 'opacity-75 hover:bg-white/[0.02]'
                        : 'bg-accent/[0.03] hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <span
                        title={item.read ? 'Read' : 'Unread'}
                        className={`mt-2 w-2 h-2 rounded-full shrink-0 ${
                          item.read ? 'bg-neutral-600' : 'bg-accent'
                        }`}
                      />
                      <div className={`p-2 rounded-lg border shrink-0 ${cat.iconClass}`}>
                        {cat.icon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleOpenRecord(item)}
                            className="text-sm font-semibold text-[var(--at-text)] hover:text-accent hover:underline text-left cursor-pointer"
                          >
                            {item.Title}
                          </button>
                          <span
                            className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border ${severityBadgeClass(
                              item.Severity
                            )}`}
                          >
                            {item.Severity}
                          </span>
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${cat.badgeClass}`}
                          >
                            {cat.label}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--at-muted)] mt-1 leading-relaxed">
                          {item.Message}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] font-mono text-[var(--at-muted)]">
                          <span title={formatFullTimestamp(item.CreatedAt)}>
                            {formatRelativeAge(item.CreatedAt)} · {formatFullTimestamp(item.CreatedAt)}
                          </span>
                          {item.SourceId && (
                            <span className="px-1.5 py-0.5 rounded bg-black/30 border border-white/10 text-neutral-300">
                              {item.SourceType ? `${item.SourceType}: ` : ''}
                              {item.SourceId}
                            </span>
                          )}
                          {item.read && item.readAt && (
                            <span className="text-emerald-400/90">
                              Read {formatRelativeAge(item.readAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-start sm:justify-end gap-2 shrink-0 pl-0 sm:pl-0 pt-1 sm:pt-0 w-full sm:w-auto">
                      {item.LinkPath && onNavigate && (
                        <button
                          type="button"
                          onClick={() => void handleOpenRecord(item)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg bg-white/5 hover:bg-white/10 border border-[var(--at-border)] text-xs text-[var(--at-text)] cursor-pointer whitespace-nowrap"
                        >
                          <span>{item.LinkLabel || 'Inspect Record'}</span>
                          <ExternalLink size={11} />
                        </button>
                      )}
                      {!item.read && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleMarkRead(item.NotificationId)}
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 min-h-[36px] sm:min-h-0 rounded-lg text-[11px] font-mono text-accent hover:bg-accent/10 border border-accent/30 cursor-pointer whitespace-nowrap"
                        >
                          <Check size={12} />
                          {busy ? 'Saving...' : 'Mark read'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {total > PAGE_LIMIT && (
            <div className="px-4 py-3 border-t border-[var(--at-border)] flex items-center justify-between text-xs font-mono text-[var(--at-muted)]">
              <span>
                Showing {offset + 1}–{Math.min(offset + items.length, total)} of {total}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={offset === 0}
                  onClick={() => setOffset((o) => Math.max(0, o - PAGE_LIMIT))}
                  className="px-2.5 py-1 rounded border border-[var(--at-border)] disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={offset + PAGE_LIMIT >= total}
                  onClick={() => setOffset((o) => o + PAGE_LIMIT)}
                  className="px-2.5 py-1 rounded border border-[var(--at-border)] disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
