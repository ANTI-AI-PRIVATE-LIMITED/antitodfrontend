import { useEffect, useState } from 'react';
import { billingService } from '../../api/services/billingService';
import { isPublicDemo } from './demoMode';

export type ExportKind = 'json' | 'stix';

/**
 * Which export formats the current plan includes. Platform staff and the public demo get all.
 * Stays locked until the plan is known. This only controls the buttons: data already on the
 * page cannot be protected here, so the backend enforces formats on its own routes.
 */
export function useExportFormats(): { canExport: (kind: ExportKind) => boolean; lockedTitle: string } {
  // null means unrestricted.
  const [formats, setFormats] = useState<string[] | null>(() => (isPublicDemo() ? null : []));

  useEffect(() => {
    if (isPublicDemo()) return;
    let mounted = true;
    billingService
      .getUsage()
      .then((usage) => {
        if (!mounted || !usage) return;
        setFormats(usage.platform ? null : (usage.exportFormats ?? []).map((f) => f.toLowerCase()));
      })
      .catch(() => {
        /* stay locked */
      });
    return () => {
      mounted = false;
    };
  }, []);

  return {
    canExport: (kind) => formats === null || formats.includes(kind),
    lockedTitle: 'Not included in your plan. Upgrade to Pro.',
  };
}
