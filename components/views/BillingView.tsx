import UsageAlerts from './UsageAlerts';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CreditCard,
  Loader2,
  RefreshCw,
  ArrowUpRight,
  Ban,
  CheckCircle2,
  ShieldAlert,
  Server,
  Users,
  Calendar,
  Layers,
  Clock,
  History,
} from 'lucide-react';
import {
  FileText as ReceiptDocIcon,
  Download as DownloadPdfIcon,
  RefreshCw as ReconcileSpinIcon,
  CheckCircle2 as ReconciledCheckIcon,
  AlertTriangle as PaymentWarnIcon,
  Clock as PendingClockIcon,
  ExternalLink as ExternalLinkIcon,
  ArrowUpRight as TicketArrowIcon,
  Receipt as InvoiceReceiptIcon,
  ShieldCheck as VerifiedShieldIcon,
  Undo2 as RefundUndoIcon,
} from 'lucide-react';
import {
  billingService,
  formatPaiseCurrency,
  type BillingHistoryResponse,
  type BillingInvoiceDTO,
  type BillingInvoiceSummary,
  type BillingPaymentStatus,
  type BillingPlanId,
  type BillingPlansResponse,
  type BillingUsage,
  type SubscriptionStatus,
} from '../../api/services/billingService';
import { DEMO_BILLING_INVOICES } from '../../src/data/demo/governanceAndBilling';
import { buildDemoReceiptPdfString } from '../../src/utils/receiptPdfGenerator';
import { handleApiError } from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import { isPublicDemo } from '../../src/utils/demoMode';
import {
  DEMO_BILLING_HISTORY,
  DEMO_BILLING_PLANS,
  DEMO_BILLING_USAGE,
  DEMO_SUBSCRIPTION,
} from '../../src/data/demo/governanceAndBilling';
import { PLAN_TIERS, FREE_PLAN_DAYS, formatInr, planPriceInr } from '../../src/data/planTiering';
import { salesMailto } from '../../src/data/salesContact';
import { normalizeOnboardingCall } from '../../src/utils/onboardingCall';
import OnboardingProgressCard from '../../src/components/dashboard/OnboardingProgressCard';

export interface BillingViewProps {
  onNavigate?: (viewId: string) => void;
}

