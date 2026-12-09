import type { ReactNode } from 'react';
import { Download, Lock } from 'lucide-react';
import { useExportAccess, type ExportKind } from '../../utils/useExportFormats';

interface PlanExportButtonProps {
  kind: ExportKind;
  onExport: () => void;
  className: string;
  children: ReactNode;
  /** Set when there is nothing to export; shown as the tooltip. */
  emptyMessage?: string;
  title?: string;
  iconSize?: number;
  /** Icon to show when the export is available. */
  icon?: ReactNode;
}

/** An export button that opens the upgrade modal when the plan does not include the format. */
export default function PlanExportButton({
  kind,
  onExport,
  className,
  children,
  emptyMessage,
  title,
  iconSize = 13,
  icon,
}: PlanExportButtonProps) {
  const access = useExportAccess(kind);
  const locked = access === 'locked';
  const lockedMessage = `${kind.toUpperCase()} export is not included in your plan. Upgrade to Pro.`;

  const handleClick = () => {
    if (!locked) {
      onExport();
      return;
    }
    window.dispatchEvent(
      new CustomEvent('plan-feature-unavailable', {
        detail: { code: 'PLAN_FEATURE_UNAVAILABLE', feature: `export.${kind}`, message: lockedMessage },
      }),
    );
  };

  return (
    <button
      type="button"
      className={className}
      onClick={handleClick}
      // A locked button stays clickable, even with nothing to export: the plan is the bigger blocker.
      disabled={access === 'checking' || (access === 'allowed' && Boolean(emptyMessage))}
      title={locked ? lockedMessage : (emptyMessage ?? title)}
      aria-haspopup={locked ? 'dialog' : undefined}
    >
      {locked ? <Lock size={iconSize} aria-hidden="true" /> : (icon ?? <Download size={iconSize} />)}
      {children}
    </button>
  );
}
