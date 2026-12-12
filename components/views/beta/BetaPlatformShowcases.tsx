import React, { useState } from 'react';
import { ArrowRight, Check, Copy } from 'lucide-react';
import { SHIPPER_SNIPPET, SHOWCASE_ITEMS } from './betaContent';
import {
  EditorialHeading,
  HairlineDivider,
  RevealBlock,
  SectionEyebrow,
  StudioFrame,
} from './RevealPrimitives';

interface BetaPlatformShowcasesProps {
  onGetStarted: () => void;
}

export const BetaPlatformShowcases: React.FC<BetaPlatformShowcasesProps> = ({ onGetStarted }) => {
  const [copied, setCopied] = useState(false);

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard?.writeText(SHIPPER_SNIPPET);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  const { threatIntelligence, socWall, iocIntelligence, infrastructureShipper } = SHOWCASE_ITEMS;

  return (
    <>
      {/* 01 — Editorial Principle Split (Pure White Band — matches BrandIntroSection) */}
      <section className="border-b border-[#E2DFD7] bg-white py-24 sm:py-32 lg:py-40">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-center gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-16 lg:px-12">
          <div className="lg:col-span-6">
            <StudioFrame
              parallax
              src="/media/beta/v2/telemetry-timeline.webp"
              alt="ANTITODE Command Center threat posture bar and 24-hour telemetry volume severity breakdown"
              leftCaption="Command Center · Security posture & 24h severity timeline"
              rightCaption="Sample telemetry · 25 hosts"
              aspectClass="aspect-[1600/872]"
            />
          </div>

          <div className="lg:col-span-6 lg:pl-6">
            <RevealBlock>
              <SectionEyebrow index="01" label="The Architecture" />
            </RevealBlock>

            <EditorialHeading className="mt-4 text-3xl font-light leading-[1.12] tracking-[-0.025em] text-[#141413] sm:text-5xl lg:text-[52px]">
              Decoy visibility with zero production risk.
            </EditorialHeading>

            <div className="mt-8 h-[1.5px] w-20 bg-[#D62828]" aria-hidden="true" />

            <RevealBlock delay={0.1}>
              <p className="mt-8 text-base leading-[1.7] text-[#141413] sm:text-lg">
                A honeypot behaves like an exposed system — an SSH login, web target, or database
                port — deliberately isolated from your real workloads. Automated scanners and threat
                actors interact with the decoy directly while telemetry streams out of band.
              </p>
              <p className="mt-5 text-sm leading-[1.7] text-[#5E5B53] sm:text-base">
                ANTITODE collects that feed via scoped HTTPS log shippers, correlates attacker IPs
                with external reputation intelligence, and presents scored incidents inside a clear
                operational timeline.
              </p>
            </RevealBlock>

            <RevealBlock delay={0.18} className="mt-10 border-t border-[#E2DFD7] pt-7">
              <div className="grid grid-cols-3 gap-5 font-mono text-[11px]">
                <div>
                  <span className="block uppercase tracking-[0.16em] text-[#87837A]">Sensors</span>
                  <span className="mt-1.5 block font-medium text-[#141413]">Cowrie · Dionaea</span>
                </div>
                <div>
                  <span className="block uppercase tracking-[0.16em] text-[#87837A]">Enrichment</span>
                  <span className="mt-1.5 block font-medium text-[#141413]">GeoIP · AbuseIPDB · OTX</span>
                </div>
                <div>
                  <span className="block uppercase tracking-[0.16em] text-[#87837A]">Boundary</span>
                  <span className="mt-1.5 block font-medium text-[#141413]">Isolated decoy hosts</span>
                </div>
              </div>
            </RevealBlock>
          </div>
        </div>
      </section>

      {/* 02 — Asymmetric Obsidian Exhibition (Dark Contrast Band — matches SignatureCollectionsSection) */}
      <section id="platform" className="border-b border-white/10 bg-[#121110] py-24 text-white sm:py-32 lg:py-36">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
          <div className="flex flex-col justify-between gap-6 border-b border-white/15 pb-8 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <SectionEyebrow index="02" label="Inside the Platform" dark />
              <EditorialHeading className="mt-3 text-3xl font-light leading-[1.12] tracking-[-0.025em] text-white sm:text-5xl lg:text-[54px]">
                Real interfaces, captured directly from the workspace.
              </EditorialHeading>
            </div>
            <button
              type="button"
              onClick={onGetStarted}
              className="group inline-flex items-center gap-2 self-start border-b border-[#D62828] pb-1 font-mono text-[11px] uppercase tracking-[0.2em] text-white/90 transition-colors hover:text-white md:self-auto"
            >
              Start free workspace
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
            </button>
          </div>

          {/* Staggered 7 / 5 Architectural Pair */}
          <div className="mt-14 grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-12">
            <article className="lg:col-span-7">
              <StudioFrame
                frameSurface="dark"
                parallax
                src={threatIntelligence.image}
                alt={threatIntelligence.alt}
                leftCaption={threatIntelligence.leftCaption}
                rightCaption={threatIntelligence.rightCaption}
                aspectClass="aspect-[1600/977]"
              />
              <RevealBlock className="mt-6 border-t border-white/15 pt-5">
                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#E5484D]">
                  {threatIntelligence.eyebrow}
                </span>
                <h3 className="mt-2 text-2xl font-light tracking-[-0.015em] text-white sm:text-[30px]">
                  {threatIntelligence.title}
                </h3>
                <p className="mt-3 max-w-xl text-sm leading-[1.7] text-white/70">
                  {threatIntelligence.copy}
                </p>
                <p className="mt-2 font-mono text-[11px] text-white/45">{threatIntelligence.detail}</p>
              </RevealBlock>
            </article>

            <article className="lg:col-span-5 lg:mt-24">
              <StudioFrame
                frameSurface="dark"
                src={socWall.image}
                alt={socWall.alt}
                leftCaption={socWall.leftCaption}
                rightCaption={socWall.rightCaption}
                aspectClass="aspect-[1600/977]"
              />
              <RevealBlock className="mt-6 border-t border-white/15 pt-5">
                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#E5484D]">
                  {socWall.eyebrow}
                </span>
                <h3 className="mt-2 text-2xl font-light tracking-[-0.015em] text-white sm:text-[30px]">
                  {socWall.title}
                </h3>
                <p className="mt-3 text-sm leading-[1.7] text-white/70">
                  {socWall.copy}
                </p>
                <p className="mt-2 font-mono text-[11px] text-white/45">{socWall.detail}</p>
              </RevealBlock>
            </article>
          </div>
        </div>
      </section>

      {/* C & D — Warm Off-White Exhibition (Staggered Split Band — matches Bestsellers/Craft balance) */}
      <section className="border-b border-[#E2DFD7] bg-[#F7F6F2] py-24 sm:py-32 lg:py-36">
        <div className="mx-auto max-w-[1440px] space-y-24 px-5 sm:px-8 lg:space-y-32 lg:px-12">
          {/* C. IOC Intelligence — 5 / 7 split */}
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
            <div className="lg:col-span-5">
              <RevealBlock>
                <SectionEyebrow index="C" label="IOC Intelligence" />
                <EditorialHeading className="mt-4 text-3xl font-light leading-[1.14] tracking-[-0.02em] text-[#141413] sm:text-4xl lg:text-[42px]">
                  {iocIntelligence.title}
                </EditorialHeading>
                <p className="mt-5 text-[15px] leading-[1.7] text-[#5E5B53]">
                  {iocIntelligence.copy}
                </p>
                <p className="mt-3 font-mono text-[11px] text-[#87837A]">{iocIntelligence.detail}</p>
              </RevealBlock>
            </div>

            <div className="lg:col-span-7">
              <StudioFrame
                frameSurface="white"
                parallax
                src={iocIntelligence.image}
                alt={iocIntelligence.alt}
                leftCaption={iocIntelligence.leftCaption}
                rightCaption={iocIntelligence.rightCaption}
                aspectClass="aspect-[1600/977]"
              />
            </div>
          </div>

          <HairlineDivider />

          {/* D. Infrastructure & Log Shipper — tightly cropped shipper table + installer spec */}
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
            <div className="order-2 lg:order-1 lg:col-span-7">
              <StudioFrame
                frameSurface="white"
                src={infrastructureShipper.image}
                alt={infrastructureShipper.alt}
                leftCaption={infrastructureShipper.leftCaption}
                rightCaption={infrastructureShipper.rightCaption}
                aspectClass="aspect-[1600/450]"
              />
            </div>

            <div className="order-1 lg:order-2 lg:col-span-5">
              <RevealBlock>
                <SectionEyebrow index="D" label="Infrastructure & Log Shipper" />
                <EditorialHeading className="mt-4 text-3xl font-light leading-[1.14] tracking-[-0.02em] text-[#141413] sm:text-4xl lg:text-[42px]">
                  {infrastructureShipper.title}
                </EditorialHeading>
                <p className="mt-5 text-[15px] leading-[1.7] text-[#5E5B53]">
                  {infrastructureShipper.copy}
                </p>

                <div className="mt-6 border border-[#DFDCD3] bg-[#141413] p-4 text-neutral-200">
                  <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-400">
                      Shipper registration workflow
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySnippet}
                      aria-label="Copy shipper workflow snippet"
                      className="inline-flex items-center gap-1.5 font-mono text-[10px] text-neutral-300 transition-colors hover:text-white"
                    >
                      {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre className="overflow-x-auto font-mono text-[11px] leading-[1.6] text-neutral-300">
                    <code>{SHIPPER_SNIPPET}</code>
                  </pre>
                </div>
              </RevealBlock>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
