import apiClient from '../client';
import { API_ENDPOINTS } from '../../config/config';

export type NotificationCategory =
  | 'health'
  | 'agent'
  | 'threat'
  | 'watchlist'
  | 'ticket'
  | 'system';

export type NotificationSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export interface NotificationInboxItem {
  NotificationId: string;
  CustomerID: string | null;
  TargetAdminID: string | null;
  Category: NotificationCategory;
  Severity: NotificationSeverity;
  EventType: string;
  Title: string;
  Message: string;
  SourceType: string | null;
  SourceId: string | null;
  LinkPath: string | null;
  LinkLabel: string | null;
  RequiredPermission: string | null;
  Metadata: Record<string, unknown> | null;
  CreatedAt: string;
  read: boolean;
  readAt: string | null;
}

export interface NotificationUnreadSummary {
  unreadCount: number;
  bySeverity: Record<NotificationSeverity, number>;
  byCategory: Record<NotificationCategory, number>;
  latestAt: string | null;
}

export interface NotificationListResponse extends NotificationUnreadSummary {
  notifications: NotificationInboxItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface NotificationListParams {
  category?: string;
  severity?: string;
  unreadOnly?: boolean;
  search?: string;
  limit?: number;
  offset?: number;
}

export interface MarkReadResponse extends NotificationUnreadSummary {
  message: string;
  notificationId: string;
  readAt: string;
}

export interface MarkAllReadResponse extends NotificationUnreadSummary {
  message: string;
  updated: number;
  readAt: string;
}

export const notificationsService = {
  async list(params: NotificationListParams = {}): Promise<NotificationListResponse> {
    const response = await apiClient.get<NotificationListResponse>(
      API_ENDPOINTS.NOTIFICATIONS_LIST,
      { params }
    );
    return response.data;
  },

  async getUnreadCount(): Promise<NotificationUnreadSummary> {
    const response = await apiClient.get<NotificationUnreadSummary>(
      API_ENDPOINTS.NOTIFICATIONS_UNREAD_COUNT
    );
    return response.data;
  },

  async markRead(notificationId: string): Promise<MarkReadResponse> {
    const url = API_ENDPOINTS.NOTIFICATION_READ.replace(
      ':notificationId',
      encodeURIComponent(notificationId)
    );
    const response = await apiClient.post<MarkReadResponse>(url, {});
    return response.data;
  },

  async markAllRead(category?: string): Promise<MarkAllReadResponse> {
    const response = await apiClient.post<MarkAllReadResponse>(
      API_ENDPOINTS.NOTIFICATIONS_READ_ALL,
      category && category !== 'all' ? { category } : {}
    );
    return response.data;
  },
};
