// API REST de Stripe sin SDK (fetch + application/x-www-form-urlencoded) y verificación de la
// firma de los webhooks. Sin dependencias de Deno: se testea con Vitest.
// La clave secreta (STRIPE_SECRET_KEY) solo existe en las Edge Functions.

export type StripeParams = {
  [k: string]: string | number | boolean | undefined | StripeParams | StripeParams[];
};

/** { a: { b: 1 }, c: [{ d: 2 }] } → "a[b]=1&c[0][d]=2" */
export function formEncode(params: StripeParams, prefix = ''): string {
  const out: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((item, i) => out.push(formEncode(item, `${key}[${i}]`)));
    else if (typeof v === 'object') out.push(formEncode(v, key));
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out.filter(Boolean).join('&');
}

export class StripeError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly friendly: string,
  ) {
    super(message);
  }
}

export function friendlyStripeError(status: number, message: string): string {
  if (status === 401) return 'La clave de Stripe no es válida. Revisa STRIPE_SECRET_KEY.';
  if (/connect/i.test(message) && /sign(ed)? up/i.test(message))
    return 'Activa Stripe Connect en tu cuenta de Stripe (Ajustes › Connect) para que cada negocio cobre en su propia cuenta.';
  if (status === 429) return 'Stripe está recibiendo muchas peticiones. Prueba en un minuto.';
  return 'Stripe no ha podido completar la operación. Inténtalo de nuevo.';
}

export type StripeClient = <T = Record<string, unknown>>(
  method: 'GET' | 'POST',
  path: string,
  params?: StripeParams,
  opts?: { account?: string; idempotencyKey?: string },
) => Promise<T>;

export function createStripe(secretKey: string, fetchImpl: typeof fetch = fetch): StripeClient {
  return async (method, path, params = {}, opts = {}) => {
    const body = formEncode(params);
    const url = `https://api.stripe.com/v1${path}${method === 'GET' && body ? `?${body}` : ''}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    };
    if (opts.account) headers['Stripe-Account'] = opts.account;
    if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;
    const res = await fetchImpl(url, {
      method,
      headers,
      body: method === 'POST' ? body : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    if (!res.ok) {
      const msg = json.error?.message ?? `HTTP ${res.status}`;
      throw new StripeError(msg, res.status, friendlyStripeError(res.status, msg));
    }
    return json as never;
  };
}

async function hmacSha256Hex(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/**
 * Comprueba la cabecera Stripe-Signature ("t=…,v1=…"): HMAC-SHA256 de "t.cuerpo" con el
 * secreto del webhook y, como mucho, 5 minutos de antigüedad (evita reenvíos).
 */
export async function verifyStripeSignature(
  payload: string,
  header: string | null,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = 300,
): Promise<boolean> {
  if (!header) return false;
  const parts = header.split(',').map((p) => p.trim().split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v ?? '');
  if (!t || !/^\d+$/.test(t) || sigs.length === 0) return false;
  if (Math.abs(nowSeconds - Number(t)) > toleranceSeconds) return false;
  const expected = await hmacSha256Hex(secret, `${t}.${payload}`);
  return sigs.some((s) => safeEqual(s, expected));
}

/** Para los tests: genera una cabecera Stripe-Signature válida. */
export async function signStripePayload(payload: string, secret: string, t: number) {
  return `t=${t},v1=${await hmacSha256Hex(secret, `${t}.${payload}`)}`;
}
