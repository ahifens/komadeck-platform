import { ButtonLink } from '@/components/ui';

export default function NotFound() {
  return (
    <section className="container-koma py-24 text-center">
      <p className="font-display text-6xl font-bold text-koma-pink-text">404</p>
      <h1 className="mt-4 text-3xl font-bold">No encontramos esta página</h1>
      <p className="mt-2 text-koma-ink-muted">
        Puede que el enlace esté mal o que el negocio ya no esté publicado.
      </p>
      <ButtonLink href="/" variant="primary" className="mt-8">
        Ver profesionales
      </ButtonLink>
    </section>
  );
}
