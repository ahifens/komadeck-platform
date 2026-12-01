import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { WorkGallery } from '@/components/WorkGallery';
import { ButtonLink, DemoBanner, Pill } from '@/components/ui';
import { getBusiness, getWork } from '@/lib/data';
import { absoluteUrl } from '@/lib/images';
import { canonical, truncate } from '@/lib/seo';

type Props = { params: Promise<{ slug: string; work: string }> };

export const revalidate = 3600;
export function generateStaticParams() {
  return [];
}

async function load(slug: string, workSlug: string) {
  const business = await getBusiness(slug);
  if (!business) return null;
  const work = await getWork(slug, business.id, workSlug);
  return work ? { business, work } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, work: workSlug } = await params;
  const data = await load(slug, workSlug);
  if (!data) return { title: 'Trabajo no encontrado', robots: { index: false } };
  const { business, work } = data;
  const description = truncate(
    work.description || `${work.title}, un trabajo de ${business.name}.`,
  );
  const cover = work.images[0];
  return {
    title: `${work.title} · ${business.name}`,
    description,
    alternates: canonical(`/${slug}/trabajos/${work.slug}`),
    robots: business.is_demo ? { index: false, follow: true } : undefined,
    // Al compartir un trabajo se ve su foto real.
    openGraph: {
      type: 'article',
      title: work.title,
      description,
      url: `/${slug}/trabajos/${work.slug}`,
      images: cover
        ? [
            {
              url: absoluteUrl(cover.url),
              width: cover.width,
              height: cover.height,
              alt: cover.alt,
            },
          ]
        : undefined,
    },
    twitter: { card: 'summary_large_image', images: cover ? [absoluteUrl(cover.url)] : undefined },
  };
}

const dateFmt = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });

export default async function WorkPage({ params }: Props) {
  const { slug, work: workSlug } = await params;
  const data = await load(slug, workSlug);
  if (!data) notFound();
  const { business, work } = data;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: work.title,
    description: work.description ?? undefined,
    image: work.images.map((i) => absoluteUrl(i.url)),
    datePublished: work.published_at ?? undefined,
    creator: {
      '@type': 'Organization',
      name: business.name,
      url: absoluteUrl(`/${business.slug}`),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      {business.is_demo ? <DemoBanner /> : null}
      <article className="container-koma grid gap-10 pt-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <nav aria-label="Migas de pan" className="mb-4 text-sm text-koma-ink-muted">
            <Link href={`/${business.slug}`} className="hover:text-koma-ink hover:underline">
              ← {business.name}
            </Link>
          </nav>
          <WorkGallery images={work.images} title={work.title} />
        </div>
        <aside className="lg:sticky lg:top-8 lg:self-start">
          {work.category ? <Pill>{work.category}</Pill> : null}
          <h1 className="mt-3 text-3xl font-bold leading-tight">{work.title}</h1>
          {work.published_at ? (
            <p className="mt-2 text-sm text-koma-ink-muted">
              <time dateTime={work.published_at}>
                {dateFmt.format(new Date(work.published_at))}
              </time>
            </p>
          ) : null}
          {work.description ? (
            <p className="mt-5 whitespace-pre-line text-lg">{work.description}</p>
          ) : null}
          <div className="mt-8 rounded-card bg-white p-6">
            <p className="font-display font-bold">¿Quieres algo parecido?</p>
            <p className="mt-1 text-sm text-koma-ink-muted">
              Cuéntale a {business.name} lo que necesitas.
            </p>
            <ButtonLink
              href={`/${business.slug}#contacto`}
              variant="primary"
              className="mt-4 w-full"
            >
              Contactar
            </ButtonLink>
          </div>
        </aside>
      </article>
    </>
  );
}
