import apiClient from '../client';
import { API_ENDPOINTS } from '../../config/config';
import { isPublicDemo } from '../../src/utils/demoMode';
import {
  DEMO_CUSTOMER_ONBOARDING_PROGRESS,
  DEMO_STAFF_ONBOARDING_FUNNEL,
} from '../../src/data/demo/onboarding';

export type OnboardingStepKey =
  | 'email_verification'
  | 'server_connection'
  | 'first_event';

export type OnboardingStage =
  | 'pending_email_verification'
  | 'pending_server_connection'
  | 'pending_first_event'
  | 'activated';

export interface OnboardingMilestoneStep {
  key: OnboardingStepKey;
  label: string;
  description: string;
  completed: boolean;
  completedAt: string | null;
  serverId: string | null;
}

export interface CustomerOnboardingProgress {
  customerId: string;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  firstServerConnected: boolean;
  firstServerConnectedAt: string | null;
  firstServerId: string | null;
  firstEventReceived: boolean;
  firstEventReceivedAt: string | null;
  firstEventServerId: string | null;
  completedSteps: number;
  totalSteps: 3;
  percent: number;
  stage: OnboardingStage;
  stageLabel: string;
  stoppedAt: OnboardingStepKey | null;
  steps: OnboardingMilestoneStep[];
}

export interface StaffCustomerOnboardingSummary extends CustomerOnboardingProgress {
  customerName: string;
  plan: string;
  planStatus: string;
  createdAt: string | null;
  primaryEmail: string | null;
}

export interface CustomerOnboardingResponse {
  platform: boolean;
  customerId?: string;
  onboardingProgress: CustomerOnboardingProgress | null;
}

export interface StaffOnboardingOverviewResponse {
  customers: StaffCustomerOnboardingSummary[];
  counts: {
    total: number;
    pending_email_verification: number;
    pending_server_connection: number;
    pending_first_event: number;
    activated: number;
  };
}

export const onboardingService = {
  async getProgress(): Promise<CustomerOnboardingResponse> {
    if (isPublicDemo()) {
      return {
        platform: false,
        customerId: DEMO_CUSTOMER_ONBOARDING_PROGRESS.customerId,
        onboardingProgress: DEMO_CUSTOMER_ONBOARDING_PROGRESS,
      };
    }
    const response = await apiClient.get<CustomerOnboardingResponse>(
      API_ENDPOINTS.ONBOARDING_PROGRESS
    );
    return response.data;
  },

  async listStaffProgress(params?: {
    stage?: string;
    stoppedAt?: string;
    search?: string;
  }): Promise<StaffOnboardingOverviewResponse> {
    if (isPublicDemo()) {
      return DEMO_STAFF_ONBOARDING_FUNNEL;
    }
    const response = await apiClient.get<StaffOnboardingOverviewResponse>(
      API_ENDPOINTS.STAFF_ONBOARDING,
      { params }
    );
    return response.data;
  },
};
