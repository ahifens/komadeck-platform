/**
 * Isotipo de KomaDeck (portado de la landing `src/components/Logo.jsx`):
 * "K" con gradiente rosa→magenta→mandarina y contorno tinta, sobre una carta con
 * cola de bocadillo, dos cartas apiladas detrás (cyan + mandarina), trama halftone
 * y destellos manga.
 *
 * Se exporta como texto SVG para usarlo igual en la web (img/inline) y en la app
 * (react-native-svg `SvgXml`).
 */
export type LogoVariant = 'color' | 'mono-dark' | 'mono-light';

export const brandName = { first: 'Koma', second: 'Deck', full: 'KomaDeck' } as const;

export function komaMarkSvg(variant: LogoVariant = 'color', idPrefix = 'koma'): string {
  const mono = variant !== 'color';
  const ink = variant === 'mono-dark' ? '#FFFFFF' : '#140E2E';
  const paper = variant === 'mono-dark' ? '#0B081A' : '#FFFFFF';
  const gid = `${idPrefix}-k`;

  const halftone = mono
    ? ''
    : [0, 1, 2, 3]
        .flatMap((r) =>
          [0, 1, 2].map(
            (c) =>
              `<circle cx="${34 + c * 3.2 + (r % 2) * 1.6}" cy="${17 + r * 3.2}" r="0.8" fill="#140E2E" opacity="0.18"/>`,
          ),
        )
        .join('');

  const s = (color: string) => (mono ? ink : color);

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">`,
    mono
      ? ''
      : `<defs><linearGradient id="${gid}" x1="10" y1="12" x2="40" y2="52" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FF2E93"/><stop offset="0.5" stop-color="#E0309E"/><stop offset="1" stop-color="#FF6B00"/></linearGradient></defs>`,
    `<rect x="24" y="13" width="28" height="38" rx="5" transform="rotate(14 38 32)" fill="${mono ? paper : '#FF6B00'}" stroke="${ink}" stroke-width="2.5"/>`,
    `<rect x="21" y="11" width="28" height="38" rx="5" transform="rotate(7 35 30)" fill="${mono ? paper : '#00E5FF'}" stroke="${ink}" stroke-width="2.5"/>`,
    `<path d="M19 8h22a5 5 0 0 1 5 5v30a5 5 0 0 1-5 5H29l-9 8 1.5-8H19a5 5 0 0 1-5-5V13a5 5 0 0 1 5-5Z" fill="${paper}" stroke="${s('#FF2E93')}" stroke-width="3" stroke-linejoin="round"/>`,
    halftone,
    `<path d="M8 14h11v12.5L29.5 14H42L29 29.5 42.5 49H30l-8.2-12.6L19 39.5V49H8Z" fill="${mono ? ink : `url(#${gid})`}" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>`,
    mono
      ? ''
      : `<path d="M11 17v8M31 17l-4 4.5" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.85"/>`,
    `<g stroke-width="2.4" stroke-linecap="round">`,
    `<path d="M49 9l3.5-5" stroke="${s('#FF2E93')}"/>`,
    `<path d="M52 13.5l5.5-2.5" stroke="${s('#FF6B00')}"/>`,
    `<path d="M53.5 18.5h5" stroke="${s('#FF2E93')}"/>`,
    `<path d="M9 53l-4.5 3.5" stroke="${s('#FF2E93')}"/>`,
    `<path d="M13 56.5l-2 5" stroke="${s('#FF6B00')}"/>`,
    `<path d="M6 48.5H1.5" stroke="${s('#FF6B00')}"/>`,
    `</g></svg>`,
  ].join('');
}
