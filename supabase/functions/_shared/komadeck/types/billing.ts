// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
// Cobros: importes, totales de factura y NIF/NIE/CIF. Los importes van siempre en céntimos.
// Los totales se calculan igual que public.issue_invoice() en la base de datos.

export const VAT_RATES = [21, 10, 4, 0] as const;
export type VatRate = (typeof VAT_RATES)[number];
export const IRPF_RATES = [0, 7, 15] as const;
export type IrpfRate = (typeof IRPF_RATES)[number];

export const DEPOSIT_STATUS_LABELS = {
  pending: 'Pendiente de pago',
  paid: 'Pagada',
  cancelled: 'Anulada',
} as const;
export type DepositStatus = keyof typeof DEPOSIT_STATUS_LABELS;

export const INVOICE_STATUS_LABELS = {
  issued: 'Emitida',
  sent: 'Enviada',
  paid: 'Cobrada',
} as const;
export type InvoiceStatus = keyof typeof INVOICE_STATUS_LABELS;

export const PAYMENT_METHOD_LABELS = {
  card: 'Tarjeta (Stripe)',
  transfer: 'Transferencia',
  bizum: 'Bizum',
  cash: 'Efectivo',
} as const;
export type PaymentMethod = keyof typeof PAYMENT_METHOD_LABELS;

/** 123456 → "1.234,56 €" (formato español, sin depender de Intl en Hermes). */
export function formatEuros(cents: number): string {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const euros = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '−' : ''}${euros},${String(abs % 100).padStart(2, '0')} €`;
}

/** "1.234,5" / "1234.50" / "12" → céntimos. null si no es un importe válido. */
export function parseEuros(input: string): number | null {
  let s = input.trim().replace(/\s|€/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** Cantidad con coma decimal: "1,5" → 1.5. */
export function parseQuantity(input: string): number | null {
  const s = input.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

export type InvoiceLine = { concept: string; quantity: number; unit_cents: number };

export type InvoiceTotals = {
  lines: (InvoiceLine & { total_cents: number })[];
  subtotal_cents: number;
  vat_cents: number;
  irpf_cents: number;
  total_cents: number;
  deposit_cents: number;
  due_cents: number;
};

/** Mismo redondeo que PostgreSQL round(numeric): medio hacia fuera del cero. */
const round = (n: number) => Math.sign(n) * Math.round(Math.abs(n) + 1e-9);

export function invoiceTotals(
  lines: InvoiceLine[],
  vatRate: number,
  irpfRate: number,
  depositCents = 0,
): InvoiceTotals {
  const withTotals = lines.map((l) => ({ ...l, total_cents: round(l.quantity * l.unit_cents) }));
  const subtotal = withTotals.reduce((s, l) => s + l.total_cents, 0);
  const vat = round((subtotal * vatRate) / 100);
  const irpf = round((subtotal * irpfRate) / 100);
  const total = subtotal + vat - irpf;
  return {
    lines: withTotals,
    subtotal_cents: subtotal,
    vat_cents: vat,
    irpf_cents: irpf,
    total_cents: total,
    deposit_cents: depositCents,
    due_cents: total - depositCents,
  };
}

/** Importe de la señal: porcentaje del precio total, redondeado al céntimo. */
export function depositAmount(totalCents: number, percent: number): number {
  return round((totalCents * percent) / 100);
}

// ─── NIF / NIE / CIF ─────────────────────────────────────────────────────────
const DNI_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';

export function normalizeTaxId(input: string): string {
  return input.toUpperCase().replace(/[\s.-]/g, '');
}

/** Valida NIF (DNI), NIE y CIF españoles, incluida la letra o dígito de control. */
export function isValidSpanishTaxId(input: string): boolean {
  const id = normalizeTaxId(input);
  if (/^\d{8}[A-Z]$/.test(id)) return DNI_LETTERS[Number(id.slice(0, 8)) % 23] === id[8];
  if (/^[XYZ]\d{7}[A-Z]$/.test(id)) {
    const n = Number('XYZ'.indexOf(id[0]!) + id.slice(1, 8));
    return DNI_LETTERS[n % 23] === id[8];
  }
  // NIF especial (K, L, M) con letra de control
  if (/^[KLM]\d{7}[A-Z]$/.test(id)) return cifControl(id.slice(1, 8)).letter === id[8];
  if (/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(id)) {
    const { digit, letter } = cifControl(id.slice(1, 8));
    const c = id[8];
    if ('PQRSNW'.includes(id[0]!)) return c === letter;
    if ('ABEH'.includes(id[0]!)) return c === digit;
    return c === digit || c === letter;
  }
  return false;
}

function cifControl(digits: string) {
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    let n = Number(digits[i]);
    if (i % 2 === 0) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  const d = (10 - (sum % 10)) % 10;
  return { digit: String(d), letter: 'JABCDEFGHI'[d]! };
}

/** "F2026-0007" */
export function invoiceNumber(year: number, seq: number, prefix = 'F'): string {
  return `${prefix}${year}-${String(seq).padStart(4, '0')}`;
}
