import Link from 'next/link';
import { brandName, komaMarkSvg } from '@komadeck/shared/brand';

/** Isotipo KomaDeck (SVG propio, generado en packages/shared). */
export function KomaMark({ className = 'h-9 w-9', variant = 'color' as const }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
      // SVG estático generado por nuestro propio código: no contiene datos de usuario.
      dangerouslySetInnerHTML={{ __html: komaMarkSvg(variant, 'hdr') }}
    />
  );
}

export function Logo() {
  return (
    <Link
      href="/"
      className="group inline-flex items-center gap-1.5 rounded-full"
      aria-label={`${brandName.full}: inicio`}
    >
      <KomaMark className="h-9 w-9 transition-transform duration-300 group-hover:-rotate-6" />
      <span className="font-brand text-xl font-extrabold tracking-[-0.03em] text-koma-ink">
        {brandName.first}
        <span className="text-koma-pink-text">{brandName.second}</span>
      </span>
    </Link>
  );
}
