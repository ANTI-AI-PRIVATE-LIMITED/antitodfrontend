import type { AssetImportanceLevel } from '../../api/services/agentService';
import type {
  EffectiveAssetImportanceTier,
  RiskDriverItem,
  RiskMissingDataItem,
  RiskPriorityLevel,
  RiskScoreBreakdown,
} from '../../api/services/honeypotService';
import type { AnalyzedHost } from '../../types';

export interface ClientRiskInput {
  entityType?: 'ip' | 'incident' | 'server';
  entityValue?: string;
  signals?: Array<{ signalType: string; label?: string; weight: number; category?: string }>;
  fallbackBaseScore?: number | null;
  fallbackSeverity?: 'low' | 'medium' | 'high' | 'critical' | null;
  fallbackDetectionLabels?: string[];
  externalIntel?: {
    abuseipdbChecked?: boolean;
    abuseConfidenceScore?: number | null;
    otxChecked?: boolean;
    otxPulseCount?: number | null;
    rblListed?: boolean;
  } | null;
  telemetry?: {
    totalEvents?: number | null;
    uniqueSessions?: number | null;
    commandCount?: number | null;
    honeypotsTargetedCount?: number | null;
    hasGeo?: boolean;
    hasAsn?: boolean;
  } | null;
  affectedAssets?: Array<{
    serverId?: string | null;
    hostname?: string | null;
    importance?: AssetImportanceLevel | string | null;
    role?: string | null;
    matchedBy?: string;
  }>;
}

export const ASSET_IMPORTANCE_OPTIONS: Array<{
  id: AssetImportanceLevel | null;
  tier: EffectiveAssetImportanceTier;
  label: string;
  shortLabel: string;
  multiplier: number;
  hint: string;
}> = [
  {
    id: 'critical',
    tier: 'critical',
    label: 'Critical (1.30x)',
    shortLabel: 'CRITICAL',
    multiplier: 1.3,
    hint: 'Crown-jewel production API, auth, or database server (+30% priority boost)',
  },
  {
    id: 'high',
    tier: 'high',
    label: 'High (1.15x)',
    shortLabel: 'HIGH',
    multiplier: 1.15,
    hint: 'Core customer-facing service (+15% priority boost)',
  },
  {
    id: 'standard',
    tier: 'standard',
    label: 'Standard (1.00x)',
    shortLabel: 'STANDARD',
    multiplier: 1.0,
    hint: 'Normal workload with neutral 1.00x priority baseline',
  },
  {
    id: 'low',
    tier: 'low',
    label: 'Low (0.80x)',
    shortLabel: 'LOW',
    multiplier: 0.8,
    hint: 'Isolated lab, staging, or pure decoy node (-20% noise reduction)',
  },
  {
    id: null,
    tier: 'unknown',
    label: 'Unclassified',
    shortLabel: 'UNSET',
    multiplier: 1.0,
    hint: 'Not yet classified; neutral 1.00x until importance is assigned',
  },
];

const TIER_META: Record<
  EffectiveAssetImportanceTier,
  { rank: number; score: number; multiplier: number; label: string }
> = {
  critical: { rank: 4, score: 100, multiplier: 1.3, label: 'Critical (Production / Crown Jewel)' },
  high: { rank: 3, score: 75, multiplier: 1.15, label: 'High (Core Service)' },
  standard: { rank: 2, score: 50, multiplier: 1.0, label: 'Standard (Normal Asset)' },
  low: { rank: 1, score: 25, multiplier: 0.8, label: 'Low (Decoy / Isolated Lab)' },
  unknown: { rank: 0, score: 50, multiplier: 1.0, label: 'Unclassified (Default Neutral)' },
};

const VALID_LEVELS = new Set(['critical', 'high', 'standard', 'low']);

function clamp0to100(n: number): number {
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 0;
}

function levelFromScore(score: number): RiskPriorityLevel {
  if (score >= 80) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 20) return 'medium';
  return 'low';
}

function inferCategory(signalType: string): string {
  const s = signalType.toLowerCase();
  if (s.includes('malware') || s.includes('ransomware') || s.includes('stealer') || s.includes('miner') || s.includes('botnet')) {
    return 'malware';
  }
  if (s.includes('bruteforce') || s.includes('login')) return 'authentication';
  if (s.includes('exploit') || s.includes('eternalblue') || s.includes('injection') || /(^|_)rce(_|$)/.test(s) || s.includes('log4j') || s.includes('shell')) {
    return 'exploitation';
  }
  if (s.includes('ipsum') || s.includes('abuseipdb') || s.includes('otx') || s.includes('reputation') || s.includes('rbl') || s.includes('ioc') || s.includes('urlhaus') || s.includes('malpedia') || s.includes('threatfox')) {
    return 'reputation';
  }
  if (s.includes('scan') || s.includes('probe')) return 'reconnaissance';
  return 'behavioral';
}

