// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
import { z } from 'zod';
import { email, optionalPhone, uuid } from './common.ts';

/**
 * Campo trampa (honeypot): invisible para personas. Si llega con contenido,
 * el envío se descarta en silencio.
 */
export const HONEYPOT_FIELD = 'website_url';

/** Tiempo mínimo (ms) entre mostrar el formulario y enviarlo: los bots van más rápido. */
export const MIN_FILL_TIME_MS = 2500;

const antispam = {
  [HONEYPOT_FIELD]: z.string().max(0).optional().or(z.literal('')),
  startedAt: z.number().int().positive(),
};

/** Formulario de contacto de la web. */
export const contactFormSchema = z.object({
  businessSlug: z.string().min(1),
  name: z.string().trim().min(2, 'Escribe tu nombre').max(120),
  email,
  phone: optionalPhone,
  message: z.string().trim().min(10, 'Cuéntanos un poco más (mínimo 10 caracteres)').max(5000),
  acceptPrivacy: z.literal(true, { message: 'Tienes que aceptar la política de privacidad' }),
  ...antispam,
});
export type ContactFormInput = z.infer<typeof contactFormSchema>;

/** Inicio de chat desde la web. */
export const chatStartSchema = z.object({
  businessSlug: z.string().min(1),
  name: z.string().trim().min(2, 'Escribe tu nombre').max(120),
  email,
  message: z.string().trim().min(1, 'Escribe un mensaje').max(2000),
  acceptPrivacy: z.literal(true, { message: 'Tienes que aceptar la política de privacidad' }),
  ...antispam,
});
export type ChatStartInput = z.infer<typeof chatStartSchema>;

export const messageSchema = z.object({
  conversation_id: uuid,
  body: z.string().trim().min(1, 'Escribe un mensaje').max(5000, 'Máximo 5000 caracteres'),
});
export type MessageInput = z.infer<typeof messageSchema>;

/** true si el envío parece de un bot (campo trampa relleno o enviado demasiado rápido). */
export function looksLikeBot(
  input: { [HONEYPOT_FIELD]?: string; startedAt: number },
  now = Date.now(),
) {
  return Boolean(input[HONEYPOT_FIELD]) || now - input.startedAt < MIN_FILL_TIME_MS;
}

/** Mensaje del visitante en una conversación de chat ya abierta. */
export const chatSendSchema = z.object({
  conversationId: uuid,
  body: z.string().trim().min(1, 'Escribe un mensaje').max(2000, 'Máximo 2000 caracteres'),
});
export type ChatSendInput = z.infer<typeof chatSendSchema>;

/** Respuesta del empresario por correo (Edge Function email-send). */
export const emailSendSchema = z.object({
  conversationId: uuid,
  body: z.string().trim().min(1, 'Escribe un mensaje').max(5000, 'Máximo 5000 caracteres'),
});
export type EmailSendInput = z.infer<typeof emailSendSchema>;
