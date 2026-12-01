// Sugerencias de texto para redes a partir del título y la descripción de un trabajo.
import { z } from 'zod';
import { bearerToken, json, readJson } from '../_shared/http.ts';
import { aiErrorResponse } from '../_shared/ai-errors.ts';
import {
  SOCIAL_SCHEMA,
  SOCIAL_SYSTEM,
  socialPrompt,
  type BusinessInfo,
} from '../_shared/prompts.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

export const socialRequestSchema = z.object({
  title: z.string().trim().min(2, 'Escribe primero un título').max(120),
  description: z.string().trim().max(5000).optional(),
  category: z.string().trim().max(60).optional(),
});

const socialResponseSchema = z.object({
  variants: z
    .array(
      z.object({
        tone: z.enum(['cercano', 'profesional', 'breve']),
        text: z.string().min(1).max(2200),
      }),
    )
    .min(1)
    .max(5),
});
export type SocialSuggestions = z.infer<typeof socialResponseSchema>;

export type AiSocialDeps = {
  getUser: (token: string) => Promise<{ id: string; isAnonymous: boolean } | null>;
  loadBusiness: (
    userId: string,
  ) => Promise<(BusinessInfo & { networks: ('instagram' | 'facebook' | 'linkedin')[] }) | null>;
  rateLimit: (key: string, max: number, windowSeconds: number) => Promise<boolean>;
  ask: (opts: {
    system: string;
    prompt: string;
    schema: Record<string, unknown>;
  }) => Promise<unknown>;
  log?: (msg: string, extra?: unknown) => void;
};

export async function handleAiSocial(req: Request, deps: AiSocialDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, CORS);
  const token = bearerToken(req);
  const user = token ? await deps.getUser(token) : null;
  if (!user || user.isAnonymous) return json({ error: 'Inicia sesión de nuevo.' }, 401, CORS);

  const parsed = socialRequestSchema.safeParse(await readJson(req, 20_000));
  if (!parsed.success)
    return json({ error: parsed.error.issues[0]?.message ?? 'Petición no válida' }, 422, CORS);

  const business = await deps.loadBusiness(user.id);
  if (!business) return json({ error: 'Primero crea tu negocio.' }, 404, CORS);
  if (!(await deps.rateLimit(`ai:${user.id}`, 30, 3600))) {
    return json(
      { error: 'Has pedido muchas sugerencias seguidas. Prueba dentro de un rato.' },
      429,
      CORS,
    );
  }

  try {
    const raw = await deps.ask({
      system: SOCIAL_SYSTEM,
      prompt: socialPrompt(parsed.data, business, business.networks),
      schema: SOCIAL_SCHEMA,
    });
    const out = socialResponseSchema.safeParse(raw);
    if (!out.success) throw new Error('Respuesta de Claude con formato inesperado');
    return json(out.data, 200, CORS);
  } catch (e) {
    deps.log?.('ai-social-text: error', e);
    const { status, error } = aiErrorResponse(e);
    return json({ error }, status, CORS);
  }
}