export const BillingView: React.FC<BillingViewProps> = ({ onNavigate }) => {
  const { can } = useAuth();
  const demoMode = isPublicDemo();
  const canManageBilling = !demoMode && can('rbac.users.manage');
  const canAccessReceipts = demoMode || can('billing.receipts.read') || can('rbac.users.manage');

  const [invoices, setInvoices] = useState<BillingInvoiceDTO[]>([]);
  const [invoiceSummary, setInvoiceSummary] = useState<BillingInvoiceSummary | null>(null);
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<'all' | 'paid' | 'refunded' | 'pending' | 'failed'>('all');
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [invoicesError, setInvoicesError] = useState<string | null>(null);
  const [reconcilingInvoices, setReconcilingInvoices] = useState(false);
  const [reconcileNotice, setReconcileNotice] = useState<string | null>(null);
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<string | null>(null);

  const loadInvoices = useCallback(async () => {
    if (!canAccessReceipts) {
      setInvoices([]);
      setInvoiceSummary(null);
      return;
    }
    if (demoMode) {
      setInvoices(DEMO_BILLING_INVOICES.invoices);
      setInvoiceSummary(DEMO_BILLING_INVOICES.summary);
      setInvoicesError(null);
      return;
    }
    setInvoicesLoading(true);
    setInvoicesError(null);
    try {
      const res = await billingService.listInvoices();
      setInvoices(res.invoices);
      setInvoiceSummary(res.summary);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : 'Unable to load invoices and receipts.');
      setInvoicesError(msg);
    } finally {
      setInvoicesLoading(false);
    }
  }, [canAccessReceipts, demoMode]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  useEffect(() => {
    if (typeof window === 'undefined' || !canAccessReceipts || demoMode) return;
    const onBillingUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ action?: string; paymentId?: string; subscriptionId?: string }>).detail;
      if (detail?.action === 'checkout' && (detail.paymentId || detail.subscriptionId)) {
        void billingService
          .reconcileInvoices({
            paymentId: detail.paymentId,
            subscriptionId: detail.subscriptionId,
          })
          .then((res) => {
            setInvoices(res.invoices || []);
            setInvoiceSummary(res.summary || null);
          })
          .catch(() => {
            void loadInvoices();
          });
      } else {
        void loadInvoices();
      }
    };
    window.addEventListener('antitode:billing-updated', onBillingUpdated);
    return () => window.removeEventListener('antitode:billing-updated', onBillingUpdated);
  }, [canAccessReceipts, demoMode, loadInvoices]);

  const handleReconcileInvoices = async () => {
    if (demoMode) {
      setReconcileNotice('Public demo workspace uses pre-reconciled sample receipts.');
      return;
    }
    setReconcilingInvoices(true);
    setReconcileNotice(null);
    setInvoicesError(null);
    try {
      const res = await billingService.reconcileInvoices();
      setInvoices(res.invoices || []);
      setInvoiceSummary(res.summary || null);
      setReconcileNotice(
        res.gatewayConfigured
          ? `Reconciled ${res.reconciledCount} transaction record${res.reconciledCount === 1 ? '' : 's'} with Razorpay.`
          : 'Razorpay API keys are not configured; showing webhook-reconciled records.'
      );
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : 'Failed to reconcile transactions.');
      setInvoicesError(msg);
    } finally {
      setReconcilingInvoices(false);
    }
  };

  const handleDownloadReceipt = async (invoice: BillingInvoiceDTO) => {
    if (!invoice.canDownloadReceipt) return;
    setDownloadingInvoiceId(invoice.invoiceId);
    setInvoicesError(null);
    try {
      if (demoMode) {
        const pdfText = buildDemoReceiptPdfString(invoice);
        const blob = new Blob([pdfText], { type: 'application/pdf' });
        const blobUrl = URL.createObjectURL(blob);
        try {
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = `antitode-receipt-${invoice.receiptNumber || invoice.invoiceId}-demo.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
        } finally {
          URL.revokeObjectURL(blobUrl);
        }
        setReconcileNotice(`Downloaded sample receipt ${invoice.receiptNumber || invoice.invoiceId}.`);
        return;
      }

      const filename = invoice.receiptNumber
        ? `antitode-receipt-${invoice.receiptNumber}.pdf`
        : `antitode-receipt-${invoice.invoiceId}.pdf`;
      await billingService.downloadReceipt(invoice.invoiceId, filename);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : 'Unable to download receipt PDF.');
      setInvoicesError(msg);
    } finally {
      setDownloadingInvoiceId(null);
    }
  };

  const openAdjustmentTicket = (invoice: BillingInvoiceDTO) => {
    if (!onNavigate) return;
    const subject = `Billing adjustment / refund inquiry: ${invoice.invoiceNumber || invoice.invoiceId}${
      invoice.receiptNumber ? ` (${invoice.receiptNumber})` : ''
    }`;
    const body = [
      `Invoice ID: ${invoice.invoiceId}`,
      `Invoice #: ${invoice.invoiceNumber || 'N/A'}`,
      `Receipt #: ${invoice.receiptNumber || 'Not issued (unreconciled)'}`,
      `Provider Payment ID: ${invoice.providerPaymentId || 'N/A'}`,
      `Plan: ${invoice.planLabel}`,
      `Amount Paid: ${formatPaiseCurrency(invoice.amountPaise, invoice.currency)}`,
      `Current Status: ${invoice.paymentStatus} (${invoice.reconciliationStatus})`,
      '',
      'Adjustment / refund request details:',
      '- Reason:',
      '- Expected amount:',
    ].join('\n');
    const params = new URLSearchParams({
      new: '1',
      priority: 'normal',
      subject,
      body,
    });
    onNavigate(`/support-tickets?${params.toString()}`);
  };

  const filteredInvoices = invoices.filter((inv) => {
    if (invoiceStatusFilter === 'all') return true;
    if (invoiceStatusFilter === 'paid') return inv.paymentStatus === 'paid';
    if (invoiceStatusFilter === 'refunded') {
      return inv.paymentStatus === 'refunded' || inv.paymentStatus === 'partially_refunded';
    }
    if (invoiceStatusFilter === 'pending') {
      return inv.paymentStatus === 'pending' || inv.paymentStatus === 'created';
    }
    if (invoiceStatusFilter === 'failed') {
      return inv.paymentStatus === 'failed' || inv.reconciliationStatus === 'mismatch';
    }
    return true;
  });

  const [usage, setUsage] = useState<BillingUsage | null>(null);
  const [plans, setPlans] = useState<BillingPlansResponse | null>(null);
  const [history, setHistory] = useState<BillingHistoryResponse | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const flash = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 5000);
  };

  const formatErrorMessage = (err: unknown): string => {
    const axiosErr = err as { response?: { status?: number; data?: { message?: string; code?: string } } };
    if (axiosErr?.response?.status === 403 || axiosErr?.response?.data?.code === 'CUSTOMER_ONLY') {
      return (
        axiosErr.response.data?.message ||
        'Permission denied: Only customer administrators with rbac.users.manage permission can modify subscriptions or billing plans.'
      );
    }
    return handleApiError(err);
  };

  const load = useCallback(async () => {
    if (isPublicDemo()) {
      setError(null);
      setUsage(DEMO_BILLING_USAGE);
      setPlans(DEMO_BILLING_PLANS);
      setHistory(DEMO_BILLING_HISTORY);
      setSubscription(DEMO_SUBSCRIPTION);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [u, p, h, s] = await Promise.all([
        billingService.getUsage(),
        billingService.getPlans(),
        billingService.getHistory(),
        billingService.getSubscription(),
      ]);
      setUsage(u);
      setPlans(p);
      setHistory(h);
      setSubscription(s);
    } catch (err) {
      setError(formatErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const scrollToPlanOptions = useCallback(() => {
    if (typeof document === 'undefined') return;
    document.getElementById('plan-options')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || loading) return;
    const maybeScroll = () => {
      const qs = new URLSearchParams(window.location.search);
      if (
        window.location.hash === '#plan-options' ||
        window.location.hash === '#plans' ||
        qs.get('section') === 'plans'
      ) {
        window.setTimeout(scrollToPlanOptions, 60);
      }
    };
    maybeScroll();
    window.addEventListener('antitode:locationchange', maybeScroll);
    return () => window.removeEventListener('antitode:locationchange', maybeScroll);
  }, [loading, scrollToPlanOptions]);

  const run = async (fn: () => Promise<void>) => {
    if (isPublicDemo()) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setError(formatErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Subscribe action with Razorpay Checkout integration.
   * Plan only changes once Razorpay confirms payment via webhook,
   * so we re-fetch /AdminRoutes/billing/usage to verify instead of assuming it changed.
   */
  const onSubscribe = (targetPlan: BillingPlanId) =>
    run(async () => {
      const created = await billingService.subscribe(targetPlan);
      flash('Subscription initiated — completing payment in Razorpay Checkout...');

      try {
        await billingService.openCheckout(created.checkout);
        flash('Payment authorized! Querying plan status from /AdminRoutes/billing/usage...');

        // Refresh plan status from /AdminRoutes/billing/usage instead of assuming immediate update
        const latestUsage = await billingService.getUsage();
        setUsage(latestUsage);

        if (latestUsage.plan?.id === targetPlan) {
          flash(`Payment confirmed! Account upgraded to ${latestUsage.plan.label || targetPlan}.`);
          window.dispatchEvent(
            new CustomEvent('plan-changed', { detail: { plan: targetPlan } })
          );
          return;
        }

        // Razorpay webhooks typically arrive in 1-5 seconds.
        // Poll /AdminRoutes/billing/usage at intervals (2s, 4.5s, 7.5s, 11s) until updated.
        flash(
          'Payment authorized in Razorpay! Awaiting webhook confirmation from /AdminRoutes/billing/usage...'
        );

        let attempts = 0;
        const maxAttempts = 4;
        const delays = [2000, 2500, 3000, 3500];

        const pollVerification = () => {
          if (attempts >= maxAttempts) {
            flash(
              'Payment received. Razorpay webhook is finalizing activation. Click Refresh to update anytime.'
            );
            return;
          }
          const delay = delays[attempts] || 3000;
          attempts += 1;

          window.setTimeout(async () => {
            try {
              const refreshed = await billingService.getUsage();
              setUsage(refreshed);

              if (refreshed.plan?.id === targetPlan) {
                flash(
                  `Payment confirmed! Account successfully upgraded to ${
                    refreshed.plan.label || targetPlan
                  }.`
                );
                window.dispatchEvent(
                  new CustomEvent('plan-changed', { detail: { plan: targetPlan } })
                );
                // Also refresh subscription & history audit log
                const [h, s] = await Promise.all([
                  billingService.getHistory(),
                  billingService.getSubscription(),
                ]);
                setHistory(h);
                setSubscription(s);
              } else {
                pollVerification();
              }
            } catch {
              pollVerification();
            }
          }, delay);
        };

        pollVerification();
      } catch (err: unknown) {
        if (created.shortUrl) {
          flash(`Checkout closed. You can also complete payment via: ${created.shortUrl}`);
        } else {
          throw err;
        }
      }
    });

  const onChangePlan = (targetPlan: BillingPlanId) =>
    run(async () => {
      await billingService.changePlan(targetPlan);
      flash(`Plan change to ${targetPlan.toUpperCase()} requested.`);
      const latestUsage = await billingService.getUsage();
      setUsage(latestUsage);
    });

  const onCancel = () =>
    run(async () => {
      await billingService.cancel(true);
      flash('Subscription cancellation scheduled at the end of the current period.');
    });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px] text-neutral-400 gap-3">
        <Loader2 className="animate-spin text-accent" size={20} />
        <span className="font-mono text-xs">Loading billing & subscription status…</span>
      </div>
    );
  }

  if (usage?.platform) {
    return (
      <div className="flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar">
        <div className="p-8 max-w-2xl space-y-4">
          <h1 className="text-2xl font-bold text-white flex items-center gap-2.5">
            <CreditCard className="text-accent" size={24} /> Billing &amp; Subscriptions
          </h1>
          <div className="p-5 rounded-2xl bg-[#0c0d10] border border-neutral-800 text-neutral-300 text-sm leading-relaxed space-y-4">
            <div>
              <p className="font-medium text-white mb-2">Platform Account Active</p>
              <p className="text-neutral-400 text-xs">
                Platform accounts are not bound to individual customer tenant quotas or self-service payment plans.
                To manage customer subscriptions and inspect upcoming Calendly onboarding calls, open Tenant Accounts.
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('accounts')}
                className="at-btn at-btn-primary at-btn-sm"
              >
                Open Tenant Accounts <ArrowUpRight size={13} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const plan = usage?.plan;
  const currentId = (plans?.currentPlan || plan?.id || 'basic') as BillingPlanId;

  return (
    <div className="flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar">
      <div className="w-full p-4 sm:p-6 md:p-8 pb-12 space-y-6 sm:space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap pb-4 border-b border-neutral-800/80">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center shrink-0">
              <CreditCard size={16} className="sm:hidden" />
              <CreditCard size={18} className="hidden sm:block" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2.5 flex-wrap">
                <span className="whitespace-nowrap">Billing &amp; Subscriptions</span>
                {demoMode && (
                  <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-sky-500/40 bg-sky-500/10 text-sky-300 whitespace-nowrap">
                    DEMO SANDBOX
                  </span>
                )}
              </h1>
              <p className="text-neutral-400 text-xs mt-0.5">
                {usage?.customer?.Name || 'Customer Account'} · Self-service Razorpay subscription gateway
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={busy}
          className="flex items-center gap-2 px-3.5 py-2 text-xs font-mono font-medium border border-neutral-800 bg-[#121316] text-neutral-300 hover:border-accent/40 hover:text-white rounded-lg transition-colors disabled:opacity-50"
        >
          <RefreshCw size={13} className={busy ? 'animate-spin text-accent' : ''} /> Refresh
        </button>
      </div>

      {/* Demo Sandbox or Non-Admin Notice */}
      {demoMode ? (
        <div
          data-testid="billing-demo-banner"
          className="flex items-center gap-3 p-4 bg-sky-950/25 border border-sky-800/50 rounded-xl text-sky-200 text-xs font-mono"
        >
          <ShieldAlert size={18} className="shrink-0 text-sky-400" />
          <div>
            <div className="font-bold text-sky-100">Public Demo Sandbox — Read-Only Plan Preview</div>
            <div className="text-sky-300/80 text-[11px] mt-0.5">
              Showing simulated tenant quotas, subscription tiers, and audit history. Checkout and plan changes are disabled without signing in.
            </div>
          </div>
        </div>
      ) : !canManageBilling && (
        <div className="flex items-center gap-3 p-4 bg-amber-950/20 border border-amber-900/40 rounded-xl text-amber-300 text-xs font-mono">
          <ShieldAlert size={18} className="shrink-0 text-amber-400" />
          <div>
            <div className="font-bold text-amber-200">View Only Access</div>
            <div className="text-amber-400/80 text-[11px] mt-0.5">
              Subscribing, switching plans, and cancellations require Customer Admin permissions (<code className="bg-black/40 px-1 py-0.5 rounded text-amber-200">rbac.users.manage</code>). Action buttons are hidden.
            </div>
          </div>
        </div>
      )}

      {/* Alert Banners */}
      {error && (
        <div className="flex items-start gap-2.5 text-rose-300 bg-rose-950/30 border border-rose-900/40 rounded-xl px-4 py-3 text-xs font-mono">
          <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2.5 text-emerald-300 bg-emerald-950/30 border border-emerald-900/40 rounded-xl px-4 py-3 text-xs font-mono">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" />
          <span>{success}</span>
        </div>
      )}

      {/* Usage Warnings */}
      {(usage?.warnings?.length ?? 0) > 0 && (
        <div className="space-y-2">
          {usage!.warnings!.map((w) => (
            <div
              key={w.code}
              className="text-amber-300 bg-amber-950/20 border border-amber-900/30 rounded-xl px-4 py-2.5 text-xs font-mono flex items-center gap-2"
            >
              <AlertCircle size={14} className="text-amber-400 shrink-0" />
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* Overview Cards */}
      <section aria-label="Subscription usage" className="quota-grid">
        {/* Current Plan Card */}
        <div className="border border-neutral-800 rounded-2xl p-5 bg-[#0c0d10] relative overflow-hidden">
          <div className="flex items-center justify-between text-neutral-400 mb-2">
            <span className="text-[11px] font-mono uppercase tracking-wider">Current Plan</span>
            <Layers size={15} className="text-accent" />
          </div>
          <div className="text-xl text-white font-bold tracking-tight capitalize">
            {plan?.label || currentId}{' '}
            <span className="text-xs text-neutral-400 font-mono font-normal">({plan?.id === 'free' ? (plan.active ? 'active' : 'ended') : plan?.status ?? 'active'})</span>
          </div>
          <div className="text-xs text-neutral-400 mt-3 font-mono flex items-center gap-1.5">
            <div className={`w-2 h-2 rounded-full ${plan?.active ? 'bg-emerald-500' : 'bg-red-500'}`} />
            {plan?.active ? 'Access Active' : 'Access Paused'}
            {plan?.paidUntil ? ` · Until ${new Date(plan.paidUntil).toLocaleDateString()}` : ''}
          </div>
        </div>

        {/* Servers Quota */}
        <div className="border border-neutral-800 rounded-2xl p-5 bg-[#0c0d10]">
          <div className="flex items-center justify-between text-neutral-400 mb-2">
            <span className="text-[11px] font-mono uppercase tracking-wider">Honeypot Servers</span>
            <Server size={15} className="text-neutral-500" />
          </div>
          <div className="text-xl text-white font-bold font-mono">
            {usage?.usage?.servers?.used ?? 0} <span className="text-sm text-neutral-500">/ {usage?.usage?.servers?.limit ?? '—'}</span>
          </div>
          {usage?.usage?.servers?.limit != null && usage.usage.servers.limit > 0 && (
            <progress aria-label="Honeypot servers used" value={usage.usage.servers.used} max={usage.usage.servers.limit} />
          )}
          <div className="text-xs text-neutral-400 mt-3 font-mono">
            {usage?.usage?.servers?.percent ?? 0}% quota allocated
          </div>
        </div>

        {/* Events Quota */}
        <div
          className={`border rounded-2xl p-5 bg-[#0c0d10] ${
            usage?.usage?.eventsThisMonth?.blocked ? 'border-red-500/50' : 'border-neutral-800'
          }`}
        >
          <div className="flex items-center justify-between text-neutral-400 mb-2">
            <span className="text-[11px] font-mono uppercase tracking-wider">Monthly Events</span>
            <Activity size={15} className="text-neutral-500" />
          </div>
          <div className="text-xl text-white font-bold font-mono">
            {usage?.usage?.eventsThisMonth?.used?.toLocaleString() ?? 0}{' '}
            <span className="text-sm text-neutral-500">/ {usage?.usage?.eventsThisMonth?.limit?.toLocaleString() ?? '—'}</span>
          </div>
          {usage?.usage?.eventsThisMonth?.limit != null && usage.usage.eventsThisMonth.limit > 0 && (
            <progress aria-label="Monthly events used" value={usage.usage.eventsThisMonth.used} max={usage.usage.eventsThisMonth.limit} />
          )}
          <div
            className={`text-xs mt-3 font-mono ${
              usage?.usage?.eventsThisMonth?.blocked ? 'text-red-400' : 'text-neutral-400'
            }`}
          >
            {usage?.usage?.eventsThisMonth?.blocked
              ? 'New events are being blocked'
              : `${usage?.usage?.eventsThisMonth?.percent ?? 0}% quota used`}
          </div>
        </div>

        {/* Users Quota */}
        <div className="border border-neutral-800 rounded-2xl p-5 bg-[#0c0d10]">
          <div className="flex items-center justify-between text-neutral-400 mb-2">
            <span className="text-[11px] font-mono uppercase tracking-wider">Team Seats</span>
            <Users size={15} className="text-neutral-500" />
          </div>
          <div className="text-xl text-white font-bold font-mono">
            {usage?.usage?.users?.used ?? 0} <span className="text-sm text-neutral-500">/ {usage?.usage?.users?.limit ?? '—'}</span>
          </div>
          {usage?.usage?.users?.limit != null && usage.usage.users.limit > 0 && (
            <progress aria-label="Team seats used" value={usage.usage.users.used} max={usage.usage.users.limit} />
          )}
          <div className="text-xs text-neutral-400 mt-3 font-mono">
            {usage?.usage?.users?.percent ?? 0}% quota allocated
          </div>
        </div>
      </section>

      {canManageBilling && usage?.customer?.CustomerID && !usage.platform && (
        <UsageAlerts key={usage.customer.CustomerID} usage={usage.usage} />
      )}

      {!usage?.platform && (
        <OnboardingProgressCard
          onNavigate={onNavigate}
          preloadedProgress={usage?.onboardingProgress ?? undefined}
        />
      )}

      {(() => {
        const meeting = normalizeOnboardingCall(usage?.onboardingCall);
        if (!meeting.visible) return null;
        return (
          <section className="border border-neutral-800 rounded-2xl p-5 bg-[#0c0d10] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                  meeting.status === 'scheduled'
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
                    : meeting.status === 'cancelled'
                      ? 'bg-amber-500/10 border-amber-500/25 text-amber-400'
                      : 'bg-neutral-900 border-neutral-700 text-neutral-300'
                }`}
              >
                <Calendar size={17} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-bold text-white">Onboarding Call</h2>
                  <span
                    className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                      meeting.status === 'scheduled'
                        ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                        : meeting.status === 'cancelled'
                          ? 'bg-amber-500/10 text-amber-300 border-amber-500/25'
                          : 'bg-neutral-900 text-neutral-300 border-neutral-700'
                    }`}
                  >
                    {meeting.status === 'scheduled'
                      ? 'Scheduled'
                      : meeting.status === 'cancelled'
                        ? 'Cancelled'
                        : 'Not Booked'}
                  </span>
                </div>
                <p className="text-xs text-neutral-400 mt-1 font-mono">
                  {meeting.status === 'scheduled'
                    ? meeting.formattedTime
                      ? `Scheduled for ${meeting.formattedTime}`
                      : 'Your onboarding call is scheduled'
                    : meeting.status === 'cancelled'
                      ? 'Your previous booking was cancelled — pick a new 30-minute time.'
                      : 'Book a free 30-minute walkthrough with our team to set up your honeypots.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              {meeting.status === 'scheduled' && meeting.joinHref && (
                <a
                  href={meeting.joinHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent hover:bg-accent-hover text-white text-xs font-mono font-bold transition-colors"
                >
                  Join Meeting <ArrowUpRight size={13} />
                </a>
              )}
              {meeting.bookHref && (
                <a
                  href={meeting.bookHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={
                    meeting.status === 'scheduled'
                      ? 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-700 text-neutral-200 hover:border-neutral-500 text-xs font-mono'
                      : 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent hover:bg-accent-hover text-white text-xs font-mono font-bold transition-colors'
                  }
                >
                  <Calendar size={13} />
                  {meeting.status === 'scheduled'
                    ? 'Reschedule'
                    : meeting.status === 'cancelled'
                      ? 'Rebook Call'
                      : 'Schedule Call'}
                </a>
              )}
            </div>
          </section>
        );
      })()}

      {(() => {
        const reminders = usage?.trialReminders;
        const allReminders = [
          ...(reminders?.scheduled ?? []),
          ...(reminders?.sent ?? []),
          ...(reminders?.cancelled ?? []),
        ].sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime());
        const showTrialCard =
          !usage?.platform && (usage?.plan?.status === 'trial' || allReminders.length > 0);
        if (!showTrialCard) return null;

        const reminderLabel = (key: string) => {
          switch (key) {
            case '7d_before':
              return '7 days before end';
            case '3d_before':
              return '3 days before end';
            case '1d_before':
              return '1 day before end';
            case 'on_expiry':
              return 'Trial end date';
            default:
              return key;
          }
        };

        return (
          <section
            aria-label="Trial reminders and renewal timeline"
            className="border border-neutral-800 rounded-2xl p-5 bg-[#0c0d10] space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <Clock size={15} className="text-accent" /> Trial Reminder Schedule
                  </h2>
                  {usage?.plan?.status === 'trial' && typeof usage.plan.daysLeft === 'number' && (
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded border border-amber-500/35 bg-amber-500/10 text-amber-300">
                      {Math.max(usage.plan.daysLeft, 0)}d left
                    </span>
                  )}
                </div>
                <p className="text-xs text-neutral-400 mt-1">
                  Administrators receive advance email and inbox reminders ahead of trial end. Upgrading or extending a trial automatically cancels outdated reminders.
                </p>
              </div>
              <button
                type="button"
                onClick={scrollToPlanOptions}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent hover:bg-accent-hover text-white text-xs font-mono font-semibold transition-colors cursor-pointer"
              >
                Choose a plan <ArrowUpRight size={13} />
              </button>
            </div>

            {allReminders.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {allReminders.map((r) => (
                  <div
                    key={r.reminderId}
                    className="border border-neutral-800/90 bg-neutral-950/60 rounded-xl px-3.5 py-2.5 font-mono text-[11px] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-white font-semibold">{reminderLabel(r.reminderKey)}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[9px] uppercase ${
                          r.status === 'sent'
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                            : r.status === 'cancelled'
                              ? 'border-neutral-700 bg-neutral-900 text-neutral-400 line-through'
                              : r.status === 'failed'
                                ? 'border-red-500/35 bg-red-500/10 text-red-300'
                                : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                    <div className="text-neutral-400">
                      {new Date(r.scheduledFor).toLocaleDateString()}
                    </div>
                    {r.status === 'cancelled' && r.cancelReason && (
                      <div className="text-[10px] text-neutral-500 capitalize">
                        Cancelled: {r.cancelReason.replace('_', ' ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })()}

      {/* Plans Catalog */}
      <section id="plans" className="space-y-4">
        <div>
          <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
            <CreditCard size={16} className="text-accent" /> Available Subscription Plans
          </h2>
          <p className="text-neutral-400 text-xs mt-0.5">
            Select a tier to subscribe or switch billing cycles. Charges are processed through Razorpay.
          </p>
        </div>

        {plans?.plans && plans.plans.length > 1 && (
          <details className="plan-compare">
            <summary>Compare plan limits</summary>
            <div role="region" aria-label="Plan comparison" tabIndex={0}>
              <table>
                <thead><tr><th scope="col">Plan</th><th scope="col">Servers</th><th scope="col">Analysts</th><th scope="col">Retention</th></tr></thead>
                <tbody>{plans.plans.map(tier => (
                  <tr key={tier.id} aria-current={tier.id === currentId ? 'true' : undefined}>
                    <th scope="row">{tier.label}</th>
                    {tier.contactSales ? <td colSpan={3}>Contact sales</td> : <>
                      <td>{tier.maxServers}</td>
                      <td>{tier.maxUsers}</td>
                      <td>{tier.retentionDays} days</td>
                    </>}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </details>
        )}
        <div id="plan-options" className="plan-catalog grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {(plans?.plans || []).map((p) => {
            const isCurrent = p.current || p.id === currentId;
            return (
              <div
                key={p.id}
                className={`border rounded-2xl p-6 bg-[#0c0d10] transition-all relative ${
                  isCurrent
                    ? 'border-accent/60 shadow-lg shadow-accent/10'
                    : 'border-neutral-800 hover:border-neutral-700'
                }`}
              >
                {isCurrent && (
                  <div className="absolute top-4 right-4 text-[10px] font-mono uppercase px-2 py-0.5 bg-accent/10 text-accent border border-accent/25 rounded-md">
                    Current Active
                  </div>
                )}

                <div className="mb-4">
                  <h3 className="text-lg font-bold text-white capitalize">{p.label}</h3>
                  <div className="mt-1 flex items-baseline gap-1">
                    {planPriceInr(p) === null ? (
                      <span className="text-2xl font-bold font-mono text-white">Contact Sales</span>
                    ) : (
                      <>
                        <span className="text-2xl font-bold font-mono text-white">{formatInr(planPriceInr(p)!)}</span>
                        <span className="text-xs font-mono text-neutral-400">{p.id === 'free' ? `for ${FREE_PLAN_DAYS} days` : '/ month'}</span>
                      </>
                    )}
                  </div>
                </div>

                {p.contactSales ? (
                  <div className="space-y-4">
                    <ul className="space-y-2 py-4 border-t border-b border-neutral-800/80 text-xs text-neutral-300 font-mono">
                      {PLAN_TIERS.enterprise.features.map((f) => (
                        <li key={f} className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                    <a
                      href={salesMailto(p.contact || plans?.contact)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-neutral-700 hover:border-neutral-500 text-neutral-200 font-mono text-xs font-semibold transition-colors"
                    >
                      <ArrowUpRight size={14} /> Contact Sales
                    </a>
                  </div>
                ) : (
                <>

                <div className="space-y-2 py-4 border-t border-b border-neutral-800/80 mb-5 text-xs text-neutral-300 font-mono">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                    <span>Up to {p.maxServers} Honeypot instances</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                    <span>Up to {p.maxUsers} Analyst accounts</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                    <span>{p.retentionDays} days forensic retention</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                    <span>Formats: {(p.exportFormats ?? []).join(', ').toUpperCase()}</span>
                  </div>
                </div>

                {/* Action Buttons (Restricted by RBAC) */}
                {p.id === 'free' ? (
                  <span className="text-xs text-neutral-500 font-mono py-2">Choose a paid plan to upgrade</span>
                ) : canManageBilling ? (
                  <div className="flex flex-wrap gap-2.5">
                    {!subscription?.razorpaySubscriptionId ||
                    subscription.planStatus === 'cancelled' ||
                    subscription.planStatus === 'trial' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onSubscribe(p.id)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent hover:bg-accent/90 text-white font-mono text-xs font-semibold shadow-md shadow-accent/20 transition-colors disabled:opacity-50"
                      >
                        <ArrowUpRight size={14} /> {isCurrent ? 'Subscribe with Razorpay' : `Start ${p.label}`}
                      </button>
                    ) : !isCurrent ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onChangePlan(p.id)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-accent/40 bg-accent/10 hover:bg-accent/20 text-accent font-mono text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <ArrowUpRight size={14} /> Switch to {p.label}
                      </button>
                    ) : (
                      <span className="text-xs text-neutral-500 font-mono py-2">Currently Active Tier</span>
                    )}
                  </div>
                ) : (
                  <span className="text-[11px] text-neutral-500 font-mono">
                    {isCurrent
                      ? 'Current Plan'
                      : demoMode
                        ? 'Read-only preview in Demo Mode'
                        : 'Admin privilege required to switch'}
                  </span>
                )}
                </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Subscription Details */}
      {subscription?.razorpaySubscriptionId && subscription.planStatus !== 'cancelled' && (
        <section className="border border-neutral-800 rounded-2xl p-6 bg-[#0c0d10] flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Clock size={16} className="text-accent" /> Active Subscription Gateway
            </div>
            <div className="text-xs text-neutral-400 font-mono mt-1 space-x-2">
              <span>ID: <code className="text-neutral-200">{subscription.razorpaySubscriptionId}</code></span>
              {subscription.remote?.status && (
                <span className="capitalize text-emerald-400">· {subscription.remote.status}</span>
              )}
            </div>
          </div>

          {canManageBilling && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onCancel()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-900/60 bg-rose-950/20 text-rose-300 text-xs font-mono font-medium hover:bg-rose-900/40 transition-colors disabled:opacity-50"
            >
              <Ban size={14} /> Cancel at Period End
            </button>
          )}
        </section>
      )}

      {/* Invoices, Payment Status & Downloadable Receipts */}
      <section className="space-y-4" data-testid="billing-invoices-section">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
              <InvoiceReceiptIcon size={16} className="text-accent" />
              Invoices, Payment Status &amp; Receipts
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Gateway transactions are reconciled before PDF receipts are published. Duplicate payment events automatically merge into one receipt.
            </p>
          </div>
          {canAccessReceipts && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleReconcileInvoices()}
                disabled={reconcilingInvoices || invoicesLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-xs font-medium text-neutral-200 transition-colors disabled:opacity-50"
              >
                <ReconcileSpinIcon size={13} className={reconcilingInvoices ? 'animate-spin' : ''} />
                {reconcilingInvoices ? 'Reconciling…' : 'Reconcile Payments'}
              </button>
            </div>
          )}
        </div>

        {!canAccessReceipts ? (
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-xs text-amber-200/90 flex items-start gap-2.5">
            <VerifiedShieldIcon size={15} className="text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Billing Receipts Restricted:</span>{' '}
              Only authorized billing users (<code className="font-mono text-[11px]">billing.receipts.read</code> or{' '}
              <code className="font-mono text-[11px]">rbac.users.manage</code>) can view and download official payment receipts.
            </div>
          </div>
        ) : (
          <>
            {invoiceSummary && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <div className="text-[11px] uppercase tracking-wider text-neutral-400">Reconciled Receipts</div>
                  <div className="text-lg font-bold text-white mt-0.5">
                    {invoiceSummary.reconciledCount}
                    <span className="text-xs font-normal text-neutral-400"> / {invoiceSummary.totalCount} records</span>
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <div className="text-[11px] uppercase tracking-wider text-neutral-400">Gross Settled</div>
                  <div className="text-lg font-bold text-emerald-400 mt-0.5">
                    {formatPaiseCurrency(invoiceSummary.paidTotalPaise, 'INR')}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <div className="text-[11px] uppercase tracking-wider text-neutral-400">Refunds / Adjustments</div>
                  <div className="text-lg font-bold text-amber-300 mt-0.5">
                    {formatPaiseCurrency(invoiceSummary.refundedTotalPaise, 'INR')}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <div className="text-[11px] uppercase tracking-wider text-neutral-400">Net Settled</div>
                  <div className="text-lg font-bold text-white mt-0.5">
                    {formatPaiseCurrency(invoiceSummary.netSettledPaise, 'INR')}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${invoices.length})` },
                  { id: 'paid', label: 'Paid' },
                  { id: 'refunded', label: 'Refunded / Adjusted' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'failed', label: 'Failed' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInvoiceStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    invoiceStatusFilter === tab.id
                      ? 'bg-accent/15 text-white border-accent/40'
                      : 'bg-white/[0.02] text-neutral-400 border-white/10 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {reconcileNotice && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200 flex items-center gap-2">
                <ReconciledCheckIcon size={14} className="shrink-0 text-emerald-400" />
                <span>{reconcileNotice}</span>
              </div>
            )}

            {invoicesError && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-200 flex items-center gap-2">
                <PaymentWarnIcon size={14} className="shrink-0 text-red-400" />
                <span>{invoicesError}</span>
              </div>
            )}

            {invoicesLoading && invoices.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-xs text-neutral-400 text-center">
                Loading invoices and reconciliation status…
              </div>
            ) : filteredInvoices.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6 text-center space-y-1">
                <p className="text-sm font-medium text-neutral-200">No invoice records match this filter.</p>
                <p className="text-xs text-neutral-400">
                  Completed checkouts and webhook events appear here once reconciled. Use “Reconcile Payments” to pull recent Razorpay records.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredInvoices.map((inv) => {
                  const statusTone: Record<BillingPaymentStatus, string> = {
                    paid: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
                    partially_refunded: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
                    refunded: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
                    pending: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
                    created: 'border-white/15 bg-white/5 text-neutral-300',
                    failed: 'border-red-500/30 bg-red-500/10 text-red-300',
                  };
                  const statusLabel: Record<BillingPaymentStatus, string> = {
                    paid: 'Paid',
                    partially_refunded: 'Partially Refunded',
                    refunded: 'Refunded',
                    pending: 'Pending',
                    created: 'Initiated',
                    failed: 'Failed',
                  };
                  const isReconciledPublished =
                    inv.reconciliationStatus === 'reconciled' && inv.documentStatus === 'published';
                  const periodStart = inv.billingPeriodStart
                    ? new Date(inv.billingPeriodStart).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                    : null;
                  const periodEnd = inv.billingPeriodEnd
                    ? new Date(inv.billingPeriodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                    : null;
                  const dateLabel = inv.paidAt
                    ? `Paid ${new Date(inv.paidAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`
                    : `Recorded ${new Date(inv.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;

                  return (
                    <div
                      key={inv.invoiceId}
                      data-testid={`billing-invoice-card-${inv.invoiceId}`}
                      className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-3"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-white">{inv.planLabel} Plan</span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium ${statusTone[inv.paymentStatus]}`}
                            >
                              {inv.paymentStatus === 'failed' ? (
                                <PaymentWarnIcon size={11} />
                              ) : inv.paymentStatus === 'pending' || inv.paymentStatus === 'created' ? (
                                <PendingClockIcon size={11} />
                              ) : (
                                <ReconciledCheckIcon size={11} />
                              )}
                              {statusLabel[inv.paymentStatus]}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium ${
                                isReconciledPublished
                                  ? 'border-emerald-500/25 bg-emerald-500/5 text-emerald-300'
                                  : 'border-white/10 bg-white/[0.03] text-neutral-400'
                              }`}
                            >
                              <VerifiedShieldIcon size={11} />
                              {isReconciledPublished
                                ? 'Reconciled · Receipt Published'
                                : inv.reconciliationStatus === 'mismatch'
                                  ? 'Reconciliation Mismatch'
                                  : 'Unreconciled · No Receipt'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-400">
                            <span>
                              Invoice:{' '}
                              <span className="font-mono text-neutral-200">{inv.invoiceNumber || inv.invoiceId}</span>
                            </span>
                            <span>
                              Receipt:{' '}
                              <span className="font-mono text-neutral-200">
                                {inv.receiptNumber || 'Pending reconciliation'}
                              </span>
                            </span>
                            {inv.providerPaymentId && (
                              <span>
                                Payment: <span className="font-mono text-neutral-300">{inv.providerPaymentId}</span>
                              </span>
                            )}
                            {inv.paymentMethod && (
                              <span className="uppercase">{inv.paymentMethod}</span>
                            )}
                            <span>{dateLabel}</span>
                            {periodStart && periodEnd && (
                              <span>
                                Cycle: {periodStart} – {periodEnd}
                              </span>
                            )}
                            {inv.eventCount > 1 && (
                              <span className="text-neutral-400" title="Repeated payment webhooks merged into one receipt">
                                {inv.eventCount} events merged
                              </span>
                            )}
                          </div>

                          {inv.failureReason && (
                            <p className="text-xs text-red-300/90 bg-red-500/5 border border-red-500/20 rounded-md px-2.5 py-1.5">
                              {inv.failureReason}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row lg:flex-col sm:items-center lg:items-end justify-between gap-2 shrink-0">
                          <div className="lg:text-right">
                            <div className="text-base font-bold text-white">
                              {formatPaiseCurrency(inv.netAmountPaise, inv.currency)}
                            </div>
                            {inv.amountRefundedPaise > 0 && (
                              <div className="text-[11px] text-amber-300">
                                Gross {formatPaiseCurrency(inv.amountPaise, inv.currency)} · Refunded{' '}
                                {formatPaiseCurrency(inv.amountRefundedPaise, inv.currency)}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleDownloadReceipt(inv)}
                              disabled={!inv.canDownloadReceipt || downloadingInvoiceId === inv.invoiceId}
                              title={
                                inv.canDownloadReceipt
                                  ? 'Download verified PDF payment receipt'
                                  : 'Receipt downloads unlock once payment is reconciled as paid'
                              }
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                                inv.canDownloadReceipt
                                  ? 'bg-accent hover:bg-accent/90 text-white border-accent'
                                  : 'bg-white/[0.02] text-neutral-500 border-white/10 cursor-not-allowed'
                              }`}
                            >
                              <DownloadPdfIcon size={13} />
                              {downloadingInvoiceId === inv.invoiceId
                                ? 'Downloading…'
                                : inv.canDownloadReceipt
                                  ? 'Download Receipt'
                                  : 'Receipt Locked'}
                            </button>

                            {inv.hostedInvoiceUrl && (
                              <a
                                href={inv.hostedInvoiceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] text-xs text-neutral-200 transition-colors"
                              >
                                <ExternalLinkIcon size={12} /> Gateway Invoice
                              </a>
                            )}

                            {onNavigate && (
                              <button
                                type="button"
                                onClick={() => openAdjustmentTicket(inv)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] text-xs text-neutral-300 transition-colors"
                              >
                                <ReceiptDocIcon size={12} /> Request Adjustment / Refund
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {inv.adjustments.length > 0 && (
                        <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.04] p-3 space-y-2">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                            <RefundUndoIcon size={12} /> Linked Refunds &amp; Adjustments ({inv.adjustments.length})
                          </div>
                          <div className="space-y-2">
                            {inv.adjustments.map((adj) => (
                              <div
                                key={adj.adjustmentId}
                                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs border-t border-white/5 pt-2 first:border-t-0 first:pt-0"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium text-neutral-100 capitalize">
                                      {adj.adjustmentType.replace('_', ' ')}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] uppercase text-neutral-300">
                                      {adj.status}
                                    </span>
                                    <span className="font-semibold text-amber-300">
                                      −{formatPaiseCurrency(adj.amountPaise, adj.currency)}
                                    </span>
                                    {adj.providerRefundId && (
                                      <span className="font-mono text-[11px] text-neutral-400">
                                        {adj.providerRefundId}
                                      </span>
                                    )}
                                  </div>
                                  {adj.reason && <p className="text-neutral-400 break-words">{adj.reason}</p>}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  {onNavigate && (adj.ticketUrl || adj.supportTicketRef) && (
                                    <button
                                      type="button"
                                      onClick={() => onNavigate(adj.ticketUrl || '/support-tickets')}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-[11px] font-medium text-neutral-200 transition-colors"
                                    >
                                      Ticket {adj.supportTicketRef || ''} <TicketArrowIcon size={11} />
                                    </button>
                                  )}
                                  {adj.externalReferenceUrl && (
                                    <a
                                      href={adj.externalReferenceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] text-[11px] text-neutral-200 transition-colors"
                                    >
                                      Refund Reference <ExternalLinkIcon size={11} />
                                    </a>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      {/* History */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
          <History size={16} className="text-neutral-400" /> Billing &amp; Transaction History
        </h2>

        {(history?.events?.length ?? 0) === 0 ? (
          <div className="p-6 border border-neutral-800/80 rounded-2xl bg-[#0c0d10] text-center text-xs text-neutral-500 font-mono">
            No billing events recorded for this account.
          </div>
        ) : (
          <ul className="divide-y divide-neutral-800/80 border border-neutral-800 rounded-2xl overflow-hidden bg-[#0c0d10]">
            {history!.events.map((e, i) => (
              <li key={`${e.type}-${i}`} className="px-5 py-3.5 flex justify-between items-center text-xs">
                <span className="text-neutral-200 font-mono">{e.label}</span>
                <span className="text-neutral-500 font-mono">
                  {e.at ? new Date(e.at).toLocaleString() : '—'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
    </div>
  );
};
