import api from '../client';
import { API_ENDPOINTS } from '../../config/config';
import type { CustomerOnboardingProgress } from './onboardingService';

export type TicketStatus =
  | 'new'
  | 'assigned'
  | 'waiting_on_customer'
  | 'resolved'
  | 'closed'
  | 'reopened';

export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent';

export type TicketMessageType = 'reply' | 'internal_note';

export interface TicketAttachment {
  id: string;
  message_id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  redacted: boolean;
  redaction_summary: {
    totalRedactions: number;
    counts: Record<string, number>;
    method: string;
    redactedBeforeStorage: boolean;
  } | null;
  download_path: string;
  created_at: string;
}

export interface CustomerTicketMessage {
  id: string;
  ticket_id: string;
  seq: number;
  message_type: 'reply';
  author_role: 'customer' | 'staff';
  author_label: string;
  body: string;
  created_at: string;
  attachments: TicketAttachment[];
}

export interface CustomerTicket {
  id: string;
  reference_code: string;
  account_id: string;
  subject: string;
  status: TicketStatus;
  display_status: string;
  priority: TicketPriority;
  reply_count: number;
  can_reply: boolean;
  can_reopen: boolean;
  reopened_at: string | null;
  resolved_at: string | null;
  closes_at: string | null;
  closed_at: string | null;
  last_activity_at: string;
  created_at: string;
  updated_at: string;
  account_onboarding?: CustomerOnboardingProgress | null;
}

export interface StaffTicketMessage {
  id: string;
  ticket_id: string;
  seq: number;
  message_type: TicketMessageType;
  author_id: string;
  author_email: string;
  author_role: 'customer' | 'staff';
  body: string;
  created_at: string;
  attachments: TicketAttachment[];
}

export interface StaffTicket {
  id: string;
  reference_code: string;
  account_id: string;
  account_name: string | null;
  created_by_id: string;
  created_by_email: string;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  assignee_id: string | null;
  assignee_email: string | null;
  reply_count: number;
  internal_note_count: number;
  reopened_at: string | null;
  resolved_at: string | null;
  closes_at: string | null;
  closed_at: string | null;
  last_activity_at: string;
  created_at: string;
  updated_at: string;
  account_onboarding?: CustomerOnboardingProgress | null;
}

export interface TicketAuditEntry {
  AuditId: string;
  Action: string;
  ActorAdminID: string;
  ActorEmail: string;
  Summary: string;
  createdAt: string | null;
}

export function buildTicketPath(template: string, params: Record<string, string>): string {
  let out = template;
  for (const [key, value] of Object.entries(params)) {
    out = out.replace(`:${key}`, encodeURIComponent(value));
  }
  return out;
}

function buildMessagePayload(fields: Record<string, string | undefined>, files?: File[]) {
  if (files && files.length > 0) {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) {
      if (v !== undefined) form.append(k, v);
    }
    for (const file of files) {
      form.append('files', file);
    }
    return {
      data: form,
      config: { headers: { 'Content-Type': undefined as unknown as string } },
    };
  }
  const json: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) json[k] = v;
  }
  return { data: json, config: undefined };
}

