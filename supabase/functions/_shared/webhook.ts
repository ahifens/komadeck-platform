// Verificación de webhooks firmados al estilo Svix (el formato que usa Resend):
// cabeceras svix-id, svix-timestamp y svix-signature ("v1,<base64>"), HMAC-SHA256 de
// "<id>.<timestamp>.<cuerpo>" con el secreto "whsec_<base64>".

const TOLERANCE_SECONDS = 5 * 60;

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes: ArrayBuffer): string {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
}

async function hmac(secret: string, content: string): Promise<string> {
  const keyBytes = b64ToBytes(secret.replace(/^whsec_/, ''));
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return bytesToB64(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(content)));
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function signWebhook(
  secret: string,
  id: string,
  timestamp: number,
  body: string,
): Promise<string> {
  return `v1,${await hmac(secret, `${id}.${timestamp}.${body}`)}`;
}

/** true si la firma es válida y reciente (evita reenvíos antiguos). */
export async function verifyWebhook(
  secret: string,
  headers: Headers,
  body: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  const id = headers.get('svix-id');
  const ts = Number(headers.get('svix-timestamp'));
  const sigHeader = headers.get('svix-signature');
  if (!secret || !id || !Number.isFinite(ts) || !sigHeader) return false;
  if (Math.abs(nowSeconds - ts) > TOLERANCE_SECONDS) return false;
  const expected = (await signWebhook(secret, id, ts, body)).slice(3);
  return sigHeader.split(' ').some((part) => {
    const [version, sig] = part.split(',');
    return version === 'v1' && !!sig && timingSafeEqualStr(sig, expected);
  });
}
