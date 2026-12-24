import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Circle,
  MailCheck,
  RefreshCw,
  Server,
  X,
} from 'lucide-react';
import {
  onboardingService,
  type CustomerOnboardingProgress,
  type OnboardingStepKey,
} from '../../../api/services/onboardingService';
import { formatRelativeAge } from '../../../api/services/serverHealthAlertsStore';
import { useAuth } from '../../../contexts/AuthContext';
import { isPublicDemo } from '../../utils/demoMode';

const DISMISSED_STORAGE_PREFIX = 'antitode:onboarding:dismissed:';

interface OnboardingProgressCardProps {
  onNavigate?: (viewId: string) => void;
  refreshSignal?: number;
  compact?: boolean;
  preloadedProgress?: CustomerOnboardingProgress | null;
}

function stepIcon(key: OnboardingStepKey) {
  switch (key) {
    case 'email_verification':
      return <MailCheck size={14} />;
    case 'server_connection':
      return <Server size={14} />;
    default:
      return <Activity size={14} />;
  }
}

function formatMilestoneTime(iso: string | null): string | null {
  if (!iso) return null;
  const rel = formatRelativeAge(iso);
  return rel === 'Never' ? null : rel;
}

/**
 * Compact 3-milestone funnel badge strip shared by Support views (Tenant Accounts and
 * Staff Support Queue) so support teams can immediately pinpoint where a customer stopped.
 */
