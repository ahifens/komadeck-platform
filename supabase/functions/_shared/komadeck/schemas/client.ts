// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
import { z } from 'zod';
import { email, optionalPhone } from './common.ts';

export const clientStatusSchema = z.enum([
  'new',
  'in_conversation',
  'quote_sent',
  'client',
  'lost',
]);

export const clientSchema = z.object({
  name: z.string().trim().min(1, 'Escribe el nombre').max(120),
  email: email.optional().or(z.literal('').transform(() => undefined)),
  phone: optionalPhone,
  status: clientStatusSchema.default('new'),
  notes: z.string().max(10000).optional(),
});
export type ClientInput = z.infer<typeof clientSchema>;

export const inviteSchema = z.object({
  email,
  role: z.enum(['admin', 'member']).default('member'),
});
export type InviteInput = z.infer<typeof inviteSchema>;
