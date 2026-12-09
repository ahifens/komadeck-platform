// Pedir una señal: crea la señal (RPC con el token de quien llama), genera el enlace de pago
// de Stripe en la cuenta del negocio y, si se pide, lo envía al cliente por correo.
// También regenera el enlace de una señal pendiente ({ deposit_id }).
import { z } from 'zod';
import { escapeHtml } from '../_shared/komadeck/email/index.ts';
import { depositDraftSchema } from '../_shared/komadeck/schemas/billing.ts';
import { formatEuros } from '../_shared/komadeck/types/billing.ts';
import { bearerToken, json, readJson } from '../_shared/http.ts';
import { APP_CORS as CORS } from '../_shared/cors-app.ts';
import { ResendError, type OutgoingEmail } from '../_shared/resend.ts';
import { StripeError, type StripeClient } from '../_shared/stripe.ts';

export type DepositContext = {
  id: string;
  business_id: string;
  concept: string;
  total_cents: number;
  percent: number;
  amount_cents: number;
  status: 'pending' | 'paid' | 'cancelled';
  client: { name: string; email: string | null };
  business: { name: string; slug: string; contact_email: string | null };
};

export type DepositCreateDeps = {
  getUser: (token: string) => Promise<{ id: string; isAnonymous: boolean } | null>;
  createDeposit: (
    token: string,
    input: { client_id: string; concept: string; total_cents: number; percent: number },
  ) => Promise<{ id: string } | { error: string }>;
  /** Con el token de quien llama: null si no es de su negocio. */
  loadDeposit: (token: string, id: string) => Promise<DepositContext | null>;
  stripeAccount: (businessId: string) => Promise<{ id: string | null; enabled: boolean }>;
  saveSession: (
    depositId: string,
    s: { id: string; url: string; expires_at: number },
  ) => Promise<void>;
  stripe?: StripeClient;
  sendEmail?: (email: OutgoingEmail) => Promise<{ id: string }>;
  config: { webUrl: string; from: string };
  now?: () => number;
  log?: (msg: string, extra?: unknown) => void;
};

const bodySchema = z.union([
  depositDraftSchema,
  z.object({ deposit_id: z.uuid(), send_email: z.boolean().default(false) }),
]);

