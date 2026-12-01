/**
 * Paleta de marca KomaDeck (misma que la landing: tailwind `koma.*`).
 * Usa SIEMPRE los tokens semánticos (`semantic`) en la interfaz; la paleta base
 * solo para ilustraciones o casos concretos.
 */
export const palette = {
  pink: '#FF2E93', // Rosa Eléctrico (principal)
  orange: '#FF6B00', // Mandarina Ácido
  cyan: '#00E5FF', // Cyan Vibrante
  ink: '#140E2E', // Tinta Profunda: texto y fondos oscuros
  black: '#0B081A', // Negro Mate
  off: '#F8F9FA', // Off-White
  white: '#FFFFFF',
  line: '#EFEFFA', // Gris claro de bordes (landing)
  /** Rosa oscurecido para TEXTO sobre fondos claros (4.9:1 sobre off). El #FF2E93 da 3.3:1. */
  pinkText: '#D4006F',
  /** Mandarina oscurecida para TEXTO sobre fondos claros (5.2:1 sobre off). */
  orangeText: '#B34700',
  /** Tinta al 65 % sobre off: texto secundario (5.7:1). */
  inkMuted: '#646075',
  /** Off-white atenuado sobre negro: texto secundario en oscuro (8:1). */
  offMuted: '#A5A5AC',
  success: '#0F7B4B',
  danger: '#C4122F',
  warning: '#8A5300',
} as const;

/** Gradiente de marca. Solo para el botón principal de cada pantalla. */
export const brandGradient = {
  from: palette.pink,
  to: palette.orange,
  angle: 135,
  css: `linear-gradient(135deg, ${palette.pink} 0%, ${palette.orange} 100%)`,
  /** Texto sobre el gradiente: Tinta (5.4:1 en el extremo rosa). El blanco NO cumple 4.5:1. */
  onGradient: palette.ink,
} as const;

/** Tokens semánticos por tema. Cada par texto/fondo está verificado en los tests (≥ 4.5:1). */
export const semantic = {
  light: {
    background: palette.off,
    surface: palette.white,
    border: palette.line,
    borderStrong: palette.ink,
    text: palette.ink,
    textMuted: palette.inkMuted,
    accent: palette.pink, // decorativo: iconos, indicadores, bordes
    accentText: palette.pinkText, // enlaces y texto de acento
    secondaryText: palette.orangeText,
    onAccent: palette.ink,
    focus: palette.pinkText,
    success: palette.success,
    danger: palette.danger,
    warning: palette.warning,
  },
  dark: {
    background: palette.black,
    surface: palette.ink,
    border: '#2A2347',
    borderStrong: palette.off,
    text: palette.off,
    textMuted: palette.offMuted,
    accent: palette.pink,
    accentText: palette.pink, // 5.7:1 sobre negro
    secondaryText: palette.orange,
    onAccent: palette.ink,
    focus: palette.cyan,
    success: '#4ADE9B',
    danger: '#FF7A8F',
    warning: '#FFB547',
  },
} as const;

export type ThemeName = keyof typeof semantic;
export type SemanticColors = { [K in keyof (typeof semantic)['light']]: string };
