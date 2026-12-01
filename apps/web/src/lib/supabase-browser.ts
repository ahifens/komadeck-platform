'use client';

import { createKomaClient, type KomaSupabaseClient } from '@komadeck/shared/supabase';
import { env } from './env';

let client: KomaSupabaseClient | null = null;

/** Cliente de Supabase del navegador (clave pública). La sesión anónima del chat se guarda en localStorage. */
export function browserSupabase(): KomaSupabaseClient {
  client ??= createKomaClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'komadeck-chat-auth' },
  });
  return client;
}

/** Token del visitante: reutiliza su sesión anónima o crea una nueva. */
export async function visitorToken(sb: KomaSupabaseClient): Promise<string> {
  const { data } = await sb.auth.getSession();
  if (data.session?.access_token) return data.session.access_token;
  const { data: created, error } = await sb.auth.signInAnonymously();
  if (error || !created.session) throw new Error('No se pudo iniciar el chat. Inténtalo de nuevo.');
  return created.session.access_token;
}

export async function callFunction<T>(
  name: string,
  token: string,
  body: unknown,
): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(`${env.supabaseUrl.replace(/\/$/, '')}/functions/v1/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.supabaseAnonKey,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}
