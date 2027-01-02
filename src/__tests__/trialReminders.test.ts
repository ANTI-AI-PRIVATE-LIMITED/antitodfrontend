import { describe, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { isKnownRoute, viewForPath } from '../data/routes';
import { API_ENDPOINTS } from '../../config/config';

const ROOT = path.resolve(__dirname, '../..');
const readRel = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Trial Reminders Frontend — Deep Links, Billing Timeline & Admin Extension Controls', () => {
  test('route helpers preserve billing view identity for #plan-options and ?section=plans deep links', () => {
    expect(viewForPath('/billing#plan-options')).toBe('billing');
    expect(viewForPath('/billing?section=plans')).toBe('billing');
    expect(isKnownRoute('/billing#plan-options')).toBe(true);
    expect(API_ENDPOINTS.BILLING_TRIAL_REMINDERS).toBe('/AdminRoutes/billing/trial-reminders');
    expect(API_ENDPOINTS.SUPER_ADMIN_CUSTOMER_TRIAL_REMINDERS).toBe(
      '/SuperAdminRoutes/customers/:customerId/trial-reminders'
    );
  });

  test('App.tsx preserves URL hash on navigate and BillingView renders Trial Reminder Schedule + #plan-options anchor', () => {
    const appSrc = readRel('src/App.tsx');
    expect(appSrc).toContain("const [withoutHash, rawHash] = viewId.split('#')");
    expect(appSrc).toContain('const nextUrl = `${nextPath}${nextQuery}${nextHash}`');

    const billingSrc = readRel('components/views/BillingView.tsx');
    expect(billingSrc).toContain('Trial Reminder Schedule');
    expect(billingSrc).toContain("id=\"plan-options\"");
    expect(billingSrc).toContain('Choose a plan');
    expect(billingSrc).toContain("window.location.hash === '#plan-options'");
  });

  test('AccountsView exposes trial extension (+7d / +14d / date input) and live reminder summary', () => {
    const accountsSrc = readRel('components/views/AccountsView.tsx');
    expect(accountsSrc).toContain('Trial / Plan End Date');
    expect(accountsSrc).toContain('extendEditPaidUntilByDays(7)');
    expect(accountsSrc).toContain('extendEditPaidUntilByDays(14)');
    expect(accountsSrc).toContain('editCustomer?.trialReminders');
  });
});
