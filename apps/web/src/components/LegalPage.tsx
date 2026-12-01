import type { ReactNode } from 'react';
import { legal } from '@/config/legal';

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="container-koma max-w-3xl py-12 [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-bold [&_li]:mt-1 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6">
      <h1 className="text-4xl font-bold">{title}</h1>
      <p className="text-sm text-koma-ink-muted">Última actualización: {legal.lastUpdated}</p>
      {children}
    </article>
  );
}
