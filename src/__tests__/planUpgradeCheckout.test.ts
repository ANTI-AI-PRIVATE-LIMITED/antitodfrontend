import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { buildApiToastKey } from '../components/common/ApiEventToast';
import {
  PLAN_NOTICE_COOLDOWN_MS,
  clearPlanNoticeCooldown,
  isPlanNoticeInCooldown,
  recordPlanNoticeCooldown,
} from '../components/modals/PlanNoticeModal';

const src = fs.readFileSync(
  path.resolve(__dirname, '../components/modals/PlanNoticeModal.tsx'),
  'utf8',
);
const toastSrc = fs.readFileSync(
  path.resolve(__dirname, '../components/common/ApiEventToast.tsx'),
  'utf8',
);

describe('plan upgrade popup', () => {
  const originalWindow = (globalThis as any).window;

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = originalWindow;
    }
  });

  test('opens the in-page checkout before falling back to the hosted page', () => {
    expect(src.indexOf('openCheckout(res.checkout)')).toBeGreaterThan(-1);
    expect(src.indexOf('openCheckout(res.checkout)')).toBeLessThan(
      src.indexOf('window.location.href = res.shortUrl'),
    );
  });

  test('closing the checkout without paying does not redirect', () => {
    expect(src).toContain("checkoutErr?.message === 'Checkout closed'");
  });

  test('only the clicked plan shows the processing state', () => {
    expect(src).toContain('isSubscribing && subscribingPlan === tier.id');
  });

  test('passive API 402/403 notices respect dismissal cooldown while explicit open-plan-upgrade bypasses it', () => {
    const store = new Map<string, string>();
    (globalThis as any).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
    };

    const t0 = 1_700_000_000_000;
    expect(isPlanNoticeInCooldown(t0)).toBe(false);
    recordPlanNoticeCooldown(t0);
    expect(isPlanNoticeInCooldown(t0 + 1000)).toBe(true);
    expect(isPlanNoticeInCooldown(t0 + PLAN_NOTICE_COOLDOWN_MS + 1)).toBe(false);
    clearPlanNoticeCooldown();
    expect(isPlanNoticeInCooldown(t0 + 1000)).toBe(false);

    expect(src).toContain('if (isOpenRef.current || isPlanNoticeInCooldown())');
    expect(src).toContain('recordPlanNoticeCooldown()');
  });

  test('ApiEventToast deduplicates identical concurrent notifications', () => {
    const k1 = buildApiToastKey({
      type: 'plan',
      title: 'Plan Inactive',
      message: 'Your subscription is inactive.',
    });
    const k2 = buildApiToastKey({
      type: 'plan',
      title: 'Plan Inactive',
      message: 'Your subscription is inactive.',
    });
    expect(k1).toBe(k2);
    expect(toastSrc).toContain('API_TOAST_DEDUPE_WINDOW_MS');
    expect(toastSrc).toContain('prev.some((t) => buildApiToastKey(t) === key)');
  });
});
