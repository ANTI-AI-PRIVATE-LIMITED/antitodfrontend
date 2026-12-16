import React, { useEffect, useMemo, useRef, useState, Suspense } from 'react';
import * as d3Import from 'd3';
import * as topojson from 'topojson-client';
import { AnalyzedHost } from '../../types';
import type { LogEventV2, ThreatMapTargetV3 } from '../../api/services';
import {
    Map as MapIcon,
    Maximize2,
    Minimize2,
    Play,
    Pause,
    Globe,
    Activity,
    Terminal,
    MousePointer2,
    Plus,
    Minus,
    Loader2,
    AlertTriangle,
    Server,
} from 'lucide-react';
import { ThreeGlobeArc, ThreeGlobeRing, ThreeGlobePoint, ThreeGlobeLabel, ThreeGlobeViewHandle } from './ThreeGlobeView';
import { isPublicDemo } from '../../src/utils/demoMode';
import {
    COUNTRY_COORDS,
    normalizeCountryCode,
    resolveCountryCoords,
    resolveValidFlagIsoCode,
} from '../../src/utils/geoCountries';

export { COUNTRY_COORDS };

const ThreeGlobeView = React.lazy(() => import('./ThreeGlobeView'));

const d3 = d3Import as any;

export interface AttackTarget {
    type: 'LOCAL' | 'GLOBAL' | 'RANSOMWARE' | 'IOC';
    lat?: number;
    lon?: number;
    country?: string;
    countryCode?: string;
    label: string;
    subLabel?: string;
    risk: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    eventTimestamp?: string | number;
}

/** Maps attack severity to ANTITODE dark cyber palette colors (no corporate blue). */
export function getAttackRiskColor(risk?: string): string {
    switch (risk) {
        case 'CRITICAL':
            return '#ef4444';
        case 'HIGH':
            return '#f97316';
        case 'MEDIUM':
            return '#eab308';
        case 'LOW':
        default:
            return '#4d8760';
    }
}

interface AttackMapViewProps {
    results: AnalyzedHost[];
    honeypotEvents?: LogEventV2[];
    sensorTargets?: ThreatMapTargetV3[];
    globalThreats?: AttackTarget[];
    cinematic?: boolean;
    allowInteraction?: boolean;
    isLoading?: boolean;
    dataError?: string | null;
}

interface ResolvedSensorNode {
    id: string;
    label: string;
    lat: number;
    lon: number;
}

interface Projectile {
    id: number;
    from: [number, number]; // lon, lat
    to: [number, number];
    progress: number;
    speed: number;
    color: string;
    risk: string;
    signature?: string;
}

interface Ripple {
    id: number;
    pos: [number, number];
    r: number;
    maxR: number;
    alpha: number;
    color: string;
}

interface AttackLogItem {
    id: number;
    timestamp: string;
    isRealtime: boolean;
    srcIp: string;
    srcCountry: string;
    srcFlag?: string;
    signature: string;
    payload: string;
    risk: string;
    source: string;
}

// Demo-only fallback coordinates (used strictly in Public Demo mode when no customer sensors exist)
export const DEFAULT_HQ: [number, number] = [-77.48, 39.04];

function parseUtcMs(raw?: string | number | null): number {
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

function formatEventTimeWithTz(raw?: string | number | null): { label: string; isRealtime: boolean } {
    const ms = parseUtcMs(raw);
    if (!ms) return { label: 'Unknown time', isRealtime: false };
    const isRealtime = Math.abs(Date.now() - ms) <= 5 * 60 * 1000;
    try {
        const label = new Date(ms).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
            timeZoneName: 'short',
        });
        return { label, isRealtime };
    } catch {
        return { label: `${new Date(ms).toISOString().slice(11, 19)} UTC`, isRealtime };
    }
}

function eventRiskUpper(event: LogEventV2): 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' {
    const raw = String(event.risk_level ?? event.threat?.risk_level ?? event.severity ?? '')
        .trim()
        .toUpperCase();
    if (raw === 'CRITICAL' || raw === 'HIGH' || raw === 'MEDIUM' || raw === 'LOW') {
        return raw;
    }
    const score = event.threat_score ?? event.threat?.threat_score ?? 0;
    if (score >= 80) return 'CRITICAL';
    if (score >= 50) return 'HIGH';
    if (score >= 20) return 'MEDIUM';
    return 'LOW';
}

