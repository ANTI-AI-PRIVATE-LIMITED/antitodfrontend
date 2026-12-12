import axios from 'axios';
import { API_ENDPOINTS, AUTH_CONFIG, BACKEND_URL } from '../../config/config';
import { isPublicDemo } from '../../src/utils/demoMode';

export type CampaignPlatform = 'producthunt' | 'twitter' | 'linkedin' | 'reddit' | 'hackernews' | 'other';
export type CampaignStatus = 'active' | 'paused';

export interface CampaignRow {
  CampaignId: string;
  Name: string;
  Platform: CampaignPlatform;
  Slug: string;
  UtmSource: string;
  UtmMedium: string;
  UtmCampaign: string;
  LandingUrl: string;
  Status: CampaignStatus;
  CreatedAt?: string;
  trackingLink: string;
  stats: {
    clicks: number;
    pageviews: number;
    signups: number;
    ctr: number;
    conversionRate: number;
  };
}

function assertNotDemo(): void {
  if (isPublicDemo()) {
    throw new Error('Campaign management is disabled in public demo mode.');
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

export const campaignService = {
  async listCampaigns(): Promise<{ campaigns: CampaignRow[] }> {
    assertNotDemo();
    const response = await axios.get<{ campaigns: CampaignRow[] }>(
      `${BACKEND_URL}${API_ENDPOINTS.MARKETING_CAMPAIGNS}`,
      { headers: superAdminHeaders() }
    );
    return response.data;
  },

  async createCampaign(payload: {
    Name: string;
    Platform: CampaignPlatform;
    LandingUrl?: string;
  }): Promise<{ campaign: CampaignRow; trackingLink: string }> {
    assertNotDemo();
    const response = await axios.post<{ campaign: CampaignRow; trackingLink: string }>(
      `${BACKEND_URL}${API_ENDPOINTS.MARKETING_CAMPAIGNS}`,
      payload,
      { headers: superAdminHeaders() }
    );
    return response.data;
  },

  async updateCampaignStatus(
    campaignId: string,
    status: CampaignStatus
  ): Promise<{ campaign: CampaignRow }> {
    assertNotDemo();
    const url = API_ENDPOINTS.MARKETING_CAMPAIGN_STATUS.replace(
      ':campaignId',
      encodeURIComponent(campaignId)
    );
    const response = await axios.put<{ campaign: CampaignRow }>(
      `${BACKEND_URL}${url}`,
      { Status: status },
      { headers: superAdminHeaders() }
    );
    return response.data;
  },

  /** The Slug is intentionally not editable here — it's the public link, already posted externally. */
  async updateCampaign(
    campaignId: string,
    payload: { Name?: string; Platform?: CampaignPlatform; LandingUrl?: string }
  ): Promise<{ campaign: CampaignRow }> {
    assertNotDemo();
    const url = API_ENDPOINTS.MARKETING_CAMPAIGN.replace(':campaignId', encodeURIComponent(campaignId));
    const response = await axios.put<{ campaign: CampaignRow }>(`${BACKEND_URL}${url}`, payload, {
      headers: superAdminHeaders(),
    });
    return response.data;
  },

  async deleteCampaign(campaignId: string): Promise<void> {
    assertNotDemo();
    const url = API_ENDPOINTS.MARKETING_CAMPAIGN.replace(':campaignId', encodeURIComponent(campaignId));
    await axios.delete(`${BACKEND_URL}${url}`, { headers: superAdminHeaders() });
  },
};
