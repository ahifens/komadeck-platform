// Factura en PDF (A4) con pdf-lib. Usa solo los datos guardados en la factura (emisor y
// cliente congelados al emitirla), así el PDF sale igual aunque luego cambien los datos.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { formatEuros, type InvoiceStatus } from './komadeck/types/billing.ts';

export type InvoiceForPdf = {
  number: string;
  issue_date: string;
  due_date: string | null;
  lines: { concept: string; quantity: number; unit_cents: number; total_cents: number }[];
  vat_rate: number;
  irpf_rate: number;
  vat_exempt_reason: string | null;
  subtotal_cents: number;
  vat_cents: number;
  irpf_cents: number;
  total_cents: number;
  deposit_cents: number;
  due_cents: number;
  notes: string | null;
  status: InvoiceStatus;
  issuer: {
    legal_name: string;
    tax_id: string;
    address: string;
    postal_code: string;
    city: string;
    province?: string | null;
    iban?: string | null;
    payment_terms?: string | null;
  };
  customer: {
    name: string;
    tax_id?: string | null;
    address?: string | null;
    email?: string | null;
  };
};

const INK = rgb(0x14 / 255, 0x0e / 255, 0x2e / 255);
const MUTED = rgb(0x64 / 255, 0x60 / 255, 0x75 / 255);
const PINK = rgb(0xff / 255, 0x2e / 255, 0x93 / 255); // solo la franja decorativa
// Rosa de texto accesible (#D4006F, ≥4.5:1 sobre blanco) para etiquetas pequeñas.
const PINK_TEXT = rgb(0xd4 / 255, 0x00, 0x6f / 255);
const LINE = rgb(0.88, 0.87, 0.91);

// Las fuentes estándar del PDF solo tienen WinAnsi: se cambian o quitan los demás caracteres.
const WIN_ANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
export function pdfSafe(text: string): string {
  return text
    .replace(/−/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .split('')
    .filter((c) => {
      const code = c.charCodeAt(0);
      return (
        (code >= 0x20 && code <= 0x7e) ||
        (code >= 0xa0 && code <= 0xff) ||
        WIN_ANSI_EXTRA.includes(c)
      );
    })
    .join('');
}

const dateEs = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};
const qty = (n: number) => String(Number(n)).replace('.', ',');
const pct = (n: number) => `${String(Number(n)).replace('.', ',')} %`;

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of pdfSafe(text).split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= width) line = next;
    else {
      if (line) out.push(line);
      line = word;
      while (font.widthOfTextAtSize(line, size) > width && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > width) cut--;
        out.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
  }
  if (line) out.push(line);
  return out.length ? out : [''];
}

