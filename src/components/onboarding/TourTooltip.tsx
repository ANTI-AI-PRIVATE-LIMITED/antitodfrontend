import type { ReactNode, HTMLAttributes, ButtonHTMLAttributes } from 'react';

interface TourTooltipProps {
  continuous: boolean;
  index: number;
  size: number;
  isLastStep: boolean;
  step: { title?: ReactNode; content?: ReactNode };
  backProps: ButtonHTMLAttributes<HTMLButtonElement>;
  closeProps: ButtonHTMLAttributes<HTMLButtonElement>;
  primaryProps: ButtonHTMLAttributes<HTMLButtonElement>;
  skipProps: ButtonHTMLAttributes<HTMLButtonElement>;
  tooltipProps: HTMLAttributes<HTMLDivElement>;
}

export default function TourTooltip({
  continuous,
  index,
  size,
  isLastStep,
  step,
  backProps,
  closeProps,
  primaryProps,
  skipProps,
  tooltipProps,
}: TourTooltipProps) {
  return (
    <div
      {...tooltipProps}
      className="at-tour-card relative w-[340px] max-w-[calc(100vw-24px)] rounded-2xl border border-white/10 bg-[#0c0c0d]/95 p-5 shadow-[0_20px_60px_-12px_rgba(239,68,68,0.3),0_12px_40px_-12px_rgba(0,0,0,0.65)] backdrop-blur-xl"
    >
      <button
        {...closeProps}
        aria-label="Close"
        className="absolute right-3 top-3 rounded-md p-1 text-neutral-500 transition-colors hover:text-neutral-200"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
        </svg>
      </button>

      <div className="mb-3.5 flex items-center gap-1.5">
        {Array.from({ length: size }).map((_, i) => (
          <span
            key={i}
            className={`h-1 rounded-full transition-all duration-300 ${
              i === index ? 'w-5 bg-accent' : i < index ? 'w-1.5 bg-accent/50' : 'w-1.5 bg-white/10'
            }`}
          />
        ))}
      </div>

      {step.title ? <h3 className="mb-1.5 text-[15px] font-semibold text-white">{step.title}</h3> : null}
      {step.content ? (
        <p className="mb-5 text-[13px] leading-relaxed text-neutral-400">{step.content}</p>
      ) : null}

      <div className="flex items-center justify-between gap-3">
        <button
          {...skipProps}
          className="font-mono text-[11px] uppercase tracking-wide text-neutral-500 transition-colors hover:text-neutral-300"
        >
          Skip tour
        </button>
        <div className="flex items-center gap-2">
          {index > 0 ? (
            <button
              {...backProps}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-neutral-400 transition-colors hover:text-white"
            >
              Back
            </button>
          ) : null}
          <button
            {...primaryProps}
            className="at-tour-pulse-btn rounded-lg bg-accent px-4 py-1.5 text-xs font-semibold text-white transition-transform hover:scale-[1.03] active:scale-[0.97]"
          >
            {isLastStep ? 'Finish' : continuous ? 'Next' : 'Got it'}
          </button>
        </div>
      </div>
    </div>
  );
}
