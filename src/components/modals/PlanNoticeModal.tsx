import './plan-comparison.css';
import { createPortal } from 'react-dom';
import React, { useEffect, useState, useCallback } from 'react';
import {
  AlertTriangle,
  Check,
  Loader2,
  Mail,
  X,
  ArrowRight,
  ChevronDown,
} from 'lucide-react';
import {
  PLAN_TIERS,
  formatInr,
  getStoredPlan,
  type PlanTier,
} from '../../data/planTiering';
import { salesMailto } from '../../data/salesContact';
import { billingService } from '../../../api/services/billingService';
import { isPublicDemo } from '../../utils/demoMode';

export interface PlanNoticeEventDetail {
  status?: number;
  code?: string;
  message?: string;
  limit?: number;
  used?: number;
  feature?: string;
  upgradeUrl?: string;
}

export const PLAN_NOTICE_COOLDOWN_MS = 15 * 60 * 1000;
export const PLAN_NOTICE_COOLDOWN_KEY = 'antitode.plan_notice_cooldown_until';

export function isPlanNoticeInCooldown(now = Date.now()): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(PLAN_NOTICE_COOLDOWN_KEY);
    if (!raw) return false;
    const until = Number(raw);
    return Number.isFinite(until) && until > now;
  } catch {
    return false;
  }
}

export function recordPlanNoticeCooldown(now = Date.now()): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(PLAN_NOTICE_COOLDOWN_KEY, String(now + PLAN_NOTICE_COOLDOWN_MS));
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

export function clearPlanNoticeCooldown(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(PLAN_NOTICE_COOLDOWN_KEY);
  } catch {
    // Ignore storage errors
  }
}

