import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Megaphone,
  Pause,
  Play,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  campaignService,
  type CampaignPlatform,
  type CampaignRow,
} from '../../api/services/campaignService';
import { accountService } from '../../api/services/accountService';
import { handleApiError } from '../../api/client';

const PLATFORM_LABELS: Record<CampaignPlatform, string> = {
  producthunt: 'Product Hunt',
  twitter: 'Twitter / X',
  linkedin: 'LinkedIn',
  reddit: 'Reddit',
  hackernews: 'Hacker News',
  other: 'Other',
};

const fieldBaseClass =
  'bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-white font-mono text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-50';
const inputClass = `w-full ${fieldBaseClass}`;
const labelClass = 'block text-[11px] font-mono font-bold text-neutral-400 uppercase tracking-wider mb-1.5';

function formatShortDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(parsed);
}

export const CampaignsView: React.FC = () => {
  const [hasSession, setHasSession] = useState(accountService.hasSuperAdminSession());
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [platform, setPlatform] = useState<CampaignPlatform>('producthunt');
  const [landingUrl, setLandingUrl] = useState('');

  const flash = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 3000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await campaignService.listCampaigns();
      setCampaigns(data.campaigns || []);
      setHasSession(true);
    } catch (err) {
      setError(handleApiError(err));
      setHasSession(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasSession) void load();
  }, [hasSession, load]);

  const totals = useMemo(() => {
    return campaigns.reduce(
      (acc, c) => {
        acc.clicks += c.stats.clicks;
        acc.pageviews += c.stats.pageviews;
        acc.signups += c.stats.signups;
        return acc;
      },
      { clicks: 0, pageviews: 0, signups: 0 }
    );
  }, [campaigns]);

  const resetCreate = () => {
    setName('');
    setPlatform('producthunt');
    setLandingUrl('');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Campaign name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await campaignService.createCampaign({
        Name: name.trim(),
        Platform: platform,
        LandingUrl: landingUrl.trim() || undefined,
      });
      setShowCreate(false);
      resetCreate();
      flash('Campaign created');
      await load();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (campaign: CampaignRow) => {
    setSaving(true);
    setError(null);
    try {
      const next = campaign.Status === 'active' ? 'paused' : 'active';
      await campaignService.updateCampaignStatus(campaign.CampaignId, next);
      flash(next === 'active' ? 'Campaign resumed' : 'Campaign paused');
      await load();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const copyLink = async (campaign: CampaignRow) => {
    try {
      await navigator.clipboard.writeText(campaign.trackingLink);
      setCopiedSlug(campaign.Slug);
      setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      /* clipboard not available, ignore */
    }
  };

  if (!hasSession) {
    return (
      <div className="flex-1 min-h-0 w-full flex items-center justify-center p-6">
        <div className="max-w-md w-full p-8 rounded-2xl border border-neutral-800 bg-[#0c0d10] text-center shadow-2xl">
          <div className="w-12 h-12 mx-auto rounded-xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center mb-4">
            <Megaphone size={22} />
          </div>
          <h2 className="text-lg font-bold text-white mb-2">SuperAdmin session required</h2>
          <p className="text-xs text-neutral-400">
            Campaign management shares the SuperAdmin session with Tenant Accounts. Unlock it from
            the Tenant Accounts page, then come back here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar">
      <div className="w-full p-6 md:p-8 pb-12 space-y-6 max-w-7xl mx-auto">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-neutral-800/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-accent/10 border border-accent/20 text-accent flex items-center justify-center">
              <Megaphone size={18} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight">Launch Campaigns</h1>
              <p className="text-xs text-neutral-400">
                Trackable links and CTR for the beta launch across Product Hunt and other platforms
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void load()} disabled={loading} className="at-btn at-btn-secondary at-btn-sm">
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                resetCreate();
                setShowCreate(true);
                setError(null);
              }}
              className="at-btn at-btn-primary at-btn-sm"
            >
              <Plus size={12} /> New campaign
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 max-w-4xl">
          {[
            { label: 'Campaigns', value: campaigns.length },
            { label: 'Clicks', value: totals.clicks },
            { label: 'Pageviews', value: totals.pageviews },
            { label: 'Signups', value: totals.signups },
          ].map((s) => (
            <div key={s.label} className="border border-neutral-800 bg-[#0c0d10] rounded-xl px-4 py-3">
              <div className="text-[11px] uppercase tracking-wider text-neutral-400 font-mono">{s.label}</div>
              <div className="text-xl font-bold text-white font-mono mt-1">{s.value}</div>
            </div>
          ))}
        </div>

        {error && (
          <div className="p-3 bg-red-950/30 border border-red-500/40 rounded-xl flex gap-2 items-start">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <p className="text-red-200 text-xs font-mono flex-1">{error}</p>
            <button type="button" onClick={() => setError(null)} className="text-red-400">
              <X size={14} />
            </button>
          </div>
        )}
        {success && (
          <div className="p-3 bg-emerald-950/30 border border-emerald-500/40 rounded-xl flex gap-2 items-center">
            <Check className="w-4 h-4 text-emerald-400" />
            <p className="text-emerald-200 text-xs font-mono">{success}</p>
          </div>
        )}

        <div className="overflow-x-auto border border-neutral-800 bg-[#0c0d10] rounded-2xl">
          <table className="w-full text-left text-sm font-mono">
            <thead className="bg-neutral-950/70 text-neutral-400 text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Platform</th>
                <th className="px-4 py-3">Tracking link</th>
                <th className="px-4 py-3">Clicks</th>
                <th className="px-4 py-3">Pageviews</th>
                <th className="px-4 py-3">Signups</th>
                <th className="px-4 py-3">CTR</th>
                <th className="px-4 py-3">Conv.</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/60">
              {campaigns.length === 0 && !loading && (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-neutral-500 text-xs">
                    No campaigns yet. Create one for Product Hunt or another launch channel.
                  </td>
                </tr>
              )}
              {campaigns.map((c) => (
                <tr key={c.CampaignId} className="hover:bg-neutral-900/40">
                  <td className="px-4 py-3">
                    <div className="text-white">{c.Name}</div>
                    <div className="text-[11px] text-neutral-500">{formatShortDate(c.CreatedAt)}</div>
                  </td>
                  <td className="px-4 py-3 text-neutral-300">{PLATFORM_LABELS[c.Platform] || c.Platform}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => void copyLink(c)}
                      className="flex items-center gap-1.5 text-accent hover:underline text-xs"
                      title={c.trackingLink}
                    >
                      <Copy size={12} />
                      {copiedSlug === c.Slug ? 'Copied!' : `/r/${c.Slug}`}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-neutral-300">{c.stats.clicks}</td>
                  <td className="px-4 py-3 text-neutral-300">{c.stats.pageviews}</td>
                  <td className="px-4 py-3 text-neutral-300">{c.stats.signups}</td>
                  <td className="px-4 py-3 text-neutral-300">{c.stats.ctr}%</td>
                  <td className="px-4 py-3 text-neutral-300">{c.stats.conversionRate}%</td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        c.Status === 'active'
                          ? 'text-emerald-400 text-xs'
                          : 'text-neutral-500 text-xs'
                      }
                    >
                      {c.Status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void toggleStatus(c)}
                      className="at-btn at-btn-secondary at-btn-sm"
                    >
                      {c.Status === 'active' ? <Pause size={12} /> : <Play size={12} />}
                      {c.Status === 'active' ? 'Pause' : 'Resume'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-[#0c0d10] border border-neutral-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">New campaign</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="text-neutral-400">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className={labelClass}>Name</label>
                <input
                  className={inputClass}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Product Hunt Beta Launch"
                  autoFocus
                />
              </div>
              <div>
                <label className={labelClass}>Platform</label>
                <select
                  className={inputClass}
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as CampaignPlatform)}
                >
                  {Object.entries(PLATFORM_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Landing URL (optional)</label>
                <input
                  className={inputClass}
                  value={landingUrl}
                  onChange={(e) => setLandingUrl(e.target.value)}
                  placeholder="Defaults to the main site"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="at-btn at-btn-secondary at-btn-sm">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="at-btn at-btn-primary at-btn-sm">
                  {saving ? 'Creating…' : 'Create campaign'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
