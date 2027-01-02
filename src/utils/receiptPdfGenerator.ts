import type { BillingInvoiceDTO } from '../../api/services/billingService';

type RgbTriplet = [number, number, number];
type PdfFontKey = 'F1' | 'F2' | 'F3' | 'F4';

// Exact normalized contours from public/logo-mark.png (AuthShield3D.tsx).
const ANTITODE_SHIELD_OUTER: Array<[number, number]> = [
  [0.006, 1.71],
  [0.275, 1.629],
  [1.718, 1.112],
  [1.725, 0.012],
  [1.667, -0.231],
  [1.62, -0.35],
  [1.594, -0.376],
  [1.552, -0.354],
  [1.44, -0.237],
  [1.394, -0.144],
  [1.412, 0.006],
  [1.412, 0.856],
  [1.399, 0.888],
  [0.631, 1.167],
  [0.006, 1.372],
  [-1.391, 0.881],
  [-1.4, 0.025],
  [-1.373, -0.119],
  [-1.32, -0.25],
  [-1.507, -0.5],
  [-1.535, -0.512],
  [-1.654, -0.269],
  [-1.706, -0.075],
  [-1.71, 1.106],
];

const ANTITODE_SHIELD_INNER: Array<[number, number]> = [
  [-0.025, 0.979],
  [0.044, 0.979],
  [0.112, 0.944],
  [0.649, 0.319],
  [0.706, 0.219],
  [0.703, 0.156],
  [0.68, 0.137],
  [0.694, 0.107],
  [0.85, 0.06],
  [1.106, -0.112],
  [1.373, -0.4],
  [1.478, -0.556],
  [1.475, -0.601],
  [1.312, -0.625],
  [1.094, -0.625],
  [0.95, -0.574],
  [0.75, -0.4],
  [0.469, -0.1],
  [0.256, 0.05],
  [0.251, 0.068],
  [0.292, 0.106],
  [0.279, 0.15],
  [0.019, 0.424],
  [-0.074, 0.331],
  [-0.869, -0.662],
  [-1.075, -0.749],
  [-1.344, -0.75],
  [-1.381, -0.731],
  [-1.387, -0.7],
  [-1.356, -0.65],
  [-0.794, 0.038],
  [-0.099, 0.931],
];

const ANTITODE_SHIELD_GUARD: Array<[number, number]> = [
  [0.888, -0.79],
  [1.05, -0.843],
  [1.249, -0.851],
  [1.212, -0.912],
  [0.919, -1.168],
  [0.656, -1.354],
  [0.3, -1.573],
  [0.012, -1.724],
  [-0.288, -1.567],
  [-0.75, -1.273],
  [-1.069, -1.037],
  [-1.131, -0.969],
  [-0.931, -0.935],
  [-0.769, -0.865],
  [-0.35, -1.16],
  [0.019, -1.356],
  [0.262, -1.229],
  [0.456, -1.104],
];

const PDF_COLORS = {
  outerBg: [0.957, 0.961, 0.969] as RgbTriplet,
  cardShadow: [0.878, 0.886, 0.902] as RgbTriplet,
  white: [1, 1, 1] as RgbTriplet,
  border: [0.894, 0.894, 0.906] as RgbTriplet,
  slateBg: [0.973, 0.980, 0.988] as RgbTriplet,
  slateBorder: [0.796, 0.835, 0.882] as RgbTriplet,
  softBg: [0.980, 0.980, 0.980] as RgbTriplet,
  crimson: [0.863, 0.149, 0.149] as RgbTriplet,
  crimsonMark: [0.937, 0.137, 0.235] as RgbTriplet,
  crimsonBright: [1, 0.278, 0.341] as RgbTriplet,
  headerBg: [0.043, 0.051, 0.067] as RgbTriplet,
  headerBorder: [0.153, 0.153, 0.165] as RgbTriplet,
  pillBg: [0.094, 0.094, 0.106] as RgbTriplet,
  pillBorder: [0.247, 0.247, 0.275] as RgbTriplet,
  inkDark: [0.035, 0.035, 0.043] as RgbTriplet,
  inkBody: [0.247, 0.247, 0.275] as RgbTriplet,
  inkMuted: [0.443, 0.443, 0.478] as RgbTriplet,
  inkSubtle: [0.631, 0.631, 0.667] as RgbTriplet,
  emeraldBg: [0.925, 0.992, 0.961] as RgbTriplet,
  emeraldBorder: [0.655, 0.953, 0.816] as RgbTriplet,
  emeraldText: [0.016, 0.471, 0.341] as RgbTriplet,
  amberBg: [1, 0.984, 0.922] as RgbTriplet,
  amberBorder: [0.992, 0.902, 0.541] as RgbTriplet,
  amberText: [0.706, 0.325, 0.035] as RgbTriplet,
  skyBg: [0.941, 0.976, 1] as RgbTriplet,
  skyBorder: [0.729, 0.902, 0.992] as RgbTriplet,
  skyText: [0.012, 0.412, 0.631] as RgbTriplet,
};

