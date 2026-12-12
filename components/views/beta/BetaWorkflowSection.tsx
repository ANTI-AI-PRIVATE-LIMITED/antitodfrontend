import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { WORKFLOW_STEPS } from './betaContent';
import { EditorialHeading, prefersReducedMotion, SectionEyebrow, SkeletonImage } from './RevealPrimitives';

gsap.registerPlugin(ScrollTrigger);

/**
 * Scroll-scrubbed 5-stage horizontal filmstrip modeled directly after
 * CraftsmanshipSection.tsx: desktop pins a balanced 100svh viewport across lg:h-[265vh]
 * while scrubbing the horizontal plate rail, red timeline progress bar, and floating
 * zoomed detail card. Falls back cleanly to a stacked vertical view on mobile/reduced motion.
 */
export const BetaWorkflowSection: React.FC = () => {
  const wrapperRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const stage = stageRef.current;
    const rail = railRef.current;
    const bar = progressBarRef.current;

    if (!wrapper || !stage || !rail || prefersReducedMotion()) return;
    if (!window.matchMedia('(min-width: 1024px)').matches) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: wrapper,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.85,
          pin: stage,
          anticipatePin: 1,
          onUpdate: (self) => {
            const idx = Math.min(
              WORKFLOW_STEPS.length - 1,
              Math.floor(self.progress * WORKFLOW_STEPS.length * 0.999),
            );
            setActiveIndex(idx);
          },
        },
      });

      // Slide cleanly across all 5 plates (0% -> -80% of w-[500%])
      tl.to(
        rail,
        {
          xPercent: -80,
          ease: 'none',
          duration: 1,
        },
        0,
      );

      if (bar) {
        tl.fromTo(
          bar,
          { scaleY: 0 },
          { scaleY: 1, ease: 'none', duration: 1 },
          0,
        );
      }

      scrollTriggerRef.current = tl.scrollTrigger || null;
    }, wrapperRef);

    return () => {
      scrollTriggerRef.current = null;
      ctx.revert();
    };
  }, []);

  const handleSelectStep = (idx: number) => {
    setActiveIndex(idx);
    const st = scrollTriggerRef.current;
    if (st && window.innerWidth >= 1024 && !prefersReducedMotion()) {
      const progress = idx / (WORKFLOW_STEPS.length - 1);
      const targetY = st.start + (st.end - st.start) * progress;
      window.scrollTo({ top: targetY, behavior: 'smooth' });
      return;
    }
    const rail = railRef.current;
    if (rail && window.innerWidth >= 1024 && !prefersReducedMotion()) {
      gsap.to(rail, {
        xPercent: -idx * 20,
        duration: 0.75,
        ease: 'power3.out',
      });
    }
  };

  const current = WORKFLOW_STEPS[activeIndex] || WORKFLOW_STEPS[0];

  return (
    <section
      id="workflow"
      ref={wrapperRef}
      className="border-b border-[#E2DFD7] bg-white text-[#141413] lg:h-[265vh]"
    >
      <div
        ref={stageRef}
        className="mx-auto flex max-w-[1440px] flex-col justify-center px-5 py-20 sm:px-8 lg:h-[100svh] lg:px-12 lg:py-24"
      >
        <div className="flex flex-col justify-between gap-4 border-b border-[#E2DFD7] pb-6 md:flex-row md:items-end">
          <div>
            <SectionEyebrow index="04" label="How ANTITODE Works" />
            <EditorialHeading className="mt-3 text-3xl font-light leading-[1.12] tracking-[-0.025em] text-[#141413] sm:text-5xl">
              Five stages from setup to export.
            </EditorialHeading>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#5E5B53]">
            Stage {current.step} / 0{WORKFLOW_STEPS.length} · {current.label}
          </span>
        </div>

        {/* Desktop Split: Synchronized Timeline Rail + 5-Plate Gliding Filmstrip */}
        <div className="mt-10 hidden grid-cols-12 items-center gap-12 lg:grid">
          <div className="relative col-span-5 pl-6">
            <div className="absolute bottom-2 left-0 top-2 w-[2px] bg-[#E2DFD7]" aria-hidden="true">
              <div
                ref={progressBarRef}
                className="h-full w-full origin-top bg-[#D62828]"
                style={{ transform: `scaleY(${(activeIndex + 1) / WORKFLOW_STEPS.length})` }}
              />
            </div>

            <div className="space-y-4">
              {WORKFLOW_STEPS.map((item, idx) => {
                const active = idx === activeIndex;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => handleSelectStep(idx)}
                    aria-current={active ? 'step' : undefined}
                    className={`block w-full border-b border-[#ECEAE4] pb-3.5 text-left transition-opacity duration-300 last:border-b-0 ${
                      active ? 'opacity-100' : 'opacity-45 hover:opacity-80'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-[#B91C1C]">
                        {item.step} — {item.label}
                      </span>
                      {active && <span className="h-1.5 w-1.5 bg-[#D62828]" aria-hidden="true" />}
                    </div>
                    <h3 className="mt-1 text-lg font-medium tracking-[-0.01em] text-[#141413] xl:text-xl">
                      {item.title}
                    </h3>
                    <p
                      className={`mt-1 text-xs leading-relaxed text-[#5E5B53] transition-all duration-300 ${
                        active ? 'max-h-24 opacity-100' : 'line-clamp-1 max-h-5 opacity-80'
                      }`}
                    >
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: 500% Floating Filmstrip Track */}
          <div className="relative col-span-7">
            <div className="at-float-light relative aspect-[1600/977] overflow-hidden rounded-xl bg-[#0F0E13] ring-1 ring-black/10">
              <div ref={railRef} className="flex h-full w-[500%] will-change-transform">
                {WORKFLOW_STEPS.map((item) => (
                  <div
                    key={item.step}
                    className="relative h-full w-1/5 shrink-0 overflow-hidden border-r-4 border-white bg-[#0F0E13] last:border-r-0"
                  >
                    <SkeletonImage
                      src={item.image}
                      alt={item.alt}
                      className="object-contain object-center"
                    />
                    <div className="pointer-events-none absolute right-5 top-4 border border-white/15 bg-[#121110]/85 px-3 py-1.5 text-right backdrop-blur-sm">
                      <span className="block font-mono text-[9px] uppercase tracking-[0.26em] text-[#E5484D]">
                        Stage {item.step} / 05
                      </span>
                      <span className="text-xs font-medium text-white">{item.label}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between font-mono text-[11px] text-[#5E5B53]">
              <span>{current.plateNote}</span>
              <span className="text-[#87837A]">{current.detail}</span>
            </div>
          </div>
        </div>

        {/* Tablet & Mobile Accessible Vertical Stack */}
        <div className="mt-10 space-y-10 lg:hidden">
          {WORKFLOW_STEPS.map((item) => (
            <div key={item.step} className="border-b border-[#E2DFD7] pb-8 last:border-b-0">
              <div className="at-float-light aspect-[1600/977] overflow-hidden rounded-xl bg-[#0F0E13] ring-1 ring-black/10">
                <SkeletonImage
                  src={item.image}
                  alt={item.alt}
                  className="object-contain object-center"
                />
              </div>
              <span className="mt-4 block font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#B91C1C]">
                {item.step} — {item.label}
              </span>
              <h3 className="mt-1 text-xl font-medium text-[#141413]">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#5E5B53]">{item.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
