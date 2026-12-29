import React from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Database,
  Info,
  Layers,
  Server,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { RiskPriorityLevel, RiskScoreBreakdown } from '../../../api/services/honeypotService';

interface RiskScoreBreakdownCardProps {
  breakdown: RiskScoreBreakdown;
  compact?: boolean;
  onOpenInfrastructure?: () => void;
}

const LEVEL_STYLES: Record<RiskPriorityLevel, { pill: string; bar: string; text: string }> = {
  critical: {
    pill: 'bg-red-500/15 border-red-500/40 text-red-300',
    bar: 'bg-red-500',
    text: 'text-red-400',
  },
  high: {
    pill: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
    bar: 'bg-amber-500',
    text: 'text-amber-300',
  },
  medium: {
    pill: 'bg-yellow-500/15 border-yellow-500/35 text-yellow-200',
    bar: 'bg-yellow-400',
    text: 'text-yellow-300',
  },
  low: {
    pill: 'bg-sky-500/15 border-sky-500/35 text-sky-300',
    bar: 'bg-sky-400',
    text: 'text-sky-300',
  },
};

const ASSET_TIER_BADGE: Record<string, string> = {
  critical: 'bg-red-500/15 border-red-500/40 text-red-300',
  high: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
  standard: 'bg-white/10 border-white/15 text-neutral-200',
  low: 'bg-sky-500/10 border-sky-500/30 text-sky-300',
  unknown: 'bg-amber-500/10 border-amber-500/30 text-amber-200',
};

