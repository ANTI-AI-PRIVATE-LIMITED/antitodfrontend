import { useEffect, useRef, useState, type ReactNode } from 'react';

interface RecordInspectorProps {
  label: string;
  open?: boolean;
  onDismiss: () => void;
  children: ReactNode;
}

// Keep desktop inspectors alongside the list. On narrow screens, use a
// native dialog for focus containment, Escape and return to the opener.
export default function RecordInspector({ label, open = true, onDismiss, children }: RecordInspectorProps) {
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 1023px)').matches);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)');
    const sync = () => setCompact(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  useEffect(() => {
    const panel = dialog.current;
    if (!panel || !compact || !open) return;
    panel.showModal();
    return () => panel.close();
  }, [compact, open]);

  if (!compact) return <>{children}</>;
  if (!open) return null;
  return (
    <dialog ref={dialog} className="record-inspector" aria-label={label}
      onCancel={event => { event.preventDefault(); onDismiss(); }}>
      <button type="button" className="record-return" onClick={onDismiss}>← Back to results</button>
      {children}
    </dialog>
  );
}
