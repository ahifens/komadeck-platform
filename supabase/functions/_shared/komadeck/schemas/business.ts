// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
import { z } from 'zod';
import { businessSlug, email, optionalPhone, optionalUrl } from './common.ts';

const socialNetwork = z.enum(['instagram', 'facebook', 'linkedin']);

/** Paso 1 del asistente: datos básicos. */
export const businessBasicsSchema = z.object({
  name: z.string().trim().min(2, 'Mínimo 2 caracteres').max(80, 'Máximo 80 caracteres'),
  slug: businessSlug,
  sector: z.string().trim().min(2, 'Elige o escribe un sector').max(60),
  city: z.string().trim().min(2, 'Escribe tu ciudad').max(80),
});

/** Paso 2: cómo te presentas. */
export const businessProfileSchema = z.object({
  tagline: z.string().trim().max(140, 'Máximo 140 caracteres').optional(),
  description: z.string().trim().max(2000, 'Máximo 2000 caracteres').optional(),
});

/** Paso 3: contacto y redes. */
export const businessContactSchema = z.object({
  contact_email: email,
  phone: optionalPhone,
  website: optionalUrl,
  social_links: z
    .object({ instagram: optionalUrl, facebook: optionalUrl, linkedin: optionalUrl })
    .partial()
    .default({}),
  connected_networks: z.array(socialNetwork).default([]),
});

export const businessCreateSchema = businessBasicsSchema
  .extend(businessProfileSchema.shape)
  .extend(businessContactSchema.shape);
export type BusinessCreateInput = z.infer<typeof businessCreateSchema>;

export const businessUpdateSchema = businessCreateSchema.partial().extend({
  published: z.boolean().optional(),
  notification_settings: z
    .object({ messages: z.boolean(), new_clients: z.boolean(), social: z.boolean() })
    .optional(),
});
export type BusinessUpdateInput = z.infer<typeof businessUpdateSchema>;
