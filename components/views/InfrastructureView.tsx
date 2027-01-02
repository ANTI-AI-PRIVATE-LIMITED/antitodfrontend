import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
    Server, Cpu, HardDrive, Box, Play, Square, RotateCcw, Trash2, Terminal,
    Plus, RefreshCw, ChevronRight, Copy, Check, AlertTriangle, Wifi, WifiOff,
    Clock, Package, Layers, Activity, BarChart2, CloudCog, Network, ShieldCheck,
    X, Edit2, ToggleLeft, ToggleRight, Download, Upload, ChevronDown, Loader2,
    Globe, MonitorCog, KeyRound, Radio, Eye, EyeOff, Bell, CheckCircle2, Wrench
} from 'lucide-react';
import {
    adminService,
    RegisterShipperResponse,
    Shipper,
    ListShippersResponse,
} from '../../api/services/adminService';
import {
    agentService,
    ServersOverviewResponse, ServerOverviewItem, ServerDetailResponse,
    EvaluatedServerHealth, ServerHealthAlertItem,
    AgentStatus, DeploymentStatus, TemplateCategory,
    ListContainersResponse, ContainerSummary,
    ListDeploymentsResponse, ListTemplatesResponse, DeploymentTemplate,
    AgentMetrics, RegisterAgentResponse, DeployStackResponse,
    AgentInstallScriptResponse, DeleteAgentHardResponse,
    AssetImportanceLevel,
} from '../../api/services/agentService';
import { formatRelativeAge, serverHealthAlertsStore } from '../../api/services/serverHealthAlertsStore';
import { handleApiError } from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import { isPublicDemo } from '../../src/utils/demoMode';
import { ASSET_IMPORTANCE_OPTIONS } from '../../src/utils/riskScoring';
import { isValidAllowedIp, isValidIpAddress } from '../../src/utils/networkValidation';
import { ensureHostNetworkingCompose, inspectComposeNetworking } from '../../src/utils/honeypotCompose';
import {
    DEMO_INFRA_TOOLTIP,
    DEMO_SERVERS_OVERVIEW,
    DEMO_SHIPPERS,
    DEMO_TEMPLATES,
    getDemoAgentMetrics,
    getDemoContainers,
    getDemoDeployments,
    getDemoServerDetail,
} from '../../src/data/demo/infrastructure';

// ── Utility helpers ────────────────────────────────────────────────────────

const agentStatusBadge = (status: AgentStatus | 'none') => {
    const map: Record<string, { label: string; cls: string; dot: string }> = {
        online:  { label: 'ONLINE',  cls: 'text-white  bg-neutral-500/10  border-neutral-500/30',  dot: 'bg-neutral-500'  },
        pending: { label: 'PENDING', cls: 'text-white bg-neutral-500/10 border-neutral-500/30', dot: 'bg-neutral-400 animate-pulse' },
        offline: { label: 'OFFLINE', cls: 'text-red-400    bg-red-500/10    border-red-500/30',    dot: 'bg-red-500'    },
        error:   { label: 'ERROR',   cls: 'text-red-400    bg-red-500/10    border-red-500/30',    dot: 'bg-red-500'    },
        none:    { label: 'NO AGENT',cls: 'text-[#AAA]   bg-[#151515]      border-[#333]',      dot: 'bg-neutral-500'   },
    };
    const c = map[status] ?? map.none;
    return (
        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${c.cls}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} />
            {c.label}
        </span>
    );
};

const deployStatusBadge = (status: DeploymentStatus) => {
    const map: Record<DeploymentStatus, { label: string; cls: string }> = {
        active:    { label: 'ACTIVE',    cls: 'text-white  bg-neutral-500/10  border-neutral-500/30'  },
        deploying: { label: 'DEPLOYING', cls: 'text-white bg-neutral-500/10 border-neutral-500/30' },
        stopped:   { label: 'STOPPED',   cls: 'text-[#AAA]   bg-[#1C1C1C]      border-neutral-600'      },
        error:     { label: 'ERROR',     cls: 'text-red-400    bg-red-500/10    border-red-500/30'    },
        removed:   { label: 'REMOVED',   cls: 'text-neutral-600   bg-[#111]      border-[#222]'      },
    };
    const c = map[status] ?? map.stopped;
    return <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${c.cls}`}>{c.label}</span>;
};

const containerStateBadge = (state: string) => {
    if (state === 'running') return <span className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold text-white bg-neutral-500/10 border-neutral-500/30">RUNNING</span>;
    if (state === 'exited')  return <span className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold text-[#AAA] bg-[#1C1C1C] border-neutral-600">EXITED</span>;
    return <span className="px-2 py-0.5 rounded border text-[10px] font-mono font-bold text-white bg-neutral-500/10 border-neutral-500/30">{state.toUpperCase()}</span>;
};

const fmtBytes = (b: number) => {
    if (b >= 1_073_741_824) return `${(b / 1_073_741_824).toFixed(1)} GB`;
    if (b >= 1_048_576)     return `${(b / 1_048_576).toFixed(0)} MB`;
    return `${b} B`;
};

const fmtDate = (s: string) => {
    try { return new Date(s).toLocaleString(); } catch { return s; }
};

const eventFreshnessBadge = (health?: EvaluatedServerHealth) => {
    if (!health) return null;
    if (health.inMaintenance) {
        return (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono font-bold text-amber-300 bg-amber-500/15 border-amber-500/35">
                <Wrench size={10} /> MAINTENANCE
            </span>
        );
    }
    const map: Record<EvaluatedServerHealth['eventFreshnessStatus'], { label: string; cls: string }> = {
        fresh:          { label: 'LOGS FRESH',    cls: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' },
        stale:          { label: 'LOGS STALE',    cls: 'text-amber-300 bg-amber-500/15 border-amber-500/40' },
        no_events:      { label: 'AWAITING LOGS', cls: 'text-sky-300 bg-sky-500/10 border-sky-500/30' },
        not_applicable: { label: 'N/A',           cls: 'text-neutral-500 bg-[#151515] border-[#262626]' },
    };
    const c = map[health.eventFreshnessStatus] ?? map.not_applicable;
    return (
        <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold whitespace-nowrap ${c.cls}`}>
            {c.label}
        </span>
    );
};

const connectionHealthBadge = (health?: EvaluatedServerHealth, fallbackAgentStatus?: AgentStatus | 'none') => {
    if (!health) return agentStatusBadge(fallbackAgentStatus ?? 'none');
    const map: Record<string, { label: string; cls: string; dot: string }> = {
        online:  { label: 'ONLINE',   cls: 'text-white bg-emerald-500/10 border-emerald-500/30', dot: 'bg-emerald-400' },
        stale:   { label: 'HB STALE', cls: 'text-amber-300 bg-amber-500/15 border-amber-500/40', dot: 'bg-amber-400 animate-pulse' },
        pending: { label: 'PENDING',  cls: 'text-white bg-neutral-500/10 border-neutral-500/30', dot: 'bg-neutral-400 animate-pulse' },
        offline: { label: 'OFFLINE',  cls: 'text-red-400 bg-red-500/10 border-red-500/30',       dot: 'bg-red-500' },
        error:   { label: 'ERROR',    cls: 'text-red-400 bg-red-500/10 border-red-500/30',       dot: 'bg-red-500' },
        none:    { label: 'NO AGENT', cls: 'text-[#AAA] bg-[#151515] border-[#333]',             dot: 'bg-neutral-500' },
    };
    const c = map[health.connectionStatus] ?? map.none;
    return (
        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-mono font-bold whitespace-nowrap ${c.cls}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} />
            {c.label}
        </span>
    );
};

