import React, { useEffect, useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';

interface BetaNavbarProps {
  onGetStarted: () => void;
  onNavigateToLogin: () => void;
}

const NAV_ANCHORS = [
  { id: 'platform', label: 'Platform' },
  { id: 'workflow', label: 'Workflow' },
  { id: 'capabilities', label: 'Capabilities' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'faq', label: 'FAQ' },
];

export const BetaNavbar: React.FC<BetaNavbarProps> = ({ onGetStarted, onNavigateToLogin }) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToSection = (id: string) => {
    setMobileOpen(false);
    const el = document.getElementById(id);
    if (!el) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
        scrolled || mobileOpen
          ? 'border-b border-[#E2DFD7] bg-white/95 backdrop-blur-md shadow-[0_6px_30px_rgba(18,17,16,0.05)]'
          : 'border-b border-[#E2DFD7]/60 bg-white/80 backdrop-blur-[4px]'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:h-[72px] lg:px-12">
        {/* Left: ANTITODE Brand Lockup */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({
              top: 0,
              behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
            });
          }}
          className="flex items-center gap-3 text-[#141413]"
        >
          <img src="/logo-mark.png" alt="" width={28} height={28} className="h-7 w-7 object-contain" />
          <div className="flex flex-col leading-none">
            <span className="text-[15px] font-medium tracking-[0.22em] text-[#141413]">ANTITODE</span>
            <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.26em] text-[#B91C1C]">
              Public Beta
            </span>
          </div>
        </a>

        {/* Middle: Minimal Editorial Section Links */}
        <nav aria-label="Beta page sections" className="hidden items-center gap-8 lg:flex">
          {NAV_ANCHORS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToSection(item.id)}
              className="border-b border-transparent py-1 text-[11px] font-medium uppercase tracking-[0.2em] text-[#5E5B53] transition-colors duration-200 hover:border-[#D62828] hover:text-[#141413]"
            >
              {item.label}
            </button>
          ))}
          <a
            href="/research"
            className="border-b border-transparent py-1 text-[11px] font-medium uppercase tracking-[0.2em] text-[#5E5B53] transition-colors duration-200 hover:border-[#D62828] hover:text-[#141413]"
          >
            Research
          </a>
        </nav>

        {/* Right: Log in + Start free */}
        <div className="flex items-center gap-3 sm:gap-5">
          <div className="hidden items-center gap-5 lg:flex lg:border-l lg:border-[#E2DFD7] lg:pl-6">
            <button
              type="button"
              onClick={onNavigateToLogin}
              className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#5E5B53] transition-colors hover:text-[#141413]"
            >
              Log in
            </button>
            <button
              type="button"
              onClick={onGetStarted}
              className="group inline-flex items-center gap-2 bg-[#141413] px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.18em] text-white transition-colors duration-200 hover:bg-[#B91C1C]"
            >
              <span>Start free</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </button>
          </div>

          <button
            type="button"
            onClick={onGetStarted}
            className="inline-flex items-center gap-1.5 bg-[#141413] px-3.5 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-white lg:hidden"
          >
            <span>Start free</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-9 w-9 items-center justify-center border border-[#E2DFD7] text-[#141413] transition-colors hover:border-[#141413] lg:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#E2DFD7] bg-white px-5 py-5 lg:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col divide-y divide-[#ECEAE4]">
            {NAV_ANCHORS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="py-3 text-left font-mono text-xs uppercase tracking-[0.18em] text-[#141413] transition-colors hover:text-[#B91C1C]"
              >
                {item.label}
              </button>
            ))}
            <a
              href="/research"
              onClick={() => setMobileOpen(false)}
              className="py-3 text-left font-mono text-xs uppercase tracking-[0.18em] text-[#141413] transition-colors hover:text-[#B91C1C]"
            >
              Research
            </a>
            <div className="flex items-center justify-between pt-4">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onNavigateToLogin();
                }}
                className="font-mono text-xs uppercase tracking-[0.14em] text-[#5E5B53] hover:text-[#141413]"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onGetStarted();
                }}
                className="bg-[#141413] px-4 py-2 font-mono text-xs uppercase tracking-[0.14em] text-white"
              >
                Create free account
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};
