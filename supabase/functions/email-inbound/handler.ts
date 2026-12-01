// Webhook de Resend para correos recibidos: las respuestas de los clientes
// entran en su conversación. Solo se usa con dominio propio (nivel 3) o con el
// script de simulación (pnpm --filter @komadeck/db simulate:reply).
import {
  extractReplyToken,
  htmlToText,
  parseEmailAddress,
  stripQuotedReply,
} from '../_shared/komadeck/email/index.ts';
import { json } from '../_shared/http.ts';
import { ForbiddenError, NotFoundError } from '../_shared/errors.ts';
import type { Notify } from '../_shared/push.ts';

export type InboundEmail = {
  from: string;
  to: string[];
  subject?: string;
  text?: string;
  html?: string;
  messageId: string;
};

export type EmailInboundDeps = {
  verify: (headers: Headers, body: string) => Promise<boolean>;
  /**
   * Si el webhook no trae el contenido, lo pide a la API de Resend con el id del email.
   * ⚠️ Comprueba el endpoint en la documentación de Resend al activar el nivel 3.
   */
  fetchContent?: (emailId: string) => Promise<{ text?: string; html?: string } | null>;
  receiveReply: (
    token: string,
    from: string,
    body: string,
    messageId: string,
  ) => Promise<{
    business_id: string;
    conversation_id: string;
    client_name: string;
    duplicate: boolean;
  }>;
  notify?: Notify;
  log?: (msg: string, extra?: unknown) => void;
};

type ResendEvent = {
  type?: string;
  data?: {
    email_id?: string;
    id?: string;
    from?: string;
    to?: string[] | string;
    subject?: string;
    text?: string;
    html?: string;
    message_id?: string;
    headers?: Record<string, string>;
  };
};

/** Normaliza el evento de Resend (los campos pueden variar ligeramente entre versiones). */
export function parseInboundEvent(evt: ResendEvent): (InboundEmail & { emailId?: string }) | null {
  const d = evt.data;
  if (!d?.from) return null;
  const to = Array.isArray(d.to) ? d.to : d.to ? [d.to] : [];
  const messageId = d.message_id ?? d.headers?.['message-id'] ?? d.email_id ?? d.id;
  if (!messageId) return null;
  return {
    from: d.from,
    to,
    subject: d.subject,
    text: d.text,
    html: d.html,
    messageId,
    emailId: d.email_id ?? d.id,
  };
}

export async function handleEmailInbound(req: Request, deps: EmailInboundDeps): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const raw = await req.text();
  if (raw.length > 1_000_000) return json({ error: 'Demasiado grande' }, 413);
  if (!(await deps.verify(req.headers, raw))) return json({ error: 'Firma no válida' }, 401);

  let evt: ResendEvent;
  try {
    evt = JSON.parse(raw) as ResendEvent;
  } catch {
    return json({ error: 'JSON no válido' }, 400);
  }
  // Respondemos 200 a lo que ignoramos para que Resend no reintente.
  if (evt.type !== 'email.received') return json({ ignored: 'evento no relevante' }, 200);
  const email = parseInboundEvent(evt);
  if (!email) return json({ ignored: 'evento incompleto' }, 200);
  const token = extractReplyToken(email.to);
  if (!token) return json({ ignored: 'no es una respuesta a KomaDeck' }, 200);

  let { text, html } = email;
  if (!text && !html && email.emailId && deps.fetchContent) {
    const content = await deps.fetchContent(email.emailId);
    text = content?.text;
    html = content?.html;
  }
  const body = stripQuotedReply(text ?? (html ? htmlToText(html) : ''));
  if (!body) return json({ ignored: 'correo vacío' }, 200);

  try {
    const r = await deps.receiveReply(token, parseEmailAddress(email.from), body, email.messageId);
    if (!r.duplicate) {
      await deps
        .notify?.(r.business_id, {
          kind: 'message',
          title: `${r.client_name} ha respondido a tu correo`,
          body,
          data: { conversationId: r.conversation_id },
        })
        .catch((e) => deps.log?.('email-inbound: error al notificar', e));
    }
    return json({ ok: true, duplicate: r.duplicate }, 200);
  } catch (e) {
    if (e instanceof NotFoundError || e instanceof ForbiddenError) {
      deps.log?.('email-inbound: ignorado', (e as Error).message);
      return json({ ignored: (e as Error).message }, 200);
    }
    deps.log?.('email-inbound: error', e);
    return json({ error: 'Error interno' }, 500); // Resend reintentará
  }
}
