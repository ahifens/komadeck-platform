// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
import { z } from 'zod';
import { memberColorIds } from '../types/calendar.ts';

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Elige una fecha')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Fecha no válida');

/** Plazo del calendario (encargo, entrega, cocción, pedido de material…). */
export const deadlineSchema = z.object({
  title: z.string().trim().min(2, 'Mínimo 2 caracteres').max(120, 'Máximo 120 caracteres'),
  due_date: isoDate,
  notes: z.string().trim().max(1000, 'Máximo 1000 caracteres').optional(),
  assignee_id: z.string().uuid().nullable(),
  client_id: z.string().uuid().nullable(),
  done: z.boolean().default(false),
});
export type DeadlineInput = z.infer<typeof deadlineSchema>;

export const memberColorSchema = z.enum(memberColorIds);
