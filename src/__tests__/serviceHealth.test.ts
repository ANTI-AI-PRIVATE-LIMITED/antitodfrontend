import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import api from '../../api/client';
import {
  clearServiceHealthCache,
  getStatusPresentation,
  serviceHealthService,
  type ServiceHealthReport,
} from '../../api/services/serviceHealthService';
import { API_ENDPOINTS } from '../../config/config';
import { findNavItem, isNavItemAllowed } from '../data/navigation';
import { routeForView } from '../data/routes';

const spies: Array<{ mockRestore: () => void }> = [];
afterEach(() => {
  while (spies.length) spies.pop()?.mockRestore();
  clearServiceHealthCache();
});

function makeReport(overrides?: Partial<ServiceHealthReport>): ServiceHealthReport {
  const checkedAt = '2026-12-18T12:00:00.000Z';
  return {
    status: 'ok',
    incidentScope: 'shared_healthy_check_customer',
    summary: 'All shared dependencies and workers healthy.',
    checkedAt,
    uptimeSeconds: 1200,
    backgroundJobsDisabled: false,
    counts: {
      workersTotal: 8,
      workersHealthy: 8,
      workersDegraded: 0,
      workersStarting: 0,
      workersDisabled: 0,
      failedJobsRecorded: 0,
    },
    dependencies: {
      api: { status: 'ok', latencyMs: 0, detail: 'Responsive', checkedAt },
      postgres: { status: 'ok', latencyMs: 8, detail: 'Connected', checkedAt },
      clickhouse: { status: 'ok', latencyMs: 14, detail: 'Connected', checkedAt },
      portainer: { status: 'ok', configured: true, latencyMs: 20, detail: 'Reachable', checkedAt },
    },
    ingestion: {
      status: 'ok',
      reason: 'Ingestion pipeline operating normally',
      eventsLast15m: 24,
      lastIngestAt: checkedAt,
      secondsSinceLastIngest: 4,
      lastEventTimestampAt: checkedAt,
      avgIngestLagMsLast15m: 220,
      maxIngestLagMsLast15m: 450,
      pendingAggregationIpsLastHour: 0,
      oldestPendingAggregationSeconds: null,
      lastAggregatedAt: checkedAt,
      secondsSinceLastAggregation: 4,
      activeShippers: 2,
      reportingShippersLast15m: 2,
      staleShippers: 0,
      onlineAgents: 2,
      offlineAgents: 0,
      pendingAgents: 0,
      errorAgents: 0,
      runtimeBatchesSucceeded: 4,
      runtimeBatchesFailed: 0,
      runtimeEventsIngested: 24,
      lastRuntimeIngestAt: checkedAt,
      lastRuntimeErrorAt: null,
      lastRuntimeError: null,
    },
    workers: [],
    failedJobs: [],
    ...overrides,
  };
}

describe('Service Health Staff View & Status Indicators', () => {
  test('service_health nav item and route exist and restrict access to platform staff only', () => {
    const item = findNavItem('service_health');
    expect(item).toBeDefined();
    expect(item?.platformOnly).toBe(true);
    expect(routeForView('service_health')).toBe('/service-health');

    expect(
      isNavItemAllowed(item!, {
        permissions: [],
        permissionsLoaded: true,
        isDemo: false,
        isCustomer: true,
      })
    ).toBe(false);

    expect(
      isNavItemAllowed(item!, {
        permissions: [],
        permissionsLoaded: true,
        isDemo: true,
        isCustomer: false,
      })
    ).toBe(false);

    expect(
      isNavItemAllowed(item!, {
        permissions: [],
        permissionsLoaded: true,
        isDemo: false,
        isCustomer: false,
      })
    ).toBe(true);
  });

  test('status presentation surfaces degraded workers and ingestion lag instead of hardcoded Operational', () => {
    const degradedReport = makeReport({
      status: 'degraded',
      incidentScope: 'platform_degraded',
      counts: {
        workersTotal: 8,
        workersHealthy: 7,
        workersDegraded: 1,
        workersStarting: 0,
        workersDisabled: 0,
        failedJobsRecorded: 1,
      },
      ingestion: {
        ...makeReport().ingestion,
        status: 'degraded',
        reason: '3 source IP(s) pending host aggregation',
      },
    });

    const ui = getStatusPresentation(degradedReport);
    expect(ui.tone).toBe('degraded');
    expect(ui.headerLabel).toBe('Degraded');
    expect(ui.sidebarTitle).toBe('Degraded');
    expect(ui.sidebarSubtitle).toContain('1 worker degraded');
    expect(ui.sidebarSubtitle).toContain('ingestion lag');
    expect(ui.ingestionLabel).toBe('Degraded');

    const okUi = getStatusPresentation(makeReport());
    expect(okUi.tone).toBe('ok');
    expect(okUi.headerLabel).toBe('Operational');
    expect(okUi.ingestionLabel).toBe('Active');

    const customerUi = getStatusPresentation(null, { isCustomer: true });
    expect(customerUi.headerLabel).toBe('Connected');
    expect(customerUi.sidebarTitle).toBe('Workspace');
  });

  test('serviceHealthService caches requests, notifies subscribers, and handles errors safely', async () => {
    const report = makeReport({ status: 'degraded' });
    const getSpy = spyOn(api, 'get').mockResolvedValue({ data: report } as any);
    spies.push(getSpy);

    const events: string[] = [];
    const unsub = serviceHealthService.subscribe((snap) => {
      events.push(snap.report?.status ?? snap.error ?? 'empty');
    });

    const snap1 = await serviceHealthService.fetchHealth(false);
    const snap2 = await serviceHealthService.fetchHealth(false);
    unsub();

    expect(getSpy).toHaveBeenCalledTimes(1);
    expect(getSpy).toHaveBeenCalledWith(API_ENDPOINTS.PLATFORM_SERVICE_HEALTH);
    expect(snap1.report?.status).toBe('degraded');
    expect(snap2.report?.status).toBe('degraded');
    expect(events).toEqual(['degraded']);

    getSpy.mockRejectedValueOnce(new Error('503 Service Unavailable'));
    const errSnap = await serviceHealthService.fetchHealth(true);
    expect(errSnap.report).toBeNull();
    expect(errSnap.error).toContain('503 Service Unavailable');
  });

  test('Header and Sidebar read dynamic service health presentation', () => {
    const root = path.resolve(import.meta.dir, '..', '..');
    const headerSrc = fs.readFileSync(path.join(root, 'src', 'components', 'layout', 'Header.tsx'), 'utf8');
    const sidebarSrc = fs.readFileSync(path.join(root, 'src', 'components', 'layout', 'Sidebar.tsx'), 'utf8');

    expect(headerSrc).toContain('getStatusPresentation');
    expect(headerSrc).toContain("onNavigate('service_health')");
    expect(headerSrc).not.toContain('<strong>Operational</strong>');

    expect(sidebarSrc).toContain('getStatusPresentation');
    expect(sidebarSrc).toContain("onNavigate('service_health')");
    expect(sidebarSrc).not.toContain('<span>Workspace services ready</span>');
  });
});
