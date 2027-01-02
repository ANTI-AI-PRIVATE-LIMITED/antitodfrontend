import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Archive,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  EyeOff,
  FileEdit,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import PageHeader from '../components/layout/PageHeader';
import { handleApiError } from '../../api/client';
import {
  researchService,
  type ResearchArticleStatus,
  type ResearchSourceLink,
  type StaffResearchArticle,
} from '../../api/services/researchService';
import { useAuth } from '../../contexts/AuthContext';
import { isPublicDemo } from '../utils/demoMode';

const SUGGESTED_TOPICS = [
  'Honeypot Telemetry',
  'Ransomware',
  'AI Security',
  'Adversary TTPs',
  'Vulnerability Research',
  'Threat Actors',
  'Cloud & Identity',
];

function statusPillClass(status: ResearchArticleStatus): string {
  switch (status) {
    case 'published':
      return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300';
    case 'scheduled':
      return 'border-sky-500/35 bg-sky-500/10 text-sky-300';
    case 'in_review':
      return 'border-amber-500/35 bg-amber-500/10 text-amber-300';
    case 'archived':
      return 'border-neutral-700 bg-neutral-900 text-neutral-400';
    default:
      return 'border-neutral-700 bg-neutral-900 text-neutral-200';
  }
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function ResearchStudioPage() {
  const { admin } = useAuth();
  const demoMode = isPublicDemo();

  const [articles, setArticles] = useState<StaffResearchArticle[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Editor state
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [summary, setSummary] = useState('');
  const [body, setBody] = useState('');
  const [authorName, setAuthorName] = useState(admin?.DisplayName || admin?.AdminEmail || 'Antitode Research Team');
  const [authorRole, setAuthorRole] = useState('Threat Intelligence Team');
  const [editorialOwnerEmail, setEditorialOwnerEmail] = useState(admin?.AdminEmail || '');
  const [topics, setTopics] = useState<string[]>(['Honeypot Telemetry']);
  const [customTopic, setCustomTopic] = useState('');
  const [sources, setSources] = useState<ResearchSourceLink[]>([
    { label: '', url: '' },
  ]);
  const [sourceNewsTitle, setSourceNewsTitle] = useState<string | null>(null);
  const [sourceNewsUrl, setSourceNewsUrl] = useState<string | null>(null);
  const [scheduledForInput, setScheduledForInput] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');

  const activeArticle = articles.find((a) => a.articleId === selectedId) ?? null;

  const hydrateEditor = useCallback(
    (article: StaffResearchArticle | null) => {
      if (!article) {
        setTitle('');
        setSlug('');
        setSummary('');
        setBody('');
        setAuthorName(admin?.DisplayName || admin?.AdminEmail || 'Antitode Research Team');
        setAuthorRole('Threat Intelligence Team');
        setEditorialOwnerEmail(admin?.AdminEmail || '');
        setTopics(['Honeypot Telemetry']);
        setSources([{ label: '', url: '' }]);
        setSourceNewsTitle(null);
        setSourceNewsUrl(null);
        setScheduledForInput('');
        setReviewNotes('');
        return;
      }
      setTitle(article.title);
      setSlug(article.slug);
      setSummary(article.summary);
      setBody(article.body);
      setAuthorName(article.authorName);
      setAuthorRole(article.authorRole ?? '');
      setEditorialOwnerEmail(article.editorialOwnerEmail ?? '');
      setTopics(article.topics ?? []);
      setSources(article.sources?.length ? article.sources : [{ label: '', url: '' }]);
      setSourceNewsTitle(article.sourceNewsTitle ?? null);
      setSourceNewsUrl(article.sourceNewsUrl ?? null);
      setScheduledForInput(toDatetimeLocalValue(article.scheduledFor));
      setReviewNotes(article.reviewNotes ?? '');
    },
    [admin?.AdminEmail, admin?.DisplayName]
  );

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 4000);
  };

  const loadArticles = useCallback(
    async (selectId?: string | null) => {
      setLoading(true);
      setError(null);
      try {
        const res = await researchService.listStaff({
          status: statusFilter !== 'all' ? statusFilter : undefined,
          search: search.trim() || undefined,
        });
        setArticles(res.articles);
        if (selectId !== undefined) {
          const match = res.articles.find((a) => a.articleId === selectId) ?? null;
          setSelectedId(match?.articleId ?? null);
          if (match) hydrateEditor(match);
        }
      } catch (err) {
        setError(handleApiError(err));
      } finally {
        setLoading(false);
      }
    },
    [statusFilter, search, hydrateEditor]
  );

  useEffect(() => {
    void loadArticles();
  }, [loadArticles]);

  // Apply Threat News -> Draft Research Brief prefill query parameters when arriving from Intel Feed
  useEffect(() => {
    const applyPrefill = () => {
      if (typeof window === 'undefined') return;
      const qs = new URLSearchParams(window.location.search);
      if (qs.get('new') !== '1') return;
      const preTitle = qs.get('title')?.trim();
      const preSummary = qs.get('summary')?.trim();
      const preSourceLabel = qs.get('sourceLabel')?.trim();
      const preSourceUrl = qs.get('sourceUrl')?.trim();
      const preTopic = qs.get('topic')?.trim();

      setSelectedId(null);
      hydrateEditor(null);
      if (preTitle) setTitle(preTitle);
      if (preSummary) {
        setSummary(preSummary);
        setBody(
          `${preSummary}\n\n## Antitode Detection & Telemetry Context\n- Add observed attacker patterns, IOCs, or mitigation steps from internal review.\n`
        );
      }
      if (preTopic) {
        setTopics([preTopic]);
      }
      if (preSourceUrl && /^https?:\/\//i.test(preSourceUrl)) {
        setSources([{ label: preSourceLabel || 'Primary Advisory', url: preSourceUrl }]);
        setSourceNewsTitle(preTitle || null);
        setSourceNewsUrl(preSourceUrl);
      }
    };
    applyPrefill();
    window.addEventListener('antitode:locationchange', applyPrefill);
    return () => window.removeEventListener('antitode:locationchange', applyPrefill);
  }, [hydrateEditor]);

  const toggleTopic = (topic: string) => {
    setTopics((prev) =>
      prev.some((t) => t.toLowerCase() === topic.toLowerCase())
        ? prev.filter((t) => t.toLowerCase() !== topic.toLowerCase())
        : [...prev, topic]
    );
  };

  const addCustomTopic = () => {
    const clean = customTopic.trim();
    if (!clean) return;
    if (!topics.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setTopics((prev) => [...prev, clean]);
    }
    setCustomTopic('');
  };

  const cleanSources = (): ResearchSourceLink[] =>
    sources
      .filter((s) => s.url.trim().length > 0)
      .map((s) => ({ label: s.label.trim() || s.url.trim(), url: s.url.trim() }));

  const handleSaveDraft = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (demoMode) {
      flash('Preview only in Demo Mode');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title: title.trim(),
        summary: summary.trim(),
        body: body.trim(),
        authorName: authorName.trim(),
        authorRole: authorRole.trim() || null,
        editorialOwnerEmail: editorialOwnerEmail.trim() || null,
        topics,
        sources: cleanSources(),
        ...(activeArticle?.publishedAt ? {} : slug.trim() ? { slug: slug.trim() } : {}),
      };

      const saved = activeArticle
        ? await researchService.updateDraft(activeArticle.articleId, payload)
        : await researchService.createDraft({
            ...payload,
            sourceNewsTitle,
            sourceNewsUrl,
          });
      flash(activeArticle ? 'Draft updated (remains private until published)' : 'Private draft created');
      await loadArticles(saved.articleId);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReview = async (decision: 'submit' | 'approve' | 'request_changes') => {
    if (!activeArticle || demoMode) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await researchService.reviewArticle(activeArticle.articleId, {
        decision,
        reviewNotes: reviewNotes.trim() || undefined,
      });
      flash(
        decision === 'approve'
          ? 'Editorial review approved — ready to publish or schedule'
          : decision === 'submit'
            ? 'Submitted for editorial review'
            : 'Returned to draft with review notes'
      );
      await loadArticles(updated.articleId);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (mode: 'now' | 'schedule') => {
    if (!activeArticle || demoMode) return;
    setSaving(true);
    setError(null);
    try {
      const isoSchedule =
        mode === 'schedule' && scheduledForInput
          ? new Date(scheduledForInput).toISOString()
          : null;
      const updated = await researchService.publishArticle(activeArticle.articleId, {
        publishNow: mode === 'now',
        ...(isoSchedule ? { scheduledFor: isoSchedule } : {}),
      });
      flash(
        updated.status === 'scheduled'
          ? `Scheduled for publication at ${new Date(updated.scheduledFor!).toLocaleString()}`
          : 'Research published with stable shareable link'
      );
      await loadArticles(updated.articleId);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!activeArticle || demoMode) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await researchService.archiveArticle(activeArticle.articleId);
      flash('Article archived and removed from public pages');
      await loadArticles(updated.articleId);
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const copyShareUrl = async () => {
    if (!activeArticle || typeof window === 'undefined') return;
    const shareUrl = `${window.location.origin}/research/${encodeURIComponent(activeArticle.slug)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard unavailability
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
      <div className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto space-y-6">
        <PageHeader
          breadcrumbs={[{ label: 'System' }, { label: 'Research Studio' }]}
          title="Threat Research Editorial Studio"
          description="Author, review, schedule, and publish peer-reviewed threat research with immutable shareable links. Drafts remain strictly private."
          actions={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadArticles(selectedId)}
                className="at-btn at-btn-secondary at-btn-sm"
                disabled={loading}
              >
                <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  hydrateEditor(null);
                  setError(null);
                }}
                className="at-btn at-btn-primary at-btn-sm"
              >
                <Plus size={13} /> New Draft
              </button>
            </div>
          }
        />

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-xs font-mono text-red-200">
            <AlertCircle size={15} className="mt-0.5 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-xs font-mono text-emerald-200">
            <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-400" />
            <span>{notice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Editorial Queue */}
          <aside className="lg:col-span-4 border border-neutral-800 bg-[#0c0d10] rounded-2xl p-4 space-y-3 h-fit">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search drafts or published..."
                className="w-full rounded-lg border border-neutral-800 bg-neutral-950 pl-9 pr-3 py-2 text-xs text-white focus:border-accent focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(['all', 'draft', 'in_review', 'scheduled', 'published', 'archived'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-md border text-[10px] font-mono uppercase cursor-pointer ${
                      statusFilter === st
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-neutral-800 text-neutral-400 hover:text-white'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                )
              )}
            </div>

            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {loading && !articles.length ? (
                <div className="py-10 text-center text-xs font-mono text-neutral-500">
                  <Loader2 size={16} className="inline animate-spin mr-2" />
                  Loading editorial queue...
                </div>
              ) : articles.length === 0 ? (
                <div className="py-8 text-center text-xs text-neutral-500">
                  No research articles in this filter.
                </div>
              ) : (
                articles.map((item) => {
                  const active = item.articleId === selectedId;
                  return (
                    <button
                      key={item.articleId}
                      type="button"
                      onClick={() => {
                        setSelectedId(item.articleId);
                        hydrateEditor(item);
                        setError(null);
                      }}
                      className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer space-y-1.5 ${
                        active
                          ? 'border-accent bg-accent/10'
                          : 'border-neutral-800/80 bg-neutral-950/60 hover:border-neutral-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border ${statusPillClass(
                            item.status
                          )}`}
                        >
                          {item.status.replace('_', ' ')}
                        </span>
                        <span className="text-[10px] font-mono text-neutral-500">
                          {item.reviewApproved ? 'Reviewed' : 'Unreviewed'}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-white line-clamp-2">
                        {item.title}
                      </div>
                      <div className="text-[10px] font-mono text-neutral-400 truncate">
                        {item.authorName} · /research/{item.slug}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Editor & Review Workflow */}
          <form
            onSubmit={handleSaveDraft}
            className="lg:col-span-8 border border-neutral-800 bg-[#0c0d10] rounded-2xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <BookOpen size={16} className="text-accent" />
                    {activeArticle ? 'Edit Research Brief' : 'New Threat Research Draft'}
                  </h2>
                  {activeArticle ? (
                    <span
                      className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${statusPillClass(
                        activeArticle.status
                      )}`}
                    >
                      {activeArticle.status.replace('_', ' ')}
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded border border-neutral-700 bg-neutral-900 text-neutral-300">
                      Private Draft
                    </span>
                  )}
                </div>
                {activeArticle && activeArticle.status !== 'published' && (
                  <p className="text-[11px] font-mono text-amber-300/90 flex items-center gap-1.5">
                    <EyeOff size={12} /> Private — hidden from public /research routes until reviewed &amp; published.
                  </p>
                )}
              </div>

              {activeArticle?.status === 'published' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyShareUrl()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 px-3 py-1.5 text-xs font-mono text-neutral-200 hover:border-neutral-500 cursor-pointer"
                  >
                    {copiedLink ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                    {copiedLink ? 'Copied URL' : 'Copy share link'}
                  </button>
                  <a
                    href={`/research/${encodeURIComponent(activeArticle.slug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-mono text-emerald-300 hover:bg-emerald-600/30"
                  >
                    <Globe size={13} /> Open Live <ExternalLink size={12} />
                  </a>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5">
                  Publication Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Observing Autonomous SSH Credential Spraying in Cloud Sandboxes"
                  className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-white focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5">
                  Shareable Slug {activeArticle?.publishedAt ? '(Locked after publish)' : '(Auto-generated if empty)'}
                </label>
                <input
                  type="text"
                  value={slug}
                  disabled={Boolean(activeArticle?.publishedAt)}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="auto-generated-from-title"
                  className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs font-mono text-white disabled:opacity-60 focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5">
                  Editorial Owner Email
                </label>
                <input
                  type="email"
                  value={editorialOwnerEmail}
                  onChange={(e) => setEditorialOwnerEmail(e.target.value)}
                  placeholder="editor@antiai.ltd"
                  className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs font-mono text-white focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5">
                  Author Name *
                </label>
                <input
                  type="text"
                  required
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-white focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5">
                  Author Role / Title
                </label>
                <input
                  type="text"
                  value={authorRole}
                  onChange={(e) => setAuthorRole(e.target.value)}
                  placeholder="Principal Threat Researcher"
                  className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-white focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            {/* Topics */}
            <div className="space-y-2">
              <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                Topics
              </label>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTED_TOPICS.map((topic) => {
                  const selected = topics.some((t) => t.toLowerCase() === topic.toLowerCase());
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => toggleTopic(topic)}
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-mono transition-colors cursor-pointer ${
                        selected
                          ? 'border-accent bg-accent/15 text-accent'
                          : 'border-neutral-800 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {topic}
                    </button>
                  );
                })}
                {topics
                  .filter((t) => !SUGGESTED_TOPICS.some((s) => s.toLowerCase() === t.toLowerCase()))
                  .map((extra) => (
                    <button
                      key={extra}
                      type="button"
                      onClick={() => toggleTopic(extra)}
                      className="px-2.5 py-1 rounded-full border border-accent bg-accent/15 text-accent text-[11px] font-mono cursor-pointer"
                    >
                      {extra} ×
                    </button>
                  ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder="Add custom topic..."
                  className="flex-1 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs text-white focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomTopic}
                  className="px-3 py-1.5 rounded-lg border border-neutral-700 text-xs font-mono text-neutral-200 hover:bg-neutral-800 cursor-pointer"
                >
                  Add Topic
                </button>
              </div>
            </div>

            {/* Executive Summary & Body */}
            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5">
                Executive Summary *
              </label>
              <textarea
                required
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Concise abstract shown on research index cards..."
                className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-white focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400 mb-1.5">
                Research Body * (Separate paragraphs with blank lines)
              </label>
              <textarea
                required
                rows={8}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Detailed methodology, observations, indicators, and mitigation guidance..."
                className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-xs text-white font-mono leading-relaxed focus:border-accent focus:outline-none"
              />
            </div>

            {/* Verified Sources */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                  Verified Sources * (Required before review/publish)
                </label>
                <button
                  type="button"
                  onClick={() => setSources((prev) => [...prev, { label: '', url: '' }])}
                  className="text-[11px] font-mono text-accent hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={12} /> Add source
                </button>
              </div>
              <div className="space-y-2">
                {sources.map((src, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={src.label}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSources((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, label: val } : row))
                        );
                      }}
                      placeholder="Source label (e.g. CISA Advisory AA26-102)"
                      className="sm:col-span-5 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs text-white focus:border-accent focus:outline-none"
                    />
                    <input
                      type="url"
                      value={src.url}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSources((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, url: val } : row))
                        );
                      }}
                      placeholder="https://..."
                      className="sm:col-span-6 rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs font-mono text-white focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={sources.length === 1}
                      onClick={() =>
                        setSources((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove source"
                      className="sm:col-span-1 flex items-center justify-center rounded-lg border border-neutral-800 text-neutral-400 hover:text-red-400 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Editorial Review & Publishing Schedule */}
            <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-4 space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 flex items-center justify-between">
                <span>Editorial Review &amp; Publishing Schedule</span>
                {activeArticle?.reviewedByEmail && (
                  <span className="text-emerald-400">
                    {activeArticle.reviewApproved ? 'Approved' : 'Reviewed'} by {activeArticle.reviewedByEmail}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    Review Notes
                  </label>
                  <input
                    type="text"
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="Editorial verification summary..."
                    className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs text-white focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-neutral-500 mb-1">
                    Publish Schedule (Optional future timestamp)
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduledForInput}
                    onChange={(e) => setScheduledForInput(e.target.value)}
                    className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-1.5 text-xs font-mono text-white focus:border-accent focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-800">
              <button
                type="submit"
                disabled={saving}
                className="at-btn at-btn-secondary"
              >
                <FileEdit size={14} />
                {saving ? 'Saving...' : activeArticle ? 'Save Draft Changes' : 'Save New Draft'}
              </button>

              {activeArticle && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleReview('submit')}
                    className="px-3 py-2 rounded-lg border border-neutral-700 text-xs font-mono text-neutral-200 hover:bg-neutral-800 cursor-pointer"
                  >
                    <Send size={12} className="inline mr-1" /> Submit Review
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleReview('approve')}
                    className="px-3 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs font-mono text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                  >
                    <ShieldCheck size={12} className="inline mr-1" /> Approve Review
                  </button>
                  {scheduledForInput && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handlePublish('schedule')}
                      className="px-3 py-2 rounded-lg border border-sky-500/40 bg-sky-500/10 text-xs font-mono text-sky-300 hover:bg-sky-500/20 cursor-pointer"
                    >
                      <CalendarClock size={12} className="inline mr-1" /> Schedule
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handlePublish('now')}
                    className="px-3.5 py-2 rounded-lg bg-accent hover:bg-accent-hover text-xs font-mono font-semibold text-white cursor-pointer"
                  >
                    Publish Live
                  </button>
                  {activeArticle.status !== 'archived' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleArchive()}
                      className="px-3 py-2 rounded-lg border border-neutral-800 text-xs font-mono text-neutral-400 hover:text-red-300 cursor-pointer"
                    >
                      <Archive size={12} className="inline mr-1" /> Archive
                    </button>
                  )}
                </div>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
