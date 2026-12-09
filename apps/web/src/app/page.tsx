import type { Metadata } from 'next';
import Link from 'next/link';
import { BusinessCard } from '@/components/BusinessCard';
import { EmptyState, buttonClass } from '@/components/ui';
import { getFacets, searchBusinesses } from '@/lib/data';
import { directoryHref, parseDirectoryParams } from '@/lib/search-params';
import { canonical } from '@/lib/seo';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const f = parseDirectoryParams(await searchParams);
  const filtered = Boolean(f.q || f.sector || f.city || f.page > 1);
  return {
    alternates: canonical('/'),
    // Las páginas de resultados filtrados no se indexan (evita contenido duplicado).
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

export default async function HomePage({ searchParams }: Props) {
  const filters = parseDirectoryParams(await searchParams);
  const [result, facets] = await Promise.all([searchBusinesses(filters), getFacets()]);
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const hasFilters = Boolean(filters.q || filters.sector || filters.city);

  return (
    <>
      <section className="container-koma pb-10 pt-14 sm:pt-20">
        <h1 className="max-w-3xl text-4xl font-bold leading-[1.1] sm:text-5xl">
          Encuentra ilustradores y artesanos cerca de ti y{' '}
          <span className="text-koma-pink-text">mira su obra</span>.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-koma-ink-muted">
          Ilustración, cerámica, joyería, carpintería artesanal y mucho más. Ve sus obras reales y
          encárgales la tuya.
        </p>

        <form
          action="/"
          method="get"
          role="search"
          className="mt-8 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end"
        >
          <div>
            <label htmlFor="q" className="text-sm font-medium">
              ¿Qué buscas?
            </label>
            <input
              id="q"
              name="q"
              type="search"
              defaultValue={filters.q}
              placeholder="Ej.: retrato, cerámica, Valencia…"
              className="mt-1 block w-full rounded-full border-2 border-koma-line bg-white px-5 py-3 focus:border-koma-pink-text focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="sector" className="text-sm font-medium">
              Sector
            </label>
            <select
              id="sector"
              name="sector"
              defaultValue={filters.sector ?? ''}
              className="mt-1 block w-full rounded-full border-2 border-koma-line bg-white px-4 py-3"
            >
              <option value="">Todos</option>
              {facets.sectors.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ciudad" className="text-sm font-medium">
              Ciudad
            </label>
            <select
              id="ciudad"
              name="ciudad"
              defaultValue={filters.city ?? ''}
              className="mt-1 block w-full rounded-full border-2 border-koma-line bg-white px-4 py-3"
            >
              <option value="">Todas</option>
              {facets.cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={buttonClass.primary}>
            Buscar
          </button>
        </form>
      </section>

      <section
        id="profesionales"
        aria-labelledby="profesionales-title"
        className="container-koma scroll-mt-20"
      >
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="profesionales-title" className="text-2xl font-bold">
            {hasFilters ? 'Resultados' : 'Ilustradores y artesanos'}
          </h2>
          <p className="text-sm text-koma-ink-muted" aria-live="polite">
            {result.total === 1 ? '1 resultado' : `${result.total} resultados`}
            {hasFilters ? (
              <>
                {' · '}
                <Link href="/#profesionales" className="font-medium text-koma-pink-text underline">
                  Quitar filtros
                </Link>
              </>
            ) : null}
          </p>
        </div>

        {result.items.length ? (
          <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((b, i) => (
              <li key={b.id}>
                <BusinessCard business={b} priority={i < 3} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No hemos encontrado a nadie con esos filtros">
            Prueba con otras palabras o quita algún filtro.
          </EmptyState>
        )}

        {totalPages > 1 ? (
          <nav aria-label="Paginación" className="mt-12 flex items-center justify-center gap-3">
            {result.page > 1 ? (
              <Link
                className={buttonClass.outline}
                href={directoryHref({ ...filters, page: result.page - 1 })}
                rel="prev"
              >
                ← Anterior
              </Link>
            ) : null}
            <span className="text-sm text-koma-ink-muted">
              Página {result.page} de {totalPages}
            </span>
            {result.page < totalPages ? (
              <Link
                className={buttonClass.outline}
                href={directoryHref({ ...filters, page: result.page + 1 })}
                rel="next"
              >
                Siguiente →
              </Link>
            ) : null}
          </nav>
        ) : null}
      </section>
    </>
  );
}
