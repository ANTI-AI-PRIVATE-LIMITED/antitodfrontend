import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
    Activity,
    ShieldAlert,
    Zap,
    Skull,
    Pause,
    Play,
    Wifi,
    ExternalLink,
    AlertTriangle,
    Server,
} from 'lucide-react';
import { RansomWatchPost, ThreatFoxEntry, CveFeedItem } from '../../types';
import type { LogEventV2 } from '../../api/services';

interface LiveThreatFeedProps {
    honeypotEvents?: LogEventV2[];
    ransomwarePosts: RansomWatchPost[];
    threatFoxItems: ThreatFoxEntry[];
    cveItems: CveFeedItem[];
    isLoading?: boolean;
    errorMessage?: string | null;
}

interface FeedItem {
    id: string;
    streamKey: string;
    type: 'HONEYPOT' | 'RANSOMWARE' | 'IOC' | 'CVE';
    title: string;
    subtitle: string;
    timestamp: number; // Unix ms
    severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'INFO';
    source: string;
    meta?: string;
    link?: string;
}

function parseUtcMs(raw: string | number | undefined | null): number {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
    if (!raw) return 0;
    const trimmed = String(raw).trim();
    if (!trimmed) return 0;
    const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
    const normalized =
        /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(trimmed) && !hasZone
            ? `${trimmed.replace(' ', 'T')}Z`
            : trimmed;
    const ms = new Date(normalized).getTime();
    return Number.isNaN(ms) ? 0 : ms;
}

function formatTimeWithTz(ts: number): string {
    if (!ts || !Number.isFinite(ts)) return '—';
    try {
        return new Date(ts).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
            timeZoneName: 'short',
        });
    } catch {
        return new Date(ts).toISOString().slice(11, 19) + ' UTC';
    }
}

