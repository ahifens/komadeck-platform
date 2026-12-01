import type {
  BusinessCard,
  DirectoryFilters,
  DirectoryResult,
  Facets,
  PublicBusiness,
  PublicWork,
  SitemapEntry,
} from './types';

export const PAGE_SIZE = 12;

/** Acceso a datos públicos. Implementaciones: Supabase (real) y fixtures (tests/demo sin backend). */
export interface Repository {
  searchBusinesses(filters: DirectoryFilters): Promise<DirectoryResult>;
  facets(): Promise<Facets>;
  getBusiness(slug: string): Promise<PublicBusiness | null>;
  listWorks(businessId: string): Promise<PublicWork[]>;
  getWork(businessId: string, workSlug: string): Promise<PublicWork | null>;
  sitemap(): Promise<SitemapEntry[]>;
}

export type { BusinessCard };