export const AttackMapView: React.FC<AttackMapViewProps> = React.memo(({
    results,
    honeypotEvents = [],
    sensorTargets = [],
    globalThreats = [],
    cinematic = false,
    allowInteraction = false,
    isLoading = false,
    dataError = null,
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const globeHandleRef = useRef<ThreeGlobeViewHandle>(null);

    const [worldData, setWorldData] = useState<any>(null);
    const [stats, setStats] = useState({ active: 0, total: 0, peak: 0 });
    const [isPaused, setIsPaused] = useState(false);
    const [projectionType, setProjectionType] = useState<'ORTHO' | 'MERCATOR'>('ORTHO');
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [unmappedCount, setUnmappedCount] = useState(0);

    const [attackLog, setAttackLog] = useState<AttackLogItem[]>([]);
    const transformRef = useRef({ k: 1, x: 0, y: 0, rotate: [0, -30] as [number, number] });

    // Resolve real customer sensor targets (demo-only fallback in Public Demo)
    const activeSensors = useMemo<ResolvedSensorNode[]>(() => {
        const resolved = (sensorTargets || [])
            .map((t, idx): ResolvedSensorNode | null => {
                const lat = t.geo_lat ?? t.lat;
                const lon = t.geo_lon ?? t.lon;
                if (typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lon)) {
                    return null;
                }
                return {
                    id: t.id || `sensor-${idx}`,
                    label: t.label || t.honeypot || `Sensor ${idx + 1}`,
                    lat,
                    lon,
                };
            })
            .filter((s): s is ResolvedSensorNode => s !== null);

        if (resolved.length > 0) return resolved;
        if (isPublicDemo()) {
            return [{ id: 'demo-hq', label: 'DEMO SENSOR HUB (US-EAST)', lat: DEFAULT_HQ[1], lon: DEFAULT_HQ[0] }];
        }
        return [];
    }, [sensorTargets]);

    const primarySensor = activeSensors[0] ?? null;

    // 3D Globe States
    const [globeArcs, setGlobeArcs] = useState<ThreeGlobeArc[]>([]);
    const [globeRings, setGlobeRings] = useState<ThreeGlobeRing[]>([]);
    const [globePoints, setGlobePoints] = useState<ThreeGlobePoint[]>([]);
    const globeLabels = useMemo<ThreeGlobeLabel[]>(
        () =>
            activeSensors.map((s) => ({
                id: `hq-label-${s.id}`,
                lat: s.lat,
                lng: s.lon,
                text: s.label,
                color: '#38bdf8',
                size: 1.05,
            })),
        [activeSensors],
    );

    const reqRef = useRef<number>(0);
    const projectilesRef = useRef<Projectile[]>([]);
    const ripplesRef = useRef<Ripple[]>([]);
    const attackQueueRef = useRef<AttackTarget[]>([]);
    const queueCursorRef = useRef(0);
    const arcCounterRef = useRef(0);

    // Load local map data with no external CDN dependency
    useEffect(() => {
        fetch('/data/countries-110m.json')
            .then((res) => res.json())
            .then((data) => {
                const countries = topojson.feature(data, data.objects.countries);
                setWorldData(countries);
            })
            .catch((err) => {
                console.error('Failed to load local map data:', err);
            });
    }, []);

    // Seed sensor base rings/points cleanly whenever sensors change
    useEffect(() => {
        if (activeSensors.length === 0) {
            setGlobeRings([]);
            setGlobePoints([]);
            return;
        }
        setGlobeRings(
            activeSensors.map((s) => ({
                id: `hq-base-pulse-${s.id}`,
                lat: s.lat,
                lng: s.lon,
                color: '#38bdf8',
                maxR: 3.6,
                speed: 2.0,
                repeat: 1400,
            })),
        );
        setGlobePoints(
            activeSensors.map((s) => ({
                id: `hq-point-${s.id}`,
                lat: s.lat,
                lng: s.lon,
                color: '#38bdf8',
                radius: 0.65,
                altitude: 0.02,
                label: s.label,
            })),
        );
    }, [activeSensors]);

    // Build chronological attack queue from real honeypot events first, then host summaries (W-01, W-06)
    useEffect(() => {
        const hostByIp = new Map<string, AnalyzedHost>();
        for (const h of results) {
            if (h.ip) hostByIp.set(h.ip, h);
        }

        let unmapped = 0;
        const targets: AttackTarget[] = [];

        if (honeypotEvents.length > 0) {
            const ordered = [...honeypotEvents].sort(
                (a, b) => parseUtcMs(b.timestamp) - parseUtcMs(a.timestamp),
            );
            for (const ev of ordered) {
                const host = ev.src_ip ? hostByIp.get(ev.src_ip) : undefined;
                const rawCountry = ev.country || ev.geo_country || host?.countryCode || host?.country;
                const rawLat = (ev as any).geo_lat ?? host?.enrichmentData?.latitude ?? (host as any)?.geo_lat;
                const rawLon = (ev as any).geo_lon ?? host?.enrichmentData?.longitude ?? (host as any)?.geo_lon;
                const hasDirectCoords =
                    typeof rawLat === 'number' &&
                    typeof rawLon === 'number' &&
                    Number.isFinite(rawLat) &&
                    Number.isFinite(rawLon) &&
                    (rawLat !== 0 || rawLon !== 0);
                const centroid = !hasDirectCoords ? resolveCountryCoords(rawCountry) : null;
                if (!hasDirectCoords && !centroid) {
                    unmapped += 1;
                    continue;
                }
                const lat = hasDirectCoords ? rawLat : centroid![1];
                const lon = hasDirectCoords ? rawLon : centroid![0];
                const iso = normalizeCountryCode(rawCountry);
                targets.push({
                    type: 'LOCAL',
                    lat,
                    lon,
                    country: rawCountry || iso || undefined,
                    countryCode: iso || undefined,
                    label: ev.event_type ? ev.event_type.replace(/[._]/g, ' ') : 'Honeypot Activity',
                    subLabel: ev.src_ip || undefined,
                    risk: eventRiskUpper(ev),
                    eventTimestamp: ev.timestamp,
                });
            }
        } else {
            const orderedHosts = [...results].sort(
                (a, b) => parseUtcMs(b.lastSeen) - parseUtcMs(a.lastSeen),
            );
            for (const h of orderedHosts) {
                const rawCountry = h.countryCode || h.country;
                const rawLat = h.enrichmentData?.latitude ?? (h as any).geo_lat;
                const rawLon = h.enrichmentData?.longitude ?? (h as any).geo_lon;
                const hasDirectCoords =
                    typeof rawLat === 'number' &&
                    typeof rawLon === 'number' &&
                    Number.isFinite(rawLat) &&
                    Number.isFinite(rawLon) &&
                    (rawLat !== 0 || rawLon !== 0);
                const centroid = !hasDirectCoords ? resolveCountryCoords(rawCountry) : null;
                if (!hasDirectCoords && !centroid) {
                    unmapped += 1;
                    continue;
                }
                const lat = hasDirectCoords ? rawLat : centroid![1];
                const lon = hasDirectCoords ? rawLon : centroid![0];
                const iso = normalizeCountryCode(rawCountry);
                targets.push({
                    type: 'LOCAL',
                    lat,
                    lon,
                    country: h.country || iso || undefined,
                    countryCode: iso || undefined,
                    label: h.signatures?.[0]?.name || 'Suspicious Activity',
                    subLabel: h.ip,
                    risk: h.riskLevel,
                    eventTimestamp: h.lastSeen,
                });
            }
        }

        const combined = isPublicDemo()
            ? [
                ...targets,
                ...globalThreats.filter(
                    (g) => (typeof g.lat === 'number' && typeof g.lon === 'number') || Boolean(resolveCountryCoords(g.country)),
                ),
              ]
            : targets;

        setUnmappedCount(unmapped);
        attackQueueRef.current = combined;
        queueCursorRef.current = 0;

        if (combined.length === 0) {
            setGlobeArcs([]);
            setAttackLog([]);
            setStats({ active: 0, total: 0, peak: 0 });
        }
    }, [results, honeypotEvents, globalThreats]);

    // Sequential deterministic replay for 3D Globe attacks (pauses when tab hidden — W-01, W-09)
    useEffect(() => {
        if (isPaused) return;

        const spawnNext = () => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            const queue = attackQueueRef.current;
            if (queue.length === 0) return;

            if (queueCursorRef.current >= queue.length) {
                queueCursorRef.current = 0;
            }
            const target = queue[queueCursorRef.current];
            queueCursorRef.current += 1;
            if (!target) return;

            let start: [number, number] | null = null;
            if (typeof target.lat === 'number' && typeof target.lon === 'number' && (target.lat !== 0 || target.lon !== 0)) {
                start = [target.lon, target.lat];
            } else {
                start = resolveCountryCoords(target.countryCode || target.country);
            }
            if (!start) return;

            const seqId = ++arcCounterRef.current;
            const color = getAttackRiskColor(target.risk);

            if (primarySensor) {
                const newArc: ThreeGlobeArc = {
                    id: `arc-${seqId}`,
                    startLat: start[1],
                    startLng: start[0],
                    endLat: primarySensor.lat,
                    endLng: primarySensor.lon,
                    targetLabel: primarySensor.label,
                    color,
                    risk: target.risk,
                    signature: target.label,
                    ip: target.subLabel,
                    country: target.country,
                    order: seqId,
                };
                setGlobeArcs((prev) => [...prev, newArc].slice(-20));

                const newTargetRing: ThreeGlobeRing = {
                    id: `ring-${seqId}`,
                    lat: primarySensor.lat,
                    lng: primarySensor.lon,
                    color,
                    maxR: target.risk === 'CRITICAL' ? 5.0 : 3.6,
                    speed: 2.6,
                    repeat: 900,
                };
                setGlobeRings((prev) => {
                    const baseRings = prev.filter((r) => String(r.id).startsWith('hq-base-pulse'));
                    const transient = prev.filter((r) => !String(r.id).startsWith('hq-base-pulse')).slice(-3);
                    return [...baseRings, ...transient, newTargetRing];
                });
            }

            const newOriginPoint: ThreeGlobePoint = {
                id: `origin-${seqId}`,
                lat: start[1],
                lng: start[0],
                color,
                radius: target.risk === 'CRITICAL' ? 0.6 : 0.45,
                altitude: 0.02,
                label: `${target.country || 'Host'}: ${target.label}`,
            };

            setGlobePoints((prev) => {
                const basePoints = prev.filter((p) => String(p.id).startsWith('hq-point'));
                const origins = prev.filter((p) => !String(p.id).startsWith('hq-point')).slice(-9);
                return [...basePoints, ...origins, newOriginPoint];
            });

            setStats((prev) => ({
                active: Math.min(queue.length, 20),
                total: prev.total + 1,
                peak: Math.max(prev.peak, Math.min(queue.length, 20)),
            }));

            const timeInfo = formatEventTimeWithTz(target.eventTimestamp);
            const flagIso = resolveValidFlagIsoCode(target.countryCode || target.country);
            const newLogItem: AttackLogItem = {
                id: seqId,
                timestamp: timeInfo.label,
                isRealtime: timeInfo.isRealtime,
                srcIp: target.subLabel || 'IP unavailable',
                srcCountry: target.country || 'Unknown',
                srcFlag: flagIso ? `https://flagcdn.com/w20/${flagIso}.png` : undefined,
                signature: target.label,
                payload: target.type === 'LOCAL' ? 'Honeypot Event' : target.type,
                risk: target.risk,
                source: timeInfo.isRealtime ? 'LIVE' : 'REPLAY',
            };
            setAttackLog((prev) => [newLogItem, ...prev].slice(0, 20));
        };

        const interval = setInterval(spawnNext, cinematic ? 850 : 950);
        return () => clearInterval(interval);
    }, [isPaused, primarySensor, cinematic]);

    // 2D Mercator D3 Canvas setup
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || projectionType !== 'MERCATOR') return;

        const selection = d3.select(canvas);
        selection.on('.zoom', null).on('.drag', null);

        if (!cinematic || allowInteraction) {
            const zoom = d3.zoom()
                .scaleExtent([1, 8])
                .on('zoom', (event: any) => {
                    transformRef.current.k = event.transform.k;
                    transformRef.current.x = event.transform.x;
                    transformRef.current.y = event.transform.y;
                });

            selection.call(zoom as any);
        }
    }, [projectionType, cinematic, allowInteraction]);

    // 2D Canvas Animation Loop (only active when projectionType is MERCATOR & tab is visible)
    useEffect(() => {
        if (projectionType !== 'MERCATOR' || !worldData || !canvasRef.current) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        let lastSpawnMs = 0;

        const render = (time: number) => {
            if (!containerRef.current) return;

            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
                reqRef.current = requestAnimationFrame(render);
                return;
            }

            const width = containerRef.current.offsetWidth;
            const height = containerRef.current.offsetHeight;

            if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
            }

            const baseScale = width / (2 * Math.PI);
            const projection = d3.geoMercator()
                .scale(baseScale * transformRef.current.k)
                .translate([width / 2 + transformRef.current.x, height / 2 + transformRef.current.y]);

            const path = d3.geoPath(projection, ctx);

            ctx.fillStyle = '#06080b';
            ctx.fillRect(0, 0, width, height);

            ctx.beginPath();
            path(worldData);
            ctx.fillStyle = '#111822';
            ctx.strokeStyle = '#1e293b';
            ctx.fill();
            ctx.lineWidth = 0.5;
            ctx.stroke();

            for (const s of activeSensors) {
                const hqProj = projection([s.lon, s.lat]);
                if (hqProj) {
                    ctx.beginPath();
                    ctx.arc(hqProj[0], hqProj[1], 4, 0, 2 * Math.PI);
                    ctx.fillStyle = '#38bdf8';
                    ctx.fill();

                    const pingSize = (Math.sin(time / 200) + 1) * 6 + 2;
                    ctx.beginPath();
                    ctx.arc(hqProj[0], hqProj[1], pingSize, 0, 2 * Math.PI);
                    ctx.strokeStyle = `rgba(56, 189, 248, ${0.8 - (pingSize / 16)})`;
                    ctx.lineWidth = 1.5;
                    ctx.stroke();
                }
            }

            // Deterministic sequential spawning on 2D map when sensors & events exist
            if (!isPaused && primarySensor && attackQueueRef.current.length > 0 && time - lastSpawnMs > 900) {
                lastSpawnMs = time;
                const queue = attackQueueRef.current;
                const target = queue[queueCursorRef.current % queue.length];
                const start: [number, number] | null =
                    typeof target?.lat === 'number' && typeof target?.lon === 'number' && (target.lat !== 0 || target.lon !== 0)
                        ? [target.lon, target.lat]
                        : resolveCountryCoords(target?.countryCode || target?.country);

                if (start && projectilesRef.current.length < 25) {
                    projectilesRef.current.push({
                        id: ++arcCounterRef.current,
                        from: start,
                        to: [primarySensor.lon, primarySensor.lat],
                        progress: 0,
                        speed: 0.004,
                        color: getAttackRiskColor(target.risk),
                        risk: target.risk,
                        signature: target.label,
                    });
                }
            }

            ctx.lineCap = 'round';
            for (let i = projectilesRef.current.length - 1; i >= 0; i--) {
                const p = projectilesRef.current[i];
                if (!isPaused) p.progress += p.speed;

                if (p.progress >= 1) {
                    if (ripplesRef.current.length < 25) {
                        ripplesRef.current.push({
                            id: ++arcCounterRef.current,
                            pos: p.to,
                            r: 1,
                            maxR: p.risk === 'CRITICAL' ? 28 : 16,
                            alpha: 1,
                            color: p.color,
                        });
                    }
                    projectilesRef.current.splice(i, 1);
                    continue;
                }

                const interpolate = d3.geoInterpolate(p.from, p.to);
                const currentPos = interpolate(p.progress);
                const trailPos = interpolate(Math.max(0, p.progress - 0.22));

                const p1 = projection(currentPos);
                const p2 = projection(trailPos);

                if (p1 && p2) {
                    const grad = ctx.createLinearGradient(p2[0], p2[1], p1[0], p1[1]);
                    grad.addColorStop(0, 'rgba(0,0,0,0)');
                    grad.addColorStop(1, p.color);

                    ctx.beginPath();
                    ctx.moveTo(p2[0], p2[1]);
                    ctx.lineTo(p1[0], p1[1]);
                    ctx.strokeStyle = grad;
                    ctx.lineWidth = p.risk === 'CRITICAL' ? 2.5 : 1.5;
                    ctx.stroke();

                    ctx.beginPath();
                    ctx.arc(p1[0], p1[1], p.risk === 'CRITICAL' ? 2 : 1, 0, 2 * Math.PI);
                    ctx.fillStyle = '#fff';
                    ctx.fill();
                }
            }

            for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
                const r = ripplesRef.current[i];
                if (!isPaused) {
                    r.r += 0.5;
                    r.alpha -= 0.02;
                }

                if (r.alpha <= 0) {
                    ripplesRef.current.splice(i, 1);
                    continue;
                }

                const center = projection(r.pos);
                if (center) {
                    ctx.beginPath();
                    ctx.arc(center[0], center[1], r.r, 0, 2 * Math.PI);
                    ctx.strokeStyle = r.color;
                    ctx.globalAlpha = r.alpha;
                    ctx.stroke();
                    ctx.globalAlpha = 1;
                }
            }

            reqRef.current = requestAnimationFrame(render);
        };

        reqRef.current = requestAnimationFrame(render);
        return () => cancelAnimationFrame(reqRef.current);
    }, [projectionType, worldData, isPaused, activeSensors, primarySensor]);

    const toggleFullscreen = () => {
        if (!containerRef.current) return;
        if (!document.fullscreenElement) {
            containerRef.current.requestFullscreen().catch((err: any) => console.warn('Fullscreen request blocked:', err?.message || 'Unavailable'));
            setIsFullscreen(true);
        } else {
            document.exitFullscreen();
            setIsFullscreen(false);
        }
    };

    const handleZoom = (delta: number) => {
        if (projectionType === 'ORTHO') {
            globeHandleRef.current?.zoom(delta);
        } else {
            transformRef.current.k = Math.max(0.5, Math.min(8, transformRef.current.k + delta));
        }
    };

    const hasTelemetry = results.length > 0 || honeypotEvents.length > 0 || (isPublicDemo() && globalThreats.length > 0);

    return (
        <div ref={containerRef} className="w-full h-full bg-[#06080b] relative overflow-hidden flex flex-col select-none">
            {isPublicDemo() && (!cinematic || allowInteraction) && (
                <div className={`pointer-events-none z-30 ${cinematic ? 'absolute top-2.5 left-2.5 lg:top-3 lg:left-1/2 lg:-translate-x-1/2' : 'absolute top-3 left-1/2 -translate-x-1/2'}`}>
                    <span className="inline-flex items-center px-2 py-0.5 lg:px-2.5 lg:py-1 rounded border border-amber-500/35 bg-[#0b0f17]/80 lg:bg-amber-950/70 text-[8.5px] lg:text-[10px] font-mono font-semibold uppercase tracking-wider lg:tracking-widest text-amber-300/95 whitespace-nowrap backdrop-blur-sm">
                        Simulated Demo Telemetry
                    </span>
                </div>
            )}

            {!isPublicDemo() && !isLoading && !hasTelemetry && (
                <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
                    <div className="bg-[#0b0f17]/90 border border-white/10 rounded-lg px-5 py-4 text-center max-w-sm">
                        {dataError ? (
                            <>
                                <AlertTriangle className="mx-auto mb-2 text-red-400" size={22} />
                                <div className="text-xs font-bold text-red-200 uppercase tracking-wider">Threat map unavailable</div>
                                <div className="text-[11px] text-neutral-400 mt-1">{dataError}</div>
                            </>
                        ) : (
                            <>
                                <Server className="mx-auto mb-2 text-neutral-400" size={22} />
                                <div className="text-xs font-bold text-neutral-200 uppercase tracking-wider">No Honeypot Telemetry Yet</div>
                                <div className="text-[11px] text-neutral-400 mt-1">
                                    Connect a honeypot sensor to plot live inbound attack origins against your server region.
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Header HUD / Threat Map Card */}
            {!cinematic && (
                <div className="absolute top-4 left-4 z-20 flex flex-col gap-4 pointer-events-none">
                    <div className="bg-[#0b0f17]/85 backdrop-blur-md border border-cyan-500/30 p-4 rounded-lg pointer-events-auto shadow-[0_0_25px_rgba(56,189,248,0.1)]">
                        <div className="flex items-center gap-2 mb-3 border-b border-white/10 pb-2">
                            <Activity className="text-cyan-400 animate-pulse" size={20} />
                            <div>
                                <h2 className="text-white font-cyber font-bold text-lg leading-none tracking-wide">THREAT MAP</h2>
                                <span className="text-[10px] text-cyan-400 font-mono">
                                    {primarySensor ? primarySensor.label.toUpperCase() : 'ORIGIN TELEMETRY'}
                                </span>
                            </div>
                        </div>
                        <div className="space-y-2 font-mono text-xs">
                            <div className="flex justify-between gap-8">
                                <span className="text-[#888]">ACTIVE SOURCES</span>
                                <span className="text-cyan-400 font-bold">{stats.active}</span>
                            </div>
                            <div className="flex justify-between gap-8">
                                <span className="text-[#888]">REPLAYED EVENTS</span>
                                <span className="text-white font-bold">{stats.total}</span>
                            </div>
                            {unmappedCount > 0 && (
                                <div className="flex justify-between gap-8">
                                    <span className="text-[#888]">NO GEO COORDS</span>
                                    <span className="text-amber-400 font-bold">{unmappedCount}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="bg-[#0b0f17]/85 backdrop-blur-md border border-white/10 p-2 rounded-lg pointer-events-auto flex flex-col gap-2">
                        <button onClick={() => setProjectionType((p) => (p === 'ORTHO' ? 'MERCATOR' : 'ORTHO'))} className="flex items-center gap-2 px-3 py-2 rounded hover:bg-white/10 text-xs font-bold text-neutral-300 transition-colors">
                            {projectionType === 'ORTHO' ? <MapIcon size={14} className="text-cyan-400" /> : <Globe size={14} className="text-cyan-400" />} {projectionType === 'ORTHO' ? '2D MAP' : '3D GLOBE'}
                        </button>
                        <div className="h-px bg-white/10 mx-2"></div>
                        <button onClick={() => handleZoom(0.5)} className="flex items-center gap-2 px-3 py-2 rounded hover:bg-white/10 text-xs font-bold text-neutral-300 transition-colors">
                            <Plus size={14} /> ZOOM IN
                        </button>
                        <button onClick={() => handleZoom(-0.5)} className="flex items-center gap-2 px-3 py-2 rounded hover:bg-white/10 text-xs font-bold text-neutral-300 transition-colors">
                            <Minus size={14} /> ZOOM OUT
                        </button>
                        <div className="h-px bg-white/10 mx-2"></div>
                        <button onClick={() => setIsPaused(!isPaused)} className="flex items-center gap-2 px-3 py-2 rounded hover:bg-white/10 text-xs font-bold text-neutral-300 transition-colors">
                            {isPaused ? <Play size={14} className="text-emerald-400" /> : <Pause size={14} className="text-amber-400" />} {isPaused ? 'RESUME' : 'PAUSE'}
                        </button>
                        <button onClick={toggleFullscreen} className="flex items-center gap-2 px-3 py-2 rounded hover:bg-white/10 text-xs font-bold text-neutral-300 transition-colors">
                            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />} FULLSCREEN
                        </button>
                    </div>
                </div>
            )}

            {/* Live Intercept Log */}
            {!cinematic && (
                <div className="absolute top-4 bottom-4 right-4 z-20 w-80 bg-[#0b0f17]/85 backdrop-blur-md border border-white/10 rounded-lg pointer-events-auto flex flex-col shadow-2xl overflow-hidden">
                    <div className="p-3 border-b border-white/10 bg-[#06080b]/90 flex items-center justify-between">
                        <div className="flex items-center gap-2 text-white font-bold text-xs font-cyber tracking-wider">
                            <Terminal size={14} className="text-cyan-400" /> INTERCEPT LOG
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 bg-accent rounded-full animate-pulse shadow-[0_0_8px_var(--theme-accent)]"></span>
                            <span className="text-[10px] text-accent font-mono font-bold">EVENT TIME</span>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-2 relative">
                        {attackLog.length === 0 ? (
                            <div className="text-center text-neutral-500 text-xs font-mono mt-10 flex flex-col items-center">
                                {isLoading ? (
                                    <>
                                        <Activity className="animate-spin mb-2 opacity-30 text-cyan-400" size={24} />
                                        Loading telemetry...
                                    </>
                                ) : (
                                    <>
                                        <Server className="mb-2 opacity-30 text-neutral-400" size={24} />
                                        No mapped events yet
                                    </>
                                )}
                            </div>
                        ) : (
                            attackLog.map((log) => (
                                <div key={log.id} className="bg-[#0b0f17] border border-white/5 hover:border-cyan-500/40 p-2.5 rounded transition-all group animate-fade-in shadow-sm">
                                    <div className="flex justify-between items-start mb-1.5">
                                        <div className="flex items-center gap-2">
                                            {log.srcFlag ? <img src={log.srcFlag} alt="flag" className="w-4 h-3 rounded-sm object-cover" /> : <Globe size={12} className="text-[#888]" />}
                                            <span className="text-[10px] text-neutral-200 font-bold uppercase tracking-wider">{log.srcCountry}</span>
                                        </div>
                                        <span className="text-[10px] text-[#888] font-mono">{log.timestamp}</span>
                                    </div>

                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-[11px] font-mono text-cyan-300 truncate max-w-[140px]" title={log.srcIp}>{log.srcIp}</span>
                                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                            log.risk === 'CRITICAL' ? 'bg-red-950/60 text-red-400 border border-red-500/40' :
                                            log.risk === 'HIGH' ? 'bg-orange-950/60 text-orange-400 border border-orange-500/40' :
                                            'bg-amber-950/60 text-amber-300 border border-amber-500/40'
                                        }`}>
                                            {log.risk}
                                        </span>
                                    </div>

                                    <div className="text-[11px] font-bold text-neutral-100 truncate mb-1.5" title={log.signature}>
                                        {log.signature}
                                    </div>

                                    <div className="flex items-center justify-between">
                                        <div className="bg-[#06080b]/80 rounded p-1.5 border border-white/5 text-[10px] font-mono text-neutral-400 break-all line-clamp-1 w-3/4" title={log.payload}>
                                            <span className="text-cyan-500 mr-1">$</span>{log.payload}
                                        </div>
                                        <span className="text-[8px] bg-white/5 px-1.5 py-0.5 rounded text-[#888] uppercase font-mono">{log.source}</span>
                                    </div>
                                </div>
                            ))
                        )}
                        <div className="h-4"></div>
                    </div>

                    <div className="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-black via-black/80 to-transparent pointer-events-none"></div>
                </div>
            )}

            {/* Risk Classification Legend */}
            {!cinematic && (
                <div className="absolute bottom-6 left-6 z-20 bg-[#0b0f17]/85 backdrop-blur-md border border-white/10 p-3.5 rounded-lg pointer-events-none shadow-xl">
                    <h3 className="text-[10px] text-[#888] font-bold uppercase mb-2 tracking-wider">Risk Classification</h3>
                    <div className="space-y-1.5 text-[10px] font-mono">
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-red-500 shadow-[0_0_8px_#ef4444]"></span>
                            <span className="text-red-400 font-bold">CRITICAL</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-orange-500 shadow-[0_0_8px_#f97316]"></span>
                            <span className="text-orange-400 font-bold">HIGH</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_#facc15]"></span>
                            <span className="text-amber-300 font-bold">MEDIUM</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#38bdf8]"></span>
                            <span className="text-cyan-300 font-bold">SENSOR NODE</span>
                        </div>
                    </div>
                    <div className="mt-3 pt-2 border-t border-white/10 text-[9px] text-[#888] flex items-center gap-1.5 font-mono">
                        <MousePointer2 size={11} className="text-cyan-400" /> <span className="opacity-80">DRAG TO ORBIT / SCROLL TO ZOOM</span>
                    </div>
                </div>
            )}

            {/* Cinematic overlay controls (SOC Wall) */}
            {cinematic && allowInteraction && (
                <div className="absolute bottom-2.5 lg:bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 lg:gap-3 pointer-events-auto bg-[#0b0f17]/85 backdrop-blur-md border border-white/15 px-2 py-1 lg:px-3 lg:py-2 rounded-lg shadow-2xl whitespace-nowrap max-w-[calc(100%-20px)]">
                    <button
                        onClick={() => setIsPaused(!isPaused)}
                        className="flex items-center gap-1.5 px-2.5 py-1 lg:px-3 lg:py-1.5 bg-white/5 hover:bg-white/15 text-neutral-200 hover:text-white rounded border border-white/10 text-[11px] lg:text-xs font-mono font-bold transition-all whitespace-nowrap shrink-0"
                        title={isPaused ? 'Resume Globe Rotation' : 'Pause Globe Rotation'}
                    >
                        {isPaused ? <Play size={13} className="text-emerald-400 shrink-0" /> : <Pause size={13} className="text-amber-400 shrink-0" />}
                        <span>{isPaused ? 'RESUME' : 'PAUSE'}</span>
                    </button>
                    <div className="w-px h-4 lg:h-5 bg-white/15 shrink-0"></div>
                    <button
                        onClick={() => setProjectionType((p) => (p === 'ORTHO' ? 'MERCATOR' : 'ORTHO'))}
                        className="flex items-center gap-1.5 px-2.5 py-1 lg:px-3 lg:py-1.5 bg-white/5 hover:bg-white/15 text-neutral-200 hover:text-white rounded border border-white/10 text-[11px] lg:text-xs font-mono font-bold transition-all whitespace-nowrap shrink-0"
                        title={projectionType === 'ORTHO' ? 'Switch to 2D Map' : 'Switch to 3D Globe'}
                    >
                        {projectionType === 'ORTHO' ? <MapIcon size={13} className="text-cyan-400 shrink-0" /> : <Globe size={13} className="text-cyan-400 shrink-0" />}
                        <span>{projectionType === 'ORTHO' ? '2D MAP' : '3D GLOBE'}</span>
                    </button>
                </div>
            )}

            {/* 3D Earth Globe or 2D Mercator Canvas */}
            {projectionType === 'ORTHO' ? (
                <div className="w-full h-full relative cursor-grab active:cursor-grabbing">
                    <Suspense fallback={
                        <div className="w-full h-full flex flex-col items-center justify-center text-cyan-400 gap-3">
                            <Loader2 className="animate-spin" size={36} />
                            <span className="font-mono text-xs tracking-widest uppercase">INITIALIZING 3D EARTH TELEMETRY...</span>
                        </div>
                    }>
                        <ThreeGlobeView
                            ref={globeHandleRef}
                            arcs={globeArcs}
                            rings={globeRings}
                            points={globePoints}
                            labels={globeLabels}
                            isPaused={isPaused}
                            allowInteraction={!cinematic || allowInteraction}
                            initialAltitude={cinematic ? 2.45 : 2.7}
                            initialLat={cinematic ? 15 : 12}
                            initialLng={-35}
                        />
                    </Suspense>
                </div>
            ) : (
                <canvas ref={canvasRef} className="w-full h-full cursor-move touch-none" />
            )}
        </div>
    );
});

AttackMapView.displayName = 'AttackMapView';