export const RiskScoreBreakdownCard: React.FC<RiskScoreBreakdownCardProps> = ({
  breakdown,
  compact = false,
  onOpenInfrastructure,
}) => {
  const style = LEVEL_STYLES[breakdown.priorityLevel] || LEVEL_STYLES.low;
  const { severity, sourceConfidence, assetImportance } = breakdown.factors;
  const assetDeltaLabel =
    assetImportance.contributionDelta > 0
      ? `+${assetImportance.contributionDelta}`
      : String(assetImportance.contributionDelta);

  return (
    <div
      data-testid="risk-score-breakdown-card"
      className="rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] p-3.5 space-y-3.5"
    >
      {/* Header: Priority Score & Completeness */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
            COMPOSITE TRIAGE PRIORITY
          </div>
          <div className="flex items-baseline gap-2.5 mt-0.5">
            <span className="text-2xl font-bold text-white tabular-nums">
              {breakdown.priorityScore}
              <span className="text-xs font-normal text-neutral-400"> / 100</span>
            </span>
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase font-semibold ${style.pill}`}>
              {breakdown.priorityLevel}
            </span>
          </div>
        </div>

        <div className="text-right">
          <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
            DATA COMPLETENESS
          </div>
          <div className="mt-0.5 flex items-center justify-end gap-1.5 text-xs font-mono">
            {breakdown.dataCompletenessPct >= 75 ? (
              <CheckCircle2 size={12} className="text-emerald-400" />
            ) : (
              <AlertTriangle size={12} className="text-amber-300" />
            )}
            <span className={breakdown.dataCompletenessPct >= 75 ? 'text-emerald-300 font-semibold' : 'text-amber-200 font-semibold'}>
              {breakdown.dataCompletenessPct}%
            </span>
            <span className="text-neutral-500">· Base {breakdown.baseThreatScore}</span>
          </div>
        </div>
      </div>

      {/* Progress Track */}
      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${style.bar}`}
          style={{ width: `${Math.min(100, Math.max(2, breakdown.priorityScore))}%` }}
        />
      </div>

      {/* Why Priority Equals X (Formula Waterfall) */}
      <div className="rounded-lg border border-white/10 bg-black/25 p-2.5 space-y-2">
        <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
          <Layers size={11} className="text-accent" />
          HOW FACTORS DETERMINE PRIORITY
        </div>

        <div className={`grid ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'} gap-2`}>
          {/* Factor 1: Severity */}
          <div className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400">
              <span>1. SEVERITY ({severity.weightPct}%)</span>
              <span className="text-white font-semibold">+{severity.contributionPoints} pts</span>
            </div>
            <div className="text-sm font-bold text-white tabular-nums">
              {severity.score} <span className="text-[11px] font-normal text-neutral-400">/ 100</span>
            </div>
            <p className="text-[11px] text-neutral-400 leading-snug">{severity.summary}</p>
          </div>

          {/* Factor 2: Source Confidence */}
          <div className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400">
              <span>2. CONFIDENCE ({sourceConfidence.weightPct}%)</span>
              <span className="text-white font-semibold">+{sourceConfidence.contributionPoints} pts</span>
            </div>
            <div className="text-sm font-bold text-white tabular-nums">
              {sourceConfidence.score} <span className="text-[11px] font-normal text-neutral-400">/ 100 · {sourceConfidence.level}</span>
            </div>
            <p className="text-[11px] text-neutral-400 leading-snug">{sourceConfidence.summary}</p>
          </div>

          {/* Factor 3: Asset Importance */}
          <div className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400">
              <span>3. ASSET MULTIPLIER</span>
              <span
                className={`font-semibold ${
                  assetImportance.contributionDelta > 0
                    ? 'text-red-300'
                    : assetImportance.contributionDelta < 0
                      ? 'text-sky-300'
                      : 'text-neutral-300'
                }`}
              >
                {assetDeltaLabel} pts
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-bold text-white tabular-nums">{assetImportance.multiplier.toFixed(2)}x</span>
              <span
                className={`px-1.5 py-0.5 rounded border text-[9px] font-mono uppercase ${
                  ASSET_TIER_BADGE[assetImportance.tier] || ASSET_TIER_BADGE.unknown
                }`}
              >
                {assetImportance.tier}
              </span>
            </div>
            <p className="text-[11px] text-neutral-400 leading-snug">{assetImportance.summary}</p>
          </div>
        </div>
      </div>

      {/* Signal & Confidence Drivers */}
      {(severity.drivers.length > 0 || sourceConfidence.drivers.length > 0) && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
            <ShieldAlert size={11} className="text-neutral-400" />
            SCORE DRIVERS ({severity.drivers.length + sourceConfidence.drivers.length})
          </div>
          <div className="space-y-1 max-h-40 overflow-y-auto custom-scrollbar pr-1">
            {severity.drivers.slice(0, 6).map((d) => (
              <div
                key={`sev-${d.key}`}
                className="flex items-center justify-between gap-2 text-xs rounded border border-white/5 bg-white/[0.02] px-2.5 py-1.5"
              >
                <div className="min-w-0">
                  <div className="text-neutral-200 font-medium truncate">{d.label}</div>
                  <div className="text-[10px] text-neutral-500 truncate">{d.detail}</div>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-rose-300 font-semibold">
                  +{d.points} sev
                </span>
              </div>
            ))}
            {sourceConfidence.drivers.slice(0, 5).map((d) => (
              <div
                key={`conf-${d.key}`}
                className="flex items-center justify-between gap-2 text-xs rounded border border-white/5 bg-white/[0.02] px-2.5 py-1.5"
              >
                <div className="min-w-0">
                  <div className="text-neutral-200 font-medium truncate">{d.label}</div>
                  <div className="text-[10px] text-neutral-500 truncate">{d.detail}</div>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-emerald-300 font-semibold">
                  +{d.points} conf
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Affected Customer Assets */}
      {assetImportance.assets.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
            <Server size={11} />
            IMPACTED CUSTOMER ASSETS ({assetImportance.assets.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {assetImportance.assets.map((a, idx) => (
              <span
                key={`${a.serverId || a.hostname || idx}`}
                className={`inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 px-2.5 py-1 rounded-md border text-[11px] font-mono ${
                  ASSET_TIER_BADGE[a.importance] || ASSET_TIER_BADGE.unknown
                }`}
              >
                <span className="font-semibold whitespace-nowrap">{a.hostname || a.serverId || 'Server'}</span>
                <span className="opacity-75 whitespace-nowrap">· {a.importance.toUpperCase()}</span>
                {a.role && <span className="opacity-75">({a.role})</span>}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Analyst Priority Justification */}
      <div className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-[11px] text-neutral-300 leading-relaxed">
        <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400 mr-1.5">
          Priority Justification:
        </span>
        {breakdown.justificationSummary}
      </div>

      {/* Explicit Missing Data Callouts */}
      {breakdown.missingData.length > 0 ? (
        <div
          data-testid="risk-missing-data-panel"
          className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-semibold flex items-center gap-1.5">
              <Database size={11} />
              MISSING DATA IDENTIFIED ({breakdown.missingData.length})
            </span>
            {onOpenInfrastructure && breakdown.missingData.some((m) => m.key === 'asset_importance') && (
              <button
                type="button"
                onClick={onOpenInfrastructure}
                className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-200 hover:text-white underline"
              >
                Classify Assets <ArrowUpRight size={10} />
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {breakdown.missingData.map((item) => (
              <div key={item.key} className="text-[11px] leading-snug flex items-start gap-2">
                {item.severity === 'warning' ? (
                  <AlertTriangle size={12} className="text-amber-300 shrink-0 mt-0.5" />
                ) : (
                  <Info size={12} className="text-neutral-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <span className="font-medium text-neutral-100">{item.label}:</span>{' '}
                  <span className="text-neutral-400">{item.description}</span>{' '}
                  <span className="text-amber-200/90 font-mono text-[10px]">({item.impact})</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-[11px] text-emerald-300 flex items-center gap-2">
          <ShieldCheck size={13} className="shrink-0" />
          <span>All severity, confidence, telemetry, and asset importance inputs are present.</span>
        </div>
      )}
    </div>
  );
};
