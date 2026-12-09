// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
import { z } from 'zod';
import { uuid } from './common.ts';
import { IRPF_RATES, VAT_RATES, isValidSpanishTaxId, normalizeTaxId } from '../types/billing.ts';

const text = (max: number, msg: string) => z.string().trim().min(1, msg).max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const taxIdSchema = z
  .string()
  .transform(normalizeTaxId)
  .refine(isValidSpanishTaxId, 'Ese NIF/NIE/CIF no es válido. Revisa números y letra');

const optionalTaxId = z
  .string()
  .optional()
  .transform((v) => (v ? normalizeTaxId(v) : undefined))
  .refine(
    (v) => !v || isValidSpanishTaxId(v),
    'Ese NIF/NIE/CIF no es válido. Revisa números y letra',
  );

const rate = (allowed: readonly number[]) =>
  z.number().refine((n) => allowed.includes(n), 'Tipo no permitido');

/** Datos fiscales del negocio (Ajustes › Facturación). */
export const billingProfileSchema = z.object({
  legal_name: text(120, 'Escribe tu nombre o razón social'),
  tax_id: taxIdSchema,
  address: text(200, 'Escribe la dirección fiscal'),
  postal_code: z
    .string()
    .trim()
    .regex(/^\d{5}$/, 'El código postal tiene 5 números'),
  city: text(80, 'Escribe la población'),
  province: optionalText(80),
  iban: z
    .string()
    .optional()
    .transform((v) => (v ? v.toUpperCase().replace(/\s/g, '') : undefined))
    .refine(
      (v) => !v || /^ES\d{22}$/.test(v),
      'El IBAN español empieza por ES y tiene 24 caracteres',
    ),
  invoice_prefix: z
    .string()
    .trim()
    .regex(/^[A-Z]{1,4}$/, 'Usa de 1 a 4 letras mayúsculas')
    .default('F'),
  default_vat: rate(VAT_RATES).default(21),
  default_irpf: rate(IRPF_RATES).default(0),
  deposit_percent: z
    .number()
    .int('Usa un número entero')
    .min(1, 'Mínimo 1 %')
    .max(100, 'Máximo 100 %')
    .default(30),
  payment_terms: optionalText(500),
});
export type BillingProfileInput = z.infer<typeof billingProfileSchema>;

/** Datos fiscales de un cliente (opcionales: un particular puede no darlos). */
export const clientBillingSchema = z.object({
  tax_id: optionalTaxId,
  billing_address: optionalText(300),
});

export const invoiceLineSchema = z.object({
  concept: text(200, 'Describe el concepto'),
  quantity: z.number().positive('La cantidad debe ser mayor que 0').max(10000),
  unit_cents: z
    .number()
    .int()
    .min(0, 'El precio no puede ser negativo')
    .max(100_000_000, 'Importe demasiado alto'),
});

export const invoiceDraftSchema = z
  .object({
    client_id: uuid,
    lines: z.array(invoiceLineSchema).min(1, 'Añade al menos un concepto').max(30),
    vat_rate: rate(VAT_RATES),
    irpf_rate: rate(IRPF_RATES),
    vat_exempt_reason: optionalText(200),
    due_date: z.iso.date().optional(),
    notes: optionalText(1000),
    deposit_ids: z.array(uuid).max(10).default([]),
  })
  .refine((d) => d.vat_rate !== 0 || !!d.vat_exempt_reason, {
    path: ['vat_exempt_reason'],
    message: 'Con IVA 0 % indica el motivo de la exención (p. ej. art. 20 de la Ley del IVA)',
  });
export type InvoiceDraftInput = z.input<typeof invoiceDraftSchema>;

export const depositDraftSchema = z.object({
  client_id: uuid,
  concept: text(200, 'Describe el encargo'),
  total_cents: z
    .number()
    .int()
    .min(100, 'El precio mínimo es 1 €')
    .max(100_000_000, 'Importe demasiado alto'),
  percent: z.number().int().min(1, 'Mínimo 1 %').max(100, 'Máximo 100 %'),
  send_email: z.boolean().default(true),
});
export type DepositDraftInput = z.input<typeof depositDraftSchema>;
