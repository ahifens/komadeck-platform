// Webhook de Stripe (eventos de las cuentas conectadas): señal pagada, enlace caducado y
// estado de la cuenta. Se comprueba la firma con STRIPE_WEBHOOK_SECRET.
import { json } from '../_shared/http.ts';
import { verifyStripeSignature } from '../_shared/stripe.ts';

type StripeEvent = {
  type: string;
  account?: string;
  data: { object: Record<string, unknown> };
};

export type StripeWebhookDeps = {
  secret: string | undefined;
  markPaid: (input: {
    depositId: string;
    sessionId: string;
    paymentIntent: string | null;
    account: string;
  }) => Promise<boolean>;
  expireSession: (sessionId: string) => Promise<void>;
  updateAccount: (accountId: string, chargesEnabled: boolean) => Promise<void>;
  notifyPaid?: (depositId: string) => Promise<void>;
  now?: () => number;
  log?: (msg: string, extra?: unknown) => void;
};

export async function handleStripeWebhook(
  req: Request,
  deps: StripeWebhookDeps,
): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  if (!deps.secret) return json({ error: 'Webhook no configurado' }, 503);
  const payload = await req.text();
  if (payload.length > 200_000) return json({ error: 'Demasiado grande' }, 413);
  const ok = await verifyStripeSignature(
    payload,
    req.headers.get('stripe-signature'),
    deps.secret,
    deps.now ? Math.floor(deps.now() / 1000) : undefined,
  );
  if (!ok) return json({ error: 'Firma no válida' }, 400);

  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return json({ error: 'JSON no válido' }, 400);
  }
  const obj = event.data?.object ?? {};
  const meta = (obj.metadata ?? {}) as Record<string, string>;

  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      if (obj.payment_status !== 'paid' || !meta.deposit_id || !event.account) break;
      const paid = await deps.markPaid({
        depositId: meta.deposit_id,
        sessionId: String(obj.id),
        paymentIntent: typeof obj.payment_intent === 'string' ? obj.payment_intent : null,
        account: event.account,
      });
      if (paid) await deps.notifyPaid?.(meta.deposit_id).catch((e) => deps.log?.('push', e));
      else deps.log?.('stripe-webhook: señal no actualizada', { deposit: meta.deposit_id });
      break;
    }
    case 'checkout.session.expired':
      await deps.expireSession(String(obj.id));
      break;
    case 'account.updated':
      await deps.updateAccount(String(obj.id), obj.charges_enabled === true);
      break;
  }
  return json({ received: true }, 200);
}
