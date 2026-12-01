// Simula que un cliente responde por email a una conversación (sin dominio propio).
// Envía a la Edge Function email-inbound un webhook firmado igual que Resend, así que
// recorre el camino real: verificación de firma → base de datos → notificación push.
//
// Uso (con `supabase start` y `supabase functions serve` en marcha):
//   SUPABASE_SERVICE_ROLE_KEY=<service_role de `supabase status`> \
//   pnpm --filter @komadeck/db simulate:reply -- --texto "¡Perfecto, el martes me va bien!"
// Opcional: --conversacion <uuid>  (por defecto, la conversación de correo más reciente)
//
// ⚠️ Solo para desarrollo: usa la clave service_role, que nunca debe salir de tu ordenador.
import { createHmac, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const envFile = join(here, '../functions/.env');
const fileEnv = existsSync(envFile)
  ? Object.fromEntries(
      readFileSync(envFile, 'utf8')
        .split('\n')
        .filter((l) => /^\s*[A-Z_]+=/.test(l))
        .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
    )
  : {};

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

const SUPABASE_URL = (process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321').replace(/\/$/, '');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SECRET = process.env.RESEND_WEBHOOK_SECRET ?? fileEnv.RESEND_WEBHOOK_SECRET;
const text = arg('texto') ?? '¡Gracias! Me encaja la propuesta. ¿Cuándo podríais empezar?';

if (!SERVICE_KEY)
  throw new Error('Falta SUPABASE_SERVICE_ROLE_KEY (cópiala de `pnpm dlx supabase status`).');
if (!SECRET)
  throw new Error('Falta RESEND_WEBHOOK_SECRET en supabase/functions/.env (mira .env.example).');

const headers = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` };
const id = arg('conversacion');
const query = id ? `id=eq.${id}` : 'channel=eq.email&order=last_message_at.desc&limit=1';
const res = await fetch(
  `${SUPABASE_URL}/rest/v1/conversations?${query}&select=id,reply_token,subject,clients(name,email)`,
  { headers },
);
const [conv] = await res.json();
if (!conv)
  throw new Error(
    'No hay conversaciones de correo. Envía antes el formulario de contacto de la web.',
  );
if (!conv.clients?.email) throw new Error('El cliente de esa conversación no tiene email.');

const event = {
  type: 'email.received',
  created_at: new Date().toISOString(),
  data: {
    email_id: randomUUID(),
    from: `${conv.clients.name} <${conv.clients.email}>`,
    to: [`reply+${conv.reply_token}@simulado.komadeck.local`],
    subject: `Re: ${conv.subject ?? 'Tu mensaje'}`,
    text: `${text}\n\nEl lun, 1 dic 2026 a las 10:00, Tu negocio <reply+${conv.reply_token}@simulado.komadeck.local>\nescribió:\n> (mensaje anterior citado)`,
    message_id: `<${randomUUID()}@simulado.komadeck.local>`,
  },
};

const body = JSON.stringify(event);
const msgId = `msg_${randomUUID()}`;
const ts = Math.floor(Date.now() / 1000);
const key = Buffer.from(SECRET.replace(/^whsec_/, ''), 'base64');
const signature = createHmac('sha256', key).update(`${msgId}.${ts}.${body}`).digest('base64');

const out = await fetch(`${SUPABASE_URL}/functions/v1/email-inbound`, {
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    'svix-id': msgId,
    'svix-timestamp': String(ts),
    'svix-signature': `v1,${signature}`,
  },
  body,
});
console.warn(`email-inbound → ${out.status}`, await out.text());
console.warn(`Respuesta simulada de ${conv.clients.name} en la conversación ${conv.id}`);
