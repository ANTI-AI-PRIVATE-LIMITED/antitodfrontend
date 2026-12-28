import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  History,
  Key,
  Loader2,
  Mail,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Send,
  Trash2,
  Webhook,
  X,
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

const DEFAULT_PUBLIC_ORIGIN_CHECK = /^(0x[0-9a-f]+|0[0-7]+|\d+)$/i;

function isPrivateOrInternalIpv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p))) return false;
  const nums = parts.map(Number);
  if (nums.some((n) => n < 0 || n > 255)) return true;
  const [a, b] = nums;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

export function isPrivateOrInternalHostname(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (DEFAULT_PUBLIC_ORIGIN_CHECK.test(host)) return true;
  if (isPrivateOrInternalIpv4(host)) return true;

  if (host.includes(':')) {
    const bare = host.split('/')[0];
    if (bare.startsWith('::ffff:')) {
      const mapped = bare.slice('::ffff:'.length);
      return mapped.includes('.') ? isPrivateOrInternalIpv4(mapped) : true;
    }
    return (
      bare === '::' ||
      bare === '::1' ||
      /^0{1,4}(:0{1,4}){6}:0{0,3}[01]$/.test(bare) ||
      /^fe[89ab][0-9a-f]?:/i.test(bare) ||
      /^f[cd][0-9a-f]{0,2}:/i.test(bare) ||
      bare.startsWith('ff')
    );
  }

  return false;
}

export function validateAlertDestinationUrl(
  rawUrl: string,
  channel: 'slack' | 'webhook'
): string | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return 'Enter a valid HTTPS URL.';
  }
  if (parsed.protocol !== 'https:') {
    return 'Destination URL must use https:// (plain HTTP and internal IPs are blocked).';
  }
  if (parsed.username || parsed.password) {
    return 'Destination URL must not contain embedded credentials.';
  }
  if (isPrivateOrInternalHostname(parsed.hostname)) {
    return 'Private, loopback, and internal addresses are blocked for security.';
  }
  if (channel === 'slack') {
    const host = parsed.hostname.toLowerCase();
    const isSlackHost = host === 'hooks.slack.com' || host === 'hooks.slack-gov.com';
    if (!isSlackHost || !parsed.pathname.startsWith('/services/')) {
      return 'Slack webhook URL must start with https://hooks.slack.com/services/...';
    }
  }
  return null;
}

interface AlertRulesPanelProps {
  demoMode: boolean;
  canManage: boolean;
  canTest: boolean;
  highlightedRuleId?: string | null;
  openCreateSignal?: number;
}

const ALL_SEVERITIES: Array<{ id: AlertSeverity; label: string }> = [
  { id: 'critical', label: 'Critical' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
  { id: 'info', label: 'Info' },
];

const ALL_SOURCES: Array<{ id: AlertSource; label: string; shortLabel: string }> = [
  { id: 'threat', label: 'Threat', shortLabel: 'Threat' },
  { id: 'health', label: 'Health', shortLabel: 'Health' },
  { id: 'agent', label: 'Agents', shortLabel: 'Agents' },
  { id: 'watchlist', label: 'Watchlists', shortLabel: 'Watchlists' },
  { id: 'ticket', label: 'Tickets', shortLabel: 'Tickets' },
  { id: 'system', label: 'System', shortLabel: 'System' },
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
} {
  switch (channel) {
    case 'slack':
      return { label: 'Slack', icon: <MessageSquare size={13} /> };
    case 'webhook':
      return { label: 'Webhook', icon: <Webhook size={13} /> };
    case 'email':
    default:
      return { label: 'Email', icon: <Mail size={13} /> };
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
        cls: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
      };
    case 'retrying':
      return {
        label: 'Retrying',
        cls: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
      };
    case 'failed':
      return {
        label: 'Failed',
        cls: 'bg-red-500/15 text-red-300 border-red-500/35',
      };
    case 'suppressed_cooldown':
      return {
        label: 'Skipped (Cooldown)',
        cls: 'bg-white/[0.04] text-neutral-300 border-white/10',
      };
    case 'pending':
      return {
        label: 'Pending',
        cls: 'bg-white/[0.04] text-neutral-300 border-white/10',
      };
    default:
      return {
        label: 'Idle',
        cls: 'bg-white/[0.03] text-neutral-400 border-white/10',
      };
  }
}

