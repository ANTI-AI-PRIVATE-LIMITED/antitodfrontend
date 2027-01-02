import api from '../client';
import { API_ENDPOINTS } from '../../config/config';
import type { CustomerOnboardingProgress } from './onboardingService';

export type BillingPlanId = 'free' | 'basic' | 'pro' | 'enterprise' | (string & {});

export interface BillingResourceUsage {
  used: number;
  limit: number;
  percent?: number;
}

export interface BillingPlanInfo {
  id: BillingPlanId;
  label: string;
  priceInrPerMonth?: number;
  currency?: 'INR' | string;
  status: 'trial' | 'active' | 'past_due' | 'cancelled' | string;
  active: boolean;
  paidUntil?: string | null;
  daysLeft?: number | null;
}

export interface BillingWarning {
  code: string;
  message: string;
}

export interface BillingUpgradeInfo {
  available: boolean;
  nextPlan?: string;
  priceInrPerMonth?: number;
  currency?: 'INR' | string;
  message?: string;
  contact?: string | null;
}

export interface BillingOnboardingCall {
  status: 'scheduled' | 'cancelled' | null;
  bookedAt: string | null;
  time: string | null;
  meetingLink: string | null;
  bookingUrl: string | null;
}

export interface TrialReminderDTO {
  reminderId: string;
  customerId: string;
  reminderKey: '7d_before' | '3d_before' | '1d_before' | 'on_expiry' | string;
  offsetDays: number;
  trialEndsAt: string;
  scheduledFor: string;
  plan: string;
  status: 'scheduled' | 'sent' | 'cancelled' | 'failed';
  sentAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  channelsDelivered: {
    emails?: string[];
    inAppNotificationId?: string | null;
  } | null;
  lastError: string | null;
}

export interface TrialReminderSummary {
  customerId: string;
  plan: string;
  planStatus: string;
  trialEndsAt: string | null;
  planOptionsUrl: string;
  scheduled: TrialReminderDTO[];
  sent: TrialReminderDTO[];
  cancelled: TrialReminderDTO[];
}

export interface BillingUsage {
  platform?: boolean;
  customer?: {
    CustomerID: string;
    Name: string | null;
  };
  plan?: BillingPlanInfo;
  usage?: {
    servers?: BillingResourceUsage;
    honeypots?: BillingResourceUsage;
    users?: BillingResourceUsage;
    /** blocked: new events are being refused, which can happen just under the limit. */
    eventsThisMonth?: BillingResourceUsage & { blocked?: boolean };
  };
  retentionDays?: number;
  exportFormats?: string[];
  warnings?: BillingWarning[];
  onboardingProgress?: CustomerOnboardingProgress | null;
  trialReminders?: TrialReminderSummary | null;
  onboardingCall?: BillingOnboardingCall;
  upgrade?: BillingUpgradeInfo;
  message?: string;
}

export type BillingUsageResponse = BillingUsage;

export interface BillingPlanCard {
  id: BillingPlanId;
  label: string;
  /** null for Enterprise, which is sold through sales. */
  priceInrPerMonth?: number | null;
  currency?: 'INR' | string;
  contactSales?: boolean;
  contact?: string | null;
  // Not sent for Enterprise (limits are agreed with sales).
  maxServers?: number;
  maxUsers?: number;
  retentionDays?: number;
  exportFormats?: string[];
  current?: boolean;
}

export interface BillingPlansResponse {
  plans: BillingPlanCard[];
  currentPlan: BillingPlanId | null;
  contact: string | null;
}

export interface BillingHistoryItem {
  type: string;
  label: string;
  at: string | null;
}

export interface BillingHistoryResponse {
  platform?: boolean;
  events: BillingHistoryItem[];
}

export interface SubscribeResponse {
  subscriptionId: string;
  razorpayCustomerId: string;
  plan: BillingPlanId;
  totalCount?: number;
  status: string;
  shortUrl: string | null;
  checkout: {
    keyId: string;
    subscriptionId: string;
    name: string;
    description: string;
    prefill: { email: string; name: string };
    notes: { customer_id: string; plan: string };
  };
}

