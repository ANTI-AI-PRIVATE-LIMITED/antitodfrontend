import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  Position,
  useNodesInitialized,
  useReactFlow,
  useStore,
  type Edge,
  type Node,
  type NodeMouseHandler,
  type EdgeMouseHandler,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { AlertTriangle, Fingerprint, RefreshCw, Server, Siren, UserSearch, X } from 'lucide-react';
import { GraphPagination } from '../utils/graphPagination';
import WorkspaceState from '../components/common/WorkspaceState';
import PageHeader from '../components/layout/PageHeader';
import { handleApiError } from '../../api/client';
import {
  investigationGraphService,
  type EdgeEvidenceDetail,
  type GraphEdge,
  type InvestigationNodeType,
} from '../../api/services/investigationGraphService';

interface InvestigationGraphPageProps {
  onNavigate?: (viewId: string) => void;
}

const NODE_TYPES: Array<{ id: InvestigationNodeType; label: string }> = [
  { id: 'indicator', label: 'Indicator (IP)' },
  { id: 'asset', label: 'Asset (server)' },
  { id: 'incident', label: 'Incident' },
  { id: 'actor', label: 'Actor' },
];

const NODE_BATCH_LIMIT = 25;

function nodeKey(nodeType: string, nodeId: string): string {
  return `${nodeType}:${nodeId}`;
}

function iconFor(nodeType: InvestigationNodeType) {
  switch (nodeType) {
    case 'asset':
      return Server;
    case 'incident':
      return Siren;
    case 'actor':
      return UserSearch;
    default:
      return Fingerprint;
  }
}

function colorFor(nodeType: InvestigationNodeType): { border: string; bg: string; text: string } {
  switch (nodeType) {
    case 'asset':
      return { border: '#38bdf855', bg: '#0c1b2b', text: '#7dd3fc' };
    case 'incident':
      return { border: '#f8717155', bg: '#2a0f12', text: '#fca5a5' };
    case 'actor':
      return { border: '#c084fc55', bg: '#1f1230', text: '#d8b4fe' };
    default:
      return { border: '#fbbf2455', bg: '#2a1f0a', text: '#fde68a' };
  }
}

function makeNode(nodeType: InvestigationNodeType, nodeId: string, label: string, x: number, y: number): Node {
  const colors = colorFor(nodeType);
  return {
    id: nodeKey(nodeType, nodeId),
    position: { x, y },
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    data: { nodeType, nodeId, label },
    style: {
      border: `1px solid ${colors.border}`,
      background: colors.bg,
      color: colors.text,
      borderRadius: 10,
      padding: '8px 12px',
      fontSize: 13,
      fontFamily: 'monospace',
      minWidth: 140,
    },
  };
}

function radialPosition(center: { x: number; y: number }, index: number, total: number, radius = 220) {
  const angle = (2 * Math.PI * index) / Math.max(1, total);
  return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) };
}

// Wait for measured nodes and the actual canvas width after opening evidence.
function FitGraph({ count }: { count: number }) {
  const ready = useNodesInitialized();
  const width = useStore(state => state.width);
  const height = useStore(state => state.height);
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (!ready || !width || !height) return;
    const frame = requestAnimationFrame(() => fitView({ padding: 0.16, maxZoom: 1.25 }));
    return () => cancelAnimationFrame(frame);
  }, [ready, width, height, count, fitView]);
  return null;
}

