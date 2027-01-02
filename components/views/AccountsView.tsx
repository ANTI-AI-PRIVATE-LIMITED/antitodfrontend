import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CalendarCheck,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Shield,
  X,
} from 'lucide-react';
import {
  accountService,
  type CustomerPlan,
  type CustomerPlanStatus,
  type CustomerRow,
} from '../../api/services/accountService';
import { handleApiError } from '../../api/client';
import {
  formatOnboardingCallTime,
  safeExternalHttpUrl,
} from '../../src/utils/onboardingCall';
import type { OnboardingStage } from '../../api/services/onboardingService';
import { OnboardingFunnelPills } from '../../src/components/dashboard/OnboardingProgressCard';

const PLAN_STYLES: Record<CustomerPlan, string> = {
  free: 'border-amber-500/35 text-amber-300 bg-amber-500/10',
  basic: 'border-neutral-700 text-neutral-300 bg-neutral-900',
  pro: 'border-accent/40 text-accent bg-accent/10',
};

const STATUS_STYLES: Record<CustomerPlanStatus, string> = {
  trial: 'text-neutral-200',
  active: 'text-emerald-400',
  past_due: 'text-amber-400',
  cancelled: 'text-red-400',
};

type OnboardingFilter = 'all' | 'scheduled' | 'cancelled' | 'unbooked';

const fieldBaseClass =
  'bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white font-mono text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-50';
const inputClass = `w-full ${fieldBaseClass}`;
const selectFilterClass = `w-full sm:w-auto ${fieldBaseClass}`;
const labelClass =
  'block text-[11px] font-mono font-bold text-neutral-400 uppercase tracking-wider mb-1.5';

function formatShortDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(parsed);
}

function formatUsage(used?: number, limit?: number | null): string {
  const safeUsed = typeof used === 'number' ? used : 0;
  return `${safeUsed}/${limit == null ? '∞' : limit}`;
}

