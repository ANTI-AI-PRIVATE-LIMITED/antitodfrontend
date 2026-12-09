import { describe, it, expect } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  formatOnboardingCallTime,
  normalizeOnboardingCall,
  safeExternalHttpUrl,
} from '../utils/onboardingCall';
import { findNavItem, isNavItemAllowed } from '../data/navigation';
import { routeForView, viewForPath } from '../data/routes';

const ROOT = path.resolve(import.meta.dir, '../..');

describe('Onboarding call UI helpers & wiring', () => {
  it('allows only http/https external URLs and rejects unsafe schemes', () => {
    expect(safeExternalHttpUrl('https://calendly.com/events/abc/google_meet')).toBe(
      'https://calendly.com/events/abc/google_meet'
    );
    expect(safeExternalHttpUrl('  http://localhost:3000/book  ')).toBe('http://localhost:3000/book');
    expect(safeExternalHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalHttpUrl('data:text/html,hi')).toBeNull();
    expect(safeExternalHttpUrl('')).toBeNull();
    expect(safeExternalHttpUrl(null)).toBeNull();
  });

  it('formats valid ISO call times and returns null for invalid/empty values', () => {
    const formatted = formatOnboardingCallTime('2026-12-10T03:30:00.000Z');
    expect(typeof formatted).toBe('string');
    expect((formatted ?? '').length).toBeGreaterThan(4);
    expect(formatOnboardingCallTime('not-a-date')).toBeNull();
    expect(formatOnboardingCallTime(null)).toBeNull();
  });

  it('normalizes scheduled, cancelled, unbooked, and null payloads cleanly', () => {
    const scheduled = normalizeOnboardingCall({
      status: 'scheduled',
      bookedAt: '2026-12-09T11:56:00.000Z',
      time: '2026-12-10T03:30:00.000Z',
      meetingLink: 'https://calendly.com/events/d9a55917/google_meet',
      bookingUrl: 'https://calendly.com/kunal-antiai/30min?utm_content=cust-1',
    });
    expect(scheduled.status).toBe('scheduled');
    expect(scheduled.visible).toBe(true);
    expect(scheduled.joinHref).toBe('https://calendly.com/events/d9a55917/google_meet');
    expect(scheduled.bookHref).toBe('https://calendly.com/kunal-antiai/30min?utm_content=cust-1');
    expect(scheduled.formattedTime).not.toBeNull();

    const cancelled = normalizeOnboardingCall({
      status: 'cancelled',
      bookedAt: null,
      time: null,
      meetingLink: 'javascript:alert(1)',
      bookingUrl: 'https://calendly.com/kunal-antiai/30min',
    });
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.visible).toBe(true);
    expect(cancelled.joinHref).toBeNull();
    expect(cancelled.bookHref).toBe('https://calendly.com/kunal-antiai/30min');

    const unbookedWithUrl = normalizeOnboardingCall({
      status: null,
      bookedAt: null,
      time: null,
      meetingLink: null,
      bookingUrl: 'https://calendly.com/kunal-antiai/30min',
    });
    expect(unbookedWithUrl.status).toBe('unbooked');
    expect(unbookedWithUrl.visible).toBe(true);

    expect(normalizeOnboardingCall(null)).toEqual({
      status: 'unbooked',
      formattedTime: null,
      joinHref: null,
      bookHref: null,
      visible: false,
    });
  });

  it('wires onboardingCall across billingService and customer views without #3b82f6 blue', () => {
    const targets = [
      'api/services/billingService.ts',
      'src/utils/onboardingCall.ts',
      'src/components/dashboard/PlanUsageBanner.tsx',
      'src/components/layout/Header.tsx',
      'components/views/BillingView.tsx',
      'components/views/SettingsView.tsx',
    ];

    for (const rel of targets) {
      const content = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
      expect(content.toLowerCase()).not.toContain('#3b82f6');
      expect(content.replace(/\s+/g, '')).not.toContain('59,130,246');
    }

    const billingService = fs.readFileSync(path.join(ROOT, 'api/services/billingService.ts'), 'utf-8');
    expect(billingService).toContain('BillingOnboardingCall');
    expect(billingService).toContain('onboardingCall?: BillingOnboardingCall');

    const banner = fs.readFileSync(
      path.join(ROOT, 'src/components/dashboard/PlanUsageBanner.tsx'),
      'utf-8'
    );
    expect(banner).toContain('normalizeOnboardingCall');
    expect(banner).toContain('at-onboarding-call-strip');

    const header = fs.readFileSync(path.join(ROOT, 'src/components/layout/Header.tsx'), 'utf-8');
    expect(header).toContain('normalizeOnboardingCall');

    const billingView = fs.readFileSync(path.join(ROOT, 'components/views/BillingView.tsx'), 'utf-8');
    expect(billingView).toContain('normalizeOnboardingCall');

    const settingsView = fs.readFileSync(
      path.join(ROOT, 'components/views/SettingsView.tsx'),
      'utf-8'
    );
    expect(settingsView).toContain('normalizeOnboardingCall');
  });

  it('restricts SuperAdmin Tenant Accounts view to platform staff and wires onboarding status cleanly', () => {
    const accountsNav = findNavItem('accounts');
    expect(accountsNav).toBeDefined();
    expect(accountsNav?.platformOnly).toBe(true);
    expect(routeForView('accounts')).toBe('/accounts');
    expect(viewForPath('/accounts')).toBe('accounts');

    expect(
      isNavItemAllowed(accountsNav!, {
        permissions: [],
        permissionsLoaded: true,
        isDemo: false,
        isCustomer: false,
      })
    ).toBe(true);
    expect(
      isNavItemAllowed(accountsNav!, {
        permissions: ['rbac.users.manage'],
        permissionsLoaded: true,
        isDemo: false,
        isCustomer: true,
      })
    ).toBe(false);
    expect(
      isNavItemAllowed(accountsNav!, {
        permissions: [],
        permissionsLoaded: true,
        isDemo: true,
        isCustomer: false,
      })
    ).toBe(false);

    const accountsView = fs.readFileSync(path.join(ROOT, 'components/views/AccountsView.tsx'), 'utf-8');
    expect(accountsView.toLowerCase()).not.toContain('#3b82f6');
    expect(accountsView.replace(/\s+/g, '')).not.toContain('59,130,246');
    expect(accountsView).toContain('flex-1 min-h-0 w-full overflow-y-auto');
    expect(accountsView).toContain('OnboardingCallStatus');

    const accountService = fs.readFileSync(path.join(ROOT, 'api/services/accountService.ts'), 'utf-8');
    expect(accountService).toContain('SUPER_ADMIN_VERIFY_OTP');
    expect(accountService).toContain('SUPER_ADMIN_CUSTOMERS');

    const sidebar = fs.readFileSync(path.join(ROOT, 'src/components/layout/Sidebar.tsx'), 'utf-8');
    expect(sidebar).toContain('filteredGroups.map(');
  });
});
