// Publicación de un trabajo en redes a través de un escenario de Make (ver MAKE_SETUP.md).
// La app la llama al guardar un trabajo con "Publicar también en redes".
import { z } from 'zod';
import { bearerToken, json, readJson } from '../_shared/http.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const NETWORKS = ['instagram', 'facebook', 'linkedin'] as const;
export type Network = (typeof NETWORKS)[number];

const requestSchema = z.object({
  workId: z.uuid(),
  /** Reintentar solo estas redes (por ejemplo, tras un error). */
  retry: z.array(z.enum(NETWORKS)).optional(),
});

export type WorkForSocial = {
  id: string;
  title: string;
  description: string | null;
  social_text: string | null;
  slug: string;
  published: boolean;
  publish_to_social: boolean;
  imageUrls: string[];
  business: { id: string; name: string; slug: string; connected_networks: Network[] };
  existing: { network: Network; status: 'pending' | 'published' | 'error' }[];
};

/** Lo que recibe el webhook de Make. Pensado para un escenario sencillo con un router por red. */
export type MakePayload = {
  work_id: string;
  title: string;
  text: string;
  link: string;
  image_url: string | null;
  image_urls: string[];
  business_name: string;
  instagram: boolean;
  facebook: boolean;
  linkedin: boolean;
  callback_url: string;
  callback_token: string;
};

export type SocialPublishDeps = {
  getUser: (token: string) => Promise<{ id: string; isAnonymous: boolean } | null>;
  loadWork: (workId: string, userId: string) => Promise<WorkForSocial | null>;
  /** Crea o reinicia las filas social_posts en estado "pending". */
  markPending: (work: WorkForSocial, networks: Network[], text: string) => Promise<void>;
  markError: (workId: string, networks: Network[], error: string) => Promise<void>;
  /** undefined = MAKE_WEBHOOK_URL sin configurar. */
  postToMake?: (payload: MakePayload) => Promise<void>;
  tokenFor: (workId: string) => Promise<string>;
  config: { webUrl: string; callbackUrl: string };
  log?: (msg: string, extra?: unknown) => void;
};

/** Texto final: el escrito por el empresario o, si no hay, título + descripción. */
export function socialText(
  work: Pick<WorkForSocial, 'title' | 'description' | 'social_text'>,
): string {
  return (
    work.social_text?.trim() || [work.title, work.description?.trim()].filter(Boolean).join('\n\n')
  ).slice(0, 2200);
}

export async function handleSocialPublish(
  req: Request,
  deps: SocialPublishDeps,
): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, CORS);
  const token = bearerToken(req);
  const user = token ? await deps.getUser(token) : null;
  if (!user || user.isAnonymous) return json({ error: 'Inicia sesión de nuevo.' }, 401, CORS);

  const parsed = requestSchema.safeParse(await readJson(req, 2_000));
  if (!parsed.success) return json({ error: 'Petición no válida' }, 422, CORS);

  const work = await deps.loadWork(parsed.data.workId, user.id);
  if (!work) return json({ error: 'Trabajo no encontrado' }, 404, CORS);
  if (!work.published || !work.publish_to_social) {
    return json(
      { error: 'El trabajo debe estar publicado y con "Publicar también en redes" activado.' },
      409,
      CORS,
    );
  }

  // Redes a publicar: las conectadas del negocio que no estén ya publicadas o en curso
  // (salvo reintento explícito).
  const connected = work.business.connected_networks;
  const networks = parsed.data.retry
    ? parsed.data.retry.filter((n) => connected.includes(n))
    : connected.filter((n) => !work.existing.some((e) => e.network === n && e.status !== 'error'));
  if (!networks.length)
    return json({ ok: true, networks: [], note: 'Nada que publicar' }, 200, CORS);
  if (work.imageUrls.length === 0 && networks.includes('instagram')) {
    await deps.markError(work.id, ['instagram'], 'Instagram necesita al menos una foto.');
  }
  const targets = networks.filter((n) => n !== 'instagram' || work.imageUrls.length > 0);
  if (!targets.length) return json({ ok: true, networks: [] }, 200, CORS);

  const text = socialText(work);
  await deps.markPending(work, targets, text);

  if (!deps.postToMake) {
    const msg = 'Falta configurar Make (MAKE_WEBHOOK_URL). Mira MAKE_SETUP.md.';
    await deps.markError(work.id, targets, msg);
    return json({ ok: false, networks: targets, error: msg }, 200, CORS);
  }

  const payload: MakePayload = {
    work_id: work.id,
    title: work.title,
    text,
    link: `${deps.config.webUrl.replace(/\/$/, '')}/${work.business.slug}/trabajos/${work.slug}`,
    image_url: work.imageUrls[0] ?? null,
    image_urls: work.imageUrls,
    business_name: work.business.name,
    instagram: targets.includes('instagram'),
    facebook: targets.includes('facebook'),
    linkedin: targets.includes('linkedin'),
    callback_url: deps.config.callbackUrl,
    callback_token: await deps.tokenFor(work.id),
  };
  try {
    await deps.postToMake(payload);
    return json({ ok: true, networks: targets }, 200, CORS);
  } catch (e) {
    deps.log?.('social-publish: error al llamar a Make', e);
    const msg = 'Make no ha respondido. Comprueba que el escenario está activado (ON).';
    await deps.markError(work.id, targets, msg);
    return json({ ok: false, networks: targets, error: msg }, 502, CORS);
  }
}
