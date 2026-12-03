// Edge Function: borrador de respuesta a un cliente con Claude. Secreto: ANTHROPIC_API_KEY.
import { askClaudeJson } from '../_shared/claude.ts';
import {
  createAdminClient,
  membershipOf,
  rateLimiter,
  userFromToken,
} from '../_shared/supabase-admin.ts';
import { handleAiReply, type ReplyContext } from './handler.ts';

const admin = createAdminClient();

type ConvRow = {
  channel: 'chat' | 'email';
  subject: string | null;
  business_id: string;
  businesses: { name: string; sector: string | null; city: string | null };
  clients: { name: string; notes: string | null };
};

Deno.serve((req) =>
  handleAiReply(req, {
    getUser: userFromToken(admin),
    rateLimit: rateLimiter(admin),
    loadContext: async (conversationId, userId) => {
      const { data } = await admin
        .from('conversations')
        .select(
          'business_id, channel, subject, businesses!inner(name, sector, city), clients!inner(name, notes)',
        )
        .eq('id', conversationId)
        .maybeSingle();
      const c = data as unknown as ConvRow | null;
      if (!c || (await membershipOf(admin, userId))?.business_id !== c.business_id) return null; // solo su equipo
      const { data: messages } = await admin
        .from('messages')
        .select('author, body, created_at')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(20);
      return {
        business: { name: c.businesses.name, sector: c.businesses.sector, city: c.businesses.city },
        clientName: c.clients.name,
        notes: c.clients.notes,
        channel: c.channel,
        subject: c.subject,
        messages: (messages ?? []).reverse(),
      } satisfies ReplyContext;
    },
    ask: askClaudeJson,
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
