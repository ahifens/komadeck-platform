// Edge Function: respuesta del empresario por correo con Resend.
// Secretos: RESEND_API_KEY (opcional: sin ella, modo simulado), EMAIL_FROM, INBOUND_DOMAIN (opcional), WEB_URL.
import { createAdminClient, membershipOf, userFromToken } from '../_shared/supabase-admin.ts';
import { sendWithResend } from '../_shared/resend.ts';
import { handleEmailSend, type ConversationContext } from './handler.ts';

type ConvRow = {
  id: string;
  business_id: string;
  subject: string | null;
  reply_token: string;
  channel: 'chat' | 'email';
  businesses: { name: string; slug: string; contact_email: string | null };
  clients: { name: string; email: string | null };
};

const admin = createAdminClient();
const apiKey = Deno.env.get('RESEND_API_KEY');

Deno.serve((req) =>
  handleEmailSend(req, {
    getUser: userFromToken(admin),
    loadContext: async (conversationId, userId) => {
      const { data: conv } = await admin
        .from('conversations')
        .select(
          'id, business_id, client_id, subject, reply_token, channel, businesses!inner(name, slug, contact_email), clients!inner(name, email)',
        )
        .eq('id', conversationId)
        .maybeSingle();
      const c = conv as unknown as ConvRow | null;
      if (!c || (await membershipOf(admin, userId))?.business_id !== c.business_id) return null; // solo su equipo
      const { data: last } = await admin
        .from('messages')
        .select('email_message_id')
        .eq('conversation_id', conversationId)
        .eq('author', 'client')
        .not('email_message_id', 'is', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      return {
        conversation: {
          id: c.id,
          business_id: c.business_id,
          subject: c.subject,
          reply_token: c.reply_token,
          channel: c.channel,
        },
        client: { name: c.clients.name, email: c.clients.email },
        business: {
          name: c.businesses.name,
          slug: c.businesses.slug,
          contact_email: c.businesses.contact_email,
        },
        lastClientEmailId: last?.email_message_id ?? null,
      } satisfies ConversationContext;
    },
    insertMessage: async (ctx, body) => {
      const { data, error } = await admin
        .from('messages')
        .insert({
          conversation_id: ctx.conversation.id,
          business_id: ctx.conversation.business_id,
          author: 'business',
          body,
        })
        .select('id')
        .single();
      if (error) throw error;
      return data.id as string;
    },
    updateDelivery: async (id, status, err, emailId) => {
      await admin
        .from('messages')
        .update({ delivery_status: status, delivery_error: err, email_message_id: emailId })
        .eq('id', id);
    },
    sendEmail: apiKey ? (email) => sendWithResend(apiKey, email) : undefined,
    config: {
      // Sin dominio propio, Resend solo permite este remitente (y solo envía a tu email).
      from: Deno.env.get('EMAIL_FROM') ?? '{business} vía KomaDeck <onboarding@resend.dev>',
      inboundDomain: Deno.env.get('INBOUND_DOMAIN') || undefined,
      webUrl: Deno.env.get('WEB_URL') ?? 'http://localhost:3000',
    },
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
