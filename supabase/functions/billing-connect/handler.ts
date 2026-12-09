// Conectar el negocio con Stripe (Stripe Connect Express): cada negocio cobra en su propia
// cuenta; KomaDeck no toca el dinero. Solo dueño/administración con el panel desbloqueado.
import { z } from 'zod';
import { bearerToken, json, readJson } from '../_shared/http.ts';
import { APP_CORS as CORS } from '../_shared/cors-app.ts';
import { StripeError, type StripeClient } from '../_shared/stripe.ts';

export type ConnectContext = {
  businessId: string;
  businessName: string;
  contactEmail: string | null;
  stripeAccountId: string | null;
  hasProfile: boolean;
};

export type BillingConnectDeps = {
  getUser: (token: string) => Promise<{ id: string; isAnonymous: boolean } | null>;
  /** RPC billing_connect_check con el token de quien llama (exige rol y PIN). */
  check: (token: string) => Promise<ConnectContext | { error: string }>;
  saveAccount: (businessId: string, accountId: string, chargesEnabled: boolean) => Promise<void>;
  stripe?: StripeClient;
  config: { webUrl: string };
  log?: (msg: string, extra?: unknown) => void;
};

const NOT_CONFIGURED =
  'Los cobros con tarjeta aún no están activados en este servidor (falta la clave de Stripe). Puedes registrar las señales pagadas por transferencia o Bizum.';

export async function handleBillingConnect(
  req: Request,
  deps: BillingConnectDeps,
): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, CORS);
  const token = bearerToken(req);
  const user = token ? await deps.getUser(token) : null;
  if (!token || !user || user.isAnonymous)
    return json({ error: 'Inicia sesión de nuevo.' }, 401, CORS);
  const parsed = z
    .object({ action: z.enum(['onboard', 'refresh']).default('onboard') })
    .safeParse((await readJson(req, 1_000)) ?? {});
  if (!parsed.success) return json({ error: 'Petición no válida' }, 422, CORS);

  const ctx = await deps.check(token);
  if ('error' in ctx) return json({ error: ctx.error }, 403, CORS);
  if (!ctx.hasProfile)
    return json(
      { error: 'Guarda primero tus datos de facturación.', code: 'no_profile' },
      409,
      CORS,
    );
  if (!deps.stripe) return json({ error: NOT_CONFIGURED, code: 'not_configured' }, 503, CORS);

  try {
    if (parsed.data.action === 'refresh') {
      if (!ctx.stripeAccountId)
        return json({ connected: false, charges_enabled: false }, 200, CORS);
      const acc = await deps.stripe<{ charges_enabled: boolean }>(
        'GET',
        `/accounts/${ctx.stripeAccountId}`,
      );
      await deps.saveAccount(ctx.businessId, ctx.stripeAccountId, !!acc.charges_enabled);
      return json({ connected: true, charges_enabled: !!acc.charges_enabled }, 200, CORS);
    }

    let accountId = ctx.stripeAccountId;
    if (!accountId) {
      const acc = await deps.stripe<{ id: string }>(
        'POST',
        '/accounts',
        {
          type: 'express',
          country: 'ES',
          email: ctx.contactEmail ?? undefined,
          business_profile: { name: ctx.businessName },
          capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
          metadata: { business_id: ctx.businessId },
        },
        { idempotencyKey: `connect-${ctx.businessId}` },
      );
      accountId = acc.id;
      await deps.saveAccount(ctx.businessId, accountId, false);
    }
    const link = await deps.stripe<{ url: string }>('POST', '/account_links', {
      account: accountId,
      type: 'account_onboarding',
      refresh_url: `${deps.config.webUrl}/pago?estado=stripe-reintentar`,
      return_url: `${deps.config.webUrl}/pago?estado=stripe-listo`,
    });
    return json({ url: link.url }, 200, CORS);
  } catch (e) {
    deps.log?.('billing-connect: error de Stripe', e);
    const error = e instanceof StripeError ? e.friendly : 'No se pudo conectar con Stripe.';
    return json({ error }, 502, CORS);
  }
}
