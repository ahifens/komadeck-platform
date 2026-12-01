// Inicio de chat desde la web. El visitante ya tiene sesión anónima de Supabase (JWT).
import {
  chatStartSchema,
  looksLikeBot,
  type ChatStartInput,
} from '../_shared/komadeck/schemas/contact.ts';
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
import { NotFoundError } from '../_shared/errors.ts';
import type { Notify } from '../_shared/push.ts';

export type ChatStartResult = {
  business_id: string;
  client_id: string;
  conversation_id: string;
  is_new_client: boolean;
};

export type ChatStartDeps = {
  allowedOrigins: string[];
  /** Usuario del JWT (debe ser anónimo: es un visitante). */
  getUser: (token: string) => Promise<{ id: string; isAnonymous: boolean } | null>;
  rateLimit: (key: string, max: number, windowSeconds: number) => Promise<boolean>;
  startChat: (input: ChatStartInput, visitorId: string) => Promise<ChatStartResult>;
  notify?: Notify;
  now?: () => number;
  log?: (msg: string, extra?: unknown) => void;
};

export async function handleChatStart(req: Request, deps: ChatStartDeps): Promise<Response> {
  const cors = corsHeaders(req, deps.allowedOrigins);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, cors);
  if (isForbiddenOrigin(req, deps.allowedOrigins))
    return json({ error: 'Origen no permitido' }, 403, cors);

  const token = bearerToken(req);
  const user = token ? await deps.getUser(token) : null;
  if (!user?.isAnonymous)
    return json({ error: 'Sesión de chat no válida. Recarga la página.' }, 401, cors);

  const raw = await readJson(req);
  if (raw === 'too_large') return json({ error: 'El mensaje es demasiado largo' }, 413, cors);
  if (!raw || typeof raw !== 'object') return json({ error: 'Petición no válida' }, 400, cors);
  const maybe = raw as { website_url?: string; startedAt?: number };
  if (
    typeof maybe.startedAt === 'number' &&
    looksLikeBot({ website_url: maybe.website_url, startedAt: maybe.startedAt }, deps.now?.())
  ) {
    deps.log?.('chat-start: descartado por antispam');
    return json({ ok: true, conversationId: null }, 200, cors);
  }

  const parsed = chatStartSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[i.path.join('.')] ??= i.message;
    return json({ error: 'Revisa los campos marcados', fieldErrors }, 422, cors);
  }
  const input = parsed.data;

  const [ipKey, emailKey] = await Promise.all([hashKey(clientIp(req)), hashKey(input.email)]);
  const ok = await Promise.all([
    deps.rateLimit(`chat-start:ip:${ipKey}`, 5, 3600),
    deps.rateLimit(`chat-start:email:${input.businessSlug}:${emailKey}`, 3, 3600),
    deps.rateLimit(`chat-start:visitor:${user.id}`, 5, 3600),
  ]);
  if (ok.includes(false)) return json({ error: TOO_MANY }, 429, cors);

  let result: ChatStartResult;
  try {
    result = await deps.startChat(input, user.id);
  } catch (e) {
    if (e instanceof NotFoundError)
      return json({ error: 'Este negocio no existe o no está disponible' }, 404, cors);
    deps.log?.('chat-start: error', e);
    return json({ error: 'No hemos podido abrir el chat. Inténtalo de nuevo.' }, 500, cors);
  }

  try {
    await deps.notify?.(result.business_id, {
      kind: result.is_new_client ? 'new_client' : 'message',
      title: result.is_new_client
        ? `Nuevo cliente: ${input.name}`
        : `${input.name} te escribe por chat`,
      body: input.message,
      data: { conversationId: result.conversation_id },
    });
  } catch (e) {
    deps.log?.('chat-start: error al notificar', e);
  }
  return json({ ok: true, conversationId: result.conversation_id }, 200, cors);
}
