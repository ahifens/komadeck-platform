import Link from 'next/link';
import { Logo } from './Logo';

export function Header() {
  return (
    <header className="border-b border-koma-line bg-white/80 backdrop-blur supports-[backdrop-filter]:bg-white/70">
      <div className="container-koma flex h-16 items-center justify-between gap-4">
        <Logo />
        <nav aria-label="Principal">
          <Link
            href="/#profesionales"
            className="rounded-full px-4 py-2 text-sm font-medium text-koma-ink hover:bg-koma-line"
          >
            Profesionales
          </Link>
        </nav>
      </div>
    </header>
  );
}
