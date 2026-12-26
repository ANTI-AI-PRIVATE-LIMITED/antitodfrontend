import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  History,
  Key,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Webhook,
  X,
  Zap,
} from 'lucide-react';
import alertRulesService, {
  type AlertChannelType,
  type AlertDelivery,
  type AlertDeliveryStatus,
  type AlertRule,
  type AlertSeverity,
  type AlertSource,
  type CreateAlertRuleInput,
  type TestAlertRuleResult,
} from '../../../api/services/alertRulesService';
import {
  DEMO_ALERT_DELIVERIES,
  DEMO_ALERT_RULES,
} from '../../data/demo/governanceAndBilling';
import { formatRelativeAge } from '../../../api/services/serverHealthAlertsStore';

interface AlertRulesPanelProps {
  demoMode: boolean;
  canManage: boolean;
  canTest: boolean;
  highlightedRuleId?: string | null;
  openCreateSignal?: number;
}

const ALL_SEVERITIES: Array<{ id: AlertSeverity; label: string; chipClass: string }> = [
  { id: 'critical', label: 'Critical', chipClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35' },
  { id: 'high', label: 'High', chipClass: 'bg-orange-500/15 text-orange-300 border-orange-500/35' },
  { id: 'medium', label: 'Medium', chipClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
  { id: 'low', label: 'Low', chipClass: 'bg-lime-500/15 text-lime-300 border-lime-500/35' },
  { id: 'info', label: 'Info', chipClass: 'bg-neutral-700/40 text-neutral-300 border-neutral-600' },
];

const ALL_SOURCES: Array<{ id: AlertSource; label: string }> = [
  { id: 'threat', label: 'Threat Signals' },
  { id: 'health', label: 'Server Health' },
  { id: 'agent', label: 'Edge Agents' },
  { id: 'watchlist', label: 'Watchlists' },
  { id: 'ticket', label: 'Support Tickets' },
  { id: 'system', label: 'System Events' },
];

const COOLDOWN_PRESETS: Array<{ seconds: number; label: string }> = [
  { seconds: 0, label: 'No cooldown (every event)' },
  { seconds: 300, label: '5 minutes' },
  { seconds: 600, label: '10 minutes' },
  { seconds: 900, label: '15 minutes (recommended)' },
  { seconds: 1800, label: '30 minutes' },
  { seconds: 3600, label: '1 hour' },
  { seconds: 21600, label: '6 hours' },
];

function formatCooldownLabel(seconds: number): string {
  if (!seconds || seconds <= 0) return 'None';
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

function channelMeta(channel: AlertChannelType): {
  label: string;
  icon: React.ReactNode;
  badgeClass: string;
} {
  switch (channel) {
    case 'slack':
      return {
        label: 'Slack',
        icon: <MessageSquare size={13} />,
        badgeClass: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
      };
    case 'webhook':
      return {
        label: 'Webhook',
        icon: <Webhook size={13} />,
        badgeClass: 'bg-accent/10 text-accent border-accent/30',
      };
    case 'email':
    default:
      return {
        label: 'Email',
        icon: <Mail size={13} />,
        badgeClass: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
      };
  }
}

function deliveryStatusBadge(status: AlertDeliveryStatus | null): {
  label: string;
  cls: string;
} {
  switch (status) {
    case 'delivered':
      return {
        label: 'Delivered',
        cls: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
      };
    case 'retrying':
      return {
        label: 'Retrying',
        cls: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
      };
    case 'failed':
      return {
        label: 'Failed',
        cls: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
      };
    case 'suppressed_cooldown':
      return {
        label: 'Cooldown Skipped',
        cls: 'bg-neutral-800 text-neutral-300 border-neutral-700',
      };
    case 'pending':
      return {
        label: 'Pending',
        cls: 'bg-neutral-800 text-neutral-300 border-neutral-700',
      };
    default:
      return {
        label: 'Never triggered',
        cls: 'bg-neutral-900 text-neutral-500 border-neutral-800',
      };
  }
}

export const AlertRulesPanel: React.FC<AlertRulesPanelProps> = ({
  demoMode,
  canManage,
  canTest,
  highlightedRuleId = null,
  openCreateSignal = 0,
}) => {
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [channelFilter, setChannelFilter] = useState<'all' | AlertChannelType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'failed' | 'retrying' | 'delivered'>('all');

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<AlertRule | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formEnabled, setFormEnabled] = useState(true);
  const [formSeverities, setFormSeverities] = useState<AlertSeverity[]>(['critical', 'high']);
  const [formSources, setFormSources] = useState<AlertSource[]>(['threat', 'health', 'agent']);
  const [formChannel, setFormChannel] = useState<AlertChannelType>('slack');
  const [formRecipients, setFormRecipients] = useState('');
  const [formWebhookUrl, setFormWebhookUrl] = useState('');
  const [showWebhookUrl, setShowWebhookUrl] = useState(false);
  const [formAuthHeader, setFormAuthHeader] = useState('Authorization');
  const [formAuthToken, setFormAuthToken] = useState('');
  const [formSigningSecret, setFormSigningSecret] = useState('');
  const [formCooldownSeconds, setFormCooldownSeconds] = useState(900);
  const [formMaxRetries, setFormMaxRetries] = useState(3);
  const [formRetryDelaySeconds, setFormRetryDelaySeconds] = useState(15);

  // Delete confirmation modal
  const [pendingDelete, setPendingDelete] = useState<AlertRule | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Test delivery state
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, TestAlertRuleResult>>({});

  // Delivery history modal
  const [historyRule, setHistoryRule] = useState<AlertRule | null>(null);
  const [deliveries, setDeliveries] = useState<AlertDelivery[]>([]);
  const [deliveriesLoading, setDeliveriesLoading] = useState(false);

  const showNotice = useCallback((type: 'success' | 'error', message: string) => {
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    setNotice({ type, message });
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 6500);
  }, []);

  /**
   * Zero-retention secret cleanup: clear all webhook URLs (which contain Slack/webhook tokens),
   * bearer tokens, and HMAC secrets when closing, cancelling, or unmounting.
   */
  const resetRuleFormState = useCallback(() => {
    setEditingRule(null);
    setFormName('');
    setFormDescription('');
    setFormEnabled(true);
    setFormSeverities(['critical', 'high']);
    setFormSources(['threat', 'health', 'agent']);
    setFormChannel('slack');
    setFormRecipients('');
    setFormWebhookUrl('');
    setShowWebhookUrl(false);
    setFormAuthHeader('Authorization');
    setFormAuthToken('');
    setFormSigningSecret('');
    setFormCooldownSeconds(900);
    setFormMaxRetries(3);
    setFormRetryDelaySeconds(15);
    setFormError(null);
  }, []);

  const closeModal = useCallback(() => {
    resetRuleFormState();
    setModalOpen(false);
  }, [resetRuleFormState]);

  useEffect(() => {
    return () => {
      resetRuleFormState();
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, [resetRuleFormState]);

  useEffect(() => {
    if (!modalOpen && !pendingDelete && !historyRule) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (pendingDelete && !deleting) {
        setPendingDelete(null);
        return;
      }
      if (historyRule) {
        setHistoryRule(null);
        return;
      }
      if (modalOpen && !saving) {
        closeModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, pendingDelete, historyRule, deleting, saving, closeModal]);

  const loadRules = useCallback(async (quiet = false) => {
    if (demoMode) {
      setRules(DEMO_ALERT_RULES);
      setError(null);
      setLoading(false);
      return;
    }
    if (!quiet) setLoading(true);
    setError(null);
    try {
      const res = await alertRulesService.listRules();
      const nextRules = res.rules || [];
      setRules(nextRules);
      setTestResults((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const r of nextRules) {
          const existing = next[r.ruleId];
          if (
            existing?.delivery?.status === 'retrying' &&
            (r.lastDeliveryStatus === 'failed' || r.lastDeliveryStatus === 'delivered')
          ) {
            delete next[r.ruleId];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    } catch (err: any) {
      const status = err?.response?.status;
      const msg = err?.response?.data?.message || err?.message || 'Failed to load alert rules.';
      if (status === 402) {
        setError('Subscription Inactive: Alert rule delivery requires an active plan.');
      } else {
        setError(msg);
      }
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [demoMode]);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const loadDeliveries = useCallback(
    async (rule: AlertRule, quiet = false) => {
      if (demoMode) {
        setDeliveries(DEMO_ALERT_DELIVERIES[rule.ruleId] || []);
        setDeliveriesLoading(false);
        return;
      }
      if (!quiet) setDeliveriesLoading(true);
      try {
        const res = await alertRulesService.listRuleDeliveries(rule.ruleId, 30);
        setDeliveries(res.deliveries || []);
      } catch (err: any) {
        showNotice('error', err?.response?.data?.message || 'Failed to load delivery attempts.');
      } finally {
        if (!quiet) setDeliveriesLoading(false);
      }
    },
    [demoMode, showNotice]
  );

  // Auto-poll while any rule is actively retrying or pending so the owner observes terminal outcome live
  const hasActiveRetries = useMemo(
    () =>
      rules.some(
        (r) => r.lastDeliveryStatus === 'retrying' || r.lastDeliveryStatus === 'pending'
      ),
    [rules]
  );

  useEffect(() => {
    if (demoMode || !hasActiveRetries) return;
    const id = window.setInterval(() => {
      void loadRules(true);
      if (historyRule) void loadDeliveries(historyRule, true);
    }, 3000);
    return () => window.clearInterval(id);
  }, [demoMode, hasActiveRetries, historyRule, loadRules, loadDeliveries]);

  const openCreateModal = useCallback(() => {
    if (demoMode || !canManage) return;
    resetRuleFormState();
    setModalOpen(true);
  }, [demoMode, canManage, resetRuleFormState]);

  const prevOpenSignalRef = useRef(openCreateSignal);
  useEffect(() => {
    if (openCreateSignal > prevOpenSignalRef.current) {
      prevOpenSignalRef.current = openCreateSignal;
      openCreateModal();
    }
  }, [openCreateSignal, openCreateModal]);

  const openEditModal = (rule: AlertRule) => {
    setEditingRule(rule);
    setFormName(rule.name);
    setFormDescription(rule.description || '');
    setFormEnabled(rule.enabled);
    setFormSeverities(rule.severities.length ? rule.severities : ['critical', 'high']);
    setFormSources(rule.sources.length ? rule.sources : ['threat']);
    setFormChannel(rule.channelType);
    setFormRecipients((rule.recipientEmails || []).join(', '));
    // Write-only: leave webhook URL and secrets blank unless replacing them
    setFormWebhookUrl('');
    setFormAuthHeader(rule.authHeader || 'Authorization');
    setFormAuthToken('');
    setFormSigningSecret('');
    setFormCooldownSeconds(rule.cooldownSeconds ?? 900);
    setFormMaxRetries(rule.maxRetries ?? 3);
    setFormRetryDelaySeconds(rule.retryDelaySeconds ?? 15);
    setFormError(null);
    setModalOpen(true);
  };

  const toggleSeverity = (sev: AlertSeverity) => {
    setFormSeverities((prev) =>
      prev.includes(sev) ? (prev.length > 1 ? prev.filter((s) => s !== sev) : prev) : [...prev, sev]
    );
  };

  const toggleSource = (src: AlertSource) => {
    setFormSources((prev) =>
      prev.includes(src) ? (prev.length > 1 ? prev.filter((s) => s !== src) : prev) : [...prev, src]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const name = formName.trim();
    if (!name) {
      setFormError('Rule name is required.');
      return;
    }

    const emails = formRecipients
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (formChannel === 'email' && emails.length === 0) {
      setFormError('Enter at least one recipient email address.');
      return;
    }

    const urlTrimmed = formWebhookUrl.trim();
    if (formChannel !== 'email' && !editingRule && !urlTrimmed) {
      setFormError(
        formChannel === 'slack'
          ? 'Slack Incoming Webhook URL is required (https://hooks.slack.com/services/...).'
          : 'Webhook HTTPS URL is required.'
      );
      return;
    }

    if (urlTrimmed && !urlTrimmed.toLowerCase().startsWith('https://')) {
      setFormError('Destination URL must use https:// (plain HTTP and internal IPs are blocked).');
      return;
    }

    setSaving(true);
    try {
      const payload: CreateAlertRuleInput = {
        name,
        description: formDescription.trim() || null,
        enabled: formEnabled,
        severities: formSeverities,
        sources: formSources,
        channelType: formChannel,
        cooldownSeconds: formCooldownSeconds,
        maxRetries: formMaxRetries,
        retryDelaySeconds: formRetryDelaySeconds,
      };

      if (formChannel === 'email') {
        payload.recipientEmails = emails;
      } else {
        if (urlTrimmed) payload.webhookUrl = urlTrimmed;
        if (formChannel === 'webhook') {
          if (formAuthHeader.trim()) payload.authHeader = formAuthHeader.trim();
          if (formAuthToken.trim()) payload.authToken = formAuthToken.trim();
          if (formSigningSecret.trim()) payload.signingSecret = formSigningSecret.trim();
        }
      }

      if (editingRule) {
        await alertRulesService.updateRule(editingRule.ruleId, payload);
        showNotice('success', `Updated alert rule "${name}".`);
      } else {
        await alertRulesService.createRule(payload);
        showNotice('success', `Created alert rule "${name}".`);
      }

      closeModal();
      await loadRules();
    } catch (err: any) {
      setFormError(err?.response?.data?.message || err?.message || 'Failed to save alert rule.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (rule: AlertRule) => {
    if (demoMode || !canManage) return;
    try {
      const updated = await alertRulesService.updateRule(rule.ruleId, { enabled: !rule.enabled });
      setRules((prev) => prev.map((r) => (r.ruleId === rule.ruleId ? updated : r)));
      showNotice(
        'success',
        `Alert rule "${rule.name}" ${updated.enabled ? 'enabled' : 'paused'}.`
      );
    } catch (err: any) {
      showNotice('error', err?.response?.data?.message || 'Failed to toggle rule state.');
    }
  };

  const handleTestDelivery = async (rule: AlertRule) => {
    if (demoMode || !canTest) return;
    setTestingId(rule.ruleId);
    try {
      const res = await alertRulesService.testRule(rule.ruleId);
      setTestResults((prev) => ({ ...prev, [rule.ruleId]: res }));
      showNotice(res.ok ? 'success' : 'error', res.message);
      await loadRules(true);
    } catch (err: any) {
      const message = err?.response?.data?.message || err?.message || 'Test delivery failed.';
      showNotice('error', message);
    } finally {
      setTestingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete || demoMode || !canManage) return;
    setDeleting(true);
    try {
      await alertRulesService.deleteRule(pendingDelete.ruleId);
      setRules((prev) => prev.filter((r) => r.ruleId !== pendingDelete.ruleId));
      showNotice('success', `Deleted alert rule "${pendingDelete.name}".`);
      setPendingDelete(null);
    } catch (err: any) {
      showNotice('error', err?.response?.data?.message || 'Failed to delete alert rule.');
    } finally {
      setDeleting(false);
    }
  };

  const filteredRules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rules.filter((r) => {
      if (channelFilter !== 'all' && r.channelType !== channelFilter) return false;
      if (statusFilter !== 'all' && r.lastDeliveryStatus !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        r.name,
        r.description || '',
        r.ownerEmail || '',
        r.webhookHost || '',
        ...(r.recipientEmails || []),
        r.lastError || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [rules, channelFilter, statusFilter, searchQuery]);

  const stats = useMemo(() => {
    const failed = rules.filter((r) => r.lastDeliveryStatus === 'failed').length;
    const retrying = rules.filter((r) => r.lastDeliveryStatus === 'retrying').length;
    const active = rules.filter((r) => r.enabled).length;
    return { total: rules.length, active, failed, retrying };
  }, [rules]);

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-neutral-800 bg-neutral-900/40">
          <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-400 block mb-1">
            Total Alert Rules
          </span>
          <span className="text-2xl font-bold font-mono text-white">{stats.total}</span>
        </div>

        <div className="p-4 rounded-xl border border-neutral-800 bg-neutral-900/40">
          <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-400 block mb-1">
            Active Rules
          </span>
          <span className="text-2xl font-bold font-mono text-emerald-400">{stats.active}</span>
        </div>

        <div className="p-4 rounded-xl border border-neutral-800 bg-neutral-900/40">
          <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-400 block mb-1">
            Retrying Queue
          </span>
          <span
            className={`text-2xl font-bold font-mono ${
              stats.retrying > 0 ? 'text-amber-400' : 'text-neutral-300'
            }`}
          >
            {stats.retrying}
          </span>
        </div>

        <div
          className={`p-4 rounded-xl border ${
            stats.failed > 0
              ? 'border-rose-500/40 bg-rose-950/25'
              : 'border-neutral-800 bg-neutral-900/40'
          }`}
        >
          <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-400 block mb-1">
            Failed Deliveries
          </span>
          <span
            className={`text-2xl font-bold font-mono ${
              stats.failed > 0 ? 'text-rose-400' : 'text-neutral-300'
            }`}
          >
            {stats.failed}
          </span>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-rose-800/60 bg-rose-950/40 text-rose-300 text-xs flex items-center gap-3">
          <AlertCircle size={18} className="shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            notice.type === 'error'
              ? 'border-rose-800/60 bg-rose-950/40 text-rose-300'
              : 'border-emerald-800/60 bg-emerald-950/40 text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {notice.type === 'error' ? (
              <AlertCircle size={16} className="shrink-0 text-rose-400" />
            ) : (
              <CheckCircle2 size={16} className="shrink-0 text-emerald-400" />
            )}
            <span className="break-words">{notice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss alert rule notification"
            className="p-1 rounded hover:bg-white/10 text-neutral-400 hover:text-white shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Search, Filter & Action Toolbar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-2.5 rounded-xl border border-neutral-800 bg-neutral-900/30">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
          <div className="relative flex-1 sm:max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search rule, recipient, host, or error..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg bg-neutral-950 border border-neutral-800 text-white placeholder-neutral-500 focus:outline-none focus:border-accent"
            />
          </div>

          <select
            aria-label="Filter alert rules by channel"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'all' | AlertChannelType)}
            className="px-3 py-1.5 text-xs rounded-lg bg-neutral-950 border border-neutral-800 text-neutral-300 focus:outline-none focus:border-accent"
          >
            <option value="all">All Channels</option>
            <option value="email">Email</option>
            <option value="slack">Slack Webhook</option>
            <option value="webhook">Custom Webhook</option>
          </select>

          <select
            aria-label="Filter alert rules by delivery outcome"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'failed' | 'retrying' | 'delivered')
            }
            className="px-3 py-1.5 text-xs rounded-lg bg-neutral-950 border border-neutral-800 text-neutral-300 focus:outline-none focus:border-accent"
          >
            <option value="all">All Outcomes</option>
            <option value="failed">Failed Only</option>
            <option value="retrying">Retrying Only</option>
            <option value="delivered">Delivered Only</option>
          </select>
        </div>

        <div className="flex items-center justify-between md:justify-end gap-2">
          <button
            type="button"
            onClick={() => void loadRules()}
            disabled={loading}
            className="p-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 disabled:opacity-50"
            title="Refresh alert rules"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>

          {(canManage || demoMode) && (
            <button
              type="button"
              onClick={openCreateModal}
              disabled={demoMode}
              title={demoMode ? 'Read-only in Demo Mode: sign in to create alert rules' : undefined}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors ${
                demoMode
                  ? 'bg-neutral-800/70 border border-neutral-700 text-neutral-500 cursor-not-allowed'
                  : 'bg-accent hover:bg-accent-hover text-white shadow-lg shadow-accent/25'
              }`}
            >
              <Plus size={14} />
              <span>Create Alert Rule</span>
            </button>
          )}
        </div>
      </div>

      {/* Rules List */}
      <div className="space-y-3">
        {loading ? (
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/20 py-16 flex flex-col items-center justify-center gap-3 text-neutral-400">
            <Loader2 size={26} className="animate-spin text-accent" />
            <p className="text-xs">Loading alert routing rules...</p>
          </div>
        ) : filteredRules.length === 0 ? (
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900/20 py-16 px-6 text-center text-neutral-400">
            <BellRing size={34} className="mx-auto mb-3 text-neutral-600" />
            <p className="text-sm font-medium text-neutral-200">
              {rules.length === 0 ? 'No alert rules configured yet' : 'No rules match your filters'}
            </p>
            <p className="text-xs text-neutral-500 mt-1 max-w-md mx-auto">
              Route critical threat signals, server health warnings, and agent outages to Email, Slack, or signed HTTPS webhooks with cooldown suppression and bounded retries.
            </p>
            {canManage && !demoMode && rules.length === 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 px-4 py-2 rounded-xl text-xs font-medium bg-accent hover:bg-accent-hover text-white inline-flex items-center gap-1.5"
              >
                <Plus size={14} />
                <span>Create Your First Alert Rule</span>
              </button>
            )}
          </div>
        ) : (
          filteredRules.map((rule) => {
            const ch = channelMeta(rule.channelType);
            const outcome = deliveryStatusBadge(rule.lastDeliveryStatus);
            const isHighlighted = highlightedRuleId === rule.ruleId;
            const isTesting = testingId === rule.ruleId;
            const latestTest = testResults[rule.ruleId];

            return (
              <div
                key={rule.ruleId}
                data-testid={`alert-rule-${rule.ruleId}`}
                className={`rounded-2xl border p-4 sm:p-5 transition-colors space-y-3 ${
                  rule.lastDeliveryStatus === 'failed'
                    ? 'border-rose-500/40 bg-rose-950/15'
                    : isHighlighted
                    ? 'border-accent bg-accent/[0.04]'
                    : 'border-neutral-800 bg-neutral-900/30 hover:border-neutral-700/80'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-white">{rule.name}</h3>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${ch.badgeClass}`}
                      >
                        {ch.icon}
                        {ch.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono border ${outcome.cls}`}
                      >
                        {rule.lastDeliveryStatus === 'retrying' && (
                          <Loader2 size={10} className="animate-spin" />
                        )}
                        {outcome.label}
                      </span>
                      {isHighlighted && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-accent/15 text-accent border border-accent/30">
                          Selected
                        </span>
                      )}
                    </div>

                    {rule.description && (
                      <p className="text-xs text-neutral-400 leading-relaxed">{rule.description}</p>
                    )}

                    {/* Matching criteria + destination metadata */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {rule.severities.map((sev) => {
                        const meta = ALL_SEVERITIES.find((s) => s.id === sev);
                        return (
                          <span
                            key={sev}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase border ${
                              meta?.chipClass || 'bg-neutral-800 text-neutral-300 border-neutral-700'
                            }`}
                          >
                            {sev}
                          </span>
                        );
                      })}
                      <span className="text-neutral-600 text-[10px] px-1">→</span>
                      {rule.sources.map((src) => (
                        <span
                          key={src}
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-neutral-950 border border-neutral-800 text-neutral-300"
                        >
                          {src}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-neutral-400">
                      <span className="truncate max-w-full">
                        Destination:{' '}
                        <strong className="text-neutral-200 font-normal">
                          {rule.channelType === 'email'
                            ? rule.recipientEmails.join(', ')
                            : rule.webhookUrlMasked || rule.webhookHost || 'Configured (hidden)'}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock size={11} className="text-neutral-500" />
                        Cooldown: {formatCooldownLabel(rule.cooldownSeconds)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <RotateCw size={11} className="text-neutral-500" />
                        Max attempts: {rule.maxRetries}
                      </span>
                      {rule.ownerEmail && <span>Owner: {rule.ownerEmail}</span>}
                      {rule.lastDeliveryAt && (
                        <span>Updated {formatRelativeAge(rule.lastDeliveryAt)}</span>
                      )}
                    </div>
                  </div>

                  {/* Rule controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={demoMode || !canManage}
                      onClick={() => void handleToggleEnabled(rule)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                        rule.enabled
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : 'bg-neutral-800 text-neutral-400 border-neutral-700'
                      } ${demoMode || !canManage ? 'cursor-default opacity-75' : 'hover:opacity-85 cursor-pointer'}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          rule.enabled ? 'bg-emerald-400' : 'bg-neutral-500'
                        }`}
                      />
                      {rule.enabled ? 'Enabled' : 'Paused'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setHistoryRule(rule);
                        void loadDeliveries(rule);
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 inline-flex items-center gap-1.5"
                      title="Inspect delivery attempts and cooldown suppressions"
                    >
                      <History size={12} className="text-neutral-400" />
                      <span>Deliveries</span>
                    </button>

                    {canTest && !demoMode && (
                      <button
                        type="button"
                        disabled={isTesting}
                        onClick={() => void handleTestDelivery(rule)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-700 disabled:opacity-45 inline-flex items-center gap-1.5"
                        title="Send synthetic test delivery (bypasses cooldown)"
                      >
                        {isTesting ? (
                          <Loader2 size={12} className="animate-spin text-accent" />
                        ) : (
                          <Send size={12} className="text-accent" />
                        )}
                        <span>Test Delivery</span>
                      </button>
                    )}

                    {canManage && !demoMode && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(rule)}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800"
                          title="Edit alert rule"
                        >
                          <Zap size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(rule)}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-400 hover:bg-rose-500/10"
                          title="Delete alert rule"
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Final Error Surface Shown Prominently to Rule Owner */}
                {rule.lastDeliveryStatus === 'failed' && rule.lastError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertTriangle size={15} className="text-rose-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="font-semibold text-rose-100">
                          Delivery failed after retries ({rule.ownerEmail ? `owner ${rule.ownerEmail} notified` : 'owner notified'}):
                        </span>{' '}
                        <span className="font-mono text-rose-200 break-all">{rule.lastError}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryRule(rule);
                        void loadDeliveries(rule);
                      }}
                      className="text-[11px] font-mono text-rose-300 underline hover:text-white shrink-0 text-left"
                    >
                      View Attempt Log →
                    </button>
                  </div>
                )}

                {rule.lastDeliveryStatus === 'retrying' && rule.lastError && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-950/35 px-3.5 py-2 text-xs text-amber-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Loader2 size={14} className="animate-spin text-amber-400 shrink-0" />
                      <span className="truncate">
                        Retrying within {rule.maxRetries}-attempt limit — latest error: {rule.lastError}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-amber-300 shrink-0">Auto-updating</span>
                  </div>
                )}

                {latestTest && !(rule.lastDeliveryStatus === 'retrying' && latestTest.delivery?.status === 'retrying') && (
                  <div
                    className={`rounded-xl border px-3 py-2 text-[11px] flex items-center justify-between gap-2 ${
                      latestTest.ok
                        ? 'border-emerald-800/60 bg-emerald-950/35 text-emerald-300'
                        : 'border-rose-800/60 bg-rose-950/35 text-rose-300'
                    }`}
                  >
                    <span>{latestTest.message}</span>
                    {latestTest.delivery?.lastHttpStatus && (
                      <span className="font-mono">Status {latestTest.delivery.lastHttpStatus}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Create / Edit Rule Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
          onClick={() => {
            if (!saving) closeModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingRule ? 'Edit alert rule' : 'Create alert rule'}
            className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-neutral-800 bg-[#0c0d10] p-6 shadow-2xl text-neutral-200"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={closeModal}
              aria-label="Close alert rule modal"
              className="absolute top-5 right-5 p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="p-2.5 rounded-xl bg-accent/15 border border-accent/30 text-accent">
                <BellRing size={20} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">
                  {editingRule ? 'Edit Alert Rule' : 'Create Alert Routing Rule'}
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Match severity &amp; source events, suppress noisy duplicates with cooldowns, and notify owners on failure.
                </p>
              </div>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-xl border border-rose-800/60 bg-rose-950/40 text-rose-300 text-xs flex items-start gap-2">
                <AlertCircle size={15} className="mt-0.5 text-rose-400 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="alert-rule-name" className="block text-neutral-400 font-medium mb-1">
                    Rule Name *
                  </label>
                  <input
                    id="alert-rule-name"
                    type="text"
                    required
                    placeholder="e.g. Critical Honeypot Threats -> Slack"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white placeholder-neutral-600 focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label htmlFor="alert-rule-desc" className="block text-neutral-400 font-medium mb-1">
                    Description (Optional)
                  </label>
                  <input
                    id="alert-rule-desc"
                    type="text"
                    placeholder="Short runbook or escalation note"
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white placeholder-neutral-600 focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* Match Severities */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-neutral-400 font-medium">Match Severities *</span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setFormSeverities(['critical', 'high'])}
                      className="text-accent hover:underline"
                    >
                      Critical &amp; High
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormSeverities(ALL_SEVERITIES.map((s) => s.id))}
                      className="text-neutral-400 hover:text-white"
                    >
                      All
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ALL_SEVERITIES.map((sev) => {
                    const selected = formSeverities.includes(sev.id);
                    return (
                      <button
                        key={sev.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleSeverity(sev.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-mono uppercase border transition-colors ${
                          selected
                            ? sev.chipClass
                            : 'bg-neutral-950 text-neutral-500 border-neutral-800 hover:text-neutral-300'
                        }`}
                      >
                        {selected ? '✓ ' : ''}
                        {sev.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Match Sources */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-neutral-400 font-medium">Event Sources *</span>
                  <button
                    type="button"
                    onClick={() => setFormSources(ALL_SOURCES.map((s) => s.id))}
                    className="text-[11px] text-neutral-400 hover:text-white"
                  >
                    Select All
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ALL_SOURCES.map((src) => {
                    const selected = formSources.includes(src.id);
                    return (
                      <button
                        key={src.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleSource(src.id)}
                        className={`px-2.5 py-2 rounded-lg text-[11px] text-left border transition-colors flex items-center justify-between ${
                          selected
                            ? 'bg-accent/15 border-accent/40 text-white font-medium'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                        }`}
                      >
                        <span>{src.label}</span>
                        {selected && <Check size={12} className="text-accent shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Destination Channel Selector */}
              <div>
                <span className="block text-neutral-400 font-medium mb-1.5">Destination Channel *</span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'email', label: 'Email', desc: 'SMTP alert email' },
                      { id: 'slack', label: 'Slack', desc: 'Incoming Webhook' },
                      { id: 'webhook', label: 'Webhook', desc: 'HTTPS JSON + HMAC' },
                    ] as const
                  ).map((opt) => {
                    const active = formChannel === opt.id;
                    const meta = channelMeta(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setFormChannel(opt.id)}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          active
                            ? 'border-accent bg-accent/15 text-white'
                            : 'border-neutral-800 bg-neutral-950 text-neutral-400 hover:text-neutral-200'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-xs">
                          {meta.icon}
                          <span>{opt.label}</span>
                        </div>
                        <div className="text-[10px] text-neutral-400 mt-0.5">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Channel Configuration */}
              {formChannel === 'email' ? (
                <div>
                  <label htmlFor="alert-rule-emails" className="block text-neutral-400 font-medium mb-1">
                    Recipient Email Address(es) *
                  </label>
                  <input
                    id="alert-rule-emails"
                    type="text"
                    placeholder="soc@company.com, oncall@company.com"
                    value={formRecipients}
                    onChange={(e) => setFormRecipients(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white font-mono placeholder-neutral-600 focus:outline-none focus:border-accent"
                  />
                  <p className="text-[11px] text-neutral-500 mt-1">
                    Separate up to 10 recipients with commas.
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-neutral-800 bg-neutral-950/60 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-neutral-300 flex items-center gap-1.5">
                      <Lock size={13} className="text-accent" />
                      {formChannel === 'slack' ? 'Slack Incoming Webhook URL' : 'Webhook Endpoint & Secrets'}
                    </span>
                    <span className="text-[10px] text-neutral-500 font-mono">
                      Encrypted · Write-only
                    </span>
                  </div>

                  <div>
                    <label htmlFor="alert-rule-webhook-url" className="block text-neutral-400 font-medium mb-1">
                      {formChannel === 'slack' ? 'Slack Webhook URL *' : 'HTTPS Endpoint URL *'}
                    </label>
                    <div className="relative">
                      <input
                        id="alert-rule-webhook-url"
                        type={showWebhookUrl ? 'url' : 'password'}
                        autoComplete="new-password"
                        placeholder={
                          editingRule?.hasWebhookUrl
                            ? `•••••••• (${editingRule.webhookUrlMasked || 'URL is set'} — leave blank to keep)`
                            : formChannel === 'slack'
                            ? 'https://hooks.slack.com/services/T00000/B00000/XXXXXX'
                            : 'https://alerts.company.com/webhooks/antitode'
                        }
                        value={formWebhookUrl}
                        onChange={(e) => setFormWebhookUrl(e.target.value)}
                        className="w-full pl-3 pr-9 py-2 rounded-lg bg-neutral-900 border border-neutral-800 font-mono text-white placeholder-neutral-600 focus:outline-none focus:border-accent"
                      />
                      <button
                        type="button"
                        onClick={() => setShowWebhookUrl((v) => !v)}
                        aria-label={showWebhookUrl ? 'Hide webhook URL' : 'Show webhook URL'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-white"
                      >
                        {showWebhookUrl ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                    <p className="text-[11px] text-neutral-500 mt-1">
                      {formChannel === 'slack'
                        ? 'Must be an https://hooks.slack.com/services/... URL. Stored encrypted; masked in lists.'
                        : 'Public HTTPS endpoints only. Private, loopback, and metadata IPs are blocked by the SSRF guard.'}
                    </p>
                  </div>

                  {formChannel === 'webhook' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-neutral-800/70">
                      <div>
                        <label htmlFor="alert-rule-auth-header" className="block text-neutral-400 font-medium mb-1">
                          Auth Header
                        </label>
                        <input
                          id="alert-rule-auth-header"
                          type="text"
                          value={formAuthHeader}
                          onChange={(e) => setFormAuthHeader(e.target.value)}
                          placeholder="Authorization"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-white focus:outline-none focus:border-accent"
                        />
                      </div>

                      <div>
                        <label htmlFor="alert-rule-auth-token" className="block text-neutral-400 font-medium mb-1">
                          Bearer / API Token
                        </label>
                        <input
                          id="alert-rule-auth-token"
                          type="password"
                          autoComplete="new-password"
                          value={formAuthToken}
                          onChange={(e) => setFormAuthToken(e.target.value)}
                          placeholder={editingRule?.hasAuthToken ? '•••••••• (set)' : 'Optional'}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 font-mono text-white placeholder-neutral-600 focus:outline-none focus:border-accent"
                        />
                      </div>

                      <div>
                        <label htmlFor="alert-rule-hmac" className="block text-neutral-400 font-medium mb-1 flex items-center gap-1">
                          <Key size={11} className="text-neutral-500" /> HMAC Secret
                        </label>
                        <input
                          id="alert-rule-hmac"
                          type="password"
                          autoComplete="new-password"
                          value={formSigningSecret}
                          onChange={(e) => setFormSigningSecret(e.target.value)}
                          placeholder={editingRule?.hasSigningSecret ? '•••••••• (set)' : 'X-Antitode-Signature'}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 font-mono text-white placeholder-neutral-600 focus:outline-none focus:border-accent"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Cooldown & Retries */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="alert-rule-cooldown" className="block text-neutral-400 font-medium mb-1">
                    Cooldown Window
                  </label>
                  <select
                    id="alert-rule-cooldown"
                    value={formCooldownSeconds}
                    onChange={(e) => setFormCooldownSeconds(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white focus:outline-none focus:border-accent"
                  >
                    {COOLDOWN_PRESETS.map((p) => (
                      <option key={p.seconds} value={p.seconds}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="alert-rule-retries" className="block text-neutral-400 font-medium mb-1">
                    Max Attempts (with retries)
                  </label>
                  <select
                    id="alert-rule-retries"
                    value={formMaxRetries}
                    onChange={(e) => setFormMaxRetries(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white focus:outline-none focus:border-accent"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} attempt{n > 1 ? 's' : ''} ({n === 1 ? 'no retries' : `up to ${n - 1} ${n - 1 === 1 ? 'retry' : 'retries'}`})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="alert-rule-backoff" className="block text-neutral-400 font-medium mb-1">
                    Retry Base Delay (sec)
                  </label>
                  <input
                    id="alert-rule-backoff"
                    type="number"
                    min={5}
                    max={600}
                    value={formRetryDelaySeconds}
                    onChange={(e) =>
                      setFormRetryDelaySeconds(Math.max(5, Math.min(600, Number(e.target.value) || 15)))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-white font-mono focus:outline-none focus:border-accent"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formEnabled}
                  onChange={(e) => setFormEnabled(e.target.checked)}
                  className="rounded border-neutral-700 bg-neutral-950 accent-accent"
                />
                <span>Enable rule immediately</span>
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-neutral-400 hover:text-white hover:bg-neutral-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-xs font-medium bg-accent hover:bg-accent-hover text-white disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {saving && <Loader2 size={14} className="animate-spin" />}
                  <span>{editingRule ? 'Save Changes' : 'Create Alert Rule'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delivery Attempts & Error Log Drawer Modal */}
      {historyRule && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
          onClick={() => setHistoryRule(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Alert rule delivery history"
            className="relative w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border border-neutral-800 bg-[#0c0d10] p-6 shadow-2xl text-neutral-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setHistoryRule(null)}
              aria-label="Close delivery log"
              className="absolute top-5 right-5 p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800"
            >
              <X size={18} />
            </button>

            <div className="flex items-start justify-between gap-4 pr-10">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2 flex-wrap">
                  <History size={18} className="text-accent" />
                  <span>Delivery Log — {historyRule.name}</span>
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Per-delivery attempts, backoff retries, cooldown suppressions, and final owner failure errors.
                </p>
              </div>

              <button
                type="button"
                onClick={() => void loadDeliveries(historyRule)}
                disabled={deliveriesLoading}
                className="px-3 py-1.5 rounded-lg text-xs bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 inline-flex items-center gap-1.5 shrink-0"
              >
                <RefreshCw size={12} className={deliveriesLoading ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>
            </div>

            {deliveriesLoading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-neutral-400">
                <Loader2 size={18} className="animate-spin text-accent" />
                <span>Loading delivery history...</span>
              </div>
            ) : deliveries.length === 0 ? (
              <div className="py-12 text-center text-xs text-neutral-500 border border-dashed border-neutral-800 rounded-xl">
                No deliveries recorded yet for this rule. Trigger an alert event or run Test Delivery.
              </div>
            ) : (
              <div className="space-y-3">
                {deliveries.map((d) => {
                  const st = deliveryStatusBadge(d.status);
                  return (
                    <div
                      key={d.deliveryId}
                      className={`rounded-xl border p-4 space-y-2 ${
                        d.status === 'failed'
                          ? 'border-rose-500/40 bg-rose-950/20'
                          : 'border-neutral-800 bg-neutral-950/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-white">{d.eventTitle}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${st.cls}`}
                          >
                            {st.label}
                          </span>
                          {d.isTest && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-neutral-800 text-neutral-300 border border-neutral-700">
                              TEST
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-neutral-400">
                          {d.attemptCount}/{d.maxAttempts} attempts · {formatRelativeAge(d.createdAt)}
                        </span>
                      </div>

                      <p className="text-xs text-neutral-400">{d.eventMessage}</p>

                      {d.lastError && (
                        <div className="rounded-lg border border-rose-500/35 bg-rose-950/40 px-3 py-2 text-[11px] font-mono text-rose-200 flex items-start justify-between gap-2">
                          <span>Error: {d.lastError}</span>
                          {d.ownerNotifiedAt && (
                            <span className="text-[10px] text-rose-300 shrink-0">
                              Owner notified in inbox
                            </span>
                          )}
                        </div>
                      )}

                      {d.attemptHistory.length > 0 && (
                        <div className="pt-1 space-y-1">
                          {d.attemptHistory.map((h) => (
                            <div
                              key={`${d.deliveryId}-${h.attempt}`}
                              className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono px-2.5 py-1 rounded bg-neutral-900/80 border border-neutral-800/80"
                            >
                              <span className={h.ok ? 'text-emerald-400' : 'text-rose-300'}>
                                Attempt #{h.attempt}: {h.ok ? 'OK' : h.error || 'Failed'}
                              </span>
                              <span className="text-neutral-500">
                                {h.status !== null ? `Status ${h.status} · ` : ''}
                                {h.durationMs}ms · {new Date(h.at).toLocaleTimeString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-3 border-t border-neutral-800 flex justify-end">
              <button
                type="button"
                onClick={() => setHistoryRule(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium bg-neutral-800 hover:bg-neutral-700 text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Rule Confirmation Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
          onClick={() => {
            if (!deleting) setPendingDelete(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm alert rule deletion"
            className="w-full max-w-md rounded-2xl border border-rose-900/50 bg-[#0c0d10] p-6 shadow-2xl text-neutral-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400">
                  <Trash2 size={18} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Delete Alert Rule</h2>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    This stops routing matching events and deletes its delivery log.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                aria-label="Cancel alert rule deletion"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs text-neutral-300 leading-relaxed">
              Delete alert rule{' '}
              <span className="font-mono font-semibold text-white">"{pendingDelete.name}"</span>?
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-neutral-800">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-neutral-300 hover:text-white hover:bg-neutral-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmDelete()}
                className="px-4 py-2 rounded-xl text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50 inline-flex items-center gap-2"
              >
                {deleting && <Loader2 size={14} className="animate-spin" />}
                <span>Delete Rule</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AlertRulesPanel;
