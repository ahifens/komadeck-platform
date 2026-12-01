import { timingSafeEqual } from 'node:crypto';

export const TAG_PATTERN = /^(directory|sitemap|business:[a-z0-9]+(?:-[a-z0-9]+)*)$/;

export type RevalidateDeps = {
  secret: string | undefined;
  /** Devuelve el slug del negocio del usuario dueño del token, o null si el token no es válido. */
  slugForToken: (token: string) => Promise<string | null>;
};

export type RevalidateDecision =
  { status: 200; tags: string[] } | { status: 400 | 401; error: string };

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

const forBusiness = (slug: string) => [`business:${slug}`, 'directory', 'sitemap'];

/** Decide qué etiquetas revalidar según la autenticación de la petición. */
export async function decideRevalidation(
  headers: Headers,
  body: unknown,
  deps: RevalidateDeps,
): Promise<RevalidateDecision> {
  const b = (body && typeof body === 'object' ? body : {}) as {
    tags?: unknown;
    previousSlug?: unknown;
  };

  // 1) Webhooks / scripts con secreto compartido: pueden pedir etiquetas concretas.
  const provided = headers.get('x-revalidate-secret');
  if (provided) {
    if (!deps.secret || !safeEqual(provided, deps.secret))
      return { status: 401, error: 'Secreto no válido' };
    const tags = Array.isArray(b.tags)
      ? b.tags.filter((t): t is string => typeof t === 'string')
      : [];
    if (!tags.length || tags.some((t) => !TAG_PATTERN.test(t)))
      return { status: 400, error: 'Etiquetas no válidas' };
    return { status: 200, tags: [...new Set(tags)] };
  }

  // 2) App del empresario: su token de sesión. Solo revalida su propio negocio.
  const auth = headers.get('authorization');
  const token = auth?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { status: 401, error: 'Falta autenticación' };
  const slug = await deps.slugForToken(token);
  if (!slug) return { status: 401, error: 'Sesión no válida' };
  const tags = forBusiness(slug);
  // Si el negocio acaba de cambiar de dirección, refresca también la antigua.
  if (typeof b.previousSlug === 'string' && TAG_PATTERN.test(`business:${b.previousSlug}`)) {
    tags.push(`business:${b.previousSlug}`);
  }
  return { status: 200, tags: [...new Set(tags)] };
}
