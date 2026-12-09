// Lógica pura de cobros (sin React): estados, textos y el editor de conceptos de factura.
import {
  DEPOSIT_STATUS_LABELS,
  INVOICE_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  formatEuros,
  invoiceTotals,
  parseEuros,
  parseQuantity,
  type DepositRow,
  type InvoiceLine,
  type InvoiceRow,
} from '@komadeck/shared/types';

export type DraftLine = { concept: string; quantity: string; price: string };
export const emptyLine = (): DraftLine => ({ concept: '', quantity: '1', price: '' });

/** Convierte las filas escritas a mano en conceptos; los errores van por fila y campo. */
export function parseLines(rows: DraftLine[]): {
  lines: InvoiceLine[];
  errors: Record<string, string>;
} {
  const lines: InvoiceLine[] = [];
  const errors: Record<string, string> = {};
  rows.forEach((r, i) => {
    const blank = !r.concept.trim() && !r.price.trim();
    if (blank && rows.length > 1) return;
    const quantity = parseQuantity(r.quantity);
    const unit = parseEuros(r.price);
    if (!r.concept.trim()) errors[`lines.${i}.concept`] = 'Describe el concepto';
    if (quantity === null) errors[`lines.${i}.quantity`] = 'Cantidad no válida';
    if (unit === null) errors[`lines.${i}.price`] = 'Escribe el precio (p. ej. 120 o 120,50)';
    if (r.concept.trim() && quantity !== null && unit !== null)
      lines.push({ concept: r.concept.trim(), quantity, unit_cents: unit });
  });
  return { lines, errors };
}

/** Totales en vivo mientras se escribe (ignora las filas incompletas). */
export function draftTotals(rows: DraftLine[], vat: number, irpf: number, depositCents: number) {
  return invoiceTotals(parseLines(rows).lines, vat, irpf, depositCents);
}

export type DepositView = {
  label: string;
  tone: 'ok' | 'wait' | 'off';
  canPay: boolean;
  linkExpired: boolean;
};

export function depositView(d: DepositRow, now = Date.now()): DepositView {
  const linkExpired =
    d.status === 'pending' &&
    (!d.checkout_url ||
      (!!d.checkout_expires_at && new Date(d.checkout_expires_at).getTime() <= now));
  if (d.status === 'paid')
    return {
      label: `Pagada${d.payment_method ? ` · ${PAYMENT_METHOD_LABELS[d.payment_method]}` : ''}`,
      tone: 'ok',
      canPay: false,
      linkExpired: false,
    };
  if (d.status === 'cancelled')
    return {
      label: DEPOSIT_STATUS_LABELS.cancelled,
      tone: 'off',
      canPay: false,
      linkExpired: false,
    };
  return {
    label: linkExpired ? 'Pendiente · sin enlace activo' : DEPOSIT_STATUS_LABELS.pending,
    tone: 'wait',
    canPay: true,
    linkExpired,
  };
}

export function invoiceLabel(
  i: Pick<InvoiceRow, 'status' | 'due_cents' | 'due_date'>,
  today = new Date(),
) {
  if (i.status === 'paid') return INVOICE_STATUS_LABELS.paid;
  const overdue = !!i.due_date && i.due_date < today.toISOString().slice(0, 10);
  return `${INVOICE_STATUS_LABELS[i.status]}${overdue ? ' · vencida' : ''} · faltan ${formatEuros(i.due_cents)}`;
}

/** Señales de un cliente que se pueden descontar en una factura nueva. */
export function deductibleDeposits(deposits: DepositRow[], clientId: string) {
  return deposits.filter((d) => d.client_id === clientId && d.status === 'paid' && !d.invoice_id);
}

export function addDaysIso(days: number, from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Resumen para la lista: cobrado y pendiente. */
export function billingSummary(deposits: DepositRow[], invoices: InvoiceRow[]) {
  const pendingDeposits = deposits.filter((d) => d.status === 'pending');
  const unpaid = invoices.filter((i) => i.status !== 'paid');
  return {
    pendingDepositsCents: pendingDeposits.reduce((s, d) => s + d.amount_cents, 0),
    pendingDepositsCount: pendingDeposits.length,
    unpaidInvoicesCents: unpaid.reduce((s, i) => s + i.due_cents, 0),
    unpaidInvoicesCount: unpaid.length,
  };
}

export function depositResultMessage(r: {
  payment: string;
  delivery?: string;
  error?: string;
  email_error?: string;
}): { title: string; body: string } {
  if (r.payment !== 'link') return { title: 'Señal guardada', body: r.error ?? '' };
  if (r.delivery === 'sent')
    return {
      title: 'Enlace enviado',
      body: 'Tu cliente ha recibido por correo el enlace para pagar.',
    };
  if (r.delivery === 'failed')
    return {
      title: 'Enlace creado',
      body: `${r.email_error ?? 'No se pudo enviar el correo.'} Puedes compartir el enlace tú.`,
    };
  if (r.delivery === 'no_email')
    return {
      title: 'Enlace creado',
      body: 'Este cliente no tiene email. Comparte el enlace por WhatsApp o donde habléis.',
    };
  if (r.delivery === 'simulated')
    return {
      title: 'Enlace creado',
      body: 'Modo de prueba: el correo no se ha enviado (falta la clave de Resend). Comparte el enlace tú.',
    };
  return { title: 'Enlace creado', body: 'Compártelo con tu cliente para que pague la señal.' };
}
