// Factura en PDF: la genera, la guarda en el bucket privado `invoices` y devuelve un enlace
// temporal para verla ('pdf'), o además la envía al cliente por correo como adjunto ('send').
import { z } from 'zod';
import { escapeHtml } from '../_shared/komadeck/email/index.ts';
import { email as emailSchema } from '../_shared/komadeck/schemas/common.ts';
import { formatEuros } from '../_shared/komadeck/types/billing.ts';
import { bearerToken, json, readJson } from '../_shared/http.ts';
import { APP_CORS as CORS } from '../_shared/cors-app.ts';
import { ResendError, type OutgoingEmail } from '../_shared/resend.ts';
import { buildInvoicePdf, bytesToBase64, type InvoiceForPdf } from '../_shared/invoice-pdf.ts';

export type InvoiceContext = InvoiceForPdf & {
  id: string;
  business_id: string;
  business: { name: string; contact_email: string | null };
};

export type InvoiceSendDeps = {
  getUser: (token: string) => Promise<{ id: string; isAnonymous: boolean } | null>;
  /** Con el token de quien llama: null si la factura no es de su negocio. */
  loadInvoice: (token: string, id: string) => Promise<InvoiceContext | null>;
  /** Guarda el PDF y devuelve un enlace firmado de pocos minutos. */
  storePdf: (path: string, pdf: Uint8Array) => Promise<string>;
  markSent: (token: string, id: string, to: string) => Promise<void>;
  sendEmail?: (email: OutgoingEmail) => Promise<{ id: string }>;
  config: { from: string };
  log?: (msg: string, extra?: unknown) => void;
};

const bodySchema = z.object({
  invoice_id: z.uuid(),
  action: z.enum(['pdf', 'send']).default('pdf'),
  to: emailSchema.optional(),
});

export function invoiceEmail(inv: InvoiceContext) {
  const name = inv.customer.name;
  const pending = inv.status !== 'paid' && inv.due_cents > 0;
  const subject = `Factura ${inv.number} de ${inv.issuer.legal_name}`;
  const amountLine =
    inv.deposit_cents > 0
      ? `Total: ${formatEuros(inv.total_cents)}. Ya pagado (señal): ${formatEuros(inv.deposit_cents)}. Pendiente: ${formatEuros(inv.due_cents)}.`
      : `Total: ${formatEuros(inv.total_cents)}.`;
  const payLine =
    pending && inv.issuer.payment_terms ? `\nForma de pago: ${inv.issuer.payment_terms}` : '';
  const text = `Hola, ${name}:\n\nTe enviamos adjunta la factura ${inv.number}.\n${amountLine}${payLine}\n\nGracias por tu confianza.\n${inv.business.name}`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#F8F9FA;font-family:Arial,Helvetica,sans-serif;color:#140E2E;font-size:16px;line-height:1.5">
<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:20px;padding:28px">
<p style="margin:0 0 14px">Hola, ${escapeHtml(name)}:</p>
<p style="margin:0 0 14px">Te enviamos adjunta la factura <strong>${escapeHtml(inv.number)}</strong>.</p>
<p style="margin:0 0 14px">${escapeHtml(amountLine)}</p>
${payLine ? `<p style="margin:0 0 14px">Forma de pago: ${escapeHtml(inv.issuer.payment_terms ?? '')}</p>` : ''}
<p style="margin:0;color:#646075;font-size:14px">Gracias por tu confianza.<br>${escapeHtml(inv.business.name)}</p>
</div></body></html>`;
  return { subject, text, html };
}

export async function handleInvoiceSend(req: Request, deps: InvoiceSendDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, CORS);
  const token = bearerToken(req);
  const user = token ? await deps.getUser(token) : null;
  if (!token || !user || user.isAnonymous)
    return json({ error: 'Inicia sesión de nuevo.' }, 401, CORS);
  const parsed = bodySchema.safeParse(await readJson(req, 2_000));
  if (!parsed.success)
    return json({ error: parsed.error.issues[0]?.message ?? 'Petición no válida' }, 422, CORS);
  const { invoice_id, action } = parsed.data;

  const inv = await deps.loadInvoice(token, invoice_id);
  if (!inv) return json({ error: 'Factura no encontrada' }, 404, CORS);
  const to = parsed.data.to ?? inv.customer.email ?? null;
  if (action === 'send' && !to)
    return json(
      { error: 'Este cliente no tiene email. Añádelo en su ficha o escribe uno.' },
      422,
      CORS,
    );

  let pdf: Uint8Array;
  let url: string;
  try {
    pdf = await buildInvoicePdf(inv);
    url = await deps.storePdf(`${inv.business_id}/${inv.id}.pdf`, pdf);
  } catch (e) {
    deps.log?.('invoice-send: error generando el PDF', e);
    return json({ error: 'No se pudo generar el PDF de la factura.' }, 500, CORS);
  }
  if (action === 'pdf') return json({ ok: true, url }, 200, CORS);

  if (!deps.sendEmail)
    return json(
      {
        ok: true,
        url,
        delivery: 'simulated',
        error: 'Modo de prueba: el correo no se ha enviado (falta la clave de Resend).',
      },
      200,
      CORS,
    );
  const { subject, text, html } = invoiceEmail(inv);
  try {
    await deps.sendEmail({
      from: deps.config.from.replace('{business}', inv.business.name.replace(/[<>"]/g, '')),
      to: to!,
      replyTo: inv.business.contact_email ?? undefined,
      subject,
      text,
      html,
      attachments: [{ filename: `Factura-${inv.number}.pdf`, content: bytesToBase64(pdf) }],
    });
  } catch (e) {
    deps.log?.('invoice-send: error de Resend', e);
    const error = e instanceof ResendError ? e.friendly : 'No se pudo enviar el correo.';
    return json({ ok: false, url, delivery: 'failed', error }, 200, CORS);
  }
  await deps.markSent(token, inv.id, to!);
  return json({ ok: true, url, delivery: 'sent', to }, 200, CORS);
}
