// Cliente de Supabase con service_role. SOLO en Edge Functions: nunca en la app ni en el navegador.
import { createClient } from 'npm:@supabase/supabase-js@2';

export function createAdminClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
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