const assetImportanceBadge = (importance?: AssetImportanceLevel | null, role?: string | null) => {
    const map: Record<string, { label: string; cls: string }> = {
        critical: { label: 'CRIT 1.30x', cls: 'text-red-300 bg-red-500/15 border-red-500/35' },
        high:     { label: 'HIGH 1.15x', cls: 'text-orange-300 bg-orange-500/15 border-orange-500/35' },
        standard: { label: 'STD 1.00x',  cls: 'text-neutral-300 bg-[#181818] border-[#333]' },
        low:      { label: 'LOW 0.80x',  cls: 'text-neutral-400 bg-[#141414] border-[#262626]' },
        unset:    { label: 'UNSET',      cls: 'text-amber-300 bg-amber-500/10 border-amber-500/30 border-dashed' },
    };
    const key = importance && map[importance] ? importance : 'unset';
    const c = map[key];
    return (
        <span
            title={role ? `Asset Role: ${role}` : importance ? `Risk importance: ${importance}` : 'Asset importance not set (neutral 1.00x fallback)'}
            className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold uppercase tracking-wider whitespace-nowrap ${c.cls}`}
        >
            {c.label}
        </span>
    );
};

const MaintenanceWindowModal: React.FC<{
    server: { ServerId: string; Hostname: string };
    initialReason?: string | null;
    onSuccess: () => void;
    onClose: () => void;
}> = ({ server, initialReason, onSuccess, onClose }) => {
    const [durationMinutes, setDurationMinutes] = useState(60);
    const [reason, setReason] = useState(initialReason ?? 'Planned OS / honeypot maintenance');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const submit = async () => {
        setSaving(true);
        setError('');
        try {
            await agentService.setServerMaintenance(server.ServerId, {
                durationMinutes,
                reason: reason.trim() || 'Scheduled maintenance',
            });
            onSuccess();
        } catch (e: any) {
            setError(e?.response?.data?.message ?? 'Failed to schedule maintenance window');
        } finally {
            setSaving(false);
        }
    };

    return (
        <InfraModalBackdrop onClose={onClose}>
            <div className="bg-[#111] border border-[#333] rounded-xl w-full max-w-md shadow-2xl flex flex-col overflow-hidden my-auto">
                <div className="flex items-start justify-between gap-3 p-4 border-b border-[#222]">
                    <div className="min-w-0">
                        <h3 className="text-base font-bold text-white font-cyber">Schedule Maintenance</h3>
                        <p className="text-xs text-[#AAA] font-mono mt-0.5 truncate">
                            {server.Hostname} — suppresses outage alerts while active
                        </p>
                    </div>
                    <ModalCloseButton onClose={onClose} label="Close maintenance dialog" />
                </div>
                <div className="p-4 space-y-4">
                    <div>
                        <label className="text-xs text-[#AAA] font-mono block mb-1.5">Duration</label>
                        <div className="grid grid-cols-4 gap-2 mb-2">
                            {[30, 60, 240, 1440].map((m) => (
                                <button
                                    key={m}
                                    type="button"
                                    onClick={() => setDurationMinutes(m)}
                                    className={`py-1.5 rounded border text-xs font-mono transition-colors ${
                                        durationMinutes === m
                                            ? 'bg-accent/15 border-accent/40 text-accent font-bold'
                                            : 'bg-[#151515] border-[#333] text-neutral-300 hover:border-neutral-500'
                                    }`}
                                >
                                    {m < 60 ? `${m}m` : `${m / 60}h`}
                                </button>
                            ))}
                        </div>
                        <input
                            type="number"
                            min={1}
                            max={43200}
                            value={durationMinutes}
                            onChange={(e) => setDurationMinutes(Math.max(1, Number(e.target.value) || 1))}
                            className="w-full bg-[#151515] border border-[#333] text-neutral-200 rounded-lg px-3 py-1.5 text-xs font-mono"
                        />
                    </div>
                    <div>
                        <label className="text-xs text-[#AAA] font-mono block mb-1">Reason</label>
                        <input
                            type="text"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            maxLength={240}
                            placeholder="Kernel upgrade, sensor redeploy..."
                            className="w-full bg-[#151515] border border-[#333] text-neutral-200 rounded-lg px-3 py-2 text-xs font-mono"
                        />
                    </div>
                    {error && (
                        <div className="flex items-center gap-1.5 text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded px-2.5 py-1.5 font-mono">
                            <AlertTriangle size={12} /> {error}
                        </div>
                    )}
                </div>
                <div className="p-4 border-t border-[#222] flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-3.5 py-1.5 rounded-lg bg-[#151515] hover:bg-[#1C1C1C] text-neutral-300 text-xs font-mono"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={submit}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-mono font-bold flex items-center gap-1.5 disabled:opacity-50"
                    >
                        {saving && <Loader2 size={12} className="animate-spin" />} Start Maintenance
                    </button>
                </div>
            </div>
        </InfraModalBackdrop>
    );
};

// ── CopyButton ─────────────────────────────────────────────────────────────

/** Lower-case helper: does the signed-in user hold this permission? Server still enforces it. */
const useCan = () => {
    const { permissions } = useAuth();
    return (p: string) => permissions.includes(p);
};

const CopyButton: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => {
    const [copied, setCopied] = useState(false);
    const copy = () => {
        navigator.clipboard.writeText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };
    return (
        <button onClick={copy} className={`p-1.5 rounded hover:bg-white/10 transition-colors ${className}`} title="Copy">
            {copied ? <Check size={14} className="text-white" /> : <Copy size={14} className="text-[#AAA] hover:text-white" />}
        </button>
    );
};

// ── Modal Shell & Close Controls ───────────────────────────────────────────

const ModalCloseButton: React.FC<{ onClose: () => void; label?: string }> = ({
    onClose,
    label = 'Close modal',
}) => (
    <button
        type="button"
        onClick={onClose}
        aria-label={label}
        title="Close"
        className="shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#1A1A1A] border border-[#333] text-neutral-200 hover:text-white hover:bg-[#242424] hover:border-neutral-500 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
        <X size={16} />
    </button>
);

const InfraModalBackdrop: React.FC<{
    onClose: () => void;
    closeOnBackdrop?: boolean;
    children: React.ReactNode;
}> = ({ onClose, closeOnBackdrop = true, children }) => {
    const startedOnBackdropRef = useRef(false);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                onClose();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    const backdrop = (
        <div
            role="dialog"
            aria-modal="true"
            onMouseDown={e => {
                startedOnBackdropRef.current = e.target === e.currentTarget;
            }}
            onClick={e => {
                const clickedBackdrop = startedOnBackdropRef.current && e.target === e.currentTarget;
                startedOnBackdropRef.current = false;
                if (closeOnBackdrop && clickedBackdrop) {
                    onClose();
                }
            }}
            className="fixed inset-0 z-[520] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
        >
            {children}
        </div>
    );

    if (typeof document !== 'undefined' && document.body) {
        return createPortal(backdrop, document.body);
    }
    return backdrop;
};

// ── ConfirmDialog ──────────────────────────────────────────────────────────

interface ConfirmDialogProps {
    title: string;
    message: string;
    confirmLabel?: string;
    danger?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}
const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ title, message, confirmLabel = 'Confirm', danger = false, onConfirm, onCancel }) => (
    <InfraModalBackdrop onClose={onCancel}>
        <div className="bg-[#111] border border-[#333] rounded-xl p-5 sm:p-6 max-w-md w-full max-h-[90vh] max-h-[90dvh] flex flex-col overflow-hidden my-auto shadow-2xl">
            <div className="flex items-start justify-between gap-3 mb-2 shrink-0">
                <h3 className="text-lg font-bold text-white font-cyber min-w-0">{title}</h3>
                <ModalCloseButton onClose={onCancel} label="Close confirmation" />
            </div>
            <p className="text-sm text-neutral-300 mb-6 overflow-y-auto">{message}</p>
            <div className="flex justify-end gap-3 shrink-0">
                <button type="button" onClick={onCancel} className="px-4 py-2 rounded-lg bg-[#151515] hover:bg-[#1C1C1C] text-neutral-300 text-sm font-mono transition-colors">Cancel</button>
                <button type="button" onClick={onConfirm} className={`px-4 py-2 rounded-lg text-white text-sm font-mono font-bold transition-colors ${danger ? 'bg-red-600 hover:bg-red-500' : 'bg-red-500/20 hover:bg-red-500/30 text-red-500 border border-red-500/30'}`}>{confirmLabel}</button>
            </div>
        </div>
    </InfraModalBackdrop>
);

// ── InstallCommandModal ────────────────────────────────────────────────────

const InstallCommandModal: React.FC<{
    result: RegisterAgentResponse;
    onClose: () => void;
}> = ({ result, onClose }) => {
    const [showFull, setShowFull] = useState(false);
    const [fullScript, setFullScript] = useState<AgentInstallScriptResponse | null>(null);
    const [loadingFull, setLoadingFull] = useState(false);

    const loadFull = async () => {
        if (fullScript) { setShowFull(true); return; }
        setLoadingFull(true);
        try {
            const s = await agentService.getInstallScript(result.agent.AgentId, true);
            setFullScript(s);
            setShowFull(true);
        } finally { setLoadingFull(false); }
    };

    const current = showFull && fullScript ? fullScript.script : result.installCommand;

    return (
        <InfraModalBackdrop onClose={onClose}>
            <div className="bg-[#111] border border-[#333] rounded-xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh] max-h-[90dvh] overflow-hidden my-auto">
                <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-[#222] shrink-0">
                    <div className="min-w-0">
                        <h3 className="text-lg font-bold text-white font-cyber">Agent Registered</h3>
                        <p className="text-xs text-[#AAA] mt-1">Run this command on the target server to connect the agent.</p>
                    </div>
                    <ModalCloseButton onClose={onClose} label="Close install instructions" />
                </div>
                <div className="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-4">
                    {/* Instructions */}
                    <ol className="space-y-1">
                        {result.instructions.map((step, i) => (
                            <li key={i} className="text-xs text-neutral-300 font-mono">{step}</li>
                        ))}
                    </ol>
                    {/* Script toggle */}
                    <div className="flex items-center gap-3">
                        <button onClick={() => { setShowFull(false); }} className={`text-xs px-3 py-1.5 rounded-lg border transition-colors font-mono ${!showFull ? 'bg-accent/10 border-accent/30 text-accent' : 'bg-[#151515] border-[#333] text-[#AAA] hover:text-white'}`}>Agent Only</button>
                        <button onClick={loadFull} disabled={loadingFull} className={`text-xs px-3 py-1.5 rounded-lg border transition-colors font-mono flex items-center gap-1 ${showFull ? 'bg-accent/10 border-accent/30 text-accent' : 'bg-[#151515] border-[#333] text-[#AAA] hover:text-white'}`}>
                            {loadingFull && <Loader2 size={12} className="animate-spin"/>}Full Docker Setup
                        </button>
                    </div>
                    {/* Script block */}
                    <div className="relative">
                        <pre className="bg-[#111]/80 border border-[#333] rounded-lg p-4 text-xs text-white font-mono overflow-x-auto whitespace-pre-wrap break-all">{current}</pre>
                        <div className="absolute top-2 right-2"><CopyButton text={current} /></div>
                    </div>
                    <p className="text-xs text-[#888]">The agent will appear as <strong className="text-white">PENDING → ONLINE</strong> within 60 seconds after running the command.</p>
                </div>
                <div className="p-4 border-t border-[#222] shrink-0 flex justify-end">
                    <button type="button" onClick={onClose} className="px-4 py-2 bg-accent/10 hover:bg-accent/20 border border-accent/30 text-accent text-sm font-mono rounded-lg transition-colors">Done</button>
                </div>
            </div>
        </InfraModalBackdrop>
    );
};

// ── ContainerLogsModal ─────────────────────────────────────────────────────

const ContainerLogsModal: React.FC<{
    agentId: string;
    container: ContainerSummary;
    onClose: () => void;
}> = ({ agentId, container, onClose }) => {
    const [tail, setTail] = useState(200);
    const [logs, setLogs] = useState('');
    const [loading, setLoading] = useState(false);
    const endRef = useRef<HTMLDivElement>(null);

    const load = useCallback(async (t = tail) => {
        setLoading(true);
        try {
            const r = await agentService.getContainerLogs(agentId, container.id, t);
            setLogs(r.logs);
            setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
        } catch (e: any) {
            setLogs(`Error loading logs: ${e?.response?.data?.message ?? e.message}`);
        } finally { setLoading(false); }
    }, [agentId, container.id, tail]);

    useEffect(() => { load(); }, []);

    return (
        <InfraModalBackdrop onClose={onClose}>
            <div className="bg-[#111] border border-[#333] rounded-xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[90vh] max-h-[90dvh] overflow-hidden my-auto" style={{ height: '80vh' }}>
                <div className="flex items-center justify-between gap-3 p-4 border-b border-[#222] shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <Terminal size={18} className="text-accent shrink-0" />
                        <span className="font-mono text-white font-bold truncate">{container.name}</span>
                        <span className="text-[#888] text-xs font-mono truncate hidden sm:inline">{container.image}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <select value={tail} onChange={e => { const v = Number(e.target.value); setTail(v); load(v); }} className="bg-[#151515] border border-[#333] text-neutral-300 text-xs rounded px-2 py-1 font-mono">
                            {[50, 100, 200, 500, 1000].map(n => <option key={n} value={n}>Tail {n}</option>)}
                        </select>
                        <button onClick={() => load()} disabled={loading} className="p-1.5 rounded hover:bg-[#151515] text-[#AAA] hover:text-white"><RefreshCw size={15} className={loading ? 'animate-spin' : ''}/></button>
                        <ModalCloseButton onClose={onClose} label="Close container logs" />
                    </div>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 bg-[#111]/80 font-mono text-xs text-white leading-relaxed whitespace-pre-wrap">
                    {loading ? <span className="text-[#888] animate-pulse">Loading logs...</span> : logs || <span className="text-neutral-600">No log output.</span>}
                    <div ref={endRef} />
                </div>
            </div>
        </InfraModalBackdrop>
    );
};

// ── DeployModal ─────────────────────────────────────────────────────────────

interface DeployErrorDetail {
    message: string;
    detail?: string;
    deploymentId?: string;
}

const DeployModal: React.FC<{
    agentId: string;
    templates: DeploymentTemplate[];
    onSuccess: (res: DeployStackResponse) => void;
    onClose: () => void;
}> = ({ agentId, templates, onSuccess, onClose }) => {
    const [selectedId, setSelectedId] = useState(templates[0]?.TemplateId ?? '');
    const [envVars, setEnvVars] = useState<Record<string, string>>({});
    const [stackName, setStackName] = useState('');
    const [loading, setLoading] = useState(false);
    const [deployError, setDeployError] = useState<DeployErrorDetail | null>(null);

    const selected = templates.find(t => t.TemplateId === selectedId);

    useEffect(() => {
        if (!selected) return;
        const defaults: Record<string, string> = {};
        Object.entries(selected.EnvTemplate ?? {}).forEach(([k, v]) => { defaults[k] = v.default; });
        setEnvVars(defaults);
        setStackName('');
    }, [selectedId]);

    const submit = async () => {
        if (!selectedId) { setDeployError({ message: 'Select a template.' }); return; }
        setLoading(true); setDeployError(null);
        try {
            const res = await agentService.deployStack(agentId, {
                TemplateId: selectedId,
                envVars: Object.fromEntries(Object.entries(envVars).filter(([, v]) => v !== '')),
                ...(stackName ? { stackName } : {}),
            });
            onSuccess(res);
        } catch (e: any) {
            const body = e?.response?.data;
            setDeployError({
                message: body?.message ?? 'Deployment failed',
                detail: body?.error ?? undefined,
                deploymentId: body?.deploymentId ?? undefined,
            });
        } finally { setLoading(false); }
    };

    return (
        <InfraModalBackdrop onClose={onClose}>
            <div className="bg-[#111] border border-[#333] rounded-xl w-full max-w-xl shadow-2xl flex flex-col max-h-[90vh] max-h-[90dvh] overflow-hidden my-auto">
                <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-[#222] shrink-0">
                    <div className="min-w-0">
                        <h3 className="text-lg font-bold text-white font-cyber">Deploy Stack</h3>
                        <p className="text-xs text-[#AAA] mt-1">Deploy a template as a Docker Stack to this agent.</p>
                    </div>
                    <ModalCloseButton onClose={onClose} label="Close deploy stack modal" />
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-4">
                    {/* Template picker */}
                    <div>
                        <label className="text-xs text-[#AAA] font-mono block mb-1">Template *</label>
                        <select value={selectedId} onChange={e => setSelectedId(e.target.value)} className="w-full bg-[#151515] border border-[#333] text-neutral-200 rounded-lg px-3 py-2 text-sm font-mono">
                            {templates.filter(t => t.IsActive).map(t => (
                                <option key={t.TemplateId} value={t.TemplateId}>{t.Name} — {t.Category}</option>
                            ))}
                        </select>
                        {selected && <p className="text-xs text-[#888] mt-1">{selected.Description}</p>}
                        {selected && selected.Category === 'honeypot' && (() => {
                            const netReport = inspectComposeNetworking(selected.StackFileContent);
                            return netReport.usesHostNetworking ? (
                                <div className="mt-2 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-mono text-emerald-300">
                                    <ShieldCheck size={13} className="shrink-0 text-emerald-400" />
                                    <span>Host Networking (<code>network_mode: host</code>) — preserves real attacker source IPs for GeoIP & ASN profiling.</span>
                                </div>
                            ) : (
                                <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-mono text-amber-300">
                                    <AlertTriangle size={13} className="mt-0.5 shrink-0 text-amber-400" />
                                    <span>Legacy bridge template detected (172.17.0.1 gateway NAT risk) — backend automatically upgrades this stack to <code>network_mode: host</code> on deploy.</span>
                                </div>
                            );
                        })()}
                    </div>
                    {/* Stack name */}
                    <div>
                        <label className="text-xs text-[#AAA] font-mono block mb-1">Stack Name <span className="text-neutral-600">(optional)</span></label>
                        <input value={stackName} onChange={e => setStackName(e.target.value)} placeholder={selected ? `${selected.Name.toLowerCase().replace(/\s+/g, '-')}-...` : ''} className="w-full bg-[#151515] border border-[#333] text-neutral-200 rounded-lg px-3 py-2 text-sm font-mono placeholder-neutral-600" />
                    </div>
                    {/* Env vars */}
                    {selected && Object.keys(selected.EnvTemplate ?? {}).length > 0 && (
                        <div>
                            <p className="text-xs text-[#AAA] font-mono mb-2">Environment Variables</p>
                            <div className="space-y-2">
                                {Object.entries(selected.EnvTemplate).map(([key, meta]) => (
                                    <div key={key}>
                                        <label className="text-[10px] text-[#888] font-mono">{key}{meta.required && <span className="text-red-400"> *</span>} — <span className="text-neutral-600">{meta.description}</span></label>
                                        <input value={envVars[key] ?? ''} onChange={e => setEnvVars(prev => ({ ...prev, [key]: e.target.value }))} placeholder={meta.default} className="w-full bg-[#151515] border border-[#333] text-neutral-200 rounded px-2 py-1.5 text-xs font-mono placeholder-neutral-600 mt-0.5" />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                    {deployError && (
                        <div className="space-y-2 bg-red-500/10 border border-red-500/30 rounded-lg p-3">
                            <div className="flex items-start gap-2">
                                <AlertTriangle size={14} className="text-red-400 mt-0.5 shrink-0" />
                                <div className="min-w-0">
                                    <p className="text-xs text-red-400 font-mono font-bold">{deployError.message}</p>
                                    {deployError.deploymentId && (
                                        <p className="text-[10px] text-red-500/70 font-mono mt-0.5">Deployment ID: {deployError.deploymentId}</p>
                                    )}
                                </div>
                            </div>
                            {deployError.detail && (
                                <pre className="text-[11px] text-red-300 font-mono bg-[#111]/40 rounded p-2 overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">{deployError.detail}</pre>
                            )}
                        </div>
                    )}
                </div>
                <div className="p-4 border-t border-[#222] shrink-0 flex justify-end gap-3">
                    <button onClick={onClose} className="px-4 py-2 rounded-lg bg-[#151515] hover:bg-[#1C1C1C] text-neutral-300 text-sm font-mono">Cancel</button>
                    <button type="button" onClick={submit} disabled={loading || !selectedId} className="px-4 py-2 rounded-lg bg-accent/10 hover:bg-accent/20 border border-accent/30 text-accent text-sm font-mono font-bold disabled:opacity-50 flex items-center gap-2">
                        {loading && <Loader2 size={14} className="animate-spin"/>}Deploy
                    </button>
                </div>
            </div>
        </InfraModalBackdrop>
    );
};

// ── TemplateFormModal ──────────────────────────────────────────────────────

const TemplateFormModal: React.FC<{
    template?: DeploymentTemplate | null;
    onSuccess: () => void;
    onClose: () => void;
}> = ({ template, onSuccess, onClose }) => {
    const [name, setName] = useState(template?.Name ?? '');
    const [description, setDescription] = useState(template?.Description ?? '');
    const [category, setCategory] = useState<TemplateCategory>(template?.Category ?? 'honeypot');
    const [stackContent, setStackContent] = useState(template?.StackFileContent ?? '');
    const [envJson, setEnvJson] = useState(template?.EnvTemplate ? JSON.stringify(template.EnvTemplate, null, 2) : '{}');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const composeNetReport = inspectComposeNetworking(stackContent);

    const submit = async () => {
        if (!name.trim()) { setError('Name is required.'); return; }
        if (!stackContent.trim()) { setError('Stack file content is required.'); return; }
        let envTemplate: Record<string, any> = {};
        try { envTemplate = JSON.parse(envJson); } catch { setError('Invalid JSON in Environment Template.'); return; }
        const finalStackContent =
            category === 'honeypot'
                ? ensureHostNetworkingCompose(stackContent, { category }).stackFileContent
                : stackContent;
        setLoading(true); setError('');
        try {
            if (template) {
                await agentService.updateTemplate(template.TemplateId, { Name: name, Description: description, Category: category, StackFileContent: finalStackContent, EnvTemplate: envTemplate });
            } else {
                await agentService.createTemplate({ Name: name, Description: description, Category: category, StackFileContent: finalStackContent, EnvTemplate: envTemplate });
            }
            onSuccess();
        } catch (e: any) {
            setError(e?.response?.data?.message ?? 'Failed to save template');
        } finally { setLoading(false); }
    };

    return (
        <InfraModalBackdrop onClose={onClose}>
            <div className="bg-[#111] border border-[#333] rounded-xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh] max-h-[90dvh] overflow-hidden my-auto">
                <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-[#222] shrink-0">
                    <h3 className="text-lg font-bold text-white font-cyber min-w-0">{template ? 'Edit Template' : 'New Template'}</h3>
                    <ModalCloseButton onClose={onClose} label="Close template modal" />
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="col-span-2">
                            <label className="text-xs text-[#AAA] font-mono block mb-1">Name *</label>
                            <input value={name} onChange={e => setName(e.target.value)} className="w-full bg-[#151515] border border-[#333] text-neutral-200 rounded-lg px-3 py-2 text-sm font-mono" placeholder="Cowrie SSH Honeypot"/>
                        </div>
                        <div>
                            <label className="text-xs text-[#AAA] font-mono block mb-1">Category</label>
                            <select value={category} onChange={e => setCategory(e.target.value as TemplateCategory)} className="w-full bg-[#151515] border border-[#333] text-neutral-200 rounded-lg px-3 py-2 text-sm font-mono">
                                <option value="honeypot">honeypot</option>
                                <option value="utility">utility</option>
                                <option value="monitoring">monitoring</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-xs text-[#AAA] font-mono block mb-1">Description</label>
                            <input value={description} onChange={e => setDescription(e.target.value)} className="w-full bg-[#151515] border border-[#333] text-neutral-200 rounded-lg px-3 py-2 text-sm font-mono" placeholder="Brief description..."/>
                        </div>
                    </div>
                    <div>
                        <label className="text-xs text-[#AAA] font-mono block mb-1">Docker Compose / Stack File *</label>
                        {category === 'honeypot' && stackContent.trim() && (
                            composeNetReport.usesHostNetworking ? (
                                <div className="mb-2 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-mono text-emerald-300">
                                    <ShieldCheck size={13} className="shrink-0 text-emerald-400" />
                                    <span>HOST NETWORKING ACTIVE (<code>network_mode: host</code>) — real attacker source IPs & GeoIP/ASN preserved.</span>
                                </div>
                            ) : (
                                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-mono text-amber-300">
                                    <span className="flex items-center gap-1.5">
                                        <AlertTriangle size={13} className="shrink-0 text-amber-400" />
                                        Bridge port mapping masks attacker source IPs behind 172.17.0.1. Honeypot templates enforce <code>network_mode: host</code>.
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setStackContent(ensureHostNetworkingCompose(stackContent, { category: 'honeypot' }).stackFileContent)}
                                        className="px-2.5 py-1 rounded border border-amber-400/40 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold transition-colors"
                                    >
                                        Enforce network_mode: host
                                    </button>
                                </div>
                            )
                        )}
                        <textarea value={stackContent} onChange={e => setStackContent(e.target.value)} rows={10} className="w-full bg-[#111]/80 border border-[#333] text-white rounded-lg p-3 text-xs font-mono resize-y" placeholder={"version: '3.8'\nservices:\n  cowrie:\n    image: cowrie/cowrie:latest\n    network_mode: host"} />
                    </div>
                    <div>
                        <label className="text-xs text-[#AAA] font-mono block mb-1">Environment Template <span className="text-neutral-600">(JSON)</span></label>
                        <textarea value={envJson} onChange={e => setEnvJson(e.target.value)} rows={5} className="w-full bg-[#111]/80 border border-[#333] text-white rounded-lg p-3 text-xs font-mono resize-y" placeholder={'{"SSH_PORT": {"description": "SSH port", "default": "2222", "required": false}}'} />
                    </div>
                    {error && <p className="text-xs text-red-400 font-mono bg-red-500/10 border border-red-500/30 rounded px-3 py-2">{error}</p>}
                </div>
                <div className="p-4 border-t border-[#222] shrink-0 flex justify-end gap-3">
                    <button onClick={onClose} className="px-4 py-2 rounded-lg bg-[#151515] hover:bg-[#1C1C1C] text-neutral-300 text-sm font-mono">Cancel</button>
                    <button type="button" onClick={submit} disabled={loading} className="px-4 py-2 rounded-lg bg-accent/10 hover:bg-accent/20 border border-accent/30 text-accent text-sm font-mono font-bold disabled:opacity-50 flex items-center gap-2">
                        {loading && <Loader2 size={14} className="animate-spin"/>}{template ? 'Save Changes' : 'Create Template'}
                    </button>
                </div>
            </div>
        </InfraModalBackdrop>
    );
};

// ── RegisterServerModal ───────────────────────────────────────────────────

const RegisterServerModal: React.FC<{
    onSuccess: () => void;
    onClose: () => void;
}> = ({ onSuccess, onClose }) => {
    const [form, setForm] = useState({
        ServerId: '', Hostname: '', PublicIp: '', Region: '', PrivateIp: '', Provider: 'aws', Os: '',
        AssetImportance: '' as '' | AssetImportanceLevel, AssetRole: '',
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState<Partial<Record<'PublicIp' | 'PrivateIp', string>>>({});

    const set = (k: string, v: string) => {
        setForm(prev => ({ ...prev, [k]: v }));
        if (k === 'PublicIp' || k === 'PrivateIp') {
            setFieldErrors(prev => {
                if (!prev[k]) return prev;
                const next = { ...prev };
                delete next[k];
                return next;
            });
        }
        if (error) setError('');
    };

    const submit = async () => {
        const nextFieldErrors: Partial<Record<'PublicIp' | 'PrivateIp', string>> = {};
        if (!form.ServerId.trim() || !form.Hostname.trim() || !form.PublicIp.trim() || !form.Region.trim()) {
            setError('Server ID, Hostname, Public IP and Region are required.');
            return;
        }
        if (!isValidIpAddress(form.PublicIp)) {
            nextFieldErrors.PublicIp = 'Enter a valid IPv4 or IPv6 address (e.g. 203.0.113.10).';
        }
        if (form.PrivateIp.trim() && !isValidIpAddress(form.PrivateIp)) {
            nextFieldErrors.PrivateIp = 'Enter a valid IPv4 or IPv6 address (e.g. 10.0.1.50).';
        }
        if (nextFieldErrors.PublicIp || nextFieldErrors.PrivateIp) {
            setFieldErrors(nextFieldErrors);
            setError(nextFieldErrors.PublicIp || nextFieldErrors.PrivateIp || 'Invalid IP address.');
            return;
        }
        setFieldErrors({});
        setLoading(true); setError('');
        try {
            await adminService.registerServer({
                ServerId: form.ServerId.trim(),
                Hostname: form.Hostname.trim(),
                PublicIp: form.PublicIp.trim(),
                Region: form.Region.trim(),
                ...(form.PrivateIp.trim() ? { PrivateIp: form.PrivateIp.trim() } : {}),
                ...(form.Provider.trim() ? { Provider: form.Provider.trim() } : {}),
                ...(form.Os.trim() ? { Os: form.Os.trim() } : {}),
                ...(form.AssetImportance ? { AssetImportance: form.AssetImportance } : {}),
                ...(form.AssetRole.trim() ? { AssetRole: form.AssetRole.trim() } : {}),
            });
            onSuccess();
        } catch (e: any) {
            const status = e?.response?.status;
            const data = e?.response?.data;
            if (status === 409) {
                setError(`Server ID "${form.ServerId.trim()}" is already taken. Please choose another Server ID.`);
            } else if (status === 403 || data?.code === 'PLAN_LIMIT_REACHED') {
                const used = data?.used;
                const limit = data?.limit;
                setError(
                    data?.message ||
                    (typeof used === 'number' && typeof limit === 'number'
                        ? `Server limit reached (${used} of ${limit} servers used). Upgrade to Pro for 35 honeypots.`
                        : 'Server limit reached on your plan. Please upgrade to Pro to add more servers.')
                );
            } else if (status === 402 || data?.code === 'PLAN_INACTIVE') {
                setError('Your subscription is inactive. Please renew your plan to register servers.');
            } else {
                setError(handleApiError(e));
            }
        } finally { setLoading(false); }
    };

    const fields: { key: string; label: string; placeholder: string; required?: boolean }[] = [
        { key: 'ServerId',  label: 'Server ID',   placeholder: 'edge-sensor-01',       required: true },
        { key: 'Hostname',  label: 'Hostname',    placeholder: 'honeypot-node-01',     required: true },
        { key: 'PublicIp',  label: 'Public IP',   placeholder: '203.0.113.10',         required: true },
        { key: 'Region',    label: 'Region',      placeholder: 'us-west-2',            required: true },
        { key: 'PrivateIp', label: 'Private IP',  placeholder: '10.0.1.50 (optional)' },
        { key: 'Provider',  label: 'Provider',    placeholder: 'aws' },
        { key: 'Os',        label: 'OS',          placeholder: 'Ubuntu 24.04 (optional)' },
    ];

    return (
        <InfraModalBackdrop onClose={onClose}>
            <div className="bg-[#111] border border-[#333] rounded-xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh] max-h-[90dvh] overflow-hidden my-auto">
                <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-[#222] shrink-0">
                    <div className="min-w-0">
                        <h3 className="text-lg font-bold text-white font-cyber">Register Server</h3>
                        <p className="text-xs text-[#AAA] mt-1">Add a new honeypot server to the fleet.</p>
                    </div>
                    <ModalCloseButton onClose={onClose} label="Close register server modal" />
                </div>
                <div className="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-3">
                    {fields.map(f => {
                        const fieldErr = f.key === 'PublicIp' || f.key === 'PrivateIp' ? fieldErrors[f.key] : undefined;
                        return (
                            <div key={f.key}>
                                <label className="text-xs text-[#AAA] font-mono block mb-1">
                                    {f.label}{f.required && <span className="text-red-400"> *</span>}
                                </label>
                                <input
                                    value={(form as any)[f.key]}
                                    onChange={e => set(f.key, e.target.value)}
                                    placeholder={f.placeholder}
                                    aria-invalid={fieldErr ? true : undefined}
                                    className={`w-full bg-[#151515] border ${fieldErr ? 'border-red-500' : 'border-[#333]'} text-neutral-200 rounded-lg px-3 py-2 text-sm font-mono placeholder-neutral-600 focus:outline-none focus:border-accent`}
                                />
                                {fieldErr && (
                                    <p className="text-[11px] text-red-400 font-mono mt-1">{fieldErr}</p>
                                )}
                            </div>
                        );
                    })}
                    <div className="pt-1 border-t border-[#222] space-y-2.5">
                        <div>
                            <label className="text-xs text-[#AAA] font-mono block mb-1">
                                Asset Importance Tier <span className="text-neutral-600">(risk multiplier, optional)</span>
                            </label>
                            <select
                                value={form.AssetImportance}
                                onChange={e => set('AssetImportance', e.target.value)}
                                className="w-full bg-[#151515] border border-[#333] text-neutral-200 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-accent"
                            >
                                <option value="">Unclassified (neutral 1.00x default)</option>
                                <option value="critical">Critical — 1.30x (Production / Crown Jewel)</option>
                                <option value="high">High — 1.15x (Core Service)</option>
                                <option value="standard">Standard — 1.00x (Normal Workload)</option>
                                <option value="low">Low — 0.80x (Isolated Decoy / Lab)</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-xs text-[#AAA] font-mono block mb-1">
                                Asset Role <span className="text-neutral-600">(optional)</span>
                            </label>
                            <input
                                value={form.AssetRole}
                                onChange={e => set('AssetRole', e.target.value)}
                                placeholder="e.g. Production SSH Bastion / Perimeter Decoy"
                                className="w-full bg-[#151515] border border-[#333] text-neutral-200 rounded-lg px-3 py-2 text-sm font-mono placeholder-neutral-600 focus:outline-none focus:border-accent"
                            />
                        </div>
                    </div>
                    {error && (
                        <div className="flex flex-col gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded p-3">
                            <div className="flex items-start gap-2">
                                <AlertTriangle size={14} className="shrink-0 mt-0.5"/>
                                <span className="flex-1 font-mono">{error}</span>
                            </div>
                            {(error.includes('Server limit reached') || error.includes('Upgrade to Pro')) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        window.dispatchEvent(
                                            new CustomEvent('open-plan-upgrade', {
                                                detail: {
                                                    code: 'PLAN_LIMIT_REACHED',
                                                    message: 'You have reached the server limit on your current plan. Upgrade to Pro for 35 honeypots.',
                                                },
                                            })
                                        );
                                    }}
                                    className="self-start text-[11px] font-bold text-orange-400 hover:text-orange-300 underline font-mono flex items-center gap-1 mt-1"
                                >
                                    Upgrade to Pro Plan (35 Honeypots) →
                                </button>
                            )}
                        </div>
                    )}
                </div>
                <div className="p-4 border-t border-[#222] shrink-0 flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-[#151515] hover:bg-[#1C1C1C] text-neutral-300 text-sm font-mono">Cancel</button>
                    <button type="button" onClick={submit} disabled={loading} className="px-4 py-2 rounded-lg bg-accent/10 hover:bg-accent/20 border border-accent/30 text-accent text-sm font-mono font-bold disabled:opacity-50 flex items-center gap-2">
                        {loading && <Loader2 size={14} className="animate-spin"/>}Register Server
                    </button>
                </div>
            </div>
        </InfraModalBackdrop>
    );
};

