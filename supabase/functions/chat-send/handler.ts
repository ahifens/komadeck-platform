// Mensajes del visitante en su chat ya abierto.
import { chatSendSchema } from '../_shared/komadeck/schemas/contact.ts';
import {
  bearerToken,
  clientIp,
  corsHeaders,
  hashKey,
  isForbiddenOrigin,
  json,
  readJson,
  TOO_MANY,
} from '../_shared/http.ts';
import { NotFoundError, RateLimitedError } from '../_shared/errors.ts';
import type { Notify } from '../_shared/push.ts';

export type ChatSendDeps = {
  allowedOrigins: string[];
  getUser: (token: string) => Promise<{ id: string; isAnonymous: boolean } | null>;
  rateLimit: (key: string, max: number, windowSeconds: number) => Promise<boolean>;
  /** Inserta el mensaje si la conversación es de este visitante. */
  sendMessage: (
    conversationId: string,
    visitorId: string,
    body: string,
  ) => Promise<{ business_id: string; client_name: string; message_id: string }>;
  notify?: Notify;
  log?: (msg: string, extra?: unknown) => void;
};

export async function handleChatSend(req: Request, deps: ChatSendDeps): Promise<Response> {
  const cors = corsHeaders(req, deps.allowedOrigins);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, cors);
  if (isForbiddenOrigin(req, deps.allowedOrigins))
    return json({ error: 'Origen no permitido' }, 403, cors);

  const token = bearerToken(req);
  const user = token ? await deps.getUser(token) : null;
  if (!user?.isAnonymous)
    return json({ error: 'Sesión de chat no válida. Recarga la página.' }, 401, cors);

  const raw = await readJson(req, 10_000);
  if (raw === 'too_large') return json({ error: 'El mensaje es demasiado largo' }, 413, cors);
  const parsed = chatSendSchema.safeParse(raw);
  if (!parsed.success)
    return json({ error: parsed.error.issues[0]?.message ?? 'Petición no válida' }, 422, cors);

  const ipKey = await hashKey(clientIp(req));
  if (!(await deps.rateLimit(`chat-send:ip:${ipKey}`, 60, 600)))
    return json({ error: TOO_MANY }, 429, cors);

  let sent: Awaited<ReturnType<ChatSendDeps['sendMessage']>>;
  try {
    sent = await deps.sendMessage(parsed.data.conversationId, user.id, parsed.data.body);
  } catch (e) {
    if (e instanceof NotFoundError)
      return json({ error: 'Esta conversación ya no existe.' }, 404, cors);
    if (e instanceof RateLimitedError) return json({ error: TOO_MANY }, 429, cors);
    deps.log?.('chat-send: error', e);
    return json({ error: 'No se pudo enviar. Inténtalo de nuevo.' }, 500, cors);
  }

  try {
    await deps.notify?.(sent.business_id, {
      kind: 'message',
      title: `${sent.client_name} te escribe por chat`,
      body: parsed.data.body,
      data: { conversationId: parsed.data.conversationId },
    });
  } catch (e) {
    deps.log?.('chat-send: error al notificar', e);
  }
  return json({ ok: true, messageId: sent.message_id }, 200, cors);
}
