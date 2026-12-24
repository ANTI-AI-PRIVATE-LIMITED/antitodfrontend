import { describe, expect, spyOn, test, afterEach } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import apiClient from '../../api/client';
import { API_ENDPOINTS } from '../../config/config';
import { onboardingService } from '../../api/services/onboardingService';

const ROOT = path.resolve(import.meta.dir, '../..');

describe('51 Onboarding Progress Frontend — Endpoints, Service & Support/Customer Wiring', () => {
  const spies: Array<{ mockRestore: () => void }> = [];

  afterEach(() => {
    while (spies.length) spies.pop()?.mockRestore();
  });

  test('registers /AdminRoutes/onboarding and /AdminRoutes/staff/onboarding endpoints cleanly', () => {
    expect(API_ENDPOINTS.ONBOARDING_PROGRESS).toBe('/AdminRoutes/onboarding');
    expect(API_ENDPOINTS.STAFF_ONBOARDING).toBe('/AdminRoutes/staff/onboarding');
  });

  test('onboardingService fetches live customer progress and support onboarding funnel', async () => {
    const sampleProgress = {
      customerId: 'cust-1',
      emailVerified: true,
      emailVerifiedAt: '2026-12-24T08:00:00.000Z',
      firstServerConnected: true,
      firstServerConnectedAt: '2026-12-24T08:05:00.000Z',
      firstServerId: 'srv-1',
      firstEventReceived: true,
      firstEventReceivedAt: '2026-12-24T08:10:00.000Z',
      firstEventServerId: 'srv-1',
      completedSteps: 3,
      totalSteps: 3 as const,
      percent: 100,
      stage: 'activated' as const,
      stageLabel: 'Activated — first event ingested',
      stoppedAt: null,
      steps: [],
    };

    spies.push(
      spyOn(apiClient, 'get').mockImplementation(async (url: string, opts?: any) => {
        if (url === API_ENDPOINTS.ONBOARDING_PROGRESS) {
          return {
            data: { platform: false, customerId: 'cust-1', onboardingProgress: sampleProgress },
          } as any;
        }
        if (url === API_ENDPOINTS.STAFF_ONBOARDING) {
          expect(opts?.params?.stage).toBe('pending_first_event');
          return {
            data: {
              customers: [sampleProgress],
              counts: {
                total: 1,
                pending_email_verification: 0,
                pending_server_connection: 0,
                pending_first_event: 1,
                activated: 0,
              },
            },
          } as any;
        }
        throw new Error(`Unexpected GET ${url}`);
      })
    );

    const cust = await onboardingService.getProgress();
    expect(cust.onboardingProgress?.firstEventReceived).toBe(true);
    expect(cust.onboardingProgress?.stage).toBe('activated');

    const staff = await onboardingService.listStaffProgress({ stage: 'pending_first_event' });
    expect(staff.counts.pending_first_event).toBe(1);
    expect(staff.customers.length).toBe(1);
  });

  test('wires OnboardingProgressCard on Dashboard/Billing and OnboardingFunnelPills on Support Queue & Accounts without #3b82f6', () => {
    const files = [
      'src/components/dashboard/OnboardingProgressCard.tsx',
      'src/pages/DashboardPage.tsx',
      'src/pages/StaffSupportQueuePage.tsx',
      'components/views/AccountsView.tsx',
      'components/views/BillingView.tsx',
    ];

    for (const rel of files) {
      const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      expect(content.toLowerCase()).not.toContain('#3b82f6');
      expect(content.replace(/\s+/g, '')).not.toContain('59,130,246');
    }

    const dash = fs.readFileSync(path.join(ROOT, 'src/pages/DashboardPage.tsx'), 'utf8');
    expect(dash).toContain('OnboardingProgressCard');

    const queue = fs.readFileSync(path.join(ROOT, 'src/pages/StaffSupportQueuePage.tsx'), 'utf8');
    expect(queue).toContain('Onboarding Funnel');
    expect(queue).toContain('OnboardingFunnelPills');

    const accts = fs.readFileSync(path.join(ROOT, 'components/views/AccountsView.tsx'), 'utf8');
    expect(accts).toContain('Onboarding Progress');
    expect(accts).toContain('OnboardingFunnelPills');
  });
});
