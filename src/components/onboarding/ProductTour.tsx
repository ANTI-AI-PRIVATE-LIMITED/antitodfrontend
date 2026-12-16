import { useEffect, useState } from 'react';
import { Joyride, type EventData, type Step, ACTIONS, STATUS } from 'react-joyride';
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

// Set by SignupView right after a successful signup. Its presence is what decides
// "auto-show the tour" for a real account — not "have we shown it before" — so that
// it only ever runs on the very first login right after signup, and a later, regular
// login never triggers it, even if the signup session's tour was never dismissed.
const PENDING_SIGNUP_KEY = 'at_tour_pending_signup';

// Demo visitors have no stable AdminID to key off, and a persistent localStorage flag
// would mean a shared/public demo link only ever shows the walkthrough once. Use a
// per-tab sessionStorage flag instead, so every fresh demo session sees it once.
const DEMO_SEEN_KEY = `at_product_tour_seen_${TOUR_VERSION}_demo`;

function markTourSeen(demoSession: boolean) {
  try {
    if (demoSession) {
      sessionStorage.setItem(DEMO_SEEN_KEY, '1');
    } else {
      localStorage.removeItem(PENDING_SIGNUP_KEY);
    }
  } catch {
    /* ignore storage access errors */
  }
}

const isStepTargetVisible = (step: Step): boolean => {
  const el = typeof step.target === 'string' ? document.querySelector(step.target) : null;
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < window.innerWidth;
};

/** First-run guided walkthrough: auto-starts once, on the first login right after
 *  signup (real accounts), or once per tab in a demo session. Replayable any time via
 *  the "Replay Guided Walkthrough" button in the Help view, which dispatches
 *  `antitode-restart-tour`. */
export default function ProductTour() {
  const { admin, isDemo } = useAuth();
  const [run, setRun] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);

  const adminId = admin?.AdminID;

  useEffect(() => {
    const handleRestart = () => {
      const available = CANDIDATE_STEPS.filter(isStepTargetVisible);
      if (available.length === 0) return;
      setSteps(available);
      setRun(true);
    };
    window.addEventListener(RESTART_EVENT, handleRestart);
    return () => window.removeEventListener(RESTART_EVENT, handleRestart);
  }, []);

  useEffect(() => {
    const forceForTesting = new URLSearchParams(window.location.search).get('forceTour') === '1';
    if (forceForTesting) {
      const timer = window.setTimeout(() => {
        const available = CANDIDATE_STEPS.filter(isStepTargetVisible);
        if (available.length === 0) return;
        setSteps(available);
        setRun(true);
      }, 600);
      return () => window.clearTimeout(timer);
    }
    const demoSession = isDemo || isPublicDemo();
    if (!demoSession && !adminId) return;

    let shouldShow = false;
    try {
      shouldShow = demoSession
        ? sessionStorage.getItem(DEMO_SEEN_KEY) !== '1'
        : localStorage.getItem(PENDING_SIGNUP_KEY) === '1';
    } catch {
      /* ignore storage access errors */
    }
    if (!shouldShow) return;

    // Let the sidebar finish its first render before checking which targets are onscreen.
    const timer = window.setTimeout(() => {
      const available = CANDIDATE_STEPS.filter(isStepTargetVisible);
      if (available.length === 0) return;
      // Consume the one-shot flag as soon as the walkthrough opens so a page refresh doesn't replay it.
      markTourSeen(demoSession);
      setSteps(available);
      setRun(true);
    }, 600);

    return () => window.clearTimeout(timer);
  }, [adminId, isDemo]);

  const handleCallback = (data: EventData) => {
    const { status, action } = data;
    const dismissed =
      status === STATUS.FINISHED ||
      status === STATUS.SKIPPED ||
      action === ACTIONS.CLOSE ||
      action === ACTIONS.SKIP;
    if (dismissed) {
      setRun(false);
      markTourSeen(isDemo || isPublicDemo());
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
        onEvent={handleCallback}
        continuous
        scrollToFirstStep
        tooltipComponent={TourTooltip}
        options={{
          primaryColor: '#ef4444',
          zIndex: 10000,
          overlayColor: 'rgba(5, 5, 6, 0.72)',
          showProgress: true,
          buttons: ['back', 'close', 'primary', 'skip'],
          closeButtonAction: 'skip',
          overlayClickAction: false,
          spotlightRadius: 10,
        }}
        styles={{
          floater: { filter: 'none' },
          spotlight: {
            stroke: 'rgba(239, 68, 68, 0.85)',
            strokeWidth: 2,
          },
        }}
      />
    </>
  );
}
