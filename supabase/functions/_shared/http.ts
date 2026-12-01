// Utilidades HTTP comunes a las Edge Functions (sin dependencias de Deno: se testean con Vitest).

export const CORS_HEADERS = 'authorization, x-client-info, apikey, content-type';

/** Orígenes permitidos: ALLOWED_ORIGINS="https://komadeck.app,http://localhost:3000" */
export function parseAllowedOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

export function corsHeaders(req: Request, allowedOrigins: string[]): Record<string, string> {
  const origin = req.headers.get('origin');
  const allow = origin && allowedOrigins.includes(origin) ? origin : (allowedOrigins[0] ?? '');
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': CORS_HEADERS,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

/** true si la petición viene de un navegador con un origen no permitido. */
export function isForbiddenOrigin(req: Request, allowedOrigins: string[]): boolean {
  const origin = req.headers.get('origin');
  return !!origin && !allowedOrigins.includes(origin);
}

export function json(
  body: unknown,
  status: number,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  return (fwd?.split(',')[0] ?? req.headers.get('cf-connecting-ip') ?? 'unknown').trim();
}

/** Hash corto (SHA-256) para no guardar IPs ni emails en claro en rate_limits (RGPD). */
export async function hashKey(value: string): Promise<string> {
  const data = new TextEncoder().encode(value.toLowerCase());
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest).slice(0, 12), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

/** Lee el cuerpo JSON con límite de tamaño. Devuelve null si no es válido. */
export async function readJson(
  req: Request,
  maxBytes = 20_000,
): Promise<unknown | null | 'too_large'> {
  const text = await req.text();
  if (text.length > maxBytes) return 'too_large';
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function bearerToken(req: Request): string | null {
  return req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;
}

export const TOO_MANY = 'Has enviado varios mensajes seguidos. Inténtalo de nuevo en un momento.';
