import React, { useState } from 'react';
import { ArrowRight, Check, Minus, Plus } from 'lucide-react';
import { FREE_PLAN_DAYS } from '../../../src/data/planTiering';
import { LEGAL_PAGES } from '../LegalView';
import { FAQ_ITEMS, PRICING_ROWS } from './betaContent';
import { EditorialHeading, RevealBlock, SectionEyebrow, StudioFrame } from './RevealPrimitives';

interface BetaPricingFaqFooterProps {
  onGetStarted: (plan?: 'free' | 'basic') => void;
  onNavigateToLogin: () => void;
}

export const BetaPricingFaqFooter: React.FC<BetaPricingFaqFooterProps> = ({
  onGetStarted,
  onNavigateToLogin,
}) => {
  const [openFaq, setOpenFaq] = useState<number>(0);

  const handlePlanAction = (actionType: (typeof PRICING_ROWS)[number]['actionType']) => {
    if (actionType === 'signup-basic') {
      onGetStarted('basic');
      return;
    }
    if (actionType === 'contact') {
      window.location.href = '/contact';
      return;
    }
    onGetStarted('free');
  };

  return (
    <>
      {/* 06 — Architectural Plans & Quotas Band (Contrast spotlight on Pro) */}
      <section id="pricing" className="border-b border-[#E2DFD7] bg-white py-24 sm:py-32 lg:py-36">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
          <div className="flex flex-col justify-between gap-6 border-b border-[#E2DFD7] pb-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <SectionEyebrow index="06" label="Plans & Quotas" />
              <EditorialHeading className="mt-3 text-3xl font-light leading-[1.12] tracking-[-0.025em] text-[#141413] sm:text-5xl">
                Transparent quotas from beta trial to enterprise fleet.
              </EditorialHeading>
            </div>
            <p className="max-w-sm text-sm leading-[1.68] text-[#5E5B53]">
              No credit card required for Free ({FREE_PLAN_DAYS} days). Paid tiers scale honeypot
              capacity, log retention, and automated exports cleanly.
            </p>
          </div>

          <RevealBlock className="mt-14">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
              {PRICING_ROWS.map((row) => {
                const { tier } = row;
                const isPopular = Boolean(tier.popular);
                return (
                  <div
                    key={tier.id}
                    className={`relative flex flex-col justify-between border p-7 transition-colors duration-300 ${
                      isPopular
                        ? 'border-[#121110] bg-[#121110] text-white shadow-[0_24px_48px_rgba(18,17,16,0.12)]'
                        : 'border-[#DFDCD3] bg-[#F7F6F2]/75 text-[#141413] hover:border-[#141413]/45'
                    }`}
                  >
                    {isPopular && (
                      <div className="absolute inset-x-0 top-0 h-[2px] bg-[#D62828]" aria-hidden="true" />
                    )}

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-medium tracking-[-0.01em]">{tier.name}</h3>
                        <span
                          className={`font-mono text-[10px] uppercase tracking-[0.2em] ${
                            isPopular ? 'text-[#E5484D]' : 'text-[#87837A]'
                          }`}
                        >
                          {tier.badge}
                        </span>
                      </div>

                      <div className="mt-5 text-[30px] font-light leading-none tracking-[-0.025em]">
                        {tier.billingPeriod}
                      </div>

                      <p
                        className={`mt-4 min-h-[46px] text-[13px] leading-[1.6] ${
                          isPopular ? 'text-white/70' : 'text-[#5E5B53]'
                        }`}
                      >
                        {tier.description}
                      </p>

                      {/* Quota Specs */}
                      <dl
                        className={`mt-6 space-y-2.5 border-y py-4 text-[12px] ${
                          isPopular ? 'border-white/15' : 'border-[#E2DFD7]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <dt className={isPopular ? 'text-white/55' : 'text-[#5E5B53]'}>Honeypots</dt>
                          <dd className="font-mono font-medium">{row.honeypotsLabel}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className={isPopular ? 'text-white/55' : 'text-[#5E5B53]'}>Team seats</dt>
                          <dd className="font-mono font-medium">{row.seatsLabel}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className={isPopular ? 'text-white/55' : 'text-[#5E5B53]'}>Events / mo</dt>
                          <dd className="font-mono font-medium">{row.eventsLabel}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className={isPopular ? 'text-white/55' : 'text-[#5E5B53]'}>Log retention</dt>
                          <dd className="font-mono font-medium">{row.retentionLabel}</dd>
                        </div>
                        <div className="flex items-start justify-between gap-2">
                          <dt className={`shrink-0 ${isPopular ? 'text-white/55' : 'text-[#5E5B53]'}`}>
                            Exports
                          </dt>
                          <dd className="text-right font-mono font-medium">{row.exportsLabel}</dd>
                        </div>
                      </dl>

                      {/* Features */}
                      <ul className="mt-5 space-y-2.5">
                        {tier.features.map((feature) => (
                          <li
                            key={feature}
                            className={`flex items-start gap-2.5 text-[13px] leading-[1.5] ${
                              isPopular ? 'text-white/80' : 'text-[#5E5B53]'
                            }`}
                          >
                            <Check
                              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                                isPopular ? 'text-[#E5484D]' : 'text-[#B91C1C]'
                              }`}
                              aria-hidden="true"
                            />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-8 pt-2">
                      <button
                        type="button"
                        onClick={() => handlePlanAction(row.actionType)}
                        className={`group inline-flex w-full items-center justify-center gap-2 px-4 py-3.5 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors duration-200 ${
                          isPopular
                            ? 'bg-white text-[#141413] hover:bg-[#D62828] hover:text-white'
                            : 'border border-[#141413]/30 bg-white text-[#141413] hover:border-[#141413] hover:bg-[#141413] hover:text-white'
                        }`}
                      >
                        <span>{row.ctaLabel}</span>
                        <ArrowRight
                          className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </RevealBlock>
        </div>
      </section>

      {/* 07 — Clean Accordion FAQ + Visual Anchor (modeled after TrustSection.tsx) */}
      <section id="faq" className="border-b border-[#E2DFD7] bg-[#F7F6F2] py-24 sm:py-32">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-start gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-16 lg:px-12">
          <div className="lg:col-span-5">
            <RevealBlock>
              <SectionEyebrow index="07" label="Questions" />
              <EditorialHeading className="mt-3 text-3xl font-light leading-[1.12] tracking-[-0.025em] text-[#141413] sm:text-5xl">
                Before you deploy.
              </EditorialHeading>
              <p className="mt-4 text-sm leading-[1.7] text-[#5E5B53]">
                Clear facts covering decoy isolation, trial quotas, billing behavior, and export
                formats directly matching platform configuration.
              </p>
              <a
                href="/contact"
                className="mt-5 inline-flex border-b border-[#141413]/40 pb-1 font-mono text-[11px] uppercase tracking-[0.18em] text-[#141413] transition-colors hover:border-[#B91C1C] hover:text-[#B91C1C]"
              >
                Reach support directly
              </a>
            </RevealBlock>

            <div className="mt-8">
              <StudioFrame
                frameSurface="white"
                src="/media/beta/v2/hero-command-center.webp"
                alt="ANTITODE Command Center overview showing plan entitlements and monitored hosts"
                leftCaption="ANTITODE Workspace · Plan entitlements & host status"
                rightCaption="Live quota enforcement"
                aspectClass="aspect-[1600/934]"
              />
            </div>
          </div>

          <div className="divide-y divide-[#DDD9CE] border-y border-[#DDD9CE] lg:col-span-7 lg:self-center">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              const panelId = `beta-faq-panel-${idx}`;
              const btnId = `beta-faq-btn-${idx}`;
              return (
                <div key={item.q} className="py-5">
                  <button
                    id={btnId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="flex w-full items-center justify-between gap-6 text-left"
                  >
                    <div>
                      <span className="block font-mono text-[10px] uppercase tracking-[0.22em] text-[#B91C1C]">
                        {item.tag}
                      </span>
                      <span className="mt-1.5 block text-lg font-normal tracking-[-0.01em] text-[#141413] sm:text-xl">
                        {item.q}
                      </span>
                    </div>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#D8D3C6] bg-white text-[#141413]">
                      {isOpen ? (
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={btnId}
                    data-open={isOpen}
                    className="at-accordion-body"
                  >
                    <div className="at-accordion-inner">
                      <p className="pt-3 pr-10 text-sm leading-[1.7] text-[#5E5B53]">{item.a}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final Pre-Footer Callout (White Band) */}
      <section className="bg-white py-20 sm:py-28">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-8 px-5 sm:px-8 lg:flex-row lg:items-center lg:px-12">
          <div className="max-w-xl">
            <SectionEyebrow label="Ready in minutes" />
            <EditorialHeading className="mt-3 text-3xl font-light leading-[1.12] tracking-[-0.025em] text-[#141413] sm:text-5xl">
              Deploy a decoy and watch real telemetry arrive.
            </EditorialHeading>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => onGetStarted('free')}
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
              onClick={onNavigateToLogin}
              className="border border-[#E2DFD7] px-7 py-4 text-[12px] font-medium uppercase tracking-[0.16em] text-[#141413] transition-colors hover:border-[#141413]"
            >
              Sign in
            </button>
          </div>
        </div>
      </section>

      {/* Complete Editorial Footer (Obsidian Anchor Band) */}
      <footer className="border-t border-white/10 bg-[#121110] text-white">
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12 lg:py-24">
          <div className="grid grid-cols-1 gap-12 border-b border-white/12 pb-14 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-3">
                <img src="/logo-mark.png" alt="" width={28} height={28} className="h-7 w-7 object-contain" />
                <span className="text-lg font-medium tracking-[0.22em] text-white">ANTITODE</span>
              </div>
              <p className="mt-5 max-w-md text-sm leading-[1.7] text-white/65">
                Cybersecurity operations, honeypot telemetry, threat intelligence enrichment, and
                indicator export platform by ANTI AI Private Limited.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-6 font-mono text-[11px] text-white/75">
                <a
                  href="mailto:support@antiai.ltd"
                  className="border-b border-white/30 pb-0.5 transition-colors hover:border-[#D62828] hover:text-white"
                >
                  support@antiai.ltd
                </a>
                <a
                  href="mailto:dev@antiai.ltd"
                  className="border-b border-white/30 pb-0.5 transition-colors hover:border-[#D62828] hover:text-white"
                >
                  Security: dev@antiai.ltd
                </a>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
              <div>
                <h3 className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#E5484D]">
                  Platform
                </h3>
                <ul className="mt-5 space-y-3 text-sm text-white/80">
                  <li>
                    <a href="#platform" className="transition-colors hover:text-white">
                      Telemetry Showcases
                    </a>
                  </li>
                  <li>
                    <a href="#workflow" className="transition-colors hover:text-white">
                      How It Works
                    </a>
                  </li>
                  <li>
                    <a href="#capabilities" className="transition-colors hover:text-white">
                      Capabilities
                    </a>
                  </li>
                  <li>
                    <a href="#pricing" className="transition-colors hover:text-white">
                      Plans &amp; Quotas
                    </a>
                  </li>
                  <li>
                    <a href="#faq" className="transition-colors hover:text-white">
                      Questions
                    </a>
                  </li>
                  <li>
                    <a href="/research" className="transition-colors hover:text-white">
                      Threat Research
                    </a>
                  </li>
                </ul>
              </div>

              <div>
                <h3 className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#E5484D]">
                  Legal
                </h3>
                <ul className="mt-5 space-y-3 text-sm text-white/80">
                  {Object.entries(LEGAL_PAGES).map(([href, meta]) => (
                    <li key={href}>
                      <a href={href} className="transition-colors hover:text-white">
                        {meta.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="col-span-2 sm:col-span-1">
                <h3 className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#E5484D]">
                  Contact
                </h3>
                <div className="mt-5 space-y-2.5 text-xs leading-[1.7] text-white/65">
                  <p className="text-white/90">ANTI AI Private Limited</p>
                  <p>73, Rose Villa, Rajendra Nagar, Bharatpur, Rajasthan 321001, India</p>
                  <p>+91 91166 65513</p>
                  <p>10:00 AM – 7:00 PM IST</p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-start justify-between gap-4 pt-8 font-mono text-[11px] text-white/50 sm:flex-row sm:items-center">
            <span>© {new Date().getFullYear()} ANTI AI Private Limited · ANTITODE Public Beta</span>
            <span>Security reports: put &ldquo;SECURITY&rdquo; in subject to dev@antiai.ltd</span>
          </div>
        </div>
      </footer>
    </>
  );
};
