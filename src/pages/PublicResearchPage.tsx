import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  FileSearch,
  Search,
  ShieldCheck,
  Tag,
  User,
} from 'lucide-react';
import {
  researchService,
  type PublicResearchArticle,
} from '../../api/services/researchService';

interface PublicResearchPageProps {
  slug?: string | null;
  onNavigatePath: (path: string) => void;
  onGetStarted: (plan?: 'free' | 'basic') => void;
  onNavigateToLogin: () => void;
}

function safeExternalUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function formatDate(iso?: string | null): string {
  if (!iso) return 'Unknown date';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown date';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function PublicResearchPage({
  slug,
  onNavigatePath,
  onGetStarted,
  onNavigateToLogin,
}: PublicResearchPageProps) {
  const [articles, setArticles] = useState<PublicResearchArticle[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [topicCounts, setTopicCounts] = useState<Record<string, number>>({});
  const [activeTopic, setActiveTopic] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<PublicResearchArticle | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setNotFoundError(false);
    try {
      const res = await researchService.listPublic({
        topic: activeTopic === 'all' ? undefined : activeTopic,
        search: search.trim() || undefined,
        limit: 50,
      });
      setArticles(res.articles);
      setTopics(res.topics);
      setTopicCounts(res.topicCounts);
    } catch {
      setLoadError('Unable to load published research right now.');
    } finally {
      setLoading(false);
    }
  }, [activeTopic, search]);

  const loadDetail = useCallback(async (articleSlug: string) => {
    setLoading(true);
    setLoadError(null);
    setNotFoundError(false);
    try {
      const item = await researchService.getPublicBySlug(articleSlug);
      if (!item) {
        setSelectedArticle(null);
        setNotFoundError(true);
      } else {
        setSelectedArticle(item);
      }
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) {
        setSelectedArticle(null);
        setNotFoundError(true);
      } else {
        setLoadError('Unable to load this research publication.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (slug) {
      void loadDetail(slug);
    } else {
      setSelectedArticle(null);
      void loadList();
    }
  }, [slug, loadDetail, loadList]);

  const handleCopyShareUrl = async (targetSlug: string) => {
    if (typeof window === 'undefined') return;
    const shareUrl = `${window.location.origin}/research/${encodeURIComponent(targetSlug)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedSlug(true);
      window.setTimeout(() => setCopiedSlug(false), 2000);
    } catch {
      // Fallback ignored in headless environments
    }
  };

  const paragraphs = useMemo(() => {
    if (!selectedArticle?.body) return [];
    return selectedArticle.body
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }, [selectedArticle]);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#141413]">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E2DFD7] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-4">
            <a
              href="/beta"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePath('/beta');
              }}
              className="flex items-center gap-2.5 text-[#141413]"
            >
              <img src="/logo-mark.png" alt="" width={26} height={26} className="h-6 w-6 object-contain" />
              <span className="text-sm font-semibold tracking-[0.2em]">ANTITODE</span>
            </a>
            <span className="text-[#C8C3B8]">/</span>
            <a
              href="/research"
              onClick={(e) => {
                e.preventDefault();
                onNavigatePath('/research');
              }}
              className="font-mono text-xs uppercase tracking-[0.18em] text-[#B91C1C]"
            >
              Threat Research
            </a>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onNavigateToLogin}
              className="px-3 py-1.5 text-xs font-medium uppercase tracking-[0.14em] text-[#5E5B53] hover:text-[#141413] cursor-pointer"
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => onGetStarted('free')}
              className="inline-flex items-center gap-1.5 bg-[#141413] hover:bg-[#B91C1C] px-4 py-2 text-xs font-medium uppercase tracking-[0.14em] text-white transition-colors cursor-pointer"
            >
              <span>Start free</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        {slug ? (
          loading ? (
            <div className="rounded-xl border border-[#E2DFD7] bg-white p-12 text-center font-mono text-xs text-[#5E5B53]">
              Loading publication…
            </div>
          ) : notFoundError || !selectedArticle ? (
            <div className="mx-auto max-w-xl rounded-xl border border-[#E2DFD7] bg-white p-10 text-center space-y-4">
              <FileSearch className="mx-auto h-10 w-10 text-[#B91C1C]" />
              <h1 className="text-2xl font-light tracking-tight">Publication not found</h1>
              <p className="text-sm text-[#5E5B53]">
                This research link does not exist or has not been cleared for public release.
              </p>
              <button
                type="button"
                onClick={() => onNavigatePath('/research')}
                className="inline-flex items-center gap-2 bg-[#141413] px-5 py-2.5 text-xs font-mono uppercase tracking-[0.14em] text-white cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Research Index
              </button>
            </div>
          ) : (
            <article className="mx-auto max-w-3xl space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onNavigatePath('/research')}
                  className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.16em] text-[#5E5B53] hover:text-[#141413] cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> All Threat Research
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyShareUrl(selectedArticle.slug)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E2DFD7] bg-white px-3 py-1.5 font-mono text-xs text-[#141413] hover:border-[#141413] cursor-pointer"
                >
                  {copiedSlug ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedSlug ? 'Share link copied' : 'Copy share link'}
                </button>
              </div>

              <header className="space-y-4 border-b border-[#E2DFD7] pb-8">
                {selectedArticle.topics.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {selectedArticle.topics.map((topic) => (
                      <span
                        key={topic}
                        className="inline-flex items-center gap-1 rounded border border-[#E2DFD7] bg-white px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#5E5B53]"
                      >
                        <Tag className="h-3 w-3 text-[#B91C1C]" />
                        {topic}
                      </span>
                    ))}
                  </div>
                )}

                <h1 className="text-3xl font-light leading-[1.15] tracking-[-0.025em] sm:text-4xl">
                  {selectedArticle.title}
                </h1>

                <p className="text-base leading-relaxed text-[#44423D]">
                  {selectedArticle.summary}
                </p>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 font-mono text-xs text-[#5E5B53]">
                  <span className="inline-flex items-center gap-1.5 text-[#141413]">
                    <User className="h-3.5 w-3.5 text-[#B91C1C]" />
                    <strong>{selectedArticle.authorName}</strong>
                    {selectedArticle.authorRole ? `· ${selectedArticle.authorRole}` : ''}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    Published {formatDate(selectedArticle.publishedAt)}
                  </span>
                  {selectedArticle.reviewedAt && (
                    <span className="inline-flex items-center gap-1.5 text-emerald-800">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Editorially reviewed {formatDate(selectedArticle.reviewedAt)}
                    </span>
                  )}
                </div>
              </header>

              <div className="space-y-5 rounded-xl border border-[#E2DFD7] bg-white p-6 sm:p-9 text-[15px] leading-[1.78] text-[#22211E]">
                {paragraphs.map((para, idx) => (
                  <p key={idx} className="whitespace-pre-line">
                    {para}
                  </p>
                ))}
              </div>

              {/* Verified Sources */}
              <section className="rounded-xl border border-[#E2DFD7] bg-white p-6 space-y-3">
                <h2 className="font-mono text-xs uppercase tracking-[0.18em] text-[#B91C1C]">
                  Verified Sources &amp; References ({selectedArticle.sources.length})
                </h2>
                <ul className="space-y-2">
                  {selectedArticle.sources.map((src, i) => {
                    const href = safeExternalUrl(src.url);
                    return (
                      <li key={`${src.url}-${i}`} className="flex items-start justify-between gap-3 text-sm">
                        <span className="font-medium text-[#141413]">{src.label}</span>
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs text-[#B91C1C] hover:underline shrink-0"
                          >
                            Source <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="font-mono text-xs text-[#78746B]">Invalid URL</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            </article>
          )
        ) : (
          <div className="space-y-8">
            <div className="space-y-3 border-b border-[#E2DFD7] pb-7">
              <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#B91C1C]">
                ANTITODE THREAT RESEARCH
              </div>
              <h1 className="text-3xl font-light tracking-[-0.025em] sm:text-5xl">
                Peer-Reviewed Adversary &amp; Telemetry Briefings
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-[#5E5B53]">
                Editorially reviewed research from the Antitode threat intelligence and engineering team, backed by primary honeypot captures and verified external advisories.
              </p>
            </div>

            {/* Topic Filters + Search */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter research by topic">
                <button
                  type="button"
                  onClick={() => setActiveTopic('all')}
                  aria-pressed={activeTopic === 'all'}
                  className={`rounded-full border px-3.5 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                    activeTopic === 'all'
                      ? 'border-[#141413] bg-[#141413] text-white'
                      : 'border-[#E2DFD7] bg-white text-[#5E5B53] hover:border-[#141413] hover:text-[#141413]'
                  }`}
                >
                  All topics
                </button>
                {topics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => setActiveTopic(topic)}
                    aria-pressed={activeTopic.toLowerCase() === topic.toLowerCase()}
                    className={`rounded-full border px-3.5 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                      activeTopic.toLowerCase() === topic.toLowerCase()
                        ? 'border-[#B91C1C] bg-[#B91C1C] text-white'
                        : 'border-[#E2DFD7] bg-white text-[#5E5B53] hover:border-[#141413] hover:text-[#141413]'
                    }`}
                  >
                    {topic} ({topicCounts[topic] ?? 0})
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746B]" />
                <input
                  id="antitode-research-search"
                  name="researchSearch"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search research publications"
                  placeholder="Search title, author, topic..."
                  className="w-full rounded-lg border border-[#E2DFD7] bg-white py-2 pl-9 pr-3 text-xs text-[#141413] placeholder:text-[#8E8A80] focus:border-[#141413] focus:outline-none"
                />
              </div>
            </div>

            {loadError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
                {loadError}
              </div>
            ) : loading ? (
              <div className="rounded-xl border border-[#E2DFD7] bg-white p-12 text-center font-mono text-xs text-[#5E5B53]">
                Loading published research…
              </div>
            ) : articles.length === 0 ? (
              <div className="rounded-xl border border-[#E2DFD7] bg-white p-12 text-center space-y-2">
                <p className="text-base font-medium">No published research matches this filter</p>
                <p className="text-xs text-[#5E5B53]">
                  Drafts and pending reviews remain private until editorial approval and publication.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {articles.map((article) => (
                  <article
                    key={article.articleId}
                    className="flex flex-col justify-between rounded-xl border border-[#E2DFD7] bg-white p-6 transition-colors hover:border-[#141413]"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#5E5B53]">
                        <span>{formatDate(article.publishedAt)}</span>
                        <span>{article.sources.length} source(s)</span>
                      </div>

                      <h2 className="text-xl font-medium leading-snug text-[#141413]">
                        <a
                          href={`/research/${encodeURIComponent(article.slug)}`}
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigatePath(`/research/${encodeURIComponent(article.slug)}`);
                          }}
                          className="hover:text-[#B91C1C] transition-colors"
                        >
                          {article.title}
                        </a>
                      </h2>

                      <p className="text-sm leading-relaxed text-[#5E5B53]">
                        {article.summary}
                      </p>

                      {article.topics.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {article.topics.map((t) => (
                            <span
                              key={t}
                              className="rounded border border-[#E2DFD7] bg-[#FAF9F6] px-2 py-0.5 font-mono text-[10px] text-[#5E5B53]"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-[#ECEAE4] pt-4 text-xs">
                      <span className="font-mono text-[#5E5B53]">
                        By <strong className="text-[#141413]">{article.authorName}</strong>
                      </span>
                      <a
                        href={`/research/${encodeURIComponent(article.slug)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigatePath(`/research/${encodeURIComponent(article.slug)}`);
                        }}
                        className="inline-flex items-center gap-1 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#B91C1C] hover:underline"
                      >
                        Read briefing <ArrowRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
