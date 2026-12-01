/** Radios: tarjetas 20 px; botones y etiquetas en píldora. */
export const radius = {
  sm: 8,
  md: 12,
  card: 20,
  pill: 9999,
} as const;

export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
  20: 80,
} as const;

/** Sombras "deck" de la marca (desplazamiento duro en Tinta). Usar con moderación en la web. */
export const shadow = {
  deck: { x: 6, y: 6, blur: 0, color: '#140E2E', css: '6px 6px 0 0 #140E2E' },
  deckSm: { x: 3, y: 3, blur: 0, color: '#140E2E', css: '3px 3px 0 0 #140E2E' },
  soft: {
    x: 0,
    y: 8,
    blur: 24,
    color: 'rgba(20,14,46,0.08)',
    css: '0 8px 24px rgba(20,14,46,0.08)',
  },
} as const;

/** Tamaño mínimo de objetivo táctil (accesibilidad). */
export const minTouchTarget = 44;