/**
 * Client-side deterministic mirror of backend `evaluateRiskScore` so demo workspaces
 * and offline/test evaluations compute identical multi-factor explanations and missing-data flags.
 */
export function computeClientRiskBreakdown(input: ClientRiskInput): RiskScoreBreakdown {
  const missingData: RiskMissingDataItem[] = [];
  const sigMap = new Map<string, { signalType: string; label: string; weight: number; category: string }>();

  for (const raw of input.signals ?? []) {
    const st = String(raw.signalType || '').trim();
    if (!st) continue;
    const w = Math.max(0, Math.round(Number(raw.weight) || 0));
    const prev = sigMap.get(st);
    if (!prev || w > prev.weight) {
      sigMap.set(st, {
        signalType: st,
        label: String(raw.label || st).trim() || st,
        weight: w,
        category: raw.category || inferCategory(st),
      });
    }
  }
  const canonicalSignals = Array.from(sigMap.values()).sort(
    (a, b) => b.weight - a.weight || a.signalType.localeCompare(b.signalType)
  );

  const severityDrivers: RiskDriverItem[] = [];
  let severityScore = 0;

  if (canonicalSignals.length > 0) {
    severityScore = clamp0to100(canonicalSignals.reduce((s, item) => s + item.weight, 0));
    for (const s of canonicalSignals) {
      severityDrivers.push({
        key: s.signalType,
        label: s.label,
        category: s.category,
        points: s.weight,
        detail: `${s.category} signal (+${s.weight} weight)`,
      });
    }
  } else {
    const fallbackMap = { low: 18, medium: 40, high: 65, critical: 85 } as const;
    const fbScore =
      typeof input.fallbackBaseScore === 'number' && Number.isFinite(input.fallbackBaseScore)
        ? clamp0to100(input.fallbackBaseScore)
        : input.fallbackSeverity
          ? fallbackMap[input.fallbackSeverity]
          : 0;
    severityScore = fbScore;
    if (fbScore > 0) {
      severityDrivers.push({
        key: input.fallbackSeverity ? `triage_${input.fallbackSeverity}` : 'fallback_labels',
        label: input.fallbackSeverity
          ? `Assigned Incident Severity (${input.fallbackSeverity.toUpperCase()})`
          : 'Aggregated Threat Detections',
        category: 'behavioral',
        points: fbScore,
        detail: input.fallbackDetectionLabels?.length
          ? `Labels: ${input.fallbackDetectionLabels.slice(0, 4).join(', ')}`
          : 'Derived from triage severity while active signals are unavailable',
      });
    }
    missingData.push({
      key: 'active_signals',
      severity: 'warning',
      label: 'Active Behavioral Signals Missing',
      description:
        fbScore > 0
          ? 'No active behavioral signal entries present; severity uses cached/triage score.'
          : 'No active threat signals found for this entity.',
      impact:
        fbScore > 0
          ? `Severity uses fallback (${fbScore}/100) until signal worker runs.`
          : 'Severity scored at 0 until matching threat signals arrive.',
    });
  }

  const confidenceDrivers: RiskDriverItem[] = [];
  const families = new Set(canonicalSignals.map((s) => s.category));
  let confTotal = 0;

  if (families.size > 0) {
    const pts = Math.min(35, families.size * 12);
    confTotal += pts;
    confidenceDrivers.push({
      key: 'signal_diversity',
      label: 'Multi-Mechanism Corroboration',
      category: 'corroboration',
      points: pts,
      detail: `${families.size} distinct detection families (${Array.from(families).sort().join(', ')})`,
    });
  }

  const ext = input.externalIntel ?? null;
  let extPts = 0;
  if (typeof ext?.abuseConfidenceScore === 'number' && ext.abuseConfidenceScore > 0) {
    const pts = Math.min(20, Math.round(ext.abuseConfidenceScore * 0.2));
    extPts += pts;
    confidenceDrivers.push({
      key: 'abuseipdb_confidence',
      label: 'AbuseIPDB Confidence',
      category: 'reputation',
      points: pts,
      detail: `${Math.round(ext.abuseConfidenceScore)}% reporter confidence`,
    });
  }
  if (typeof ext?.otxPulseCount === 'number' && ext.otxPulseCount > 0) {
    const pts = Math.min(15, ext.otxPulseCount * 5);
    extPts += pts;
    confidenceDrivers.push({
      key: 'otx_pulses',
      label: 'AlienVault OTX Corroboration',
      category: 'reputation',
      points: pts,
      detail: `Observed across ${ext.otxPulseCount} threat pulse(s)`,
    });
  }
  if (ext?.rblListed) {
    extPts += 10;
    confidenceDrivers.push({
      key: 'blocklist_corroboration',
      label: 'Blocklist / Multi-Source IOC',
      category: 'reputation',
      points: 10,
      detail: 'Corroborated by public blocklist feed',
    });
  }
  confTotal += Math.min(35, extPts);

  if (!ext?.abuseipdbChecked && !ext?.otxChecked && !ext?.rblListed && input.entityType !== 'incident') {
    missingData.push({
      key: 'external_reputation',
      severity: 'info',
      label: 'External Threat Intel Not Enriched',
      description: 'AbuseIPDB and AlienVault OTX feed results were not present in this evaluation.',
      impact: 'Source confidence omits third-party reputation points (up to +35 confidence pts).',
    });
  }

  const tel = input.telemetry ?? null;
  const hasTelemetry =
    tel !== null && ((tel.totalEvents ?? 0) > 0 || (tel.uniqueSessions ?? 0) > 0 || (tel.commandCount ?? 0) > 0);
  if (hasTelemetry) {
    if ((tel?.commandCount ?? 0) > 0) {
      confTotal += 15;
      confidenceDrivers.push({
        key: 'payload_evidence',
        label: 'Direct Command / Exploit Evidence',
        category: 'telemetry',
        points: 15,
        detail: `${tel?.commandCount} malicious payload command(s) captured on sensor`,
      });
    }
    const sessions = Math.max(0, Number(tel?.uniqueSessions ?? 0));
    const events = Math.max(0, Number(tel?.totalEvents ?? 0));
    const volPts = Math.min(10, sessions >= 5 ? 10 : Math.max(sessions * 2, events >= 10 ? 6 : events > 0 ? 3 : 0));
    if (volPts > 0) {
      confTotal += volPts;
      confidenceDrivers.push({
        key: 'session_corroboration',
        label: 'Sensor Session Volume',
        category: 'telemetry',
        points: volPts,
        detail: `${events} event(s) across ${sessions} session(s)`,
      });
    }
    if ((tel?.honeypotsTargetedCount ?? 0) >= 2) {
      confTotal += 5;
      confidenceDrivers.push({
        key: 'multi_sensor',
        label: 'Multi-Honeypot Spread',
        category: 'telemetry',
        points: 5,
        detail: `Observed across ${tel?.honeypotsTargetedCount} distinct honeypots`,
      });
    }
  } else {
    if (input.fallbackSeverity && canonicalSignals.length === 0) {
      confTotal += 25;
      confidenceDrivers.push({
        key: 'analyst_triage_baseline',
        label: 'Analyst Incident Triage Baseline',
        category: 'corroboration',
        points: 25,
        detail: 'Baseline confidence from triaged incident until live telemetry is linked',
      });
    }
    missingData.push({
      key: 'event_telemetry',
      severity: 'info',
      label: 'Sensor Telemetry Incomplete',
      description: 'Scoped event count, session volume, or command capture details are unavailable.',
      impact: 'Up to +30 telemetry confidence points cannot be verified.',
    });
  }

  if (input.entityType !== 'incident' && tel && (tel.hasGeo === false || tel.hasAsn === false)) {
    const gaps = [tel.hasGeo === false ? 'GeoIP' : '', tel.hasAsn === false ? 'ASN' : ''].filter(Boolean);
    missingData.push({
      key: 'network_enrichment',
      severity: 'info',
      label: `Missing Network Context (${gaps.join(' & ')})`,
      description: `Missing ${gaps.join(' and ')} enrichment for this indicator.`,
      impact: 'Network infrastructure attribution is incomplete.',
    });
  }

  const confidenceScore = clamp0to100(confTotal);
  const confidenceLevel: 'high' | 'moderate' | 'low' =
    confidenceScore >= 75 ? 'high' : confidenceScore >= 40 ? 'moderate' : 'low';

  const assetMap = new Map<
    string,
    { serverId: string | null; hostname: string | null; importance: EffectiveAssetImportanceTier; role: string | null; matchedBy: string }
  >();
  for (const a of input.affectedAssets ?? []) {
    const sid = a.serverId ? String(a.serverId).trim() : null;
    const host = a.hostname ? String(a.hostname).trim() : null;
    const rawImp = typeof a.importance === 'string' ? a.importance.trim().toLowerCase() : '';
    const tier: EffectiveAssetImportanceTier = VALID_LEVELS.has(rawImp)
      ? (rawImp as AssetImportanceLevel)
      : 'unknown';
    const key = sid || host || 'anon';
    const prev = assetMap.get(key);
    if (!prev || TIER_META[tier].rank > TIER_META[prev.importance].rank) {
      assetMap.set(key, {
        serverId: sid,
        hostname: host,
        importance: tier,
        role: a.role ?? prev?.role ?? null,
        matchedBy: a.matchedBy || 'event_server',
      });
    }
  }

  const canonicalAssets = Array.from(assetMap.values()).sort(
    (a, b) => TIER_META[b.importance].rank - TIER_META[a.importance].rank || (a.hostname || '').localeCompare(b.hostname || '')
  );
  const classified = canonicalAssets.filter((a) => a.importance !== 'unknown');
  const unclassified = canonicalAssets.filter((a) => a.importance === 'unknown');
  const effectiveTier: EffectiveAssetImportanceTier = classified.length > 0 ? classified[0].importance : 'unknown';

  if (canonicalAssets.length === 0) {
    missingData.push({
      key: 'asset_importance',
      severity: 'warning',
      label: 'No Customer Server Linked',
      description: 'No customer server inventory record was matched to this host or incident.',
      impact: 'Asset importance defaults neutrally to 1.00x.',
      remediationPath: '/infrastructure',
    });
  } else if (unclassified.length > 0) {
    const names = unclassified.map((a) => a.hostname || a.serverId || 'server').slice(0, 3).join(', ');
    missingData.push({
      key: 'asset_importance',
      severity: classified.length === 0 ? 'warning' : 'info',
      label: 'Unclassified Target Asset Importance',
      description: `${unclassified.length} targeted server(s) (${names}) do not have an Asset Importance tier configured.`,
      impact: 'Priority uses a neutral 1.00x multiplier until inventory criticality is assigned.',
      remediationPath: '/infrastructure',
    });
  }

  const tierMeta = TIER_META[effectiveTier];
  const baseRiskScore = clamp0to100(severityScore * 0.65 + confidenceScore * 0.35);
  const severityPoints = Math.round(severityScore * 0.65);
  const confidencePoints = baseRiskScore - severityPoints;
  const priorityScore = clamp0to100(baseRiskScore * tierMeta.multiplier);
  const assetDelta = priorityScore - baseRiskScore;
  const priorityLevel = levelFromScore(priorityScore);
  const baseThreatLevel = levelFromScore(severityScore);

  const missingKeys = new Set(missingData.map((m) => m.key));
  const populatedPillars =
    (missingKeys.has('active_signals') ? 0 : 1) +
    (missingKeys.has('external_reputation') ? 0 : 1) +
    (missingKeys.has('event_telemetry') ? 0 : 1) +
    (classified.length > 0 && unclassified.length === 0 ? 1 : 0);
  const dataCompletenessPct = Math.round((populatedPillars / 4) * 100);

  const deltaTxt = assetDelta > 0 ? `+${assetDelta}` : String(assetDelta);
  const justificationSummary = [
    `Priority ${priorityScore}/100 (${priorityLevel.toUpperCase()})`,
    `= Base ${baseRiskScore} (Severity ${severityScore}x65% [${severityPoints} pts] + Confidence ${confidenceScore}x35% [${confidencePoints} pts])`,
    `x ${tierMeta.multiplier.toFixed(2)}x ${tierMeta.label} (${deltaTxt} pts)`,
    missingData.length ? `Missing inputs: ${missingData.map((m) => m.label).join('; ')}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return {
    version: '2.0',
    deterministic: true,
    priorityScore,
    priorityLevel,
    baseThreatScore: severityScore,
    baseThreatLevel,
    baseRiskScore,
    dataCompletenessPct,
    formula: {
      severityWeightPct: 65,
      confidenceWeightPct: 35,
      assetMultiplier: tierMeta.multiplier,
      expression: 'clamp(round((Severity * 0.65 + Confidence * 0.35) * AssetMultiplier), 0, 100)',
    },
    factors: {
      severity: {
        score: severityScore,
        weightPct: 65,
        contributionPoints: severityPoints,
        level: baseThreatLevel,
        signalCount: canonicalSignals.length,
        summary:
          canonicalSignals.length > 0
            ? `${canonicalSignals.length} active signal(s) contribute ${severityPoints} pts to base priority.`
            : severityScore > 0
              ? `Fallback severity (${severityScore}/100) contributes ${severityPoints} pts.`
              : 'No active severity drivers observed.',
        drivers: severityDrivers,
      },
      sourceConfidence: {
        score: confidenceScore,
        weightPct: 35,
        contributionPoints: confidencePoints,
        level: confidenceLevel,
        distinctFamilies: families.size,
        summary:
          confidenceDrivers.length > 0
            ? `${confidenceLevel.toUpperCase()} certainty across ${families.size} detection family/ies adds ${confidencePoints} pts.`
            : 'Insufficient corroborating evidence to establish source confidence.',
        drivers: confidenceDrivers,
      },
      assetImportance: {
        tier: effectiveTier,
        label: tierMeta.label,
        score: tierMeta.score,
        multiplier: tierMeta.multiplier,
        contributionDelta: assetDelta,
        configuredAssetCount: classified.length,
        totalAssetCount: canonicalAssets.length,
        summary:
          effectiveTier === 'unknown'
            ? 'Asset importance is not classified; neutral 1.00x multiplier applied.'
            : `${classified[0].hostname || classified[0].serverId || 'Target asset'} (${effectiveTier}) applies ${tierMeta.multiplier.toFixed(2)}x (${deltaTxt} pts).`,
        assets: canonicalAssets,
      },
    },
    justificationSummary,
    missingData,
  };
}

/**
 * Computes realistic deterministic RiskScoreBreakdown for AnalyzedHost records
 * (including public demo fixtures so inspectors and triage views remain informative).
 */
export function buildBreakdownFromAnalyzedHost(host: AnalyzedHost): RiskScoreBreakdown {
  if (host.riskBreakdown) return host.riskBreakdown;
  const legacySignals = ((host as unknown as { signals?: Array<{ source?: string; score?: number; description?: string }> }).signals || []).map(
    (s) => ({
      signalType: String(s.source || 'threat_signal').toLowerCase(),
      label: s.description || s.source || 'Threat Signal',
      weight: Math.round((Number(s.score) || 30) * 0.6),
    })
  );
  const sigInputs =
    legacySignals.length > 0
      ? legacySignals
      : (host.signatures || []).map((s) => ({
          signalType: String(s.name || 'detection').toLowerCase().replace(/\s+/g, '_'),
          label: s.name,
          weight: s.score || 25,
        }));

  // Deterministic demo asset linkage for showcased hosts in DEMO_HOSTS
  let affectedAssets: ClientRiskInput['affectedAssets'] = [];
  if (host.ip === '185.15.20.10' || host.ip === '103.224.212.222') {
    affectedAssets = [
      {
        serverId: 'demo-edge-sensor-01',
        hostname: 'us-west-honeypot-01',
        importance: 'critical',
        role: 'Primary Production Edge',
        matchedBy: 'event_server',
      },
    ];
  } else if (host.ip === '193.187.112.44') {
    affectedAssets = [
      {
        serverId: 'demo-edge-sensor-02',
        hostname: 'eu-central-decoy-02',
        importance: null,
        role: null,
        matchedBy: 'event_server',
      },
    ];
  } else if (host.ip === '45.33.32.156') {
    affectedAssets = [
      {
        serverId: 'demo-lab-sensor-03',
        hostname: 'staging-lab-node',
        importance: 'low',
        role: 'Isolated Lab',
        matchedBy: 'event_server',
      },
    ];
  }

  const events = host.eventCount ?? ((host as unknown as { timesSeen?: number }).timesSeen || 0);
  return computeClientRiskBreakdown({
    entityType: 'ip',
    entityValue: host.ip,
    signals: sigInputs,
    fallbackBaseScore: sigInputs.length === 0 ? host.totalScore : null,
    externalIntel: {
      abuseipdbChecked: Boolean(host.isBlacklisted || legacySignals.some((s) => s.signalType.includes('abuse'))),
      abuseConfidenceScore: host.isBlacklisted ? Math.min(95, Math.max(65, host.totalScore)) : null,
      otxChecked: legacySignals.some((s) => s.signalType.includes('alienvault') || s.signalType.includes('otx')),
      otxPulseCount: legacySignals.some((s) => s.signalType.includes('alienvault')) ? 3 : null,
      rblListed: Boolean(host.isBlacklisted),
    },
    telemetry:
      events > 0
        ? {
            totalEvents: events,
            uniqueSessions: Math.max(1, Math.min(12, Math.round(events / 4))),
            commandCount: host.total_commands ?? ((host.rawCommands || []).length > 0 ? host.rawCommands.length : 0),
            honeypotsTargetedCount: Math.max(1, ((host as AnalyzedHost & { honeypots_targeted?: string[] }).honeypots_targeted || []).length || 1),
            hasGeo: Boolean(host.country && host.country !== 'Unknown'),
            hasAsn: Boolean(host.asn),
          }
        : null,
    affectedAssets,
  });
}
