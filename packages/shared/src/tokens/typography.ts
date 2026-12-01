/** Tipografías: Space Grotesk (titulares y botones), Inter (texto), Plus Jakarta Sans (solo wordmark). */
export const fonts = {
  display: 'Space Grotesk',
  body: 'Inter',
  brand: 'Plus Jakarta Sans',
} as const;

/** Nombres de familia cargados en Expo (@expo-google-fonts). */
export const nativeFontFamilies = {
  displayMedium: 'SpaceGrotesk_500Medium',
  displayBold: 'SpaceGrotesk_700Bold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemibold: 'Inter_600SemiBold',
  brand: 'PlusJakartaSans_800ExtraBold',
} as const;

/** Escala tipográfica en px (web) / dp (móvil). */
export const fontSize = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 22,
  '2xl': 28,
  '3xl': 36,
  '4xl': 48,
} as const;

export const lineHeight = { tight: 1.15, snug: 1.3, normal: 1.5 } as const;
