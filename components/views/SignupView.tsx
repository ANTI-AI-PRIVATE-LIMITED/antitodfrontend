import { AuthLayout } from './AuthLayout';
import React, { useState } from 'react';
import {
  Lock,
  Mail,
  Building,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  RotateCcw,
} from 'lucide-react';
import { authService } from '../../api/services';
import { handleApiError } from '../../api/client';
import { PLAN_TIERS, FREE_PLAN_DAYS, formatInr } from '../../src/data/planTiering';
import { trackCampaignPageview, trackCampaignSignup } from '../../api/services/campaignTracking';

interface SignupViewProps {
  onNavigateToLogin?: () => void;
}

export const SignupView: React.FC<SignupViewProps> = ({ onNavigateToLogin }) => {
  const [accountName, setAccountName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [plan, setPlan] = useState<'free' | 'basic'>(() => {
    try {
      return new URLSearchParams(window.location.search).get('plan') === 'basic' ? 'basic' : 'free';
    } catch {
      return 'free';
    }
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isExistingAccountConflict, setIsExistingAccountConflict] = useState(false);
  const [isPendingVerificationConflict, setIsPendingVerificationConflict] = useState(false);

  // Unverified confirmation state after signup
  const [isSuccessUnverified, setIsSuccessUnverified] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendStatus, setResendStatus] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Live password validation criteria (Task 100)
  const passwordCriteria = {
    length: password.length >= 12,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSymbol: /[^A-Za-z0-9]/.test(password),
  };

  const isPasswordValid = Object.values(passwordCriteria).every(Boolean);

  // Idempotent per tab session — safe whether this page was reached directly or via the beta landing page.
  React.useEffect(() => {
    trackCampaignPageview();
  }, []);

  const handleResendVerification = async () => {
    if (!email.trim() || resendCooldown > 0) return;
    setIsResending(true);
    setResendStatus(null);
    try {
      const res = await authService.resendVerification(email.trim());
      setResendStatus(res.message || 'Verification email sent. Please check your inbox.');
      setResendCooldown(60);
    } catch (err) {
      setResendStatus(handleApiError(err));
    } finally {
      setIsResending(false);
    }
  };

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPasswordValid) {
      setError(
        'Password does not meet requirements: at least 12 characters with upper case, lower case, number and symbol.'
      );
      return;
    }

    setError(null);
    setIsExistingAccountConflict(false);
    setIsPendingVerificationConflict(false);
    setResendStatus(null);
    setIsLoading(true);

    try {
      await authService.signup({
        AccountName: accountName.trim(),
        AdminEmail: email.trim(),
        AdminPassword: password,
        PlanChoice: plan,
      });

      // Show the unverified email state on successful registration
      setIsSuccessUnverified(true);
      // Flags this browser so the guided walkthrough auto-starts on the very next
      // login (the one right after verifying), and never again on a later, regular
      // login. Consumed and cleared by ProductTour once shown/dismissed.
      try {
        localStorage.setItem('at_tour_pending_signup', '1');
      } catch {
        /* ignore storage access errors */
      }
      trackCampaignSignup();
    } catch (err) {
      const response = (err as { response?: { status?: number; data?: { code?: string; pendingVerification?: boolean } } })
        ?.response;
      const isConflict =
        response?.status === 409 || response?.data?.code === 'EMAIL_ALREADY_EXISTS';
      setIsExistingAccountConflict(isConflict);
      setIsPendingVerificationConflict(Boolean(isConflict && response?.data?.pendingVerification));
      const errorMessage = handleApiError(err);
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const goToLogin = () => {
    if (onNavigateToLogin) {
      onNavigateToLogin();
    } else {
      window.location.href = '/login';
    }
  };

  return (
    <AuthLayout signup>
          {isSuccessUnverified ? (
            /* Confirm your email first screen state (Task 100) */
            <div className="space-y-6 text-center animate-fade-in font-mono">
              <div className="w-16 h-16 mx-auto bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-center text-amber-400">
                <Mail className="w-8 h-8 animate-pulse" />
              </div>

              <div className="space-y-2">
                <h2 className="text-xl font-bold text-white font-cyber tracking-wide">
                  Confirm your email first
                </h2>
                <p className="text-xs text-neutral-400">
                  Account created successfully! We sent a confirmation link to:
                </p>
                <p className="text-xs font-bold text-amber-400 bg-neutral-900/90 p-2.5 rounded-lg border border-neutral-800 break-all select-all">
                  {email}
                </p>
                <p className="text-[11px] text-neutral-500 pt-1">
                  Please verify your address before logging in to access live honeypot telemetry.
                </p>
              </div>

              {resendStatus && (
                <div
                  className={`p-3 rounded-lg text-xs border ${resendStatus.toLowerCase().includes('sent')
                    ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                    : 'bg-red-950/40 border-red-500/40 text-red-300'
                    }`}
                >
                  {resendStatus}
                </div>
              )}

              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={isResending || resendCooldown > 0}
                  className="w-full bg-neutral-900 hover:bg-neutral-800 disabled:opacity-50 text-white text-xs font-bold py-3 px-4 rounded-lg border border-neutral-700 transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:cursor-not-allowed"
                >
                  {isResending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                      <span>Dispatching verification link...</span>
                    </>
                  ) : resendCooldown > 0 ? (
                    <span>Resend available in {resendCooldown}s</span>
                  ) : (
                    <>
                      <RotateCcw className="w-4 h-4 text-amber-400" />
                      <span>Resend verification email</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={goToLogin}
                  className="w-full bg-accent hover:bg-accent/90 text-white text-xs font-bold py-3 px-4 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-lg shadow-accent/20 cursor-pointer"
                >
                  <span>Proceed to Sign In →</span>
                </button>
              </div>
            </div>
          ) : (
            /* Signup registration form */
            <form aria-busy={isLoading} onSubmit={handleSubmit} className="space-y-4">
              <div><h1>Create your account</h1>
                <p className="intro">Set up your team’s Antitode workspace.</p></div>
              {error && (
                <div
                  role="alert"
                  className="p-3 bg-red-900/20 border border-red-500/50 rounded-lg flex items-start gap-2.5 animate-shake font-mono text-xs text-red-200"
                >
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div className="space-y-2 flex-1">
                    <p>{error}</p>
                    {isExistingAccountConflict && (
                      <div className="flex flex-wrap items-center gap-3 pt-0.5">
                        <button
                          type="button"
                          onClick={goToLogin}
                          className="text-red-300 hover:text-white font-bold underline cursor-pointer"
                        >
                          Sign in instead →
                        </button>
                        {isPendingVerificationConflict && (
                          <button
                            type="button"
                            onClick={handleResendVerification}
                            disabled={isResending || resendCooldown > 0}
                            className="text-amber-300 hover:text-amber-200 font-bold underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isResending
                              ? 'Sending link...'
                              : resendCooldown > 0
                                ? `Resend in ${resendCooldown}s`
                                : 'Resend verification email'}
                          </button>
                        )}
                      </div>
                    )}
                    {isPendingVerificationConflict && resendStatus && (
                      <p className="text-[11px] text-amber-200/90">{resendStatus}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Organization name */}
              <div className="space-y-1.5">
                <label htmlFor="org" className="block text-xs font-bold text-neutral-300 uppercase tracking-wider font-mono">
                  Organization
                </label>
                <div className="relative group">
                  <Building className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 group-focus-within:text-accent transition-colors pointer-events-none" />
                  <input id="org" autoComplete="organization"
                    type="text"
                    required
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Company or team name"
                    disabled={isLoading}
                    className="w-full bg-neutral-950/80 border border-neutral-700/80 hover:border-neutral-600 focus:border-accent focus:ring-1 focus:ring-accent/30 rounded-lg pl-10 pr-4 py-2.5 text-white placeholder-neutral-500 font-mono text-xs focus:outline-none transition-all disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Admin Email */}
              <div className="space-y-1.5">
                <label htmlFor="email" className="block text-xs font-bold text-neutral-300 uppercase tracking-wider font-mono">
                  Admin email
                </label>
                <div className="relative group">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 group-focus-within:text-accent transition-colors pointer-events-none" />
                  <input id="email" autoComplete="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (isExistingAccountConflict) {
                        setError(null);
                        setIsExistingAccountConflict(false);
                        setIsPendingVerificationConflict(false);
                        setResendStatus(null);
                      }
                    }}
                    placeholder="admin@company.com"
                    disabled={isLoading}
                    className="w-full bg-neutral-950/80 border border-neutral-700/80 hover:border-neutral-600 focus:border-accent focus:ring-1 focus:ring-accent/30 rounded-lg pl-10 pr-4 py-2.5 text-white placeholder-neutral-500 font-mono text-xs focus:outline-none transition-all disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Password with live rule verification */}
              <div className="space-y-1.5">
                <label htmlFor="password" className="block text-xs font-bold text-neutral-300 uppercase tracking-wider font-mono">
                  Password
                </label>
                <div className="relative group">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 group-focus-within:text-accent transition-colors pointer-events-none" />
                  <input id="password" autoComplete="new-password" aria-describedby="password-requirements"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a password"
                    disabled={isLoading}
                    className="w-full bg-neutral-950/80 border border-neutral-700/80 hover:border-neutral-600 focus:border-accent focus:ring-1 focus:ring-accent/30 rounded-lg pl-10 pr-10 py-2.5 text-white placeholder-neutral-500 font-mono text-xs focus:outline-none transition-all disabled:opacity-50"
                  />
                  <button
                    type="button"
                    aria-pressed={showPassword} aria-label="Show password"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white transition-colors cursor-pointer p-1"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                <div className="password-progress" role="status">
                  <progress aria-label="Password requirements met" max={5} value={Object.values(passwordCriteria).filter(Boolean).length} />
                  {Object.values(passwordCriteria).filter(Boolean).length} of 5 met
                </div>
                <ul id="password-requirements" className="requirements">
                  {([['length','12+ characters'],['hasUpper','Uppercase'],['hasLower','Lowercase'],['hasNumber','Number'],['hasSymbol','Symbol']] as const).map(([key,label]) =>
                    <li key={key} data-met={passwordCriteria[key]}>{passwordCriteria[key] ? '✓' : '○'} {label}</li>)}
                </ul>
              </div>
              {/* Initial subscription tier */}
              <div className="space-y-1.5 pt-0.5">
                <span id="signup-plan-label" className="block text-xs font-bold text-neutral-300 uppercase tracking-wider font-mono">
                  Choose a plan
                </span>
                <div className="tiers" role="group" aria-labelledby="signup-plan-label">
                  <button type="button" onClick={() => setPlan('free')} aria-pressed={plan === 'free'}>
                    <strong>Free</strong>No card needed<br/>1 honeypot · 1,000 events/month · CSV export
                  </button>
                  <button type="button" onClick={() => setPlan('basic')} aria-pressed={plan === 'basic'}>
                    <strong>Basic trial</strong>14 days, then {formatInr(PLAN_TIERS.basic.priceMonthly)}/mo<br/>15 honeypots · 1 seat · CSV export
                  </button>
                </div>
                {plan === 'free' && (
                  <p className="text-[10px] font-mono text-neutral-500 leading-snug">
                    Free keeps {FREE_PLAN_DAYS} days of logs. Older events are deleted and cannot be recovered by upgrading.
                  </p>
                )}
              </div>

              {/* Submit button */}
              <button
                type="submit"
                disabled={isLoading || !isPasswordValid || !email || !accountName}
                className="w-full mt-2 bg-accent hover:bg-accent/90 text-white font-bold py-3 px-6 rounded-lg transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-accent/25 hover:shadow-accent/40 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-accent font-mono text-xs cursor-pointer active:scale-[0.99]"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Creating account...</span>
                  </>
                ) : (
                  <>

                    <span>Create account →</span>
                  </>
                )}
              </button>

              <p className="text-center text-xs text-neutral-500">
                By creating an account you agree to the{' '}
                <a href="/terms" target="_blank" rel="noopener" className="underline hover:text-neutral-300">Terms of Service</a>{' '}
                and{' '}
                <a href="/privacy" target="_blank" rel="noopener" className="underline hover:text-neutral-300">Privacy Policy</a>.
              </p>


              {/* Already have an account link */}
              <div className="switch">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={goToLogin}
                  className="text-accent hover:opacity-80 font-bold hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </div>
            </form>
          )}
    </AuthLayout>
  );
};
export default SignupView;
