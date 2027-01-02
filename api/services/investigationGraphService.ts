import apiClient from '../client';
import { API_ENDPOINTS } from '../../config/config';

export type InvestigationNodeType = 'asset' | 'indicator' | 'incident' | 'actor';
export type InvestigationRelationshipType = 'shared_indicator' | 'shared_asset' | 'linked_incident';

export interface InvestigationLinkEvidence {
  matchField: string;
  matchValue: string;
  firstSeen: string;
  lastSeen: string;
  eventCount?: number;
  source: string;
  [key: string]: unknown;
}

export interface GraphNodeRef {
  nodeType: InvestigationNodeType;
  nodeId: string;
  label: string;
}

export interface GraphEdge {
  linkId: string;
  relationshipType: InvestigationRelationshipType;
  node: GraphNodeRef;
  evidence: InvestigationLinkEvidence;
}

export interface NodeEdgesPage {
  node: GraphNodeRef;
  edges: GraphEdge[];
  nextCursor: string | null;
}

export interface EdgeEvidenceDetail {
  linkId: string;
  relationshipType: InvestigationRelationshipType;
  source: GraphNodeRef;
  target: GraphNodeRef;
  evidence: InvestigationLinkEvidence;
}

export interface CorrelationResult {
  indicatorsProcessed: number;
  linksCreated: number;
  linksUpdated: number;
}

function withParams(template: string, params: Record<string, string>): string {
  return Object.entries(params).reduce(
    (path, [key, value]) => path.replace(`:${key}`, encodeURIComponent(value)),
    template
  );
}

export const investigationGraphService = {
  async runCorrelation(windowHours?: number): Promise<CorrelationResult> {
    const response = await apiClient.post<CorrelationResult>(API_ENDPOINTS.INVESTIGATION_CORRELATE, {
      windowHours,
    });
    return response.data;
  },

  async getNodeEdges(
    nodeType: InvestigationNodeType,
    nodeId: string,
    opts: { relationshipType?: InvestigationRelationshipType; cursor?: string | null; limit?: number; signal?: AbortSignal } = {}
  ): Promise<NodeEdgesPage> {
    const response = await apiClient.get<NodeEdgesPage>(
      withParams(API_ENDPOINTS.INVESTIGATION_NODE_EDGES, { nodeType, nodeId }),
      {
        signal: opts.signal,
        params: {
          relationshipType: opts.relationshipType,
          cursor: opts.cursor ?? undefined,
          limit: opts.limit,
        },
      }
    );
    return response.data;
  },

  async getEdgeEvidence(linkId: string, signal?: AbortSignal): Promise<EdgeEvidenceDetail> {
    const response = await apiClient.get<EdgeEvidenceDetail>(
      withParams(API_ENDPOINTS.INVESTIGATION_EDGE_EVIDENCE, { linkId }),
      { signal }
    );
    return response.data;
  },
};
