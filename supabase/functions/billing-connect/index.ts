// Edge Function: conectar el negocio con Stripe. Secretos: STRIPE_SECRET_KEY (opcional), WEB_URL.
import { createAdminClient, createUserClient, userFromToken } from '../_shared/supabase-admin.ts';
import { createStripe } from '../_shared/stripe.ts';
import { dbMessage } from '../_shared/cors-app.ts';
import { handleBillingConnect } from './handler.ts';

const admin = createAdminClient();
const key = Deno.env.get('STRIPE_SECRET_KEY');

type Row = {
  business_id: string;
  business_name: string;
  contact_email: string | null;
  stripe_account_id: string | null;
  has_profile: boolean;
};

Deno.serve((req) =>
  handleBillingConnect(req, {
    getUser: userFromToken(admin),
    check: async (token) => {
      const { data, error } = await createUserClient(token).rpc('billing_connect_check');
      const row = (data as Row[] | null)?.[0];
      if (error || !row) return { error: dbMessage(error, 'No tienes permiso para esto.') };
      return {
        businessId: row.business_id,
        businessName: row.business_name,
        contactEmail: row.contact_email,
        stripeAccountId: row.stripe_account_id,
        hasProfile: row.has_profile,
      };
    },
    saveAccount: async (businessId, accountId, chargesEnabled) => {
      const { error } = await admin
        .from('billing_profiles')
        .update({ stripe_account_id: accountId, stripe_charges_enabled: chargesEnabled })
        .eq('business_id', businessId);
      if (error) throw error;
    },
    stripe: key ? createStripe(key) : undefined,
    config: { webUrl: Deno.env.get('WEB_URL') ?? 'http://localhost:3000' },
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