export const AccountsView: React.FC = () => {
  const [hasSession, setHasSession] = useState(accountService.hasSuperAdminSession());
  const [saEmail, setSaEmail] = useState('');
  const [saPassword, setSaPassword] = useState('');
  const [showSaPassword, setShowSaPassword] = useState(false);
  const [saStep, setSaStep] = useState<'password' | 'otp'>('password');
  const [saAdminId, setSaAdminId] = useState('');
  const [saOtp, setSaOtp] = useState('');
  const [otpNotice, setOtpNotice] = useState<string | null>(null);

  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [planFilter, setPlanFilter] = useState<'all' | CustomerPlan>('all');
  const [onboardingFilter, setOnboardingFilter] = useState<OnboardingFilter>('all');
  const [stageFilter, setStageFilter] = useState<'all' | OnboardingStage>('all');

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [plan, setPlan] = useState<CustomerPlan>('basic');
  const [planStatus, setPlanStatus] = useState<CustomerPlanStatus>('trial');

  const [editCustomer, setEditCustomer] = useState<CustomerRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editPlan, setEditPlan] = useState<CustomerPlan>('basic');
  const [editPlanStatus, setEditPlanStatus] = useState<CustomerPlanStatus>('trial');
  const [editPaidUntil, setEditPaidUntil] = useState('');

  const flash = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 3000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await accountService.listCustomers();
      setCustomers(data.customers || []);
      setHasSession(true);
    } catch (err) {
      setError(handleApiError(err));
      setHasSession(false);
      accountService.clearSuperAdminSession();
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasSession) void load();
  }, [hasSession, load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (planFilter !== 'all' && c.Plan !== planFilter) return false;
      if (onboardingFilter === 'scheduled' && c.OnboardingCallStatus !== 'scheduled') return false;
      if (onboardingFilter === 'cancelled' && c.OnboardingCallStatus !== 'cancelled') return false;
      if (onboardingFilter === 'unbooked' && c.OnboardingCallStatus !== null) return false;
      if (stageFilter !== 'all' && c.onboardingProgress?.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        c.Name.toLowerCase().includes(q) ||
        c.CustomerID.toLowerCase().includes(q) ||
        c.Plan.toLowerCase().includes(q) ||
        c.PlanStatus.toLowerCase().includes(q) ||
        (c.onboardingProgress?.stageLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [customers, query, planFilter, onboardingFilter, stageFilter]);

  const counts = useMemo(() => {
    return {
      total: customers.length,
      activeOrTrial: customers.filter(
        (c) => c.PlanStatus === 'active' || c.PlanStatus === 'trial'
      ).length,
      free: customers.filter((c) => c.Plan === 'free').length,
      scheduledCalls: customers.filter((c) => c.OnboardingCallStatus === 'scheduled').length,
      activated: customers.filter((c) => c.onboardingProgress?.stage === 'activated').length,
    };
  }, [customers]);

  const handleSuperAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await accountService.superAdminLogin({
        SuperAdminEmail: saEmail.trim(),
        SuperAdminPassword: saPassword,
      });
      if (res.mfaRequired && res.SuperAdminID) {
        setSaAdminId(res.SuperAdminID);
        setSaOtp('');
        setSaStep('otp');
        setOtpNotice(res.message || 'Enter the OTP sent to your SuperAdmin email.');
      } else if (res.token) {
        setHasSession(true);
        setSaPassword('');
        setSaStep('password');
        flash('SuperAdmin session unlocked');
      } else {
        setError(res.message || 'Unexpected login response.');
      }
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saAdminId || !saOtp.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const res = await accountService.superAdminVerifyOtp({
        SuperAdminID: saAdminId,
        OtpCode: saOtp.trim(),
      });
      if (!res.token) {
        setError('OTP verification did not return a session token.');
        return;
      }
      setHasSession(true);
      setSaPassword('');
      setSaOtp('');
      setSaAdminId('');
      setSaStep('password');
      setOtpNotice(null);
      flash('SuperAdmin session unlocked');
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const resetCreate = () => {
    setName('');
    setPlan('basic');
    setPlanStatus('trial');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Customer name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await accountService.createCustomer({
        Name: name.trim(),
        Plan: plan,
        PlanStatus: planStatus,
      });
      setShowCreate(false);
      resetCreate();
      flash('Customer created');
      await load();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (c: CustomerRow) => {
    setEditCustomer(c);
    setEditName(c.Name);
    setEditPlan(c.Plan);
    setEditPlanStatus(c.PlanStatus);
    if (c.PaidUntil) {
      const d = new Date(c.PaidUntil);
      setEditPaidUntil(Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10));
    } else {
      setEditPaidUntil('');
    }
    setError(null);
  };

  const extendEditPaidUntilByDays = (extraDays: number) => {
    const baseMs = editPaidUntil
      ? Math.max(Date.now(), new Date(`${editPaidUntil}T00:00:00Z`).getTime())
      : Date.now();
    const next = new Date(baseMs + extraDays * 86_400_000);
    setEditPaidUntil(next.toISOString().slice(0, 10));
  };

  const submitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCustomer || !editName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const nextPaidUntil = editPaidUntil.trim()
        ? new Date(`${editPaidUntil.trim()}T23:59:59Z`).toISOString()
        : null;
      await accountService.updateCustomer(editCustomer.CustomerID, {
        Name: editName.trim(),
        Plan: editPlan,
        PlanStatus: editPlanStatus,
        ...(editPaidUntil.trim() ? { PaidUntil: nextPaidUntil } : {}),
      });
      setEditCustomer(null);
      flash('Customer updated (trial reminders synced)');
      await load();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSaving(false);
    }
  };

  if (!hasSession) {
    return (
      <div className="flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar">
        <div className="p-6 md:p-8 max-w-md mx-auto mt-8">
          <div className="mb-6">
            <h1 className="text-xl font-bold text-white flex items-center gap-3">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-accent/10 border border-accent/25 text-accent">
                <Shield size={18} />
              </span>
              Tenant Accounts
            </h1>
            <p className="mt-2 text-xs text-neutral-400">
              SuperAdmin unlock required to inspect Free, Basic, and Pro tenants and upcoming
              onboarding calls.
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-950/30 border border-red-500/40 rounded-xl flex gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <p className="text-red-200 text-xs font-mono">{error}</p>
            </div>
          )}

          {saStep === 'otp' ? (
            <form
              onSubmit={handleVerifyOtp}
              className="border border-neutral-800 bg-[#0c0d10] rounded-2xl p-6 space-y-4"
            >
              {otpNotice && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 font-mono">
                  {otpNotice}
                </div>
              )}
              <div>
                <label className={labelClass}>OTP verification code</label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                  <input
                    type="text"
                    inputMode="numeric"
                    className={`${inputClass} pl-10 tracking-widest`}
                    value={saOtp}
                    onChange={(e) => setSaOtp(e.target.value)}
                    required
                    disabled={loading}
                    autoFocus
                    placeholder="Enter OTP"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setSaStep('password');
                    setSaOtp('');
                    setSaAdminId('');
                    setOtpNotice(null);
                    setError(null);
                  }}
                  className="at-btn at-btn-secondary at-btn-sm"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading || !saOtp.trim()}
                  className="at-btn at-btn-primary at-btn-sm flex-1 justify-center"
                >
                  {loading ? (
                    <>
                      <Loader2 className="animate-spin" size={14} /> Verifying…
                    </>
                  ) : (
                    <>
                      <Shield size={14} /> Verify OTP &amp; Unlock
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={handleSuperAdminLogin}
              className="border border-neutral-800 bg-[#0c0d10] rounded-2xl p-6 space-y-4"
            >
              <div>
                <label className={labelClass}>SuperAdmin email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                  <input
                    type="email"
                    className={`${inputClass} pl-10`}
                    value={saEmail}
                    onChange={(e) => setSaEmail(e.target.value)}
                    required
                    disabled={loading}
                    autoComplete="username"
                    placeholder="superadmin@antitode.io"
                  />
                </div>
              </div>
              <div>
                <label className={labelClass}>Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                  <input
                    type={showSaPassword ? 'text' : 'password'}
                    className={`${inputClass} pl-10 pr-10`}
                    value={saPassword}
                    onChange={(e) => setSaPassword(e.target.value)}
                    required
                    disabled={loading}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white"
                    onClick={() => setShowSaPassword((v) => !v)}
                  >
                    {showSaPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading || !saEmail || !saPassword}
                className="at-btn at-btn-primary at-btn-sm w-full justify-center"
              >
                {loading ? (
                  <>
                    <Loader2 className="animate-spin" size={14} /> Sending OTP…
                  </>
                ) : (
                  <>
                    <Shield size={14} /> Unlock Accounts
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar">
      <div className="w-full p-6 md:p-8 pb-12 space-y-6 max-w-7xl mx-auto">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-neutral-800/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center">
              <Building2 size={18} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight">Tenant Accounts</h1>
              <p className="text-xs text-neutral-400">
                Customer subscriptions, seat usage, and Calendly onboarding call status
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="at-btn at-btn-secondary at-btn-sm"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                resetCreate();
                setShowCreate(true);
                setError(null);
              }}
              className="at-btn at-btn-primary at-btn-sm"
            >
              <Plus size={12} /> New customer
            </button>
            <button
              type="button"
              onClick={() => {
                accountService.clearSuperAdminSession();
                setHasSession(false);
                setCustomers([]);
              }}
              className="at-btn at-btn-secondary at-btn-sm"
            >
              Lock session
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 max-w-5xl">
          {[
            { label: 'Total Customers', value: counts.total },
            { label: 'Active / Trial', value: counts.activeOrTrial },
            { label: 'Free Plan', value: counts.free },
            { label: 'Activated', value: counts.activated },
            { label: 'Calls Scheduled', value: counts.scheduledCalls },
          ].map((s) => (
            <div
              key={s.label}
              className="border border-neutral-800 bg-[#0c0d10] rounded-xl px-4 py-3"
            >
              <div className="text-[11px] uppercase tracking-wider text-neutral-400 font-mono">
                {s.label}
              </div>
              <div className="text-xl font-bold text-white font-mono mt-1">{s.value}</div>
            </div>
          ))}
        </div>

        {error && (
          <div className="p-3 bg-red-950/30 border border-red-500/40 rounded-xl flex gap-2 items-start">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <p className="text-red-200 text-xs font-mono flex-1">{error}</p>
            <button type="button" onClick={() => setError(null)} className="text-red-400">
              <X size={14} />
            </button>
          </div>
        )}
        {success && (
          <div className="p-3 bg-emerald-950/30 border border-emerald-500/40 rounded-xl flex gap-2 items-center">
            <Check className="w-4 h-4 text-emerald-400" />
            <p className="text-emerald-200 text-xs font-mono">{success}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
            <input
              className={`${inputClass} pl-10`}
              aria-label="Search accounts" placeholder="Search customer, ID or plan"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className={selectFilterClass}
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value as 'all' | CustomerPlan)}
          >
            <option value="all">All plans</option>
            <option value="free">Free</option>
            <option value="basic">Basic</option>
            <option value="pro">Pro</option>
          </select>
          <select
            className={selectFilterClass}
            value={onboardingFilter}
            onChange={(e) => setOnboardingFilter(e.target.value as OnboardingFilter)}
          >
            <option value="all">All call statuses</option>
            <option value="scheduled">Call scheduled</option>
            <option value="cancelled">Call cancelled</option>
            <option value="unbooked">Not booked</option>
          </select>
          <select
            aria-label="Filter by activation milestone"
            className={selectFilterClass}
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as 'all' | OnboardingStage)}
          >
            <option value="all">All activation stages</option>
            <option value="pending_email_verification">Stopped: Email verification</option>
            <option value="pending_server_connection">Stopped: Server connection</option>
            <option value="pending_first_event">Stopped: First event</option>
            <option value="activated">Activated (First event received)</option>
          </select>
        </div>

        <div className="overflow-x-auto border border-neutral-800 bg-[#0c0d10] rounded-2xl">
          <table data-records="Accounts" className="w-full text-left text-sm font-mono">
            <thead className="bg-neutral-950/70 text-neutral-400 text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Usage</th>
                <th className="px-4 py-3">Onboarding Progress</th>
                <th className="px-4 py-3">Onboarding Call</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && !customers.length ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-neutral-500">
                    <Loader2 className="inline animate-spin mr-2" size={16} />
                    Loading customers…
                  </td>
                </tr>
              ) : null}
              {filtered.map((c) => {
                const meetingHref = safeExternalHttpUrl(c.OnboardingCallMeetingLink);
                const callTimeLabel = formatOnboardingCallTime(c.OnboardingCallTime);
                const paidUntilLabel = formatShortDate(c.PaidUntil);

                return (
                  <tr
                    key={c.CustomerID}
                    className="border-t border-neutral-800/80 text-neutral-200 hover:bg-white/[0.02]"
                  >
                    <td data-field="Customer" className="px-4 py-3">
                      <div className="font-sans font-semibold text-white">{c.Name}</div>
                      <div className="text-[11px] text-neutral-500 mt-0.5">{c.CustomerID}</div>
                    </td>
                    <td data-field="Plan" className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border text-[10px] uppercase tracking-wider ${
                          PLAN_STYLES[c.Plan] || PLAN_STYLES.basic
                        }`}
                      >
                        {c.Plan}
                      </span>
                      {paidUntilLabel && (
                        <div className="text-[10px] text-neutral-500 mt-1">
                          Until {paidUntilLabel}
                        </div>
                      )}
                    </td>
                    <td data-field="Status"
                      className={`px-4 py-3 capitalize text-xs ${
                        STATUS_STYLES[c.PlanStatus] || 'text-neutral-300'
                      }`}
                    >
                      {c.PlanStatus.replace('_', ' ')}
                    </td>
                    <td data-field="Usage" className="px-4 py-3 text-xs text-neutral-300">
                      <div>
                        Servers:{' '}
                        <span className="text-white">
                          {formatUsage(c.usage?.servers?.used, c.usage?.servers?.limit)}
                        </span>
                      </div>
                      <div className="text-neutral-500 mt-0.5">
                        Users:{' '}
                        <span className="text-neutral-300">
                          {formatUsage(c.usage?.users?.used, c.usage?.users?.limit)}
                        </span>
                      </div>
                    </td>
                    <td data-field="Onboarding Progress" className="px-4 py-3">
                      <OnboardingFunnelPills progress={c.onboardingProgress} />
                    </td>
                    <td data-field="Onboarding Call" className="px-4 py-3 text-xs">
                      {c.OnboardingCallStatus === 'scheduled' ? (
                        <div className="flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 text-[10px] uppercase tracking-wider">
                              <CalendarCheck size={11} /> Scheduled
                            </span>
                            {meetingHref && (
                              <a
                                href={meetingHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-accent hover:underline text-[11px]"
                              >
                                Join Meet <ExternalLink size={11} />
                              </a>
                            )}
                          </div>
                          {callTimeLabel && (
                            <span className="text-[11px] text-neutral-300">{callTimeLabel}</span>
                          )}
                        </div>
                      ) : c.OnboardingCallStatus === 'cancelled' ? (
                        <div className="flex flex-col gap-1">
                          <span className="inline-block w-fit px-2 py-0.5 rounded border border-amber-500/35 bg-amber-500/10 text-amber-300 text-[10px] uppercase tracking-wider">
                            Cancelled
                          </span>
                          {callTimeLabel && (
                            <span className="text-[11px] text-neutral-500 line-through">
                              {callTimeLabel}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded border border-neutral-800 bg-neutral-950 text-neutral-500 text-[10px] uppercase tracking-wider">
                          Not booked
                        </span>
                      )}
                    </td>
                    <td data-field="Actions" className="px-4 py-3">
                      <div className="flex justify-end gap-2 text-xs">
                        <button
                          type="button"
                          className="text-accent hover:underline font-medium"
                          onClick={() => openEdit(c)}
                        >
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!loading && !filtered.length && (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-neutral-500">
                    {customers.length
                      ? 'No customers match your filters'
                      : 'No customers yet — create one'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Create customer modal */}
        {showCreate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <form
              onSubmit={handleCreate}
              className="w-full max-w-md border border-neutral-800 bg-[#0c0d10] rounded-2xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Plus size={16} className="text-accent" /> Create customer
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="text-neutral-500 hover:text-white"
                >
                  <X size={16} />
                </button>
              </div>
              <div>
                <label className={labelClass}>Customer name</label>
                <input
                  className={inputClass}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="Acme Security"
                  disabled={saving}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Plan</label>
                  <select
                    className={inputClass}
                    value={plan}
                    onChange={(e) => setPlan(e.target.value as CustomerPlan)}
                    disabled={saving}
                  >
                    <option value="free">Free</option>
                    <option value="basic">Basic</option>
                    <option value="pro">Pro</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Plan status</label>
                  <select
                    className={inputClass}
                    value={planStatus}
                    onChange={(e) => setPlanStatus(e.target.value as CustomerPlanStatus)}
                    disabled={saving}
                  >
                    <option value="trial">Trial</option>
                    <option value="active">Active</option>
                    <option value="past_due">Past due</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-mono font-bold text-neutral-400 uppercase tracking-wider">
                    Trial / Plan End Date
                  </label>
                  {editPlanStatus === 'trial' && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => extendEditPaidUntilByDays(7)}
                        className="text-[10px] font-mono px-2 py-0.5 rounded border border-accent/40 text-accent hover:bg-accent/10 cursor-pointer"
                      >
                        +7d
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => extendEditPaidUntilByDays(14)}
                        className="text-[10px] font-mono px-2 py-0.5 rounded border border-accent/40 text-accent hover:bg-accent/10 cursor-pointer"
                      >
                        +14d
                      </button>
                    </div>
                  )}
                </div>
                <input
                  type="date"
                  className={inputClass}
                  value={editPaidUntil}
                  onChange={(e) => setEditPaidUntil(e.target.value)}
                  disabled={saving}
                />
                {editCustomer?.trialReminders && (
                  <div className="mt-2 rounded-lg border border-neutral-800 bg-neutral-950/70 px-3 py-2 text-[11px] font-mono text-neutral-400 flex flex-wrap gap-3">
                    <span>Scheduled: <strong className="text-white">{editCustomer.trialReminders.scheduled.length}</strong></span>
                    <span>Sent: <strong className="text-emerald-400">{editCustomer.trialReminders.sent.length}</strong></span>
                    <span>Cancelled: <strong className="text-neutral-300">{editCustomer.trialReminders.cancelled.length}</strong></span>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="at-btn at-btn-secondary at-btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !name.trim()}
                  className="at-btn at-btn-primary at-btn-sm"
                >
                  {saving ? <Loader2 className="animate-spin" size={14} /> : <Plus size={14} />}
                  Create
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Edit customer modal */}
        {editCustomer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <form
              onSubmit={submitEdit}
              className="w-full max-w-md border border-neutral-800 bg-[#0c0d10] rounded-2xl p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-white">Edit customer</h2>
                <button
                  type="button"
                  onClick={() => setEditCustomer(null)}
                  className="text-neutral-500 hover:text-white"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="text-[11px] text-neutral-500 font-mono">{editCustomer.CustomerID}</p>
              <div>
                <label className={labelClass}>Name</label>
                <input
                  className={inputClass}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  disabled={saving}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Plan</label>
                  <select
                    className={inputClass}
                    value={editPlan}
                    onChange={(e) => setEditPlan(e.target.value as CustomerPlan)}
                    disabled={saving}
                  >
                    <option value="free">Free</option>
                    <option value="basic">Basic</option>
                    <option value="pro">Pro</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Status</label>
                  <select
                    className={inputClass}
                    value={editPlanStatus}
                    onChange={(e) => setEditPlanStatus(e.target.value as CustomerPlanStatus)}
                    disabled={saving}
                  >
                    <option value="trial">Trial</option>
                    <option value="active">Active</option>
                    <option value="past_due">Past due</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-mono font-bold text-neutral-400 uppercase tracking-wider">
                    Trial / Plan End Date
                  </label>
                  {editPlanStatus === 'trial' && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => extendEditPaidUntilByDays(7)}
                        className="text-[10px] font-mono px-2 py-0.5 rounded border border-accent/40 text-accent hover:bg-accent/10 cursor-pointer"
                      >
                        +7d
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => extendEditPaidUntilByDays(14)}
                        className="text-[10px] font-mono px-2 py-0.5 rounded border border-accent/40 text-accent hover:bg-accent/10 cursor-pointer"
                      >
                        +14d
                      </button>
                    </div>
                  )}
                </div>
                <input
                  type="date"
                  className={inputClass}
                  value={editPaidUntil}
                  onChange={(e) => setEditPaidUntil(e.target.value)}
                  disabled={saving}
                />
                {editCustomer?.trialReminders && (
                  <div className="mt-2 rounded-lg border border-neutral-800 bg-neutral-950/70 px-3 py-2 text-[11px] font-mono text-neutral-400 flex flex-wrap gap-3">
                    <span>Scheduled: <strong className="text-white">{editCustomer.trialReminders.scheduled.length}</strong></span>
                    <span>Sent: <strong className="text-emerald-400">{editCustomer.trialReminders.sent.length}</strong></span>
                    <span>Cancelled: <strong className="text-neutral-300">{editCustomer.trialReminders.cancelled.length}</strong></span>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditCustomer(null)}
                  className="at-btn at-btn-secondary at-btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="at-btn at-btn-primary at-btn-sm"
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
