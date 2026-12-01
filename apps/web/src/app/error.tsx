'use client';

import { useEffect } from 'react';
import { buttonClass } from '@/components/ui';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className="container-koma py-24 text-center" role="alert">
      <h1 className="text-3xl font-bold">Algo ha fallado</h1>
      <p className="mt-2 text-koma-ink-muted">
        No hemos podido cargar esta página. Vuelve a intentarlo en unos segundos.
      </p>
      <button type="button" onClick={reset} className={`${buttonClass.primary} mt-8`}>
        Reintentar
      </button>
    </section>
  );
}