export async function buildInvoicePdf(inv: InvoiceForPdf): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Factura ${inv.number}`);
  doc.setAuthor(pdfSafe(inv.issuer.legal_name));
  doc.setProducer('KomaDeck');
  doc.setCreator('KomaDeck');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28;
  const H = 841.89;
  const M = 48;
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;

  const text = (s: string, x: number, size = 10, f = font, color = INK) =>
    page.drawText(pdfSafe(s), { x, y, size, font: f, color });
  const right = (s: string, xr: number, size = 10, f = font, color = INK) =>
    page.drawText(pdfSafe(s), {
      x: xr - f.widthOfTextAtSize(pdfSafe(s), size),
      y,
      size,
      font: f,
      color,
    });
  const newPageIfNeeded = (needed: number) => {
    if (y - needed > M + 30) return;
    page = doc.addPage([W, H]);
    y = H - M;
    text(`Factura ${inv.number} (continuación)`, M, 9, font, MUTED);
    y -= 24;
  };

  // Cabecera
  page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: PINK });
  text('FACTURA', M, 22, bold);
  right(`Nº ${inv.number}`, W - M, 12, bold);
  y -= 18;
  right(`Fecha de emisión: ${dateEs(inv.issue_date)}`, W - M, 10, font, MUTED);
  if (inv.due_date) {
    y -= 14;
    right(`Vencimiento: ${dateEs(inv.due_date)}`, W - M, 10, font, MUTED);
  }
  y -= 34;

  // Emisor y cliente
  const colW = (W - 2 * M - 24) / 2;
  const block = (title: string, rows: (string | null | undefined)[], x: number) => {
    let yy = y;
    page.drawText(title.toUpperCase(), { x, y: yy, size: 8, font: bold, color: PINK_TEXT });
    yy -= 15;
    rows
      .filter((r): r is string => !!r)
      .forEach((r, i) => {
        for (const l of wrap(r, i === 0 ? bold : font, 10, colW)) {
          page.drawText(l, { x, y: yy, size: 10, font: i === 0 ? bold : font, color: INK });
          yy -= 13;
        }
      });
    return yy;
  };
  const is = inv.issuer;
  const c = inv.customer;
  const y1 = block(
    'Emisor',
    [
      is.legal_name,
      `NIF: ${is.tax_id}`,
      is.address,
      `${is.postal_code} ${is.city}${is.province && is.province !== is.city ? ` (${is.province})` : ''}`,
    ],
    M,
  );
  const y2 = block(
    'Cliente',
    [c.name, c.tax_id ? `NIF: ${c.tax_id}` : null, c.address, c.email],
    M + colW + 24,
  );
  y = Math.min(y1, y2) - 22;

  // Conceptos
  const cols = { concept: M, qty: W - M - 210, unit: W - M - 90, total: W - M };
  const header = () => {
    page.drawRectangle({
      x: M,
      y: y - 6,
      width: W - 2 * M,
      height: 22,
      color: rgb(0.97, 0.97, 0.98),
    });
    page.drawText('Concepto', { x: cols.concept + 6, y, size: 9, font: bold, color: MUTED });
    right('Cantidad', cols.qty, 9, bold, MUTED);
    right('Precio', cols.unit, 9, bold, MUTED);
    right('Importe', cols.total - 6, 9, bold, MUTED);
    y -= 26;
  };
  header();
  for (const l of inv.lines) {
    const rows = wrap(l.concept, font, 10, cols.qty - 70 - cols.concept);
    newPageIfNeeded(rows.length * 13 + 10);
    right(qty(l.quantity), cols.qty, 10);
    right(formatEuros(l.unit_cents), cols.unit, 10);
    right(formatEuros(l.total_cents), cols.total - 6, 10);
    for (const r of rows) {
      text(r, cols.concept + 6, 10);
      y -= 13;
    }
    y -= 4;
    page.drawLine({
      start: { x: M, y: y + 6 },
      end: { x: W - M, y: y + 6 },
      thickness: 0.5,
      color: LINE,
    });
    y -= 6;
  }

  // Totales
  newPageIfNeeded(140);
  y -= 6;
  const totalRow = (label: string, value: string, strong = false) => {
    right(label, W - M - 120, strong ? 11 : 10, strong ? bold : font, strong ? INK : MUTED);
    right(value, W - M - 6, strong ? 11 : 10, strong ? bold : font);
    y -= strong ? 18 : 15;
  };
  totalRow('Base imponible', formatEuros(inv.subtotal_cents));
  totalRow(`IVA ${pct(inv.vat_rate)}`, formatEuros(inv.vat_cents));
  if (Number(inv.irpf_rate) > 0)
    totalRow(`Retención IRPF ${pct(inv.irpf_rate)}`, `-${formatEuros(inv.irpf_cents)}`);
  totalRow('Total factura', formatEuros(inv.total_cents), true);
  if (inv.deposit_cents > 0) {
    totalRow('Señal ya pagada', `-${formatEuros(inv.deposit_cents)}`);
    totalRow('Pendiente de pago', formatEuros(inv.due_cents), true);
  }
  if (inv.status === 'paid') {
    y -= 2;
    right('PAGADA', W - M - 6, 12, bold, PINK_TEXT);
    y -= 18;
  }

  // Notas
  const notes: [string, string][] = [];
  if (Number(inv.vat_rate) === 0 && inv.vat_exempt_reason)
    notes.push(['Exención de IVA', inv.vat_exempt_reason]);
  if (is.payment_terms) notes.push(['Forma de pago', is.payment_terms]);
  if (is.iban) notes.push(['IBAN', is.iban.replace(/(.{4})/g, '$1 ').trim()]);
  if (inv.notes) notes.push(['Notas', inv.notes]);
  y -= 10;
  for (const [label, value] of notes) {
    const rows = wrap(value, font, 10, W - 2 * M);
    newPageIfNeeded(rows.length * 13 + 20);
    text(label.toUpperCase(), M, 8, bold, PINK_TEXT);
    y -= 13;
    for (const r of rows) {
      text(r, M, 10);
      y -= 13;
    }
    y -= 8;
  }

  // Pie
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const foot = pdfSafe(
      `${is.legal_name} · NIF ${is.tax_id} · Factura ${inv.number} · Página ${i + 1} de ${pages.length}`,
    );
    p.drawText(foot, { x: M, y: 28, size: 8, font, color: MUTED });
  });
  return doc.save();
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
