// Edge Function: abrir un chat desde la web (visitante con sesión anónima).
import {
  adminNotifier,
  createAdminClient,
  rateLimiter,
  userFromToken,
} from '../_shared/supabase-admin.ts';
import { parseAllowedOrigins } from '../_shared/http.ts';
import { NotFoundError } from '../_shared/errors.ts';
import { handleChatStart, type ChatStartResult } from './handler.ts';

const admin = createAdminClient();
const allowedOrigins = parseAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS'));
const notify = await adminNotifier(admin);

Deno.serve((req) =>
  handleChatStart(req, {
    allowedOrigins,
    getUser: userFromToken(admin),
    rateLimit: rateLimiter(admin),
    startChat: async (input, visitorId) => {
      const { data, error } = await admin
        .rpc('submit_contact', {
          p_business_slug: input.businessSlug,
          p_name: input.name,
          p_email: input.email,
          p_message: input.message,
          p_origin: 'chat',
          p_visitor_id: visitorId,
        })
        .single();
      if (error) {
        if (error.code === 'P0002') throw new NotFoundError();
        throw error;
      }
      return data as ChatStartResult;
    },
    notify,
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
