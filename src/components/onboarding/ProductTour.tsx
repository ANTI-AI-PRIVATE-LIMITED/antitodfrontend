import { useEffect, useState } from 'react';
import { Joyride, type CallBackProps, type Step, STATUS } from 'react-joyride';
import { useAuth } from '../../../contexts/AuthContext';
import { isPublicDemo } from '../../utils/demoMode';
import TourTooltip from './TourTooltip';

const TOUR_VERSION = 'v1';
const RESTART_EVENT = 'antitode-restart-tour';

const RAW_STEPS: Step[] = [
  {
    target: '[data-tour="nav-dashboard"]',
    title: 'Your dashboard',
    content: 'Real-time threat monitoring and a global status overview start here.',
    placement: 'right',
  },
  {
    target: '[data-tour="nav-infrastructure"]',
    title: 'Deploy a honeypot',
    content: 'Manage servers, agents and log shippers, and deploy your first honeypot from here.',
    placement: 'right',
  },
  {
    target: '[data-tour="nav-attackmap"]',
    title: 'Threat Map',
    content: 'Once a honeypot is live, attacks against it show up here as they happen, globally.',
    placement: 'right',
  },
  {
    target: '[data-tour="nav-iocs"]',
    title: 'IOC Manager',
    content: 'Export indicators of compromise via STIX/TAXII or CSV, ready to feed your SIEM.',
    placement: 'right',
  },
  {
    target: '[data-tour="nav-billing"]',
    title: 'Billing',
    content: 'Check your plan usage and limits, and upgrade whenever you need more.',
    placement: 'right',
  },
  {
    target: '[data-tour="nav-access_control"]',
    title: 'Team access',
    content: "Invite teammates and manage who can see what, right from here.",
    placement: 'right',
  },
];
// skipBeacon: without it, each step shows a pulsing dot the user must click before
// the tooltip appears at all — not what a continuous, auto-advancing tour should do.
const CANDIDATE_STEPS: Step[] = RAW_STEPS.map((step) => ({ ...step, skipBeacon: true }));

function storageKey(adminId: string): string {
  return `at_product_tour_seen_${TOUR_VERSION}_${adminId}`;
}

// Demo visitors have no stable AdminID to key off, and a persistent localStorage flag
// would mean a shared/public demo link only ever shows the walkthrough once. Use a
// per-tab sessionStorage flag instead, so every fresh demo session sees it once.
const DEMO_SEEN_KEY = `at_product_tour_seen_${TOUR_VERSION}_demo`;

/** Self-serve first-run product tour. Shown once per admin account (localStorage), and
 *  replayable any time via the "Replay product tour" button in the Help view, which
 *  dispatches `antitode-restart-tour`. */
export default function ProductTour() {
  const { admin, isDemo } = useAuth();
  const [run, setRun] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);

  const adminId = admin?.AdminID;

  useEffect(() => {
    const handleRestart = () => {
      setSteps(CANDIDATE_STEPS.filter((step) => document.querySelector(step.target as string)));
      setRun(true);
    };
    window.addEventListener(RESTART_EVENT, handleRestart);
    return () => window.removeEventListener(RESTART_EVENT, handleRestart);
  }, []);

  useEffect(() => {
    const forceForTesting = new URLSearchParams(window.location.search).get('forceTour') === '1';
    if (forceForTesting) {
      const timer = window.setTimeout(() => {
        const available = CANDIDATE_STEPS.filter((step) => document.querySelector(step.target as string));
        setSteps(available);
        setRun(true);
      }, 600);
      return () => window.clearTimeout(timer);
    }
    const demoSession = isDemo || isPublicDemo();
    if (!demoSession && !adminId) return;

    let seen = false;
    try {
      seen = demoSession
        ? sessionStorage.getItem(DEMO_SEEN_KEY) === '1'
        : localStorage.getItem(storageKey(adminId as string)) === '1';
    } catch {
      /* ignore storage access errors */
    }
    if (seen) return;

    // Let the sidebar finish its first render before checking which targets exist.
    const timer = window.setTimeout(() => {
      const available = CANDIDATE_STEPS.filter((step) => document.querySelector(step.target as string));
      if (available.length === 0) return;
      setSteps(available);
      setRun(true);
    }, 600);

    return () => window.clearTimeout(timer);
  }, [adminId, isDemo]);

  const handleCallback = (data: CallBackProps) => {
    const { status } = data;
    if (status === STATUS.FINISHED || status === STATUS.SKIPPED) {
      setRun(false);
      const demoSession = isDemo || isPublicDemo();
      try {
        if (demoSession) {
          sessionStorage.setItem(DEMO_SEEN_KEY, '1');
        } else if (adminId) {
          localStorage.setItem(storageKey(adminId), '1');
        }
      } catch {
        /* ignore storage access errors */
      }
    }
  };

  if (steps.length === 0) return null;

  return (
    <>
      <style>{`
        @keyframes at-tour-float-in {
          from { opacity: 0; transform: translateY(8px) scale(.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes at-tour-pulse {
          0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.55); }
          70% { box-shadow: 0 0 0 10px rgba(239, 68, 68, 0); }
          100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
        }
        .at-tour-card { animation: at-tour-float-in 0.22s ease-out; }
        .at-tour-pulse-btn { animation: at-tour-pulse 2.2s ease-out infinite; }
        .at-tour-pulse-btn:hover { animation-play-state: paused; }
      `}</style>
      <Joyride
        run={run}
        steps={steps}
        callback={handleCallback}
        continuous
        showProgress
        showSkipButton
        scrollToFirstStep
        disableOverlayClose
        tooltipComponent={TourTooltip}
        floaterProps={{ styles: { floater: { filter: 'none' } } }}
        styles={{
          options: {
            primaryColor: '#ef4444',
            zIndex: 10000,
          },
          overlay: {
            backgroundColor: 'rgba(5, 5, 6, 0.72)',
          },
          spotlight: {
            borderRadius: 10,
            boxShadow:
              '0 0 0 2px rgba(255, 255, 255, 0.9), 0 0 0 5px rgba(239, 68, 68, 0.9), 0 0 32px 8px rgba(239, 68, 68, 0.45)',
          },
        }}
      />
    </>
  );
}