export default function InvestigationGraphPage({ onNavigate: _onNavigate }: InvestigationGraphPageProps) {
  const [seedType, setSeedType] = useState<InvestigationNodeType>('indicator');
  const [seedId, setSeedId] = useState('');
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const seedPending = useRef(false);
  const [loading, setLoading] = useState(false);
  const [correlating, setCorrelating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeLink, setActiveLink] = useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<EdgeEvidenceDetail | null>(null);
  const [evidenceLoading, setEvidenceLoading] = useState(false);

  const evidenceRequest = useRef<AbortController | null>(null);
  const pagination = useRef(new GraphPagination());

  useEffect(() => {
    const graph = pagination.current;
    return () => {
      evidenceRequest.current?.abort();
      graph.reset();
    };
  }, []);

  const resetGraph = useCallback(() => {
    setNodes([]);
    setEdges([]);
    pagination.current.reset();
    evidenceRequest.current?.abort();
    evidenceRequest.current = null;
    setEvidenceLoading(false);
    setActiveLink(null);
    setSelectedEdge(null);
  }, []);

  const addEdgesAndNodes = useCallback(
    (centerKey: string, centerPos: { x: number; y: number }, pageEdges: GraphEdge[], pageIndex: number, hasMore: boolean) => {
      setNodes((prev) => {
        const updated = prev.map((node) => {
          if (node.id !== centerKey) return node;
          const label = node.data.originalLabel ?? node.data.label;
          return { ...node, data: { ...node.data, originalLabel: label, label: hasMore ? label + ' · Load more' : label } };
        });
        const existingIds = new Set(prev.map((n) => n.id));
        const added: Node[] = [];
        pageEdges.forEach((e, i) => {
          const key = nodeKey(e.node.nodeType, e.node.nodeId);
          if (existingIds.has(key) || added.some((n) => n.id === key)) return;
          const pos = pageIndex === 0 && pageEdges.length <= 6
            ? { x: centerPos.x + 370, y: centerPos.y + (i - (pageEdges.length - 1) / 2) * 112 }
            : radialPosition(centerPos, i, pageEdges.length, 320 + pageIndex * 200);
          added.push(makeNode(e.node.nodeType, e.node.nodeId, e.node.label, pos.x, pos.y));
        });
        return [...updated, ...added];
      });

      setEdges((prev) => {
        const existingIds = new Set(prev.map((e) => e.id));
        const added: Edge[] = [];
        for (const e of pageEdges) {
          if (existingIds.has(e.linkId)) continue;
          added.push({
            id: e.linkId,
            source: centerKey,
            target: nodeKey(e.node.nodeType, e.node.nodeId),
            label: e.relationshipType.replace(/_/g, ' '),
            style: { stroke: 'var(--at-muted)', strokeWidth: 1.5 },
            labelStyle: { fill: '#9E9E9E', fontSize: 10 },
            data: { relationshipType: e.relationshipType },
          });
        }
        return added.length ? [...prev, ...added] : prev;
      });
    },
    []
  );

  const expandNode = useCallback(
    async (nodeType: InvestigationNodeType, nodeId: string, centerPos: { x: number; y: number }) => {
      const key = nodeKey(nodeType, nodeId);
      const signal = pagination.current.signal;
      try {
        const batch = await pagination.current.load(key, (cursor) =>
          investigationGraphService.getNodeEdges(nodeType, nodeId, { limit: NODE_BATCH_LIMIT, cursor, signal })
        );
        if (signal.aborted || !batch) return;
        const { result, pageIndex } = batch;
        addEdgesAndNodes(key, centerPos, result.edges, pageIndex, result.nextCursor !== null);
      } catch (err) {
        if (!signal.aborted) setError(handleApiError(err));
      }
    },
    [addEdgesAndNodes]
  );

  const loadSeed = useCallback(async () => {
    if (seedPending.current) return;
    const trimmed = seedId.trim();
    if (!trimmed) {
      setError('Enter a node id to start from (e.g. an IP address for an indicator).');
      return;
    }
    seedPending.current = true;
    resetGraph();
    const signal = pagination.current.signal;
    setLoading(true);
    setError(null);
    try {
      const center = { x: 400, y: 260 };
      setNodes([makeNode(seedType, trimmed, trimmed, center.x, center.y)]);
      await expandNode(seedType, trimmed, center);
    } catch (err) {
      if (!signal.aborted) setError(handleApiError(err));
    } finally {
      seedPending.current = false;
      if (!signal.aborted) setLoading(false);
    }
  }, [seedType, seedId, resetGraph, expandNode]);

  const runCorrelation = useCallback(async () => {
    setCorrelating(true);
    setError(null);
    try {
      const result = await investigationGraphService.runCorrelation();
      setError(
        result.linksCreated + result.linksUpdated === 0
          ? 'No new correlations found in the default time window.'
          : null
      );
    } catch (err) {
      setError(handleApiError(err));
    } finally {
      setCorrelating(false);
    }
  }, []);

  const onNodeClick: NodeMouseHandler = useCallback(
    (_event, node) => {
      const { nodeType, nodeId } = node.data as { nodeType: InvestigationNodeType; nodeId: string };
      void expandNode(nodeType, nodeId, node.position);
    },
    [expandNode]
  );

  const onEdgeClick: EdgeMouseHandler = useCallback(async (_event, edge) => {
    evidenceRequest.current?.abort();
    const request = new AbortController();
    evidenceRequest.current = request;
    setActiveLink(edge.id);
    setEvidenceLoading(true);
    setSelectedEdge(null);
    try {
      const detail = await investigationGraphService.getEdgeEvidence(edge.id, request.signal);
      if (!request.signal.aborted) setSelectedEdge(detail);
    } catch (err) {
      if (!request.signal.aborted) {
        setActiveLink(null);
        setError(handleApiError(err));
      }
    } finally {
      if (!request.signal.aborted) {
        evidenceRequest.current = null;
        setEvidenceLoading(false);
      }
    }
  }, []);

  const visibleEdges = useMemo(() => edges.map(edge =>
    edge.id === activeLink ? { ...edge, style: { stroke: 'var(--at-accent)', strokeWidth: 3 } } : edge
  ), [activeLink, edges]);

  const legend = useMemo(
    () =>
      NODE_TYPES.map(({ id, label }) => {
        const Icon = iconFor(id);
        const colors = colorFor(id);
        return (
          <div key={id} className="flex items-center gap-1.5 text-[10px] text-neutral-400">
            <span
              className="inline-flex h-4 w-4 items-center justify-center rounded"
              style={{ border: `1px solid ${colors.border}`, background: colors.bg, color: colors.text }}
            >
              <Icon size={10} />
            </span>
            {label}
          </div>
        );
      }),
    []
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--at-bg)]">
      <PageHeader
        breadcrumbs={[{ label: 'System' }, { label: 'Investigation Graph' }]}
        title="Investigation Graph"
        description="Trace connections between indicators, assets, incidents and actors."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void runCorrelation()}
              disabled={correlating}
              className="at-btn at-btn-secondary at-btn-sm"
              data-testid="investigation-run-correlation-btn"
            >
              <RefreshCw size={13} className={correlating ? 'animate-spin' : ''} />
              Run correlation
            </button>
          </div>
        }
      />

      <div className="graph-tools">
        <select
          aria-label="Starting node type"
          value={seedType}
          onChange={(e) => setSeedType(e.target.value as InvestigationNodeType)}
          className="at-btn at-btn-secondary at-btn-sm"
          data-testid="investigation-seed-type"
        >
          {NODE_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <input
          type="text"
          aria-label="Starting node ID"
          value={seedId}
          onChange={(e) => setSeedId(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void loadSeed();
          }}
          placeholder={seedType === 'indicator' ? 'Enter IP address' : 'Enter ' + seedType + ' ID'}
          className="rounded-lg border border-[var(--at-border)] bg-[var(--at-surface)] px-3 py-1.5 text-xs text-[var(--at-text)] placeholder:text-neutral-600 focus:outline-none focus:border-[var(--at-accent)]"
          data-testid="investigation-seed-id"
        />
        <button
          type="button"
          onClick={() => void loadSeed()}
          disabled={loading}
          className="at-btn at-btn-primary at-btn-sm"
          data-testid="investigation-load-btn"
        >
          {loading ? 'Loading…' : 'Load'}
        </button>
        <div className="graph-legend">{legend}</div>
      </div>

      {error && (
        <div className="mx-4 sm:mx-6 mt-3 flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          <AlertTriangle size={14} />
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="ml-auto">
            <X size={14} />
          </button>
        </div>
      )}

      <div className={`graph-workspace${activeLink ? ' has-evidence' : ''}`}>
        <div
          className="rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] overflow-hidden"
          data-testid="investigation-graph-canvas"
        >
          {nodes.length === 0 ? (
            <WorkspaceState
              icon={<div className="graph-example"><Server /><Fingerprint /><Siren /></div>}
              title="Start an investigation"
              description="Choose a node type and enter its ID above. Select a node to expand its connections, then select a line to inspect the evidence."
            >
              <button className="at-btn at-btn-secondary" type="button"
                onClick={() => document.querySelector<HTMLInputElement>('[data-testid="investigation-seed-id"]')?.focus()}>
                Enter {seedType === 'indicator' ? 'an IP address' : 'an ID'}
              </button>
            </WorkspaceState>
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={visibleEdges}
              nodesConnectable={false}
              nodesDraggable={false}
              minZoom={0.1}
              onNodeClick={onNodeClick}
              onEdgeClick={onEdgeClick}
              fitView
              proOptions={{ hideAttribution: true }}
            >
              <FitGraph count={nodes.length} />
              <Background color="var(--at-border-strong)" gap={24} />
              <Controls showInteractive={false} />
              {nodes.length > 8 && <MiniMap pannable zoomable style={{ background: 'var(--at-surface)', width: 128, height: 88 }} />}
            </ReactFlow>
          )}
        </div>

        <div className="rounded-xl border border-[var(--at-border)] bg-[var(--at-surface)] flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--at-border)]">
            <button type="button" aria-label="Close evidence" className="at-btn at-btn-ghost float-right"
              onClick={() => {
                evidenceRequest.current?.abort();
                setActiveLink(null);
                setSelectedEdge(null);
                setEvidenceLoading(false);
              }}><X size={16} /></button>
            <h3 className="text-sm font-semibold text-[var(--at-text)]">Edge evidence</h3>
            <p className="text-[11px] text-neutral-500 mt-0.5">Details for the highlighted connection.</p>
          </div>
          <div className="flex-1 overflow-y-auto p-4" data-testid="investigation-evidence-panel">
            {evidenceLoading ? (
              <div className="text-xs text-neutral-500">Loading evidence…</div>
            ) : !selectedEdge ? (
              <div className="text-xs text-neutral-600">No edge selected.</div>
            ) : (
              <dl className="space-y-3 text-xs">
                <div>
                  <dt className="text-neutral-500 uppercase tracking-wide text-[10px]">Relationship</dt>
                  <dd className="text-[var(--at-text)] mt-0.5">{selectedEdge.relationshipType.replace(/_/g, ' ')}</dd>
                </div>
                <div>
                  <dt className="text-neutral-500 uppercase tracking-wide text-[10px]">Connects</dt>
                  <dd className="text-[var(--at-text)] mt-0.5">
                    {selectedEdge.source.label} ({selectedEdge.source.nodeType}) ↔ {selectedEdge.target.label} (
                    {selectedEdge.target.nodeType})
                  </dd>
                </div>
                <div>
                  <dt className="text-neutral-500 uppercase tracking-wide text-[10px]">Matching field</dt>
                  <dd className="text-[var(--at-text)] mt-0.5">
                    {selectedEdge.evidence.matchField} = {selectedEdge.evidence.matchValue}
                  </dd>
                </div>
                <div>
                  <dt className="text-neutral-500 uppercase tracking-wide text-[10px]">First seen</dt>
                  <dd className="text-[var(--at-text)] mt-0.5">{selectedEdge.evidence.firstSeen}</dd>
                </div>
                <div>
                  <dt className="text-neutral-500 uppercase tracking-wide text-[10px]">Last seen</dt>
                  <dd className="text-[var(--at-text)] mt-0.5">{selectedEdge.evidence.lastSeen}</dd>
                </div>
                <div>
                  <dt className="text-neutral-500 uppercase tracking-wide text-[10px]">Source</dt>
                  <dd className="text-[var(--at-text)] mt-0.5">{selectedEdge.evidence.source}</dd>
                </div>
              </dl>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
