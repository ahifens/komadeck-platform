import { describe, expect, it } from 'vitest';
import {
  billingProfileSchema,
  depositAmount,
  depositDraftSchema,
  formatEuros,
  invoiceDraftSchema,
  invoiceNumber,
  invoiceTotals,
  isValidSpanishTaxId,
  parseEuros,
  parseQuantity,
} from '../src';

describe('importes', () => {
  it('formatea en euros al estilo español', () => {
    expect(formatEuros(0)).toBe('0,00 €');
    expect(formatEuros(123456)).toBe('1.234,56 €');
    expect(formatEuros(100000000)).toBe('1.000.000,00 €');
    expect(formatEuros(-550)).toBe('−5,50 €');
  });

  it('entiende lo que se escribe a mano', () => {
    expect(parseEuros('12,5')).toBe(1250);
    expect(parseEuros('1.234,56 €')).toBe(123456);
    expect(parseEuros('1234.5')).toBe(123450);
    expect(parseEuros('1.000')).toBe(100000);
    expect(parseEuros('abc')).toBeNull();
    expect(parseEuros('1,234')).toBeNull();
    expect(parseQuantity('1,5')).toBe(1.5);
    expect(parseQuantity('0')).toBeNull();
  });

  it('calcula señal y totales con IVA e IRPF', () => {
    expect(depositAmount(45001, 30)).toBe(13500);
    const t = invoiceTotals(
      [
        { concept: 'a', quantity: 1, unit_cents: 24000 },
        { concept: 'b', quantity: 1.5, unit_cents: 333 },
      ],
      21,
      15,
      7200,
    );
    expect(t.lines[1]!.total_cents).toBe(500);
    expect(t).toMatchObject({
      subtotal_cents: 24500,
      vat_cents: 5145,
      irpf_cents: 3675,
      total_cents: 25970,
      due_cents: 18770,
    });
    expect(invoiceNumber(2026, 7)).toBe('F2026-0007');
  });
});

describe('NIF / NIE / CIF', () => {
  it.each([
    '12345678Z',
    '00000000T',
    'X1234567L',
    'Y1234567X',
    'B00000000',
    'A58818501',
    'Q2826000H',
  ])('%s es válido', (id) => expect(isValidSpanishTaxId(id)).toBe(true));
  it.each(['12345678A', 'X1234567A', 'B00000001', '1234', 'ABCDEFGHI'])('%s no es válido', (id) =>
    expect(isValidSpanishTaxId(id)).toBe(false),
  );
  it('acepta espacios, puntos y minúsculas', () => {
    expect(isValidSpanishTaxId('12.345.678-z')).toBe(true);
  });
});

describe('esquemas de cobros', () => {
  const profile = {
    legal_name: 'Lucía Pérez',
    tax_id: '12345678z',
    address: 'Calle Mayor 1',
    postal_code: '46001',
    city: 'Valencia',
    iban: 'es00 0000 0000 0000 0000 0000',
  };

  it('normaliza NIF e IBAN y pone valores por defecto', () => {
    const r = billingProfileSchema.parse(profile);
    expect(r).toMatchObject({
      tax_id: '12345678Z',
      iban: 'ES0000000000000000000000',
      default_vat: 21,
      deposit_percent: 30,
      invoice_prefix: 'F',
    });
  });

  it('explica los errores en castellano', () => {
    const r = billingProfileSchema.safeParse({
      ...profile,
      tax_id: '12345678A',
      postal_code: '460',
    });
    expect(r.success).toBe(false);
    const msgs = r.error!.issues.map((i) => i.message);
    expect(msgs).toContain('Ese NIF/NIE/CIF no es válido. Revisa números y letra');
    expect(msgs).toContain('El código postal tiene 5 números');
  });

  it('factura: IVA 0 % exige motivo y al menos un concepto', () => {
    const base = {
      client_id: '20000000-0000-4000-8000-000000000001',
      lines: [{ concept: 'Retrato', quantity: 1, unit_cents: 1000 }],
      vat_rate: 0,
      irpf_rate: 0,
    };
    expect(invoiceDraftSchema.safeParse(base).success).toBe(false);
    expect(
      invoiceDraftSchema.safeParse({ ...base, vat_exempt_reason: 'Art. 20 LIVA' }).success,
    ).toBe(true);
    expect(invoiceDraftSchema.safeParse({ ...base, vat_rate: 21, lines: [] }).success).toBe(false);
    expect(invoiceDraftSchema.safeParse({ ...base, vat_rate: 5 }).success).toBe(false);
  });

  it('señal: precio mínimo 1 € y porcentaje 1-100', () => {
    const base = {
      client_id: '20000000-0000-4000-8000-000000000001',
      concept: 'Mural',
      total_cents: 50000,
      percent: 30,
    };
    expect(depositDraftSchema.parse(base).send_email).toBe(true);
    expect(depositDraftSchema.safeParse({ ...base, total_cents: 50 }).success).toBe(false);
    expect(depositDraftSchema.safeParse({ ...base, percent: 101 }).success).toBe(false);
  });
});
