import { useEffect, useState } from 'react';
import { Check, Copy, AlertTriangle } from 'lucide-react';

export default function CopyValue({ value }: { value: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const timer = window.setTimeout(() => setState('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [state]);

  const label = state === 'idle' ? 'Copy ' + value : state === 'copied' ? 'Copied' : 'Copy failed';
  const Icon = state === 'idle' ? Copy : state === 'copied' ? Check : AlertTriangle;
  return (
    <button type="button" className="copy-value" data-state={state} title={label} aria-label={label}
      onClick={async event => {
        event.stopPropagation();
        try {
          await navigator.clipboard.writeText(value);
          setState('copied');
        } catch {
          setState('failed');
        }
      }}>
      <Icon size={13} />
      <span className="sr-only" role="status">{state !== 'idle' && label}</span>
    </button>
  );
}
