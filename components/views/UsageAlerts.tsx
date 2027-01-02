import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { billingService, type BillingUsage, type UsageThresholds } from '../../api/services/billingService';
import { handleApiError } from '../../api/client';

const resources = [
  ['honeypots', 'Honeypots'],
  ['eventsThisMonth', 'Monthly events'],
  ['users', 'Team seats'],
] as const;

export default function UsageAlerts({ usage }: { usage: BillingUsage['usage'] }) {
  const [saved, setSaved] = useState<UsageThresholds>();
  const [draft, setDraft] = useState<UsageThresholds>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    setError('');
    billingService.getUsageAlerts().then(data => {
      if (active) { setSaved(data); setDraft(data); }
    }).catch(err => { if (active) setError(handleApiError(err)); });
    return () => { active = false; };
  }, [retry]);

  const dirty = resources.some(([key]) => draft?.[key] !== saved?.[key]);
  const valid = draft && Object.values(draft).every(n => n === null || (Number.isInteger(n) && n >= 1 && n <= 100));
  function change(key: keyof UsageThresholds, value: number | null) {
    if (draft) setDraft({ ...draft, [key]: value });
    setNotice('');
    setError('');
  }

  async function save() {
    if (!draft || !valid || busy || !dirty) return;
    setBusy(true);
    setError('');
    try {
      const data = await billingService.saveUsageAlerts(draft);
      setSaved(data);
      setDraft(data);
      setNotice('Usage alerts saved.');
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Usage alerts" className="rounded-2xl border border-neutral-800 bg-[#0c0d10] p-5 space-y-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><Bell size={16} className="text-accent" />Usage alerts</h2>
      <p className="text-xs leading-5 text-neutral-400">
        Billing admins get an in-app notice when usage reaches each threshold. We check every five minutes.
        Alerts repeat only after usage drops below the threshold or a new period starts.
      </p>
      {draft ? (
        <form onSubmit={event => { event.preventDefault(); void save(); }}>
          <div className="grid gap-3 lg:grid-cols-3">
            {resources.map(([key, label]) => {
              const n = draft[key];
              const limit = (usage?.[key] ?? (key === 'honeypots' ? usage?.servers : undefined))?.limit;
              const enabled = n !== null;
              return (
                <div key={key} className="rounded-xl border border-neutral-800 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs text-neutral-200">
                      <input type="checkbox" checked={enabled} disabled={busy}
                        onChange={e => change(key, e.target.checked ? saved?.[key] ?? 80 : null)} />
                      {label}
                    </label>
                    <label className="flex items-center gap-1 text-xs text-neutral-400">
                      <input type="number" min={1} max={100} step={1} required aria-label={label + ' threshold percentage'}
                        disabled={busy || !enabled} value={n || ''} placeholder="Off"
                        className="w-20 rounded-lg border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-right text-white disabled:opacity-50"
                        onChange={e => change(key, Number(e.target.value))} />
                      %
                    </label>
                  </div>
                  {enabled && limit && Number.isInteger(n) && n > 0 && n <= 100 ? (
                    <p className="mt-2 text-xs text-neutral-400">Notify at {Math.ceil(limit * n / 100).toLocaleString()} of {limit.toLocaleString()}</p>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className="at-btn at-btn-primary at-btn-sm" disabled={!dirty || !valid || busy} type="submit">
              {busy ? 'Saving…' : 'Save alerts'}
            </button>
            <span role="status" className="text-xs text-neutral-300">{valid ? notice : 'Enter a whole percentage from 1 to 100.'}</span>
          </div>
        </form>
      ) : !error && <p role="status" className="text-xs text-neutral-400">Loading alerts…</p>}
      {error && <p role="alert" className="text-xs text-rose-300">{error} {!draft && <button className="underline" onClick={() => setRetry(retry + 1)}>Retry</button>}</p>}
    </section>
  );
}
