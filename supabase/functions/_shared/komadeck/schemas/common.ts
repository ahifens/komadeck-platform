// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
import { z } from 'zod';

export const uuid = z.uuid({ message: 'Identificador no válido' });

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'El email es demasiado largo')
  .pipe(z.email({ message: 'Escribe un email válido' }));

export const optionalPhone = z
  .string()
  .trim()
  .max(30, 'El teléfono es demasiado largo')
  .regex(/^[+()\d\s.-]*$/, 'Escribe solo números, espacios y +')
  .optional()
  .transform((v) => (v ? v : undefined));

export const slug = z
  .string()
  .trim()
  .min(3, 'Mínimo 3 caracteres')
  .max(60, 'Máximo 60 caracteres')
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Usa minúsculas, números y guiones (sin espacios)');

export const RESERVED_SLUGS = [
  'api',
  'admin',
  'app',
  'auth',
  'login',
  'registro',
  'privacidad',
  'aviso-legal',
  'cookies',
  'sitemap',
  'robots',
  'buscar',
  'profesionales',
  'komadeck',
  '_next',
  'static',
  'pago',
] as const;

export const businessSlug = slug.refine((s) => !(RESERVED_SLUGS as readonly string[]).includes(s), {
  message: 'Esa dirección está reservada, elige otra',
});

export const optionalUrl = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((v) => (v ? v : undefined))
  .pipe(z.url({ message: 'Escribe una URL completa (https://…)' }).optional());

/** Convierte un texto en slug: "Retrato de Luna" → "retrato-de-luna". */
export function slugify(input: string, maxLength = 60): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ñ/g, 'n')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}
