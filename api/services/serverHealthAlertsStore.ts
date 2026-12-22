import {
  agentService,
  type ServerHealthAlertItem,
  type ServerHealthAlertsResponse,
} from './agentService';

export interface ServerAlertsStoreSnapshot {
  data: ServerHealthAlertsResponse | null;
  error: string | null;
  fetchedAt: number;
}

const CACHE_TTL_MS = 20_000;

let snapshot: ServerAlertsStoreSnapshot = {
  data: null,
  error: null,
  fetchedAt: 0,
};
let inFlight: Promise<ServerAlertsStoreSnapshot> | null = null;
const listeners = new Set<(snap: ServerAlertsStoreSnapshot) => void>();

function notify(): void {
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function clearServerAlertsCache(): void {
  snapshot = { data: null, error: null, fetchedAt: 0 };
  inFlight = null;
}

export function formatRelativeAge(iso?: string | null): string {
  if (!iso) return 'Never';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Never';
  const diffSec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ${min % 60}m ago`;
  const days = Math.floor(hr / 24);
  return `${days}d ago`;
}

export const serverHealthAlertsStore = {
  getCached(): ServerAlertsStoreSnapshot {
    return snapshot;
  },

  subscribe(listener: (snap: ServerAlertsStoreSnapshot) => void): () => void {
    listeners.add(listener);
    if (snapshot.fetchedAt > 0) listener(snapshot);
    return () => listeners.delete(listener);
  },

  async fetch(force = false): Promise<ServerAlertsStoreSnapshot> {
    const now = Date.now();
    if (!force && snapshot.data && now - snapshot.fetchedAt < CACHE_TTL_MS) {
      return snapshot;
    }
    if (inFlight) return inFlight;

    inFlight = (async () => {
      try {
        const data = await agentService.listServerHealthAlerts({ limit: 40 });
        snapshot = { data, error: null, fetchedAt: Date.now() };
      } catch (err: any) {
        snapshot = {
          data: snapshot.data,
          error: err?.response?.data?.message || err?.message || 'Unable to load alerts',
          fetchedAt: Date.now(),
        };
      } finally {
        inFlight = null;
        notify();
      }
      return snapshot;
    })();

    return inFlight;
  },

  async acknowledgeOne(alertId: string): Promise<void> {
    await agentService.acknowledgeServerHealthAlert(alertId);
    if (snapshot.data) {
      const nextAlerts = snapshot.data.alerts.map((a: ServerHealthAlertItem) =>
        a.AlertId === alertId ? { ...a, Acknowledged: true, AcknowledgedAt: new Date().toISOString() } : a
      );
      const nextUnread = nextAlerts.filter((a) => !a.Acknowledged).length;
      snapshot = {
        ...snapshot,
        data: {
          ...snapshot.data,
          alerts: nextAlerts,
          counts: { ...snapshot.data.counts, unacknowledged: nextUnread },
        },
      };
      notify();
    }
    await this.fetch(true);
  },

  async acknowledgeAll(): Promise<void> {
    await agentService.acknowledgeAllServerHealthAlerts();
    if (snapshot.data) {
      const nowIso = new Date().toISOString();
      snapshot = {
        ...snapshot,
        data: {
          ...snapshot.data,
          alerts: snapshot.data.alerts.map((a) => ({
            ...a,
            Acknowledged: true,
            AcknowledgedAt: a.AcknowledgedAt ?? nowIso,
          })),
          counts: { ...snapshot.data.counts, unacknowledged: 0 },
        },
      };
      notify();
    }
    await this.fetch(true);
  },
};
