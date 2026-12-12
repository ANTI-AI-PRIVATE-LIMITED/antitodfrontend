import React from 'react';
import { ArrowRight } from 'lucide-react';
import { FREE_PLAN_DAYS } from '../../../src/data/planTiering';
import { HERO_CHAPTERS } from './betaContent';
import { EditorialHeading, RevealBlock, SectionEyebrow, SkeletonImage } from './RevealPrimitives';

interface BetaHeroSectionProps {
  onGetStarted: () => void;
  onExplorePlatform: () => void;
}

export const BetaHeroSection: React.FC<BetaHeroSectionProps> = ({
  onGetStarted,
  onExplorePlatform,
}) => {
  const heroPlate = HERO_CHAPTERS[0];

  return (
    <section
      id="top"
      className="relative flex min-h-[100svh] items-center overflow-hidden border-b border-[#E2DFD7] bg-gradient-to-b from-[#FFFFFF] via-[#FAF9F6] to-[#EFECE5] pt-24 pb-14 lg:pt-28 lg:pb-16"
    >
      {/* Restrained architectural guide hairlines (no cyber grids or glow) */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute inset-x-10 top-24 hidden h-px bg-[#E5E2D9] lg:block" />
        <div className="absolute inset-y-24 left-10 hidden w-px bg-gradient-to-b from-transparent via-[#DFDCD3] to-transparent lg:block" />
      </div>

      {/* Main Split Stage */}
      <div className="relative z-10 mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-12 lg:px-12">
        {/* Left: Restrained Editorial Copy + Primary Actions */}
        <div className="lg:col-span-5 lg:pr-4">
          <RevealBlock immediate>
            <SectionEyebrow label="ANTITODE Public Beta" />
          </RevealBlock>

          <EditorialHeading
            as="h1"
            immediate
            delay={0.08}
            className="mt-5 text-[42px] font-light leading-[1.08] tracking-[-0.03em] text-[#141413] sm:text-[54px] lg:text-[62px] xl:text-[68px]"
          >
            See who&rsquo;s{' '}
            <span className="font-normal text-[#B91C1C]">actually</span>
            <br />
            attacking you.
          </EditorialHeading>

          <RevealBlock immediate delay={0.16}>
            <p className="mt-6 max-w-md text-[15px] leading-[1.7] text-[#5E5B53] sm:text-base">
              Capture real attacker behaviour, enrich security events and turn honeypot telemetry
              into actionable threat intelligence.
            </p>
          </RevealBlock>

          <RevealBlock immediate delay={0.22}>
            <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
              <button
                type="button"
                onClick={onGetStarted}
                className="group inline-flex items-center gap-3 bg-[#141413] px-7 py-4 text-[12px] font-medium uppercase tracking-[0.16em] text-white transition-colors duration-200 hover:bg-[#B91C1C]"
              >
                <span>Create your free account</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={onExplorePlatform}
                className="border-b border-[#141413]/45 pb-1 text-[12px] font-medium uppercase tracking-[0.16em] text-[#141413] transition-colors hover:border-[#B91C1C] hover:text-[#B91C1C]"
              >
                Explore the platform
              </button>
            </div>

            <p className="mt-6 font-mono text-[11px] text-[#5E5B53]">
              No credit card required · 1 honeypot free for {FREE_PLAN_DAYS} days · CSV export included
            </p>
          </RevealBlock>
        </div>

        {/* Right: Floating Single-Image Product Showcase directly above canvas */}
        <div className="lg:col-span-7">
          <figure className="group m-0">
            <div className="at-float-light relative aspect-[1600/934] w-full overflow-hidden rounded-xl bg-[#0F0E13] ring-1 ring-black/12 transition-transform duration-500 ease-out group-hover:-translate-y-1.5 motion-reduce:transition-none">
              <SkeletonImage
                src={heroPlate.image}
                alt={heroPlate.alt}
                eager
                className="object-contain object-center"
              />
            </div>
            <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#5E5B53]">
              <span>{heroPlate.caption}</span>
              <span className="text-[#87837A]">{heroPlate.rightCaption}</span>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
};
