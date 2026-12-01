// Edge Function: formulario de contacto de la web pública.
// Secretos: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (los pone Supabase), ALLOWED_ORIGINS.
import { adminNotifier, createAdminClient, rateLimiter } from '../_shared/supabase-admin.ts';
import { parseAllowedOrigins } from '../_shared/http.ts';
import { BusinessNotFoundError, handleContact } from './handler.ts';

const admin = createAdminClient();
const allowedOrigins = parseAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS'));
const notify = await adminNotifier(admin);

Deno.serve((req) =>
  handleContact(req, {
    allowedOrigins,
    rateLimit: rateLimiter(admin),
    submitContact: async (input) => {
      const { data, error } = await admin
        .rpc('submit_contact', {
          p_business_slug: input.businessSlug,
          p_name: input.name,
          p_email: input.email,
          p_message: input.message,
          p_phone: input.phone ?? null,
          p_origin: 'form',
        })
        .single();
      if (error) {
        if (error.code === 'P0002') throw new BusinessNotFoundError();
        throw error;
      }
      return data as {
        business_id: string;
        client_id: string;
        conversation_id: string;
        is_new_client: boolean;
      };
    },
    notify: (result, input) =>
      notify(result.business_id, {
        kind: result.is_new_client ? 'new_client' : 'message',
        title: result.is_new_client
          ? `Nuevo cliente: ${input.name}`
          : `${input.name} te ha escrito`,
        body: input.message,
        data: { conversationId: result.conversation_id },
      }).then(() => undefined),
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
