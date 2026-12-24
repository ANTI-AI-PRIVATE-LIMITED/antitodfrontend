import "./navigation.css";
import { useEffect, useState, useRef } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Crown,
  ExternalLink,
  HelpCircle,
  Info,
  LifeBuoy,
  LogOut,
  Menu,
  Search,
  Server,
  Settings,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react';
import { findNavGroup, findNavItem } from '../../data/navigation';
import {
  billingService,
  type BillingUsageResponse,
} from '../../../api/services/billingService';
import {
  getStatusPresentation,
  serviceHealthService,
  type ServiceHealthSnapshot,
} from '../../../api/services/serviceHealthService';
import {
  formatRelativeAge,
  serverHealthAlertsStore,
  type ServerAlertsStoreSnapshot,
} from '../../../api/services/serverHealthAlertsStore';
import {
  notificationsStore,
  type NotificationsStoreSnapshot,
} from '../../../api/services/notificationsStore';
import {
  PLAN_TIERS,
  formatInr,
  planPriceInr,
  getStoredPlan,
  type PlanTier,
} from '../../data/planTiering';
import { isPublicDemo, exitDemoMode } from '../../utils/demoMode';
import { normalizeOnboardingCall } from '../../utils/onboardingCall';
import { useAuth } from '../../../contexts/AuthContext';

interface HeaderProps {
  activeView: string;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onOpenSearch: () => void;
  onNavigate?: (viewId: string) => void;
  onOpenSettings?: () => void;
}

