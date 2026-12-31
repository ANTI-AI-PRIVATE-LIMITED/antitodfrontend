import { AuthLayout } from './AuthLayout';
import React, { useState, useEffect } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { authService } from "../../api/services";
import { handleApiError } from "../../api/client";
import {
  Lock,
  Mail,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  KeyRound,
  RotateCcw,
  X,
} from "lucide-react";
import { isPublicDemo, enterDemoMode } from "../../src/utils/demoMode";

interface LoginViewProps {
  onNavigateToSignup?: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onNavigateToSignup }) => {
  const { saveToken, isAuthenticated } = useAuth();
  const [step, setStep] = useState<"password" | "otp">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [adminId, setAdminId] = useState<string | null>(null);
  const [capsLock, setCapsLock] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [expiresAt, setExpiresAt] = useState(0);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [cursor, setCursor] = useState(0);
  const otpInput = React.useRef<HTMLInputElement>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [isForgotLoading, setIsForgotLoading] = useState(false);

  // Unverified email screen state (Task 100)
  const [isEmailUnverified, setIsEmailUnverified] = useState(false);
  const [isResendingVerification, setIsResendingVerification] = useState(false);
  const [verificationStatus, setVerificationStatus] = useState<string | null>(null);
  const [verificationCooldown, setVerificationCooldown] = useState(0);

  const isAccountLocked = error?.toLowerCase().includes("locked");

  const handleForgotPassword = async (emailToReset?: string) => {
    const targetEmail = (emailToReset || forgotEmail || email).trim();
    if (!targetEmail) {
      setForgotMessage("Please provide your admin email address.");
      return;
    }
    setIsForgotLoading(true);
    setForgotMessage(null);
    try {
      await authService.forgotPassword(targetEmail);
      setForgotMessage(
        "If the account exists, password reset instructions have been sent to your email. Please follow the email link to unlock your account and reset your credentials. (Wait at least 1 minute before requesting another email)."
      );
    } catch (err) {
      setForgotMessage(handleApiError(err));
    } finally {
      setIsForgotLoading(false);
    }
  };

  // Cooldown timer for resend verification
  useEffect(() => {
    if (verificationCooldown <= 0) return;
    const interval = setInterval(() => {
      setVerificationCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [verificationCooldown]);

  const handleResendVerification = async () => {
    const target = email.trim();
    if (!target || verificationCooldown > 0) return;
    setIsResendingVerification(true);
    setVerificationStatus(null);
    try {
      const res = await authService.resendVerification(target);
      setVerificationStatus(res.message || "Verification email sent. Please check your inbox.");
      setVerificationCooldown(60);
    } catch (err) {
      setVerificationStatus(handleApiError(err));
    } finally {
      setIsResendingVerification(false);
    }
  };

  // Redirect if already authenticated, or auto-launch demo if requested
  useEffect(() => {
    if (isAuthenticated) {
      window.location.href = "/";
    } else if (isPublicDemo()) {
      enterDemoMode();
    }
  }, [isAuthenticated]);

  const startChallenge = (id: string, seconds = 300) => {
    setAdminId(id);
    setOtp("");
    setCursor(0);
    setTimeLeft(seconds);
    setExpiresAt(Date.now() + seconds * 1000);
    setStep("otp");
  };

  useEffect(() => {
    if (step !== "otp") return;
    const tick = () => setTimeLeft(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [step, expiresAt]);

  useEffect(() => {
    if (step === "otp" && !isLoading && !resending) otpInput.current?.focus();
  }, [step, isLoading, resending]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const response = await authService.login({
        AdminEmail: email,
        AdminPassword: password,
      });

      if ("mfaRequired" in response && response.mfaRequired) {
        setResent(false);
        startChallenge(response.AdminID, response.otpExpiresInSeconds);
      } else if ("token" in response && response.token) {
        saveToken(response.token, {
          expiresAt: response.expiresAt,
          admin: response.admin,
          account: response.account,
          groups: response.groups,
          permissions: response.permissions,
        });
        setTimeout(() => {
          window.location.href = "/";
        }, 300);
      }
    } catch (err: any) {
      const status = err?.response?.status;
      const code = err?.response?.data?.code;
      const dataMessage = err?.response?.data?.message || err?.response?.data?.error;
      const isUnverified =
        status === 403 &&
        (code === "EMAIL_NOT_VERIFIED" ||
          (typeof dataMessage === "string" && dataMessage.toLowerCase().includes("email not verified")));

      if (isUnverified) {
        setIsEmailUnverified(true);
        setError(null);
        return;
      }

      const errorMessage = handleApiError(err);
      setError(errorMessage);
      console.error("[Login] Password error:", errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || resending || otp.length !== 6) return;
    if (Date.now() >= expiresAt) {
      setTimeLeft(0);
      return;
    }
    setResent(false);
    if (!adminId) {
      setError("Session expired. Please log in again.");
      setStep("password");
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      const response = await authService.verifyOtp({
        AdminID: adminId,
        AdminEmail: email,
        OtpCode: otp.trim(),
      });

      saveToken(response.token, {
        expiresAt: response.expiresAt,
        admin: response.admin,
        account: response.account,
        groups: response.groups,
        permissions: response.permissions,
      });

      // Redirect to main app
      setTimeout(() => {
        window.location.href = "/";
      }, 300);
    } catch (err: any) {
      const status = err?.response?.status;
      const code = err?.response?.data?.code;
      const dataMessage = err?.response?.data?.message || err?.response?.data?.error;
      const isRateLimitedOrTooMany =
        status === 429 ||
        code === "TOO_MANY_ATTEMPTS" ||
        (typeof dataMessage === "string" &&
          (dataMessage.toLowerCase().includes("too many") || dataMessage.toLowerCase().includes("locked")));

      if (isRateLimitedOrTooMany) {
        // Task 100: 429 after too many wrong OTP tries: send user back to password step
        setStep("password");
        setOtp("");
        setAdminId(null);
        setError(
          typeof dataMessage === "string"
            ? dataMessage
            : "Too many incorrect OTP attempts. You have been returned to the password step for security."
        );
        return;
      }

      const errorMessage = handleApiError(err);
      setError(errorMessage);
      console.error("[Login] OTP error:", errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (isLoading || resending) return;
    setError(null);
    setResent(false);
    setResending(true);
    try {
      const response = await authService.login({
        AdminEmail: email,
        AdminPassword: password,
      });
      if ("mfaRequired" in response && response.mfaRequired) {
        startChallenge(response.AdminID, response.otpExpiresInSeconds);
        setResent(true);
      } else {
        setError("Couldn’t request another code. Go back and sign in again.");
      }
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setResending(false);
    }
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  return (
    <AuthLayout>
          {isEmailUnverified ? (
            <div className="space-y-6 text-center animate-fade-in font-mono">
              <div className="w-16 h-16 mx-auto bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-center text-amber-400">
                <Mail className="w-8 h-8 animate-pulse" />
              </div>

              <div className="space-y-2">
                <h2 className="text-xl font-bold text-white font-cyber tracking-wide">
                  Confirm your email first
                </h2>
                <p className="text-xs text-neutral-400">
                  Your email address requires confirmation before signing in. We sent a verification link to:
                </p>
                <p className="text-xs font-bold text-amber-400 bg-neutral-900/90 p-2.5 rounded-lg border border-neutral-800 break-all select-all">
                  {email}
                </p>
                <p className="text-[11px] text-neutral-500 pt-1">
                  Click the link in the email to activate your account and access live operations.
                </p>
              </div>

              {verificationStatus && (
                <div
                  className={`p-3 rounded-lg text-xs border ${
                    verificationStatus.toLowerCase().includes("sent")
                      ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-300"
                      : "bg-red-950/40 border-red-500/40 text-red-300"
                  }`}
                >
                  {verificationStatus}
                </div>
              )}

              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={isResendingVerification || verificationCooldown > 0}
                  className="w-full bg-neutral-900 hover:bg-neutral-800 disabled:opacity-50 text-white text-xs font-bold py-3 px-4 rounded-lg border border-neutral-700 transition-colors flex items-center justify-center gap-2 shadow-sm"
                >
                  {isResendingVerification ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                      <span>Sending verification email...</span>
                    </>
                  ) : verificationCooldown > 0 ? (
                    <span>Resend available in {verificationCooldown}s</span>
                  ) : (
                    <>
                      <RotateCcw className="w-4 h-4 text-amber-400" />
                      <span>Resend verification email</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsEmailUnverified(false);
                    setError(null);
                    setVerificationStatus(null);
                  }}
                  className="w-full text-xs text-neutral-400 hover:text-white font-mono transition-colors py-1"
                >
                  ← Back to Login
                </button>
              </div>
            </div>
          ) : (
            <>
              <h1>{step === "password" ? "Welcome back" : "Check your email"}</h1>
              {step === "password" ? <p className="intro">Sign in to your Antitode workspace.</p> : (
                <p className="intro otp-intro">Enter the six-digit code we sent to <strong>{email}</strong></p>
              )}
          {error && (
            <div role="alert" className="mb-6 p-4 bg-red-900/20 border border-red-500/50 rounded-lg space-y-2 animate-shake">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-red-200 text-sm font-mono">{error}</p>
                </div>
              </div>
              {isAccountLocked && (
                <div className="pt-2 border-t border-red-500/30 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email);
                      setShowForgotModal(true);
                      handleForgotPassword(email);
                    }}
                    className="text-xs font-mono text-orange-400 hover:text-orange-300 underline font-bold"
                  >
                    Send Password Reset to Unlock Account →
                  </button>
                </div>
              )}
            </div>
          )}

          {step === "password" ? (
            <form aria-busy={isLoading} onSubmit={handlePasswordSubmit} className="space-y-6">
              {/* Email field */}
              <div className="space-y-2">
                <label
                  htmlFor="email"
                  className="block text-sm font-bold text-neutral-300 uppercase tracking-wide"
                >
                  Email address
                </label>
                <div className="relative group">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-500 group-focus-within:text-accent transition-colors" />
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={isLoading}
                    className="w-full bg-[#111]/50 border border-neutral-700 rounded-lg pl-12 pr-4 py-3 text-white font-mono text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    placeholder="you@company.com"
                    autoComplete="email"
                  />
                </div>
              </div>

              {/* Password field */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="password"
                    className="block text-sm font-bold text-neutral-300 uppercase tracking-wide"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email);
                      setForgotMessage(null);
                      setShowForgotModal(true);
                    }}
                    className="text-xs font-mono text-neutral-400 hover:text-accent transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative group">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-500 group-focus-within:text-accent transition-colors" />
                  <input
                    id="password"
                    aria-describedby={capsLock ? 'caps-warning' : undefined}
                    onKeyUp={e => setCapsLock(e.getModifierState('CapsLock'))}
                    onBlur={() => setCapsLock(false)}
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={isLoading}
                    className="w-full bg-[#111]/50 border border-neutral-700 rounded-lg pl-12 pr-12 py-3 text-white font-mono text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    placeholder="Enter your password"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={isLoading}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white transition-colors disabled:opacity-50"
                  >
                    {showPassword ? (
                      <EyeOff className="w-5 h-5" />
                    ) : (
                      <Eye className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Submit button */}
              {capsLock && <p id="caps-warning" role="status">Caps Lock is on</p>}
              <button
                type="submit"
                disabled={isLoading || !email || !password}
                className="w-full bg-accent hover:bg-accent/90 text-white font-bold py-3 px-6 rounded-lg transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-accent/20 hover:shadow-accent/30 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-accent/20"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Authenticating...</span>
                  </>
                ) : (
                  <>

                    <span>Continue →</span>
                  </>
                )}
              </button>

              <div className="demo-wrap">
                <div className="or">or</div>
                <button type="button" onClick={() => enterDemoMode()} disabled={isLoading} className="demo">
                  Explore read-only demo <span aria-hidden="true">↗</span>
                </button>
                <div className="switch">
                  New to Antitode?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      if (onNavigateToSignup) {
                        onNavigateToSignup();
                      } else {
                        window.location.href = '/signup';
                      }
                    }}
                    className="text-accent hover:opacity-80 font-bold hover:underline"
                  >
                    Create an account
                  </button>
                </div>

              </div>
            </form>
          ) : (
            <form aria-busy={isLoading} onSubmit={handleOtpSubmit} className="otp-form">
              <div className="otp-heading">
                <label htmlFor="otp">Verification code</label>
                {timeLeft > 0 && <span role="timer">Expires in {formatTimer(timeLeft)}</span>}
              </div>
              <div className="otp-cells">
                <input
                  ref={otpInput}
                  id="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                    setError(null);
                  }}
                  onPaste={(e) => {
                    const digits = e.clipboardData.getData("text").replace(/\D/g, "");
                    if (digits.length !== 6) return;
                    e.preventDefault();
                    setOtp(digits);
                    setError(null);
                    setCursor(6);
                    requestAnimationFrame(() => otpInput.current?.setSelectionRange(6, 6));
                  }}
                  onClick={(e) => {
                    if (!e.detail) return;
                    const input = e.currentTarget;
                    const bounds = input.getBoundingClientRect();
                    const index = Math.max(0, Math.min(otp.length, Math.floor(6 * (e.clientX - bounds.left) / bounds.width)));
                    input.setSelectionRange(index, index + 1);
                  }}
                  onSelect={(e) => setCursor(e.currentTarget.selectionStart ?? 0)}
                  aria-describedby="otp-status"
                  required
                  disabled={isLoading || resending || !timeLeft}
                />
                {Array.from({length: 6}, (_, i) => (
                  <span key={i} aria-hidden="true" data-current={Math.min(cursor, 5) === i}>
                    {otp[i] || ""}
                  </span>
                ))}
              </div>
              <div id="otp-status" role="status">
                {!timeLeft ? "This code has expired. Request a new one." : resent ? "New code sent. Use the latest email." : ""}
              </div>
              <button type="submit" disabled={isLoading || resending || otp.length !== 6 || !timeLeft}>
                {isLoading ? "Verifying…" : "Verify and sign in →"}
              </button>
              <div className="otp-options">
                <button type="button" disabled={isLoading || resending} onClick={() => {
                  setStep("password");
                  setOtp("");
                  setAdminId(null);
                  setError(null);
                }}>← Back to password</button>
                <button type="button" onClick={handleResendOtp} disabled={isLoading || resending}>
                  {resending ? "Sending…" : "Resend code"}
                </button>
              </div>
            </form>
          )}

        </>
      )}
      {/* Forgot Password / Account Unlock Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in">
          <div className="relative w-full max-w-md bg-[#111] border border-neutral-800 rounded-2xl p-6 shadow-2xl space-y-4 font-mono animate-slide-in-up">
            <button
              type="button"
              onClick={() => setShowForgotModal(false)}
              className="absolute top-4 right-4 p-1.5 text-neutral-400 hover:text-white rounded-lg hover:bg-neutral-800 transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-accent" />
                Reset Password / Unlock
              </h3>
              <p className="text-xs text-neutral-400">
                Enter your account email to receive password reset instructions. Following the email link will also unlock a locked account.
              </p>
            </div>

            {forgotMessage && (
              <div className="p-3 bg-neutral-900 border border-neutral-700 rounded-lg text-xs text-neutral-200">
                {forgotMessage}
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="forgot-email" className="block text-xs font-bold text-neutral-400 uppercase">
                Admin Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
                <input
                  id="forgot-email"
                  type="email"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="you@company.com"
                  disabled={isForgotLoading}
                  className="w-full bg-[#181818] border border-neutral-700 rounded-lg pl-10 pr-3 py-2 text-white text-sm focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                disabled={isForgotLoading || !forgotEmail.trim()}
                onClick={() => handleForgotPassword()}
                className="flex-1 py-2.5 px-4 bg-accent hover:bg-accent-hover disabled:opacity-50 text-white font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5"
              >
                {isForgotLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending Link...</span>
                  </>
                ) : (
                  <span>Send Reset Email</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="py-2.5 px-4 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs rounded-lg transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </AuthLayout>
  );
};
