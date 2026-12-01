// Respuesta del empresario por correo (lo llama la app con el token del usuario).
// Niveles: sin RESEND_API_KEY → simulado; Resend sin dominio → solo a tu email; con dominio → completo.
import { emailSendSchema } from '../_shared/komadeck/schemas/contact.ts';
import { buildReplyEmail, replyAddress } from '../_shared/komadeck/email/index.ts';
import { bearerToken, json, readJson } from '../_shared/http.ts';
import { ResendError, type OutgoingEmail } from '../_shared/resend.ts';

export type ConversationContext = {
  conversation: {
    id: string;
    business_id: string;
    subject: string | null;
    reply_token: string;
    channel: 'chat' | 'email';
  };
  client: { name: string; email: string | null };
  business: { name: string; slug: string; contact_email: string | null };
  /** Message-ID del último correo del cliente (para que el email salga en el mismo hilo). */
  lastClientEmailId: string | null;
};

export type EmailSendDeps = {
  getUser: (token: string) => Promise<{ id: string; isAnonymous: boolean } | null>;
  /** Devuelve la conversación solo si pertenece al negocio de este usuario. */
  loadContext: (conversationId: string, userId: string) => Promise<ConversationContext | null>;
  insertMessage: (ctx: ConversationContext, body: string) => Promise<string>;
  updateDelivery: (
    messageId: string,
    status: 'sent' | 'simulated' | 'failed',
    error: string | null,
    emailId: string | null,
  ) => Promise<void>;
  /** undefined = sin clave de Resend (modo simulado). */
  sendEmail?: (email: OutgoingEmail) => Promise<{ id: string }>;
  config: { from: string; inboundDomain?: string; webUrl: string };
  log?: (msg: string, extra?: unknown) => void;
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

export function subjectFor(subject: string | null, businessName: string): string {
  if (!subject) return `Mensaje de ${businessName}`;
  return /^re:/i.test(subject) ? subject : `Re: ${subject}`;
}

export async function handleEmailSend(req: Request, deps: EmailSendDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, CORS);

  const token = bearerToken(req);
  const user = token ? await deps.getUser(token) : null;
  if (!user || user.isAnonymous) return json({ error: 'Inicia sesión de nuevo.' }, 401, CORS);

  const parsed = emailSendSchema.safeParse(await readJson(req, 20_000));
  if (!parsed.success)
    return json({ error: parsed.error.issues[0]?.message ?? 'Petición no válida' }, 422, CORS);

  const ctx = await deps.loadContext(parsed.data.conversationId, user.id);
  if (!ctx) return json({ error: 'Conversación no encontrada' }, 404, CORS);
  if (ctx.conversation.channel !== 'email')
    return json({ error: 'Esta conversación es de chat.' }, 409, CORS);
  if (!ctx.client.email)
    return json({ error: 'Este cliente no tiene email. Añádelo en su ficha.' }, 422, CORS);

  // 1) Guardamos la respuesta: aparece en la conversación aunque el envío falle.
  const messageId = await deps.insertMessage(ctx, parsed.data.body);

  // 2) Modo simulado (sin clave de Resend).
  if (!deps.sendEmail) {
    await deps.updateDelivery(messageId, 'simulated', null, null);
    return json({ ok: true, messageId, delivery: 'simulated' }, 200, CORS);
  }

  // 3) Envío real.
  const publicUrl = `${deps.config.webUrl.replace(/\/$/, '')}/${ctx.business.slug}`;
  const { text, html } = buildReplyEmail({
    businessName: ctx.business.name,
    body: parsed.data.body,
    publicUrl,
  });
  const replyTo = deps.config.inboundDomain
    ? replyAddress(ctx.conversation.reply_token, deps.config.inboundDomain)
    : (ctx.business.contact_email ?? undefined);
  try {
    const sent = await deps.sendEmail({
      from: deps.config.from.replace('{business}', ctx.business.name.replace(/[<>"]/g, '')),
      to: ctx.client.email,
      replyTo,
      subject: subjectFor(ctx.conversation.subject, ctx.business.name),
      text,
      html,
      headers: ctx.lastClientEmailId
        ? { 'In-Reply-To': ctx.lastClientEmailId, References: ctx.lastClientEmailId }
        : undefined,
    });
    await deps.updateDelivery(messageId, 'sent', null, sent.id);
    return json({ ok: true, messageId, delivery: 'sent' }, 200, CORS);
  } catch (e) {
    const friendly =
      e instanceof ResendError ? e.friendly : 'No se pudo enviar el correo. Inténtalo de nuevo.';
    deps.log?.('email-send: error de Resend', e);
    await deps.updateDelivery(messageId, 'failed', friendly, null);
    return json({ ok: false, messageId, delivery: 'failed', error: friendly }, 502, CORS);
  }
}
