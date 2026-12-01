// Edge Function: sugerencias de texto para redes con Claude. Secreto: ANTHROPIC_API_KEY.
import { askClaudeJson } from '../_shared/claude.ts';
import {
  createAdminClient,
  membershipOf,
  rateLimiter,
  userFromToken,
} from '../_shared/supabase-admin.ts';
import { handleAiSocial } from './handler.ts';

const admin = createAdminClient();

Deno.serve((req) =>
  handleAiSocial(req, {
    getUser: userFromToken(admin),
    rateLimit: rateLimiter(admin),
    loadBusiness: async (userId) => {
      const { data } = await admin
        .from('businesses')
        .select('name, sector, city, tagline, connected_networks')
        .eq(
          'id',
          (await membershipOf(admin, userId))?.business_id ??
            '00000000-0000-0000-0000-000000000000',
        )
        .maybeSingle();
      return data
        ? {
            name: data.name,
            sector: data.sector,
            city: data.city,
            tagline: data.tagline,
            networks: data.connected_networks ?? [],
          }
        : null;
    },
    ask: askClaudeJson,
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
