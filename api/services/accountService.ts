import axios from 'axios';
import { API_ENDPOINTS, AUTH_CONFIG, BACKEND_URL } from '../../config/config';
import { isPublicDemo } from '../../src/utils/demoMode';
import type { CustomerOnboardingProgress } from './onboardingService';
import type { TrialReminderSummary } from './billingService';

export type CustomerPlan = 'free' | 'basic' | 'pro';
export type CustomerPlanStatus = 'trial' | 'active' | 'past_due' | 'cancelled';
export type OnboardingCallStatus = 'scheduled' | 'cancelled' | null;

export interface CustomerUsageMetric {
  used: number;
  limit: number | null;
}

export interface CustomerRow {
  CustomerID: string;
  Name: string;
  Plan: CustomerPlan;
  PlanStatus: CustomerPlanStatus;
  PaidUntil: string | null;
  RazorpayCustomerId?: string | null;
  RazorpaySubscriptionId?: string | null;
  OnboardingCallBookedAt: string | null;
  OnboardingCallTime: string | null;
  OnboardingCallMeetingLink: string | null;
  OnboardingCallStatus: OnboardingCallStatus;
  onboardingProgress?: CustomerOnboardingProgress | null;
  trialReminders?: TrialReminderSummary | null;
  CreatedAt?: string;
  usage?: {
    servers: CustomerUsageMetric;
    users: CustomerUsageMetric;
  };
}

export interface SuperAdminLoginResponse {
  message?: string;
  mfaRequired?: boolean;
  SuperAdminID?: string;
  otpExpiresInSeconds?: number;
  token?: string;
}

export interface SuperAdminVerifyOtpResponse {
  message?: string;
  token?: string;
  expiresAt?: string;
  expiresInSeconds?: number;
}

function assertNotDemo(): void {
  if (isPublicDemo()) {
    throw new Error('SuperAdmin customer management is disabled in public demo mode.');
  }
}

function superAdminHeaders(): Record<string, string> {
  let token = '';
  try {
    token = localStorage.getItem(AUTH_CONFIG.SUPER_ADMIN_TOKEN_KEY) || '';
  } catch {
    token = '';
  }
  return {
    'Content-Type': 'application/json',
    [AUTH_CONFIG.TOKEN_HEADER]: token,
  };
}

function setSuperAdminToken(token?: string): void {
  if (!token) return;
  try {
    localStorage.setItem(AUTH_CONFIG.SUPER_ADMIN_TOKEN_KEY, token);
  } catch {
    /* ignore restricted browser storage */
  }
}

export const accountService = {
  async superAdminLogin(payload: {
    SuperAdminEmail: string;
    SuperAdminPassword: string;
  }): Promise<SuperAdminLoginResponse> {
    assertNotDemo();
    const response = await axios.post<SuperAdminLoginResponse>(
      `${BACKEND_URL}${API_ENDPOINTS.SUPER_ADMIN_LOGIN}`,
      payload,
      { headers: { 'Content-Type': 'application/json' } }
    );
    setSuperAdminToken(response.data?.token);
    return response.data;
  },

  async superAdminVerifyOtp(payload: {
    SuperAdminID: string;
    OtpCode: string;
  }): Promise<SuperAdminVerifyOtpResponse> {
    assertNotDemo();
    const response = await axios.post<SuperAdminVerifyOtpResponse>(
      `${BACKEND_URL}${API_ENDPOINTS.SUPER_ADMIN_VERIFY_OTP}`,
      payload,
      { headers: { 'Content-Type': 'application/json' } }
    );
    setSuperAdminToken(response.data?.token);
    return response.data;
  },

  clearSuperAdminSession(): void {
    try {
      localStorage.removeItem(AUTH_CONFIG.SUPER_ADMIN_TOKEN_KEY);
    } catch {
      /* ignore restricted browser storage */
    }
  },

  hasSuperAdminSession(): boolean {
    if (isPublicDemo()) return false;
    try {
      return Boolean(localStorage.getItem(AUTH_CONFIG.SUPER_ADMIN_TOKEN_KEY));
    } catch {
      return false;
    }
  },

  async listCustomers(): Promise<{ customers: CustomerRow[] }> {
    assertNotDemo();
    const response = await axios.get<{ customers: CustomerRow[] }>(
      `${BACKEND_URL}${API_ENDPOINTS.SUPER_ADMIN_CUSTOMERS}`,
      { headers: superAdminHeaders() }
    );
    return response.data;
  },

  async createCustomer(payload: {
    Name: string;
    Plan?: CustomerPlan;
    PlanStatus?: CustomerPlanStatus;
    PaidUntil?: string | null;
  }): Promise<{ customer: CustomerRow }> {
    assertNotDemo();
    const response = await axios.post<{ customer: CustomerRow }>(
      `${BACKEND_URL}${API_ENDPOINTS.SUPER_ADMIN_CUSTOMERS}`,
      payload,
      { headers: superAdminHeaders() }
    );
    return response.data;
  },

  async updateCustomer(
    customerId: string,
    payload: {
      Name?: string;
      Plan?: CustomerPlan;
      PlanStatus?: CustomerPlanStatus;
      PaidUntil?: string | null;
    }
  ): Promise<{ customer: CustomerRow }> {
    assertNotDemo();
    const url = API_ENDPOINTS.SUPER_ADMIN_CUSTOMER.replace(
      ':customerId',
      encodeURIComponent(customerId)
    );
    const response = await axios.put<{ customer: CustomerRow }>(
      `${BACKEND_URL}${url}`,
      payload,
      { headers: superAdminHeaders() }
    );
    return response.data;
  },

  async getCustomerTrialReminders(customerId: string): Promise<TrialReminderSummary> {
    assertNotDemo();
    const url = API_ENDPOINTS.SUPER_ADMIN_CUSTOMER_TRIAL_REMINDERS.replace(
      ':customerId',
      encodeURIComponent(customerId)
    );
    const response = await axios.get<TrialReminderSummary>(
      `${BACKEND_URL}${url}`,
      { headers: superAdminHeaders() }
    );
    return response.data;
  },
};
