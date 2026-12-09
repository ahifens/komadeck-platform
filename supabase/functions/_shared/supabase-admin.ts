// Cliente de Supabase con service_role. SOLO en Edge Functions: nunca en la app ni en el navegador.
import { createClient } from 'npm:@supabase/supabase-js@2';

export function createAdminClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * Cliente con el token de quien llama: la base de datos aplica sus reglas (equipo, dos pasos,
 * PIN del panel). Úsalo para todo lo que la persona hace en nombre de su negocio.
 */
export function createUserClient(token: string) {
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !anon) throw new Error('Faltan SUPABASE_URL o SUPABASE_ANON_KEY');
  return createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

/** Limitador de envíos respaldado por la función SQL public.hit_rate_limit. */
export function rateLimiter(admin: ReturnType<typeof createAdminClient>) {
  return async (key: string, max: number, windowSeconds: number): Promise<boolean> => {
    const { data, error } = await admin.rpc('hit_rate_limit', {
      p_key: key,
      p_max: max,
      p_window_seconds: windowSeconds,
    });
    if (error) throw error;
    return data === true;
  };
}

/** Usuario del JWT (visitante anónimo o empresario). */
export function userFromToken(admin: ReturnType<typeof createAdminClient>) {
  return async (token: string) => {
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return null;
    return { id: data.user.id, isAnonymous: data.user.is_anonymous === true };
  };
}

/** Notificador push respaldado por la base de datos (tokens y preferencias del negocio). */
export async function adminNotifier(admin: ReturnType<typeof createAdminClient>) {
  const { createNotifier } = await import('./push.ts');
  return createNotifier({
    fetch,
    accessToken: Deno.env.get('EXPO_ACCESS_TOKEN') || undefined,
    getTarget: async (businessId) => {
      const [{ data: tokens }, { data: business }] = await Promise.all([
        admin.from('push_tokens').select('token').eq('business_id', businessId),
        admin.from('businesses').select('notification_settings').eq('id', businessId).single(),
      ]);
      return {
        tokens: (tokens ?? []).map((t: { token: string }) => t.token),
        settings: business?.notification_settings ?? {
          messages: true,
          new_clients: true,
          social: true,
        },
      };
    },
    deleteTokens: async (tokens) => {
      await admin.from('push_tokens').delete().in('token', tokens);
    },
  });
}

/** Empresa y rol de la cuenta (null si no pertenece a ningún equipo). */
export async function membershipOf(admin: ReturnType<typeof createAdminClient>, userId: string) {
  const { data } = await admin
    .from('business_members')
    .select('business_id, role')
    .eq('user_id', userId)
    .maybeSingle();
  return (data as { business_id: string; role: 'owner' | 'admin' | 'member' } | null) ?? null;
}
