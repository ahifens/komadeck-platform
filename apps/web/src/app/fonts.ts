import localFont from 'next/font/local';

// Fuentes autoalojadas (sin peticiones a Google): @fontsource en node_modules.
export const inter = localFont({
  src: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  variable: '--font-inter',
  display: 'swap',
  weight: '100 900',
});

export const spaceGrotesk = localFont({
  src: '../../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2',
  variable: '--font-space-grotesk',
  display: 'swap',
  weight: '300 700',
});

export const jakarta = localFont({
  src: '../../node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-800-normal.woff2',
  variable: '--font-jakarta',
  display: 'swap',
  weight: '800',
});
