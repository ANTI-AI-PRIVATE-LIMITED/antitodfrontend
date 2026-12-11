import { escapeHtml } from './externalLinks';

export interface GlobeArcTooltipData {
  targetLabel?: string;
  color: string;
  risk: string;
  country?: string;
  ip?: string;
  signature?: string;
}

export interface GlobePointTooltipData {
  label?: string;
  color: string;
}

function safeCssColor(raw: unknown, fallback = '#ff3b30'): string {
  const str = String(raw ?? '').trim();
  return /^[#a-zA-Z0-9(),.% -]+$/.test(str) ? str : fallback;
}

/** Formats the HTML tooltip for 3D Globe attack arcs with HTML-escaped telemetry fields (VAPT-R-04). */
export function formatGlobeArcLabel(arc: GlobeArcTooltipData): string {
  const color = safeCssColor(arc.color);
  const risk = escapeHtml(arc.risk);
  const target = escapeHtml(arc.targetLabel || 'Honeypot Sensor');
  const country = escapeHtml(arc.country || 'Unknown');
  const ip = escapeHtml(arc.ip || 'N/A');
  const signature = escapeHtml(arc.signature || 'Suspicious Traffic');
  return `
        <div style="background: rgba(10,12,16,0.92); border: 1px solid ${color}; padding: 6px 10px; border-radius: 6px; font-family: monospace; font-size: 11px; color: #fff; box-shadow: 0 0 15px rgba(0,0,0,0.8); pointer-events: none;">
            <div style="font-weight: bold; color: ${color}; margin-bottom: 2px;">${risk} THREAT</div>
            <div><strong>Target:</strong> ${target}</div>
            <div><strong>Origin:</strong> ${country} (${ip})</div>
            <div style="color: #bbb; margin-top: 2px;">${signature}</div>
        </div>
    `;
}

/** Formats the HTML tooltip for 3D Globe point markers with HTML-escaped label text (VAPT-R-04). */
export function formatGlobePointLabel(pt: GlobePointTooltipData): string {
  if (!pt.label) return '';
  const color = safeCssColor(pt.color);
  return `
        <div style="background: rgba(10,12,16,0.92); border: 1px solid ${color}; padding: 4px 8px; border-radius: 4px; font-family: monospace; font-size: 10px; color: #fff; pointer-events: none;">
            ${escapeHtml(pt.label)}
        </div>
    `;
}