export const PlanNoticeModal: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const isOpenRef = React.useRef(false);
  isOpenRef.current = isOpen;
  const [currentPlan, setCurrentPlan] = useState<PlanTier>(getStoredPlan);
  const [detail, setDetail] = useState<PlanNoticeEventDetail>({});
  const [type, setType] = useState<
    'INACTIVE' | 'LIMIT_REACHED' | 'FEATURE_UNAVAILABLE' | 'GENERAL'
  >('GENERAL');
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [subscribingPlan, setSubscribingPlan] = useState<'basic' | 'pro' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isDemo = isPublicDemo();

  const loadActivePlan = useCallback(async () => {
    if (isDemo) return;
    try {
      const usage = await billingService.getUsage();
      if (!usage.platform && usage.plan?.id) {
        const pid = usage.plan.id.toLowerCase();
        if (pid === 'free' || pid === 'basic' || pid === 'pro' || pid === 'enterprise') {
          setCurrentPlan(pid as PlanTier);
        }
      }
    } catch {
      // Fallback to stored plan
    }
  }, [isDemo]);

  useEffect(() => {
    void loadActivePlan();
  }, [loadActivePlan]);

  useEffect(() => {
    const openFromApiNotice = (
      nextType: 'INACTIVE' | 'LIMIT_REACHED' | 'FEATURE_UNAVAILABLE',
      nextDetail: PlanNoticeEventDetail,
    ) => {
      // Passive API 402/403 triggers (including page refresh & background polls) respect the
      // cooldown window so they do not repeatedly hijack the user's workspace.
      if (isOpenRef.current || isPlanNoticeInCooldown()) {
        return;
      }
      recordPlanNoticeCooldown();
      setDetail(nextDetail);
      setType(nextType);
      setErrorMessage(null);
      void loadActivePlan();
      setIsOpen(true);
    };

    const handleInactive = (e: Event) => {
      const custom = e as CustomEvent<PlanNoticeEventDetail>;
      openFromApiNotice('INACTIVE', custom.detail || {});
    };

    const handleLimit = (e: Event) => {
      const custom = e as CustomEvent<PlanNoticeEventDetail>;
      openFromApiNotice('LIMIT_REACHED', custom.detail || {});
    };

    const handleFeature = (e: Event) => {
      const custom = e as CustomEvent<PlanNoticeEventDetail>;
      openFromApiNotice('FEATURE_UNAVAILABLE', custom.detail || {});
    };

    const handleOpenModal = (e: Event) => {
      const custom = e as CustomEvent<PlanNoticeEventDetail>;
      setDetail(custom.detail || {});
      setType('GENERAL');
      setErrorMessage(null);
      void loadActivePlan();
      setIsOpen(true);
    };

    const handlePlanChanged = (e: Event) => {
      const custom = e as CustomEvent<{ plan: PlanTier }>;
      if (custom.detail?.plan) {
        setCurrentPlan(custom.detail.plan);
        clearPlanNoticeCooldown();
      }
    };

    window.addEventListener('plan-inactive', handleInactive);
    window.addEventListener('plan-limit-reached', handleLimit);
    window.addEventListener('plan-feature-unavailable', handleFeature);
    window.addEventListener('open-plan-upgrade', handleOpenModal);
    window.addEventListener('plan-changed', handlePlanChanged);

    return () => {
      window.removeEventListener('plan-inactive', handleInactive);
      window.removeEventListener('plan-limit-reached', handleLimit);
      window.removeEventListener('plan-feature-unavailable', handleFeature);
      window.removeEventListener('open-plan-upgrade', handleOpenModal);
      window.removeEventListener('plan-changed', handlePlanChanged);
    };
  }, [loadActivePlan]);

  const panel = React.useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<PlanTier | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement;
    const element = panel.current;
    element?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || isSubscribing) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        recordPlanNoticeCooldown();
        setIsOpen(false);
      }
      if (event.key !== 'Tab' || !panel.current) return;
      const controls = Array.from(panel.current.querySelectorAll<HTMLButtonElement>('button:enabled'))
        .filter(button => button.getClientRects().length);
      const index = controls.indexOf(document.activeElement as HTMLButtonElement);
      if (index < 0 || (event.shiftKey ? index === 0 : index === controls.length - 1)) {
        event.preventDefault();
        controls[event.shiftKey ? controls.length - 1 : 0]?.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, isSubscribing]);

  useEffect(() => {
    if (!isOpen) {
      setExpanded(false);
      setPreview(null);
    }
    if (errorMessage) panel.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, errorMessage]);

  if (!isOpen) return null;

  const tiers: PlanTier[] = currentPlan === 'free'
    ? ['free', 'basic', 'pro', 'enterprise'] : ['basic', 'pro', 'enterprise'];
  const selected = preview && tiers.includes(preview) ? preview :
    currentPlan === 'free' ? 'basic' : currentPlan === 'basic' ? 'pro' : 'enterprise';
  const close = () => {
    if (!isSubscribing) {
      recordPlanNoticeCooldown();
      setIsOpen(false);
    }
  };

  const handleUpgrade = async (target: 'basic' | 'pro') => {
    if (isDemo) return;
    setErrorMessage(null);
    setIsSubscribing(true);
    setSubscribingPlan(target);

    try {
      const res = await billingService.subscribe(target);
      // Prefer the in-page Razorpay Checkout. The hosted subscription page (shortUrl) is only a
      // fallback: it has to be enabled on the Razorpay account and shows "Hosted page is not
      // available" when it is not.
      if (res?.checkout) {
        try {
          await billingService.openCheckout(res.checkout);
        } catch (checkoutErr: any) {
          if (checkoutErr?.message === 'Checkout closed') return; // closed without paying: plan unchanged
          if (res.shortUrl) {
            window.location.href = res.shortUrl;
            return;
          }
          throw checkoutErr;
        }
        // After checkout completes, reload billing usage
        await loadActivePlan();
        setIsOpen(false);
        return;
      }
      if (res?.shortUrl) {
        window.location.href = res.shortUrl;
        return;
      }
      setErrorMessage('Online payments are not enabled yet');
    } catch (err: any) {
      const code = err?.response?.data?.code;
      const status = err?.response?.status;
      if (code === 'RAZORPAY_NOT_CONFIGURED' || status === 503 || status === 502) {
        setErrorMessage('Online payments are not enabled yet');
      } else {
        const msg = err?.response?.data?.message || err?.message || 'Online payments are not enabled yet';
        setErrorMessage(
          msg.toLowerCase().includes('configured') || msg.toLowerCase().includes('payment')
            ? 'Online payments are not enabled yet'
            : msg
        );
      }
    } finally {
      setIsSubscribing(false);
      setSubscribingPlan(null);
    }
  };

  const handleContactSales = () => {
    window.location.href = salesMailto();
  };

  return createPortal(
    <div className="plans-shade" onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="plans-window" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="plans-title">
        <header>
          <div>
            <h2 id="plans-title">Compare plans</h2>
            <p>{isDemo ? 'Read-only demo. Checkout is disabled.' : 'Monthly pricing in Indian rupees.'}</p>
          </div>
          <button className="plans-close" type="button" aria-label="Close modal" onClick={close} disabled={isSubscribing}><X size={19}/></button>
        </header>
        <div className="plans-body">
          {(errorMessage || (type !== 'GENERAL' && detail.message)) && (
            <div className="plans-notice" role="alert">
              <AlertTriangle size={16}/><span>{errorMessage || detail.message}</span>
              {errorMessage && <button type="button" aria-label="Dismiss error" onClick={() => setErrorMessage(null)}><X size={16}/></button>}
            </div>
          )}
          <div className="plans-tabs" role="group" aria-label="Select a plan to inspect">
            {tiers.map(id => (
              <button type="button" key={id} aria-pressed={selected === id} onClick={() => setPreview(id)}>
                {PLAN_TIERS[id].name}
              </button>
            ))}
          </div>
          <div className="plans-grid" style={{'--count': tiers.length} as React.CSSProperties}>
            {tiers.map(id => {
              const tier = PLAN_TIERS[id];
              const current = id === currentPlan;
              const featured = tier.popular && !current;
              const processing = isSubscribing && subscribingPlan === tier.id;
              const limits = [
                ['Honeypots', tier.maxHoneypots >= 9999 ? 'Unlimited' : tier.maxHoneypots],
                ['Team seats', tier.maxUsers >= 9999 ? 'Unlimited' : tier.maxUsers],
                ['Events / month', tier.maxEventsPerMonth >= 1000000 ? 'Unlimited' : tier.maxEventsPerMonth.toLocaleString('en-US')],
                ['Log retention', tier.retentionDays + ' days'],
                ['Exports', tier.exportFormats.join(', ')],
              ] as const;
              return (
                <article key={id} data-visible={selected === id} data-featured={featured}>
                  <div className="plans-tier">
                    <svg width="34" height="36" viewBox="0 0 36 38" aria-hidden="true">
                      {Array.from({length: ['free','basic','pro','enterprise'].indexOf(id)+1}, (_,i) =>
                        <path key={i} transform={`translate(0 ${-i*6})`} d="M2 28 18 20 34 28 18 36Z"
                          fill="currentColor" fillOpacity=".15" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>)}
                    </svg>
                    {current ? <small><Check size={13}/>Current plan</small> : featured && <small>Recommended</small>}
                  </div>
                  <h3>{tier.name}</h3>
                  <div className="plans-price">
                    <strong>{id === 'enterprise' ? 'Custom' : formatInr(tier.priceMonthly)}</strong>
                    {id !== 'enterprise' && <span>{id === 'free' ? tier.badge : '/ month'}</span>}
                  </div>
                  <dl>
                    {limits.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                  </dl>
                  {expanded && <ul>{tier.features.map(text => <li key={text}><Check size={14}/>{text}</li>)}</ul>}
                  {current ? (
                    <button type="button" className="plans-action" disabled><Check size={15}/>Current plan</button>
                  ) : id === 'enterprise' ? (
                    <button type="button" className="plans-action" disabled={isSubscribing} onClick={handleContactSales}>
                      <Mail size={15}/>Contact sales
                    </button>
                  ) : (id === 'pro' && currentPlan !== 'enterprise') || (id === 'basic' && currentPlan === 'free') ? (
                    <button type="button" className={`plans-action ${featured ? 'bg-accent hover:bg-accent-hover border-accent' : ''}`}
                      disabled={isDemo || isSubscribing} onClick={() => void handleUpgrade(id)}>
                      {processing ? <><Loader2 size={15} className="animate-spin"/>Processing…</> :
                        <>Upgrade to {tier.name}<ArrowRight size={15}/></>}
                    </button>
                  ) : <button type="button" className="plans-action" disabled>Included in your plan</button>}
                </article>
              );
            })}
          </div>
        </div>
        <footer>
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Hide features' : 'Compare all features'}<ChevronDown size={15}/>
          </button>
          <span>All plans include encryption in transit and community vulnerability advisories.</span>
        </footer>
      </div>
    </div>,
    document.body,
  );
};
