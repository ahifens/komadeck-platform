import { env } from './env';
import { supabase } from './supabase';

/**
 * Pide a la web que regenere las páginas del negocio (ISR). Usa el token de sesión:
 * la web solo revalida el negocio de este usuario. Si falla, la web se actualizará
 * igualmente en menos de una hora, así que no bloquea al usuario.
 */
export async function revalidateWeb(extra?: { previousSlug?: string }): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return false;
    const res = await fetch(`${env.webUrl.replace(/\/$/, '')}/api/revalidate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(extra ?? {}),
    });
    return res.ok;
  } catch {
    return false;
  }
}
