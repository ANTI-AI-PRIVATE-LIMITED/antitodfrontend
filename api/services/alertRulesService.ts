import api from '../client';
import { API_ENDPOINTS } from '../../config/config';

export type AlertChannelType = 'email' | 'slack' | 'webhook';
export type AlertDeliveryStatus =
  | 'pending'
  | 'retrying'
  | 'delivered'
  | 'failed'
  | 'suppressed_cooldown';
export type AlertSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type AlertSource = 'threat' | 'health' | 'agent' | 'watchlist' | 'ticket' | 'system';

export interface AlertAttemptEntry {
  attempt: number;
  at: string;
  ok: boolean;
  status: number | null;
  error: string | null;
  durationMs: number;
}

export interface AlertRule {
  ruleId: string;
  customerId: string | null;
  ownerAdminId: string;
  ownerEmail: string | null;
  name: string;
  description: string | null;
  enabled: boolean;
  severities: AlertSeverity[];
  sources: AlertSource[];
  channelType: AlertChannelType;
  recipientEmails: string[];
  webhookUrlMasked: string | null;
  webhookHost: string | null;
  hasWebhookUrl: boolean;
  authHeader: string | null;
  hasAuthToken: boolean;
  hasSigningSecret: boolean;
  cooldownSeconds: number;
  maxRetries: number;
  retryDelaySeconds: number;
  lastTriggeredAt: string | null;
  lastDeliveryStatus: AlertDeliveryStatus | null;
  lastDeliveryAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AlertDelivery {
  deliveryId: string;
  ruleId: string;
  ruleName: string;
  customerId: string | null;
  ownerAdminId: string;
  notificationId: string | null;
  channelType: AlertChannelType;
  severity: string;
  source: string;
  eventType: string;
  eventTitle: string;
  eventMessage: string;
  linkPath: string | null;
  status: AlertDeliveryStatus;
  attemptCount: number;
  maxAttempts: number;
  retryDelaySeconds: number;
  nextAttemptAt: string | null;
  lastHttpStatus: number | null;
  lastError: string | null;
  attemptHistory: AlertAttemptEntry[];
  isTest: boolean;
  ownerNotifiedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface CreateAlertRuleInput {
  name: string;
  description?: string | null;
  enabled?: boolean;
  severities: AlertSeverity[];
  sources: AlertSource[];
  channelType: AlertChannelType;
  recipientEmails?: string[];
  webhookUrl?: string;
  authHeader?: string;
  authToken?: string;
  signingSecret?: string;
  cooldownSeconds?: number;
  maxRetries?: number;
  retryDelaySeconds?: number;
}

export type UpdateAlertRuleInput = Partial<CreateAlertRuleInput>;

export interface TestAlertRuleResult {
  ok: boolean;
  message: string;
  delivery: AlertDelivery;
}

class AlertRulesService {
  async listRules(): Promise<{ rules: AlertRule[]; total: number }> {
    const res = await api.get<{ rules: AlertRule[]; total: number }>(API_ENDPOINTS.ALERT_RULES);
    return res.data;
  }

  async createRule(input: CreateAlertRuleInput): Promise<AlertRule> {
    const res = await api.post<{ rule: AlertRule }>(API_ENDPOINTS.ALERT_RULES, input);
    return res.data.rule;
  }

  async updateRule(ruleId: string, input: UpdateAlertRuleInput): Promise<AlertRule> {
    const res = await api.patch<{ rule: AlertRule }>(
      API_ENDPOINTS.ALERT_RULE.replace(':ruleId', encodeURIComponent(ruleId)),
      input
    );
    return res.data.rule;
  }

  async deleteRule(ruleId: string): Promise<void> {
    await api.delete(
      API_ENDPOINTS.ALERT_RULE.replace(':ruleId', encodeURIComponent(ruleId))
    );
  }

  async testRule(ruleId: string): Promise<TestAlertRuleResult> {
    const res = await api.post<TestAlertRuleResult>(
      API_ENDPOINTS.ALERT_RULE_TEST.replace(':ruleId', encodeURIComponent(ruleId))
    );
    return res.data;
  }

  async listRuleDeliveries(
    ruleId: string,
    limit = 25
  ): Promise<{ deliveries: AlertDelivery[]; total: number }> {
    const res = await api.get<{ deliveries: AlertDelivery[]; total: number }>(
      `${API_ENDPOINTS.ALERT_RULE_DELIVERIES.replace(':ruleId', encodeURIComponent(ruleId))}?limit=${limit}`
    );
    return res.data;
  }
}

export const alertRulesService = new AlertRulesService();
export default alertRulesService;
