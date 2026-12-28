import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import apiClient from '../../api/client';
import { API_ENDPOINTS } from '../../config/config';
import alertRulesService from '../../api/services/alertRulesService';
import { validateAlertDestinationUrl } from '../components/integrations/AlertRulesPanel';
import { viewForPath } from '../data/routes';
import { DEMO_ALERT_DELIVERIES, DEMO_ALERT_RULES } from '../data/demo/governanceAndBilling';

const ROOT = path.resolve(import.meta.dir, '../..');

describe('Alert Rules Frontend — Service, UI Wiring, Secret Hygiene & Theme Compliance', () => {
  const spies: Array<{ mockRestore: () => void }> = [];

  afterEach(() => {
    while (spies.length) spies.pop()?.mockRestore();
  });

  test('registers Alert Rules endpoints and supports deep-linking from owner error notifications', async () => {
    expect(API_ENDPOINTS.ALERT_RULES).toBe('/AdminRoutes/alert-rules');
    expect(API_ENDPOINTS.ALERT_RULE).toBe('/AdminRoutes/alert-rules/:ruleId');
    expect(API_ENDPOINTS.ALERT_RULE_TEST).toBe('/AdminRoutes/alert-rules/:ruleId/test');
    expect(API_ENDPOINTS.ALERT_RULE_DELIVERIES).toBe('/AdminRoutes/alert-rules/:ruleId/deliveries');

    expect(viewForPath('/integrations?tab=alert-rules&rule=ar-demo-webhook-fail')).toBe('integrations');

    const getSpy = spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === API_ENDPOINTS.ALERT_RULES) {
        return { data: { rules: DEMO_ALERT_RULES, total: DEMO_ALERT_RULES.length } } as any;
      }
      if (url.startsWith('/AdminRoutes/alert-rules/ar-demo-webhook-fail/deliveries')) {
        return {
          data: {
            deliveries: DEMO_ALERT_DELIVERIES['ar-demo-webhook-fail'],
            total: 1,
          },
        } as any;
      }
      throw new Error(`Unexpected GET ${url}`);
    });
    const postSpy = spyOn(apiClient, 'post').mockImplementation(async (url: string) => {
      if (url === '/AdminRoutes/alert-rules/ar-demo-slack/test') {
        return {
          data: {
            ok: true,
            message: 'Test delivery succeeded via slack',
            delivery: DEMO_ALERT_DELIVERIES['ar-demo-slack'][0],
          },
        } as any;
      }
      throw new Error(`Unexpected POST ${url}`);
    });
    spies.push(getSpy, postSpy);

    const list = await alertRulesService.listRules();
    expect(list.total).toBe(3);

    const tested = await alertRulesService.testRule('ar-demo-slack');
    expect(tested.ok).toBe(true);

    const hist = await alertRulesService.listRuleDeliveries('ar-demo-webhook-fail');
    expect(hist.deliveries[0].status).toBe('failed');
    expect(hist.deliveries[0].attemptCount).toBe(3);
  });

  test('AlertRulesPanel enforces zero-retention secrets, no native dialogs, and dynamic accent tokens (zero #3b82f6/indigo)', () => {
    const panelSrc = fs.readFileSync(
      path.join(ROOT, 'src/components/integrations/AlertRulesPanel.tsx'),
      'utf8'
    );
    const integrationsSrc = fs.readFileSync(
      path.join(ROOT, 'components/views/IntegrationsView.tsx'),
      'utf8'
    );
    const ntfSrc = fs.readFileSync(
      path.join(ROOT, 'src/pages/NotificationCenterPage.tsx'),
      'utf8'
    );

    expect(panelSrc).toContain('resetRuleFormState');
    expect(panelSrc).toContain('autoComplete="new-password"');
    expect(panelSrc).toContain('pendingDelete');
    expect(panelSrc).toContain('Delivery failed after retries');
    expect(panelSrc).toContain('Cooldown Window');
    expect(panelSrc).toContain('Test Delivery');
    expect(panelSrc).not.toMatch(/\bwindow\.(alert|confirm)\s*\(/);
    expect(panelSrc).not.toContain('#3b82f6');
    expect(panelSrc).not.toContain('indigo-');

    expect(integrationsSrc).toContain('AlertRulesPanel');
    expect(integrationsSrc).toContain('alert-rules');
    expect(ntfSrc).toContain('/integrations?tab=alert-rules');
  });

  test('validateAlertDestinationUrl blocks plain HTTP, credentials, internal IPs/localhost, and invalid Slack hosts client-side', () => {
    expect(validateAlertDestinationUrl('http://hooks.slack.com/services/T/B/X', 'slack')).toContain('https://');
    expect(validateAlertDestinationUrl('https://user:pass@hooks.slack.com/services/T/B/X', 'slack')).toContain('credentials');
    expect(validateAlertDestinationUrl('https://127.0.0.1:8080/hook', 'webhook')).toContain('blocked');
    expect(validateAlertDestinationUrl('https://localhost/hook', 'webhook')).toContain('blocked');
    expect(validateAlertDestinationUrl('https://10.0.0.1/hook', 'webhook')).toContain('blocked');
    expect(validateAlertDestinationUrl('https://169.254.169.254/latest', 'webhook')).toContain('blocked');
    expect(validateAlertDestinationUrl('https://[::1]/hook', 'webhook')).toContain('blocked');
    expect(validateAlertDestinationUrl('https://example.com/hook', 'slack')).toContain('hooks.slack.com');
    expect(validateAlertDestinationUrl('https://hooks.slack.com/services/T00/B00/XXX', 'slack')).toBeNull();
    expect(validateAlertDestinationUrl('https://alerts.example.com/webhook', 'webhook')).toBeNull();
  });
});
