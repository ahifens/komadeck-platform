// Edge Function: webhook de Stripe. Secretos: STRIPE_WEBHOOK_SECRET.
// Despliégala con --no-verify-jwt (Stripe no envía token de Supabase; se valida la firma).
import { adminNotifier, createAdminClient } from '../_shared/supabase-admin.ts';
import { formatEuros } from '../_shared/komadeck/types/billing.ts';
import { handleStripeWebhook } from './handler.ts';

const admin = createAdminClient();

Deno.serve(async (req) =>
  handleStripeWebhook(req, {
    secret: Deno.env.get('STRIPE_WEBHOOK_SECRET'),
    markPaid: async ({ depositId, sessionId, paymentIntent, account }) => {
      const { data, error } = await admin.rpc('stripe_deposit_paid', {
        p_deposit_id: depositId,
        p_session_id: sessionId,
        p_payment_intent: paymentIntent,
        p_account: account,
      });
      if (error) throw error;
      return data === true;
    },
    expireSession: async (sessionId) => {
      await admin
        .from('deposits')
        .update({ checkout_url: null })
        .eq('stripe_session_id', sessionId)
        .eq('status', 'pending');
    },
    updateAccount: async (accountId, enabled) => {
      await admin
        .from('billing_profiles')
        .update({ stripe_charges_enabled: enabled })
        .eq('stripe_account_id', accountId);
    },
    notifyPaid: async (depositId) => {
      const { data } = await admin
        .from('deposits')
        .select('business_id, client_id, amount_cents, concept, client:clients!inner(name)')
        .eq('id', depositId)
        .single();
      if (!data) return;
      const d = data as unknown as {
        business_id: string;
        client_id: string;
        amount_cents: number;
        concept: string;
        client: { name: string };
      };
      const notify = await adminNotifier(admin);
      await notify(d.business_id, {
        kind: 'payment',
        title: `${d.client.name} ha pagado la señal`,
        body: `${formatEuros(d.amount_cents)} · ${d.concept}`,
        data: { clientId: d.client_id },
      });
    },
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
