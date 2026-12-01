// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
import { z } from 'zod';

export const MAX_WORK_IMAGES = 10;

export const workSchema = z.object({
  title: z.string().trim().min(2, 'Mínimo 2 caracteres').max(120, 'Máximo 120 caracteres'),
  description: z.string().trim().max(5000, 'Máximo 5000 caracteres').optional(),
  category: z.string().trim().max(60).optional(),
  published: z.boolean().default(true),
  publish_to_social: z.boolean().default(false),
  social_text: z.string().trim().max(2200, 'Máximo 2200 caracteres').optional(),
});
export type WorkInput = z.infer<typeof workSchema>;

export const workImageSchema = z.object({
  storage_path: z.string().min(1),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  alt: z.string().trim().max(200).optional(),
  position: z.number().int().min(0),
});
