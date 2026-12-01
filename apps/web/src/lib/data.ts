import 'server-only';
import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import { env } from './env';
import { fixturesRepository } from './fixtures';
import type { Repository } from './repository';
import { supabaseRepository } from './supabase-repository';
import type { DirectoryFilters } from './types';

const repo: Repository = env.useFixtures ? fixturesRepository : supabaseRepository;

/** Etiquetas de caché. Revalidarlas actualiza la web al momento (ver /api/revalidate). */
export const tags = {
  directory: 'directory',
  business: (slug: string) => `business:${slug}`,
  sitemap: 'sitemap',
};

const HOUR = 3600;

export const searchBusinesses = (f: DirectoryFilters) =>
  unstable_cache(() => repo.searchBusinesses(f), ['directory', JSON.stringify(f)], {
    tags: [tags.directory],
    revalidate: HOUR,
  })();

export const getFacets = unstable_cache(() => repo.facets(), ['facets'], {
  tags: [tags.directory],
  revalidate: HOUR,
});

/** cache() de React evita repetir la consulta entre generateMetadata y la página. */
export const getBusiness = cache((slug: string) =>
  unstable_cache(() => repo.getBusiness(slug), ['business', slug], {
    tags: [tags.business(slug)],
    revalidate: HOUR,
  })(),
);

export const getWorks = cache((slug: string, businessId: string) =>
  unstable_cache(() => repo.listWorks(businessId), ['works', businessId], {
    tags: [tags.business(slug)],
    revalidate: HOUR,
  })(),
);

export const getWork = cache((slug: string, businessId: string, workSlug: string) =>
  unstable_cache(() => repo.getWork(businessId, workSlug), ['work', businessId, workSlug], {
    tags: [tags.business(slug)],
    revalidate: HOUR,
  })(),
);

export const getSitemap = unstable_cache(() => repo.sitemap(), ['sitemap'], {
  tags: [tags.sitemap, tags.directory],
  revalidate: HOUR,
});
