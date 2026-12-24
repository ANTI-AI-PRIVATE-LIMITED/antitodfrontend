import {
  notificationsService,
  type NotificationCategory,
  type NotificationInboxItem,
  type NotificationListParams,
  type NotificationListResponse,
  type NotificationSeverity,
  type NotificationUnreadSummary,
} from './notificationsService';
import { AUTH_CONFIG } from '../../config/config';
import { DEMO_NOTIFICATIONS } from '../../src/data/demo/notifications';
import { isPublicDemo } from '../../src/utils/demoMode';

const STALE_MS = 15_000;
const BROADCAST_CHANNEL_NAME = 'antitode-notifications-sync';
const DEMO_READS_STORAGE_KEY = 'antitode:demo:notification-reads';

export interface NotificationsStoreSnapshot {
  data: NotificationListResponse | null;
  summary: NotificationUnreadSummary | null;
  loading: boolean;
  error: string | null;
  lastFetchedAt: number;
}

type Listener = (snapshot: NotificationsStoreSnapshot) => void;

let state: NotificationsStoreSnapshot = {
  data: null,
  summary: null,
  loading: false,
  error: null,
  lastFetchedAt: 0,
};

let lastQuery: NotificationListParams = { limit: 40, offset: 0 };
let inflightList: Promise<NotificationListResponse | null> | null = null;
let inflightCount: Promise<NotificationUnreadSummary | null> | null = null;
let pollTimer: number | null = null;
let listenersBound = false;
let broadcastChannel: BroadcastChannel | null = null;

const listeners = new Set<Listener>();

function emit(): void {
  const snap = getSnapshot();
  listeners.forEach((fn) => fn(snap));
}

function getSnapshot(): NotificationsStoreSnapshot {
  return { ...state };
}

function hasSessionToken(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.localStorage.getItem(AUTH_CONFIG.TOKEN_KEY) ||
      window.sessionStorage.getItem(AUTH_CONFIG.TOKEN_KEY)
  );
}

function summarizeDemoItems(items: NotificationInboxItem[]): NotificationUnreadSummary {
  const bySeverity: Record<NotificationSeverity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
  const byCategory: Record<NotificationCategory, number> = {
    health: 0,
    agent: 0,
    threat: 0,
    watchlist: 0,
    ticket: 0,
    system: 0,
  };
  let unreadCount = 0;
  let latestAt: string | null = null;
  for (const item of items) {
    if (!item.read) {
      unreadCount += 1;
      bySeverity[item.Severity] += 1;
      byCategory[item.Category] += 1;
      if (!latestAt || item.CreatedAt > latestAt) latestAt = item.CreatedAt;
    }
  }
  return { unreadCount, bySeverity, byCategory, latestAt };
}

function readDemoReadMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DEMO_READS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeDemoReadMap(map: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEMO_READS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function buildDemoListResponse(params: NotificationListParams = {}): NotificationListResponse {
  const readMap = readDemoReadMap();
  const hydrated = DEMO_NOTIFICATIONS.map((item) => {
    const storedAt = readMap[item.NotificationId];
    if (storedAt && !item.read) {
      return { ...item, read: true, readAt: storedAt };
    }
    return item;
  });

  const filtered = hydrated.filter((item) => {
    if (params.category && params.category !== 'all' && item.Category !== params.category) {
      return false;
    }
    if (params.severity && params.severity !== 'all' && item.Severity !== params.severity) {
      return false;
    }
    if (params.unreadOnly && item.read) {
      return false;
    }
    const q = params.search?.trim().toLowerCase();
    if (q) {
      const hay = `${item.Title} ${item.Message} ${item.SourceId ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const summary = summarizeDemoItems(hydrated);
  return {
    notifications: filtered,
    total: filtered.length,
    ...summary,
    limit: params.limit ?? 40,
    offset: params.offset ?? 0,
  };
}

function extractSummary(resp: NotificationListResponse): NotificationUnreadSummary {
  return {
    unreadCount: resp.unreadCount,
    bySeverity: resp.bySeverity,
    byCategory: resp.byCategory,
    latestAt: resp.latestAt,
  };
}

function postCrossTabSync(): void {
  try {
    if (!broadcastChannel && typeof BroadcastChannel !== 'undefined') {
      broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    }
    broadcastChannel?.postMessage({ type: 'notifications-updated', at: Date.now() });
  } catch {
    // Ignore environments without BroadcastChannel
  }
}

function attachGlobalSyncListeners(): void {
  if (typeof window === 'undefined' || listenersBound) return;
  listenersBound = true;

  const refreshVisible = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (listeners.size === 0) return;
    void notificationsStore.syncUnreadCount(true);
  };

  window.addEventListener('focus', refreshVisible);
  window.addEventListener('online', refreshVisible);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', refreshVisible);
  }
  window.addEventListener('storage', (e) => {
    if (e.key === DEMO_READS_STORAGE_KEY && isPublicDemo()) {
      void notificationsStore.fetch(true, lastQuery);
    }
  });
  window.addEventListener('auth-changed', () => {
    if (!hasSessionToken() && !isPublicDemo()) {
      notificationsStore.reset();
    } else {
      void notificationsStore.fetch(true, lastQuery);
    }
  });

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      broadcastChannel.onmessage = () => {
        if (listeners.size > 0) {
          void notificationsStore.fetch(true, lastQuery);
        }
      };
    }
  } catch {
    // Fallback cleanly to window focus/interval polling
  }
}

function ensurePolling(): void {
  if (typeof window === 'undefined') return;
  attachGlobalSyncListeners();
  if (pollTimer === null && listeners.size > 0) {
    pollTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void notificationsStore.syncUnreadCount();
    }, STALE_MS);
  }
}

function teardownPollingIfIdle(): void {
  if (listeners.size === 0 && pollTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
}

export const notificationsStore = {
  getCached(): NotificationsStoreSnapshot {
    return getSnapshot();
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    listener(getSnapshot());
    ensurePolling();
    return () => {
      listeners.delete(listener);
      teardownPollingIfIdle();
    };
  },

  reset(): void {
    state = {
      data: null,
      summary: null,
      loading: false,
      error: null,
      lastFetchedAt: 0,
    };
    emit();
  },

  async fetch(
    force = false,
    params: NotificationListParams = lastQuery
  ): Promise<NotificationListResponse | null> {
    const queryChanged =
      JSON.stringify(params) !== JSON.stringify(lastQuery);
    lastQuery = { ...params };

    if (isPublicDemo()) {
      const demo = buildDemoListResponse(params);
      state = {
        data: demo,
        summary: extractSummary(demo),
        loading: false,
        error: null,
        lastFetchedAt: Date.now(),
      };
      emit();
      return demo;
    }

    if (!hasSessionToken()) return null;

    const fresh =
      state.data !== null &&
      !queryChanged &&
      Date.now() - state.lastFetchedAt < STALE_MS;
    if (!force && fresh) {
      return state.data;
    }
    if (inflightList && !force) return inflightList;

    state = { ...state, loading: state.data === null, error: null };
    emit();

    inflightList = notificationsService
      .list(params)
      .then((res) => {
        state = {
          data: res,
          summary: extractSummary(res),
          loading: false,
          error: null,
          lastFetchedAt: Date.now(),
        };
        emit();
        return res;
      })
      .catch((err) => {
        state = {
          ...state,
          loading: false,
          error: err instanceof Error ? err.message : 'Failed to load notifications',
        };
        emit();
        return state.data;
      })
      .finally(() => {
        inflightList = null;
      });

    return inflightList;
  },

  async syncUnreadCount(refreshListIfChanged = false): Promise<NotificationUnreadSummary | null> {
    if (isPublicDemo()) {
      return this.fetch(true, lastQuery).then((r) => (r ? extractSummary(r) : null));
    }
    if (!hasSessionToken()) return null;
    if (inflightCount) return inflightCount;

    inflightCount = notificationsService
      .getUnreadCount()
      .then((summary) => {
        const prevCount = state.summary?.unreadCount;
        const prevLatest = state.summary?.latestAt;
        const changed = prevCount !== summary.unreadCount || prevLatest !== summary.latestAt;

        state = {
          ...state,
          summary,
          lastFetchedAt: state.data ? state.lastFetchedAt : Date.now(),
        };
        emit();

        // When another device reads or creates a notification, refresh the cached inbox list too
        if (changed && (refreshListIfChanged || state.data !== null)) {
          void this.fetch(true, lastQuery);
        }
        return summary;
      })
      .catch(() => state.summary)
      .finally(() => {
        inflightCount = null;
      });

    return inflightCount;
  },

  async markRead(notificationId: string): Promise<void> {
    const readAt = new Date().toISOString();

    if (isPublicDemo()) {
      const readMap = readDemoReadMap();
      readMap[notificationId] = readAt;
      writeDemoReadMap(readMap);
      const demo = buildDemoListResponse(lastQuery);
      state = {
        ...state,
        data: demo,
        summary: extractSummary(demo),
        lastFetchedAt: Date.now(),
      };
      emit();
      postCrossTabSync();
      return;
    }

    if (!hasSessionToken()) return;

    // Optimistic read-receipt update
    const prevState = state;
    if (state.data) {
      const nextItems = state.data.notifications.map((n) =>
        n.NotificationId === notificationId && !n.read ? { ...n, read: true, readAt } : n
      );
      const wasUnread = state.data.notifications.some(
        (n) => n.NotificationId === notificationId && !n.read
      );
      const nextUnreadCount = Math.max(0, (state.summary?.unreadCount ?? 0) - (wasUnread ? 1 : 0));
      state = {
        ...state,
        data: { ...state.data, notifications: nextItems, unreadCount: nextUnreadCount },
        summary: state.summary ? { ...state.summary, unreadCount: nextUnreadCount } : state.summary,
      };
      emit();
    }

    try {
      const res = await notificationsService.markRead(notificationId);
      const serverSummary: NotificationUnreadSummary = {
        unreadCount: res.unreadCount,
        bySeverity: res.bySeverity,
        byCategory: res.byCategory,
        latestAt: res.latestAt,
      };
      state = {
        ...state,
        summary: serverSummary,
        data: state.data
          ? {
              ...state.data,
              ...serverSummary,
              notifications: state.data.notifications.map((n) =>
                n.NotificationId === notificationId ? { ...n, read: true, readAt: res.readAt } : n
              ),
            }
          : state.data,
        lastFetchedAt: Date.now(),
      };
      emit();
      postCrossTabSync();
    } catch {
      state = prevState;
      emit();
    }
  },

  async markAllRead(category?: string): Promise<void> {
    const readAt = new Date().toISOString();

    if (isPublicDemo()) {
      const readMap = readDemoReadMap();
      for (const item of DEMO_NOTIFICATIONS) {
        if (
          (!category || category === 'all' || item.Category === category) &&
          !item.read &&
          !readMap[item.NotificationId]
        ) {
          readMap[item.NotificationId] = readAt;
        }
      }
      writeDemoReadMap(readMap);
      const demo = buildDemoListResponse(lastQuery);
      state = {
        ...state,
        data: demo,
        summary: extractSummary(demo),
        lastFetchedAt: Date.now(),
      };
      emit();
      postCrossTabSync();
      return;
    }

    if (!hasSessionToken()) return;

    try {
      const res = await notificationsService.markAllRead(category);
      const serverSummary: NotificationUnreadSummary = {
        unreadCount: res.unreadCount,
        bySeverity: res.bySeverity,
        byCategory: res.byCategory,
        latestAt: res.latestAt,
      };
      state = {
        ...state,
        summary: serverSummary,
        data: state.data
          ? {
              ...state.data,
              ...serverSummary,
              notifications: state.data.notifications.map((n) =>
                !category || category === 'all' || n.Category === category
                  ? { ...n, read: true, readAt: n.readAt ?? res.readAt }
                  : n
              ),
            }
          : state.data,
        lastFetchedAt: Date.now(),
      };
      emit();
      postCrossTabSync();
    } catch {
      void this.fetch(true, lastQuery);
    }
  },
};
