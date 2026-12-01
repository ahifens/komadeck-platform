import { resolveImageUrl } from '@komadeck/shared/supabase';
import { env } from './env';
import type { Img, WorkImageInput } from './types';

/** URL utilizable por next/image: rutas "demo/…" quedan relativas (las sirve /public). */
export function imageUrl(
  path: string | null | undefined,
  bucket: 'works' | 'logos' = 'works',
): string | null {
  if (!path) return null;
  if (path.startsWith('demo/')) return `/${path}`;
  return resolveImageUrl(path, { supabaseUrl: env.supabaseUrl, webUrl: env.siteUrl, bucket });
}

/** URL absoluta (Open Graph, JSON-LD, sitemap). */
export function absoluteUrl(pathOrUrl: string): string {
  return /^https?:\/\//.test(pathOrUrl)
    ? pathOrUrl
    : `${env.siteUrl}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
}

export function toImg(row: WorkImageInput, fallbackAlt: string): Img | null {
  const url = imageUrl(row.storage_path);
  if (!url) return null;
  return { url, width: row.width ?? 1600, height: row.height ?? 1200, alt: row.alt || fallbackAlt };
}
