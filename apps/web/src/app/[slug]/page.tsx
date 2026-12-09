import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { ChatWidget } from '@/components/ChatWidget';
import { ContactForm } from '@/components/ContactForm';
import { SocialLinks } from '@/components/SocialLinks';
import { WorkCard } from '@/components/WorkCard';
import { ButtonLink, DemoBanner, EmptyState } from '@/components/ui';
import { backgroundStyle } from '@/lib/background';
import { getBusiness, getWorks } from '@/lib/data';
import { absoluteUrl } from '@/lib/images';
import { canonical, truncate } from '@/lib/seo';
import { env } from '@/lib/env';

type Props = { params: Promise<{ slug: string }> };

// ISR: cada negocio se genera en su primera visita y se revalida bajo demanda o cada hora.
export const revalidate = 3600;
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const b = await getBusiness(slug);
  if (!b) return { title: 'Página no encontrada', robots: { index: false } };
  const description = truncate(
    b.tagline ||
      b.description ||
      `${b.name}: ${[b.sector, b.city].filter(Boolean).join(' en ')}. Mira sus trabajos y contacta.`,
  );
  return {
    title: [b.name, b.sector, b.city].filter(Boolean).join(' · '),
    description,
    alternates: canonical(`/${b.slug}`),
    robots: b.is_demo ? { index: false, follow: true } : undefined,
    openGraph: { type: 'profile', title: b.name, description, url: `/${b.slug}` },
  };
}

export default async function BusinessPage({ params }: Props) {
  const { slug } = await params;
  const business = await getBusiness(slug);
  if (!business) notFound();
  const works = await getWorks(slug, business.id);
  const meta = [business.sector, business.city].filter(Boolean).join(' · ');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: business.name,
    description: business.description ?? business.tagline ?? undefined,
    url: absoluteUrl(`/${business.slug}`),
    image: business.cover ? absoluteUrl(business.cover.url) : undefined,
    logo: business.logo ? absoluteUrl(business.logo) : undefined,
    email: business.contact_email ?? undefined,
    telephone: business.phone ?? undefined,
    address: business.city
      ? { '@type': 'PostalAddress', addressLocality: business.city, addressCountry: 'ES' }
      : undefined,
    sameAs: Object.values(business.social_links ?? {}).filter(Boolean),
  };

  return (
    <div
      data-testid="page-background"
      data-background={business.background_preset}
      style={backgroundStyle(business.background)}
      className="pb-16"
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      {business.is_demo ? <DemoBanner /> : null}

      <header className="container-koma pt-8">
        {business.cover ? (
          <div className="relative aspect-[12/5] overflow-hidden rounded-card bg-koma-line">
            <Image
              src={business.cover.url}
              alt={business.cover.alt}
              fill
              priority
              sizes="(min-width: 1152px) 1152px, 100vw"
              className="object-cover"
            />
          </div>
        ) : null}
        <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-4">
            {business.logo ? (
              <Image
                src={business.logo}
                alt={`Logo de ${business.name}`}
                width={72}
                height={72}
                className="h-18 w-18 rounded-full border-4 border-white object-cover shadow-sm"
              />
            ) : null}
            <div>
              <h1 className="text-3xl font-bold sm:text-4xl">{business.name}</h1>
              {meta ? <p className="mt-1 text-koma-ink-muted">{meta}</p> : null}
            </div>
          </div>
          <ButtonLink href="#contacto" variant="primary" className="self-start sm:self-auto">
            Contactar
          </ButtonLink>
        </div>
        {business.tagline ? <p className="mt-6 max-w-3xl text-xl">{business.tagline}</p> : null}
        <div className="mt-4">
          <SocialLinks links={business.social_links ?? {}} website={business.website} />
        </div>
      </header>

      <section aria-labelledby="trabajos" className="container-koma mt-14">
        <h2 id="trabajos" className="mb-6 text-2xl font-bold">
          Trabajos
        </h2>
        {works.length ? (
          <div className="columns-1 gap-6 sm:columns-2 lg:columns-3">
            {works.map((w, i) => (
              <WorkCard key={w.id} work={w} businessSlug={business.slug} priority={i < 3} />
            ))}
          </div>
        ) : (
          <EmptyState title="Todavía no hay trabajos publicados">
            Vuelve pronto o escríbele para ver ejemplos de su trabajo.
          </EmptyState>
        )}
      </section>

      {business.description ? (
        <section aria-labelledby="sobre" className="container-koma mt-16">
          <div className="max-w-3xl">
            <h2 id="sobre" className="text-2xl font-bold">
              Sobre {business.name}
            </h2>
            <p className="mt-3 whitespace-pre-line text-lg text-koma-ink-muted">
              {business.description}
            </p>
          </div>
        </section>
      ) : null}

      <section
        id="contacto"
        aria-labelledby="contacto-title"
        className="container-koma mt-16 scroll-mt-20"
      >
        <div className="grid gap-10 rounded-card bg-white p-6 sm:p-10 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 id="contacto-title" className="text-2xl font-bold">
              Escribe a {business.name}
            </h2>
            <p className="mt-2 text-koma-ink-muted">Te responderá por email lo antes posible.</p>
            <dl className="mt-6 space-y-3 text-sm">
              {business.phone ? (
                <div>
                  <dt className="font-medium">Teléfono</dt>
                  <dd>
                    <a
                      href={`tel:${business.phone.replace(/\s/g, '')}`}
                      className="text-koma-pink-text underline"
                    >
                      {business.phone}
                    </a>
                  </dd>
                </div>
              ) : null}
              {business.city ? (
                <div>
                  <dt className="font-medium">Zona</dt>
                  <dd className="text-koma-ink-muted">{business.city}</dd>
                </div>
              ) : null}
            </dl>
          </div>
          <ContactForm businessSlug={business.slug} businessName={business.name} />
        </div>
      </section>

      {/* El chat necesita Supabase (no funciona con los datos de ejemplo). */}
      {!env.useFixtures && env.supabaseUrl ? (
        <ChatWidget businessSlug={business.slug} businessName={business.name} />
      ) : null}
    </div>
  );
}
