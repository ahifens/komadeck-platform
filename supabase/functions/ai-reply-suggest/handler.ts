// Borrador de respuesta a un cliente. NUNCA se envía solo: la app lo pone en el cuadro de texto.
import { z } from 'zod';
import { bearerToken, json, readJson } from '../_shared/http.ts';
import { aiErrorResponse } from '../_shared/ai-errors.ts';
import {
  REPLY_SCHEMA,
  REPLY_SYSTEM,
  replyPrompt,
  type BusinessInfo,
  type ConversationMessage,
} from '../_shared/prompts.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const requestSchema = z.object({ conversationId: z.uuid() });
const responseSchema = z.object({
  reply: z.string().min(1).max(5000),
  missing_info: z.array(z.string().max(80)).max(10),
});

export type ReplyContext = {
  business: BusinessInfo;
  clientName: string;
  notes: string | null;
  channel: 'chat' | 'email';
  subject: string | null;
  messages: ConversationMessage[];
};

export type AiReplyDeps = {
  getUser: (token: string) => Promise<{ id: string; isAnonymous: boolean } | null>;
  /** Solo si la conversación es del negocio de este usuario. */
  loadContext: (conversationId: string, userId: string) => Promise<ReplyContext | null>;
  rateLimit: (key: string, max: number, windowSeconds: number) => Promise<boolean>;
  ask: (opts: {
    system: string;
    prompt: string;
    schema: Record<string, unknown>;
  }) => Promise<unknown>;
  log?: (msg: string, extra?: unknown) => void;
};

export async function handleAiReply(req: Request, deps: AiReplyDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, CORS);
  const token = bearerToken(req);
  const user = token ? await deps.getUser(token) : null;
  if (!user || user.isAnonymous) return json({ error: 'Inicia sesión de nuevo.' }, 401, CORS);

  const parsed = requestSchema.safeParse(await readJson(req, 2_000));
  if (!parsed.success) return json({ error: 'Petición no válida' }, 422, CORS);

  const ctx = await deps.loadContext(parsed.data.conversationId, user.id);
  if (!ctx) return json({ error: 'Conversación no encontrada' }, 404, CORS);
  if (!ctx.messages.some((m) => m.author === 'client')) {
    return json({ error: 'El cliente aún no ha escrito nada a lo que responder.' }, 422, CORS);
  }
  if (!(await deps.rateLimit(`ai:${user.id}`, 30, 3600))) {
    return json(
      { error: 'Has pedido muchas sugerencias seguidas. Prueba dentro de un rato.' },
      429,
      CORS,
    );
  }

  try {
    const raw = await deps.ask({
      system: REPLY_SYSTEM,
      prompt: replyPrompt(ctx),
      schema: REPLY_SCHEMA,
    });
    const out = responseSchema.safeParse(raw);
    if (!out.success) throw new Error('Respuesta de Claude con formato inesperado');
    return json({ reply: out.data.reply, missingInfo: out.data.missing_info }, 200, CORS);
  } catch (e) {
    deps.log?.('ai-reply-suggest: error', e);
    const { status, error } = aiErrorResponse(e);
    return json({ error }, status, CORS);
  }
}
