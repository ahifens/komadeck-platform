// Edge Function: pedir una señal. Secretos: STRIPE_SECRET_KEY y RESEND_API_KEY (opcionales),
// EMAIL_FROM, WEB_URL.
import { createAdminClient, createUserClient, userFromToken } from '../_shared/supabase-admin.ts';
import { createStripe } from '../_shared/stripe.ts';
import { sendWithResend } from '../_shared/resend.ts';
import { dbMessage } from '../_shared/cors-app.ts';
import { handleDepositCreate, type DepositContext } from './handler.ts';

const admin = createAdminClient();
const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
const resendKey = Deno.env.get('RESEND_API_KEY');

Deno.serve((req) =>
  handleDepositCreate(req, {
    getUser: userFromToken(admin),
    createDeposit: async (token, i) => {
      const { data, error } = await createUserClient(token).rpc('create_deposit', {
        p_client_id: i.client_id,
        p_concept: i.concept,
        p_total_cents: i.total_cents,
        p_percent: i.percent,
      });
      if (error || !data) return { error: dbMessage(error, 'No se pudo crear la señal.') };
      return { id: (data as { id: string }).id };
    },
    loadDeposit: async (token, id) => {
      const { data } = await createUserClient(token)
        .from('deposits')
        .select(
          'id, business_id, concept, total_cents, percent, amount_cents, status, client:clients!inner(name, email), business:businesses!inner(name, slug, contact_email)',
        )
        .eq('id', id)
        .maybeSingle();
      return (data as unknown as DepositContext | null) ?? null;
    },
    stripeAccount: async (businessId) => {
      const { data } = await admin
        .from('billing_profiles')
        .select('stripe_account_id, stripe_charges_enabled')
        .eq('business_id', businessId)
        .maybeSingle();
      return { id: data?.stripe_account_id ?? null, enabled: !!data?.stripe_charges_enabled };
    },
    saveSession: async (depositId, s) => {
      const { error } = await admin
        .from('deposits')
        .update({
          stripe_session_id: s.id,
          checkout_url: s.url,
          checkout_expires_at: new Date(s.expires_at * 1000).toISOString(),
        })
        .eq('id', depositId)
        .eq('status', 'pending');
      if (error) throw error;
    },
    stripe: stripeKey ? createStripe(stripeKey) : undefined,
    sendEmail: resendKey ? (email) => sendWithResend(resendKey, email) : undefined,
    config: {
      webUrl: Deno.env.get('WEB_URL') ?? 'http://localhost:3000',
      from: Deno.env.get('EMAIL_FROM') ?? '{business} vía KomaDeck <onboarding@resend.dev>',
    },
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
