import { describe, expect, spyOn, test, afterEach } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import apiClient from '../../api/client';
import { API_ENDPOINTS } from '../../config/config';
import { sessionsService } from '../../api/services/sessionsService';

const ROOT = path.resolve(import.meta.dir, '../..');

describe('32 Session Management Frontend — Endpoints, Service & Settings Wiring', () => {
  const spies: Array<{ mockRestore: () => void }> = [];

  afterEach(() => {
    while (spies.length) spies.pop()?.mockRestore();
  });

  test('registers all /AdminRoutes/me/sessions endpoints cleanly', () => {
    expect(API_ENDPOINTS.SESSIONS_LIST).toBe('/AdminRoutes/me/sessions');
    expect(API_ENDPOINTS.SESSION_REVOKE).toBe('/AdminRoutes/me/sessions/:sessionId');
    expect(API_ENDPOINTS.SESSIONS_REVOKE_OTHERS).toBe('/AdminRoutes/me/sessions/revoke-others');
  });

  test('sessionsService.listSessions returns the active device list', async () => {
    spies.push(
      spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
        expect(url).toBe(API_ENDPOINTS.SESSIONS_LIST);
        return {
          data: {
            total: 2,
            sessions: [
              { sessionId: 'sess-1', device: 'Chrome on macOS', ipAddress: '203.0.113.9', isCurrent: true, signedInAt: '2026-12-26T00:00:00.000Z', lastActiveAt: '2026-12-26T00:00:00.000Z', expiresAt: null },
              { sessionId: 'sess-2', device: 'Safari on iOS', ipAddress: '198.51.100.4', isCurrent: false, signedInAt: '2026-12-25T00:00:00.000Z', lastActiveAt: '2026-12-25T00:00:00.000Z', expiresAt: null },
            ],
          },
        } as any;
      })
    );
    const res = await sessionsService.listSessions();
    expect(res.total).toBe(2);
    expect(res.sessions[0].isCurrent).toBe(true);
    expect(res.sessions[1].device).toBe('Safari on iOS');
  });

  test('sessionsService.revokeSession DELETEs the specific session by ID', async () => {
    spies.push(
      spyOn(apiClient, 'delete').mockImplementation(async (url: string) => {
        expect(url).toBe('/AdminRoutes/me/sessions/sess-2');
        return { data: { message: 'Session revoked', sessionId: 'sess-2' } } as any;
      })
    );
    await sessionsService.revokeSession('sess-2');
  });

  test('sessionsService.revokeOtherSessions POSTs to the revoke-others endpoint', async () => {
    spies.push(
      spyOn(apiClient, 'post').mockImplementation(async (url: string) => {
        expect(url).toBe(API_ENDPOINTS.SESSIONS_REVOKE_OTHERS);
        return { data: { message: 'Other sessions revoked', revoked: 3 } } as any;
      })
    );
    const res = await sessionsService.revokeOtherSessions();
    expect(res.revoked).toBe(3);
  });

  test('SettingsView wires the sessions service into the Security tab with inline (not native) confirmation', () => {
    const settingsSrc = fs.readFileSync(path.join(ROOT, 'components/views/SettingsView.tsx'), 'utf8');

    expect(settingsSrc).toContain('sessionsService');
    expect(settingsSrc).toContain('Active Sessions');
    expect(settingsSrc).toContain('This device');
    expect(settingsSrc).toContain('pendingRevokeId');
    expect(settingsSrc).toContain('revokeOtherSessions');
    expect(settingsSrc).not.toMatch(/\bwindow\.(alert|confirm)\s*\(/);
  });
});
