// CORS para funciones que solo llama la app móvil (no hay origen de navegador que proteger).
export const APP_CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

/** Mensaje legible de un error de PostgREST/RPC (las funciones SQL ya los dan en español). */
export function dbMessage(e: unknown, fallback: string): string {
  const m = (e as { message?: string } | null)?.message;
  return m && !/^(JWT|FetchError|TypeError)/.test(m) ? m : fallback;
}
