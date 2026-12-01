// Edge Function: mensaje del visitante en su chat.
import {
  adminNotifier,
  createAdminClient,
  rateLimiter,
  userFromToken,
} from '../_shared/supabase-admin.ts';
import { parseAllowedOrigins } from '../_shared/http.ts';
import { NotFoundError, RateLimitedError } from '../_shared/errors.ts';
import { handleChatSend } from './handler.ts';

const admin = createAdminClient();
const allowedOrigins = parseAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS'));
const notify = await adminNotifier(admin);

Deno.serve((req) =>
  handleChatSend(req, {
    allowedOrigins,
    getUser: userFromToken(admin),
    rateLimit: rateLimiter(admin),
    sendMessage: async (conversationId, visitorId, body) => {
      const { data, error } = await admin
        .rpc('visitor_send_message', {
          p_conversation_id: conversationId,
          p_visitor_id: visitorId,
          p_body: body,
        })
        .single();
      if (error) {
        if (error.code === 'P0002') throw new NotFoundError();
        if (error.code === 'P0429') throw new RateLimitedError();
        throw error;
      }
      const sent = data as { business_id: string; client_id: string; message_id: string };
      const { data: client } = await admin
        .from('clients')
        .select('name')
        .eq('id', sent.client_id)
        .single();
      return {
        business_id: sent.business_id,
        message_id: sent.message_id,
        client_name: client?.name ?? 'Un cliente',
      };
    },
    notify,
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
