import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';

const base =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-6 py-3 font-display font-bold transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0 disabled:pointer-events-none disabled:opacity-60';

/** Clases de botón. `primary` = gradiente de marca (una vez por pantalla). Texto en Tinta (contraste AA). */
export const buttonClass = {
  primary: `${base} bg-brand-gradient text-koma-ink shadow-[0_10px_30px_-12px_rgba(255,46,147,0.7)]`,
  dark: `${base} bg-koma-ink text-koma-off`,
  outline: `${base} border-2 border-koma-ink bg-white text-koma-ink`,
};

export function ButtonLink({
  variant = 'outline',
  className = '',
  ...props
}: ComponentProps<typeof Link> & { variant?: keyof typeof buttonClass }) {
  return <Link className={`${buttonClass[variant]} ${className}`} {...props} />;
}

export function Pill({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full bg-koma-line px-3 py-1 text-xs font-semibold text-koma-ink ${className}`}
    >
      {children}
    </span>
  );
}

export function DemoBanner({ children }: { children?: ReactNode }) {
  return (
    <div
      role="note"
      className="border-y-2 border-dashed border-koma-warning/40 bg-[#FFF6E5] py-2 text-center text-sm text-koma-warning"
    >
      {children ?? 'Esto es un negocio de demostración: los trabajos y datos son ficticios.'}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-card border-2 border-dashed border-koma-line bg-white px-6 py-16 text-center">
      <h2 className="text-xl font-bold">{title}</h2>
      {children ? (
        <div className="mx-auto mt-2 max-w-md text-koma-ink-muted">{children}</div>
      ) : null}
    </div>
  );
}
