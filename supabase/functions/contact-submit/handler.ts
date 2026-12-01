// Lógica del formulario de contacto de la web. Sin dependencias de Deno (se testea con Vitest).
import {
  contactFormSchema,
  looksLikeBot,
  type ContactFormInput,
} from '../_shared/komadeck/schemas/contact.ts';
import {
  clientIp,
  corsHeaders,
  hashKey,
  isForbiddenOrigin,
  json,
  readJson,
} from '../_shared/http.ts';

export const LIMITS = {
  perIpPerHour: 5,
  perEmailPerHour: 3,
  perBusinessPerDay: 100,
} as const;

export type SubmitResult = {
  business_id: string;
  client_id: string;
  conversation_id: string;
  is_new_client: boolean;
};

export type ContactDeps = {
  allowedOrigins: string[];
  rateLimit: (key: string, max: number, windowSeconds: number) => Promise<boolean>;
  submitContact: (input: ContactFormInput) => Promise<SubmitResult>;
  /** Avisos al empresario (push/email). Se conecta en la Fase 4; un fallo aquí no rompe el envío. */
  notify?: (result: SubmitResult, input: ContactFormInput) => Promise<void>;
  now?: () => number;
  log?: (msg: string, extra?: unknown) => void;
};

export class BusinessNotFoundError extends Error {}

const TOO_MANY = 'Has enviado varios mensajes seguidos. Inténtalo de nuevo más tarde.';

export async function handleContact(req: Request, deps: ContactDeps): Promise<Response> {
  const cors = corsHeaders(req, deps.allowedOrigins);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, cors);
  if (isForbiddenOrigin(req, deps.allowedOrigins))
    return json({ error: 'Origen no permitido' }, 403, cors);

  const raw = await readJson(req);
  if (raw === 'too_large') return json({ error: 'El mensaje es demasiado largo' }, 413, cors);
  if (!raw || typeof raw !== 'object') return json({ error: 'Petición no válida' }, 400, cors);

  // Bots: respondemos "ok" sin guardar nada para no darles pistas.
  const maybe = raw as { website_url?: string; startedAt?: number };
  if (
    typeof maybe.startedAt === 'number' &&
    looksLikeBot({ website_url: maybe.website_url, startedAt: maybe.startedAt }, deps.now?.())
  ) {
    deps.log?.('contact: descartado por antispam');
    return json({ ok: true }, 200, cors);
  }

  const parsed = contactFormSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path.join('.')] ??= issue.message;
    return json({ error: 'Revisa los campos marcados', fieldErrors }, 422, cors);
  }
  const input = parsed.data;

  const [ipKey, emailKey] = await Promise.all([hashKey(clientIp(req)), hashKey(input.email)]);
  const checks = await Promise.all([
    deps.rateLimit(`contact:ip:${ipKey}`, LIMITS.perIpPerHour, 3600),
    deps.rateLimit(`contact:email:${input.businessSlug}:${emailKey}`, LIMITS.perEmailPerHour, 3600),
    deps.rateLimit(`contact:business:${input.businessSlug}`, LIMITS.perBusinessPerDay, 86400),
  ]);
  if (checks.includes(false)) return json({ error: TOO_MANY }, 429, cors);

  let result: SubmitResult;
  try {
    result = await deps.submitContact(input);
  } catch (e) {
    if (e instanceof BusinessNotFoundError)
      return json({ error: 'Este negocio no existe o no está disponible' }, 404, cors);
    deps.log?.('contact: error al guardar', e);
    return json(
      { error: 'No hemos podido enviar tu mensaje. Inténtalo de nuevo en unos minutos.' },
      500,
      cors,
    );
  }

  try {
    await deps.notify?.(result, input);
  } catch (e) {
    deps.log?.('contact: error al notificar', e);
  }

  return json({ ok: true }, 200, cors);
}