// ── ShipperTokenModal ──────────────────────────────────────────────────────

const INSTALL_PACKAGE_ERROR_HINT =
    'The API may not have been able to build the install tarball (for example, missing honeypot-log-shipper sources or tar on the API host).';

function formatRegisterShipperApiError(e: unknown): string {
    const err = e as { response?: { status?: number; data?: { message?: string } } };
    const status = err?.response?.status;
    const msg = err?.response?.data?.message ?? 'Failed to register shipper';
    if (status !== 500) return msg;
    const t = String(msg);
    if (/\binstall\s+package\b|tarball|shipper\.tar|honeypot-log-shipper|\btar\b/i.test(t)) {
        return `${msg} ${INSTALL_PACKAGE_ERROR_HINT}`;
    }
    return msg;
}

const ShipperTokenModal: React.FC<{
    result: RegisterShipperResponse;
    onClose: () => void;
}> = ({ result, onClose }) => {
    const [revealed, setRevealed] = useState(false);
    return (
        <InfraModalBackdrop onClose={onClose} closeOnBackdrop={false}>
            <div className="bg-[#111] border border-neutral-500/40 rounded-xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh] max-h-[90dvh] overflow-hidden my-auto">
                <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-[#222] shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2 bg-neutral-500/10 rounded-lg border border-neutral-500/30 shrink-0">
                            <KeyRound size={18} className="text-white"/>
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-lg font-bold text-white font-cyber">Shipper Registered</h3>
                            <p className="text-xs text-white font-mono mt-0.5">⚠ Copy this token now — it will never be shown again.</p>
                        </div>
                    </div>
                    <ModalCloseButton onClose={onClose} label="Close shipper token modal" />
                </div>
                <div className="p-4 sm:p-5 flex-1 min-h-0 space-y-4 overflow-y-auto custom-scrollbar">
                    {/* IDs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                        <div><span className="text-[#888]">Shipper ID: </span><span className="text-neutral-200">{result.shipper.ShipperId}</span></div>
                        <div><span className="text-[#888]">Allowed IP: </span><span className="text-neutral-200">{result.shipper.AllowedIp}</span></div>
                        <div className="sm:col-span-2"><span className="text-[#888]">Server ID: </span><span className="text-neutral-200">{result.shipper.ServerId}</span></div>
                        <div className="sm:col-span-2 break-all"><span className="text-[#888]">Ingest (config): </span><span className="text-neutral-200">{result.deployment.backendUrl}</span></div>
                    </div>

                    {/* Token */}
                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <label className="text-xs text-[#AAA] font-mono">Auth Token</label>
                            <button onClick={() => setRevealed(r => !r)} className="text-[10px] text-[#888] hover:text-neutral-300 font-mono flex items-center gap-1">
                                {revealed ? <EyeOff size={11}/> : <Eye size={11}/>}{revealed ? 'Hide' : 'Reveal'}
                            </button>
                        </div>
                        <div className="relative">
                            <div className={`bg-[#111]/80 border border-neutral-500/30 rounded-lg p-3 pr-10 font-mono text-xs break-all leading-relaxed ${revealed ? 'text-white' : 'blur-sm select-none text-white'}`}>
                                {result.shipper.Token}
                            </div>
                            <div className="absolute top-2 right-2">
                                <CopyButton text={result.shipper.Token} className="text-white"/>
                            </div>
                        </div>
                    </div>

                    {/* Install command (Ubuntu) */}
                    <div>
                        <label className="text-xs text-[#AAA] font-mono block mb-1.5">Run on the Ubuntu server (copy entire line)</label>
                        <div className="relative">
                            <pre
                                tabIndex={0}
                                onClick={ev => {
                                    const sel = window.getSelection();
                                    const range = document.createRange();
                                    range.selectNodeContents(ev.currentTarget);
                                    sel?.removeAllRanges();
                                    sel?.addRange(range);
                                }}
                                className="bg-[#111]/80 border border-[#333] rounded-lg p-3 pr-10 text-xs text-white font-mono overflow-x-auto whitespace-pre-wrap break-all select-all cursor-text"
                            >
                                {result.deployment.installCommand}
                            </pre>
                            <div className="absolute top-2 right-2">
                                <CopyButton text={result.deployment.installCommand}/>
                            </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-mono">
                            <a href={result.deployment.installScriptUrl} target="_blank" rel="noopener noreferrer" className="text-accent/80 hover:text-accent underline">
                                install.sh
                            </a>
                            <a href={result.deployment.shipperBundleUrl} target="_blank" rel="noopener noreferrer" className="text-accent/80 hover:text-accent underline">
                                shipper.tar.gz
                            </a>
                            <span className="text-neutral-600">(debug / manual fetch)</span>
                        </div>
                    </div>

                    {/* Instructions */}
                    {result.instructions.length > 0 && (
                        <div className="bg-[#151515]/50 border border-[#333] rounded-lg p-3 space-y-1">
                            <p className="text-[10px] text-[#888] font-mono uppercase tracking-wider mb-2">Setup Instructions</p>
                            <ol className="space-y-1.5">
                                {result.instructions.map((step, i) => (
                                    <li key={i} className="text-xs text-neutral-300 font-mono">{step}</li>
                                ))}
                            </ol>
                        </div>
                    )}

                    {/* Warning */}
                    {result.warning ? (
                        <div className="text-xs text-[#888] bg-[#151515]/60 border border-[#333] rounded-lg px-3 py-2 leading-relaxed">
                            {result.warning}
                        </div>
                    ) : null}
                </div>
                <div className="p-4 border-t border-[#222] shrink-0 flex justify-end">
                    <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-neutral-500/10 hover:bg-neutral-500/20 border border-neutral-500/30 text-white text-sm font-mono font-bold">I've Saved the Token</button>
                </div>
            </div>
        </InfraModalBackdrop>
    );
};

// ── RegisterShipperModal ───────────────────────────────────────────────────

const RegisterShipperModal: React.FC<{
    serverId: string;
    defaultIp: string;
    onSuccess: (res: RegisterShipperResponse) => void;
    onClose: () => void;
}> = ({ serverId, defaultIp, onSuccess, onClose }) => {
    const [allowedIp, setAllowedIp] = useState(defaultIp);
    const [dockerImage, setDockerImage] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const submit = async () => {
        if (!allowedIp.trim()) { setError('Allowed IP is required.'); return; }
        if (!isValidAllowedIp(allowedIp)) {
            setError('Allowed IP must be a valid IPv4/IPv6 address (e.g. 203.0.113.10) or localhost.');
            return;
        }
        setLoading(true); setError('');
        try {
            const res = await adminService.registerShipper({
                ServerId: serverId,
                AllowedIp: allowedIp.trim(),
                ...(dockerImage.trim() ? { DockerImage: dockerImage.trim() } : {}),
            });
            onSuccess(res);
        } catch (e: any) {
            setError(e?.response?.data?.message ?? 'Failed to register shipper');
        } finally { setLoading(false); }
    };

    return (
        <InfraModalBackdrop onClose={onClose}>
            <div className="bg-[#111] border border-[#333] rounded-xl w-full max-w-md shadow-2xl flex flex-col max-h-[90vh] max-h-[90dvh] overflow-hidden my-auto">
                <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-[#222] shrink-0">
                    <div className="min-w-0">
                        <h3 className="text-lg font-bold text-white font-cyber">Register Log Shipper</h3>
                        <p className="text-xs text-[#AAA] mt-1">Bind a log shipper to <code className="text-accent">{serverId}</code>.</p>
                    </div>
                    <ModalCloseButton onClose={onClose} label="Close register shipper modal" />
                </div>
                <div className="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-3">
                    <div>
                        <label className="text-xs text-[#AAA] font-mono block mb-1">Allowed IP <span className="text-red-400">*</span></label>
                        <input
                            value={allowedIp}
                            onChange={e => { setAllowedIp(e.target.value); if (error) setError(''); }}
                            placeholder="203.0.113.10"
                            aria-invalid={error ? true : undefined}
                            className={`w-full bg-[#151515] border ${error ? 'border-red-500' : 'border-[#333]'} text-neutral-200 rounded-lg px-3 py-2 text-sm font-mono placeholder-neutral-600 focus:outline-none focus:border-accent`}
                        />
                        <p className="text-[10px] text-neutral-600 mt-1 font-mono">Only requests from this IP will be accepted.</p>
                    </div>
                    {error && (
                        <div className="flex items-start gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded px-3 py-2 whitespace-pre-wrap">
                            <AlertTriangle size={13} className="shrink-0 mt-0.5"/>{error}
                        </div>
                    )}
                </div>
                <div className="p-4 border-t border-[#222] shrink-0 flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-[#151515] hover:bg-[#1C1C1C] text-neutral-300 text-sm font-mono">Cancel</button>
                    <button type="button" onClick={submit} disabled={loading} className="px-4 py-2 rounded-lg bg-neutral-500/10 hover:bg-neutral-500/20 border border-neutral-500/30 text-white text-sm font-mono font-bold disabled:opacity-50 flex items-center gap-2">
                        {loading && <Loader2 size={14} className="animate-spin"/>}Register Shipper
                    </button>
                </div>
            </div>
        </InfraModalBackdrop>
    );
};

// ── Server Detail Panel ────────────────────────────────────────────────────

type DetailTab = 'overview' | 'containers' | 'deployments' | 'metrics';

const ServerDetailPanel: React.FC<{
    server: ServerOverviewItem;
    onClose: () => void;
    onRegisterAgent: (serverId: string) => void;
    onRefreshList: () => void;
    onShipperChanged: () => void;
    templates: DeploymentTemplate[];
}> = ({ server, onClose, onRegisterAgent, onRefreshList, onShipperChanged, templates }) => {
    const can = useCan();
    const [tab, setTab] = useState<DetailTab>('overview');
    const [detail, setDetail] = useState<ServerDetailResponse | null>(null);
    const [containers, setContainers] = useState<ListContainersResponse | null>(null);
    const [deployments, setDeployments] = useState<ListDeploymentsResponse | null>(null);
    const [metrics, setMetrics] = useState<AgentMetrics | null>(null);
    const [loading, setLoading] = useState(false);
    const [loadingAction, setLoadingAction] = useState('');
    const [error, setError] = useState('');
    const [logTarget, setLogTarget] = useState<ContainerSummary | null>(null);
    const [showDeploy, setShowDeploy] = useState(false);
    const [confirm, setConfirm] = useState<{ title: string; message: string; action: () => void } | null>(null);
    const [showRegisterShipper, setShowRegisterShipper] = useState(false);
    const [shipperToken, setShipperToken] = useState<RegisterShipperResponse | null>(null);
    const [shipperActionLoading, setShipperActionLoading] = useState(false);
    const [shipperActionError, setShipperActionError] = useState('');
    const [showMaintenanceModal, setShowMaintenanceModal] = useState(false);
    const [maintClearing, setMaintClearing] = useState(false);
    const [assetImportanceDraft, setAssetImportanceDraft] = useState<AssetImportanceLevel | null>(server.AssetImportance ?? null);
    const [assetRoleDraft, setAssetRoleDraft] = useState<string>(server.AssetRole ?? '');
    const [importanceSaving, setImportanceSaving] = useState(false);
    const [importanceError, setImportanceError] = useState('');
    const [importanceSaved, setImportanceSaved] = useState(false);
    const [containersLoadSlow, setContainersLoadSlow] = useState(false);
    const containersListAbortRef = useRef<AbortController | null>(null);

    const agentId = server.agent.isRegistered ? server.agent.agentId : null;
    const isOnline = server.agent.isRegistered && server.agent.status === 'online';
    const demoMode = isPublicDemo();

    const loadDetail = useCallback(async () => {
        if (isPublicDemo()) {
            setDetail(getDemoServerDetail(server.ServerId));
            return;
        }
        setLoading(true); setError('');
        try {
            const d = await agentService.getServerOverview(server.ServerId);
            setDetail(d);
        } catch (e: any) {
            setError(e?.response?.data?.message ?? 'Failed to load server details');
        } finally { setLoading(false); }
    }, [server.ServerId]);

    const loadContainers = useCallback(async () => {
        if (!agentId) return;
        if (isPublicDemo()) {
            setContainers(getDemoContainers(server.ServerId));
            return;
        }
        containersListAbortRef.current?.abort();
        const ac = new AbortController();
        containersListAbortRef.current = ac;
        setLoading(true); setError('');
        try {
            const c = await agentService.listContainers(agentId, true, ac.signal);
            if (containersListAbortRef.current !== ac) return;
            setContainers(c);
        } catch (e: any) {
            if (e?.code === 'ERR_CANCELED' || ac.signal.aborted) return;
            if (containersListAbortRef.current !== ac) return;
            setError(e?.response?.data?.message ?? 'Failed to load containers');
        } finally {
            if (containersListAbortRef.current === ac) {
                setLoading(false);
            }
        }
    }, [agentId, server.ServerId]);

    const loadDeployments = useCallback(async () => {
        if (!agentId) return;
        if (isPublicDemo()) {
            setDeployments(getDemoDeployments(server.ServerId));
            return;
        }
        setLoading(true); setError('');
        try {
            const d = await agentService.listDeployments(agentId);
            setDeployments(d);
        } catch (e: any) {
            setError(e?.response?.data?.message ?? 'Failed to load deployments');
        } finally { setLoading(false); }
    }, [agentId, server.ServerId]);

    const loadMetrics = useCallback(async () => {
        if (!agentId) return;
        if (isPublicDemo()) {
            setMetrics(getDemoAgentMetrics(server.ServerId));
            return;
        }
        setLoading(true); setError('');
        try {
            const m = await agentService.getMetrics(agentId);
            setMetrics(m);
        } catch (e: any) {
            setError(e?.response?.data?.message ?? 'Failed to load metrics');
        } finally { setLoading(false); }
    }, [agentId, server.ServerId]);

    useEffect(() => {
        if (tab === 'overview') loadDetail();
        else if (tab === 'containers') loadContainers();
        else if (tab === 'deployments') loadDeployments();
        else if (tab === 'metrics') loadMetrics();
    }, [tab]);

    useEffect(() => {
        if (tab !== 'containers') {
            containersListAbortRef.current?.abort();
            containersListAbortRef.current = null;
        }
    }, [tab]);

    useEffect(() => () => {
        containersListAbortRef.current?.abort();
    }, []);

    useEffect(() => {
        const nextImportance = detail?.server.AssetImportance !== undefined
            ? detail.server.AssetImportance
            : (server.AssetImportance ?? null);
        const nextRole = detail?.server.AssetRole !== undefined
            ? (detail.server.AssetRole ?? '')
            : (server.AssetRole ?? '');
        setAssetImportanceDraft(nextImportance);
        setAssetRoleDraft(nextRole);
        setImportanceError('');
        setImportanceSaved(false);
    }, [server.ServerId, server.AssetImportance, server.AssetRole, detail?.server.AssetImportance, detail?.server.AssetRole]);

    const doSaveAssetImportance = async () => {
        if (demoMode) return;
        setImportanceSaving(true);
        setImportanceError('');
        setImportanceSaved(false);
        try {
            const res = await agentService.updateServerImportance(server.ServerId, {
                assetImportance: assetImportanceDraft,
                assetRole: assetRoleDraft.trim() || null,
            });
            setDetail(prev => prev ? {
                ...prev,
                server: {
                    ...prev.server,
                    AssetImportance: res.server.AssetImportance,
                    AssetRole: res.server.AssetRole,
                },
            } : prev);
            setImportanceSaved(true);
            onRefreshList();
        } catch (e: any) {
            setImportanceError(e?.response?.data?.message ?? 'Failed to update asset importance');
        } finally {
            setImportanceSaving(false);
        }
    };

    useEffect(() => {
        if (tab !== 'containers' || !loading) {
            setContainersLoadSlow(false);
            return;
        }
        const id = window.setTimeout(() => setContainersLoadSlow(true), 12000);
        return () => window.clearTimeout(id);
    }, [tab, loading]);

    const doContainerAction = async (container: ContainerSummary, action: 'start' | 'stop' | 'restart') => {
        if (!agentId) return;
        setLoadingAction(`${action}-${container.id}`);
        try { await agentService.containerAction(agentId, container.id, action); await loadContainers(); } finally { setLoadingAction(''); }
    };

    const doRemoveContainer = (container: ContainerSummary) => {
        if (!agentId) return;
        setConfirm({
            title: 'Remove Container',
            message: `Permanently remove container "${container.name}"? This cannot be undone.`,
            action: async () => {
                setConfirm(null);
                setLoadingAction(`remove-${container.id}`);
                try { await agentService.removeContainer(agentId, container.id); await loadContainers(); } finally { setLoadingAction(''); }
            }
        });
    };

    const doDeploymentAction = async (depId: string, action: 'start' | 'stop') => {
        setLoadingAction(`dep-${action}-${depId}`);
        try { await agentService.deploymentAction(depId, action); await loadDeployments(); } finally { setLoadingAction(''); }
    };

    const doRemoveDeployment = (depId: string, name: string) => {
        setConfirm({
            title: 'Remove Deployment',
            message: `Remove deployment "${name}"? This will delete the Docker stack from the server.`,
            action: async () => {
                setConfirm(null);
                setLoadingAction(`dep-remove-${depId}`);
                try { await agentService.removeDeployment(depId); await loadDeployments(); } finally { setLoadingAction(''); }
            }
        });
    };

    const doDeleteAgent = () => {
        if (!agentId) return;
        setConfirm({
            title: 'Remove Agent',
            message: 'Remove this agent? This deletes the Portainer endpoint and marks all deployments as removed. The agent container on the server is NOT stopped automatically.',
            action: async () => {
                setConfirm(null);
                try { await agentService.deleteAgent(agentId); onRefreshList(); onClose(); } catch (e: any) { setError(e?.response?.data?.message ?? 'Failed to remove agent'); }
            }
        });
    };

    const doHardDeleteAgent = () => {
        if (!agentId) return;
        setConfirm({
            title: 'Hard Delete Agent',
            message: `Permanently delete this agent, its Portainer endpoint, and ALL related deployments? This cannot be undone. The server's agent status will be reset to "none".`,
            action: async () => {
                setConfirm(null);
                try { await agentService.hardDeleteAgent(agentId); onRefreshList(); onClose(); } catch (e: any) { setError(e?.response?.data?.message ?? 'Failed to hard-delete agent'); }
            }
        });
    };

    const doDeleteShipper = (shipperId: string) => {
        setConfirm({
            title: 'Delete Shipper',
            message: `Permanently delete shipper ${shipperId}? The shipper container will lose its credentials and stop working.`,
            action: async () => {
                setConfirm(null);
                try { await adminService.deleteShipper(shipperId); await loadDetail(); onShipperChanged(); } catch (e: any) { setError(e?.response?.data?.message ?? 'Failed to delete shipper'); }
            }
        });
    };

    const doDeleteServer = () => {
        setConfirm({
            title: 'Delete Server (Cascade)',
            message: `Permanently delete server "${server.Hostname}" and cascade-delete ALL related shippers, agents, and deployments? ClickHouse log data is retained. This cannot be undone.`,
            action: async () => {
                setConfirm(null);
                try { await adminService.deleteServer(server.ServerId); onRefreshList(); onClose(); } catch (e: any) { setError(e?.response?.data?.message ?? 'Failed to delete server'); }
            }
        });
    };

    const tabs: { id: DetailTab; label: string; icon: React.ElementType; disabled?: boolean }[] = [
        { id: 'overview', label: 'Overview', icon: Server },
        { id: 'containers', label: 'Containers', icon: Box, disabled: !agentId },
        { id: 'deployments', label: 'Deployments', icon: Layers, disabled: !agentId },
        { id: 'metrics', label: 'Metrics', icon: BarChart2, disabled: !agentId },
    ];

    return (
        <div className="flex flex-col h-full border-l border-[#222] bg-[#111]/60 w-full">
            {/* Panel Header */}
            <div className="p-4 border-b border-[#222] flex items-center justify-between shrink-0">
                <div>
                    <div className="flex flex-wrap items-center gap-2 mb-0.5">
                        <span className="text-base font-bold text-white font-cyber">{server.Hostname}</span>
                        {agentStatusBadge(server.agent.isRegistered ? server.agent.status : 'none')}
                        {assetImportanceBadge(detail?.server.AssetImportance ?? server.AssetImportance, detail?.server.AssetRole ?? server.AssetRole)}
                    </div>
                    <div className="text-xs text-[#888] font-mono">{server.PublicIp} · {server.Region} · {server.Provider}</div>
                </div>
                <div className="flex items-center gap-2">
                    {can('infrastructure.deployments.manage') && agentId && isOnline && (
                        <button onClick={() => setShowDeploy(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent/10 border border-accent/30 text-accent text-xs font-mono hover:bg-accent/20 transition-colors">
                            <Upload size={12}/> Deploy
                        </button>
                    )}
                    {(demoMode || can('infrastructure.servers.manage')) && !server.agent.isRegistered && (
                        <button
                            type="button"
                            disabled={demoMode}
                            aria-disabled={demoMode || undefined}
                            title={demoMode ? DEMO_INFRA_TOOLTIP : 'Register monitoring agent'}
                            onClick={() => { if (!demoMode) onRegisterAgent(server.ServerId); }}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-500/10 border border-neutral-500/30 text-accent text-xs font-mono hover:bg-neutral-500/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <Plus size={12}/> Register Agent
                        </button>
                    )}
                    {can('infrastructure.servers.manage') && (<button onClick={doDeleteServer} title="Delete server (cascade)" className="p-1.5 rounded hover:bg-red-900/40 text-red-500/60 hover:text-red-400 transition-colors" >
                        <Trash2 size={15}/>
                    </button>)}
                    <button aria-label="Close details" onClick={onClose} className="p-1.5 rounded hover:bg-[#151515] text-[#AAA] hover:text-white"><X size={16}/></button>
                </div>
            </div>

            {/* Tab Bar */}
            <div className="server-detail-tabs flex border-b border-[#222] shrink-0">
                {tabs.map(t => (
                    <button key={t.id} onClick={() => !t.disabled && setTab(t.id)} disabled={t.disabled} className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-mono font-bold transition-colors border-b-2 ${tab === t.id ? 'text-accent border-accent' : 'text-[#888] border-transparent hover:text-neutral-300'} ${t.disabled ? 'opacity-30 cursor-not-allowed' : ''}`}>
                        <t.icon size={13}/>{t.label}
                    </button>
                ))}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-4">
                {error && (
                    <div className="mb-4 flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                        <AlertTriangle size={13}/>{error}
                    </div>
                )}
                {loading && (
                    <div className="flex flex-col gap-2 text-xs text-[#888] font-mono mb-2">
                        <div className="flex items-center gap-2">
                            <Loader2 size={14} className="animate-spin"/>Loading...
                        </div>
                        {tab === 'containers' && containersLoadSlow && (
                            <button
                                type="button"
                                onClick={() => { setContainersLoadSlow(false); void loadContainers(); }}
                                className="self-start px-2.5 py-1 rounded border border-neutral-500/40 bg-neutral-500/10 text-white/90 hover:bg-neutral-500/20 hover:text-white text-[11px] font-bold transition-colors"
                            >
                                Taking too long? Reload
                            </button>
                        )}
                    </div>
                )}

                {/* ── OVERVIEW ── */}
                {tab === 'overview' && detail && !loading && (
                    <div className="space-y-4">
                        {/* Monitoring & Freshness Status */}
                        {(() => {
                            const h = detail.health ?? server.health;
                            return (
                                <div className={`border rounded-xl p-4 space-y-3 ${
                                    h?.inMaintenance
                                        ? 'bg-amber-950/15 border-amber-500/35'
                                        : h?.status === 'warning'
                                        ? 'bg-rose-950/15 border-amber-500/40'
                                        : 'bg-[#111] border-[#222]'
                                }`}>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h4 className="text-xs font-bold text-[#AAA] uppercase tracking-widest font-mono">
                                                Heartbeat &amp; Freshness
                                            </h4>
                                            {connectionHealthBadge(h, detail.agent.isRegistered ? (detail.agent as any).Status : 'none')}
                                            {eventFreshnessBadge(h)}
                                        </div>
                                        {(demoMode || can('infrastructure.servers.manage')) && (
                                            h?.inMaintenance ? (
                                                <button
                                                    type="button"
                                                    disabled={demoMode || maintClearing}
                                                    onClick={async () => {
                                                        setMaintClearing(true);
                                                        try {
                                                            await agentService.clearServerMaintenance(server.ServerId);
                                                            await loadDetail();
                                                            onRefreshList();
                                                        } catch (e: any) {
                                                            setError(e?.response?.data?.message ?? 'Failed to end maintenance');
                                                        } finally {
                                                            setMaintClearing(false);
                                                        }
                                                    }}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 text-[10px] font-mono font-bold disabled:opacity-50"
                                                >
                                                    {maintClearing ? <Loader2 size={10} className="animate-spin" /> : <Wrench size={10} />}
                                                    End Maintenance
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled={demoMode}
                                                    title={demoMode ? DEMO_INFRA_TOOLTIP : 'Suppress alerts during maintenance'}
                                                    onClick={() => !demoMode && setShowMaintenanceModal(true)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#333] bg-[#151515] text-neutral-300 hover:text-white hover:border-neutral-500 text-[10px] font-mono disabled:opacity-50"
                                                >
                                                    <Wrench size={10} /> Schedule Maintenance
                                                </button>
                                            )
                                        )}
                                    </div>
                                    {h && (
                                        <p className="text-xs text-neutral-300 font-mono leading-relaxed">{h.detail}</p>
                                    )}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs font-mono pt-1">
                                        <div>
                                            <span className="text-neutral-600">Last Server Heartbeat: </span>
                                            <span className="text-neutral-200">
                                                {h?.lastHeartbeatAt
                                                    ? `${formatRelativeAge(h.lastHeartbeatAt)} (${fmtDate(h.lastHeartbeatAt)})`
                                                    : detail.server.LastHeartbeatAt
                                                    ? fmtDate(detail.server.LastHeartbeatAt)
                                                    : 'Never'}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-neutral-600">Last Event Ingested: </span>
                                            <span className={h?.eventFreshnessStatus === 'stale' ? 'text-amber-300 font-bold' : 'text-neutral-200'}>
                                                {h?.lastEventAt
                                                    ? `${formatRelativeAge(h.lastEventAt)} (${fmtDate(h.lastEventAt)})`
                                                    : detail.server.LastEventAt
                                                    ? fmtDate(detail.server.LastEventAt)
                                                    : 'Never'}
                                            </span>
                                        </div>
                                        {h?.inMaintenance && h.maintenanceUntil && (
                                            <div className="sm:col-span-2 text-amber-300">
                                                Maintenance active until {fmtDate(h.maintenanceUntil)}
                                                {h.maintenanceReason ? ` — ${h.maintenanceReason}` : ''}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })()}

                        {/* Asset Importance & Risk Priority Tier */}
                        <div className="bg-[#111] border border-[#222] rounded-xl p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <h4 className="text-xs font-bold text-[#AAA] uppercase tracking-widest font-mono">Asset Importance &amp; Risk Weight</h4>
                                    {assetImportanceBadge(assetImportanceDraft, assetRoleDraft.trim() || null)}
                                </div>
                                {importanceSaved && (
                                    <span className="text-[11px] font-mono text-emerald-400">Saved</span>
                                )}
                            </div>
                            <p className="text-[11px] text-[#888] font-mono leading-relaxed">
                                Scales threat and incident priority scores when events target this host ({ASSET_IMPORTANCE_OPTIONS.find(o => o.id === assetImportanceDraft)?.hint ?? 'Neutral 1.00x baseline'}).
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                                {ASSET_IMPORTANCE_OPTIONS.map(opt => {
                                    const active = assetImportanceDraft === opt.id;
                                    return (
                                        <button
                                            key={opt.tier}
                                            type="button"
                                            disabled={!demoMode && !can('infrastructure.servers.manage')}
                                            onClick={() => {
                                                if (demoMode) return;
                                                setAssetImportanceDraft(opt.id);
                                                setImportanceSaved(false);
                                            }}
                                            title={demoMode ? DEMO_INFRA_TOOLTIP : opt.hint}
                                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono transition-colors ${
                                                active
                                                    ? 'bg-accent/15 border-accent/50 text-accent font-bold'
                                                    : 'bg-[#151515] border-[#2B2B2B] text-neutral-300 hover:border-[#444]'
                                            } ${(!demoMode && !can('infrastructure.servers.manage')) ? 'opacity-50 cursor-not-allowed' : ''}`}
                                        >
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                                <input
                                    type="text"
                                    value={assetRoleDraft}
                                    readOnly={demoMode || !can('infrastructure.servers.manage')}
                                    onChange={e => { setAssetRoleDraft(e.target.value); setImportanceSaved(false); }}
                                    placeholder="Asset role (e.g. Production SSH Bastion)"
                                    title={demoMode ? DEMO_INFRA_TOOLTIP : 'Optional business role shown in risk breakdowns'}
                                    className="flex-1 bg-[#151515] border border-[#2C2C2C] text-neutral-200 rounded-lg px-3 py-1.5 text-xs font-mono placeholder-neutral-600 focus:outline-none focus:border-accent"
                                />
                                {(demoMode || can('infrastructure.servers.manage')) && (
                                    <button
                                        type="button"
                                        disabled={demoMode || importanceSaving}
                                        aria-disabled={demoMode || undefined}
                                        title={demoMode ? DEMO_INFRA_TOOLTIP : 'Save asset importance tier for risk scoring'}
                                        onClick={doSaveAssetImportance}
                                        className="px-3 py-1.5 rounded-lg bg-accent/10 border border-accent/35 text-accent text-xs font-mono font-bold hover:bg-accent/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 shrink-0"
                                    >
                                        {importanceSaving && <Loader2 size={12} className="animate-spin" />}
                                        Save Importance
                                    </button>
                                )}
                            </div>
                            {importanceError && (
                                <p className="text-[11px] font-mono text-red-400">{importanceError}</p>
                            )}
                        </div>

                        {/* Server Info */}
                        <div className="bg-[#111] border border-[#222] rounded-xl p-4 space-y-3">
                            <h4 className="text-xs font-bold text-[#AAA] uppercase tracking-widest font-mono">Server Info</h4>
                            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs font-mono">
                                {[
                                    ['Server ID', detail.server.ServerId],
                                    ['Hostname', detail.server.Hostname],
                                    ['Public IP', detail.server.PublicIp],
                                    ['Private IP', detail.server.PrivateIp ?? '—'],
                                    ['Region', detail.server.Region],
                                    ['Provider', detail.server.Provider],
                                    ['OS', detail.server.Os ?? '—'],
                                    ['Docker', detail.server.DockerVersion ?? '—'],
                                    ['Created', fmtDate(detail.server.CreatedAt)],
                                ].map(([k, v]) => (
                                    <div key={k}><span className="text-neutral-600">{k}: </span><span className="text-neutral-200">{v}</span></div>
                                ))}
                            </div>
                        </div>

                        {/* Agent Info */}
                        <div className="bg-[#111] border border-[#222] rounded-xl p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <h4 className="text-xs font-bold text-[#AAA] uppercase tracking-widest font-mono">Agent</h4>
                                {can('infrastructure.servers.manage') && detail.agent.isRegistered && agentId && (
                                    <div className="flex items-center gap-1.5">
                                        <button onClick={doDeleteAgent} className="text-[10px] text-white hover:text-white font-mono flex items-center gap-1 px-2 py-0.5 rounded border border-neutral-500/20 hover:border-neutral-500/40 transition-colors">
                                            <Trash2 size={10}/> Soft Remove
                                        </button>
                                        <button onClick={doHardDeleteAgent} className="text-[10px] text-red-400 hover:text-red-300 font-mono flex items-center gap-1 px-2 py-0.5 rounded border border-red-500/20 hover:border-red-500/40 transition-colors">
                                            <Trash2 size={10}/> Hard Delete
                                        </button>
                                    </div>
                                )}
                            </div>
                            {detail.agent.isRegistered ? (
                                <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs font-mono">
                                    {[
                                        ['Agent ID', detail.agent.AgentId],
                                        ['Status', ''],
                                        ['Endpoint ID', String(detail.agent.PortainerEndpointId)],
                                        ['Version', detail.agent.AgentVersion],
                                        ['Docker', detail.agent.DockerVersion],
                                        ['Last Heartbeat', fmtDate(detail.agent.LastHeartbeat)],
                                        ['Registered', fmtDate(detail.agent.CreatedAt)],
                                    ].map(([k, v]) => (
                                        <div key={k} className="flex items-center gap-1.5">
                                            <span className="text-neutral-600">{k}: </span>
                                            {k === 'Status' ? agentStatusBadge((detail.agent as any).Status) : <span className="text-neutral-200">{v}</span>}
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="flex flex-col items-center gap-3 py-4">
                                    <p className="text-xs text-[#888] font-mono">No agent registered for this server.</p>
                                    {(demoMode || can('infrastructure.servers.manage')) && (
                                        <button
                                            type="button"
                                            disabled={demoMode}
                                            aria-disabled={demoMode || undefined}
                                            title={demoMode ? DEMO_INFRA_TOOLTIP : 'Register monitoring agent'}
                                            onClick={() => { if (!demoMode) onRegisterAgent(server.ServerId); }}
                                            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-neutral-500/10 border border-neutral-500/30 text-red-400 text-xs font-mono hover:bg-neutral-500/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            <Plus size={13}/> Register Agent
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Shipper Info */}
                        <div className="bg-[#111] border border-[#222] rounded-xl p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <h4 className="text-xs font-bold text-[#AAA] uppercase tracking-widest font-mono">Log Shipper</h4>
                                {(demoMode || can('infrastructure.shippers.manage')) && !detail.shipper.isRegistered && (
                                    <button
                                        type="button"
                                        disabled={demoMode}
                                        aria-disabled={demoMode || undefined}
                                        title={demoMode ? DEMO_INFRA_TOOLTIP : 'Register log shipper'}
                                        onClick={() => { if (!demoMode) setShowRegisterShipper(true); }}
                                        className="flex items-center gap-1 px-2.5 py-1 rounded bg-neutral-500/10 border border-neutral-500/30 text-white text-[10px] font-mono hover:bg-neutral-500/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        <Plus size={10}/> Register
                                    </button>
                                )}
                            </div>
                            {detail.shipper.isRegistered ? (
                                <>
                                    <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs font-mono">
                                        {[
                                            ['Shipper ID', detail.shipper.ShipperId],
                                            ['Allowed IP', detail.shipper.AllowedIp],
                                            ['Last Heartbeat', detail.shipper.LastHeartbeatAt || detail.shipper.LastSeenAt ? `${formatRelativeAge(detail.shipper.LastHeartbeatAt ?? detail.shipper.LastSeenAt)} (${fmtDate((detail.shipper.LastHeartbeatAt ?? detail.shipper.LastSeenAt)!)})` : 'Never'],
                                            ['Last Event', detail.shipper.LastEventAt ? `${formatRelativeAge(detail.shipper.LastEventAt)} (${fmtDate(detail.shipper.LastEventAt)})` : 'Never'],
                                            ['Registered', fmtDate(detail.shipper.CreatedAt)],
                                        ].map(([k, v]) => (
                                            <div key={k}><span className="text-neutral-600">{k}: </span><span className="text-neutral-200">{v}</span></div>
                                        ))}
                                        <div>
                                            <span className="text-neutral-600">Status: </span>
                                            <span className={detail.shipper.Active ? 'text-white' : 'text-red-400'}>
                                                {detail.shipper.Active ? 'Active' : 'Inactive'}
                                            </span>
                                        </div>
                                    </div>
                                    {shipperActionError && (
                                        <div className="flex items-center gap-1.5 text-[11px] text-red-400 bg-red-500/10 border border-red-500/30 rounded px-2 py-1">
                                            <AlertTriangle size={11}/>{shipperActionError}
                                        </div>
                                    )}
                                    {can('infrastructure.shippers.manage') && (<div className="flex gap-2 pt-1 flex-wrap">
                                        {detail.shipper.Active ? (
                                            <button
                                                onClick={async () => {
                                                    setShipperActionLoading(true); setShipperActionError('');
                                                    try {
                                                        await adminService.deactivateShipper({ ShipperId: (detail.shipper as any).ShipperId });
                                                        await loadDetail(); onShipperChanged();
                                                    } catch (e: any) { setShipperActionError(e?.response?.data?.message ?? 'Failed'); }
                                                    finally { setShipperActionLoading(false); }
                                                }}
                                                disabled={shipperActionLoading}
                                                className="flex items-center gap-1 px-3 py-1.5 rounded bg-red-500/10 border border-red-500/30 text-red-400 text-[11px] font-mono hover:bg-red-500/20 transition-colors disabled:opacity-50"
                                            >
                                                {shipperActionLoading ? <Loader2 size={11} className="animate-spin"/> : <WifiOff size={11}/>} Deactivate
                                            </button>
                                        ) : (
                                            <button
                                                onClick={async () => {
                                                    setShipperActionLoading(true); setShipperActionError('');
                                                    try {
                                                        await adminService.reactivateShipper({ ShipperId: (detail.shipper as any).ShipperId });
                                                        await loadDetail(); onShipperChanged();
                                                    } catch (e: any) { setShipperActionError(e?.response?.data?.message ?? 'Failed'); }
                                                    finally { setShipperActionLoading(false); }
                                                }}
                                                disabled={shipperActionLoading}
                                                className="flex items-center gap-1 px-3 py-1.5 rounded bg-neutral-500/10 border border-neutral-500/30 text-white text-[11px] font-mono hover:bg-neutral-500/20 transition-colors disabled:opacity-50"
                                            >
                                                {shipperActionLoading ? <Loader2 size={11} className="animate-spin"/> : <Radio size={11}/>} Reactivate
                                            </button>
                                        )}
                                        <button
                                            onClick={() => doDeleteShipper((detail.shipper as any).ShipperId)}
                                            disabled={shipperActionLoading}
                                            className="flex items-center gap-1 px-3 py-1.5 rounded bg-red-500/10 border border-red-500/30 text-red-400 text-[11px] font-mono hover:bg-red-500/20 transition-colors disabled:opacity-50"
                                        >
                                            <Trash2 size={11}/> Delete
                                        </button>
                                    </div>)}
                                </>
                            ) : (
                                <p className="text-xs text-[#888] font-mono">No log shipper registered for this server.</p>
                            )}
                        </div>
                        {/* Register Shipper Modal */}
                        {showRegisterShipper && (
                            <RegisterShipperModal
                                serverId={server.ServerId}
                                defaultIp={server.PublicIp}
                                onSuccess={res => { setShowRegisterShipper(false); setShipperToken(res); loadDetail(); onShipperChanged(); }}
                                onClose={() => setShowRegisterShipper(false)}
                            />
                        )}
                        {/* Shipper Token Modal */}
                        {shipperToken && <ShipperTokenModal result={shipperToken} onClose={() => setShipperToken(null)} />}

                        {/* Recent Deployments */}
                        {detail.deployments.length > 0 && (
                            <div className="bg-[#111] border border-[#222] rounded-xl p-4 space-y-3">
                                <h4 className="text-xs font-bold text-[#AAA] uppercase tracking-widest font-mono">Deployments ({detail.deployments.length})</h4>
                                <div className="space-y-1.5">
                                    {detail.deployments.map(dep => (
                                        <div key={dep.DeploymentId} className="flex items-center justify-between py-1.5 border-b border-[#222] last:border-0">
                                            <div>
                                                <span className="text-xs text-neutral-200 font-mono">{dep.StackName}</span>
                                                <span className="text-[10px] text-[#888] ml-2">{dep.TemplateId}</span>
                                            </div>
                                            {deployStatusBadge(dep.Status)}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* ── CONTAINERS ── */}
                {tab === 'containers' && !loading && (
                    !isOnline ? (
                        <div className="flex flex-col items-center justify-center h-40 gap-3">
                            <WifiOff size={28} className="text-neutral-600"/>
                            <p className="text-sm text-[#888] font-mono">Agent is offline. Container operations unavailable.</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <div className="flex justify-between items-center">
                                <span className="text-xs text-[#888] font-mono">{containers?.count ?? 0} containers</span>
                                <button onClick={loadContainers} className="p-1.5 rounded hover:bg-[#151515] text-[#AAA] hover:text-white"><RefreshCw size={13}/></button>
                            </div>
                            {containers?.containers.map(c => (
                                <div key={c.id} className={`border rounded-xl p-3 ${c.isXyberah ? 'border-accent/25 bg-accent/5' : 'border-[#222] bg-[#111]'}`}>
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-xs font-bold text-white font-mono truncate">{c.name}</span>
                                                {c.isXyberah && <span className="text-[9px] px-1.5 py-0.5 bg-accent/10 border border-accent/25 text-accent rounded font-mono">ANTI.AI</span>}
                                                {containerStateBadge(c.state)}
                                            </div>
                                            <div className="text-[11px] text-[#888] font-mono mt-0.5">{c.image}</div>
                                            {c.ports.length > 0 && (
                                                <div className="text-[10px] text-neutral-600 font-mono mt-0.5">{c.ports.map(p => `${p.hostPort}→${p.containerPort}/${p.type}`).join(', ')}</div>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            {can('infrastructure.containers.control') && (<button onClick={() => setLogTarget(c)} title="Logs" className="p-1.5 rounded hover:bg-[#1C1C1C] text-[#AAA] hover:text-white transition-colors"><Terminal size={13}/></button>)}
                                            {can('infrastructure.containers.control') && (c.state === 'running' ? (
                                                <>
                                                    <button onClick={() => doContainerAction(c, 'stop')} disabled={!!loadingAction} title="Stop" className="p-1.5 rounded hover:bg-[#1C1C1C] text-white hover:text-white transition-colors"><Square size={13}/></button>
                                                    <button onClick={() => doContainerAction(c, 'restart')} disabled={!!loadingAction} title="Restart" className="p-1.5 rounded hover:bg-[#1C1C1C] text-white hover:text-white transition-colors"><RotateCcw size={13}/></button>
                                                </>
                                            ) : (
                                                <button onClick={() => doContainerAction(c, 'start')} disabled={!!loadingAction} title="Start" className="p-1.5 rounded hover:bg-[#1C1C1C] text-white hover:text-white transition-colors"><Play size={13}/></button>
                                            ))}
                                            {can('infrastructure.containers.manage') && (<button onClick={() => doRemoveContainer(c)} disabled={!!loadingAction} title="Remove" className="p-1.5 rounded hover:bg-[#1C1C1C] text-red-400 hover:text-red-300 transition-colors"><Trash2 size={13}/></button>)}
                                        </div>
                                    </div>
                                    <div className="text-[10px] text-neutral-600 font-mono mt-1">{c.status}</div>
                                </div>
                            ))}
                        </div>
                    )
                )}

                {/* ── DEPLOYMENTS ── */}
                {tab === 'deployments' && !loading && (
                    <div className="space-y-3">
                        <div className="flex justify-between items-center">
                            <span className="text-xs text-[#888] font-mono">{deployments?.count ?? 0} deployments</span>
                            <div className="flex gap-2">
                                {can('infrastructure.deployments.manage') && isOnline && <button onClick={() => setShowDeploy(true)} className="flex items-center gap-1 px-3 py-1 rounded-lg bg-accent/10 border border-accent/30 text-accent text-xs font-mono hover:bg-accent/20"><Plus size={11}/> Deploy</button>}
                                <button onClick={loadDeployments} className="p-1.5 rounded hover:bg-[#151515] text-[#AAA] hover:text-white"><RefreshCw size={13}/></button>
                            </div>
                        </div>
                        {deployments?.deployments.filter(d => d.Status !== 'removed').map(dep => (
                            <div key={dep.DeploymentId} className="bg-[#111] border border-[#222] rounded-xl p-3 space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <span className="text-xs font-bold text-white font-mono">{dep.StackName}</span>
                                        {dep.templateName && <span className="text-[10px] text-[#888] ml-2 font-mono">{dep.templateName}</span>}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {deployStatusBadge(dep.Status)}
                                        {can('infrastructure.deployments.manage') && dep.Status === 'active' && (
                                            <button onClick={() => doDeploymentAction(dep.DeploymentId, 'stop')} disabled={!!loadingAction} title="Stop Stack" className="p-1 rounded hover:bg-[#1C1C1C] text-white"><Square size={12}/></button>
                                        )}
                                        {can('infrastructure.deployments.manage') && dep.Status === 'stopped' && (
                                            <button onClick={() => doDeploymentAction(dep.DeploymentId, 'start')} disabled={!!loadingAction} title="Start Stack" className="p-1 rounded hover:bg-[#1C1C1C] text-white"><Play size={12}/></button>
                                        )}
                                        {can('infrastructure.deployments.manage') && (<button onClick={() => doRemoveDeployment(dep.DeploymentId, dep.StackName)} disabled={!!loadingAction} title="Remove" className="p-1 rounded hover:bg-[#1C1C1C] text-red-400"><Trash2 size={12}/></button>)}
                                    </div>
                                </div>
                                <div className="text-[10px] text-[#888] font-mono">Created {fmtDate(dep.CreatedAt)}</div>
                                {dep.ErrorMessage && <div className="text-[10px] text-red-400 font-mono">Error: {dep.ErrorMessage}</div>}
                            </div>
                        ))}
                    </div>
                )}

                {/* ── METRICS ── */}
                {tab === 'metrics' && !loading && metrics && (
                    <div className="space-y-4">
                        {metrics.note && (
                            <div className="flex items-center gap-2 text-xs text-white bg-neutral-500/10 border border-neutral-500/30 rounded-lg px-3 py-2">
                                <AlertTriangle size={13}/> Data from last snapshot — agent is currently unreachable.
                            </div>
                        )}
                        <div className="grid grid-cols-2 gap-3">
                            {[
                                { icon: Cpu, label: 'CPU Cores', value: String(metrics.resources.cpuCount), sub: metrics.docker.architecture ?? '' },
                                { icon: HardDrive, label: 'Memory', value: fmtBytes(metrics.resources.memoryTotalBytes) , sub: `${metrics.resources.memoryTotalMB} MB` },
                                { icon: Box, label: 'Containers', value: `${metrics.containers.running}/${metrics.containers.total}`, sub: `${metrics.containers.stopped} stopped` },
                                { icon: Package, label: 'Images', value: String(metrics.storage.images), sub: `${metrics.storage.volumes} volumes` },
                            ].map(m => (
                                <div key={m.label} className="bg-[#111] border border-[#222] rounded-xl p-3">
                                    <div className="flex items-center gap-1.5 mb-2"><m.icon size={14} className="text-accent"/><span className="text-[10px] text-[#AAA] font-mono uppercase tracking-wider">{m.label}</span></div>
                                    <div className="text-xl font-bold text-white font-cyber">{m.value}</div>
                                    <div className="text-[10px] text-[#888] font-mono">{m.sub}</div>
                                </div>
                            ))}
                        </div>
                        <div className="bg-[#111] border border-[#222] rounded-xl p-4 space-y-2">
                            <h4 className="text-xs font-bold text-[#AAA] uppercase tracking-widest font-mono">Docker Engine</h4>
                            {[
                                ['Version', metrics.docker.version],
                                ['OS', metrics.docker.os ?? '—'],
                                ['Kernel', metrics.docker.kernelVersion ?? '—'],
                                ['Architecture', metrics.docker.architecture ?? '—'],
                                ['Last Heartbeat', fmtDate(metrics.lastHeartbeat)],
                            ].map(([k, v]) => (
                                <div key={k} className="flex justify-between text-xs font-mono">
                                    <span className="text-neutral-600">{k}</span><span className="text-neutral-200">{v}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Modals */}
            {logTarget && agentId && <ContainerLogsModal agentId={agentId} container={logTarget} onClose={() => setLogTarget(null)} />}
            {showDeploy && agentId && (
                <DeployModal agentId={agentId} templates={templates}
                    onSuccess={() => { setShowDeploy(false); setTab('deployments'); loadDeployments(); }}
                    onClose={() => setShowDeploy(false)}
                />
            )}
            {confirm && <ConfirmDialog {...confirm} onConfirm={confirm.action} danger onCancel={() => setConfirm(null)} />}
            {showMaintenanceModal && (
                <MaintenanceWindowModal
                    server={server}
                    initialReason={server.MaintenanceReason}
                    onSuccess={() => {
                        setShowMaintenanceModal(false);
                        loadDetail();
                        onRefreshList();
                    }}
                    onClose={() => setShowMaintenanceModal(false)}
                />
            )}
        </div>
    );
};

// ── Templates Panel ────────────────────────────────────────────────────────

const TemplatesPanel: React.FC<{ templates: DeploymentTemplate[]; loading: boolean; onRefresh: () => void }> = ({ templates, loading, onRefresh }) => {
    const can = useCan();
    const [filterCat, setFilterCat] = useState<TemplateCategory | 'all'>('all');
    const [editTarget, setEditTarget] = useState<DeploymentTemplate | null | undefined>(undefined); // undefined=closed, null=create
    const [confirm, setConfirm] = useState<{ title: string; message: string; action: () => void } | null>(null);
    const [actionError, setActionError] = useState('');

    const displayed = filterCat === 'all' ? templates : templates.filter(t => t.Category === filterCat);

    const toggleActive = async (t: DeploymentTemplate) => {
        setActionError('');
        try { await agentService.updateTemplate(t.TemplateId, { IsActive: !t.IsActive }); onRefresh(); }
        catch (e: any) { setActionError(e?.response?.data?.message ?? 'Failed to update template'); }
    };

    const deleteTemplate = (t: DeploymentTemplate) => {
        setConfirm({
            title: 'Delete Template',
            message: `Delete template "${t.Name}"? This will fail if active deployments reference it.`,
            action: async () => {
                setConfirm(null); setActionError('');
                try { await agentService.deleteTemplate(t.TemplateId); onRefresh(); }
                catch (e: any) { setActionError(e?.response?.data?.message ?? 'Failed to delete template'); }
            }
        });
    };

    const catColors: Record<string, string> = {
        honeypot: 'text-white bg-neutral-500/10 border-neutral-500/30',
        utility:  'text-accent   bg-[#151515]/10   border-neutral-500/30',
        monitoring:'text-accent bg-neutral-500/10 border-neutral-500/30',
    };

    return (
        <div className="flex flex-col h-full">
            <div className="p-4 border-b border-[#222] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-[#111] rounded-lg border border-neutral-500/30 text-accent"><Layers size={18}/></div>
                    <div>
                        <h3 className="text-base font-bold text-white font-cyber">DEPLOYMENT <span className="text-accent">TEMPLATES</span></h3>
                        <p className="text-xs text-[#888] font-mono">{templates.length} templates</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <div className="flex gap-1">
                        {(['all', 'honeypot', 'utility', 'monitoring'] as const).map(c => (
                            <button key={c} onClick={() => setFilterCat(c)} className={`px-2 py-1 rounded text-[10px] font-mono transition-colors ${filterCat === c ? 'bg-[#1C1C1C] text-white' : 'text-[#888] hover:text-neutral-300'}`}>{c}</button>
                        ))}
                    </div>
                    <button onClick={onRefresh} disabled={loading} className="p-1.5 rounded hover:bg-[#151515] text-[#AAA] hover:text-white"><RefreshCw size={14} className={loading ? 'animate-spin' : ''}/></button>
                    {can('infrastructure.templates.manage') && (<button onClick={() => setEditTarget(null)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent/10 border border-accent/30 text-accent text-xs font-mono hover:bg-accent/20"><Plus size={13}/> New</button>)}
                </div>
            </div>

            {actionError && (
                <div className="mx-4 mt-3 flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                    <AlertTriangle size={13}/>{actionError}
                    <button onClick={() => setActionError('')} className="ml-auto"><X size={12}/></button>
                </div>
            )}

            <div className="flex-1 overflow-y-auto custom-scrollbar p-4">
                {loading && <div className="flex items-center gap-2 text-xs text-[#888] font-mono"><Loader2 size={14} className="animate-spin"/>Loading templates...</div>}
                {!loading && displayed.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-40 gap-3 text-neutral-600">
                        <Layers size={28}/>
                        <p className="text-sm font-mono">No templates found. Create one to get started.</p>
                    </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {displayed.map(t => {
                        const netReport = t.Category === 'honeypot' ? inspectComposeNetworking(t.StackFileContent) : null;
                        return (
                        <div key={t.TemplateId} className={`bg-[#111] border rounded-xl p-4 flex flex-col gap-3 ${t.IsActive ? 'border-[#333]' : 'border-[#222] opacity-60'}`}>
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="text-sm font-bold text-white font-mono truncate">{t.Name}</div>
                                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                        <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${catColors[t.Category] ?? 'text-[#AAA] bg-[#1C1C1C] border-neutral-600'}`}>{t.Category}</span>
                                        {netReport && (
                                            <span
                                                title={netReport.usesHostNetworking ? 'Uses network_mode: host (preserves real attacker source IP)' : 'Legacy bridge compose — auto-upgraded to network_mode: host on deploy'}
                                                className={`inline-block px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${netReport.usesHostNetworking ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30' : 'text-amber-300 bg-amber-500/10 border-amber-500/30'}`}
                                            >
                                                {netReport.usesHostNetworking ? 'HOST NET' : 'BRIDGE → AUTO-HOST'}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                {can('infrastructure.templates.manage') && (<div className="flex items-center gap-1 shrink-0">
                                    <button onClick={() => setEditTarget(t)} title="Edit" className="p-1.5 rounded hover:bg-[#1C1C1C] text-[#AAA] hover:text-white transition-colors"><Edit2 size={13}/></button>
                                    <button onClick={() => toggleActive(t)} title={t.IsActive ? 'Deactivate' : 'Activate'} className={`p-1.5 rounded hover:bg-[#1C1C1C] transition-colors ${t.IsActive ? 'text-white' : 'text-neutral-600'}`}>{t.IsActive ? <ToggleRight size={15}/> : <ToggleLeft size={15}/>}</button>
                                    <button onClick={() => deleteTemplate(t)} title="Delete" className="p-1.5 rounded hover:bg-[#1C1C1C] text-red-400 hover:text-red-300 transition-colors"><Trash2 size={13}/></button>
                                </div>)}
                            </div>
                            {t.Description && <p className="text-xs text-[#888]">{t.Description}</p>}
                            {Object.keys(t.EnvTemplate ?? {}).length > 0 && (
                                <div className="text-[10px] text-neutral-600 font-mono">
                                    Env: {Object.keys(t.EnvTemplate).join(', ')}
                                </div>
                            )}
                            <div className="text-[10px] text-neutral-600 font-mono">Updated {fmtDate(t.UpdatedAt)}</div>
                        </div>
                        );
                    })}
                </div>
            </div>

            {editTarget !== undefined && (
                <TemplateFormModal template={editTarget} onSuccess={() => { setEditTarget(undefined); onRefresh(); }} onClose={() => setEditTarget(undefined)} />
            )}
            {confirm && <ConfirmDialog {...confirm} onConfirm={confirm.action} danger onCancel={() => setConfirm(null)} />}
        </div>
    );
};

// ── Shippers Panel ────────────────────────────────────────────────────────

const ShippersPanel: React.FC<{
    shippers: Shipper[];
    loading: boolean;
    onRefresh: () => void;
}> = ({ shippers, loading, onRefresh }) => {
    const can = useCan();
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    const [actionError, setActionError] = useState('');
    const [confirm, setConfirm] = useState<{ title: string; message: string; action: () => void } | null>(null);

    const toggle = async (s: Shipper) => {
        setActionLoading(s.ShipperId); setActionError('');
        try {
            if (s.Active) {
                await adminService.deactivateShipper({ ShipperId: s.ShipperId });
            } else {
                await adminService.reactivateShipper({ ShipperId: s.ShipperId });
            }
            onRefresh();
        } catch (e: any) {
            setActionError(e?.response?.data?.message ?? 'Action failed');
        } finally { setActionLoading(null); }
    };

    const doDelete = (s: Shipper) => {
        setConfirm({
            title: 'Delete Shipper',
            message: `Permanently delete shipper "${s.ShipperId}" for server "${s.ServerId}"? This cannot be undone.`,
            action: async () => {
                setConfirm(null); setActionLoading(s.ShipperId); setActionError('');
                try { await adminService.deleteShipper(s.ShipperId); onRefresh(); }
                catch (e: any) { setActionError(e?.response?.data?.message ?? 'Failed to delete shipper'); }
                finally { setActionLoading(null); }
            }
        });
    };

    return (
        <div className="flex flex-col h-full overflow-hidden">
            <div className="p-4 border-b border-[#222] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                    <Radio size={16} className="text-white"/>
                    <h3 className="text-sm font-bold text-white font-cyber">LOG <span className="text-white">SHIPPERS</span></h3>
                    <span className="text-xs text-[#888] font-mono">{shippers.length} registered</span>
                </div>
                <button onClick={onRefresh} disabled={loading} className="p-1.5 rounded hover:bg-[#151515] text-[#AAA] hover:text-white">
                    <RefreshCw size={13} className={loading ? 'animate-spin' : ''}/>
                </button>
            </div>

            {actionError && (
                <div className="mx-4 mt-3 flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                    <AlertTriangle size={13}/>{actionError}
                    <button onClick={() => setActionError('')} className="ml-auto"><X size={12}/></button>
                </div>
            )}

            <div className="flex-1 overflow-y-auto custom-scrollbar">
                {loading && shippers.length === 0 && (
                    <div className="flex items-center gap-2 text-xs text-[#888] font-mono p-4"><Loader2 size={14} className="animate-spin"/>Loading shippers...</div>
                )}
                {!loading && shippers.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-40 gap-2">
                        <Radio size={28} className="text-neutral-700"/>
                        <p className="text-sm text-[#888] font-mono">No log shippers registered.</p>
                        <p className="text-xs text-neutral-600 font-mono">Register a shipper from a server's detail panel.</p>
                    </div>
                )}
                {shippers.length > 0 && (
                    <div className="overflow-x-auto at-scroll-fade-x">
                        <table data-records="Infrastructure" className="w-full text-xs font-mono">
                            <thead>
                                <tr className="border-b border-[#222] text-[10px] text-neutral-600 uppercase tracking-widest">
                                    <th className="text-left px-4 py-2">Shipper ID</th>
                                    <th className="text-left px-4 py-2">Server ID</th>
                                    <th className="text-left px-4 py-2">Allowed IP</th>
                                    <th className="text-left px-4 py-2">Status</th>
                                    <th className="text-left px-4 py-2">Last Heartbeat</th>
                                    <th className="text-left px-4 py-2">Last Event</th>
                                    <th className="text-left px-4 py-2">Registered</th>
                                    <th className="px-4 py-2">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {shippers.map(s => (
                                    <tr key={s.ShipperId} className="border-b border-[#222]/60 hover:bg-white/5 transition-colors">
                                        <td data-field="Shipper ID" className="px-4 py-3 text-neutral-200">
                                            <div className="flex items-center gap-1.5">
                                                <span>{s.ShipperId.slice(0, 8)}...</span>
                                                <CopyButton text={s.ShipperId} className="text-neutral-600"/>
                                            </div>
                                        </td>
                                        <td data-field="Server ID" className="px-4 py-3 text-neutral-300">{s.ServerId}</td>
                                        <td data-field="Allowed IP" className="px-4 py-3 text-neutral-300">{s.AllowedIp}</td>
                                        <td data-field="Status" className="px-4 py-3">
                                            <span className={`px-2 py-0.5 rounded border font-bold ${s.Active ? 'text-white bg-neutral-500/10 border-neutral-500/30' : 'text-[#AAA] bg-[#151515] border-[#333]'}`}>
                                                {s.Active ? 'ACTIVE' : 'INACTIVE'}
                                            </span>
                                        </td>
                                        <td data-field="Last Heartbeat" className="px-4 py-3 text-[#888]">
                                            {(s.LastHeartbeatAt || s.LastSeenAt) ? `${formatRelativeAge(s.LastHeartbeatAt ?? s.LastSeenAt)} · ${fmtDate((s.LastHeartbeatAt ?? s.LastSeenAt)!)}` : '—'}
                                        </td>
                                        <td data-field="Last Event" className="px-4 py-3 text-[#888]">
                                            {s.LastEventAt ? `${formatRelativeAge(s.LastEventAt)} · ${fmtDate(s.LastEventAt)}` : '—'}
                                        </td>
                                        <td data-field="Registered" className="px-4 py-3 text-[#888]">{fmtDate(s.CreatedAt)}</td>
                                        <td data-field="Action" className="px-4 py-3">
                                            {can('infrastructure.shippers.manage') && (<div className="flex items-center justify-center gap-1.5">
                                                <button
                                                    onClick={() => toggle(s)}
                                                    disabled={actionLoading === s.ShipperId}
                                                    className={`flex items-center gap-1 px-2.5 py-1 rounded border text-[10px] transition-colors disabled:opacity-50 ${
                                                        s.Active
                                                        ? 'text-red-400 bg-red-500/10 border-red-500/30 hover:bg-red-500/20'
                                                        : 'text-white bg-neutral-500/10 border-neutral-500/30 hover:bg-neutral-500/20'
                                                    }`}
                                                >
                                                    {actionLoading === s.ShipperId
                                                        ? <Loader2 size={10} className="animate-spin"/>
                                                        : s.Active ? <WifiOff size={10}/> : <Radio size={10}/>}
                                                    {s.Active ? 'Deactivate' : 'Reactivate'}
                                                </button>
                                                <button
                                                    onClick={() => doDelete(s)}
                                                    disabled={actionLoading === s.ShipperId}
                                                    title="Delete shipper"
                                                    className="p-1.5 rounded hover:bg-red-900/30 text-red-500/60 hover:text-red-400 transition-colors disabled:opacity-50"
                                                >
                                                    <Trash2 size={11}/>
                                                </button>
                                            </div>)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
            {confirm && <ConfirmDialog {...confirm} onConfirm={confirm.action} danger onCancel={() => setConfirm(null)} />}
        </div>
    );
};

// ── Alerts Panel ───────────────────────────────────────────────────────────

const ServerAlertsPanel: React.FC<{
    alerts: ServerHealthAlertItem[];
    unreadCount: number;
    loading: boolean;
    onRefresh: () => void;
    onSelectServer: (serverId: string) => void;
}> = ({ alerts, unreadCount, loading, onRefresh, onSelectServer }) => {
    const can = useCan();
    const demoMode = isPublicDemo();
    const [filterType, setFilterType] = useState<'all' | 'warning' | 'recovery'>('all');
    const [busyId, setBusyId] = useState<string | null>(null);

    const displayed = alerts.filter((a) => (filterType === 'all' ? true : a.AlertType === filterType));

    return (
        <div className="flex flex-col h-full overflow-hidden">
            <div className="p-4 border-b border-[#222] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                    <Bell size={16} className="text-accent" />
                    <h3 className="text-sm font-bold text-white font-cyber">
                        SERVER HEALTH <span className="text-accent">ALERTS</span>
                    </h3>
                    <span className="text-xs text-[#888] font-mono">{unreadCount} unread</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="flex gap-1">
                        {(['all', 'warning', 'recovery'] as const).map((t) => (
                            <button
                                key={t}
                                type="button"
                                onClick={() => setFilterType(t)}
                                className={`px-2 py-1 rounded text-[10px] font-mono uppercase transition-colors ${
                                    filterType === t ? 'bg-[#1C1C1C] text-white' : 'text-[#888] hover:text-neutral-300'
                                }`}
                            >
                                {t}
                            </button>
                        ))}
                    </div>
                    {!demoMode && can('infrastructure.servers.manage') && unreadCount > 0 && (
                        <button
                            type="button"
                            onClick={async () => {
                                setBusyId('all');
                                try { await serverHealthAlertsStore.acknowledgeAll(); } finally { setBusyId(null); }
                            }}
                            disabled={busyId === 'all'}
                            className="px-2.5 py-1 rounded border border-accent/30 bg-accent/10 text-accent text-[10px] font-mono font-bold hover:bg-accent/20"
                        >
                            Acknowledge All
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onRefresh}
                        disabled={loading}
                        className="p-1.5 rounded hover:bg-[#151515] text-[#AAA] hover:text-white"
                    >
                        <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                    </button>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-2.5">
                {displayed.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-44 gap-2 text-neutral-500">
                        <CheckCircle2 size={28} className="text-emerald-500/80" />
                        <p className="text-sm font-mono text-neutral-300">No server health alerts recorded.</p>
                        <p className="text-xs font-mono text-neutral-500 text-center max-w-md">
                            Outage warnings and recovery notices appear automatically when a server connection or event stream stops outside maintenance windows.
                        </p>
                    </div>
                ) : (
                    displayed.map((alert) => {
                        const isWarning = alert.AlertType === 'warning';
                        return (
                            <div
                                key={alert.AlertId}
                                className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                                    isWarning
                                        ? 'border-amber-500/35 bg-amber-950/10'
                                        : 'border-emerald-500/30 bg-emerald-950/10'
                                } ${alert.Acknowledged ? 'opacity-70' : ''}`}
                            >
                                <div className="flex items-start gap-3 min-w-0">
                                    <div
                                        className={`mt-0.5 p-1.5 rounded-lg border shrink-0 ${
                                            isWarning
                                                ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                                                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                                        }`}
                                    >
                                        {isWarning ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
                                    </div>
                                    <div className="space-y-1 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span
                                                className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold uppercase ${
                                                    isWarning
                                                        ? 'text-amber-300 bg-amber-500/15 border-amber-500/30'
                                                        : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                                                }`}
                                            >
                                                {alert.AlertType}
                                            </span>
                                            <span className="text-xs font-bold text-white font-mono">{alert.Title}</span>
                                        </div>
                                        <p className="text-xs text-neutral-300 font-mono leading-relaxed">{alert.Message}</p>
                                        <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-neutral-500">
                                            <span>{fmtDate(alert.CreatedAt)}</span>
                                            <span>Connection: {alert.ConnectionStatus}</span>
                                            <span>Events: {alert.EventFreshnessStatus}</span>
                                            {alert.Acknowledged && alert.AcknowledgedBy && (
                                                <span>Acked by {alert.AcknowledgedBy}</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => onSelectServer(alert.ServerId)}
                                        className="px-2.5 py-1 rounded border border-[#333] bg-[#151515] hover:bg-[#1E1E1E] text-xs font-mono text-neutral-200"
                                    >
                                        Inspect Server
                                    </button>
                                    {!demoMode && can('infrastructure.servers.manage') && !alert.Acknowledged && (
                                        <button
                                            type="button"
                                            disabled={busyId === alert.AlertId}
                                            onClick={async () => {
                                                setBusyId(alert.AlertId);
                                                try { await serverHealthAlertsStore.acknowledgeOne(alert.AlertId); } finally { setBusyId(null); }
                                            }}
                                            className="px-2.5 py-1 rounded border border-accent/35 bg-accent/10 hover:bg-accent/20 text-xs font-mono text-accent font-bold"
                                        >
                                            Acknowledge
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
};

// ── Main InfrastructureView ────────────────────────────────────────────────

type InfraTab = 'servers' | 'shippers' | 'alerts' | 'templates';

export const InfrastructureView: React.FC = () => {
    const can = useCan();
    const [infraTab, setInfraTab] = useState<InfraTab>('servers');
    const [serverSearch, setServerSearch] = useState('');
    const [overview, setOverview] = useState<ServersOverviewResponse | null>(null);
    const [templates, setTemplates] = useState<ListTemplatesResponse | null>(null);
    const [shippers, setShippers] = useState<Shipper[]>([]);
    const [loadingOverview, setLoadingOverview] = useState(false);
    const [loadingTemplates, setLoadingTemplates] = useState(false);
    const [loadingShippers, setLoadingShippers] = useState(false);
    const [overviewError, setOverviewError] = useState('');
    const [selectedServer, setSelectedServer] = useState<ServerOverviewItem | null>(null);
    const [portainerHealth, setPortainerHealth] = useState<'healthy' | 'unhealthy' | 'unknown'>('unknown');
    const [registerTarget, setRegisterTarget] = useState<RegisterAgentResponse | null>(null);
    const [registerLoading, setRegisterLoading] = useState(false);
    const [registerError, setRegisterError] = useState('');
    const [showRegisterServer, setShowRegisterServer] = useState(false);
    const [alerts, setAlerts] = useState<ServerHealthAlertItem[]>(() =>
        serverHealthAlertsStore.getCached().data?.alerts ?? []
    );
    const [unreadAlertsCount, setUnreadAlertsCount] = useState<number>(() =>
        serverHealthAlertsStore.getCached().data?.counts?.unacknowledged ?? 0
    );
    const [loadingAlerts, setLoadingAlerts] = useState(false);
    // Portainer health is a platform-staff endpoint (403 for customer accounts), so only query it for staff.
    const { admin, permissionsLoaded } = useAuth();
    const demoMode = isPublicDemo();
    const isPlatformUser = !demoMode && !admin?.CustomerID;

    const loadShippers = useCallback(async () => {
        if (isPublicDemo()) {
            setShippers(DEMO_SHIPPERS);
            return;
        }
        setLoadingShippers(true);
        try {
            const res = await adminService.listShippers();
            setShippers(res.shippers);
        } catch { /* silent */ }
        finally { setLoadingShippers(false); }
    }, []);

    const loadOverview = useCallback(async () => {
        if (isPublicDemo()) {
            setOverview(DEMO_SERVERS_OVERVIEW);
            return;
        }
        setLoadingOverview(true); setOverviewError('');
        try {
            const d = await agentService.getServersOverview();
            setOverview(d);
            // refresh selected server data if selected
            if (selectedServer) {
                const updated = d.servers.find(s => s.ServerId === selectedServer.ServerId);
                if (updated) setSelectedServer(updated);
            }
        } catch (e: any) {
            setOverviewError(e?.response?.data?.message ?? 'Failed to load server overview');
        } finally { setLoadingOverview(false); }
    }, [selectedServer]);

    const loadTemplates = useCallback(async () => {
        if (isPublicDemo()) {
            setTemplates(DEMO_TEMPLATES);
            return;
        }
        setLoadingTemplates(true);
        try {
            const t = await agentService.listTemplates();
            setTemplates(t);
        } finally { setLoadingTemplates(false); }
    }, []);

    const checkPortainerHealth = useCallback(async () => {
        if (!permissionsLoaded || !isPlatformUser || isPublicDemo()) return;
        try {
            const h = await agentService.getPortainerHealth();
            setPortainerHealth(h.status);
        } catch { setPortainerHealth('unhealthy'); }
    }, [permissionsLoaded, isPlatformUser]);

    useEffect(() => {
        loadOverview();
        loadTemplates();
        loadShippers();
        if (isPublicDemo()) return;
        const unsubscribe = serverHealthAlertsStore.subscribe((snap) => {
            setAlerts(snap.data?.alerts ?? []);
            setUnreadAlertsCount(snap.data?.counts?.unacknowledged ?? 0);
        });
        serverHealthAlertsStore.fetch(true);
        return unsubscribe;
    }, []);

    useEffect(() => {
        checkPortainerHealth();
    }, [checkPortainerHealth]);

    useEffect(() => {
        const applyServerParam = () => {
            if (!overview?.servers?.length) return;
            const targetId = new URLSearchParams(window.location.search).get('server')?.trim();
            if (!targetId) return;
            const match = overview.servers.find((s) => s.ServerId === targetId);
            if (match) {
                setSelectedServer(match);
                setInfraTab('servers');
            }
        };
        applyServerParam();
        window.addEventListener('antitode:locationchange', applyServerParam);
        window.addEventListener('popstate', applyServerParam);
        return () => {
            window.removeEventListener('antitode:locationchange', applyServerParam);
            window.removeEventListener('popstate', applyServerParam);
        };
    }, [overview]);

    const handleRegisterAgent = async (serverId: string) => {
        if (demoMode) return;
        setRegisterLoading(true); setRegisterError('');
        try {
            const res = await agentService.registerAgent({ ServerId: serverId });
            setRegisterTarget(res);
            await loadOverview();
        } catch (e: any) {
            setRegisterError(e?.response?.data?.message ?? 'Failed to register agent');
        } finally { setRegisterLoading(false); }
    };

    const refreshAlerts = useCallback(async () => {
        if (isPublicDemo()) return;
        setLoadingAlerts(true);
        try {
            await serverHealthAlertsStore.fetch(true);
        } finally {
            setLoadingAlerts(false);
        }
    }, []);

    const onlineCount = overview?.servers.filter(s => s.agent.isRegistered && s.agent.status === 'online').length ?? 0;
    const pendingCount = overview?.servers.filter(s => s.agent.isRegistered && s.agent.status === 'pending').length ?? 0;
    const offlineCount = overview?.servers.filter(s => s.agent.isRegistered && s.agent.status === 'offline').length ?? 0;
    const staleEventsCount = overview?.servers.filter(s => !s.health?.inMaintenance && s.health?.eventFreshnessStatus === 'stale').length ?? 0;
    const maintenanceCount = overview?.servers.filter(s => s.health?.inMaintenance).length ?? 0;
    const totalServers = overview?.servers.length ?? 0;

    const query = serverSearch.trim().toLowerCase();
    const servers = overview?.servers ?? [];
    const visibleServers = query ? servers.filter(server =>
        [server.Hostname, server.PublicIp, server.Region, server.Provider, server.ServerId]
            .some(value => String(value ?? '').toLowerCase().includes(query))
    ) : servers;

    return (
        <div className="infra-workspace h-full flex flex-col relative">
            {/* Top Header */}
            <div className="p-3.5 sm:p-4 border-b border-[#222] bg-[#111]/40 backdrop-blur-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <div className="p-1.5 sm:p-2 bg-[#111] rounded-lg border border-neutral-500/30 text-accent shrink-0">
                        <MonitorCog size={18} className="sm:hidden"/>
                        <MonitorCog size={20} className="hidden sm:block"/>
                    </div>
                    <div className="min-w-0">
                        <h2 className="text-base sm:text-lg font-bold text-white font-cyber flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="whitespace-nowrap">Infrastructure</span>
                            {demoMode && (
                                <span className="px-2 py-0.5 rounded border border-amber-500/35 bg-amber-500/10 text-amber-300 text-[10px] font-mono font-bold tracking-wider whitespace-nowrap">
                                    DEMO SANDBOX
                                </span>
                            )}
                        </h2>
                        <p className="text-[11px] sm:text-xs text-[#888] font-mono">Servers · Agents · Shippers · Deployments</p>
                    </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                    {/* Stats */}
                    <div className="hidden md:flex items-center gap-3 text-xs font-mono">
                        <span className="text-[#888]">{totalServers} servers</span>
                        {onlineCount > 0 && <span className="text-white">{onlineCount} online</span>}
                        {pendingCount > 0 && <span className="text-white">{pendingCount} pending</span>}
                        {offlineCount > 0 && <span className="text-red-400">{offlineCount} offline</span>}
                        {staleEventsCount > 0 && <span className="text-amber-300">{staleEventsCount} logs stale</span>}
                        {maintenanceCount > 0 && <span className="text-amber-200">{maintenanceCount} maint</span>}
                    </div>
                    {/* Portainer Health */}
                    {isPlatformUser && (
                        <div className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[10px] font-mono ${
                            portainerHealth === 'healthy' ? 'text-white bg-neutral-500/10 border-neutral-500/30' :
                            portainerHealth === 'unhealthy' ? 'text-red-400 bg-red-500/10 border-red-500/30' :
                            'text-[#888] bg-[#151515] border-[#333]'
                        }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${portainerHealth === 'healthy' ? 'bg-neutral-500 animate-pulse' : portainerHealth === 'unhealthy' ? 'bg-red-500' : 'bg-neutral-600'}`}/>
                            PORTAINER {portainerHealth.toUpperCase()}
                        </div>
                    )}
                    <button onClick={() => { loadOverview(); loadTemplates(); checkPortainerHealth(); }} disabled={loadingOverview} className="p-1.5 rounded hover:bg-[#151515] text-[#AAA] hover:text-white transition-colors" title="Refresh">
                        <RefreshCw size={15} className={loadingOverview ? 'animate-spin' : ''}/>
                    </button>
                </div>
            </div>

            {demoMode && (
                <div className="mx-4 mt-3 flex items-center gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2 font-mono">
                    <ShieldCheck size={14} className="shrink-0 text-amber-400"/>
                    <span>Read-only preview with sample infrastructure nodes. Sign in with a customer account to register live servers, agents, and shippers.</span>
                </div>
            )}

            {/* Section Tab Bar */}
            <div className="infra-tabs flex overflow-x-auto custom-scrollbar border-b border-[#222] shrink-0">
                {([
                    { id: 'servers' as InfraTab, label: 'Servers & agents', icon: Server },
                    { id: 'shippers' as InfraTab, label: 'Shippers', icon: Radio },
                    {
                        id: 'alerts' as InfraTab,
                        label: unreadAlertsCount > 0 ? `Health alerts (${unreadAlertsCount})` : 'Health alerts',
                        icon: Bell,
                    },
                    { id: 'templates' as InfraTab, label: 'Templates', icon: Layers },
                ] as const).map(t => (
                    <button key={t.id} aria-pressed={infraTab === t.id} onClick={() => setInfraTab(t.id)} className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 sm:py-3 text-[11px] sm:text-xs font-mono font-bold border-b-2 whitespace-nowrap shrink-0 transition-colors ${infraTab === t.id ? 'text-accent border-accent bg-accent/5' : 'text-[#888] border-transparent hover:text-neutral-300'}`}>
                        <t.icon size={13} className="sm:hidden"/>
                        <t.icon size={14} className="hidden sm:block"/>
                        {t.label}
                    </button>
                ))}
            </div>

            {/* register error banner */}
            {registerError && (
                <div className="mx-4 mt-3 flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                    <AlertTriangle size={13}/>{registerError}
                    <button onClick={() => setRegisterError('')} className="ml-auto"><X size={12}/></button>
                </div>
            )}

            {/* Servers Tab */}
            {infraTab === 'servers' && (
                <div className="flex flex-1 min-h-0">
                    {/* Server List */}
                    <div className={`server-list flex flex-col min-w-0 ${selectedServer ? 'hidden lg:flex lg:w-1/2' : 'w-full'} border-r border-[#222]`}>
                        <div className="p-3 border-b border-[#222] flex items-center justify-between shrink-0">
                            <span className="text-xs text-[#888] font-mono">{overview?.count ?? 0} servers registered</span>
                            <div className="flex items-center gap-2">
                                {(demoMode || can('infrastructure.servers.manage')) && (
                                    <button
                                        type="button"
                                        disabled={demoMode}
                                        aria-disabled={demoMode || undefined}
                                        title={demoMode ? DEMO_INFRA_TOOLTIP : 'Register a new server node'}
                                        onClick={() => { if (!demoMode) setShowRegisterServer(true); }}
                                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent/10 border border-accent/30 text-accent text-[11px] font-mono font-bold hover:bg-accent/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        <Plus size={12}/> Register Server
                                    </button>
                                )}
                                <button aria-label="Refresh server status" onClick={loadOverview} disabled={loadingOverview} className="p-1.5 rounded hover:bg-[#151515] text-[#AAA] hover:text-white"><RefreshCw size={13} className={loadingOverview ? 'animate-spin' : ''}/></button>
                            </div>
                        </div>
                        <div className="server-search">
                            <input type="search" value={serverSearch} aria-label="Search servers"
                                placeholder="Search name, IP, region or provider"
                                onChange={event => setServerSearch(event.target.value)} />
                            <span role="status">{visibleServers.length} of {overview?.servers.length ?? 0}</span>
                        </div>
                        {overviewError && (
                            <div className="m-3 flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
                                <AlertTriangle size={13}/>{overviewError}
                            </div>
                        )}
                        {loadingOverview && !overview && (
                            <div className="flex items-center gap-2 text-xs text-[#888] font-mono p-4"><Loader2 size={14} className="animate-spin"/>Loading servers...</div>
                        )}
                        <div className="flex-1 overflow-y-auto custom-scrollbar">
                            {/* Table Header */}
                            <div className="server-head grid grid-cols-[1fr_auto_auto_auto_auto] gap-3 px-4 py-2 text-[10px] text-neutral-600 font-mono font-bold uppercase tracking-widest border-b border-[#222] sticky top-0 bg-[#111]/80 backdrop-blur-sm">
                                <span>Server</span>
                                <span>Connection</span>
                                <span className="hidden sm:inline">Events</span>
                                <span>Shipper</span>
                                <span>Deployments</span>
                            </div>
                            {!loadingOverview && !overviewError && !visibleServers.length && (
                                <div className="record-empty">
                                    {query ? 'No servers match your search.' : 'Register a server to see connection and event health.'}
                                    {query && <button className="at-btn at-btn-secondary" onClick={() => setServerSearch('')}>Clear search</button>}
                                </div>
                            )}
                            {visibleServers.map(srv => (
                                <button key={srv.ServerId} aria-pressed={selectedServer?.ServerId === srv.ServerId} onClick={() => setSelectedServer(selectedServer?.ServerId === srv.ServerId ? null : srv)} className={`server-record w-full grid grid-cols-[1fr_auto_auto_auto_auto] gap-3 items-center px-4 py-3 border-b border-[#222] text-left transition-colors hover:bg-white/5 ${selectedServer?.ServerId === srv.ServerId ? 'bg-accent/5 border-l-2 border-l-accent' : ''}`}>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="text-sm font-bold text-white font-mono truncate">{srv.Hostname}</span>
                                            {assetImportanceBadge(srv.AssetImportance, srv.AssetRole)}
                                        </div>
                                        <div className="text-[11px] text-[#888] font-mono truncate">
                                            {srv.PublicIp} · {srv.Region} · {srv.Provider}{srv.AssetRole ? ` · ${srv.AssetRole}` : ''}
                                        </div>
                                        {(srv.health?.lastHeartbeatAt || srv.health?.lastEventAt || srv.health?.inMaintenance) && (
                                            <div className="text-[10px] text-neutral-500 font-mono mt-0.5 truncate">
                                                {srv.health?.inMaintenance
                                                    ? `Maint until ${srv.health.maintenanceUntil ? fmtDate(srv.health.maintenanceUntil) : '—'}`
                                                    : `HB: ${formatRelativeAge(srv.health?.lastHeartbeatAt)} · Events: ${formatRelativeAge(srv.health?.lastEventAt)}`}
                                            </div>
                                        )}
                                    </div>
                                    <div>{connectionHealthBadge(srv.health, srv.agent.isRegistered ? srv.agent.status : 'none')}</div>
                                    <div className="hidden sm:block">{eventFreshnessBadge(srv.health)}</div>
                                    <div>
                                        {srv.shipper.isRegistered ? (
                                            <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${srv.shipper.active ? 'text-white bg-neutral-500/10 border-neutral-500/30' : 'text-[#AAA] bg-[#1C1C1C] border-neutral-600'}`}>
                                                {srv.shipper.active ? 'ACTIVE' : 'INACTIVE'}
                                            </span>
                                        ) : (
                                            <span className="px-2 py-0.5 rounded border text-[10px] font-mono text-neutral-600 bg-[#111] border-[#222]">NONE</span>
                                        )}
                                    </div>
                                    <div className="text-center">
                                        <span className="text-xs font-mono text-neutral-300">{srv.deployments.active}</span>
                                        <span className="text-[10px] text-neutral-600 font-mono">/{srv.deployments.total}</span>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Server Detail Panel */}
                    {selectedServer && (
                        <div className="server-detail w-full lg:w-1/2 min-w-0 min-h-0 flex flex-col">
                            <ServerDetailPanel
                                key={selectedServer.ServerId}
                                server={selectedServer}
                                onClose={() => setSelectedServer(null)}
                                onRegisterAgent={handleRegisterAgent}
                                onRefreshList={loadOverview}
                                onShipperChanged={() => { loadOverview(); loadShippers(); }}
                                templates={templates?.templates ?? []}
                            />
                        </div>
                    )}
                </div>
            )}

            {/* Templates Tab */}
            {infraTab === 'templates' && (
                <div className="flex-1 min-h-0 overflow-hidden">
                    <TemplatesPanel
                        templates={templates?.templates ?? []}
                        loading={loadingTemplates}
                        onRefresh={loadTemplates}
                    />
                </div>
            )}

            {/* Shippers Tab */}
            {infraTab === 'shippers' && (
                <div className="flex-1 min-h-0 overflow-hidden">
                    <ShippersPanel
                        shippers={shippers}
                        loading={loadingShippers}
                        onRefresh={loadShippers}
                    />
                </div>
            )}

            {/* Health Alerts Tab */}
            {infraTab === 'alerts' && (
                <div className="flex-1 min-h-0 overflow-hidden">
                    <ServerAlertsPanel
                        alerts={alerts}
                        unreadCount={unreadAlertsCount}
                        loading={loadingAlerts}
                        onRefresh={refreshAlerts}
                        onSelectServer={(serverId) => {
                            const match = overview?.servers.find((s) => s.ServerId === serverId);
                            if (match) setSelectedServer(match);
                            setInfraTab('servers');
                        }}
                    />
                </div>
            )}

            {/* Register Agent Install Modal */}
            {registerTarget && (
                <InstallCommandModal result={registerTarget} onClose={() => { setRegisterTarget(null); loadOverview(); }} />
            )}

            {/* Register Server Modal */}
            {showRegisterServer && (
                <RegisterServerModal
                    onSuccess={() => { setShowRegisterServer(false); loadOverview(); }}
                    onClose={() => setShowRegisterServer(false)}
                />
            )}

            {registerLoading && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#111]/60 backdrop-blur-sm">
                    <div className="flex items-center gap-3 text-red-500 font-mono text-sm">
                        <Loader2 size={20} className="animate-spin"/> Registering agent with Portainer...
                    </div>
                </div>
            )}
        </div>
    );
};