export default function Header({
  activeView,
  sidebarCollapsed,
  onToggleSidebar,
  onOpenSearch,
  onNavigate,
  onOpenSettings,
}: HeaderProps) {
  const { removeToken, admin, account, permissions, permissionsLoaded } = useAuth();
  const demoMode = isPublicDemo();
  const isCustomer = Boolean(admin?.CustomerID || account?.CustomerID);
  const isPlatformStaff = !demoMode && permissionsLoaded && !isCustomer;
  const canViewServers = !demoMode && permissionsLoaded && permissions.includes('infrastructure.servers.view');
  const canManageServers = !demoMode && permissionsLoaded && permissions.includes('infrastructure.servers.manage');
  const [time, setTime] = useState(new Date());
  const [usage, setUsage] = useState<BillingUsageResponse | null>(null);
  const [healthSnapshot, setHealthSnapshot] = useState<ServiceHealthSnapshot>(() =>
    serviceHealthService.getCached()
  );
  const [serverAlertsSnap, setServerAlertsSnap] = useState<ServerAlertsStoreSnapshot>(() =>
    serverHealthAlertsStore.getCached()
  );
  const [notifSnap, setNotifSnap] = useState<NotificationsStoreSnapshot>(() =>
    notificationsStore.getCached()
  );
  const [showPlanMenu, setShowPlanMenu] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const planMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const notificationsPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (showNotifications) {
      notificationsPanelRef.current?.focus();
    }
  }, [showNotifications]);

  useEffect(() => {
    const handleOutsideNotifications = (e: MouseEvent) => {
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(e.target as Node)
      ) {
        setShowNotifications(false);
      }
    };
    if (showNotifications) {
      document.addEventListener('mousedown', handleOutsideNotifications);
    }
    return () =>
      document.removeEventListener('mousedown', handleOutsideNotifications);
  }, [showNotifications]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setShowUserMenu(false);
      }
    };
    if (showUserMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showUserMenu]);

  useEffect(() => {
    const menu = showUserMenu ? userMenuRef : showNotifications ? notificationsRef : showPlanMenu ? planMenuRef : null;
    if (!menu) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setShowUserMenu(false);
      setShowNotifications(false);
      setShowPlanMenu(false);
      menu.current?.querySelector<HTMLButtonElement>('button[aria-expanded]')?.focus();
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [showUserMenu, showNotifications, showPlanMenu]);

  const handleSignOut = () => {
    if (isPublicDemo()) {
      exitDemoMode();
    } else {
      removeToken();
      window.location.href = '/login';
    }
  };
  const item = findNavItem(activeView);
  const group = findNavGroup(activeView);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTime(new Date());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isPlatformStaff) return;
    const unsubscribe = serviceHealthService.subscribe(setHealthSnapshot);
    serviceHealthService.fetchHealth(false);
    const poll = window.setInterval(() => {
      serviceHealthService.fetchHealth(true);
    }, 30_000);
    return () => {
      unsubscribe();
      window.clearInterval(poll);
    };
  }, [isPlatformStaff]);

  useEffect(() => {
    if (!canViewServers) return;
    const unsubscribe = serverHealthAlertsStore.subscribe(setServerAlertsSnap);
    serverHealthAlertsStore.fetch(false);
    const poll = window.setInterval(() => {
      serverHealthAlertsStore.fetch(true);
    }, 60_000);
    return () => {
      unsubscribe();
      window.clearInterval(poll);
    };
  }, [canViewServers]);

  useEffect(() => {
    const unsubscribe = notificationsStore.subscribe(setNotifSnap);
    notificationsStore.fetch(false);
    return () => {
      unsubscribe();
    };
  }, [demoMode, admin?.AdminID]);

  const unreadAlertsCount =
    notifSnap.summary !== null
      ? notifSnap.summary.unreadCount
      : notifSnap.data !== null
        ? notifSnap.data.unreadCount
        : canViewServers
          ? serverAlertsSnap.data?.counts?.unacknowledged ?? 0
          : 0;
  const headerNotifications = notifSnap.data?.notifications ?? [];
  const headerAlerts = canViewServers ? serverAlertsSnap.data?.alerts ?? [] : [];
  const hasActiveServerWarning =
    (notifSnap.summary?.bySeverity?.critical ?? 0) + (notifSnap.summary?.bySeverity?.high ?? 0) > 0 ||
    headerAlerts.some((a) => !a.Acknowledged && a.AlertType === 'warning');

  const statusUi = getStatusPresentation(healthSnapshot.report, {
    error: healthSnapshot.error,
    isDemo: demoMode,
    isCustomer,
  });

  useEffect(() => {
    let mounted = true;
    const loadUsage = async () => {
      try {
        if (isPublicDemo()) {
          if (mounted) {
            const stored = getStoredPlan();
            const config = PLAN_TIERS[stored] || PLAN_TIERS.basic;
            setUsage({
              plan: {
                id: stored,
                label: stored === 'basic' ? 'Public Demo' : `${config.name} Plan`,
                status: 'active',
                active: true,
              },
              usage: {
                servers: { used: 3, limit: config.maxHoneypots },
                users: { used: 1, limit: stored === 'enterprise' ? 9999 : stored === 'pro' ? 10 : 5 },
              },
            });
          }
          return;
        }
        const data = await billingService.getUsage();
        if (mounted) setUsage(data);
      } catch {
        // Fallback or unauthenticated
      }
    };
    loadUsage();
    // Ingestion runs in the background, so refresh to catch the event quota filling up.
    const usageTimer = isPublicDemo() ? undefined : window.setInterval(loadUsage, 60_000);

    const handleAuth = () => loadUsage();
    const handlePlanChanged = (e: Event) => {
      const custom = e as CustomEvent<{ plan: PlanTier }>;
      const newPlan = custom.detail?.plan;
      if (!newPlan) return;
      const config = PLAN_TIERS[newPlan];
      if (!config) return;

      setUsage((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          plan: {
            ...prev.plan!,
            id: newPlan,
            label: `${config.name} Plan`,
            status: 'active',
            active: true,
          },
          usage: {
            servers: {
              used: prev.usage?.servers?.used ?? 3,
              limit: config.maxHoneypots,
            },
            users: {
              used: prev.usage?.users?.used ?? 1,
              limit: newPlan === 'enterprise' ? 9999 : newPlan === 'pro' ? 10 : 5,
            },
          },
        };
      });
    };

    window.addEventListener('auth-changed', handleAuth);
    window.addEventListener('plan-changed', handlePlanChanged);
    return () => {
      window.clearInterval(usageTimer);
      mounted = false;
      window.removeEventListener('auth-changed', handleAuth);
      window.removeEventListener('plan-changed', handlePlanChanged);
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (planMenuRef.current && !planMenuRef.current.contains(e.target as Node)) {
        setShowPlanMenu(false);
      }
    };
    if (showPlanMenu) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showPlanMenu]);

  return (
    <header className="at-header at-header-shell">
      <div className="at-header-left">
        <button
          type="button"
          className={`at-header-menu ${sidebarCollapsed ? "is-visible" : ""}`}
          aria-expanded={!sidebarCollapsed}
          onClick={onToggleSidebar}
          aria-label={sidebarCollapsed ? 'Open sidebar' : 'Collapse sidebar'}
          title={sidebarCollapsed ? 'Open navigation' : 'Collapse navigation'}
        >
          <Menu size={17} />
        </button>

        <div className="at-header-breadcrumbs" aria-label="Current module">
          <span className="at-header-breadcrumb-muted">
            {group?.title ?? 'Workspace'}
          </span>
          <ChevronRight size={13} />
          <strong>
            {item?.label ??
              (activeView === 'dashboard' ? 'Dashboard' : 'Module Unavailable')}
          </strong>
        </div>
      </div>

      <button
        type="button"
        className="at-global-search at-global-search-shell"
        onClick={onOpenSearch}
        aria-label="Open global search"
      >
        <Search size={15} />
        <span>Search workspace</span>
        <span className="at-command-hint">
          {/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}
        </span>
      </button>

      <div className="at-header-right">

        <button
          type="button"
          className="at-header-quick-action at-header-quick-action--secondary"
          title="Help"
          aria-label="Open help"
          onClick={() => onNavigate && onNavigate('help')}
        >
          <HelpCircle size={18} />
        </button>

        {/* Notifications Popover */}
        <div className="relative nav-alerts" ref={notificationsRef}>
          <button
            type="button"
            className="at-header-quick-action at-header-notification"
            aria-expanded={showNotifications}
            title={
              unreadAlertsCount > 0
                ? `${unreadAlertsCount} unread notification(s)`
                : 'Notifications'
            }
            aria-label={
              unreadAlertsCount > 0
                ? `Notifications (${unreadAlertsCount} unread)`
                : 'Notifications'
            }
            onClick={() => {
              notificationsStore.fetch(true);
              if (canViewServers && !showNotifications) {
                serverHealthAlertsStore.fetch(true);
              }
              setShowNotifications((prev) => !prev);
            }}
          >
            <Bell size={18} />
            {unreadAlertsCount > 0 ? (
              <span
                className={hasActiveServerWarning ? '!bg-amber-400 animate-pulse' : '!bg-emerald-400'}
              />
            ) : null}
          </button>

          {showNotifications && (
            <div
              ref={notificationsPanelRef}
              role="dialog"
              aria-label="Notifications"
              tabIndex={-1}
              className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:right-0 top-[58px] sm:top-full sm:mt-2 w-auto sm:w-[400px] bg-[#111] border border-neutral-800 rounded-xl shadow-2xl p-4 z-50 animate-fade-in font-sans focus:outline-none"
            >
              <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
                <div className="flex items-center gap-2">
                  <Bell size={14} className="text-accent" />
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    Notifications
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {unreadAlertsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        void notificationsStore.markAllRead();
                      }}
                      className="text-[11px] text-accent hover:underline font-mono px-2 py-1 -my-1 rounded hover:bg-white/5 cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${unreadAlertsCount > 0
                      ? hasActiveServerWarning
                        ? 'text-amber-300 bg-amber-500/10 border-amber-500/30'
                        : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30'
                      : 'text-neutral-400 bg-neutral-900 border-neutral-800'
                      }`}
                  >
                    {unreadAlertsCount} Unread
                  </span>
                </div>
              </div>

              {headerNotifications.length === 0 ? (
                <div className="py-6 flex flex-col items-center justify-center text-center">
                  <div className="w-8 h-8 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-500 mb-2">
                    <CheckCircle size={15} className="text-emerald-500" />
                  </div>
                  <span className="text-xs text-neutral-300 font-medium">
                    All caught up
                  </span>
                  <span className="text-[11px] text-neutral-400 mt-0.5">
                    Threats, server health, agents, and ticket updates appear here
                  </span>
                </div>
              ) : (
                <div className="py-2 pr-3 [scrollbar-gutter:stable] max-h-72 overflow-y-auto custom-scrollbar divide-y divide-neutral-800/80">
                  {headerNotifications.slice(0, 8).map((item) => {
                    const sevBadge =
                      item.Severity === 'critical'
                        ? {
                            box: 'bg-red-500/15 border-red-500/40 text-red-400',
                            text: 'text-red-400',
                            icon: <ShieldAlert size={12} />,
                          }
                        : item.Severity === 'high'
                        ? {
                            box: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
                            text: 'text-amber-300',
                            icon: <AlertTriangle size={12} />,
                          }
                        : item.Severity === 'medium'
                        ? {
                            box: 'bg-yellow-500/10 border-yellow-500/35 text-yellow-300',
                            text: 'text-yellow-300',
                            icon: item.Category === 'ticket' ? <LifeBuoy size={12} /> : <Info size={12} />,
                          }
                        : {
                            box: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
                            text: 'text-emerald-400',
                            icon: item.Category === 'agent' ? <Server size={12} /> : <CheckCircle size={12} />,
                          };

                    return (
                      <div
                        key={item.NotificationId}
                        className={`py-2.5 flex items-start gap-2.5 ${item.read ? 'opacity-60' : ''
                          }`}
                      >
                        <div className={`mt-0.5 p-1.5 rounded border shrink-0 ${sevBadge.box}`}>
                          {sevBadge.icon}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setShowNotifications(false);
                                if (!item.read) {
                                  void notificationsStore.markRead(item.NotificationId);
                                }
                                onNavigate?.(item.LinkPath || 'notifications');
                              }}
                              className="text-xs font-semibold text-white hover:text-accent hover:underline text-left leading-snug cursor-pointer"
                            >
                              {item.Title}
                            </button>
                            <span className="text-[10px] font-mono text-neutral-400 shrink-0 pt-0.5">
                              {formatRelativeAge(item.CreatedAt)}
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-400 mt-0.5 leading-snug line-clamp-2">
                            {item.Message}
                          </p>
                          <div className="flex items-center justify-between gap-2 mt-1.5 text-[10px] font-mono">
                            <span className="uppercase flex items-center gap-1.5">
                              <span className="text-neutral-400">{item.Category}</span>
                              <span className="text-neutral-600">·</span>
                              <span className={sevBadge.text}>{item.Severity}</span>
                            </span>
                            {!item.read && (
                              <button
                                type="button"
                                onClick={() => void notificationsStore.markRead(item.NotificationId)}
                                className="inline-flex items-center gap-1 text-accent hover:underline px-2 py-1 -my-1 -mr-1 rounded hover:bg-accent/10 cursor-pointer"
                              >
                                <Check size={10} /> Mark read
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="pt-2.5 border-t border-neutral-800/80 flex items-center justify-between text-[10px] text-neutral-400 font-mono">
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifications(false);
                    onNavigate?.('notifications');
                  }}
                  className="text-accent hover:underline py-1 cursor-pointer"
                >
                  Open Notification Center →
                </button>
                {isPlatformStaff && onNavigate ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowNotifications(false);
                      onNavigate('service_health');
                    }}
                    className={`flex items-center gap-1 hover:underline cursor-pointer ${statusUi.tone === 'down'
                      ? 'text-rose-400'
                      : statusUi.tone === 'degraded'
                        ? 'text-amber-300'
                        : statusUi.tone === 'neutral'
                          ? 'text-neutral-400'
                          : 'text-emerald-400'
                      }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${statusUi.tone === 'down'
                        ? 'bg-rose-500'
                        : statusUi.tone === 'degraded'
                          ? 'bg-amber-400 animate-pulse'
                          : statusUi.tone === 'neutral'
                            ? 'bg-neutral-500'
                            : 'bg-emerald-500 animate-pulse'
                        }`}
                    />{' '}
                    {statusUi.ingestionLabel}
                  </button>
                ) : (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />{' '}
                    {statusUi.ingestionLabel}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Public Demo Badge (Task 62) */}
        {isPublicDemo() && (
          <div className="at-header-demo-pill flex items-center gap-1.5 h-7 px-2 sm:px-2.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-amber-950/60 text-amber-300 border border-amber-500/40 shadow-sm shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
            <span className="hidden sm:inline">Read-only demo</span>
            <span className="sm:hidden">Demo</span>
            <button
              type="button"
              onClick={() => exitDemoMode()}
              className="ml-0.5 sm:ml-1 text-[9px] text-amber-400 hover:text-white underline cursor-pointer"
              title="Exit demo and log in with real account"
            >
              Exit
            </button>
          </div>
        )}

        {/* Billing Plan & Quota Badge */}
        {usage && (
          <div className={`relative ${isPublicDemo() ? 'at-header-plan-demo-hidden' : ''}`} ref={planMenuRef}>
            {usage.platform ? (
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-purple-950/60 text-purple-300 border border-purple-500/40">
                Staff
              </span>
            ) : usage.plan ? (
              <>
                <button
                  type="button"
                  aria-expanded={showPlanMenu}
                  onClick={() => setShowPlanMenu((prev) => !prev)}
                  className={`flex items-center gap-1 sm:gap-1.5 h-7 sm:h-auto px-2 sm:px-2.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-mono font-bold uppercase tracking-wider border transition-all whitespace-nowrap ${usage.plan.id === 'pro'
                    ? 'bg-blue-950/60 text-blue-400 border-blue-500/40 hover:border-blue-400 hover:shadow-lg hover:shadow-blue-500/20'
                    : 'bg-neutral-900/90 text-neutral-300 border-neutral-700/80 hover:border-neutral-500 hover:text-white hover:bg-neutral-800'
                    }`}
                  title={`Subscription: ${usage.plan.label}. Click to view quotas.`}
                >
                  {usage.plan.id === 'pro' ? (
                    <Crown size={12} className="text-blue-400 shrink-0" />
                  ) : (
                    <Zap size={12} className="text-neutral-400 shrink-0" />
                  )}
                  <span className="hidden sm:inline">{isPublicDemo() ? "Usage" : usage.plan.label}</span>
                  <span className="sm:hidden">{usage.plan.label.replace(/\s*Demo$/i, '')}</span>
                  {typeof usage.usage?.servers?.used === 'number' &&
                    typeof usage.usage?.servers?.limit === 'number' && (
                      <span className="hidden sm:inline text-[10px] text-neutral-400 font-normal">
                        ({usage.usage.servers.used}/{usage.usage.servers.limit})
                      </span>
                    )}
                  {usage.usage?.eventsThisMonth &&
                    (usage.usage.eventsThisMonth.blocked ? (
                      <span className="hidden md:inline text-[10px] px-1.5 rounded bg-red-950 text-red-400 border border-red-500/30">
                        Events blocked
                      </span>
                    ) : usage.usage.eventsThisMonth.used >= usage.usage.eventsThisMonth.limit * 0.8 ? (
                      <span className="hidden md:inline text-[10px] px-1.5 rounded bg-amber-950 text-amber-300 border border-amber-500/30">
                        Events near limit
                      </span>
                    ) : null)}
                  <ChevronDown size={11} className="text-neutral-400 shrink-0" />
                </button>

                {showPlanMenu && (
                  <div className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:right-0 top-[58px] sm:top-full sm:mt-2 w-auto sm:w-72 bg-[#0e1117] border border-neutral-800 rounded-xl shadow-2xl p-4 z-50 animate-slide-in-up font-mono text-xs space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
                      <div>
                        <span className="text-[10px] text-neutral-400 uppercase tracking-widest block">
                          Current Subscription
                        </span>
                        <span className="text-sm font-bold text-white flex items-center gap-1.5 pt-0.5">
                          {usage.plan.label} Plan
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded uppercase font-bold ${usage.plan.active
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-500/30'
                              : 'bg-red-950 text-red-400 border border-red-500/30'
                              }`}
                          >
                            {usage.plan.id === 'free' ? (usage.plan.active ? 'active' : 'ended') : usage.plan.status}
                          </span>
                        </span>
                      </div>
                      {usage.plan.id !== 'free' && typeof usage.plan.daysLeft === 'number' && (
                        <span className="text-[11px] text-neutral-400">
                          {usage.plan.daysLeft}d left
                        </span>
                      )}
                    </div>

                    {/* Quota meters */}
                    <div className="space-y-2">
                      {usage.usage?.servers && (
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-neutral-400">Servers Used</span>
                            <span className="text-white font-bold">
                              {usage.usage.servers.used} / {usage.usage.servers.limit}
                            </span>
                          </div>
                          <div className="w-full bg-neutral-800 h-1.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${usage.usage.servers.used >= usage.usage.servers.limit
                                ? 'bg-[#d62828]'
                                : 'bg-sky-500'
                                }`}
                              style={{
                                width: `${Math.min(
                                  100,
                                  (usage.usage.servers.used /
                                    usage.usage.servers.limit) *
                                  100,
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {usage.usage?.eventsThisMonth && (
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-neutral-400">Events This Month</span>
                            <span className="text-white font-bold">
                              {usage.usage.eventsThisMonth.used.toLocaleString()} /{' '}
                              {usage.usage.eventsThisMonth.limit.toLocaleString()}
                            </span>
                          </div>
                          <div className="w-full bg-neutral-800 h-1.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${usage.usage.eventsThisMonth.blocked ? 'bg-[#d62828]' : 'bg-sky-500'
                                }`}
                              style={{
                                width: `${Math.min(
                                  100,
                                  (usage.usage.eventsThisMonth.used /
                                    usage.usage.eventsThisMonth.limit) *
                                  100,
                                )}%`,
                              }}
                            />
                          </div>
                          {usage.usage.eventsThisMonth.blocked && (
                            <p role="alert" className="text-[10px] text-red-400">
                              New events are being blocked. Upgrade to keep ingesting.
                            </p>
                          )}
                        </div>
                      )}

                      {usage.usage?.users && (
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-neutral-400">Team Users</span>
                            <span className="text-white font-bold">
                              {usage.usage.users.used} / {usage.usage.users.limit}
                            </span>
                          </div>
                          <div className="w-full bg-neutral-800 h-1.5 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-500 rounded-full"
                              style={{
                                width: `${Math.min(
                                  100,
                                  (usage.usage.users.used /
                                    usage.usage.users.limit) *
                                  100,
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {(() => {
                        const meeting = normalizeOnboardingCall(usage.onboardingCall);
                        if (!meeting.visible) return null;
                        return (
                          <div className="border-t border-neutral-800 pt-2.5 space-y-2 text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-neutral-300 font-medium">
                                <Calendar
                                  size={11}
                                  className={
                                    meeting.status === 'scheduled'
                                      ? 'text-emerald-400'
                                      : meeting.status === 'cancelled'
                                        ? 'text-amber-400'
                                        : 'text-neutral-400'
                                  }
                                />
                                <span>Onboarding Call</span>
                              </div>
                              <span
                                className={`text-[10px] font-semibold uppercase tracking-wide ${meeting.status === 'scheduled'
                                  ? 'text-emerald-400'
                                  : meeting.status === 'cancelled'
                                    ? 'text-amber-400'
                                    : 'text-neutral-400'
                                  }`}
                              >
                                {meeting.status === 'scheduled'
                                  ? 'Scheduled'
                                  : meeting.status === 'cancelled'
                                    ? 'Cancelled'
                                    : 'Not booked'}
                              </span>
                            </div>
                            {meeting.status === 'scheduled' && meeting.formattedTime && (
                              <div className="text-[10px] text-neutral-300">
                                {meeting.formattedTime}
                              </div>
                            )}
                            <div className="flex items-center gap-1.5">
                              {meeting.status === 'scheduled' && meeting.joinHref ? (
                                <>
                                  <a
                                    href={meeting.joinHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25 font-semibold"
                                  >
                                    Join Meeting <ExternalLink size={10} />
                                  </a>
                                  {meeting.bookHref && (
                                    <a
                                      href={meeting.bookHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center px-2 py-1 rounded border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-600 text-[10px]"
                                    >
                                      Reschedule
                                    </a>
                                  )}
                                </>
                              ) : meeting.bookHref ? (
                                <a
                                  href={meeting.bookHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-neutral-200 hover:border-accent hover:text-white font-semibold"
                                >
                                  {meeting.status === 'cancelled' ? 'Rebook Call' : 'Schedule Call'}{' '}
                                  <ExternalLink size={10} />
                                </a>
                              ) : null}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Upgrade / Choose Coverage action button */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowPlanMenu(false);
                        window.dispatchEvent(
                          new CustomEvent('open-plan-upgrade', {
                            detail: {
                              code: 'PLAN_UPGRADE',
                              limit: usage.usage?.servers?.limit,
                              used: usage.usage?.servers?.used,
                            },
                          }),
                        );
                      }}
                      className="w-full py-2.5 px-3 rounded-lg bg-accent hover:bg-accent-hover text-white font-bold text-center border border-accent transition-all shadow-md shadow-accent/25 hover:shadow-accent/40 cursor-pointer"
                    >
                      {usage.plan.id === 'free'
                        ? 'Upgrade Plan'
                        : usage.plan.id === 'basic'
                          ? `Upgrade to Pro (${formatInr(planPriceInr({ id: 'pro', priceInrPerMonth: usage.upgrade?.priceInrPerMonth }) ?? PLAN_TIERS.pro.priceMonthly)}/mo)`
                          : 'Manage Subscription'}
                    </button>
                  </div>
                )}
              </>
            ) : null}
          </div>
        )}

        <div className="at-header-divider" />

        {isPlatformStaff && onNavigate ? (
          <button
            type="button"
            onClick={() => onNavigate('service_health')}
            className={`at-header-session at-header-session--button is-${statusUi.tone}`}
            aria-label={`System status: ${statusUi.headerLabel}`}
            title={
              healthSnapshot.report?.summary ||
              'Inspect platform service health, ingestion lag, and background workers'
            }
          >
            <span className="at-header-session-dot" />
            <span className="at-header-session-copy">
              <strong>{statusUi.headerLabel}</strong>
              <small>
                {time.toLocaleTimeString('en-US', {
                  hour12: false,
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </small>
            </span>
          </button>
        ) : (
          <div className={`at-header-session is-${statusUi.tone}`} aria-label="System status">
            <span className="at-header-session-dot" />
            <span className="at-header-session-copy">
              <strong>{statusUi.headerLabel}</strong>
              <small>
                {time.toLocaleTimeString('en-US', {
                  hour12: false,
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </small>
            </span>
          </div>
        )}

        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            className="at-header-user hover:ring-2 hover:ring-accent/50 transition-all cursor-pointer"
            aria-expanded={showUserMenu}
            aria-label="Account menu"
            title="Account profile & sign out"
            onClick={() => setShowUserMenu((prev) => !prev)}
          >
            <span className="at-header-user-avatar">
              {(admin?.DisplayName?.trim() || admin?.AdminEmail || 'A').charAt(0).toUpperCase()}
            </span>
          </button>

          {showUserMenu && (
            <div className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:right-0 top-[58px] sm:top-full sm:mt-2 w-auto sm:w-64 bg-[#0e1117] border border-neutral-800 rounded-xl shadow-2xl p-3 z-50 animate-slide-in-up font-mono text-xs space-y-3">
              <div className="flex items-center gap-3 pb-3 border-b border-neutral-800">
                <div className="w-9 h-9 rounded-full bg-accent/15 border border-accent/40 flex items-center justify-center text-accent font-bold text-sm">
                  {(admin?.DisplayName?.trim() || admin?.AdminEmail || 'A').charAt(0).toUpperCase()}
                </div>
                <div className="overflow-hidden">
                  <div className="text-white font-bold truncate text-xs">
                    {admin?.DisplayName?.trim() || admin?.AdminEmail || 'Security Admin'}
                  </div>
                  <div className="text-[10px] text-neutral-400 flex items-center gap-1.5 pt-0.5">
                    <span className="truncate">{admin?.AdminID ? 'ID: ' + admin.AdminID : admin?.AdminEmail}</span>
                    <span className="px-1.5 py-0.2 rounded text-[9px] bg-neutral-800 text-neutral-300">
                      {isPublicDemo() ? 'Demo' : usage?.platform ? 'Staff' : usage?.plan?.label ?? 'Account'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowUserMenu(false);
                      onOpenSettings();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-neutral-300 hover:text-white hover:bg-neutral-800/80 transition-colors text-left text-xs cursor-pointer"
                  >
                    <Settings size={14} className="text-neutral-400" />
                    <span>Settings & API Keys</span>
                  </button>
                )}

                {onNavigate && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserMenu(false);
                        onNavigate('billing');
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-neutral-300 hover:text-white hover:bg-neutral-800/80 transition-colors text-left text-xs cursor-pointer"
                    >
                      <CreditCard size={14} className="text-neutral-400" />
                      <span>Billing &amp; Subscriptions</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserMenu(false);
                        onNavigate('help');
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-neutral-300 hover:text-white hover:bg-neutral-800/80 transition-colors text-left text-xs cursor-pointer"
                    >
                      <HelpCircle size={14} className="text-neutral-400" />
                      <span>System Guide &amp; Help</span>
                    </button>
                  </>
                )}
              </div>

              <div className="pt-2 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-950/40 transition-colors text-left text-xs font-bold cursor-pointer"
                >
                  <LogOut size={14} />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