const AlertModalPortal: React.FC<{
  onBackdropClose: () => void;
  children: React.ReactNode;
}> = ({ onBackdropClose, children }) => {
  const startedOnBackdropRef = useRef(false);

  const modal = (
    <div
      onMouseDown={(e) => {
        startedOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const clickedBackdrop = startedOnBackdropRef.current && e.target === e.currentTarget;
        startedOnBackdropRef.current = false;
        if (clickedBackdrop) onBackdropClose();
      }}
      className="fixed inset-0 z-[520] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-sm overflow-y-auto"
    >
      {children}
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modal, document.body);
  }
  return modal;
};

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
  const [showMoreOptions, setShowMoreOptions] = useState(false);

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
    setShowMoreOptions(false);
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
    setShowWebhookUrl(false);
    setFormAuthHeader(rule.authHeader || 'Authorization');
    setFormAuthToken('');
    setFormSigningSecret('');
    setFormCooldownSeconds(rule.cooldownSeconds ?? 900);
    setFormMaxRetries(rule.maxRetries ?? 3);
    setFormRetryDelaySeconds(rule.retryDelaySeconds ?? 15);
    setFormError(null);
    setShowMoreOptions(
      Boolean(
        rule.description ||
          rule.hasAuthToken ||
          rule.hasSigningSecret ||
          (rule.retryDelaySeconds && rule.retryDelaySeconds !== 15)
      )
    );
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

    if (urlTrimmed && (formChannel === 'slack' || formChannel === 'webhook')) {
      const urlErr = validateAlertDestinationUrl(urlTrimmed, formChannel);
      if (urlErr) {
        setFormError(urlErr);
        return;
      }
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
    <div className="space-y-5">
      {/* Compact KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="px-4 py-3.5 rounded-xl border border-[var(--at-border,rgba(255,255,255,0.08))] bg-[var(--at-surface,#111214)]">
          <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 block">
            Total Alert Rules
          </span>
          <span className="text-2xl font-bold font-mono text-white mt-0.5 block tabular-nums">
            {stats.total}
          </span>
        </div>

        <div className="px-4 py-3.5 rounded-xl border border-[var(--at-border,rgba(255,255,255,0.08))] bg-[var(--at-surface,#111214)]">
          <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 block">
            Active Rules
          </span>
          <span className="text-2xl font-bold font-mono text-white mt-0.5 block tabular-nums">
            {stats.active}
          </span>
        </div>

        <div className="px-4 py-3.5 rounded-xl border border-[var(--at-border,rgba(255,255,255,0.08))] bg-[var(--at-surface,#111214)]">
          <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 block">
            Retrying Queue
          </span>
          <span
            className={`text-2xl font-bold font-mono mt-0.5 block tabular-nums ${
              stats.retrying > 0 ? 'text-amber-300' : 'text-neutral-300'
            }`}
          >
            {stats.retrying}
          </span>
        </div>

        <div
          className={`px-4 py-3.5 rounded-xl border ${
            stats.failed > 0
              ? 'border-red-500/35 bg-red-950/20'
              : 'border-[var(--at-border,rgba(255,255,255,0.08))] bg-[var(--at-surface,#111214)]'
          }`}
        >
          <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 block">
            Failed Deliveries
          </span>
          <span
            className={`text-2xl font-bold font-mono mt-0.5 block tabular-nums ${
              stats.failed > 0 ? 'text-red-400' : 'text-neutral-300'
            }`}
          >
            {stats.failed}
          </span>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-red-500/35 bg-red-950/30 text-red-200 text-xs flex items-center gap-2.5">
          <AlertCircle size={16} className="shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            notice.type === 'error'
              ? 'border-red-500/35 bg-red-950/30 text-red-200'
              : 'border-emerald-500/30 bg-emerald-950/25 text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {notice.type === 'error' ? (
              <AlertCircle size={15} className="shrink-0 text-red-400" />
            ) : (
              <CheckCircle2 size={15} className="shrink-0 text-emerald-400" />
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

      {/* Clean Search & Filter Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 p-2.5 rounded-xl border border-[var(--at-border,rgba(255,255,255,0.08))] bg-[var(--at-surface,#111214)]">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
          <div className="relative flex-1 sm:max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search rule, recipient, host, or error..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg bg-[#0a0b0d] border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:border-accent"
            />
          </div>

          <select
            aria-label="Filter alert rules by channel"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'all' | AlertChannelType)}
            className="px-3 py-1.5 text-xs rounded-lg bg-[#0a0b0d] border border-white/10 text-neutral-300 focus:outline-none focus:border-accent"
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
            className="px-3 py-1.5 text-xs rounded-lg bg-[#0a0b0d] border border-white/10 text-neutral-300 focus:outline-none focus:border-accent"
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
            className="p-2 rounded-lg bg-[#0a0b0d] hover:bg-white/5 border border-white/10 text-neutral-300 disabled:opacity-50"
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
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                demoMode
                  ? 'bg-neutral-800/70 border border-white/10 text-neutral-500 cursor-not-allowed'
                  : 'bg-accent hover:bg-accent-hover text-white'
              }`}
            >
              <Plus size={14} />
              <span>Create Alert Rule</span>
            </button>
          )}
        </div>
      </div>

      {/* Rules List */}
      <div className="space-y-2.5">
        {loading ? (
          <div className="rounded-xl border border-[var(--at-border,rgba(255,255,255,0.08))] bg-[var(--at-surface,#111214)] py-14 flex flex-col items-center justify-center gap-2.5 text-neutral-400">
            <Loader2 size={22} className="animate-spin text-accent" />
            <p className="text-xs">Loading alert rules...</p>
          </div>
        ) : filteredRules.length === 0 ? (
          <div className="rounded-xl border border-[var(--at-border,rgba(255,255,255,0.08))] bg-[var(--at-surface,#111214)] py-14 px-6 text-center text-neutral-400">
            <BellRing size={28} className="mx-auto mb-2.5 text-neutral-500" />
            <p className="text-sm font-medium text-neutral-200">
              {rules.length === 0 ? 'No alert rules configured yet' : 'No rules match your filters'}
            </p>
            <p className="text-xs text-neutral-500 mt-1 max-w-md mx-auto">
              Route matching events by severity and source to Email, Slack, or HTTPS webhooks with cooldowns and automatic retries.
            </p>
            {canManage && !demoMode && rules.length === 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 px-4 py-2 rounded-lg text-xs font-medium bg-accent hover:bg-accent-hover text-white inline-flex items-center gap-1.5"
              >
                <Plus size={14} />
                <span>Create First Rule</span>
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
            const destinationText =
              rule.channelType === 'email'
                ? rule.recipientEmails.join(', ')
                : rule.webhookUrlMasked || rule.webhookHost || 'Configured (hidden)';

            return (
              <div
                key={rule.ruleId}
                data-testid={`alert-rule-${rule.ruleId}`}
                className={`rounded-xl border p-4 transition-colors space-y-2.5 ${
                  rule.lastDeliveryStatus === 'failed'
                    ? 'border-red-500/35 bg-red-950/15'
                    : isHighlighted
                    ? 'border-accent bg-accent/[0.05]'
                    : 'border-[var(--at-border,rgba(255,255,255,0.08))] bg-[var(--at-surface,#111214)] hover:border-white/20'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-white">{rule.name}</h3>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border border-white/10 bg-white/[0.04] text-neutral-300">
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
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-accent/15 text-accent border border-accent/35">
                          Selected
                        </span>
                      )}
                    </div>

                    {rule.description && (
                      <p className="text-xs text-neutral-400">{rule.description}</p>
                    )}

                    {/* Calm structured summary line */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-400">
                      <span className="font-mono text-[11px] text-neutral-300">
                        {rule.severities.map((s) => s.toUpperCase()).join(', ')}
                      </span>
                      <span className="text-neutral-600">·</span>
                      <span className="font-mono text-[11px]">
                        {rule.sources.join(', ')}
                      </span>
                      <span className="text-neutral-600">→</span>
                      <span className="font-mono text-[11px] text-neutral-200 truncate max-w-xs sm:max-w-md">
                        {destinationText}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-neutral-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={11} />
                        Cooldown {formatCooldownLabel(rule.cooldownSeconds)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <RotateCw size={11} />
                        Max {rule.maxRetries} attempt{rule.maxRetries > 1 ? 's' : ''}
                      </span>
                      {rule.ownerEmail && <span>Owner {rule.ownerEmail}</span>}
                      {rule.lastDeliveryAt && (
                        <span>Updated {formatRelativeAge(rule.lastDeliveryAt)}</span>
                      )}
                    </div>
                  </div>

                  {/* Clean Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={demoMode || !canManage}
                      onClick={() => void handleToggleEnabled(rule)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                        rule.enabled
                          ? 'bg-white/[0.04] text-neutral-200 border-white/15'
                          : 'bg-white/[0.02] text-neutral-500 border-white/10'
                      } ${demoMode || !canManage ? 'cursor-default opacity-70' : 'hover:bg-white/10 cursor-pointer'}`}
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
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#0a0b0d] hover:bg-white/5 text-neutral-300 border border-white/10 inline-flex items-center gap-1.5"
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
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#0a0b0d] hover:bg-white/5 text-neutral-100 border border-white/15 disabled:opacity-45 inline-flex items-center gap-1.5"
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
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
                          title="Edit alert rule"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(rule)}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-red-500/10"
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
                    className="rounded-lg border border-red-500/35 bg-red-950/35 px-3 py-2 text-xs text-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertTriangle size={14} className="text-red-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="font-semibold text-red-100">
                          Delivery failed after retries ({rule.ownerEmail ? `owner ${rule.ownerEmail} notified` : 'owner notified'}):
                        </span>{' '}
                        <span className="font-mono text-red-200 break-all">{rule.lastError}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryRule(rule);
                        void loadDeliveries(rule);
                      }}
                      className="text-[11px] font-mono text-red-300 underline hover:text-white shrink-0 text-left"
                    >
                      View Attempt Log →
                    </button>
                  </div>
                )}

                {rule.lastDeliveryStatus === 'retrying' && rule.lastError && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-950/25 px-3 py-2 text-xs text-amber-200 flex items-center justify-between gap-2">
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
                    className={`rounded-lg border px-3 py-2 text-[11px] flex items-center justify-between gap-2 ${
                      latestTest.ok
                        ? 'border-emerald-500/25 bg-emerald-950/25 text-emerald-300'
                        : 'border-red-500/30 bg-red-950/25 text-red-300'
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

      {/* Create / Edit Rule Modal (Portaled, Sticky Header/Footer, Smooth Scroll) */}
      {modalOpen && (
        <AlertModalPortal
          onBackdropClose={() => {
            if (!saving) closeModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingRule ? 'Edit alert rule' : 'Create alert rule'}
            className="relative w-full max-w-lg max-h-[85vh] max-h-[85dvh] flex flex-col overflow-hidden my-auto rounded-xl border border-white/10 bg-[#111214] shadow-2xl text-neutral-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Fixed Modal Header */}
            <div className="shrink-0 px-5 py-4 border-b border-white/10 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  {editingRule ? 'Edit Alert Rule' : 'Create Alert Rule'}
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Send matching alerts to Email, Slack, or an HTTPS webhook.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close alert rule modal"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Scrollable Modal Body */}
              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar overscroll-contain px-5 py-4 space-y-4 text-xs">
                {formError && (
                  <div className="p-3 rounded-lg border border-red-500/35 bg-red-950/35 text-red-200 text-xs flex items-start gap-2">
                    <AlertCircle size={14} className="mt-0.5 text-red-400 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Rule Name */}
                <div>
                  <label htmlFor="alert-rule-name" className="block text-neutral-300 font-medium mb-1.5">
                    Rule Name *
                  </label>
                  <input
                    id="alert-rule-name"
                    type="text"
                    required
                    placeholder="e.g. Critical Threats -> Slack"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0a0b0d] border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:border-accent"
                  />
                </div>

                {/* Destination Channel (Clean Segmented Control) */}
                <div>
                  <span className="block text-neutral-300 font-medium mb-1.5">Channel *</span>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#0a0b0d] border border-white/10">
                    {(
                      [
                        { id: 'email', label: 'Email' },
                        { id: 'slack', label: 'Slack' },
                        { id: 'webhook', label: 'Webhook' },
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
                          className={`py-2 px-3 rounded-md text-xs font-medium transition-colors flex items-center justify-center gap-1.5 ${
                            active
                              ? 'bg-accent/15 text-white border border-accent/50'
                              : 'text-neutral-400 hover:text-neutral-200 border border-transparent'
                          }`}
                        >
                          <span className={active ? 'text-accent' : ''}>{meta.icon}</span>
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Channel Destination Field (No nested box clutter) */}
                {formChannel === 'email' ? (
                  <div>
                    <label htmlFor="alert-rule-emails" className="block text-neutral-300 font-medium mb-1.5">
                      Recipient Emails *
                    </label>
                    <input
                      id="alert-rule-emails"
                      type="text"
                      placeholder="soc@company.com, oncall@company.com"
                      value={formRecipients}
                      onChange={(e) => setFormRecipients(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0a0b0d] border border-white/10 text-white font-mono placeholder-neutral-500 focus:outline-none focus:border-accent"
                    />
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="alert-rule-webhook-url" className="text-neutral-300 font-medium">
                        {formChannel === 'slack' ? 'Slack Webhook URL *' : 'Webhook HTTPS URL *'}
                      </label>
                      <span className="text-[10px] font-mono text-neutral-500">Encrypted</span>
                    </div>
                    <div className="relative">
                      <input
                        id="alert-rule-webhook-url"
                        type={showWebhookUrl ? 'url' : 'password'}
                        autoComplete="new-password"
                        placeholder={
                          editingRule?.hasWebhookUrl
                            ? `•••••••• (${editingRule.webhookUrlMasked || 'URL set'} — leave blank to keep)`
                            : formChannel === 'slack'
                            ? 'https://hooks.slack.com/services/T00000/B00000/XXXXXX'
                            : 'https://alerts.company.com/webhooks/antitode'
                        }
                        value={formWebhookUrl}
                        onChange={(e) => setFormWebhookUrl(e.target.value)}
                        className="w-full pl-3 pr-9 py-2 rounded-lg bg-[#0a0b0d] border border-white/10 font-mono text-white placeholder-neutral-500 focus:outline-none focus:border-accent"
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
                        ? 'Must start with https://hooks.slack.com/services/...'
                        : 'Public HTTPS URLs only; internal IPs are blocked.'}
                    </p>
                  </div>
                )}

                {/* Match Severities (Uniform accent pills) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-neutral-300 font-medium">Severities *</span>
                    <div className="flex items-center gap-2.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setFormSeverities(['critical', 'high'])}
                        className="text-neutral-400 hover:text-white"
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
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_SEVERITIES.map((sev) => {
                      const selected = formSeverities.includes(sev.id);
                      return (
                        <button
                          key={sev.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleSeverity(sev.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                            selected
                              ? 'bg-accent/15 border-accent/50 text-white'
                              : 'bg-[#0a0b0d] border-white/10 text-neutral-400 hover:text-neutral-200'
                          }`}
                        >
                          {sev.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Event Sources (Clean compact wrap pills, same height & style) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-neutral-300 font-medium">Event Sources *</span>
                    <button
                      type="button"
                      onClick={() => setFormSources(ALL_SOURCES.map((s) => s.id))}
                      className="text-[11px] text-neutral-400 hover:text-white"
                    >
                      Select All
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_SOURCES.map((src) => {
                      const selected = formSources.includes(src.id);
                      return (
                        <button
                          key={src.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleSource(src.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors inline-flex items-center gap-1 ${
                            selected
                              ? 'bg-accent/15 border-accent/50 text-white'
                              : 'bg-[#0a0b0d] border-white/10 text-neutral-400 hover:text-neutral-200'
                          }`}
                        >
                          {selected && <Check size={11} className="text-accent shrink-0" />}
                          <span>{src.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Cooldown & Retries */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="alert-rule-cooldown" className="block text-neutral-300 font-medium mb-1.5">
                      Cooldown Window
                    </label>
                    <select
                      id="alert-rule-cooldown"
                      value={formCooldownSeconds}
                      onChange={(e) => setFormCooldownSeconds(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-[#0a0b0d] border border-white/10 text-white focus:outline-none focus:border-accent"
                    >
                      {COOLDOWN_PRESETS.map((p) => (
                        <option key={p.seconds} value={p.seconds}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="alert-rule-retries" className="block text-neutral-300 font-medium mb-1.5">
                      Max Attempts
                    </label>
                    <select
                      id="alert-rule-retries"
                      value={formMaxRetries}
                      onChange={(e) => setFormMaxRetries(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-[#0a0b0d] border border-white/10 text-white focus:outline-none focus:border-accent"
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          {n} attempt{n > 1 ? 's' : ''} ({n === 1 ? 'no retries' : `up to ${n - 1} ${n - 1 === 1 ? 'retry' : 'retries'}`})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Optional Disclosure: Description, Retry Delay, Webhook Auth/HMAC */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowMoreOptions((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-neutral-400 hover:text-white"
                  >
                    <ChevronDown
                      size={13}
                      className={`transition-transform ${showMoreOptions ? 'rotate-180' : ''}`}
                    />
                    <span>
                      {formChannel === 'webhook'
                        ? 'More options (note, retry delay, auth & HMAC)'
                        : 'More options (note & retry delay)'}
                    </span>
                  </button>

                  {showMoreOptions && (
                    <div className="mt-3 p-3.5 rounded-lg border border-white/10 bg-[#0a0b0d] space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label htmlFor="alert-rule-desc" className="block text-neutral-400 font-medium mb-1">
                            Description (Optional)
                          </label>
                          <input
                            id="alert-rule-desc"
                            type="text"
                            placeholder="Short escalation note"
                            value={formDescription}
                            onChange={(e) => setFormDescription(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg bg-[#111214] border border-white/10 text-white placeholder-neutral-500 focus:outline-none focus:border-accent"
                          />
                        </div>
                        <div>
                          <label htmlFor="alert-rule-backoff" className="block text-neutral-400 font-medium mb-1">
                            Retry Delay (sec)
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
                            className="w-full px-3 py-1.5 rounded-lg bg-[#111214] border border-white/10 text-white font-mono focus:outline-none focus:border-accent"
                          />
                        </div>
                      </div>

                      {formChannel === 'webhook' && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/10">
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
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#111214] border border-white/10 text-white focus:outline-none focus:border-accent"
                            />
                          </div>

                          <div>
                            <label htmlFor="alert-rule-auth-token" className="block text-neutral-400 font-medium mb-1">
                              Bearer / Token
                            </label>
                            <input
                              id="alert-rule-auth-token"
                              type="password"
                              autoComplete="new-password"
                              value={formAuthToken}
                              onChange={(e) => setFormAuthToken(e.target.value)}
                              placeholder={editingRule?.hasAuthToken ? '•••••••• (set)' : 'Optional'}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#111214] border border-white/10 font-mono text-white placeholder-neutral-500 focus:outline-none focus:border-accent"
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
                              placeholder={editingRule?.hasSigningSecret ? '•••••••• (set)' : 'Optional'}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#111214] border border-white/10 font-mono text-white placeholder-neutral-500 focus:outline-none focus:border-accent"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <label className="flex items-center gap-2 pt-0.5 text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formEnabled}
                    onChange={(e) => setFormEnabled(e.target.checked)}
                    className="rounded border-white/20 bg-[#0a0b0d] accent-accent"
                  />
                  <span>Enable rule immediately</span>
                </label>
              </div>

              {/* Sticky Modal Footer */}
              <div className="shrink-0 px-5 py-3.5 border-t border-white/10 bg-[#0d0e10] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-neutral-300 hover:text-white hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-accent hover:bg-accent-hover text-white disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {saving && <Loader2 size={14} className="animate-spin" />}
                  <span>{editingRule ? 'Save Changes' : 'Create Rule'}</span>
                </button>
              </div>
            </form>
          </div>
        </AlertModalPortal>
      )}

      {/* Delivery Attempts & Error Log Modal (Portaled + Scrollable Body) */}
      {historyRule && (
        <AlertModalPortal onBackdropClose={() => setHistoryRule(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Alert rule delivery history"
            className="relative w-full max-w-2xl max-h-[85vh] max-h-[85dvh] flex flex-col overflow-hidden my-auto rounded-xl border border-white/10 bg-[#111214] shadow-2xl text-neutral-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-4 border-b border-white/10 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-white flex items-center gap-2 flex-wrap">
                  <History size={16} className="text-accent shrink-0" />
                  <span className="truncate">Delivery Log — {historyRule.name}</span>
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Delivery attempts, retries, cooldown skips, and final error details.
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void loadDeliveries(historyRule)}
                  disabled={deliveriesLoading}
                  className="px-2.5 py-1.5 rounded-lg text-xs bg-[#0a0b0d] hover:bg-white/5 border border-white/10 text-neutral-200 inline-flex items-center gap-1.5"
                >
                  <RefreshCw size={12} className={deliveriesLoading ? 'animate-spin' : ''} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryRule(null)}
                  aria-label="Close delivery log"
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar overscroll-contain px-5 py-4 space-y-3">
              {deliveriesLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-neutral-400">
                  <Loader2 size={16} className="animate-spin text-accent" />
                  <span>Loading delivery history...</span>
                </div>
              ) : deliveries.length === 0 ? (
                <div className="py-12 text-center text-xs text-neutral-500 border border-dashed border-white/10 rounded-lg">
                  No deliveries recorded yet for this rule.
                </div>
              ) : (
                deliveries.map((d) => {
                  const st = deliveryStatusBadge(d.status);
                  return (
                    <div
                      key={d.deliveryId}
                      className={`rounded-lg border p-3.5 space-y-2 ${
                        d.status === 'failed'
                          ? 'border-red-500/35 bg-red-950/15'
                          : 'border-white/10 bg-[#0a0b0d]'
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
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-white/[0.04] text-neutral-300 border border-white/10">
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
                        <div className="rounded-lg border border-red-500/30 bg-red-950/35 px-3 py-2 text-[11px] font-mono text-red-200 flex items-start justify-between gap-2">
                          <span>Error: {d.lastError}</span>
                          {d.ownerNotifiedAt && (
                            <span className="text-[10px] text-red-300 shrink-0">
                              Owner notified
                            </span>
                          )}
                        </div>
                      )}

                      {d.attemptHistory.length > 0 && (
                        <div className="pt-1 space-y-1">
                          {d.attemptHistory.map((h) => (
                            <div
                              key={`${d.deliveryId}-${h.attempt}`}
                              className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono px-2.5 py-1 rounded bg-[#111214] border border-white/10"
                            >
                              <span className={h.ok ? 'text-emerald-400' : 'text-red-300'}>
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
                })
              )}
            </div>

            <div className="shrink-0 px-5 py-3 border-t border-white/10 bg-[#0d0e10] flex justify-end">
              <button
                type="button"
                onClick={() => setHistoryRule(null)}
                className="px-4 py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/15 text-white"
              >
                Close
              </button>
            </div>
          </div>
        </AlertModalPortal>
      )}

      {/* Delete Rule Confirmation Modal (Portaled) */}
      {pendingDelete && (
        <AlertModalPortal
          onBackdropClose={() => {
            if (!deleting) setPendingDelete(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm alert rule deletion"
            className="w-full max-w-md my-auto rounded-xl border border-red-500/35 bg-[#111214] p-5 shadow-2xl text-neutral-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-red-500/15 border border-red-500/30 text-red-400">
                  <Trash2 size={16} />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-white">Delete Alert Rule</h2>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Stops routing matching events and deletes its delivery log.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                aria-label="Cancel alert rule deletion"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs text-neutral-300 leading-relaxed">
              Delete alert rule{' '}
              <span className="font-mono font-semibold text-white">"{pendingDelete.name}"</span>?
            </p>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-neutral-300 hover:text-white hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmDelete()}
                className="px-4 py-1.5 rounded-lg text-xs font-medium bg-red-600 hover:bg-red-500 text-white disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {deleting && <Loader2 size={13} className="animate-spin" />}
                <span>Delete Rule</span>
              </button>
            </div>
          </div>
        </AlertModalPortal>
      )}
    </div>
  );
};

export default AlertRulesPanel;