export const ticketService = {
  async listCustomerTickets(status?: string): Promise<CustomerTicket[]> {
    const res = await api.get<{ tickets: CustomerTicket[] }>(API_ENDPOINTS.TICKETS, {
      params: status && status !== 'all' ? { status } : undefined,
    });
    return res.data.tickets || [];
  },

  async createCustomerTicket(input: {
    subject: string;
    body: string;
    priority: TicketPriority;
    files?: File[];
  }): Promise<{ ticket: CustomerTicket; messages: CustomerTicketMessage[] }> {
    const { data, config } = buildMessagePayload(
      { subject: input.subject, body: input.body, priority: input.priority },
      input.files
    );
    const res = await api.post<{ ticket: CustomerTicket; messages: CustomerTicketMessage[] }>(
      API_ENDPOINTS.TICKETS,
      data,
      config
    );
    return res.data;
  },

  async getCustomerTicket(
    ticketId: string
  ): Promise<{ ticket: CustomerTicket; messages: CustomerTicketMessage[] }> {
    const res = await api.get<{ ticket: CustomerTicket; messages: CustomerTicketMessage[] }>(
      buildTicketPath(API_ENDPOINTS.TICKET_DETAIL, { id: ticketId })
    );
    return res.data;
  },

  async replyCustomerTicket(
    ticketId: string,
    input: { body: string; files?: File[] }
  ): Promise<{ ticket: CustomerTicket; message: CustomerTicketMessage }> {
    const { data, config } = buildMessagePayload({ body: input.body }, input.files);
    const res = await api.post<{ ticket: CustomerTicket; message: CustomerTicketMessage }>(
      buildTicketPath(API_ENDPOINTS.TICKET_REPLY, { id: ticketId }),
      data,
      config
    );
    return res.data;
  },

  async reopenCustomerTicket(
    ticketId: string,
    reason?: string
  ): Promise<{ ticket: CustomerTicket; message: CustomerTicketMessage | null }> {
    const res = await api.patch<{ ticket: CustomerTicket; message: CustomerTicketMessage | null }>(
      buildTicketPath(API_ENDPOINTS.TICKET_REOPEN, { id: ticketId }),
      reason ? { body: reason } : {}
    );
    return res.data;
  },

  async downloadAttachment(
    audience: 'customer' | 'staff',
    ticketId: string,
    attachmentId: string,
    filename: string
  ): Promise<void> {
    const template =
      audience === 'staff' ? API_ENDPOINTS.STAFF_TICKET_ATTACHMENT : API_ENDPOINTS.TICKET_ATTACHMENT;
    const url = buildTicketPath(template, { id: ticketId, attachmentId });
    const res = await api.get<Blob>(url, { responseType: 'blob' });
    const blobUrl = URL.createObjectURL(res.data);
    try {
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  },

  async listStaffTickets(params?: {
    status?: string;
    assignee?: string;
    priority?: string;
    search?: string;
  }): Promise<StaffTicket[]> {
    const res = await api.get<{ tickets: StaffTicket[] }>(API_ENDPOINTS.STAFF_TICKETS, { params });
    return res.data.tickets || [];
  },

  async getStaffTicket(ticketId: string): Promise<{
    ticket: StaffTicket;
    messages: StaffTicketMessage[];
    auditLogs: TicketAuditEntry[];
  }> {
    const res = await api.get<{
      ticket: StaffTicket;
      messages: StaffTicketMessage[];
      auditLogs: TicketAuditEntry[];
    }>(buildTicketPath(API_ENDPOINTS.STAFF_TICKET_DETAIL, { id: ticketId }));
    return res.data;
  },

  async claimStaffTicket(ticketId: string, options?: { reassign?: boolean }): Promise<StaffTicket> {
    const res = await api.patch<{ ticket: StaffTicket }>(
      buildTicketPath(API_ENDPOINTS.STAFF_TICKET_CLAIM, { id: ticketId }),
      options?.reassign ? { reassign: true } : {}
    );
    return res.data.ticket;
  },

  async addStaffInternalNote(
    ticketId: string,
    input: { body: string; files?: File[] }
  ): Promise<{ ticket: StaffTicket; message: StaffTicketMessage }> {
    const { data, config } = buildMessagePayload({ body: input.body }, input.files);
    const res = await api.post<{ ticket: StaffTicket; message: StaffTicketMessage }>(
      buildTicketPath(API_ENDPOINTS.STAFF_TICKET_NOTE, { id: ticketId }),
      data,
      config
    );
    return res.data;
  },

  async replyStaffTicket(
    ticketId: string,
    input: { body: string; files?: File[] }
  ): Promise<{ ticket: StaffTicket; message: StaffTicketMessage }> {
    const { data, config } = buildMessagePayload({ body: input.body }, input.files);
    const res = await api.post<{ ticket: StaffTicket; message: StaffTicketMessage }>(
      buildTicketPath(API_ENDPOINTS.STAFF_TICKET_REPLY, { id: ticketId }),
      data,
      config
    );
    return res.data;
  },

  async resolveStaffTicket(ticketId: string, resolutionReply?: string): Promise<StaffTicket> {
    const res = await api.patch<{ ticket: StaffTicket }>(
      buildTicketPath(API_ENDPOINTS.STAFF_TICKET_RESOLVE, { id: ticketId }),
      resolutionReply ? { resolutionReply } : {}
    );
    return res.data.ticket;
  },
};
