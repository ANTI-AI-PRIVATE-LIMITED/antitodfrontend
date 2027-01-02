import apiClient from '../client';
import { API_ENDPOINTS } from '../../config/config';
import type { RiskPriorityLevel, RiskScoreBreakdown } from './honeypotService';

export type CaseSeverity = 'low' | 'medium' | 'high' | 'critical';
export type CaseStatus = 'open' | 'investigating' | 'resolved' | 'closed' | 'reopened';

export interface CaseSummary {
  caseId: string;
  customerId: string;
  title: string;
  severity: CaseSeverity;
  status: CaseStatus;
  ownerAdminId: string | null;
  createdByAdminId: string;
  resolutionNotes: string | null;
  affectedServerId?: string | null;
  sourceIp?: string | null;
  affectedServer?: {
    serverId: string;
    hostname: string;
    importance: string | null;
    role: string | null;
  } | null;
  priorityScore?: number;
  priorityLevel?: RiskPriorityLevel;
  riskBreakdown?: RiskScoreBreakdown | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  closedAt: string | null;
}

export interface CaseListResponse {
  total: number;
  cases: CaseSummary[];
}

export interface CaseTimelineEntry {
  auditId: string;
  action: string;
  actorAdminId: string;
  actorEmail: string;
  summary: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: string | null;
}

export interface CaseLinkedAlert {
  notificationId: string;
  category: string;
  severity: string;
  title: string;
  sourceType: string | null;
  sourceId: string | null;
  linkPath: string | null;
}

export interface CaseDetailResponse {
  case: CaseSummary;
  timeline: CaseTimelineEntry[];
  linkedAlerts: CaseLinkedAlert[];
}

export interface ListCasesParams {
  status?: CaseStatus;
  severity?: CaseSeverity;
  ownerAdminId?: string;
  sortBy?: 'priority' | 'recent';
  limit?: number;
  offset?: number;
}

function withCaseId(template: string, caseId: string): string {
  return template.replace(':caseId', encodeURIComponent(caseId));
}

export const incidentsService = {
  async list(params: ListCasesParams = {}): Promise<CaseListResponse> {
    const response = await apiClient.get<CaseListResponse>(API_ENDPOINTS.INCIDENTS_LIST, { params });
    return response.data;
  },

  async create(input: {
    title: string;
    severity?: CaseSeverity;
    initialAlertIds?: string[];
    affectedServerId?: string | null;
    sourceIp?: string | null;
  }): Promise<CaseSummary> {
    const response = await apiClient.post<CaseSummary>(API_ENDPOINTS.INCIDENTS_LIST, input);
    return response.data;
  },

  async get(caseId: string): Promise<CaseDetailResponse> {
    const response = await apiClient.get<CaseDetailResponse>(withCaseId(API_ENDPOINTS.INCIDENT_DETAIL, caseId));
    return response.data;
  },

  async assign(caseId: string, ownerAdminId: string | null): Promise<CaseSummary> {
    const response = await apiClient.post<CaseSummary>(withCaseId(API_ENDPOINTS.INCIDENT_ASSIGN, caseId), {
      ownerAdminId,
    });
    return response.data;
  },

  async updateSeverity(caseId: string, severity: CaseSeverity): Promise<CaseSummary> {
    const response = await apiClient.post<CaseSummary>(withCaseId(API_ENDPOINTS.INCIDENT_SEVERITY, caseId), {
      severity,
    });
    return response.data;
  },

  async updateStatus(caseId: string, status: CaseStatus, resolutionNotes?: string): Promise<CaseSummary> {
    const response = await apiClient.post<CaseSummary>(withCaseId(API_ENDPOINTS.INCIDENT_STATUS, caseId), {
      status,
      resolutionNotes,
    });
    return response.data;
  },

  async addNote(caseId: string, note: string): Promise<void> {
    await apiClient.post(withCaseId(API_ENDPOINTS.INCIDENT_NOTES, caseId), { note });
  },

  async linkAlert(caseId: string, notificationId: string): Promise<void> {
    await apiClient.post(withCaseId(API_ENDPOINTS.INCIDENT_LINK_ALERT, caseId), { notificationId });
  },

  async unlinkAlert(caseId: string, notificationId: string): Promise<void> {
    const url = withCaseId(API_ENDPOINTS.INCIDENT_UNLINK_ALERT, caseId).replace(
      ':notificationId',
      encodeURIComponent(notificationId)
    );
    await apiClient.delete(url);
  },
};
