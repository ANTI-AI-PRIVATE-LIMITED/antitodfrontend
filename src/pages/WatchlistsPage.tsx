import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Eye, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import WorkspaceState from '../components/common/WorkspaceState';
import PageHeader from '../components/layout/PageHeader';
import { handleApiError } from '../../api/client';
import {
  watchlistService,
  type WatchlistItem,
  type WatchlistItemType,
  type WatchlistMatch,
  type WatchlistTrigger,
} from '../../api/services/watchlistService';

const TYPES: Array<{ id: WatchlistItemType; label: string; placeholder: string }> = [
  { id: 'domain', label: 'Domain', placeholder: 'example.com' },
  { id: 'ip', label: 'IP address', placeholder: '203.0.113.7' },
  { id: 'actor', label: 'Threat actor', placeholder: 'lockbit' },
  { id: 'cve', label: 'Vulnerability', placeholder: 'CVE-2026-12345' },
];

const TRIGGERS: Array<{ id: WatchlistTrigger; label: string }> = [
  { id: 'new_source', label: 'New listing' },
  { id: 'severity_change', label: 'Severity change' },
  { id: 'threat_change', label: 'Classification change' },
];

const typeLabel = (type: WatchlistItemType) => TYPES.find((t) => t.id === type)?.label ?? type;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : 'not yet');

const describeChange = (c: WatchlistMatch['Changes'][number]) =>
  c.trigger === 'new_source'
    ? `Listed by ${c.source} (${c.to})`
    : `${c.source}: ${c.trigger === 'severity_change' ? 'severity' : 'classification'} ${c.from || 'none'} → ${c.to || 'none'}`;

export default function WatchlistsPage() {
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [matches, setMatches] = useState<WatchlistMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [type, setType] = useState<WatchlistItemType>('domain');
  const [value, setValue] = useState('');
  const [triggers, setTriggers] = useState<WatchlistTrigger[]>(TRIGGERS.map((t) => t.id));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await watchlistService.list();
      setItems(data.items);
      setMatches(data.matches);
      setError(null);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const mutate = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
      await load();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAdd = (event: React.FormEvent) => {
    event.preventDefault();
    if (!value.trim() || !triggers.length) return;
    void mutate(async () => {
      await watchlistService.add({ type, value: value.trim(), triggers });
      setValue('');
    });
  };

  const toggle = (list: WatchlistTrigger[], id: WatchlistTrigger) =>
    list.includes(id) ? list.filter((t) => t !== id) : [...list, id];

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--at-bg)]">
      <PageHeader
        breadcrumbs={[{ label: 'System' }, { label: 'Threat Watchlists' }]}
        title="Threat Watchlists"
        description="Your private list of domains, IPs, actors and CVEs. You are notified when the threat sources change."
        actions={
          <button type="button" onClick={() => void load()} disabled={loading} className="at-btn at-btn-secondary at-btn-sm">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        }
      />

      {error && (
        <div role="alert" className="mx-4 sm:mx-6 mt-3 flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          <AlertTriangle size={14} />
          <span>{error}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setError(null)} className="ml-auto">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-4">
        <form onSubmit={handleAdd} className="rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              aria-label="Type"
              value={type}
              onChange={(e) => setType(e.target.value as WatchlistItemType)}
              className="rounded-lg border border-[var(--at-border)] bg-[var(--at-bg)] px-3 py-2 text-sm text-[var(--at-text)]"
            >
              {TYPES.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
            <input
              aria-label="Value to watch"
              value={value}
              maxLength={255}
              onChange={(e) => setValue(e.target.value)}
              placeholder={TYPES.find((t) => t.id === type)?.placeholder}
              className="flex-1 rounded-lg border border-[var(--at-border)] bg-[var(--at-bg)] px-3 py-2 text-sm text-[var(--at-text)]"
            />
            <button type="submit" disabled={busy || !value.trim() || !triggers.length} className="at-btn at-btn-primary at-btn-sm">
              <Plus size={13} /> Watch
            </button>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-neutral-400">
            <span>Alert me on:</span>
            {TRIGGERS.map((t) => (
              <label key={t.id} className="flex items-center gap-1.5">
                <input type="checkbox" checked={triggers.includes(t.id)} onChange={() => setTriggers(toggle(triggers, t.id))} />
                {t.label}
              </label>
            ))}
          </div>
        </form>

        {!items.length ? (
          loading ? (
            <div className="workspace-state" role="status">Loading watchlist…</div>
          ) : !error ? (
            <WorkspaceState icon={<Eye />} title="Nothing watched yet" description="Add a domain, IP, threat actor or CVE to be told when it changes." />
          ) : null
        ) : (
          items.map((item) => {
            const history = matches.filter((m) => m.ItemId === item.ItemId);
            return (
              <div key={item.ItemId} className="rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--at-text)] break-all">{item.Value}</div>
                    <div className="text-[11px] text-neutral-500">
                      {typeLabel(item.ItemType)} · {Object.keys(item.State).length} sources · checked {when(item.LastCheckedAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Stop watching ${item.Value}`}
                    disabled={busy}
                    onClick={() => void mutate(() => watchlistService.remove(item.ItemId))}
                    className="at-btn at-btn-ghost at-btn-sm"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-neutral-400">
                  {TRIGGERS.map((t) => (
                    <label key={t.id} className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={item.Triggers.includes(t.id)}
                        // The last trigger stays on; remove the item to stop all alerts.
                        disabled={busy || (item.Triggers.length === 1 && item.Triggers[0] === t.id)}
                        onChange={() => void mutate(() => watchlistService.updateTriggers(item.ItemId, toggle(item.Triggers, t.id)))}
                      />
                      {t.label}
                    </label>
                  ))}
                </div>
                {history.length > 0 && (
                  <ul className="border-t border-[var(--at-border)] pt-2 space-y-1">
                    {history.slice(0, 5).map((match) => (
                      <li key={match.MatchId} className="text-xs text-neutral-300">
                        <span className="font-mono uppercase text-[10px] mr-2">{match.Severity}</span>
                        {match.Changes.map(describeChange).join('; ')}
                        <span className="text-neutral-500"> · {when(match.CreatedAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
