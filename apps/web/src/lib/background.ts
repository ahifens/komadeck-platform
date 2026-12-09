import { backgroundColor, type PublicBusinessRow } from '@komadeck/shared/types';
import type { PageBackground } from './types';

/** Traduce el fondo guardado a color + imagen. Sin imagen válida, se queda en el color. */
export function pageBackground(
  b: Pick<PublicBusinessRow, 'background_preset' | 'background_url'>,
  toUrl: (path: string) => string | null,
): PageBackground {
  const image =
    b.background_preset === 'imagen' && b.background_url ? toUrl(b.background_url) : null;
  return { color: backgroundColor(b.background_preset), image };
}

/** Estilo CSS del fondo: la imagen va bajo una capa clara para mantener el contraste del texto. */
export function backgroundStyle(bg: PageBackground): React.CSSProperties {
  return bg.image
    ? {
        backgroundColor: bg.color,
        backgroundImage: `linear-gradient(rgba(248, 249, 250, 0.88), rgba(248, 249, 250, 0.88)), url(${JSON.stringify(bg.image)})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }
    : { backgroundColor: bg.color };
}
