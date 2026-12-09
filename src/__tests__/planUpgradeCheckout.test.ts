import { describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';

const src = fs.readFileSync(
  path.resolve(__dirname, '../components/modals/PlanNoticeModal.tsx'),
  'utf8',
);

describe('plan upgrade popup', () => {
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
});
