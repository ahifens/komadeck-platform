import Link from 'next/link';
import { KomaMark } from './Logo';

export function Footer() {
  return (
    <footer className="mt-24 border-t border-koma-line bg-white">
      <div className="container-koma flex flex-col gap-6 py-10 text-sm text-koma-ink-muted sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2">
          <KomaMark className="h-6 w-6" />
          <span>
            Hecho con{' '}
            <span className="font-brand font-extrabold text-koma-ink">
              Koma<span className="text-koma-pink-text">Deck</span>
            </span>
          </span>
        </p>
        <nav aria-label="Legal" className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/privacidad" className="hover:text-koma-ink hover:underline">
            Política de privacidad
          </Link>
          <Link href="/aviso-legal" className="hover:text-koma-ink hover:underline">
            Aviso legal
          </Link>
        </nav>
      </div>
    </footer>
  );
}
