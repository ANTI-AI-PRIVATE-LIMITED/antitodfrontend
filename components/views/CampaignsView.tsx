import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Megaphone,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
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

  const [editingCampaign, setEditingCampaign] = useState<CampaignRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editPlatform, setEditPlatform] = useState<CampaignPlatform>('producthunt');
  const [editLandingUrl, setEditLandingUrl] = useState('');

  const [deletingCampaign, setDeletingCampaign] = useState<CampaignRow | null>(null);

  const [filterPlatform, setFilterPlatform] = useState<'all' | CampaignPlatform>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'paused'>('all');
  const [search, setSearch] = useState('');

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

  const filteredCampaigns = useMemo(() => {
    const term = search.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (filterPlatform !== 'all' && c.Platform !== filterPlatform) return false;
      if (filterStatus !== 'all' && c.Status !== filterStatus) return false;
      if (term && !c.Name.toLowerCase().includes(term) && !c.Slug.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [campaigns, filterPlatform, filterStatus, search]);

  const isFiltered = filterPlatform !== 'all' || filterStatus !== 'all' || search.trim() !== '';

  // Totals reflect the current filter, so the stat cards match what the table shows below them.
  const totals = useMemo(() => {
    return filteredCampaigns.reduce(
      (acc, c) => {
        acc.clicks += c.stats.clicks;
        acc.pageviews += c.stats.pageviews;
        acc.signups += c.stats.signups;
        return acc;
      },
      { clicks: 0, pageviews: 0, signups: 0 }
    );
  }, [filteredCampaigns]);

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

  const openEdit = (campaign: CampaignRow) => {
    setEditingCampaign(campaign);
    setEditName(campaign.Name);
    setEditPlatform(campaign.Platform);
    setEditLandingUrl(campaign.LandingUrl);
    setError(null);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCampaign) return;
    if (!editName.trim()) {
      setError('Campaign name is required.');
      return;
    }
    if (!editLandingUrl.trim()) {
      setError('Landing URL is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await campaignService.updateCampaign(editingCampaign.CampaignId, {
        Name: editName.trim(),
        Platform: editPlatform,
        LandingUrl: editLandingUrl.trim(),
      });
      setEditingCampaign(null);
      flash('Campaign updated');
      await load();
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingCampaign) return;
    setSaving(true);
    setError(null);
    try {
      await campaignService.deleteCampaign(deletingCampaign.CampaignId);
      setDeletingCampaign(null);
      flash('Campaign deleted');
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
            {
              label: 'Campaigns',
              value: isFiltered ? `${filteredCampaigns.length} / ${campaigns.length}` : campaigns.length,
            },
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

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or slug"
              className={`${fieldBaseClass} w-full pl-8`}
            />
          </div>
          <select
            value={filterPlatform}
            onChange={(e) => setFilterPlatform(e.target.value as 'all' | CampaignPlatform)}
            className={fieldBaseClass}
          >
            <option value="all">All platforms</option>
            {Object.entries(PLATFORM_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'all' | 'active' | 'paused')}
            className={fieldBaseClass}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
          </select>
          {isFiltered && (
            <button
              type="button"
              onClick={() => {
                setFilterPlatform('all');
                setFilterStatus('all');
                setSearch('');
              }}
              className="text-xs text-neutral-400 hover:text-white font-mono"
            >
              Clear filters
            </button>
          )}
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
              {filteredCampaigns.length === 0 && !loading && (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-neutral-500 text-xs">
                    {campaigns.length === 0
                      ? 'No campaigns yet. Create one for Product Hunt or another launch channel.'
                      : 'No campaigns match the current filters.'}
                  </td>
                </tr>
              )}
              {filteredCampaigns.map((c) => (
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
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void toggleStatus(c)}
                        className="at-btn at-btn-secondary at-btn-sm"
                        title={c.Status === 'active' ? 'Pause' : 'Resume'}
                      >
                        {c.Status === 'active' ? <Pause size={12} /> : <Play size={12} />}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => openEdit(c)}
                        className="at-btn at-btn-secondary at-btn-sm"
                        title="Edit"
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setDeletingCampaign(c)}
                        className="at-btn at-btn-secondary at-btn-sm text-red-400 hover:text-red-300"
                        title="Delete"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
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

      {editingCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-[#0c0d10] border border-neutral-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Edit campaign</h3>
              <button type="button" onClick={() => setEditingCampaign(null)} className="text-neutral-400">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="space-y-4">
              <div>
                <label className={labelClass}>Name</label>
                <input
                  className={inputClass}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  autoFocus
                />
              </div>
              <div>
                <label className={labelClass}>Platform</label>
                <select
                  className={inputClass}
                  value={editPlatform}
                  onChange={(e) => setEditPlatform(e.target.value as CampaignPlatform)}
                >
                  {Object.entries(PLATFORM_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Landing URL</label>
                <input
                  className={inputClass}
                  value={editLandingUrl}
                  onChange={(e) => setEditLandingUrl(e.target.value)}
                />
              </div>
              <p className="text-[11px] text-neutral-500">
                Tracking link stays <span className="text-neutral-300">/r/{editingCampaign.Slug}</span> —
                the slug can't be changed since it's already posted externally.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingCampaign(null)} className="at-btn at-btn-secondary at-btn-sm">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="at-btn at-btn-primary at-btn-sm">
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm bg-[#0c0d10] border border-neutral-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center">
                <Trash2 size={16} />
              </div>
              <h3 className="text-lg font-bold text-white">Delete campaign?</h3>
            </div>
            <p className="text-xs text-neutral-400">
              This permanently deletes <span className="text-white">{deletingCampaign.Name}</span> and
              all of its click/pageview/signup history. The link{' '}
              <span className="text-neutral-300">/r/{deletingCampaign.Slug}</span> will stop working.
              This cannot be undone.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDeletingCampaign(null)} className="at-btn at-btn-secondary at-btn-sm">
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDelete()}
                className="at-btn at-btn-sm bg-red-600 hover:bg-red-500 text-white"
              >
                {saving ? 'Deleting…' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
