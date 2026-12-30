import { describe, expect, spyOn, test, afterEach } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import apiClient from '../../api/client';
import { API_ENDPOINTS } from '../../config/config';
import { investigationGraphService } from '../../api/services/investigationGraphService';

const ROOT = path.resolve(import.meta.dir, '../..');

describe('13 Investigation Graph Frontend — Endpoints, Service & Navigation Wiring', () => {
  const spies: Array<{ mockRestore: () => void }> = [];

  afterEach(() => {
    while (spies.length) spies.pop()?.mockRestore();
  });

  test('registers all /AdminRoutes/investigation endpoints cleanly', () => {
    expect(API_ENDPOINTS.INVESTIGATION_CORRELATE).toBe('/AdminRoutes/investigation/correlate');
    expect(API_ENDPOINTS.INVESTIGATION_NODE_EDGES).toBe('/AdminRoutes/investigation/graph/:nodeType/:nodeId');
    expect(API_ENDPOINTS.INVESTIGATION_EDGE_EVIDENCE).toBe('/AdminRoutes/investigation/edge/:linkId');
  });

  test('runCorrelation posts to the correlate endpoint with an optional window', async () => {
    spies.push(
      spyOn(apiClient, 'post').mockImplementation(async (url: string, body?: any) => {
        expect(url).toBe(API_ENDPOINTS.INVESTIGATION_CORRELATE);
        expect(body?.windowHours).toBe(48);
        return { data: { indicatorsProcessed: 1, linksCreated: 2, linksUpdated: 0 } };
      }) as any
    );
    const result = await investigationGraphService.runCorrelation(48);
    expect(result.linksCreated).toBe(2);
  });

  test('getNodeEdges substitutes nodeType/nodeId into the path and forwards query params', async () => {
    spies.push(
      spyOn(apiClient, 'get').mockImplementation(async (url: string, opts?: any) => {
        expect(url).toBe('/AdminRoutes/investigation/graph/indicator/198.51.100.10');
        expect(opts?.params?.limit).toBe(10);
        expect(opts?.params?.relationshipType).toBe('shared_indicator');
        return {
          data: {
            node: { nodeType: 'indicator', nodeId: '198.51.100.10', label: '198.51.100.10' },
            edges: [
              {
                linkId: 'inv-1',
                relationshipType: 'shared_indicator',
                node: { nodeType: 'asset', nodeId: 'srv-1', label: 'honeypot-a' },
                evidence: { matchField: 'src_ip', matchValue: '198.51.100.10', firstSeen: 'a', lastSeen: 'b', source: 'investigation_correlation' },
              },
            ],
            nextCursor: null,
          },
        };
      }) as any
    );
    const page = await investigationGraphService.getNodeEdges('indicator', '198.51.100.10', {
      limit: 10,
      relationshipType: 'shared_indicator',
    });
    expect(page.edges).toHaveLength(1);
    expect(page.edges[0].node.nodeId).toBe('srv-1');
  });

  test('getEdgeEvidence encodes the link id and returns full evidence', async () => {
    const { signal } = new AbortController();
    spies.push(
      spyOn(apiClient, 'get').mockImplementation(async (url: string, config?: { signal?: AbortSignal }) => {
        expect(config?.signal).toBe(signal);
        expect(url).toBe('/AdminRoutes/investigation/edge/inv-1');
        return {
          data: {
            linkId: 'inv-1',
            relationshipType: 'shared_indicator',
            source: { nodeType: 'indicator', nodeId: '198.51.100.10', label: '198.51.100.10' },
            target: { nodeType: 'asset', nodeId: 'srv-1', label: 'honeypot-a' },
            evidence: { matchField: 'src_ip', matchValue: '198.51.100.10', firstSeen: 'a', lastSeen: 'b', source: 'investigation_correlation' },
          },
        };
      }) as any
    );
    const detail = await investigationGraphService.getEdgeEvidence('inv-1', signal);
    expect(detail.source.nodeId).toBe('198.51.100.10');
    expect(detail.evidence.matchField).toBe('src_ip');
  });

  test('wires InvestigationGraphPage into ViewRouter, navigation, and the route slug table', () => {
    const viewRouter = fs.readFileSync(path.join(ROOT, 'src/components/ViewRouter.tsx'), 'utf8');
    expect(viewRouter).toContain("import InvestigationGraphPage from '../pages/InvestigationGraphPage'");
    expect(viewRouter).toContain("case 'investigation':");

    const navigation = fs.readFileSync(path.join(ROOT, 'src/data/navigation.ts'), 'utf8');
    expect(navigation).toContain("id: 'investigation'");

    const routes = fs.readFileSync(path.join(ROOT, 'src/data/routes.ts'), 'utf8');
    expect(routes).toContain("investigation: 'investigation-graph'");
  });
});
