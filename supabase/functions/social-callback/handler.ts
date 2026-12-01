// Make avisa del resultado de cada publicación. Autenticado con el token HMAC del envío.
import { z } from 'zod';
import { json, readJson } from '../_shared/http.ts';
import { safeEqual } from '../_shared/hmac.ts';
import type { Notify } from '../_shared/push.ts';

const NETWORK_LABEL = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
} as const;

export const callbackSchema = z.object({
  work_id: z.uuid(),
  network: z.enum(['instagram', 'facebook', 'linkedin']),
  status: z.enum(['published', 'error']),
  url: z
    .url()
    .optional()
    .or(z.literal('').transform(() => undefined)),
  external_id: z.string().max(200).optional(),
  error: z.string().max(500).optional(),
  token: z.string().min(16),
});
export type SocialCallback = z.infer<typeof callbackSchema>;

export type SocialCallbackDeps = {
  tokenFor: (workId: string) => Promise<string>;
  /** Actualiza social_posts; devuelve el negocio y el título del trabajo, o null si no existe. */
  update: (cb: SocialCallback) => Promise<{ business_id: string; title: string } | null>;
  notify?: Notify;
  log?: (msg: string, extra?: unknown) => void;
};

export async function handleSocialCallback(
  req: Request,
  deps: SocialCallbackDeps,
): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const parsed = callbackSchema.safeParse(await readJson(req, 10_000));
  if (!parsed.success) {
    return json(
      {
        error: 'Datos no válidos',
        detalles: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      },
      422,
    );
  }
  const cb = parsed.data;
  if (!safeEqual(cb.token, await deps.tokenFor(cb.work_id)))
    return json({ error: 'Token no válido' }, 401);

  const updated = await deps.update(cb);
  if (!updated) return json({ error: 'Publicación no encontrada' }, 404);

  const label = NETWORK_LABEL[cb.network];
  await deps
    .notify?.(updated.business_id, {
      kind: 'social',
      title:
        cb.status === 'published' ? `Publicado en ${label} ✓` : `No se pudo publicar en ${label}`,
      body:
        cb.status === 'published'
          ? `«${updated.title}» ya está en ${label}.`
          : (cb.error ?? 'Revisa el escenario de Make.'),
      data: {},
    })
    .catch((e) => deps.log?.('social-callback: error al notificar', e));
  return json({ ok: true }, 200);
}
