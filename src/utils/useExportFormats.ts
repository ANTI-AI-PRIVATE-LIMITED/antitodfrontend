import { useEffect, useState } from 'react';
import { billingService } from '../../api/services/billingService';
import { isPublicDemo } from './demoMode';

export type ExportKind = 'json' | 'stix';

/** checking: the plan is not known yet (or could not be loaded), so neither run nor upsell. */
export type ExportAccess = 'allowed' | 'locked' | 'checking';

/** formats: undefined = not known yet, null = unrestricted (platform staff, public demo). */
export function exportAccess(formats: string[] | null | undefined, kind: ExportKind): ExportAccess {
  if (formats === undefined) return 'checking';
  return formats === null || formats.includes(kind) ? 'allowed' : 'locked';
}

/**
 * Whether the current plan includes an export format. This only controls the buttons: data already
 * on the page cannot be protected here, so the backend enforces formats on its own routes.
 */
export function useExportAccess(kind: ExportKind): ExportAccess {
  const [formats, setFormats] = useState<string[] | null | undefined>(() => (isPublicDemo() ? null : undefined));

  useEffect(() => {
    if (isPublicDemo()) return;
    let mounted = true;
    const load = () =>
      billingService
        .getUsage()
        .then((usage) => {
          if (!mounted || !usage) return;
          setFormats(usage.platform ? null : (usage.exportFormats ?? []).map((f) => f.toLowerCase()));
        })
        .catch(() => {
          /* stay in checking */
        });
    void load();
    window.addEventListener('plan-changed', load);
    return () => {
      mounted = false;
      window.removeEventListener('plan-changed', load);
    };
  }, [kind]);

  return exportAccess(formats, kind);
}