function asciiSafe(value: unknown, maxLen = 120): string {
  const cleaned = String(value ?? '')
    .replace(/\u20b9/g, 'INR ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^\x20-\x7e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 3)}...` : cleaned;
}

export function formatPdfCurrency(amountPaise: number, currency = 'INR'): string {
  const code = (currency || 'INR').toUpperCase();
  const whole = (Number.isFinite(amountPaise) ? amountPaise : 0) / 100;
  return `${code} ${whole.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function escapePdfText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function fmtNum(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2).replace(/\.00$/, '') : '0';
}

function rgbStr(c: RgbTriplet): string {
  return `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)}`;
}

function estimateTextWidth(text: string, font: PdfFontKey, size: number, charSpace = 0): number {
  if (!text) return 0;
  if (font === 'F3' || font === 'F4') {
    return text.length * size * 0.6 + Math.max(0, text.length - 1) * charSpace;
  }
  const boldFactor = font === 'F2' ? 1.05 : 1.0;
  let width = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if ('iIlj|!.,:; \''.includes(ch)) width += 0.28;
    else if ('frtJ[]()-/'.includes(ch)) width += 0.36;
    else if ('mwMW@%&'.includes(ch)) width += 0.82;
    else if (ch >= 'A' && ch <= 'Z') width += 0.68;
    else if (ch >= '0' && ch <= '9') width += 0.56;
    else width += 0.53;
  }
  return width * size * boldFactor + Math.max(0, text.length - 1) * charSpace;
}

function formatReceiptDate(value?: string | null, dateOnly = false): string {
  if (!value) return 'N/A';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return asciiSafe(value, 28) || 'N/A';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(parsed.getUTCDate()).padStart(2, '0');
  const mon = months[parsed.getUTCMonth()];
  const yr = parsed.getUTCFullYear();
  if (dateOnly) return `${day} ${mon} ${yr}`;
  const hh = String(parsed.getUTCHours()).padStart(2, '0');
  const mm = String(parsed.getUTCMinutes()).padStart(2, '0');
  return `${day} ${mon} ${yr}, ${hh}:${mm} UTC`;
}

class PdfCanvas {
  private ops: string[] = [];

  rect(x: number, y: number, w: number, h: number, fill?: RgbTriplet, stroke?: RgbTriplet, lineWidth = 0.8): void {
    this.ops.push('q');
    if (fill) this.ops.push(`${rgbStr(fill)} rg`);
    if (stroke) this.ops.push(`${rgbStr(stroke)} RG ${fmtNum(lineWidth)} w`);
    this.ops.push(`${fmtNum(x)} ${fmtNum(y)} ${fmtNum(w)} ${fmtNum(h)} re`);
    this.ops.push(fill && stroke ? 'B' : fill ? 'f' : 'S');
    this.ops.push('Q');
  }

  roundedRect(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill?: RgbTriplet,
    stroke?: RgbTriplet,
    lineWidth = 0.8
  ): void {
    const rad = Math.min(r, w / 2, h / 2);
    if (rad <= 0) {
      this.rect(x, y, w, h, fill, stroke, lineWidth);
      return;
    }
    const k = 0.55228475 * rad;
    const x2 = x + w;
    const y2 = y + h;
    this.ops.push('q');
    if (fill) this.ops.push(`${rgbStr(fill)} rg`);
    if (stroke) this.ops.push(`${rgbStr(stroke)} RG ${fmtNum(lineWidth)} w`);
    this.ops.push(`${fmtNum(x + rad)} ${fmtNum(y)} m`);
    this.ops.push(`${fmtNum(x2 - rad)} ${fmtNum(y)} l`);
    this.ops.push(`${fmtNum(x2 - rad + k)} ${fmtNum(y)} ${fmtNum(x2)} ${fmtNum(y + rad - k)} ${fmtNum(x2)} ${fmtNum(y + rad)} c`);
    this.ops.push(`${fmtNum(x2)} ${fmtNum(y2 - rad)} l`);
    this.ops.push(`${fmtNum(x2)} ${fmtNum(y2 - rad + k)} ${fmtNum(x2 - rad + k)} ${fmtNum(y2)} ${fmtNum(x2 - rad)} ${fmtNum(y2)} c`);
    this.ops.push(`${fmtNum(x + rad)} ${fmtNum(y2)} l`);
    this.ops.push(`${fmtNum(x + rad - k)} ${fmtNum(y2)} ${fmtNum(x)} ${fmtNum(y2 - rad + k)} ${fmtNum(x)} ${fmtNum(y2 - rad)} c`);
    this.ops.push(`${fmtNum(x)} ${fmtNum(y + rad)} l`);
    this.ops.push(`${fmtNum(x)} ${fmtNum(y + rad - k)} ${fmtNum(x + rad - k)} ${fmtNum(y)} ${fmtNum(x + rad)} ${fmtNum(y)} c`);
    this.ops.push('h');
    this.ops.push(fill && stroke ? 'B' : fill ? 'f' : 'S');
    this.ops.push('Q');
  }

  pushRoundedClip(x: number, y: number, w: number, h: number, r: number): void {
    const rad = Math.min(r, w / 2, h / 2);
    const k = 0.55228475 * rad;
    const x2 = x + w;
    const y2 = y + h;
    this.ops.push('q');
    this.ops.push(`${fmtNum(x + rad)} ${fmtNum(y)} m`);
    this.ops.push(`${fmtNum(x2 - rad)} ${fmtNum(y)} l`);
    this.ops.push(`${fmtNum(x2 - rad + k)} ${fmtNum(y)} ${fmtNum(x2)} ${fmtNum(y + rad - k)} ${fmtNum(x2)} ${fmtNum(y + rad)} c`);
    this.ops.push(`${fmtNum(x2)} ${fmtNum(y2 - rad)} l`);
    this.ops.push(`${fmtNum(x2)} ${fmtNum(y2 - rad + k)} ${fmtNum(x2 - rad + k)} ${fmtNum(y2)} ${fmtNum(x2 - rad)} ${fmtNum(y2)} c`);
    this.ops.push(`${fmtNum(x + rad)} ${fmtNum(y2)} l`);
    this.ops.push(`${fmtNum(x + rad - k)} ${fmtNum(y2)} ${fmtNum(x)} ${fmtNum(y2 - rad + k)} ${fmtNum(x)} ${fmtNum(y2 - rad)} c`);
    this.ops.push(`${fmtNum(x)} ${fmtNum(y + rad)} l`);
    this.ops.push(`${fmtNum(x)} ${fmtNum(y + rad - k)} ${fmtNum(x + rad - k)} ${fmtNum(y)} ${fmtNum(x + rad)} ${fmtNum(y)} c`);
    this.ops.push('h W n');
  }

  popState(): void {
    this.ops.push('Q');
  }

  line(x1: number, y1: number, x2: number, y2: number, stroke: RgbTriplet, lineWidth = 0.8): void {
    this.ops.push(`q ${rgbStr(stroke)} RG ${fmtNum(lineWidth)} w ${fmtNum(x1)} ${fmtNum(y1)} m ${fmtNum(x2)} ${fmtNum(y2)} l S Q`);
  }

  polygon(pts: Array<[number, number]>, cx: number, cy: number, scale: number, fill: RgbTriplet): void {
    if (!pts.length) return;
    this.ops.push(`q ${rgbStr(fill)} rg`);
    pts.forEach(([px, py], i) => {
      const op = i === 0 ? 'm' : 'l';
      this.ops.push(`${fmtNum(cx + px * scale)} ${fmtNum(cy + py * scale)} ${op}`);
    });
    this.ops.push('h f Q');
  }

  text(
    rawText: string,
    x: number,
    y: number,
    opts?: {
      font?: PdfFontKey;
      size?: number;
      color?: RgbTriplet;
      align?: 'left' | 'right' | 'center';
      charSpace?: number;
      maxLen?: number;
    }
  ): void {
    const font = opts?.font ?? 'F1';
    const size = opts?.size ?? 9;
    const color = opts?.color ?? PDF_COLORS.inkDark;
    const charSpace = opts?.charSpace ?? 0;
    const str = asciiSafe(rawText, opts?.maxLen ?? 120);
    if (!str) return;
    const w = estimateTextWidth(str, font, size, charSpace);
    const drawX =
      opts?.align === 'right' ? x - w : opts?.align === 'center' ? x - w / 2 : x;

    this.ops.push('q BT');
    this.ops.push(`${rgbStr(color)} rg`);
    this.ops.push(`/${font} ${fmtNum(size)} Tf`);
    if (charSpace !== 0) this.ops.push(`${fmtNum(charSpace)} Tc`);
    this.ops.push(`1 0 0 1 ${fmtNum(drawX)} ${fmtNum(y)} Tm`);
    this.ops.push(`(${escapePdfText(str)}) Tj`);
    if (charSpace !== 0) this.ops.push('0 Tc');
    this.ops.push('ET Q');
  }

  toStream(): string {
    return this.ops.join('\n');
  }
}

/**
 * Generates an email-styled branded vector PDF 1.4 receipt for public demo previews,
 * using the ANTITODE vector logo mark and pure WinAnsi ASCII currency formatting (no mojibake).
 */
export function buildDemoReceiptPdfString(invoice: BillingInvoiceDTO): string {
  const c = new PdfCanvas();
  const customerName = asciiSafe(invoice.customerName || 'Demo Sandbox Workspace', 48);
  const receiptNumber = asciiSafe(invoice.receiptNumber || invoice.invoiceId, 36);
  const currency = (invoice.currency || 'INR').toUpperCase();
  const grossFmt = formatPdfCurrency(invoice.amountPaise, currency);
  const refundedFmt = formatPdfCurrency(invoice.amountRefundedPaise, currency);
  const netFmt = formatPdfCurrency(invoice.netAmountPaise, currency);
  const period =
    invoice.billingPeriodStart || invoice.billingPeriodEnd
      ? `${formatReceiptDate(invoice.billingPeriodStart, true)} - ${formatReceiptDate(invoice.billingPeriodEnd, true)}`
      : 'Single billing cycle';

  // Light outer mail canvas (#f4f5f7) + subtle card shadow + white card container
  c.rect(0, 0, 612, 792, PDF_COLORS.outerBg);
  c.roundedRect(30, 26, 556, 738, 10, PDF_COLORS.cardShadow);
  c.roundedRect(28, 28, 556, 738, 10, PDF_COLORS.white);

  // Clip header & footer bands cleanly inside the rounded card
  c.pushRoundedClip(28, 28, 556, 738, 10);

  // Dark Brand Header (#0b0d11) with 4px top crimson accent bar (#dc2626)
  c.rect(28, 692, 556, 70, PDF_COLORS.headerBg);
  c.rect(28, 762, 556, 4, PDF_COLORS.crimson);
  c.line(28, 692, 584, 692, PDF_COLORS.headerBorder, 1);

  // ANTITODE Vector Shield Logo + Wordmark
  c.polygon(ANTITODE_SHIELD_OUTER, 64, 727, 8.6, PDF_COLORS.crimsonMark);
  c.polygon(ANTITODE_SHIELD_GUARD, 64, 727, 8.6, PDF_COLORS.crimsonMark);
  c.polygon(ANTITODE_SHIELD_INNER, 64, 727, 8.6, PDF_COLORS.crimsonBright);
  c.text('ANTITODE', 90, 729, { font: 'F4', size: 15, color: PDF_COLORS.white, charSpace: 1.6 });
  c.text('SECURITY OPERATIONS PLATFORM', 90, 714, {
    font: 'F1',
    size: 7.5,
    color: PDF_COLORS.inkSubtle,
    charSpace: 0.9,
  });

  // Top-right badge pill
  const pillLabel = 'DEMO SAMPLE RECEIPT';
  const pillW = Math.max(122, estimateTextWidth(pillLabel, 'F4', 7.5, 0.5) + 22);
  const pillX = 560 - pillW;
  c.roundedRect(pillX, 716, pillW, 22, 11, PDF_COLORS.pillBg, PDF_COLORS.pillBorder, 0.8);
  c.text(pillLabel, pillX + pillW / 2, 724, {
    font: 'F4',
    size: 7.5,
    color: [0.988, 0.827, 0.302],
    align: 'center',
    charSpace: 0.4,
  });

  // Branded Footer
  c.rect(28, 28, 556, 46, PDF_COLORS.softBg);
  c.line(28, 74, 584, 74, PDF_COLORS.border, 0.8);
  c.text(`Intended for ${customerName}. Generated by ANTITODE (ANTI AI Private Limited).`, 52, 54, {
    font: 'F1',
    size: 8.5,
    color: PDF_COLORS.inkMuted,
  });
  c.text('Support & Billing Inquiries: support@antiai.ltd  |  Sample Receipt Preview', 52, 41, {
    font: 'F1',
    size: 8.5,
    color: PDF_COLORS.inkMuted,
  });

  c.popState();
  c.roundedRect(28, 28, 556, 738, 10, undefined, PDF_COLORS.border, 0.8);

  // Hero Heading & Status Badge
  const statusUpper = asciiSafe(invoice.paymentStatus || 'paid', 28).toUpperCase();
  const isRefund = statusUpper.includes('REFUND');
  const statusPalette =
    statusUpper === 'REFUNDED'
      ? { bg: PDF_COLORS.skyBg, border: PDF_COLORS.skyBorder, text: PDF_COLORS.skyText }
      : isRefund
        ? { bg: PDF_COLORS.amberBg, border: PDF_COLORS.amberBorder, text: PDF_COLORS.amberText }
        : { bg: PDF_COLORS.emeraldBg, border: PDF_COLORS.emeraldBorder, text: PDF_COLORS.emeraldText };

  c.text('Payment Receipt', 52, 654, { font: 'F2', size: 19, color: PDF_COLORS.inkDark });
  c.text(
    `Reconciled sample statement (${asciiSafe(invoice.reconciliationStatus.toUpperCase())} via ${asciiSafe(invoice.reconciledSource || 'demo ledger', 42)})`,
    52,
    639,
    { font: 'F1', size: 9, color: PDF_COLORS.inkMuted }
  );

  const statusPillW = Math.max(82, estimateTextWidth(statusUpper, 'F2', 8) + 20);
  c.roundedRect(560 - statusPillW, 646, statusPillW, 20, 10, statusPalette.bg, statusPalette.border, 0.8);
  c.text(statusUpper, 560 - statusPillW / 2, 653, {
    font: 'F2',
    size: 8,
    color: statusPalette.text,
    align: 'center',
  });

  // Primary Highlight Card
  c.roundedRect(52, 558, 508, 68, 8, PDF_COLORS.slateBg, PDF_COLORS.slateBorder, 0.8);
  c.text('RECEIPT NUMBER', 68, 608, { font: 'F2', size: 7.5, color: PDF_COLORS.inkMuted, charSpace: 0.6 });
  c.text(receiptNumber, 68, 587, { font: 'F4', size: 14, color: PDF_COLORS.inkDark });
  c.text(
    `Invoice: ${asciiSafe(invoice.invoiceNumber || invoice.invoiceId, 30)}   |   Paid: ${formatReceiptDate(invoice.paidAt)}`,
    68,
    570,
    { font: 'F1', size: 8.5, color: PDF_COLORS.inkBody }
  );

  c.text('NET SETTLED', 544, 608, { font: 'F2', size: 7.5, color: PDF_COLORS.inkMuted, align: 'right', charSpace: 0.6 });
  c.text(netFmt, 544, 585, { font: 'F2', size: 16, color: PDF_COLORS.inkDark, align: 'right' });
  c.text(`Reconciled: ${formatReceiptDate(invoice.reconciledAt, true)}`, 544, 570, {
    font: 'F1',
    size: 8.5,
    color: PDF_COLORS.emeraldText,
    align: 'right',
  });

  // Two-column Metadata Cards
  const drawKv = (label: string, val: string, x: number, y: number, valMaxLen = 32) => {
    c.text(label, x, y, { font: 'F1', size: 8, color: PDF_COLORS.inkMuted });
    c.text(asciiSafe(val, valMaxLen), x + 64, y, { font: 'F2', size: 8.1, color: PDF_COLORS.inkDark });
  };

  c.roundedRect(52, 456, 246, 88, 6, PDF_COLORS.softBg, PDF_COLORS.border, 0.7);
  c.text('BILL TO', 64, 528, { font: 'F2', size: 8, color: PDF_COLORS.inkMuted, charSpace: 0.6 });
  c.line(64, 522, 286, 522, PDF_COLORS.border, 0.6);
  drawKv('Organization', customerName, 64, 507, 32);
  drawKv('Customer ID', invoice.customerId, 64, 492, 30);
  drawKv('Record ID', invoice.invoiceId, 64, 477, 30);
  drawKv('Currency', currency, 64, 462, 20);

  c.roundedRect(314, 456, 246, 88, 6, PDF_COLORS.softBg, PDF_COLORS.border, 0.7);
  c.text('GATEWAY REFERENCE', 326, 528, { font: 'F2', size: 8, color: PDF_COLORS.inkMuted, charSpace: 0.6 });
  c.line(326, 522, 548, 522, PDF_COLORS.border, 0.6);
  drawKv('Provider', `${invoice.provider.toUpperCase()} (${(invoice.paymentMethod || 'Online').toUpperCase()})`, 326, 507, 24);
  drawKv('Payment ID', invoice.providerPaymentId || 'N/A', 326, 492, 25);
  drawKv('Invoice ID', invoice.providerInvoiceId || 'N/A', 326, 477, 25);
  drawKv('Subscription', invoice.providerSubscriptionId || 'N/A', 326, 462, 25);

  // Charges & Settlement Table
  const adjustments = invoice.adjustments ?? [];
  c.text('CHARGES & SETTLEMENT SUMMARY', 52, 434, { font: 'F2', size: 8.5, color: PDF_COLORS.inkDark, charSpace: 0.5 });
  c.roundedRect(52, 326, 508, 100, 6, PDF_COLORS.white, PDF_COLORS.border, 0.8);
  c.rect(52, 404, 508, 22, PDF_COLORS.slateBg);
  c.line(52, 404, 560, 404, PDF_COLORS.border, 0.8);
  c.text('DESCRIPTION', 64, 412, { font: 'F2', size: 7.5, color: PDF_COLORS.inkMuted });
  c.text('BILLING PERIOD', 280, 412, { font: 'F2', size: 7.5, color: PDF_COLORS.inkMuted });
  c.text('AMOUNT', 546, 412, { font: 'F2', size: 7.5, color: PDF_COLORS.inkMuted, align: 'right' });

  c.text(`${asciiSafe(invoice.planLabel, 24)} Plan Subscription`, 64, 386, { font: 'F2', size: 9, color: PDF_COLORS.inkDark });
  c.text(period, 280, 386, { font: 'F1', size: 8.5, color: PDF_COLORS.inkBody });
  c.text(grossFmt, 546, 386, { font: 'F2', size: 9, color: PDF_COLORS.inkDark, align: 'right' });

  c.line(64, 376, 548, 376, PDF_COLORS.border, 0.5);
  c.text('Refunds & Billing Adjustments', 64, 360, { font: 'F1', size: 8.5, color: PDF_COLORS.inkBody });
  c.text(adjustments.length ? `${adjustments.length} record(s) applied` : 'None', 280, 360, {
    font: 'F1',
    size: 8.5,
    color: PDF_COLORS.inkMuted,
  });
  c.text(`-${refundedFmt}`, 546, 360, {
    font: 'F2',
    size: 9,
    color: adjustments.length ? PDF_COLORS.amberText : PDF_COLORS.inkMuted,
    align: 'right',
  });

  c.rect(52, 326, 508, 26, PDF_COLORS.slateBg);
  c.line(52, 352, 560, 352, PDF_COLORS.slateBorder, 0.8);
  c.text(`Net Settled Total (${currency})`, 64, 335, { font: 'F2', size: 9.5, color: PDF_COLORS.inkDark });
  c.text(netFmt, 546, 335, { font: 'F2', size: 10.5, color: PDF_COLORS.inkDark, align: 'right' });

  // Adjustments & Support References
  c.text('ADJUSTMENTS, REFUNDS & SUPPORT REFERENCES', 52, 304, {
    font: 'F2',
    size: 8.5,
    color: PDF_COLORS.inkDark,
    charSpace: 0.5,
  });
  if (!adjustments.length) {
    c.roundedRect(52, 260, 508, 36, 6, PDF_COLORS.softBg, PDF_COLORS.border, 0.7);
    c.text('No refunds, credits, or billing adjustments recorded for this transaction.', 64, 275, {
      font: 'F1',
      size: 8.5,
      color: PDF_COLORS.inkMuted,
    });
  } else {
    let ay = 296;
    for (const adj of adjustments.slice(0, 2)) {
      c.roundedRect(52, ay - 52, 508, 52, 6, PDF_COLORS.amberBg, PDF_COLORS.amberBorder, 0.7);
      c.text(
        `[${asciiSafe(adj.status.toUpperCase(), 14)}] ${asciiSafe(adj.adjustmentType.replace(/_/g, ' ').toUpperCase(), 18)}`,
        64,
        ay - 16,
        { font: 'F2', size: 8.5, color: PDF_COLORS.amberText }
      );
      c.text(`-${formatPdfCurrency(adj.amountPaise, adj.currency)}`, 546, ay - 16, {
        font: 'F2',
        size: 9,
        color: PDF_COLORS.amberText,
        align: 'right',
      });
      const metaParts = [
        adj.providerRefundId ? `Refund ID: ${asciiSafe(adj.providerRefundId, 28)}` : '',
        adj.supportTicketRef ? `Ticket: ${asciiSafe(adj.supportTicketRef, 22)}` : '',
        adj.processedAt ? `Processed: ${formatReceiptDate(adj.processedAt, true)}` : '',
      ].filter(Boolean);
      c.text(metaParts.join('  |  ') || 'Adjustment ledger entry', 64, ay - 30, {
        font: 'F3',
        size: 8,
        color: PDF_COLORS.inkBody,
      });
      if (adj.reason) {
        c.text(`Reason: ${asciiSafe(adj.reason, 86)}`, 64, ay - 43, {
          font: 'F1',
          size: 8,
          color: PDF_COLORS.inkMuted,
        });
      }
      ay -= 58;
    }
  }

  // Red Left-Accent Notice Bar (matching mail.service.ts footer notice)
  c.rect(52, 96, 508, 44, PDF_COLORS.softBg);
  c.rect(52, 96, 3.5, 44, PDF_COLORS.crimson);
  c.text(
    'Verified Ledger Notice: Official receipts publish only after gateway payment reconciliation succeeds.',
    66,
    122,
    { font: 'F2', size: 8.2, color: PDF_COLORS.inkDark }
  );
  c.text(
    'This is a public demo preview sample. Sign in with an authorized billing account for official tax receipts.',
    66,
    108,
    { font: 'F1', size: 8, color: PDF_COLORS.inkBody }
  );

  const stream = c.toStream();
  const objs = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R /F4 8 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    '7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n',
    '8 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objs) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return pdf;
}
