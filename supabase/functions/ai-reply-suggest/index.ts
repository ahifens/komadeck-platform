// Edge Function: borrador de respuesta a un cliente con Claude. Secreto: ANTHROPIC_API_KEY.
import { askClaudeJson } from '../_shared/claude.ts';
import { createAdminClient, rateLimiter, userFromToken } from '../_shared/supabase-admin.ts';
import { handleAiReply, type ReplyContext } from './handler.ts';

const admin = createAdminClient();

type ConvRow = {
  channel: 'chat' | 'email';
  subject: string | null;
  businesses: { name: string; sector: string | null; city: string | null; owner_id: string };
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
          'channel, subject, businesses!inner(name, sector, city, owner_id), clients!inner(name, notes)',
        )
        .eq('id', conversationId)
        .maybeSingle();
      const c = data as unknown as ConvRow | null;
      if (!c || c.businesses.owner_id !== userId) return null;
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
