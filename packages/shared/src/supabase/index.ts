import {
  createClient,
  type SupabaseClient,
  type SupabaseClientOptions,
} from '@supabase/supabase-js';
import type { Database } from '../types/database';

export type KomaSupabaseClient = SupabaseClient<Database>;

/**
 * Crea un cliente tipado de Supabase con la clave PÚBLICA (anon).
 * Nunca pases aquí la service role: solo vive en las Edge Functions.
 */
export function createKomaClient(
  url: string,
  anonKey: string,
  options?: SupabaseClientOptions<'public'>,
): KomaSupabaseClient {
  if (!url || !anonKey) {
    throw new Error('Faltan la URL o la clave pública de Supabase. Revisa tu archivo .env.');
  }
  if (anonKey.startsWith('sb_secret_') || /service_role/.test(decodeJwtRole(anonKey) ?? '')) {
    throw new Error('Has puesto una clave secreta en el cliente. Usa la clave pública (anon).');
  }
  return createClient<Database>(url, anonKey, options);
}

function decodeJwtRole(token: string): string | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    return (JSON.parse(json) as { role?: string }).role ?? null;
  } catch {
    return null;
  }
}

export const STORAGE_BUCKETS = { works: 'works', logos: 'logos' } as const;

/**
 * Resuelve la URL pública de una imagen guardada en la base de datos:
 *  - URL absoluta → tal cual
 *  - "demo/…"     → imagen de demostración servida por la web (`webUrl/demo/…`)
 *  - otra ruta    → objeto del bucket público de Supabase Storage
 */
export function resolveImageUrl(
  path: string | null | undefined,
  {
    supabaseUrl,
    webUrl,
    bucket = 'works',
  }: { supabaseUrl: string; webUrl: string; bucket?: string },
): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  if (path.startsWith('demo/')) return `${webUrl.replace(/\/$/, '')}/${path}`;
  return `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/${bucket}/${path}`;
}
