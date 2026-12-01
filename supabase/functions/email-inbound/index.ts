// Edge Function: webhook de Resend (email.received). Secretos: RESEND_WEBHOOK_SECRET, RESEND_API_KEY.
import { adminNotifier, createAdminClient } from '../_shared/supabase-admin.ts';
import { verifyWebhook } from '../_shared/webhook.ts';
import { ForbiddenError, NotFoundError } from '../_shared/errors.ts';
import { handleEmailInbound } from './handler.ts';

const admin = createAdminClient();
const notify = await adminNotifier(admin);
const secret = Deno.env.get('RESEND_WEBHOOK_SECRET') ?? '';
const apiKey = Deno.env.get('RESEND_API_KEY');

Deno.serve((req) =>
  handleEmailInbound(req, {
    verify: (headers, body) => verifyWebhook(secret, headers, body),
    fetchContent: apiKey
      ? async (emailId) => {
          const res = await fetch(
            `https://api.resend.com/emails/receiving/${encodeURIComponent(emailId)}`,
            {
              headers: { Authorization: `Bearer ${apiKey}` },
            },
          );
          return res.ok ? ((await res.json()) as { text?: string; html?: string }) : null;
        }
      : undefined,
    receiveReply: async (token, from, body, messageId) => {
      const { data, error } = await admin
        .rpc('receive_email_reply', {
          p_reply_token: token,
          p_from_email: from,
          p_body: body,
          p_email_message_id: messageId,
        })
        .single();
      if (error) {
        if (error.code === 'P0002') throw new NotFoundError(error.message);
        if (error.code === '42501') throw new ForbiddenError(error.message);
        throw error;
      }
      const r = data as {
        business_id: string;
        client_id: string;
        conversation_id: string;
        duplicate: boolean;
      };
      const { data: client } = await admin
        .from('clients')
        .select('name')
        .eq('id', r.client_id)
        .single();
      return { ...r, client_name: client?.name ?? 'Tu cliente' };
    },
    notify,
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
