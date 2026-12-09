// ⚠️ ARCHIVO GENERADO desde packages/shared. No lo edites: ejecuta `pnpm sync:shared`.
/** Fondos de la página pública. Solo colores claros: el texto oscuro mantiene contraste ≥ 4.5:1. */
export const backgroundPresets = [
  { id: 'claro', label: 'Claro', color: '#F8F9FA' },
  { id: 'papel', label: 'Papel', color: '#F6F1E7' },
  { id: 'rosa', label: 'Rosa', color: '#FFF0F6' },
  { id: 'cielo', label: 'Cielo', color: '#EAFAFD' },
  { id: 'salvia', label: 'Salvia', color: '#EEF3EC' },
  { id: 'arena', label: 'Arena', color: '#F3ECE4' },
] as const;

export type BackgroundColorPreset = (typeof backgroundPresets)[number]['id'];
export type BackgroundPreset = BackgroundColorPreset | 'imagen';
export const backgroundPresetIds = [
  'claro',
  'papel',
  'rosa',
  'cielo',
  'salvia',
  'arena',
  'imagen',
] as const satisfies readonly BackgroundPreset[];

/** Color base del fondo; con imagen se usa el claro como capa para mantener la legibilidad. */
export function backgroundColor(preset: BackgroundPreset | null | undefined): string {
  return backgroundPresets.find((p) => p.id === preset)?.color ?? backgroundPresets[0].color;
}
