// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
/**
 * Colores del equipo en el calendario. Se usan como punto o barra junto al nombre
 * (nunca como único dato) y todos tienen contraste ≥ 3:1 con el blanco y el fondo oscuro.
 */
export const memberColors = [
  { id: 'rosa', label: 'Rosa', hex: '#FF2E93' },
  { id: 'naranja', label: 'Naranja', hex: '#E85D00' },
  { id: 'cian', label: 'Cian', hex: '#0097A7' },
  { id: 'violeta', label: 'Violeta', hex: '#7C4DFF' },
  { id: 'verde', label: 'Verde', hex: '#0F8A4F' },
  { id: 'ambar', label: 'Ámbar', hex: '#B7791F' },
  { id: 'azul', label: 'Azul', hex: '#2F5BEA' },
  { id: 'marron', label: 'Marrón', hex: '#8D5A3B' },
] as const;

export type MemberColor = (typeof memberColors)[number]['id'];
export const memberColorIds = [
  'rosa',
  'naranja',
  'cian',
  'violeta',
  'verde',
  'ambar',
  'azul',
  'marron',
] as const satisfies readonly MemberColor[];

/** Color sin asignar (plazos de todo el estudio). */
export const UNASSIGNED_HEX = '#646075';

export function memberColorHex(color: string | null | undefined): string {
  return memberColors.find((c) => c.id === color)?.hex ?? UNASSIGNED_HEX;
}
