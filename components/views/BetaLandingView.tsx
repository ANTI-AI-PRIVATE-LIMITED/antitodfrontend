import React, { useEffect } from 'react';
import { trackCampaignPageview } from '../../api/services/campaignTracking';
import { BetaNavbar } from './beta/BetaNavbar';
import { BetaHeroSection } from './beta/BetaHeroSection';
import { BetaPlatformShowcases } from './beta/BetaPlatformShowcases';
import { BetaProductFilmSection } from './beta/BetaProductFilmSection';
import { BetaWorkflowSection } from './beta/BetaWorkflowSection';
import { BetaCapabilitiesSection } from './beta/BetaCapabilitiesSection';
import { BetaPricingFaqFooter } from './beta/BetaPricingFaqFooter';
import './beta/betaLanding.css';

interface BetaLandingViewProps {
  onGetStarted: (plan?: 'free' | 'basic') => void;
  onNavigateToLogin: () => void;
}

export const BetaLandingView: React.FC<BetaLandingViewProps> = ({
  onGetStarted,
  onNavigateToLogin,
}) => {
  useEffect(() => {
    trackCampaignPageview();

    const docEl = document.documentElement;
    const prevTitle = document.title;
    docEl.classList.add('at-beta-doc');
    document.title = 'ANTITODE — Public Beta | Honeypot & Threat Intelligence Platform';

    return () => {
      docEl.classList.remove('at-beta-doc');
      document.title = prevTitle;
    };
  }, []);

  const scrollToPlatform = () => {
    const el = document.getElementById('platform');
    if (!el) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <div className="at-beta-root min-h-screen w-full bg-white text-[#141413]">
      <BetaNavbar onGetStarted={() => onGetStarted('free')} onNavigateToLogin={onNavigateToLogin} />

      <main>
        <BetaHeroSection
          onGetStarted={() => onGetStarted('free')}
          onExplorePlatform={scrollToPlatform}
        />
        <BetaPlatformShowcases onGetStarted={() => onGetStarted('free')} />
        <BetaProductFilmSection onGetStarted={() => onGetStarted('free')} />
        <BetaWorkflowSection />
        <BetaCapabilitiesSection onGetStarted={() => onGetStarted('free')} />
        <BetaPricingFaqFooter
          onGetStarted={onGetStarted}
          onNavigateToLogin={onNavigateToLogin}
        />
      </main>
    </div>
  );
};

export default BetaLandingView;
