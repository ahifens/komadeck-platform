import { describe, expect, it } from 'vitest';
import { deadlineSchema, memberColorSchema } from '../src/schemas';
import { memberColorHex, memberColorIds, memberColors, UNASSIGNED_HEX } from '../src/types';

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const l = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * l[0]! + 0.7152 * l[1]! + 0.0722 * l[2]!;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

describe('colores del equipo', () => {
  it('ids y paleta coinciden y no se repiten', () => {
    expect(memberColorIds).toEqual(memberColors.map((c) => c.id));
    expect(new Set(memberColors.map((c) => c.hex)).size).toBe(memberColors.length);
  });
  it('se distinguen sobre fondo claro y oscuro (≥ 3:1)', () => {
    for (const c of memberColors) {
      expect(ratio(c.hex, '#FFFFFF')).toBeGreaterThanOrEqual(3);
      expect(ratio(c.hex, '#140E2E')).toBeGreaterThanOrEqual(3);
    }
  });
  it('sin color conocido usa el gris de "sin asignar"', () => {
    expect(memberColorHex('verde')).toBe('#0F8A4F');
    expect(memberColorHex(null)).toBe(UNASSIGNED_HEX);
    expect(memberColorSchema.safeParse('neon').success).toBe(false);
  });
});

describe('deadlineSchema', () => {
  const base = {
    title: 'Entrega de portada',
    due_date: '2026-12-20',
    assignee_id: null,
    client_id: null,
  };
  it('acepta un plazo válido', () => {
    expect(deadlineSchema.parse(base).done).toBe(false);
  });
  it('rechaza título corto y fecha mal escrita', () => {
    const r = deadlineSchema.safeParse({ ...base, title: 'a', due_date: '20/12/2026' });
    expect(r.success).toBe(false);
    expect(new Set(r.error?.issues.map((i) => i.path[0]))).toEqual(new Set(['title', 'due_date']));
  });
});
