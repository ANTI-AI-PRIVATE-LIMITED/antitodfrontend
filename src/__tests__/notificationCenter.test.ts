import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import fs from 'fs';
import path from 'path';
import apiClient from '../../api/client';
import { API_ENDPOINTS, AUTH_CONFIG } from '../../config/config';
import { notificationsService } from '../../api/services/notificationsService';
import { notificationsStore } from '../../api/services/notificationsStore';
import { routeForView, viewForPath, isKnownRoute } from '../data/routes';
import { DEMO_NOTIFICATIONS } from '../data/demo/notifications';

function installMockWindow(initialStorage: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initialStorage));
  const listeners: Record<string, Array<(ev: any) => void>> = {};

  (globalThis as any).window = {
    location: { pathname: '/notifications', search: '' },
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
    sessionStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
    addEventListener: (name: string, fn: (ev: any) => void) => {
      listeners[name] = listeners[name] || [];
      listeners[name].push(fn);
    },
    removeEventListener: () => {},
    dispatchEvent: () => true,
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout,
    clearTimeout,
  };
  return { store };
}

describe('01 Notification Center Frontend — Routes, API, Store & Cross-Device Sync', () => {
  const spies: Array<{ mockRestore: () => void }> = [];
  const origWindow = (globalThis as any).window;

  afterEach(() => {
    while (spies.length) spies.pop()?.mockRestore();
    notificationsStore.reset();
    if (origWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = origWindow;
    }
  });

  test('routes and API endpoints are registered cleanly for Notification Center and deep links', () => {
    expect(routeForView('notifications')).toBe('/notifications');
    expect(viewForPath('/notifications')).toBe('notifications');
    expect(isKnownRoute('/notifications')).toBe(true);
    expect(viewForPath('/log-analysis?ip=185.220.101.4')).toBe('analysis');
    expect(viewForPath('/infrastructure?server=srv-1')).toBe('infrastructure');
    expect(viewForPath('/support-tickets?ticket=tkt-1')).toBe('support_tickets');

    expect(API_ENDPOINTS.NOTIFICATIONS_LIST).toBe('/AdminRoutes/notifications');
    expect(API_ENDPOINTS.NOTIFICATIONS_UNREAD_COUNT).toBe('/AdminRoutes/notifications/unread-count');
    expect(API_ENDPOINTS.NOTIFICATIONS_READ_ALL).toBe('/AdminRoutes/notifications/read-all');
  });

  test('notificationsService hits exact endpoints and notificationsStore syncs server unread count across devices', async () => {
    installMockWindow({ [AUTH_CONFIG.TOKEN_KEY]: 'device-b-token' });

    // Server initially has 2 unread notifications; then Device A reads ntf-1, reducing unreadCount to 1
    let serverRead = false;

    const getSpy = spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === API_ENDPOINTS.NOTIFICATIONS_LIST) {
        return {
          data: {
            notifications: [
              {
                ...DEMO_NOTIFICATIONS[0],
                NotificationId: 'ntf-1',
                read: serverRead,
                readAt: serverRead ? '2026-12-24T10:05:00.000Z' : null,
              },
              {
                ...DEMO_NOTIFICATIONS[1],
                NotificationId: 'ntf-2',
                read: false,
                readAt: null,
              },
            ],
            total: 2,
            unreadCount: serverRead ? 1 : 2,
            bySeverity: { critical: serverRead ? 0 : 1, high: 1, medium: 0, low: 0, info: 0 },
            byCategory: { threat: serverRead ? 0 : 1, health: 1, agent: 0, watchlist: 0, ticket: 0, system: 0 },
            latestAt: DEMO_NOTIFICATIONS[0].CreatedAt,
            limit: 40,
            offset: 0,
          },
        } as any;
      }
      if (url === API_ENDPOINTS.NOTIFICATIONS_UNREAD_COUNT) {
        return {
          data: {
            unreadCount: serverRead ? 1 : 2,
            bySeverity: { critical: serverRead ? 0 : 1, high: 1, medium: 0, low: 0, info: 0 },
            byCategory: { threat: serverRead ? 0 : 1, health: 1, agent: 0, watchlist: 0, ticket: 0, system: 0 },
            latestAt: DEMO_NOTIFICATIONS[0].CreatedAt,
          },
        } as any;
      }
      throw new Error(`Unexpected GET ${url}`);
    });
    spies.push(getSpy);

    const postSpy = spyOn(apiClient, 'post').mockImplementation(async (url: string) => {
      if (url === '/AdminRoutes/notifications/ntf-1/read') {
        serverRead = true;
        return {
          data: {
            message: 'Notification marked as read',
            notificationId: 'ntf-1',
            readAt: '2026-12-24T10:05:00.000Z',
            unreadCount: 1,
            bySeverity: { critical: 0, high: 1, medium: 0, low: 0, info: 0 },
            byCategory: { threat: 0, health: 1, agent: 0, watchlist: 0, ticket: 0, system: 0 },
            latestAt: DEMO_NOTIFICATIONS[0].CreatedAt,
          },
        } as any;
      }
      if (url === API_ENDPOINTS.NOTIFICATIONS_READ_ALL) {
        serverRead = true;
        return {
          data: {
            message: 'Notifications marked as read',
            updated: 1,
            readAt: '2026-12-24T10:06:00.000Z',
            unreadCount: 0,
            bySeverity: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
            byCategory: { threat: 0, health: 0, agent: 0, watchlist: 0, ticket: 0, system: 0 },
            latestAt: null,
          },
        } as any;
      }
      throw new Error(`Unexpected POST ${url}`);
    });
    spies.push(postSpy);

    // 1. Initial load shows 2 unread
    await notificationsStore.fetch(true);
    expect(notificationsStore.getCached().summary?.unreadCount).toBe(2);

    // 2. Simulate Device A marking ntf-1 read on server, then Device B calling syncUnreadCount
    serverRead = true;
    await notificationsStore.syncUnreadCount(true);
    expect(notificationsStore.getCached().summary?.unreadCount).toBe(1);

    // 3. Verify markRead / markAllRead service endpoints
    serverRead = false;
    await notificationsService.markRead('ntf-1');
    expect(serverRead).toBe(true);
    const allRes = await notificationsService.markAllRead();
    expect(allRes.unreadCount).toBe(0);
  });

  test('UI wiring includes NotificationCenterPage, Header store integration, and deep-link handlers', () => {
    const root = path.resolve(import.meta.dir, '..', '..');
    const pageSrc = fs.readFileSync(path.join(root, 'src', 'pages', 'NotificationCenterPage.tsx'), 'utf8');
    const headerSrc = fs.readFileSync(path.join(root, 'src', 'components', 'layout', 'Header.tsx'), 'utf8');
    const routerSrc = fs.readFileSync(path.join(root, 'src', 'components', 'ViewRouter.tsx'), 'utf8');
    const analysisSrc = fs.readFileSync(path.join(root, 'src', 'pages', 'AnalysisPage.tsx'), 'utf8');

    expect(pageSrc).toContain('Notification Center');
    expect(pageSrc).toContain('Mark all read');
    expect(headerSrc).toContain('notificationsStore');
    expect(headerSrc).toContain('Open Notification Center');
    expect(routerSrc).toContain("case 'notifications':");
    expect(analysisSrc).toContain(".get('ip')");
  });
});
