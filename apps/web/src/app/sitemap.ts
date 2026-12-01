import type { MetadataRoute } from 'next';
import { getSitemap } from '@/lib/data';
import { env } from '@/lib/env';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.siteUrl;
  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/privacidad`, changeFrequency: 'yearly', priority: 0.1 },
    { url: `${base}/aviso-legal`, changeFrequency: 'yearly', priority: 0.1 },
  ];
  let businesses: Awaited<ReturnType<typeof getSitemap>> = [];
  try {
    businesses = await getSitemap();
  } catch (e) {
    console.error('sitemap: no se pudieron cargar los negocios', e);
  }
  // Los negocios de demostración llevan noindex: no van al sitemap.
  for (const b of businesses.filter((x) => !x.isDemo)) {
    entries.push({
      url: `${base}/${b.slug}`,
      lastModified: b.updatedAt,
      changeFrequency: 'weekly',
      priority: 0.8,
    });
    for (const w of b.works) {
      entries.push({
        url: `${base}/${b.slug}/trabajos/${w.slug}`,
        lastModified: w.updatedAt,
        changeFrequency: 'monthly',
        priority: 0.6,
      });
    }
  }
  return entries;
}
