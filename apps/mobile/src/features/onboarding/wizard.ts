import type { z } from 'zod';
import {
  businessBasicsSchema,
  businessContactSchema,
  businessCreateSchema,
  businessProfileSchema,
  slugify,
} from '@komadeck/shared/schemas';
import type { Database } from '@komadeck/shared/types';
import { zodFieldErrors, type FieldErrors } from '@/hooks/useZodForm';

export type WizardValues = Partial<z.input<typeof businessCreateSchema>>;

export const wizardSteps = [
  {
    key: 'basics',
    title: 'Tu negocio',
    subtitle: 'Lo básico para crear tu página pública.',
    schema: businessBasicsSchema,
  },
  {
    key: 'profile',
    title: 'Cómo te presentas',
    subtitle: 'Una frase y una descripción corta. Puedes cambiarlo cuando quieras.',
    schema: businessProfileSchema,
  },
  {
    key: 'contact',
    title: 'Contacto y redes',
    subtitle: 'Dónde te escriben tus clientes y dónde publicamos tus trabajos.',
    schema: businessContactSchema,
  },
  {
    key: 'review',
    title: 'Todo listo',
    subtitle: 'Revisa los datos y crea tu página.',
    schema: businessCreateSchema,
  },
] as const;

export type WizardStepKey = (typeof wizardSteps)[number]['key'];

/** Valida solo los campos del paso indicado. Devuelve null si es correcto. */
export function validateStep(stepIndex: number, values: WizardValues): FieldErrors | null {
  const step = wizardSteps[stepIndex];
  if (!step) return null;
  const r = step.schema.safeParse(values);
  return r.success ? null : zodFieldErrors(r.error);
}

/** Sugiere el slug a partir del nombre (solo si el usuario no lo ha tocado). */
export function suggestSlug(name: string): string {
  return slugify(name);
}

/** Datos finales listos para insertar en `businesses`. Lanza si no son válidos. */
export function toBusinessInsert(
  values: WizardValues,
  ownerId: string,
): Database['public']['Tables']['businesses']['Insert'] {
  const d = businessCreateSchema.parse(values);
  const social_links = Object.fromEntries(
    Object.entries(d.social_links ?? {}).filter(([, v]) => typeof v === 'string' && v.length > 0),
  );
  return {
    owner_id: ownerId,
    name: d.name,
    slug: d.slug,
    sector: d.sector,
    city: d.city,
    tagline: d.tagline || null,
    description: d.description || null,
    contact_email: d.contact_email,
    phone: d.phone ?? null,
    website: d.website ?? null,
    social_links,
    connected_networks: d.connected_networks,
  };
}