function prettyEventType(eventType?: string): string {
    if (!eventType) return 'Honeypot Event';
    return eventType
        .replace(/[._]/g, ' ')
        .toLowerCase()
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function honeypotSeverity(event: LogEventV2): FeedItem['severity'] {
    const raw = String(event.risk_level ?? event.threat?.risk_level ?? event.severity ?? '')
        .trim()
        .toLowerCase();
    if (raw === 'critical') return 'CRITICAL';
    if (raw === 'high') return 'HIGH';
    if (raw === 'medium') return 'MEDIUM';
    const score = event.threat_score ?? event.threat?.threat_score ?? 0;
    if (score >= 80) return 'CRITICAL';
    if (score >= 50) return 'HIGH';
    if (score >= 20) return 'MEDIUM';
    return 'INFO';
}

export const LiveThreatFeed: React.FC<LiveThreatFeedProps> = React.memo(({
    honeypotEvents = [],
    ransomwarePosts,
    threatFoxItems,
    cveItems,
    isLoading = false,
    errorMessage = null,
}) => {
    const [stream, setStream] = useState<FeedItem[]>([]);
    const [isPaused, setIsPaused] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);
    const queueIndexRef = useRef(0);
    const cycleCounterRef = useRef(0);

    // 1. Unify real customer honeypot telemetry + external intel, newest first
    const fullQueue = useMemo(() => {
        const items: FeedItem[] = [];

        // Real customer honeypot attacks (prioritized first in queue when timestamps are recent)
        honeypotEvents.slice(0, 60).forEach((ev, i) => {
            const ts = parseUtcMs(ev.timestamp);
            const parts: string[] = [];
            if (ev.honeypot) parts.push(ev.honeypot);
            if (ev.dst_port) parts.push(`:${ev.dst_port}`);
            if (ev.username) parts.push(`user=${ev.username}`);
            if (ev.command) parts.push(`cmd=${String(ev.command).slice(0, 48)}`);
            items.push({
                id: `hp-${ev.event_id || ev.id || i}`,
                streamKey: `hp-${ev.event_id || ev.id || i}`,
                type: 'HONEYPOT',
                title: `${prettyEventType(ev.event_type)} · ${ev.src_ip || 'Unknown IP'}`,
                subtitle: parts.join(' · ') || 'Sensor telemetry event',
                timestamp: ts,
                severity: honeypotSeverity(ev),
                source: ev.honeypot ? `Sensor:${ev.honeypot}` : 'Honeypot',
                meta: ev.country || ev.geo_country || undefined,
            });
        });

        ransomwarePosts.forEach((p, i) => {
            items.push({
                id: `rw-${p.group_name ?? 'x'}-${p.discovered ?? i}-${i}`,
                streamKey: `rw-${p.group_name ?? 'x'}-${p.discovered ?? i}-${i}`,
                type: 'RANSOMWARE',
                title: p.post_title,
                subtitle: p.group_name,
                timestamp: parseUtcMs(p.discovered),
                severity: 'CRITICAL',
                source: 'RansomWatch',
                meta: p.country,
                link: p.website,
            });
        });

        threatFoxItems.slice(0, 50).forEach((t, i) => {
            items.push({
                id: `tf-${t.ioc_value}-${t.first_seen_utc}-${i}`,
                streamKey: `tf-${t.ioc_value}-${t.first_seen_utc}-${i}`,
                type: 'IOC',
                title: t.ioc_value,
                subtitle: t.malware_printable,
                timestamp: parseUtcMs(t.first_seen_utc),
                severity: 'HIGH',
                source: 'ThreatFox',
                meta: t.ioc_type,
            });
        });

        cveItems.forEach((c, i) => {
            items.push({
                id: `cve-${c.cveIds?.[0] ?? 'na'}-${c.pubDate}-${i}`,
                streamKey: `cve-${c.cveIds?.[0] ?? 'na'}-${c.pubDate}-${i}`,
                type: 'CVE',
                title: c.title,
                subtitle: c.cveIds?.[0] || 'Vulnerability',
                timestamp: parseUtcMs(c.pubDate),
                severity: c.category === 'High Sev' ? 'HIGH' : 'MEDIUM',
                source: c.source,
                link: c.link,
            });
        });

        return items.sort((a, b) => b.timestamp - a.timestamp);
    }, [honeypotEvents, ransomwarePosts, threatFoxItems, cveItems]);

    // 2. Sync stream cleanly whenever fullQueue updates; cycle smoothly without timer thrash (W-09)
    useEffect(() => {
        if (fullQueue.length === 0) {
            setStream([]);
            queueIndexRef.current = 0;
            return;
        }

        const initialSlice = fullQueue.slice(0, 12);
        setStream(initialSlice);
        queueIndexRef.current = Math.min(12, fullQueue.length);

        if (isPaused || fullQueue.length <= 12) return;

        const interval = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            if (queueIndexRef.current >= fullQueue.length) {
                queueIndexRef.current = 0;
            }
            const nextItem = fullQueue[queueIndexRef.current];
            queueIndexRef.current += 1;
            cycleCounterRef.current += 1;
            if (!nextItem) return;
            setStream((prev) => [
                { ...nextItem, streamKey: `${nextItem.id}-${cycleCounterRef.current}` },
                ...prev,
            ].slice(0, 40));
        }, 3000);

        return () => clearInterval(interval);
    }, [fullQueue, isPaused]);

    const getIcon = (type: FeedItem['type']) => {
        switch (type) {
            case 'HONEYPOT':
                return <Server size={16} className="text-emerald-400" />;
            case 'RANSOMWARE':
                return <Skull size={16} className="text-red-500" />;
            case 'IOC':
                return <Wifi size={16} className="text-accent" />;
            case 'CVE':
                return <ShieldAlert size={16} className="text-white" />;
            default:
                return <Activity size={16} className="text-neutral-500" />;
        }
    };

    const getBorderColor = (type: FeedItem['type']) => {
        switch (type) {
            case 'HONEYPOT':
                return 'border-l-emerald-400 bg-emerald-950/15';
            case 'RANSOMWARE':
                return 'border-l-red-500 bg-red-900/10';
            case 'IOC':
                return 'border-l-purple-500 bg-neutral-900/10';
            case 'CVE':
                return 'border-l-orange-500 bg-neutral-900/10';
            default:
                return 'border-l-gray-500 bg-neutral-900/10';
        }
    };

    const honeypotCount = honeypotEvents.length;

    return (
        <div className="bg-black/40 border border-neutral-800 rounded-lg flex flex-col h-full overflow-hidden">
            <div className="p-3 border-b border-neutral-800 bg-neutral-900/50 flex justify-between items-center shrink-0">
                <div className="flex items-center gap-2">
                    <Zap size={14} className="text-white animate-pulse" />
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider">Live Threat Stream</h3>
                    <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/50 border border-emerald-500/30 px-1.5 py-0.5 rounded">
                        {honeypotCount} Honeypot
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 text-[9px] font-mono text-neutral-500">
                        <span className={`w-1.5 h-1.5 rounded-full ${isPaused ? 'bg-neutral-600' : 'bg-emerald-400 animate-pulse'}`}></span>
                        {isPaused ? 'PAUSED' : 'LIVE'}
                    </div>
                    <button
                        type="button"
                        onClick={() => setIsPaused((p) => !p)}
                        className="p-1 hover:bg-white/10 rounded text-neutral-400 hover:text-white transition-colors"
                        aria-label={isPaused ? 'Resume live stream' : 'Pause live stream'}
                    >
                        {isPaused ? <Play size={12} /> : <Pause size={12} />}
                    </button>
                </div>
            </div>

            <div className="flex-1 overflow-hidden relative">
                <div ref={scrollRef} className="absolute inset-0 overflow-y-auto custom-scrollbar p-2 space-y-2">
                    {errorMessage && (
                        <div className="p-2.5 rounded border border-red-500/40 bg-red-950/30 text-xs text-red-200 flex items-center gap-2">
                            <AlertTriangle size={14} className="text-red-400 shrink-0" />
                            <span>{errorMessage}</span>
                        </div>
                    )}

                    {stream.map((item) => (
                        <div
                            key={item.streamKey}
                            className={`
                                relative p-3 rounded border-l-2 border-y border-r border-y-gray-800 border-r-gray-800
                                ${getBorderColor(item.type)}
                                animate-slide-in-right hover:bg-white/5 transition-colors group
                            `}
                        >
                            <div className="flex justify-between items-start mb-1">
                                <div className="flex items-center gap-2">
                                    {getIcon(item.type)}
                                    <span className="text-[10px] font-bold text-neutral-300 bg-black/40 px-1.5 py-0.5 rounded border border-neutral-700">
                                        {item.source}
                                    </span>
                                    {item.meta && (
                                        <span className="text-[10px] text-neutral-500 font-mono">
                                            [{item.meta}]
                                        </span>
                                    )}
                                </div>
                                <span className="text-[9px] text-neutral-400 font-mono">
                                    {formatTimeWithTz(item.timestamp)}
                                </span>
                            </div>

                            <div className="flex justify-between items-center">
                                <div className="min-w-0 pr-2">
                                    <div className="text-sm font-bold text-neutral-200 truncate" title={item.title}>
                                        {item.title}
                                    </div>
                                    <div className="text-xs text-neutral-400 truncate font-mono">
                                        {item.subtitle}
                                    </div>
                                </div>
                                {item.link && (
                                    <a
                                        href={item.link}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 bg-neutral-800 text-neutral-300 rounded hover:bg-accent hover:text-black"
                                    >
                                        <ExternalLink size={12} />
                                    </a>
                                )}
                            </div>
                        </div>
                    ))}

                    {stream.length === 0 && (
                        <div className="text-center text-neutral-500 text-xs py-10 flex flex-col items-center gap-2">
                            {isLoading ? (
                                <>
                                    <Activity className="opacity-40 animate-spin" size={22} />
                                    <span>Loading honeypot &amp; threat telemetry...</span>
                                </>
                            ) : (
                                <>
                                    <Server className="opacity-40" size={22} />
                                    <strong className="text-neutral-300">No live attacks or intel events yet</strong>
                                    <span className="text-[11px] text-neutral-500 max-w-xs">
                                        Inbound honeypot events and external feed matches will stream here as telemetry arrives.
                                    </span>
                                </>
                            )}
                        </div>
                    )}
                </div>

                <div className="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-[#020617] to-transparent pointer-events-none"></div>
            </div>
        </div>
    );
});

LiveThreatFeed.displayName = 'LiveThreatFeed';