export interface SubscriptionStatus {
  platform?: boolean;
  customerId?: string;
  plan?: BillingPlanId;
  planStatus?: string;
  paidUntil?: string | null;
  razorpayCustomerId?: string | null;
  razorpaySubscriptionId?: string | null;
  gatewayConfigured?: boolean;
  remote?: {
    status: string | null;
    shortUrl: string | null;
    currentEnd: string | null;
  } | null;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-razorpay]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Razorpay script failed')));
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.async = true;
    s.dataset.razorpay = '1';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load Razorpay Checkout'));
    document.body.appendChild(s);
  });
}

const USAGE_CACHE_TTL_MS = 10_000;
let cachedUsage: { at: number; data: BillingUsage } | null = null;
let inflightUsage: Promise<BillingUsage> | null = null;

export function invalidateBillingUsageCache(): void {
  cachedUsage = null;
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('plan-changed', invalidateBillingUsageCache);
  window.addEventListener('auth-changed', invalidateBillingUsageCache);
}

export type UsageThresholds = Record<'users' | 'honeypots' | 'eventsThisMonth', number | null>;

export const billingService = {
  async getUsageAlerts(): Promise<UsageThresholds> {
    return (await api.get<UsageThresholds>(API_ENDPOINTS.BILLING_USAGE_ALERTS)).data;
  },
  async saveUsageAlerts(settings: UsageThresholds): Promise<UsageThresholds> {
    return (await api.put<UsageThresholds>(API_ENDPOINTS.BILLING_USAGE_ALERTS, settings)).data;
  },

  /**
   * Get current customer's plan, usage quotas, and expiration details.
   * Returns { platform: true } if called by platform staff.
   */
  getUsage: async (): Promise<BillingUsage> => {
    if (cachedUsage && Date.now() - cachedUsage.at < USAGE_CACHE_TTL_MS) {
      return cachedUsage.data;
    }
    if (inflightUsage) {
      return inflightUsage;
    }
    inflightUsage = api
      .get<BillingUsage>(API_ENDPOINTS.BILLING_USAGE)
      .then(({ data }) => {
        cachedUsage = { at: Date.now(), data };
        return data;
      })
      .finally(() => {
        inflightUsage = null;
      });
    return inflightUsage;
  },

  /**
   * Get available billing plans catalog.
   */
  getPlans: async (): Promise<BillingPlansResponse> => {
    const { data } = await api.get<BillingPlansResponse>(API_ENDPOINTS.BILLING_PLANS);
    return data;
  },

  /**
   * Get customer's billing event history.
   */
  getHistory: async (): Promise<BillingHistoryResponse> => {
    const { data } = await api.get<BillingHistoryResponse>(API_ENDPOINTS.BILLING_HISTORY);
    return data;
  },

  /**
   * Get customer's current Razorpay subscription state.
   */
  getSubscription: async (): Promise<SubscriptionStatus> => {
    const { data } = await api.get<SubscriptionStatus>(API_ENDPOINTS.BILLING_SUBSCRIPTION);
    return data;
  },

  /**
   * Get scheduled, sent, and cancelled trial reminders for the workspace.
   */
  getTrialReminders: async (): Promise<TrialReminderSummary & { platform?: boolean }> => {
    const { data } = await api.get<TrialReminderSummary & { platform?: boolean }>(
      API_ENDPOINTS.BILLING_TRIAL_REMINDERS
    );
    return data;
  },

  /**
   * Create Razorpay subscription for specified plan.
   * Backend requires permission rbac.users.manage.
   */
  subscribe: async (plan: BillingPlanId, totalCount?: number): Promise<SubscribeResponse> => {
    const { data } = await api.post<SubscribeResponse>(API_ENDPOINTS.BILLING_SUBSCRIBE, {
      plan,
      totalCount,
    });
    invalidateBillingUsageCache();
    return data;
  },

  /**
   * Change plan for an existing Razorpay subscription.
   * Backend requires permission rbac.users.manage.
   */
  changePlan: async (plan: BillingPlanId, scheduleChangeAt: 'now' | 'cycle_end' = 'now') => {
    const { data } = await api.post(API_ENDPOINTS.BILLING_CHANGE_PLAN, {
      plan,
      scheduleChangeAt,
    });
    invalidateBillingUsageCache();
    return data;
  },

  /**
   * Cancel Razorpay subscription.
   * Backend requires permission rbac.users.manage.
   */
  cancel: async (atPeriodEnd = true) => {
    const { data } = await api.post(API_ENDPOINTS.BILLING_CANCEL, { atPeriodEnd });
    invalidateBillingUsageCache();
    emitBillingUpdatedEvent({ action: 'cancel' });
    return data;
  },

  /**
   * Opens Razorpay Checkout for a subscription created by /billing/subscribe.
   * Resolves when the customer completes auth/payment; rejects on dismiss/failure.
   */
  openCheckout: async (
    checkout: SubscribeResponse['checkout'],
  ): Promise<Record<string, unknown>> => {
    await loadRazorpayScript();
    if (!window.Razorpay) throw new Error('Razorpay Checkout is not available');

    const envKey = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_RAZORPAY_KEY_ID;
    const key = checkout.keyId || envKey || '';

    return new Promise((resolve, reject) => {
      const rzp = new window.Razorpay!({
        key,
        subscription_id: checkout.subscriptionId,
        name: checkout.name || 'ANTITODE',
        description: checkout.description || 'Subscription',
        prefill: checkout.prefill,
        notes: checkout.notes,
        theme: { color: '#d62828' },
        handler: (response: Record<string, unknown>) => {
          emitBillingUpdatedEvent({
            action: 'checkout',
            paymentId:
              typeof response?.razorpay_payment_id === 'string'
                ? response.razorpay_payment_id
                : undefined,
            subscriptionId: checkout.subscriptionId,
          });
          resolve(response);
        },
        modal: {
          ondismiss: () => reject(new Error('Checkout closed')),
        },
      });
      rzp.open();
    });
  },

  /**
   * Lists reconciled invoices, pending/failed payments, receipts, and linked adjustments.
   * Backend requires permission billing.receipts.read or rbac.users.manage.
   */
  listInvoices: async (params?: {
    status?: string;
    customerId?: string;
  }): Promise<BillingInvoicesResponse> => {
    const { data } = await api.get<BillingInvoicesResponse>(API_ENDPOINTS.BILLING_INVOICES, {
      params,
    });
    return {
      invoices: data?.invoices || [],
      summary: data?.summary || EMPTY_INVOICE_SUMMARY,
    };
  },

  getInvoiceDetail: async (invoiceId: string): Promise<BillingInvoiceDTO> => {
    const url = buildInvoiceEndpoint(API_ENDPOINTS.BILLING_INVOICE_DETAIL, invoiceId);
    const { data } = await api.get<{ invoice: BillingInvoiceDTO }>(url);
    return data.invoice;
  },

  /**
   * Synchronizes recent Razorpay invoices, payments, and refunds into BillingInvoices
   * before publishing downloadable receipts.
   */
  reconcileInvoices: async (payload?: {
    customerId?: string;
    paymentId?: string;
    invoiceId?: string;
    subscriptionId?: string;
  }): Promise<BillingReconcileResponse> => {
    const { data } = await api.post<BillingReconcileResponse>(
      API_ENDPOINTS.BILLING_INVOICES_RECONCILE,
      payload || {}
    );
    return data;
  },

  /**
   * Downloads the reconciled PDF receipt through an authenticated request.
   * Fails cleanly if the transaction is not reconciled/published or user lacks permission.
   */
  downloadReceipt: async (invoiceId: string, filenameHint?: string | null): Promise<void> => {
    const url = buildInvoiceEndpoint(API_ENDPOINTS.BILLING_INVOICE_RECEIPT, invoiceId);
    try {
      const res = await api.get<Blob>(url, { responseType: 'blob' });
      const disposition = String(res.headers?.['content-disposition'] || '');
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const filename =
        (match && match[1]) ||
        filenameHint ||
        `antitode-receipt-${invoiceId}.pdf`;

      const blobUrl = URL.createObjectURL(res.data);
      try {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
    } catch (err) {
      const msg = await extractBillingBlobError(err);
      if (msg) {
        throw new Error(msg);
      }
      throw err;
    }
  },

  /**
   * Records a linked refund/credit adjustment against an invoice (platform staff).
   */
  createAdjustment: async (
    invoiceId: string,
    payload: {
      adjustmentType: BillingAdjustmentType;
      status?: BillingAdjustmentStatus;
      amountPaise: number;
      reason?: string;
      supportTicketId?: string;
      externalReferenceUrl?: string;
      providerRefundId?: string;
    }
  ): Promise<{ adjustment: BillingAdjustmentDTO; invoice: BillingInvoiceDTO | null }> => {
    const url = buildInvoiceEndpoint(API_ENDPOINTS.BILLING_INVOICE_ADJUSTMENTS, invoiceId);
    const { data } = await api.post<{
      adjustment: BillingAdjustmentDTO;
      invoice: BillingInvoiceDTO | null;
    }>(url, payload);
    return data;
  },
};

export type BillingPaymentStatus =
  | 'created'
  | 'pending'
  | 'paid'
  | 'failed'
  | 'partially_refunded'
  | 'refunded';

export type BillingReconciliationStatus = 'pending' | 'reconciled' | 'mismatch' | 'failed';
export type BillingDocumentStatus = 'pending_reconciliation' | 'published' | 'void';
export type BillingAdjustmentType =
  | 'refund'
  | 'partial_refund'
  | 'credit'
  | 'chargeback'
  | 'fee_adjustment';
export type BillingAdjustmentStatus = 'requested' | 'pending' | 'processed' | 'failed';

export interface BillingAdjustmentDTO {
  adjustmentId: string;
  invoiceId: string;
  adjustmentType: BillingAdjustmentType;
  status: BillingAdjustmentStatus;
  providerRefundId: string | null;
  amountPaise: number;
  currency: string;
  reason: string | null;
  supportTicketId: string | null;
  supportTicketRef: string | null;
  ticketUrl: string | null;
  externalReferenceUrl: string | null;
  processedAt: string | null;
  createdAt: string;
}

export interface BillingInvoiceDTO {
  invoiceId: string;
  customerId: string;
  customerName: string | null;
  invoiceNumber: string | null;
  receiptNumber: string | null;
  planId: string;
  planLabel: string;
  currency: string;
  amountPaise: number;
  amountRefundedPaise: number;
  netAmountPaise: number;
  paymentStatus: BillingPaymentStatus;
  reconciliationStatus: BillingReconciliationStatus;
  documentStatus: BillingDocumentStatus;
  canDownloadReceipt: boolean;
  receiptDownloadPath: string | null;
  provider: string;
  providerPaymentId: string | null;
  providerInvoiceId: string | null;
  providerSubscriptionId: string | null;
  paymentMethod: string | null;
  failureReason: string | null;
  hostedInvoiceUrl: string | null;
  billingPeriodStart: string | null;
  billingPeriodEnd: string | null;
  paidAt: string | null;
  reconciledAt: string | null;
  reconciledSource: string | null;
  eventCount: number;
  adjustments: BillingAdjustmentDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface BillingInvoiceSummary {
  totalCount: number;
  reconciledCount: number;
  pendingCount: number;
  failedCount: number;
  paidTotalPaise: number;
  refundedTotalPaise: number;
  netSettledPaise: number;
}

export interface BillingInvoicesResponse {
  invoices: BillingInvoiceDTO[];
  summary: BillingInvoiceSummary;
}

export interface BillingReconcileResponse extends BillingInvoicesResponse {
  reconciledCount: number;
  gatewayConfigured: boolean;
}

const EMPTY_INVOICE_SUMMARY: BillingInvoiceSummary = {
  totalCount: 0,
  reconciledCount: 0,
  pendingCount: 0,
  failedCount: 0,
  paidTotalPaise: 0,
  refundedTotalPaise: 0,
  netSettledPaise: 0,
};

function emitBillingUpdatedEvent(detail: Record<string, unknown>): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('antitode:billing-updated', { detail }));
  }
}

export function buildInvoiceEndpoint(template: string, invoiceId: string): string {
  return template.replace(':invoiceId', encodeURIComponent(invoiceId));
}

export function formatPaiseCurrency(amountPaise: number, currency = 'INR'): string {
  const code = (currency || 'INR').toUpperCase();
  const value = (Number.isFinite(amountPaise) ? amountPaise : 0) / 100;
  if (code === 'INR') {
    return `₹${value.toLocaleString('en-IN', {
      minimumFractionDigits: value % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `${code} ${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

async function extractBillingBlobError(err: unknown): Promise<string | null> {
  const respData = (err as { response?: { data?: unknown } })?.response?.data;
  if (respData && typeof Blob !== 'undefined' && respData instanceof Blob) {
    try {
      const text = await respData.text();
      const parsed = JSON.parse(text) as { message?: string; error?: string };
      return parsed?.message || parsed?.error || null;
    } catch {
      return null;
    }
  }
  return null;
}
