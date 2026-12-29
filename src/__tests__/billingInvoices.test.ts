import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import api from '../../api/client';
import { API_ENDPOINTS } from '../../config/config';
import {
  billingService,
  buildInvoiceEndpoint,
  formatPaiseCurrency,
} from '../../api/services/billingService';
import { DEMO_BILLING_INVOICES } from '../data/demo/governanceAndBilling';
import { buildDemoReceiptPdfString } from '../utils/receiptPdfGenerator';

const REPO_ROOT = path.resolve(import.meta.dir, '../..');

describe('Feature 10: Invoices, Reconciliation & Downloadable Receipts (Frontend)', () => {
  const spies: Array<{ mockRestore: () => void }> = [];

  afterEach(() => {
    while (spies.length) spies.pop()?.mockRestore();
  });

  test('API_ENDPOINTS and helpers cover all billing invoice & receipt routes', () => {
    expect(API_ENDPOINTS.BILLING_INVOICES).toBe('/AdminRoutes/billing/invoices');
    expect(API_ENDPOINTS.BILLING_INVOICES_RECONCILE).toBe('/AdminRoutes/billing/invoices/reconcile');
    expect(API_ENDPOINTS.BILLING_INVOICE_DETAIL).toBe('/AdminRoutes/billing/invoices/:invoiceId');
    expect(API_ENDPOINTS.BILLING_INVOICE_RECEIPT).toBe('/AdminRoutes/billing/invoices/:invoiceId/receipt');
    expect(API_ENDPOINTS.BILLING_INVOICE_ADJUSTMENTS).toBe('/AdminRoutes/billing/invoices/:invoiceId/adjustments');

    expect(buildInvoiceEndpoint(API_ENDPOINTS.BILLING_INVOICE_RECEIPT, 'inv/abc 1')).toBe(
      '/AdminRoutes/billing/invoices/inv%2Fabc%201/receipt'
    );
    expect(formatPaiseCurrency(1450000, 'INR')).toBe('₹14,500');
    expect(formatPaiseCurrency(250050, 'INR')).toBe('₹2,500.50');
    expect(formatPaiseCurrency(9900, 'USD')).toBe('USD 99.00');
  });

  test('billingService lists, reconciles, and downloads PDF receipts with Blob error parsing', async () => {
    spies.push(
      spyOn(api, 'get').mockResolvedValueOnce({
        data: DEMO_BILLING_INVOICES,
      } as never),
      spyOn(api, 'post').mockResolvedValueOnce({
        data: { ...DEMO_BILLING_INVOICES, reconciledCount: 2, gatewayConfigured: true },
      } as never)
    );

    const listed = await billingService.listInvoices({ status: 'paid' });
    expect(listed.invoices).toHaveLength(3);
    expect(listed.summary.reconciledCount).toBe(2);

    const synced = await billingService.reconcileInvoices({ paymentId: 'pay_DemoRzpDec2026' });
    expect(synced.reconciledCount).toBe(2);
    expect(synced.gatewayConfigured).toBe(true);

    // Verify 409 JSON wrapped inside an Axios response Blob surfaces the clean backend message
    const errBlob = new Blob(
      [JSON.stringify({ message: 'Transaction must be reconciled before receipt download.' })],
      { type: 'application/json' }
    );
    spies.push(
      spyOn(api, 'get').mockRejectedValueOnce({
        response: { data: errBlob },
      } as never)
    );

    await expect(billingService.downloadReceipt('inv-pending-1')).rejects.toThrow(
      'Transaction must be reconciled before receipt download.'
    );
  });

  test('billingService.downloadReceipt triggers browser PDF download when server returns PDF Blob', async () => {
    const originalDoc = (globalThis as any).document;
    const originalCreateObjectURL = (URL as any).createObjectURL;
    const originalRevokeObjectURL = (URL as any).revokeObjectURL;

    let clickedDownload = '';
    let removed = false;
    const fakeAnchor = {
      href: '',
      download: '',
      click: () => {
        clickedDownload = fakeAnchor.download;
      },
      remove: () => {
        removed = true;
      },
    };

    (globalThis as any).document = {
      createElement: () => fakeAnchor,
      body: { appendChild: () => {} },
    };
    (URL as any).createObjectURL = () => 'blob:mock-receipt-url';
    (URL as any).revokeObjectURL = () => {};

    try {
      spies.push(
        spyOn(api, 'get').mockResolvedValueOnce({
          data: new Blob(['%PDF-1.4\n'], { type: 'application/pdf' }),
          headers: {
            'content-disposition': 'attachment; filename="antitode-receipt-ANT-RCP-202612-8A19F2.pdf"',
          },
        } as never)
      );

      await billingService.downloadReceipt('inv-demo-202612');
      expect(clickedDownload).toBe('antitode-receipt-ANT-RCP-202612-8A19F2.pdf');
      expect(removed).toBe(true);
    } finally {
      (globalThis as any).document = originalDoc;
      (URL as any).createObjectURL = originalCreateObjectURL;
      (URL as any).revokeObjectURL = originalRevokeObjectURL;
    }
  });

  test('DEMO_BILLING_INVOICES obeys reconciliation-before-receipt invariant and refund linking', () => {
    const paid = DEMO_BILLING_INVOICES.invoices.find((i) => i.paymentStatus === 'paid');
    const refunded = DEMO_BILLING_INVOICES.invoices.find((i) => i.paymentStatus === 'partially_refunded');
    const failed = DEMO_BILLING_INVOICES.invoices.find((i) => i.paymentStatus === 'failed');

    expect(paid?.reconciliationStatus).toBe('reconciled');
    expect(paid?.documentStatus).toBe('published');
    expect(paid?.canDownloadReceipt).toBe(true);
    expect(paid?.receiptNumber).toMatch(/^ANT-RCP-/);

    expect(refunded?.amountPaise).toBe(1450000);
    expect(refunded?.amountRefundedPaise).toBe(250000);
    expect(refunded?.netAmountPaise).toBe(1200000);
    expect(refunded?.adjustments[0]?.supportTicketRef).toBe('TKT-BIL-1042');
    expect(refunded?.adjustments[0]?.ticketUrl).toBe('/support-tickets');

    expect(failed?.reconciliationStatus).toBe('failed');
    expect(failed?.documentStatus).not.toBe('published');
    expect(failed?.canDownloadReceipt).toBe(false);
    expect(failed?.receiptNumber).toBeNull();
  });

  test('BillingView gates receipts by RBAC/demo and links adjustments to SupportTicketsPage prefill', () => {
    const billingSource = fs.readFileSync(
      path.join(REPO_ROOT, 'components/views/BillingView.tsx'),
      'utf8'
    );
    const ticketsSource = fs.readFileSync(
      path.join(REPO_ROOT, 'src/pages/SupportTicketsPage.tsx'),
      'utf8'
    );

    expect(billingSource).toContain("canAccessReceipts = demoMode || can('billing.receipts.read') || can('rbac.users.manage')");
    expect(billingSource).toContain('DEMO_BILLING_INVOICES');
    expect(billingSource).toContain('billing-invoices-section');
    expect(billingSource).toContain('!inv.canDownloadReceipt');
    expect(billingSource).toContain('/support-tickets?');

    expect(ticketsSource).toContain("qs.get('new') !== '1'");
    expect(ticketsSource).toContain("qs.get('subject')");
    expect(ticketsSource).toContain("qs.get('body')");
  });

  test('buildDemoReceiptPdfString generates branded ANTITODE email-styled PDF without currency mojibake', () => {
    const refunded = DEMO_BILLING_INVOICES.invoices.find((i) => i.paymentStatus === 'partially_refunded')!;
    const pdf = buildDemoReceiptPdfString(refunded);

    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('ANTITODE');
    expect(pdf).toContain('SECURITY OPERATIONS PLATFORM');
    expect(pdf).toContain('DEMO SAMPLE RECEIPT');
    expect(pdf).toContain('ANT-RCP-202611-4C90D1');
    expect(pdf).toContain('INR 14,500.00');
    expect(pdf).toContain('INR 12,000.00');
    expect(pdf).toContain('rfnd_DemoNovProrata1');
    expect(pdf).toContain('TKT-BIL-1042');
    expect(pdf).not.toContain('₹');
    expect(pdf).not.toContain('â');
  });
});
