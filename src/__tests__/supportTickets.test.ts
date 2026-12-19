import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import api from '../../api/client';
import { ticketService, buildTicketPath } from '../../api/services/ticketService';
import { findNavItem, isNavItemAllowed } from '../data/navigation';
import { routeForView, viewForPath, isKnownRoute } from '../data/routes';
import { formatBytes, priorityBadgeClass, statusBadgeClass } from '../components/tickets/ticketUiHelpers';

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
      'POST /AdminRoutes/staff/tickets/tkt-1/note',
      'POST /AdminRoutes/staff/tickets/tkt-1/reply',
      'PATCH /AdminRoutes/staff/tickets/tkt-1/resolve',
    ]);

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
});
