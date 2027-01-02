import apiClient from '../client';
import { API_ENDPOINTS } from '../../config/config';

export type WatchlistItemType = 'domain' | 'ip' | 'actor' | 'cve';
export type WatchlistTrigger = 'new_source' | 'severity_change' | 'threat_change';

export interface WatchlistItem {
  ItemId: string;
  ItemType: WatchlistItemType;
  Value: string;
  Triggers: WatchlistTrigger[];
  State: Record<string, { severity: string; threat: string }>;
  LastCheckedAt: string | null;
  CreatedAt: string;
}

export interface WatchlistMatch {
  MatchId: string;
  ItemId: string;
  Severity: string;
  Changes: Array<{ trigger: WatchlistTrigger; source: string; from?: string; to: string }>;
  CreatedAt: string;
}

const itemUrl = (itemId: string) => API_ENDPOINTS.WATCHLIST_ITEM.replace(':itemId', encodeURIComponent(itemId));

export const watchlistService = {
  async list(): Promise<{ items: WatchlistItem[]; matches: WatchlistMatch[] }> {
    const response = await apiClient.get(API_ENDPOINTS.WATCHLISTS);
    return response.data;
  },

  async add(input: { type: WatchlistItemType; value: string; triggers: WatchlistTrigger[] }): Promise<void> {
    await apiClient.post(API_ENDPOINTS.WATCHLISTS, input);
  },

  async updateTriggers(itemId: string, triggers: WatchlistTrigger[]): Promise<void> {
    await apiClient.patch(itemUrl(itemId), { triggers });
  },

  async remove(itemId: string): Promise<void> {
    await apiClient.delete(itemUrl(itemId));
  },
};
