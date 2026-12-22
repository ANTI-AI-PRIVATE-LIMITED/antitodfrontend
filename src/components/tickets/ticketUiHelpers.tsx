import React from 'react';
import { Download, FileText, ShieldCheck } from 'lucide-react';
import type { TicketAttachment, TicketPriority, TicketStatus } from '../../../api/services/ticketService';

export const ACCEPTED_TICKET_EXTENSIONS = '.csv,.tsv,.txt,.log,.json,.ndjson,.pdf,.png,.jpg,.jpeg,.webp';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTicketDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTicketAge(iso?: string | null): string {
  if (!iso) return '—';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h ago`;
}

export function priorityBadgeClass(priority: TicketPriority): string {
  switch (priority) {
    case 'urgent':
      return 'bg-red-500/15 text-red-400 border-red-500/40';
    case 'high':
      return 'bg-orange-500/15 text-orange-400 border-orange-500/40';
    case 'normal':
      return 'bg-accent/10 text-accent border-accent/30';
    case 'low':
    default:
      return 'bg-neutral-500/10 text-[var(--at-muted)] border-[var(--at-border-strong)]';
  }
}

export function statusBadgeClass(status: TicketStatus): string {
  switch (status) {
    case 'new':
      return 'bg-accent/15 text-accent border-accent/40';
    case 'assigned':
    case 'reopened':
      return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
    case 'waiting_on_customer':
      return 'bg-orange-500/15 text-orange-400 border-orange-500/40';
    case 'resolved':
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35';
    case 'closed':
    default:
      return 'bg-neutral-500/10 text-[var(--at-muted)] border-[var(--at-border)]';
  }
}

export const TicketAttachmentList: React.FC<{
  attachments: TicketAttachment[];
  onDownload: (att: TicketAttachment) => void;
  disabled?: boolean;
}> = ({ attachments, onDownload, disabled }) => {
  if (!attachments.length) return null;

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {attachments.map((att) => {
        const redactedCount = att.redaction_summary?.totalRedactions ?? 0;
        return (
          <button
            key={att.id}
            type="button"
            disabled={disabled}
            onClick={() => onDownload(att)}
            title={
              att.redacted
                ? `Redacted before storage (${redactedCount} item(s) scrubbed). Click to download.`
                : 'Click to download'
            }
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--at-border-strong)] bg-[var(--at-bg)] px-2.5 py-1.5 text-left text-xs text-[var(--at-text)] hover:border-accent/50 transition-colors disabled:opacity-50"
          >
            <FileText size={13} className="text-accent shrink-0" />
            <span className="font-mono max-w-[180px] truncate">{att.original_name}</span>
            <span className="text-[10px] text-[var(--at-muted)]">{formatBytes(att.size_bytes)}</span>
            {att.redacted && (
              <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-mono text-emerald-400">
                <ShieldCheck size={10} />
                {redactedCount > 0 ? `Redacted (${redactedCount})` : 'Redacted'}
              </span>
            )}
            <Download size={12} className="text-[var(--at-muted)] shrink-0" />
          </button>
        );
      })}
    </div>
  );
};
