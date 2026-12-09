import { LegalLinks } from './LegalView';
import React, { useState, useEffect } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { authService } from "../../api/services";
import { handleApiError } from "../../api/client";
import {
  ShieldCheck,
  Lock,
  Mail,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  KeyRound,
  RotateCcw,
  Sparkles,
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
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(300);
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

  // Countdown timer when on OTP step
  useEffect(() => {
    if (step !== "otp") return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [step]);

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
        setAdminId(response.AdminID);
        setTimeLeft(response.otpExpiresInSeconds ?? 300);
        setStep("otp");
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
    setError(null);
    setIsLoading(true);
    try {
      const response = await authService.login({
        AdminEmail: email,
        AdminPassword: password,
      });
      if ("mfaRequired" in response && response.mfaRequired) {
        setAdminId(response.AdminID);
        setTimeLeft(response.otpExpiresInSeconds ?? 300);
        setOtp("");
      }
    } catch (err) {
      const errorMessage = handleApiError(err);
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  return (
    <div className="fixed inset-0 overflow-y-auto overflow-x-hidden bg-[#0a0a0a] flex flex-col items-center py-6 sm:py-10 px-4 custom-scrollbar">
      {/* Cyber grid background */}
      <div className="cyber-grid-bg fixed inset-0 pointer-events-none"></div>

      {/* Scanlines effect */}
      <div className="scanlines pointer-events-none fixed inset-0 z-50 opacity-5 mix-blend-overlay"></div>

      {/* Animated background elements */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-accent/5 rounded-full blur-3xl animate-pulse"></div>
        <div
          className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-neutral-500/5 rounded-full blur-3xl animate-pulse"
          style={{ animationDelay: "1s" }}
        ></div>
      </div>

      {/* Login container */}
      <div className="relative z-10 w-full max-w-md my-auto py-2">
        {/* Logo and branding */}
        <div className="text-center mb-5 animate-fade-in">
          <img
            src="/logo-mark.png"
            alt=""
            width={64}
            height={64}
            className="mx-auto mb-2.5 h-16 w-16 object-contain drop-shadow-[0_0_18px_rgba(214,40,40,0.35)]"
          />
          <h1 className="text-3xl font-cyber font-bold text-white tracking-wider mb-1">
            ANTITODE
          </h1>
          <p className="text-neutral-400 font-mono text-xs">
            Cyber Threat &amp; Honeypot Operations
          </p>
        </div>

        {/* Login card */}
        <div className="bg-[#111]/60 backdrop-blur-md border border-neutral-800 rounded-2xl p-8 shadow-2xl animate-slide-in-up">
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
              <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-2">
                {step === "password" ? (
                  <>
                    <Lock className="w-6 h-6 text-red-500" />
                    Admin Login
                  </>
                ) : (
                  <>
                    <KeyRound className="w-6 h-6 text-red-500" />
                    Verify Identity
                  </>
                )}
              </h2>

          {error && (
            <div className="mb-6 p-4 bg-red-900/20 border border-red-500/50 rounded-lg space-y-2 animate-shake">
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
            <form onSubmit={handlePasswordSubmit} className="space-y-6">
              {/* Email field */}
              <div className="space-y-2">
                <label
                  htmlFor="email"
                  className="block text-sm font-bold text-neutral-300 uppercase tracking-wide"
                >
                  Email Address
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
                    placeholder="admin@example.com"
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
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={isLoading}
                    className="w-full bg-[#111]/50 border border-neutral-700 rounded-lg pl-12 pr-12 py-3 text-white font-mono text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    placeholder="••••••••"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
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
                    <ShieldCheck className="w-5 h-5" />
                    <span>Continue to MFA</span>
                  </>
                )}
              </button>

              {/* Public Demo Entrypoint (Task 62) */}
              <div className="pt-2">
                <div className="relative flex py-2 items-center">
                  <div className="flex-grow border-t border-neutral-800"></div>
                  <span className="flex-shrink mx-3 text-[10px] font-mono uppercase text-neutral-500 tracking-wider">
                    Or explore without credentials
                  </span>
                  <div className="flex-grow border-t border-neutral-800"></div>
                </div>

                <button
                  type="button"
                  onClick={() => enterDemoMode()}
                  disabled={isLoading}
                  className="w-full mt-1 bg-gradient-to-r from-neutral-900 to-neutral-800 hover:from-neutral-800 hover:to-neutral-700 text-neutral-200 border border-neutral-700/80 hover:border-amber-500/50 font-bold py-2.5 px-4 rounded-lg transition-all duration-200 flex items-center justify-center gap-2 group shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Sparkles className="w-4 h-4 text-amber-400 group-hover:scale-110 transition-transform" />
                  <span className="text-xs font-mono">Launch Public Demo (Read Only)</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 uppercase tracking-wider font-bold">
                    No Honeypot Needed
                  </span>
                </button>

                <div className="pt-3 text-center border-t border-neutral-800/80 mt-2 font-mono text-xs text-neutral-400">
                  Don't have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      if (onNavigateToSignup) {
                        onNavigateToSignup();
                      } else {
                        window.location.href = '/signup';
                      }
                    }}
                    className="text-red-400 hover:text-red-300 font-bold hover:underline"
                  >
                    Create an account →
                  </button>
                </div>
                <LegalLinks className="pt-2" />
              </div>
            </form>
          ) : (
            <form onSubmit={handleOtpSubmit} className="space-y-6">
              <div className="p-3 bg-neutral-900/60 border border-neutral-800 rounded-lg space-y-1">
                <p className="text-xs text-neutral-400 font-mono">
                  6-digit verification code dispatched to:
                </p>
                <p className="text-sm text-red-400 font-mono font-bold truncate">
                  {email}
                </p>
                <div className="flex items-center justify-between text-xs text-neutral-500 font-mono pt-1">
                  <span>Expires in: {formatTimer(timeLeft)}</span>
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={isLoading}
                    className="text-red-400 hover:text-red-300 flex items-center gap-1 disabled:opacity-50"
                  >
                    <RotateCcw className="w-3 h-3" /> Resend
                  </button>
                </div>
              </div>

              {/* OTP field */}
              <div className="space-y-2">
                <label
                  htmlFor="otp"
                  className="block text-sm font-bold text-neutral-300 uppercase tracking-wide"
                >
                  One-Time Passcode
                </label>
                <div className="relative group">
                  <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-500 group-focus-within:text-accent transition-colors" />
                  <input
                    id="otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={otp}
                    onChange={(e) =>
                      setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    required
                    autoFocus
                    disabled={isLoading}
                    className="w-full bg-[#111]/50 border border-neutral-700 rounded-lg pl-12 pr-4 py-3 text-white font-mono text-xl tracking-[0.4em] focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    placeholder="000000"
                  />
                </div>
              </div>

              {/* Submit button */}
              <button
                type="submit"
                disabled={isLoading || otp.length !== 6 || timeLeft === 0}
                className="w-full bg-accent hover:bg-accent/90 text-white font-bold py-3 px-6 rounded-lg transition-all duration-200 flex items-center justify-center gap-2 shadow-lg shadow-accent/20 hover:shadow-accent/30 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-5 h-5" />
                    <span>Verify &amp; Sign In</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isLoading}
                onClick={() => {
                  setStep("password");
                  setOtp("");
                  setAdminId(null);
                  setError(null);
                }}
                className="w-full text-sm text-neutral-500 hover:text-red-400 font-mono transition-colors text-center block"
              >
                ← Back to password
              </button>
            </form>
          )}

          {/* Additional info */}
          <div className="mt-6 pt-6 border-t border-neutral-800">
            <p className="text-center text-xs text-neutral-500 font-mono">
              Secure admin access only • MFA via email OTP
            </p>
          </div>
        </>
      )}
    </div>

        {/* Footer */}
        <div className="mt-8 text-center">
          <p className="text-xs text-neutral-600 font-mono">
            © 2026 ANTITODE Security Platform • v2.0
          </p>
        </div>
      </div>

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
                  placeholder="admin@example.com"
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
    </div>
  );
};