export function depositEmail(d: DepositContext, url: string) {
  const amount = formatEuros(d.amount_cents);
  const subject = `${d.business.name}: enlace para pagar la señal (${amount})`;
  const text = `Hola, ${d.client.name}:\n\nPara reservar tu encargo «${d.concept}» con ${d.business.name}, paga la señal de ${amount} (${d.percent} % de ${formatEuros(d.total_cents)}) en este enlace seguro de Stripe:\n\n${url}\n\nEl enlace caduca en 24 horas. Si caduca, pídenos uno nuevo.\n\n${d.business.name}`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#F8F9FA;font-family:Arial,Helvetica,sans-serif;color:#140E2E;font-size:16px;line-height:1.5">
<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:20px;padding:28px">
<p style="margin:0 0 14px">Hola, ${escapeHtml(d.client.name)}:</p>
<p style="margin:0 0 14px">Para reservar tu encargo <strong>«${escapeHtml(d.concept)}»</strong> con ${escapeHtml(d.business.name)}, paga la señal de <strong>${amount}</strong> (${d.percent} % de ${formatEuros(d.total_cents)}).</p>
<p style="margin:0 0 18px"><a href="${escapeHtml(url)}" style="display:inline-block;background:#140E2E;color:#FFFFFF;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px">Pagar ${amount}</a></p>
<p style="margin:0;color:#646075;font-size:14px">Pago seguro con Stripe. El enlace caduca en 24 horas.</p>
</div></body></html>`;
  return { subject, text, html };
}

export async function handleDepositCreate(
  req: Request,
  deps: DepositCreateDeps,
): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, CORS);
  const token = bearerToken(req);
  const user = token ? await deps.getUser(token) : null;
  if (!token || !user || user.isAnonymous)
    return json({ error: 'Inicia sesión de nuevo.' }, 401, CORS);
  const parsed = bodySchema.safeParse(await readJson(req, 4_000));
  if (!parsed.success)
    return json({ error: parsed.error.issues[0]?.message ?? 'Petición no válida' }, 422, CORS);
  const body = parsed.data;

  let depositId: string;
  if ('deposit_id' in body) depositId = body.deposit_id;
  else {
    const created = await deps.createDeposit(token, {
      client_id: body.client_id,
      concept: body.concept,
      total_cents: body.total_cents,
      percent: body.percent,
    });
    if ('error' in created) return json({ error: created.error }, 422, CORS);
    depositId = created.id;
  }
  const d = await deps.loadDeposit(token, depositId);
  if (!d) return json({ error: 'Señal no encontrada' }, 404, CORS);
  if (d.status !== 'pending') return json({ error: 'Esta señal ya no está pendiente' }, 409, CORS);

  // Sin Stripe la señal queda creada: se puede cobrar por transferencia o Bizum y marcarla.
  if (!deps.stripe)
    return json(
      {
        ok: true,
        deposit_id: d.id,
        payment: 'unavailable',
        error:
          'Los cobros con tarjeta aún no están activados (falta la clave de Stripe). Cuando te pague por transferencia o Bizum, márcala como pagada.',
      },
      200,
      CORS,
    );
  const account = await deps.stripeAccount(d.business_id);
  if (!account.id || !account.enabled)
    return json(
      {
        ok: true,
        deposit_id: d.id,
        payment: 'not_connected',
        error:
          'Para cobrar con tarjeta, conecta Stripe en Ajustes › Facturación y cobros. Mientras, puedes marcarla como pagada cuando recibas transferencia o Bizum.',
      },
      200,
      CORS,
    );

  const now = deps.now?.() ?? Date.now();
  const expires = Math.floor(now / 1000) + 23 * 3600 + 30 * 60;
  const back = (estado: string) =>
    `${deps.config.webUrl}/pago?estado=${estado}&negocio=${encodeURIComponent(d.business.slug)}`;
  let session: { id: string; url: string };
  try {
    session = await deps.stripe<{ id: string; url: string }>(
      'POST',
      '/checkout/sessions',
      {
        mode: 'payment',
        locale: 'es',
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'eur',
              unit_amount: d.amount_cents,
              product_data: {
                name: `Señal: ${d.concept}`.slice(0, 250),
                description: `${d.percent} % de ${formatEuros(d.total_cents)}`,
              },
            },
          },
        ],
        customer_email: d.client.email ?? undefined,
        client_reference_id: d.id,
        metadata: { deposit_id: d.id },
        payment_intent_data: {
          metadata: { deposit_id: d.id },
          description: `Señal: ${d.concept}`.slice(0, 250),
        },
        success_url: back('ok'),
        cancel_url: back('cancelado'),
        expires_at: expires,
      },
      { account: account.id, idempotencyKey: `deposit-${d.id}-${Math.floor(now / 60000)}` },
    );
  } catch (e) {
    deps.log?.('deposit-create: error de Stripe', e);
    const error = e instanceof StripeError ? e.friendly : 'No se pudo crear el enlace de pago.';
    return json({ ok: true, deposit_id: d.id, payment: 'failed', error }, 200, CORS);
  }
  await deps.saveSession(d.id, { id: session.id, url: session.url, expires_at: expires });

  let delivery: 'sent' | 'simulated' | 'failed' | 'no_email' | 'skipped' = 'skipped';
  let emailError: string | undefined;
  if (body.send_email) {
    if (!d.client.email) delivery = 'no_email';
    else if (!deps.sendEmail) delivery = 'simulated';
    else {
      const { subject, text, html } = depositEmail(d, session.url);
      try {
        await deps.sendEmail({
          from: deps.config.from.replace('{business}', d.business.name.replace(/[<>"]/g, '')),
          to: d.client.email,
          replyTo: d.business.contact_email ?? undefined,
          subject,
          text,
          html,
        });
        delivery = 'sent';
      } catch (e) {
        deps.log?.('deposit-create: error de Resend', e);
        delivery = 'failed';
        emailError = e instanceof ResendError ? e.friendly : 'No se pudo enviar el correo.';
      }
    }
  }
  return json(
    {
      ok: true,
      deposit_id: d.id,
      payment: 'link',
      url: session.url,
      delivery,
      email_error: emailError,
    },
    200,
    CORS,
  );
}
