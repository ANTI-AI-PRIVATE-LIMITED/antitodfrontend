import React, { useEffect, useState } from 'react';
import { Calendar, CreditCard, ExternalLink, LogOut, Mail, Monitor, Palette, Shield, User, Users, Loader2, Check, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { authService } from '../../api/services/authService';
import { sessionsService, type AdminSession } from '../../api/services/sessionsService';
import { handleApiError } from '../../api/client';
import { isPublicDemo } from '../../src/utils/demoMode';
import { normalizeOnboardingCall } from '../../src/utils/onboardingCall';
import {
  billingService,
  type BillingPlanCard,
  type BillingUsageResponse,
} from '../../api/services/billingService';
import { AccessControlView } from './AccessControlView';
import type { AppSettings, AppTheme } from '../../types';
import { formatInr, planPriceInr } from '../../src/data/planTiering';

type Tab = 'account' | 'team' | 'plan' | 'appearance';

const THEMES: { id: AppTheme; label: string; color: string; desc: string }[] = [
  { id: 'CYBER', label: 'Cyberpunk', color: '#f72585', desc: 'Neon Magenta & Cyan' },
  { id: 'NORDIC', label: 'Nordic (Ice)', color: '#38bdf8', desc: 'Arctic Frost Sky' },
  { id: 'EMBER', label: 'Ember (Heat)', color: '#f97316', desc: 'Molten Flame Orange' },
  { id: 'SENTINEL', label: 'Sentinel (Holo)', color: '#00f5d4', desc: 'Teal & Electric Holo' },
  { id: 'FORTRESS', label: 'Fortress (Void)', color: '#a855f7', desc: 'Stealth Violet & Purple' },
  { id: 'DARK', label: 'Midnight', color: '#ef4444', desc: 'Classic Crimson Red' },
  { id: 'LIGHT', label: 'Corporate', color: '#2563eb', desc: 'Corporate Blue' },
  { id: 'TERMINAL', label: 'Hacker', color: '#22c55e', desc: 'Matrix Phosphor Green' },
];

interface SettingsViewProps {
  settings?: AppSettings;
  onUpdateSettings?: (s: AppSettings) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onUpdateSettings }) => {
  const { admin, account, groups, can, canAny, removeToken, refreshPermissions } = useAuth();
  const demoMode = isPublicDemo();
  const [tab, setTab] = useState<Tab>('account');
  const [resetState, setResetState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [usage, setUsage] = useState<BillingUsageResponse | null>(null);
  const [plans, setPlans] = useState<BillingPlanCard[]>([]);
  const [planLoading, setPlanLoading] = useState(false);

  const canTeam = canAny(['rbac.users.manage', 'rbac.users.view', 'rbac.groups.manage', 'rbac.groups.view']);
  const isCustomer = Boolean(admin?.CustomerID || account?.CustomerID);
  const canEditOrganization = !demoMode && isCustomer && can('rbac.users.manage');

  const [displayName, setDisplayName] = useState(admin?.DisplayName ?? '');
  const [accountName, setAccountName] = useState(account?.Name ?? '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setDisplayName(admin?.DisplayName ?? '');
  }, [admin?.DisplayName]);

  useEffect(() => {
    setAccountName(account?.Name ?? '');
  }, [account?.Name]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (demoMode) return;
    const trimmedDisplay = displayName.trim();
    const trimmedOrg = accountName.trim();
    if (trimmedDisplay.length > 100) {
      setProfileMsg({ ok: false, text: 'Display name must be at most 100 characters.' });
      return;
    }
    if (canEditOrganization && (trimmedOrg.length < 2 || trimmedOrg.length > 100)) {
      setProfileMsg({ ok: false, text: 'Organization name must be 2 to 100 characters.' });
      return;
    }
    setProfileSaving(true);
    setProfileMsg(null);
    try {
      const payload: { DisplayName?: string | null; AccountName?: string } = {
        DisplayName: trimmedDisplay || null,
      };
      if (canEditOrganization) {
        payload.AccountName = trimmedOrg;
      }
      const res = await authService.updateProfile(payload);
      await refreshPermissions();
      setProfileMsg({ ok: true, text: res.message || 'Account details updated.' });
    } catch (err: any) {
      setProfileMsg({ ok: false, text: handleApiError(err) });
    } finally {
      setProfileSaving(false);
    }
  };

  useEffect(() => {
    if (tab !== 'plan' || usage) return;
    let on = true;
    setPlanLoading(true);
    Promise.allSettled([billingService.getUsage(), billingService.getPlans()]).then(([u, p]) => {
      if (!on) return;
      if (u.status === 'fulfilled') setUsage(u.value);
      if (p.status === 'fulfilled') setPlans(p.value.plans || []);
      setPlanLoading(false);
    });
    return () => {
      on = false;
    };
  }, [tab, usage]);

  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pwSaving, setPwSaving] = useState(false);
  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (demoMode) return;
    if (pwNew !== pwConfirm) {
      setPwMsg({ ok: false, text: 'New passwords do not match.' });
      return;
    }
    setPwSaving(true);
    setPwMsg(null);
    try {
      const r = await authService.changePassword(pwCurrent, pwNew);
      setPwMsg({ ok: true, text: r.message || 'Password changed.' });
      setPwCurrent('');
      setPwNew('');
      setPwConfirm('');
    } catch (err: any) {
      setPwMsg({ ok: false, text: handleApiError(err) || 'Could not change the password.' });
    } finally {
      setPwSaving(false);
    }
  };

  const sendReset = async () => {
    if (demoMode || !admin?.AdminEmail) return;
    setResetState('sending');
    try {
      await authService.forgotPassword(admin.AdminEmail);
      setResetState('sent');
    } catch {
      setResetState('error');
    }
  };

  const [sessions, setSessions] = useState<AdminSession[] | null>(null);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsErr, setSessionsErr] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [pendingRevokeId, setPendingRevokeId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [pendingRevokeOthers, setPendingRevokeOthers] = useState(false);

  const loadSessions = async () => {
    if (demoMode) return;
    setSessionsLoading(true);
    setSessionsErr(null);
    try {
      const res = await sessionsService.listSessions();
      setSessions(res.sessions);
    } catch (err: any) {
      setSessionsErr(handleApiError(err) || 'Could not load active sessions.');
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'account' && sessions === null && !demoMode) {
      loadSessions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const confirmRevoke = async (sessionId: string) => {
    setRevokingId(sessionId);
    setPendingRevokeId(null);
    try {
      await sessionsService.revokeSession(sessionId);
      setSessions((prev) => prev?.filter((s) => s.sessionId !== sessionId) ?? prev);
    } catch (err: any) {
      setSessionsErr(handleApiError(err) || 'Could not revoke that session.');
    } finally {
      setRevokingId(null);
    }
  };

  const confirmRevokeOthers = async () => {
    setRevokingOthers(true);
    setPendingRevokeOthers(false);
    try {
      await sessionsService.revokeOtherSessions();
      setSessions((prev) => prev?.filter((s) => s.isCurrent) ?? prev);
    } catch (err: any) {
      setSessionsErr(handleApiError(err) || 'Could not sign out other sessions.');
    } finally {
      setRevokingOthers(false);
    }
  };

  const formatRelativeTime = (iso: string | null) => {
    if (!iso) return 'Unknown';
    const ms = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(ms)) return 'Unknown';
    if (ms < 60_000) return 'Just now';
    if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ago`;
    if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)}h ago`;
    return `${Math.floor(ms / 86_400_000)}d ago`;
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode; show: boolean }[] = [
    { id: 'account', label: 'Account', icon: <User size={14} />, show: true },
    { id: 'team', label: 'Team & Access', icon: <Users size={14} />, show: canTeam },
    { id: 'plan', label: 'Plan & Usage', icon: <CreditCard size={14} />, show: true },
    { id: 'appearance', label: 'Appearance', icon: <Palette size={14} />, show: !!settings && !!onUpdateSettings },
  ];

  const usageRow = (label: string, r?: { used: number; limit: number }) =>
    r ? (
      <div className="flex justify-between py-2 border-b border-neutral-800 text-sm">
        <span className="text-neutral-400">{label}</span>
        <span className="text-white font-semibold">
          {r.used} / {r.limit >= 9999 ? 'Unlimited' : r.limit}
        </span>
      </div>
    ) : null;

  return (
    <div className="flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar">
      <div className="w-full p-4 sm:p-6 pb-12 max-w-5xl mx-auto text-white">
        <h1 className="text-xl sm:text-2xl font-bold mb-1">Settings</h1>
      <p className="text-xs sm:text-sm text-neutral-400 mb-4 sm:mb-6">Manage your profile, access, subscription and appearance.</p>

      <div className="settings-sections" role="group" aria-label="Settings sections">
        {tabs
          .filter((t) => t.show)
          .map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors ${
                tab === t.id
                  ? 'border-[var(--theme-accent,#ef4444)] text-white'
                  : 'border-transparent text-neutral-500 hover:text-neutral-300'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
      </div>

      {tab === 'account' && (
        <div className="space-y-4 max-w-xl">
          <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
            <div className="flex items-center gap-2 text-xs uppercase font-bold text-neutral-500 mb-3">
              <Mail size={13} /> Profile
            </div>
            <div className="flex justify-between py-2 border-b border-neutral-800 text-sm">
              <span className="text-neutral-400">Email</span>
              <span>{admin?.AdminEmail ?? '-'}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-neutral-800 text-sm">
              <span className="text-neutral-400">Account type</span>
              <span>{admin?.CustomerID ? 'Customer' : 'Platform'}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-neutral-800 text-sm mb-4">
              <span className="text-neutral-400">Roles</span>
              <span>{groups?.length ? groups.map((g) => g.GroupName || g.Name).filter(Boolean).join(', ') : '-'}</span>
            </div>

            <form onSubmit={saveProfile} className="grid gap-3 max-w-sm">
              <div>
                <label htmlFor="settings-display-name" className="block text-xs text-neutral-400 mb-1">
                  Display name
                </label>
                <input
                  id="settings-display-name"
                  type="text"
                  maxLength={100}
                  disabled={demoMode || profileSaving}
                  placeholder="Enter your display name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="at-input w-full px-3 py-2"
                />
              </div>

              {isCustomer && (
                <div>
                  <label htmlFor="settings-account-name" className="block text-xs text-neutral-400 mb-1">
                    Organization name
                  </label>
                  <input
                    id="settings-account-name"
                    type="text"
                    minLength={2}
                    maxLength={100}
                    disabled={!canEditOrganization || profileSaving}
                    placeholder="Organization name"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    className="at-input w-full px-3 py-2"
                  />
                  {!canEditOrganization && !demoMode && (
                    <p className="text-[11px] text-neutral-500 mt-1">
                      Only organization administrators can rename the organization.
                    </p>
                  )}
                </div>
              )}

              {demoMode && (
                <p className="text-xs text-amber-400">Profile updates are disabled in read-only demo mode.</p>
              )}

              <button
                type="submit"
                disabled={demoMode || profileSaving}
                className="at-btn at-btn-primary at-btn-sm justify-self-start"
              >
                {profileSaving ? <Loader2 size={13} className="animate-spin" /> : null} Save account details
              </button>
              {profileMsg && (
                <p className={`text-xs ${profileMsg.ok ? 'text-green-400' : 'text-red-400'}`}>{profileMsg.text}</p>
              )}
            </form>
          </div>

          <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
            <div className="flex items-center gap-2 text-xs uppercase font-bold text-neutral-500 mb-3">
              <Shield size={13} /> Security
            </div>
            <p className="text-sm text-neutral-400 mb-3">
              Sign-in uses your password plus an emailed one-time code.
            </p>
            <p className="text-xs text-neutral-500 mb-3">
              Passwords require at least 10 characters with both letters and numbers. Changing your password signs out other active sessions.
            </p>
            <form onSubmit={changePassword} className="grid gap-2 mb-4 max-w-sm">
              <input type="password" autoComplete="current-password" required placeholder="Current password"
                aria-label="Current password" value={pwCurrent} onChange={(e) => setPwCurrent(e.target.value)}
                disabled={demoMode || pwSaving}
                className="at-input px-3 py-2" />
              <input type="password" autoComplete="new-password" required placeholder="New password"
                aria-label="New password" value={pwNew} onChange={(e) => setPwNew(e.target.value)}
                disabled={demoMode || pwSaving}
                className="at-input px-3 py-2" />
              <input type="password" autoComplete="new-password" required placeholder="Confirm new password"
                aria-label="Confirm new password" value={pwConfirm} onChange={(e) => setPwConfirm(e.target.value)}
                disabled={demoMode || pwSaving}
                className="at-input px-3 py-2" />
              <button type="submit" disabled={demoMode || pwSaving} className="at-btn at-btn-primary at-btn-sm justify-self-start">
                {pwSaving ? <Loader2 size={13} className="animate-spin" /> : null} Change password
              </button>
              {pwMsg && <p className={`text-xs ${pwMsg.ok ? 'text-green-400' : 'text-red-400'}`}>{pwMsg.text}</p>}
            </form>
            <p className="text-sm text-neutral-400 mb-3">Forgot your current password? We can email you a reset link.</p>
            <button
              type="button"
              disabled={demoMode || resetState === 'sending' || resetState === 'sent'}
              onClick={sendReset}
              className="at-btn at-btn-secondary at-btn-sm"
            >
              {resetState === 'sending' ? <Loader2 size={13} className="animate-spin" /> : null}
              {resetState === 'sent' ? 'Reset link sent' : 'Email me a password reset link'}
            </button>
            {resetState === 'error' && <p className="text-xs text-red-400 mt-2">Could not send the email. Try again later.</p>}
          </div>

          {!demoMode && (
            <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-xs uppercase font-bold text-neutral-500">
                  <Monitor size={13} /> Active Sessions
                </div>
                {sessions && sessions.length > 1 && (
                  pendingRevokeOthers ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-neutral-400">Sign out every other device?</span>
                      <button
                        type="button"
                        onClick={confirmRevokeOthers}
                        disabled={revokingOthers}
                        className="at-btn at-btn-secondary at-btn-sm text-red-400 hover:text-red-300 border-red-500/40"
                      >
                        {revokingOthers ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Confirm
                      </button>
                      <button type="button" onClick={() => setPendingRevokeOthers(false)} className="at-btn at-btn-secondary at-btn-sm">
                        <X size={12} /> Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPendingRevokeOthers(true)}
                      className="at-btn at-btn-secondary at-btn-sm"
                    >
                      Sign out other devices
                    </button>
                  )
                )}
              </div>
              <p className="text-xs text-neutral-500 mb-3">
                Devices currently signed into your account. If you don't recognize one, revoke it.
              </p>

              {sessionsLoading && sessions === null && <Loader2 size={16} className="animate-spin text-neutral-500" />}
              {sessionsErr && <p className="text-xs text-red-400 mb-2">{sessionsErr}</p>}

              {sessions && sessions.length === 0 && !sessionsLoading && (
                <p className="text-sm text-neutral-500">No active sessions found.</p>
              )}

              <div className="space-y-2">
                {sessions?.map((s) => (
                  <div
                    key={s.sessionId}
                    className="flex items-center justify-between gap-3 rounded border border-neutral-800 bg-neutral-950 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm text-white">
                        <span className="truncate">{s.device}</span>
                        {s.isCurrent && (
                          <span className="shrink-0 text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-green-900/40 text-green-400">
                            This device
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-neutral-500 truncate">
                        {s.ipAddress || 'Unknown IP'} · Active {formatRelativeTime(s.lastActiveAt)}
                      </div>
                    </div>
                    {!s.isCurrent && (
                      pendingRevokeId === s.sessionId ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => confirmRevoke(s.sessionId)}
                            disabled={revokingId === s.sessionId}
                            className="at-btn at-btn-secondary at-btn-sm text-red-400 hover:text-red-300 border-red-500/40"
                          >
                            {revokingId === s.sessionId ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Revoke
                          </button>
                          <button type="button" onClick={() => setPendingRevokeId(null)} className="at-btn at-btn-secondary at-btn-sm">
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingRevokeId(s.sessionId)}
                          className="at-btn at-btn-secondary at-btn-sm shrink-0"
                        >
                          Revoke
                        </button>
                      )
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <button type="button" onClick={removeToken} className="at-btn at-btn-secondary at-btn-sm">
            <LogOut size={13} /> Sign out
          </button>
        </div>
      )}

      {tab === 'team' && canTeam && <AccessControlView embedded />}

      {tab === 'plan' && (
        <div className="space-y-4 max-w-3xl">
          {planLoading && <Loader2 className="animate-spin" size={18} />}
          {usage?.platform && <p className="text-sm text-neutral-400">Platform accounts are not subject to a plan.</p>}
          {usage && !usage.platform && (
            <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-4">
              <div className="flex justify-between items-center mb-3">
                <div className="text-lg font-bold">{usage.plan?.label ?? 'Plan'}</div>
                <span className="text-xs uppercase px-2 py-1 rounded bg-neutral-800 text-neutral-300">
                  {usage.plan?.status ?? 'active'}
                </span>
              </div>
              {usageRow('Honeypots', usage.usage?.honeypots ?? usage.usage?.servers)}
              {usageRow('Users', usage.usage?.users)}
              {usage.retentionDays != null && (
                <div className="flex justify-between py-2 text-sm">
                  <span className="text-neutral-400">Data retention</span>
                  <span className="text-white font-semibold">{usage.retentionDays} days</span>
                </div>
              )}
              {(() => {
                const meeting = normalizeOnboardingCall(usage.onboardingCall);
                if (!meeting.visible) return null;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 py-2 border-t border-neutral-800 text-sm">
                    <span className="text-neutral-400 flex items-center gap-1.5">
                      <Calendar size={13} /> Onboarding call
                    </span>
                    <div className="flex items-center gap-3">
                      <span
                        className={
                          meeting.status === 'scheduled'
                            ? 'text-emerald-300 font-semibold'
                            : meeting.status === 'cancelled'
                              ? 'text-amber-300 font-semibold'
                              : 'text-neutral-300'
                        }
                      >
                        {meeting.status === 'scheduled'
                          ? meeting.formattedTime || 'Scheduled'
                          : meeting.status === 'cancelled'
                            ? 'Cancelled'
                            : 'Not booked'}
                      </span>
                      {meeting.status === 'scheduled' && meeting.joinHref ? (
                        <div className="flex items-center gap-2.5">
                          <a
                            href={meeting.joinHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-mono text-accent hover:underline"
                          >
                            Join <ExternalLink size={11} />
                          </a>
                          {meeting.bookHref && (
                            <a
                              href={meeting.bookHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-mono text-neutral-400 hover:text-white hover:underline"
                            >
                              Reschedule
                            </a>
                          )}
                        </div>
                      ) : meeting.bookHref ? (
                        <a
                          href={meeting.bookHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-mono text-accent hover:underline"
                        >
                          {meeting.status === 'cancelled' ? 'Rebook' : 'Schedule'} <ExternalLink size={11} />
                        </a>
                      ) : null}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
          {plans.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {plans.map((p) => {
                const current = p.current || p.id === usage?.plan?.id;
                return (
                  <div
                    key={p.id}
                    className={`rounded-lg border p-4 ${current ? 'border-accent' : 'border-neutral-800'} bg-neutral-900`}
                  >
                    <div className="flex justify-between items-center">
                      <strong>{p.label}</strong>
                      {current && <Check size={14} className="text-accent" />}
                    </div>
                    <div className="text-2xl font-bold my-2">
                      {planPriceInr(p) === null ? (
                        'Contact Sales'
                      ) : (
                        <>
                          {formatInr(planPriceInr(p)!)}
                          <span className="text-xs text-neutral-500">{p.id === 'free' ? '' : '/mo'}</span>
                        </>
                      )}
                    </div>
                    <ul className="text-xs text-neutral-400 space-y-1">
                      {p.contactSales ? (
                        <li>Custom limits, STIX / PDF / TAXII, SOC connectors</li>
                      ) : (
                        <>
                          <li>{(p.maxServers ?? 0) >= 9999 ? 'Unlimited' : p.maxServers} honeypots</li>
                          <li>{(p.maxUsers ?? 0) >= 9999 ? 'Unlimited' : p.maxUsers} users</li>
                          <li>{p.retentionDays}-day retention</li>
                          <li>Exports: {(p.exportFormats ?? []).join(', ')}</li>
                        </>
                      )}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
          <p className="text-xs text-neutral-500">To change your plan, contact your ANTI AI account manager.</p>
        </div>
      )}

      {tab === 'appearance' && settings && onUpdateSettings && (
        <div className="space-y-4 max-w-3xl">
          <p className="text-xs text-neutral-400">
            Select an interface accent palette. Changes apply instantly across the entire platform.
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {THEMES.map((t) => {
              const isSelected = settings.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onUpdateSettings({ ...settings, theme: t.id })}
                  className={`group relative rounded-xl border p-4 text-left transition-all duration-150 flex flex-col justify-between ${
                    isSelected
                      ? 'border-[var(--theme-accent)] bg-neutral-900/90 shadow-lg shadow-[var(--theme-accent-muted)] ring-1 ring-[var(--theme-accent)]'
                      : 'border-neutral-800 bg-neutral-900/40 text-neutral-400 hover:border-neutral-700 hover:bg-neutral-900 hover:text-neutral-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3 w-full">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3.5 h-3.5 rounded-full shadow-sm flex-shrink-0"
                        style={{ backgroundColor: t.color, boxShadow: `0 0 10px ${t.color}` }}
                      />
                      <span className={`text-sm font-semibold ${isSelected ? 'text-[var(--ui-accent-text)]' : 'text-neutral-300'}`}>
                        {t.label}
                      </span>
                    </div>
                    {isSelected && (
                      <Check size={14} className="text-[var(--ui-accent-text)]" />
                    )}
                  </div>
                  <span className="text-[11px] text-neutral-500 group-hover:text-neutral-400">
                    {t.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      </div>
    </div>
  );
};

export default SettingsView;
