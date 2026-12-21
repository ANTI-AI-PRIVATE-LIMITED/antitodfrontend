import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import api from '../../api/client';
import { agentService, type ServerHealthAlertsResponse } from '../../api/services/agentService';
import {
  clearServerAlertsCache,
  formatRelativeAge,
  serverHealthAlertsStore,
} from '../../api/services/serverHealthAlertsStore';
import { API_ENDPOINTS } from '../../config/config';

const spies: Array<{ mockRestore: () => void }> = [];

afterEach(() => {
  while (spies.length) spies.pop()?.mockRestore();
  clearServerAlertsCache();
});

function makeAlertsPayload(): ServerHealthAlertsResponse {
  const ts = new Date(Date.now() - 120_000).toISOString();
  return {
    alerts: [
      {
        AlertId: 'shwarn-1',
        ServerId: 'srv-1',
        Hostname: 'edge-sensor-01',
        CustomerID: 'cust-1',
        AlertType: 'warning',
        ReasonCode: 'events_stale',
        Title: 'Log Flow Stalled: edge-sensor-01 is ONLINE but not sending events',
        Message: 'Connection status is ONLINE, but log delivery stopped.',
        ConnectionStatus: 'online',
        EventFreshnessStatus: 'stale',
        LastHeartbeatAt: ts,
        LastEventAt: new Date(Date.now() - 1_800_000).toISOString(),
        Acknowledged: false,
        CreatedAt: ts,
      },
      {
        AlertId: 'shrec-1',
        ServerId: 'srv-2',
        Hostname: 'edge-sensor-02',
        CustomerID: 'cust-1',
        AlertType: 'recovery',
        ReasonCode: 'recovered',
        Title: 'Recovered: edge-sensor-02 monitoring resumed',
        Message: 'Server heartbeat and telemetry freshness resumed after 10m.',
        ConnectionStatus: 'online',
        EventFreshnessStatus: 'fresh',
        LastHeartbeatAt: ts,
        LastEventAt: ts,
        Acknowledged: true,
        CreatedAt: ts,
      },
    ],
    counts: {
      total: 2,
      unacknowledged: 1,
      warnings: 1,
      recoveries: 1,
      activeWarningServers: 1,
      maintenanceServers: 0,
    },
  };
}

describe('Server Health Alerts, Heartbeat Freshness & Maintenance UI', () => {
  test('serverHealthAlertsStore caches, notifies, and updates unread count on acknowledge', async () => {
    const payload = makeAlertsPayload();
    const getSpy = spyOn(api, 'get').mockResolvedValue({ data: payload } as any);
    const postSpy = spyOn(api, 'post').mockResolvedValue({
      data: { message: 'Alert acknowledged', alertId: 'shwarn-1' },
    } as any);
    spies.push(getSpy, postSpy);

    const seenUnread: number[] = [];
    const unsub = serverHealthAlertsStore.subscribe((snap) => {
      seenUnread.push(snap.data?.counts.unacknowledged ?? -1);
    });

    await serverHealthAlertsStore.fetch(false);
    await serverHealthAlertsStore.fetch(false);
    expect(getSpy).toHaveBeenCalledTimes(1);
    expect(seenUnread).toEqual([1]);

    await serverHealthAlertsStore.acknowledgeOne('shwarn-1');
    unsub();
    expect(postSpy).toHaveBeenCalledWith('/AdminRoutes/servers/health-alerts/shwarn-1/acknowledge');
    expect(seenUnread.includes(0)).toBe(true);
  });

  test('agentService maintenance window helpers hit scoped PUT and DELETE endpoints', async () => {
    const putSpy = spyOn(api, 'put').mockResolvedValue({
      data: { inMaintenance: true, maintenanceReason: 'Patching' },
    } as any);
    const delSpy = spyOn(api, 'delete').mockResolvedValue({
      data: { inMaintenance: false },
    } as any);
    spies.push(putSpy, delSpy);

    await agentService.setServerMaintenance('srv-42', {
      durationMinutes: 60,
      reason: 'Patching',
    });
    expect(putSpy).toHaveBeenCalledWith('/AdminRoutes/servers/srv-42/maintenance', {
      durationMinutes: 60,
      reason: 'Patching',
    });

    await agentService.clearServerMaintenance('srv-42');
    expect(delSpy).toHaveBeenCalledWith('/AdminRoutes/servers/srv-42/maintenance');
    expect(API_ENDPOINTS.SERVER_HEALTH_ALERTS).toBe('/AdminRoutes/servers/health-alerts');
  });

  test('formatRelativeAge formats timestamps safely', () => {
    expect(formatRelativeAge(null)).toBe('Never');
    expect(formatRelativeAge(undefined)).toBe('Never');
    const twoMinsAgo = new Date(Date.now() - 125_000).toISOString();
    expect(formatRelativeAge(twoMinsAgo)).toBe('2m ago');
  });

  test('InfrastructureView and Header wire event freshness, maintenance controls, and live notifications', () => {
    const root = path.resolve(import.meta.dir, '..', '..');
    const infraSrc = fs.readFileSync(path.join(root, 'components', 'views', 'InfrastructureView.tsx'), 'utf8');
    const headerSrc = fs.readFileSync(path.join(root, 'src', 'components', 'layout', 'Header.tsx'), 'utf8');

    expect(infraSrc).toContain('LOGS FRESH');
    expect(infraSrc).toContain('LOGS STALE');
    expect(infraSrc).toContain('Schedule Maintenance');
    expect(infraSrc).toContain('End Maintenance');
    expect(infraSrc).toContain('HEALTH ALERTS');

    expect(headerSrc).toContain('serverHealthAlertsStore');
    expect(headerSrc).toContain('Mark all read');
    expect(headerSrc).not.toContain('0 Unread');
  });
});
