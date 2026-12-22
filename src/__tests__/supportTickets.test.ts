import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import api from '../../api/client';
import * as AuthContextModule from '../../contexts/AuthContext';
import { ticketService, buildTicketPath } from '../../api/services/ticketService';
import { findNavItem, isNavItemAllowed } from '../data/navigation';
import { routeForView, viewForPath, isKnownRoute } from '../data/routes';
import {
  TicketAttachmentList,
  formatBytes,
  priorityBadgeClass,
  statusBadgeClass,
} from '../components/tickets/ticketUiHelpers';
import SupportTicketsPage from '../pages/SupportTicketsPage';
import StaffSupportQueuePage from '../pages/StaffSupportQueuePage';
import { HelpView } from '../../components/views/HelpView';

const ROOT = path.resolve(__dirname, '../..');
const spies: Array<{ mockRestore: () => void }> = [];

afterEach(() => {
  while (spies.length) spies.pop()?.mockRestore();
});

function readRel(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Support Ticket Workflow UI & Client Services (#35 Customer + #48 Staff Queue)', () => {
  test('registers /support-tickets for customers/demo and restricts /support-queue to platform staff only', () => {
    const custItem = findNavItem('support_tickets');
    const staffItem = findNavItem('support_queue');

    expect(custItem).toBeDefined();
    expect(custItem?.platformOnly).toBeUndefined();
    expect(routeForView('support_tickets')).toBe('/support-tickets');
    expect(viewForPath('/support-tickets')).toBe('support_tickets');
    expect(isKnownRoute('/support-tickets')).toBe(true);

    expect(staffItem).toBeDefined();
    expect(staffItem?.platformOnly).toBe(true);
    expect(routeForView('support_queue')).toBe('/support-queue');
    expect(viewForPath('/support-queue')).toBe('support_queue');
    expect(isKnownRoute('/support-queue')).toBe(true);

    expect(
      isNavItemAllowed(custItem!, { permissions: [], permissionsLoaded: true, isDemo: false, isCustomer: true })
    ).toBe(true);
    expect(
      isNavItemAllowed(staffItem!, { permissions: [], permissionsLoaded: true, isDemo: false, isCustomer: true })
    ).toBe(false);
    expect(
      isNavItemAllowed(staffItem!, { permissions: [], permissionsLoaded: true, isDemo: true, isCustomer: false })
    ).toBe(false);
    expect(
      isNavItemAllowed(staffItem!, { permissions: [], permissionsLoaded: true, isDemo: false, isCustomer: false })
    ).toBe(true);
  });

  test('ticketService encodes URL params and calls customer & staff endpoints cleanly', async () => {
    expect(buildTicketPath('/AdminRoutes/tickets/:id/attachments/:attachmentId', {
      id: 'abc-123',
      attachmentId: 'att/1',
    })).toBe('/AdminRoutes/tickets/abc-123/attachments/att%2F1');

    const calls: Array<{ method: string; url: string; data?: any; config?: any }> = [];
    spies.push(
      spyOn(api, 'get').mockImplementation(async (url: string, config?: any) => {
        calls.push({ method: 'GET', url, config });
        return { data: { tickets: [], ticket: {}, messages: [], auditLogs: [] } } as any;
      }),
      spyOn(api, 'post').mockImplementation(async (url: string, data?: any, config?: any) => {
        calls.push({ method: 'POST', url, data, config });
        return { data: { ticket: {}, messages: [], message: {} } } as any;
      }),
      spyOn(api, 'patch').mockImplementation(async (url: string, data?: any) => {
        calls.push({ method: 'PATCH', url, data });
        return { data: { ticket: {}, message: null } } as any;
      })
    );

    await ticketService.listCustomerTickets('waiting_on_customer');
    await ticketService.createCustomerTicket({ subject: 'Subj', body: 'Body', priority: 'high' });
    await ticketService.getCustomerTicket('tkt-1');
    await ticketService.replyCustomerTicket('tkt-1', { body: 'Cust reply' });
    await ticketService.reopenCustomerTicket('tkt-1', 'Still happening');

    await ticketService.listStaffTickets({ status: 'open', assignee: 'me' });
    await ticketService.getStaffTicket('tkt-1');
    await ticketService.claimStaffTicket('tkt-1');
    await ticketService.claimStaffTicket('tkt-1', { reassign: true });
    await ticketService.addStaffInternalNote('tkt-1', { body: 'Private note' });
    await ticketService.replyStaffTicket('tkt-1', { body: 'Public reply' });
    await ticketService.resolveStaffTicket('tkt-1', 'Fixed');

    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET /AdminRoutes/tickets',
      'POST /AdminRoutes/tickets',
      'GET /AdminRoutes/tickets/tkt-1',
      'POST /AdminRoutes/tickets/tkt-1/reply',
      'PATCH /AdminRoutes/tickets/tkt-1/reopen',
      'GET /AdminRoutes/staff/tickets',
      'GET /AdminRoutes/staff/tickets/tkt-1',
      'PATCH /AdminRoutes/staff/tickets/tkt-1/claim',
      'PATCH /AdminRoutes/staff/tickets/tkt-1/claim',
      'POST /AdminRoutes/staff/tickets/tkt-1/note',
      'POST /AdminRoutes/staff/tickets/tkt-1/reply',
      'PATCH /AdminRoutes/staff/tickets/tkt-1/resolve',
    ]);
    const reassignCall = calls.find((c, i) => i === 8);
    expect(reassignCall?.data).toEqual({ reassign: true });

    // Multipart upload overrides default application/json header so boundary is generated cleanly
    const mockFile = new File(['ip\n10.0.0.1\n'], 'evidence.csv', { type: 'text/csv' });
    await ticketService.createCustomerTicket({
      subject: 'With file',
      body: 'Check log',
      priority: 'normal',
      files: [mockFile],
    });
    const uploadCall = calls[calls.length - 1];
    expect(uploadCall.data).toBeInstanceOf(FormData);
    expect(uploadCall.config?.headers?.['Content-Type']).toBeUndefined();
  });

  test('UI wiring preserves mailto scopes, exposes Support Tickets from Help, and separates staff internal notes cleanly', () => {
    const helpSrc = readRel('components/views/HelpView.tsx');
    expect(helpSrc).toContain("onNavigate('support_tickets')");

    // Billing Contact Sales and pre-login footer remain untouched per design decision
    const billingSrc = readRel('components/views/BillingView.tsx');
    expect(billingSrc).toContain('salesMailto');
    const footerSrc = readRel('components/views/beta/BetaPricingFaqFooter.tsx');
    expect(footerSrc).toContain('mailto:support@antiai.ltd');

    // Customer view displays server-redacted attachments and reopen CTA without staff-only internal_note UI
    const custSrc = readRel('src/pages/SupportTicketsPage.tsx');
    expect(custSrc).toContain('Reopen Ticket');
    expect(custSrc).not.toContain('addStaffInternalNote');
    expect(custSrc).not.toContain('internal_note');

    // Staff queue view maintains distinct Public Reply vs Internal Note composer and renders #33 audit trail
    const staffSrc = readRel('src/pages/StaffSupportQueuePage.tsx');
    expect(staffSrc).toContain('INTERNAL STAFF NOTE');
    expect(staffSrc).toContain('addStaffInternalNote');
    expect(staffSrc).toContain('replyStaffTicket');
    expect(staffSrc).toContain('Security Activity History');

    // Audit view supports ticket target filtering alongside RBAC targets
    const acSrc = readRel('components/views/AccessControlView.tsx');
    expect(acSrc).toContain("l.TargetType === 'ticket'");

    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(priorityBadgeClass('urgent')).toContain('text-red-400');
    expect(statusBadgeClass('resolved')).toContain('text-emerald-400');
  });

  test('renders SupportTicketsPage, StaffSupportQueuePage, TicketAttachmentList, and HelpView without errors', () => {
    const mockAuthBase = {
      token: 'tok',
      initialized: true,
      isAuthenticated: true,
      permissions: [],
      groups: [],
      permissionsLoaded: true,
      can: () => true,
      canAny: () => true,
      saveToken: () => {},
      removeToken: () => {},
      refreshPermissions: async () => {},
    };

    const useAuthSpy = spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      ...mockAuthBase,
      isDemo: true,
      admin: { AdminID: 'demo', AdminEmail: 'demo@antitode.io', CustomerID: null, isDemo: true },
      account: null,
    });
    spies.push(useAuthSpy);

    const demoHtml = renderToStaticMarkup(React.createElement(SupportTicketsPage, { onNavigate: () => {} }));
    expect(demoHtml).toContain('Support Tickets');
    expect(demoHtml).toContain('Read-only public demo preview');

    // Staff session visiting customer SupportTicketsPage sees redirect card to Support Queue
    useAuthSpy.mockReturnValue({
      ...mockAuthBase,
      isDemo: false,
      admin: { AdminID: 'staff-1', AdminEmail: 'sec@antitode.io', CustomerID: null },
      account: null,
    });
    const staffRedirectHtml = renderToStaticMarkup(
      React.createElement(SupportTicketsPage, { onNavigate: () => {} })
    );
    expect(staffRedirectHtml).toContain('Platform Staff Session');
    expect(staffRedirectHtml).toContain('Open Staff Support Queue');

    // Staff Queue renders filters and queue shell cleanly
    const staffQueueHtml = renderToStaticMarkup(React.createElement(StaffSupportQueuePage));
    expect(staffQueueHtml).toContain('Platform Support Queue');
    expect(staffQueueHtml).toContain('PRIORITY / AGE QUEUE');
    expect(staffQueueHtml).toContain('Unassigned Only');

    // Customer tenant session renders SupportTicketsPage workspace
    useAuthSpy.mockReturnValue({
      ...mockAuthBase,
      isDemo: false,
      admin: { AdminID: 'adm-1', AdminEmail: 'cust@acme.io', CustomerID: 'cust-1' },
      account: { CustomerID: 'cust-1', Name: 'Acme', Plan: 'pro', PlanStatus: 'active' } as any,
    });
    const customerHtml = renderToStaticMarkup(
      React.createElement(SupportTicketsPage, { onNavigate: () => {} })
    );
    expect(customerHtml).toContain('YOUR TICKETS');
    expect(customerHtml).toContain('New Ticket');

    // Attachment chip renders redacted badge
    const attHtml = renderToStaticMarkup(
      React.createElement(TicketAttachmentList, {
        attachments: [
          {
            id: 'att-1',
            message_id: 'msg-1',
            original_name: 'evidence.csv',
            mime_type: 'text/csv',
            size_bytes: 2048,
            redacted: true,
            redaction_summary: {
              totalRedactions: 4,
              counts: { email: 2, privateIp: 2 },
              method: 'text_regex',
              redactedBeforeStorage: true,
            },
            download_path: '/AdminRoutes/tickets/t1/attachments/att-1',
            created_at: '2026-12-19T00:00:00.000Z',
          },
        ],
        onDownload: () => {},
      })
    );
    expect(attHtml).toContain('evidence.csv');
    expect(attHtml).toContain('Redacted (4)');

    // HelpView exposes Support Tickets navigation button
    const helpHtml = renderToStaticMarkup(React.createElement(HelpView, { onNavigate: () => {} }));
    expect(helpHtml).toContain('Open Support Tickets');
  });
});
