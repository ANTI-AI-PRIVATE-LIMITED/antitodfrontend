import axios from 'axios';
import api from '../client';
import { API_ENDPOINTS, BACKEND_URL } from '../../config/config';
import { isPublicDemo } from '../../src/utils/demoMode';
import {
  DEMO_PUBLISHED_RESEARCH,
  DEMO_STAFF_RESEARCH_ARTICLES,
} from '../../src/data/demo/research';

export type ResearchArticleStatus =
  | 'draft'
  | 'in_review'
  | 'scheduled'
  | 'published'
  | 'archived';

export interface ResearchSourceLink {
  label: string;
  url: string;
}

export interface PublicResearchArticle {
  articleId: string;
  slug: string;
  sharePath: string;
  title: string;
  summary: string;
  body?: string;
  authorName: string;
  authorRole: string | null;
  topics: string[];
  sources: ResearchSourceLink[];
  sourceNewsTitle: string | null;
  sourceNewsUrl: string | null;
  reviewedAt: string | null;
  publishedAt: string;
  updatedAt: string;
}

export interface StaffResearchArticle {
  articleId: string;
  slug: string;
  sharePath: string;
  title: string;
  summary: string;
  body: string;
  authorName: string;
  authorRole: string | null;
  editorialOwnerId: string | null;
  editorialOwnerEmail: string | null;
  reviewedByAdminId: string | null;
  reviewedByEmail: string | null;
  reviewedAt: string | null;
  reviewApproved: boolean;
  reviewNotes: string | null;
  topics: string[];
  sources: ResearchSourceLink[];
  sourceNewsTitle: string | null;
  sourceNewsUrl: string | null;
  status: ResearchArticleStatus;
  scheduledFor: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicResearchListResponse {
  articles: PublicResearchArticle[];
  total: number;
  topics: string[];
  topicCounts: Record<string, number>;
}

function demoListPublic(params?: { topic?: string; search?: string }): PublicResearchListResponse {
  const topicCounts: Record<string, number> = {};
  const topics = new Set<string>();
  for (const a of DEMO_PUBLISHED_RESEARCH) {
    for (const t of a.topics) {
      topics.add(t);
      topicCounts[t] = (topicCounts[t] ?? 0) + 1;
    }
  }
  const needle = params?.search?.trim().toLowerCase();
  const topicNeedle = params?.topic?.trim().toLowerCase();
  const articles = DEMO_PUBLISHED_RESEARCH.filter((a) => {
    if (topicNeedle && topicNeedle !== 'all') {
      if (!a.topics.some((t) => t.toLowerCase() === topicNeedle)) return false;
    }
    if (needle) {
      const hay = `${a.title} ${a.summary} ${a.authorName} ${a.topics.join(' ')}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
  return {
    articles,
    total: articles.length,
    topics: Array.from(topics).sort((a, b) => a.localeCompare(b)),
    topicCounts,
  };
}

function buildStaffUrl(template: string, articleId: string): string {
  return template.replace(':articleId', encodeURIComponent(articleId));
}

function shouldUseDemoForPublicResearch(): boolean {
  if (typeof window === 'undefined') return isPublicDemo();
  try {
    const pathname = window.location?.pathname || '';
    const params = new URLSearchParams(window.location?.search || '');
    if (pathname.startsWith('/research')) {
      return params.get('demo') === 'true';
    }
  } catch {
    // Fall back to standard demo check
  }
  return isPublicDemo();
}

export const researchService = {
  async listPublic(params?: {
    topic?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<PublicResearchListResponse> {
    if (shouldUseDemoForPublicResearch()) return demoListPublic(params);
    const { data } = await axios.get<PublicResearchListResponse>(
      `${BACKEND_URL}${API_ENDPOINTS.PUBLIC_RESEARCH}`,
      { params }
    );
    return data;
  },

  async getPublicBySlug(slug: string): Promise<PublicResearchArticle | null> {
    if (shouldUseDemoForPublicResearch()) {
      return DEMO_PUBLISHED_RESEARCH.find((a) => a.slug === slug) ?? null;
    }
    const url = API_ENDPOINTS.PUBLIC_RESEARCH_DETAIL.replace(':slug', encodeURIComponent(slug));
    const { data } = await axios.get<{ article: PublicResearchArticle }>(`${BACKEND_URL}${url}`);
    return data?.article ?? null;
  },

  async listPublished(params?: {
    topic?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<PublicResearchListResponse> {
    if (isPublicDemo()) return demoListPublic(params);
    const { data } = await api.get<PublicResearchListResponse>(API_ENDPOINTS.RESEARCH_LIST, {
      params,
    });
    return data;
  },

  async listStaff(params?: {
    status?: string;
    topic?: string;
    search?: string;
  }): Promise<{ articles: StaffResearchArticle[]; total: number }> {
    if (isPublicDemo()) {
      return {
        articles: DEMO_STAFF_RESEARCH_ARTICLES,
        total: DEMO_STAFF_RESEARCH_ARTICLES.length,
      };
    }
    const { data } = await api.get<{ articles: StaffResearchArticle[]; total: number }>(
      API_ENDPOINTS.STAFF_RESEARCH,
      { params }
    );
    return data;
  },

  async createDraft(payload: {
    title: string;
    summary: string;
    body: string;
    slug?: string;
    authorName?: string;
    authorRole?: string | null;
    editorialOwnerEmail?: string | null;
    topics?: string[];
    sources?: ResearchSourceLink[];
    sourceNewsTitle?: string | null;
    sourceNewsUrl?: string | null;
  }): Promise<StaffResearchArticle> {
    const { data } = await api.post<{ article: StaffResearchArticle }>(
      API_ENDPOINTS.STAFF_RESEARCH,
      payload
    );
    return data.article;
  },

  async updateDraft(
    articleId: string,
    payload: Partial<{
      title: string;
      summary: string;
      body: string;
      slug: string;
      authorName: string;
      authorRole: string | null;
      editorialOwnerEmail: string | null;
      topics: string[];
      sources: ResearchSourceLink[];
    }>
  ): Promise<StaffResearchArticle> {
    const { data } = await api.put<{ article: StaffResearchArticle }>(
      buildStaffUrl(API_ENDPOINTS.STAFF_RESEARCH_DETAIL, articleId),
      payload
    );
    return data.article;
  },

  async reviewArticle(
    articleId: string,
    payload: { decision: 'submit' | 'approve' | 'request_changes'; reviewNotes?: string }
  ): Promise<StaffResearchArticle> {
    const { data } = await api.post<{ article: StaffResearchArticle }>(
      buildStaffUrl(API_ENDPOINTS.STAFF_RESEARCH_REVIEW, articleId),
      payload
    );
    return data.article;
  },

  async publishArticle(
    articleId: string,
    payload?: { scheduledFor?: string | null; publishNow?: boolean }
  ): Promise<StaffResearchArticle> {
    const { data } = await api.post<{ article: StaffResearchArticle }>(
      buildStaffUrl(API_ENDPOINTS.STAFF_RESEARCH_PUBLISH, articleId),
      payload || {}
    );
    return data.article;
  },

  async archiveArticle(articleId: string): Promise<StaffResearchArticle> {
    const { data } = await api.post<{ article: StaffResearchArticle }>(
      buildStaffUrl(API_ENDPOINTS.STAFF_RESEARCH_ARCHIVE, articleId),
      {}
    );
    return data.article;
  },
};