export function OnboardingFunnelPills({
  progress,
}: {
  progress?: CustomerOnboardingProgress | null;
}) {
  if (!progress) {
    return (
      <span className="text-[11px] font-mono text-neutral-500">
        No milestone record
      </span>
    );
  }

  const pills: Array<{
    key: OnboardingStepKey;
    short: string;
    done: boolean;
    at: string | null;
    isStop: boolean;
  }> = [
    {
      key: 'email_verification',
      short: 'Email',
      done: progress.emailVerified,
      at: progress.emailVerifiedAt,
      isStop: progress.stoppedAt === 'email_verification',
    },
    {
      key: 'server_connection',
      short: 'Server',
      done: progress.firstServerConnected,
      at: progress.firstServerConnectedAt,
      isStop: progress.stoppedAt === 'server_connection',
    },
    {
      key: 'first_event',
      short: '1st Event',
      done: progress.firstEventReceived,
      at: progress.firstEventReceivedAt,
      isStop: progress.stoppedAt === 'first_event',
    },
  ];

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-1.5">
        {pills.map((pill) => (
          <span
            key={pill.key}
            title={
              pill.done && pill.at
                ? `${pill.short}: completed (${new Date(pill.at).toLocaleString()})`
                : pill.isStop
                  ? `${pill.short}: customer stopped here`
                  : `${pill.short}: pending`
            }
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono ${
              pill.done
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                : pill.isStop
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                  : 'border-neutral-800 bg-neutral-950 text-neutral-500'
            }`}
          >
            {pill.done ? <CheckCircle2 size={10} /> : <Circle size={9} />}
            <span>{pill.short}</span>
          </span>
        ))}
      </div>
      <div
        className={`text-[11px] font-mono ${
          progress.stage === 'activated' ? 'text-emerald-400' : 'text-amber-300/90'
        }`}
      >
        {progress.stageLabel}
      </div>
    </div>
  );
}

/**
 * Customer-facing durable activation checklist backed by Postgres milestone timestamps
 * (email verification, first server connection, and first ingested honeypot event).
 */
export default function OnboardingProgressCard({
  onNavigate,
  refreshSignal = 0,
  compact = false,
  preloadedProgress,
}: OnboardingProgressCardProps) {
  const { admin, account, isDemo } = useAuth();
  const demoMode = isDemo || isPublicDemo();
  const isCustomer = demoMode || Boolean(admin?.CustomerID || account?.CustomerID);

  const [progress, setProgress] = useState<CustomerOnboardingProgress | null>(
    preloadedProgress ?? null
  );
  const [loading, setLoading] = useState(!preloadedProgress && isCustomer);
  const [dismissed, setDismissed] = useState(false);

  const customerKey = progress?.customerId || admin?.CustomerID || account?.CustomerID || '';

  useEffect(() => {
    if (!customerKey || demoMode) return;
    try {
      setDismissed(localStorage.getItem(`${DISMISSED_STORAGE_PREFIX}${customerKey}`) === '1');
    } catch {
      /* ignore */
    }
  }, [customerKey, demoMode]);

  useEffect(() => {
    if (preloadedProgress) {
      setProgress(preloadedProgress);
      setLoading(false);
    }
  }, [preloadedProgress]);

  const fetchProgress = useCallback(async () => {
    if (!isCustomer) return;
    setLoading((prev) => prev && !progress);
    try {
      const res = await onboardingService.getProgress();
      if (!res.platform && res.onboardingProgress) {
        setProgress(res.onboardingProgress);
      }
    } catch {
      /* non-fatal fallback */
    } finally {
      setLoading(false);
    }
  }, [isCustomer]);

  useEffect(() => {
    void fetchProgress();
  }, [fetchProgress, refreshSignal]);

  useEffect(() => {
    if (!isCustomer || demoMode) return;
    const onFocus = () => void fetchProgress();
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onFocus);
    };
  }, [isCustomer, demoMode, fetchProgress]);

  if (!isCustomer) return null;
  if (!progress && loading) {
    return (
      <div className="mb-5 rounded-xl border border-[#222] bg-[#101012] px-4 py-3 text-xs font-mono text-neutral-400">
        Checking workspace activation milestones...
      </div>
    );
  }
  if (!progress) return null;

  // Never hide incomplete activation checklist; only allow dismissing after first event arrives.
  const canDismiss = progress.stage === 'activated' && !compact;
  if (canDismiss && dismissed) {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/15 px-4 py-2 text-xs font-mono text-emerald-300">
        <span className="inline-flex items-center gap-2">
          <CheckCircle2 size={14} className="text-emerald-400" />
          Workspace activated · First honeypot event received
          {progress.firstEventServerId ? ` on ${progress.firstEventServerId}` : ''}
        </span>
        <button
          type="button"
          onClick={() => {
            setDismissed(false);
            try {
              localStorage.removeItem(`${DISMISSED_STORAGE_PREFIX}${customerKey}`);
            } catch {
              /* ignore */
            }
          }}
          className="text-[11px] underline text-emerald-300 hover:text-white cursor-pointer"
        >
          Show milestones
        </button>
      </div>
    );
  }

  const nextActionView =
    progress.stoppedAt === 'server_connection'
      ? { label: 'Connect First Server', view: 'infrastructure' }
      : progress.stoppedAt === 'first_event'
        ? { label: 'Inspect Shippers & Logs', view: 'infrastructure' }
        : null;

  return (
    <section
      aria-label="Onboarding progress"
      className="mb-5 rounded-2xl border border-[#242429] bg-[#101012] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-neutral-400">
              Activation Milestones
            </span>
            <span
              className={`px-2 py-0.5 rounded-full border text-[10px] font-mono font-semibold ${
                progress.stage === 'activated'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              }`}
            >
              {progress.completedSteps}/{progress.totalSteps} Complete · {progress.percent}%
            </span>
          </div>
          <h2 className="text-sm sm:text-base font-semibold text-white">
            {progress.stage === 'activated'
              ? 'First telemetry event ingested — deployment active'
              : progress.stageLabel}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchProgress()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#2a2a30] bg-[#151518] hover:bg-white/5 text-[11px] font-mono text-neutral-300 cursor-pointer"
          >
            <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            Recheck
          </button>

          {nextActionView && onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate(nextActionView.view)}
              className="at-btn at-btn-primary at-btn-sm inline-flex items-center gap-1.5 text-xs"
            >
              {nextActionView.label}
              <ArrowRight size={13} />
            </button>
          )}

          {canDismiss && (
            <button
              type="button"
              aria-label="Collapse completed onboarding card"
              onClick={() => {
                setDismissed(true);
                try {
                  localStorage.setItem(`${DISMISSED_STORAGE_PREFIX}${customerKey}`, '1');
                } catch {
                  /* ignore */
                }
              }}
              className="p-1.5 rounded-lg border border-[#2a2a30] text-neutral-400 hover:text-white cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className="w-full h-1.5 rounded-full bg-neutral-800/90 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            progress.stage === 'activated' ? 'bg-emerald-500' : 'bg-accent'
          }`}
          style={{ width: `${progress.percent}%` }}
        />
      </div>

      {/* 3 milestone steps */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {progress.steps.map((step, idx) => {
          const isCurrentBlocker = progress.stoppedAt === step.key;
          const timeLabel = formatMilestoneTime(step.completedAt);
          return (
            <div
              key={step.key}
              className={`rounded-xl border p-3.5 transition-colors flex flex-col ${
                step.completed
                  ? 'border-emerald-500/30 bg-emerald-950/15'
                  : isCurrentBlocker
                    ? 'border-amber-500/40 bg-amber-950/10'
                    : 'border-[#232329] bg-[#141418] opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`p-1.5 rounded-lg border shrink-0 ${
                      step.completed
                        ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                        : isCurrentBlocker
                          ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                          : 'border-neutral-800 bg-neutral-900 text-neutral-400'
                    }`}
                  >
                    {stepIcon(step.key)}
                  </span>
                  <span className="text-xs font-semibold text-white truncate">
                    {idx + 1}. {step.label}
                  </span>
                </div>
                {step.completed ? (
                  <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
                ) : (
                  <Circle size={14} className="text-neutral-600 shrink-0" />
                )}
              </div>

              {!compact && (
                <p className="text-[11px] text-neutral-400 mt-2 leading-relaxed">
                  {step.description}
                </p>
              )}

              <div className="mt-auto pt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                <span
                  className={
                    step.completed
                      ? 'text-emerald-400'
                      : isCurrentBlocker
                        ? 'text-amber-300'
                        : 'text-neutral-500'
                  }
                >
                  {step.completed
                    ? timeLabel
                      ? `Completed ${timeLabel}`
                      : 'Completed'
                    : isCurrentBlocker
                      ? 'Pending next step'
                      : 'Waiting on previous step'}
                </span>
                {step.serverId && (
                  <span className="px-1.5 py-0.5 rounded bg-black/40 border border-white/10 text-neutral-300">
                    {step.serverId}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
