import { describe, expect, spyOn, test, afterEach } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import apiClient from '../../api/client';
import { API_ENDPOINTS } from '../../config/config';
import { agentService } from '../../api/services/agentService';
import { honeypotServiceV3 } from '../../api/services/honeypotService';
import { incidentsService } from '../../api/services/incidentsService';
import { DEMO_HOSTS } from '../data/demo/hosts';
import {
  ASSET_IMPORTANCE_OPTIONS,
  buildBreakdownFromAnalyzedHost,
  computeClientRiskBreakdown,
} from '../utils/riskScoring';

const ROOT = path.resolve(import.meta.dir, '../..');

describe('14 Risk Scoring Frontend — Engine, Services & UI Integration', () => {
  const spies: Array<{ mockRestore: () => void }> = [];

  afterEach(() => {
    while (spies.length) spies.pop()?.mockRestore();
  });

  test('produces deterministic, array-order-invariant scores and balanced math', () => {
    const baseSignals = [
      { signalType: 'ssh_bruteforce', label: 'SSH Brute Force', weight: 30 },
      { signalType: 'malpedia_c2', label: 'Known C2 Indicator', weight: 45 },
    ];
    const baseAssets = [
      { serverId: 'srv-1', hostname: 'prod-auth-01', importance: 'critical', role: 'Auth Gateway' },
      { serverId: 'srv-2', hostname: 'dev-box-02', importance: 'low', role: 'Lab' },
    ];

    const first = computeClientRiskBreakdown({
      entityType: 'ip',
      entityValue: '185.15.20.10',
      signals: baseSignals,
      externalIntel: { abuseipdbChecked: true, abuseConfidenceScore: 90, otxChecked: true, otxPulseCount: 2, rblListed: true },
      telemetry: { totalEvents: 40, uniqueSessions: 6, commandCount: 4, honeypotsTargetedCount: 2, hasGeo: true, hasAsn: true },
      affectedAssets: baseAssets,
    });

    const reversed = computeClientRiskBreakdown({
      entityType: 'ip',
      entityValue: '185.15.20.10',
      signals: [...baseSignals].reverse(),
      externalIntel: { abuseipdbChecked: true, abuseConfidenceScore: 90, otxChecked: true, otxPulseCount: 2, rblListed: true },
      telemetry: { totalEvents: 40, uniqueSessions: 6, commandCount: 4, honeypotsTargetedCount: 2, hasGeo: true, hasAsn: true },
      affectedAssets: [...baseAssets].reverse(),
    });

    expect(reversed).toEqual(first);
    expect(first.deterministic).toBe(true);
    expect(first.factors.severity.contributionPoints + first.factors.sourceConfidence.contributionPoints).toBe(first.baseRiskScore);
    expect(first.baseRiskScore + first.factors.assetImportance.contributionDelta).toBe(first.priorityScore);
    expect(first.dataCompletenessPct).toBe(100);
    expect(first.missingData.length).toBe(0);

    const sshDriver = first.factors.severity.drivers.find((d) => d.key === 'ssh_bruteforce');
    expect(sshDriver?.category).toBe('authentication');
  });

  test('scales priority deterministically across critical, standard, and low asset tiers', () => {
    const common = {
      entityType: 'ip' as const,
      entityValue: '45.33.32.156',
      signals: [{ signalType: 'exploit_attempt', weight: 50 }],
      externalIntel: { abuseipdbChecked: true, abuseConfidenceScore: 50 },
      telemetry: { totalEvents: 12, uniqueSessions: 3, commandCount: 1, honeypotsTargetedCount: 1, hasGeo: true, hasAsn: true },
    };

    const onCritical = computeClientRiskBreakdown({
      ...common,
      affectedAssets: [{ serverId: 's-crit', hostname: 'prod-db', importance: 'critical' }],
    });
    const onStandard = computeClientRiskBreakdown({
      ...common,
      affectedAssets: [{ serverId: 's-std', hostname: 'app-node', importance: 'standard' }],
    });
    const onLow = computeClientRiskBreakdown({
      ...common,
      affectedAssets: [{ serverId: 's-low', hostname: 'lab-decoy', importance: 'low' }],
    });

    expect(onCritical.baseRiskScore).toBe(onStandard.baseRiskScore);
    expect(onStandard.baseRiskScore).toBe(onLow.baseRiskScore);
    expect(onCritical.priorityScore).toBeGreaterThan(onStandard.priorityScore);
    expect(onStandard.priorityScore).toBeGreaterThan(onLow.priorityScore);
    expect(onCritical.factors.assetImportance.multiplier).toBe(1.3);
    expect(onLow.factors.assetImportance.multiplier).toBe(0.8);
  });

  test('identifies missing signals, reputation intel, telemetry, and asset importance explicitly', () => {
    const sparse = computeClientRiskBreakdown({
      entityType: 'ip',
      entityValue: '198.51.100.25',
      signals: [],
      fallbackBaseScore: 30,
      externalIntel: null,
      telemetry: null,
      affectedAssets: [{ serverId: 'srv-unclassified', hostname: 'eu-decoy', importance: null }],
    });

    const missingKeys = sparse.missingData.map((m) => m.key);
    expect(missingKeys).toContain('active_signals');
    expect(missingKeys).toContain('external_reputation');
    expect(missingKeys).toContain('event_telemetry');
    expect(missingKeys).toContain('asset_importance');
    expect(sparse.dataCompletenessPct).toBe(0);
    expect(sparse.factors.assetImportance.tier).toBe('unknown');
    expect(sparse.justificationSummary).toContain('Missing inputs:');
  });

  test('builds asset-linked breakdown for demo hosts cleanly', () => {
    const prodAttacker = DEMO_HOSTS.find((h) => h.ip === '185.15.20.10');
    const unclassifiedTargetHost = DEMO_HOSTS.find((h) => h.ip === '193.187.112.44');
    const labHost = DEMO_HOSTS.find((h) => h.ip === '45.33.32.156');

    expect(prodAttacker).toBeDefined();
    expect(unclassifiedTargetHost).toBeDefined();
    expect(labHost).toBeDefined();

    const prodBreakdown = buildBreakdownFromAnalyzedHost(prodAttacker!);
    const unclassifiedBreakdown = buildBreakdownFromAnalyzedHost(unclassifiedTargetHost!);
    const labBreakdown = buildBreakdownFromAnalyzedHost(labHost!);

    expect(prodBreakdown.factors.assetImportance.tier).toBe('critical');
    expect(unclassifiedBreakdown.factors.assetImportance.tier).toBe('unknown');
    expect(unclassifiedBreakdown.missingData.some((m) => m.key === 'asset_importance')).toBe(true);
    expect(labBreakdown.factors.assetImportance.tier).toBe('low');
    expect(ASSET_IMPORTANCE_OPTIONS.map((o) => o.id)).toEqual(['critical', 'high', 'standard', 'low', null]);
  });

  test('registers and invokes Feature 14 API endpoints cleanly', async () => {
    expect(API_ENDPOINTS.SERVER_IMPORTANCE).toBe('/AdminRoutes/servers/:serverId/importance');
    expect(API_ENDPOINTS.GET_HOST_RISK_BREAKDOWN_V3).toBe('/HoneyPotRoutes/v3/hosts/:ip/risk-breakdown');

    spies.push(
      spyOn(apiClient, 'patch').mockImplementation(async (url: string, body?: any) => {
        expect(url).toBe('/AdminRoutes/servers/srv-1/importance');
        expect(body).toEqual({ assetImportance: 'critical', assetRole: 'Production DB' });
        return {
          data: {
            message: 'Updated',
            server: { ServerId: 'srv-1', Hostname: 'prod-db-01', AssetImportance: 'critical', AssetRole: 'Production DB' },
          },
        } as any;
      }),
      spyOn(apiClient, 'get').mockImplementation(async (url: string, opts?: any) => {
        if (url === '/HoneyPotRoutes/v3/hosts/185.15.20.10/risk-breakdown') {
          expect(opts?.params?.include_enrichment).toBe('true');
          return {
            data: {
              ip: '185.15.20.10',
              host: { src_ip: '185.15.20.10', threat_score: 90, risk_level: 'critical' },
              risk_breakdown: computeClientRiskBreakdown({ entityType: 'ip', entityValue: '185.15.20.10', fallbackBaseScore: 90 }),
            },
          } as any;
        }
        if (url === API_ENDPOINTS.INCIDENTS_LIST) {
          expect(opts?.params?.sortBy).toBe('priority');
          return { data: { total: 0, cases: [] } } as any;
        }
        throw new Error(`Unexpected GET ${url}`);
      })
    );

    const impRes = await agentService.updateServerImportance('srv-1', {
      assetImportance: 'critical',
      assetRole: 'Production DB',
    });
    expect(impRes.server.AssetImportance).toBe('critical');

    const hostRes = await honeypotServiceV3.getHostRiskBreakdown('185.15.20.10', { include_enrichment: true });
    expect(hostRes.risk_breakdown.deterministic).toBe(true);

    const incRes = await incidentsService.list({ sortBy: 'priority' });
    expect(incRes.total).toBe(0);
  });

  test('wires risk scoring breakdown and asset importance controls into InfrastructureView, AnalysisPage, and IncidentsPage', () => {
    const infraView = fs.readFileSync(path.join(ROOT, 'components/views/InfrastructureView.tsx'), 'utf8');
    expect(infraView).toContain('assetImportanceBadge');
    expect(infraView).toContain('ASSET_IMPORTANCE_OPTIONS');
    expect(infraView).toContain('agentService.updateServerImportance');

    const analysisPage = fs.readFileSync(path.join(ROOT, 'src/pages/AnalysisPage.tsx'), 'utf8');
    expect(analysisPage).toContain('RiskScoreBreakdownCard');
    expect(analysisPage).toContain('getHostRiskBreakdown');
    expect(analysisPage).toContain('Priority First');

    const incidentsPage = fs.readFileSync(path.join(ROOT, 'src/pages/IncidentsPage.tsx'), 'utf8');
    expect(incidentsPage).toContain('RiskScoreBreakdownCard');
    expect(incidentsPage).toContain("sortBy: sortByPriority ? 'priority' : 'recent'");
    expect(incidentsPage).toContain('Priority First');
  });
});
