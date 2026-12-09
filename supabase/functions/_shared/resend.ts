// Envío de correo con la API REST de Resend. Sin dependencias de Deno.

export type OutgoingEmail = {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
  /** Adjuntos en base64 (p. ej. la factura en PDF). */
  attachments?: { filename: string; content: string }[];
};

export class ResendError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly friendly: string,
  ) {
    super(message);
  }
}

/** Traduce los errores habituales de Resend a un mensaje para el empresario. */
export function friendlyResendError(status: number, message: string): string {
  const m = message.toLowerCase();
  if (
    status === 403 &&
    (m.includes('testing') || m.includes('own email') || m.includes('verify a domain'))
  ) {
    return 'Resend está en modo de pruebas: solo puede enviar a tu propio email. Verifica un dominio para escribir a cualquier cliente.';
  }
  if (status === 401 || status === 403)
    return 'La clave de Resend no es válida o no tiene permiso para enviar.';
  if (status === 422)
    return 'Resend ha rechazado el correo (revisa el email del cliente y el remitente).';
  if (status === 429) return 'Has enviado muchos correos seguidos. Prueba en un minuto.';
  return 'No se pudo enviar el correo. Inténtalo de nuevo.';
}

export async function sendWithResend(
  apiKey: string,
  email: OutgoingEmail,
  fetchImpl: typeof fetch = fetch,
): Promise<{ id: string }> {
  const res = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: email.from,
      to: [email.to],
      reply_to: email.replyTo,
      subject: email.subject,
      text: email.text,
      html: email.html,
      headers: email.headers,
      attachments: email.attachments,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok || !json.id) {
    const msg = json.message ?? `HTTP ${res.status}`;
    throw new ResendError(msg, res.status, friendlyResendError(res.status, msg));
  }
  return { id: json.id };
}
