import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { CAPABILITY_TABS } from './betaContent';
import { EditorialHeading, RevealBlock, SectionEyebrow, SkeletonImage } from './RevealPrimitives';

interface BetaCapabilitiesSectionProps {
  onGetStarted: () => void;
}

/**
 * Interactive 6 + 6 Capability Index modeled directly after ExploreDiscoverySection.tsx:
 * keeps both columns matched in height (eliminating dead vertical whitespace) while
 * organizing all 9 ANTITODE capabilities without 8 identical icon cards.
 */
export const BetaCapabilitiesSection: React.FC<BetaCapabilitiesSectionProps> = ({ onGetStarted }) => {
  const [activeTabId, setActiveTabId] = useState<string>(CAPABILITY_TABS[0].id);
  const current = CAPABILITY_TABS.find((t) => t.id === activeTabId) || CAPABILITY_TABS[0];

  return (
    <section
      id="capabilities"
      className="border-b border-[#E2DFD7] bg-[#EFECE5] py-24 sm:py-32 lg:py-36"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        {/* Header + Interactive Channel Filter Tabs */}
        <div className="flex flex-col justify-between gap-6 border-b border-[#D8D3C6] pb-8 lg:flex-row lg:items-end">
          <div>
            <SectionEyebrow index="05" label="Capabilities Index" />
            <EditorialHeading className="mt-3 text-3xl font-light leading-[1.12] tracking-[-0.025em] text-[#141413] sm:text-5xl">
              Built for detection, investigation, and governance.
            </EditorialHeading>
          </div>

          <div className="flex flex-wrap gap-2 lg:shrink-0 lg:flex-nowrap" role="tablist" aria-label="Capability categories">
            {CAPABILITY_TABS.map((tab) => {
              const isActive = tab.id === current.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTabId(tab.id)}
                  className={`whitespace-nowrap px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.18em] transition-colors ${
                    isActive
                      ? 'bg-[#141413] text-white'
                      : 'border border-[#D8D3C6] bg-white text-[#141413] hover:border-[#D62828]'
                  }`}
                >
                  {tab.tabLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Matched-Height 6 + 6 Asymmetric Discovery Stage */}
        <div className="mt-12 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left Floating Single-Image Spotlight Plate */}
          <RevealBlock className="group flex flex-col justify-between border border-[#DFDCD3] bg-white p-6 sm:p-8 lg:col-span-6">
            <div>
              <div className="at-float-light aspect-[1600/977] overflow-hidden rounded-xl bg-[#0F0E13] ring-1 ring-black/10 transition-transform duration-500 ease-out group-hover:-translate-y-1 motion-reduce:transition-none">
                <SkeletonImage
                  key={current.spotlightImage}
                  src={current.spotlightImage}
                  alt={current.spotlightAlt}
                  className="object-contain object-center transition-transform duration-700 group-hover:scale-[1.02] motion-reduce:transition-none"
                />
              </div>

              <div className="mt-6 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.22em] text-[#B91C1C]">
                <span>{current.eyebrow}</span>
                <span className="text-[#87837A]">{current.spotlightCaption}</span>
              </div>

              <h3 className="mt-2.5 text-2xl font-light tracking-[-0.02em] text-[#141413] sm:text-3xl">
                {current.headline}
              </h3>
              <p className="mt-3 text-sm leading-[1.7] text-[#5E5B53]">{current.summary}</p>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#E2DFD7] pt-5">
              <span className="font-mono text-[11px] text-[#5E5B53]">
                Included across active ANTITODE workspaces
              </span>
              <button
                type="button"
                onClick={onGetStarted}
                className="group inline-flex items-center gap-2 bg-[#141413] px-5 py-3 text-[11px] font-medium uppercase tracking-[0.18em] text-white transition-colors hover:bg-[#B91C1C]"
              >
                <span>Create free workspace</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
              </button>
            </div>
          </RevealBlock>

          {/* Right Companion Structured Modules (balanced vertical stack) */}
          <div className="grid grid-cols-1 gap-4 lg:col-span-6">
            {current.items.map((item) => (
              <div
                key={item.index}
                className="group flex flex-col justify-between border border-[#DFDCD3] border-l-2 border-l-transparent bg-white p-6 transition-all duration-300 hover:border-l-[#D62828] hover:shadow-[0_12px_32px_rgba(18,17,16,0.05)] sm:p-7"
              >
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-[#B91C1C]">
                      Module {item.index}
                    </span>
                    <span className="font-mono text-[10px] tracking-[0.06em] text-[#87837A]">
                      {item.meta}
                    </span>
                  </div>
                  <h4 className="mt-2.5 text-xl font-normal tracking-[-0.015em] text-[#141413]">
                    {item.name}
                  </h4>
                  <p className="mt-2 text-sm leading-[1.68] text-[#5E5B53]">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
