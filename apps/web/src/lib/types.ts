import type { PublicBusinessRow, WorkImageRow, WorkRow } from '@komadeck/shared/types';

export type Img = { url: string; width: number; height: number; alt: string };

export type BusinessCard = {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  sector: string | null;
  city: string | null;
  isDemo: boolean;
  logo: string | null;
  cover: Img | null;
};

/** Fondo de la página pública: color base y, si la hay, imagen propia. */
export type PageBackground = { color: string; image: string | null };
export type PublicBusiness = PublicBusinessRow & {
  logo: string | null;
  cover: Img | null;
  background: PageBackground;
};

export type PublicWork = Pick<
  WorkRow,
  | 'id'
  | 'business_id'
  | 'title'
  | 'slug'
  | 'description'
  | 'category'
  | 'published_at'
  | 'updated_at'
> & { images: Img[] };

export type DirectoryFilters = { q?: string; sector?: string; city?: string; page: number };

export type DirectoryResult = {
  items: BusinessCard[];
  total: number;
  page: number;
  pageSize: number;
};

export type Facets = { sectors: string[]; cities: string[] };

export type SitemapEntry = {
  slug: string;
  isDemo: boolean;
  updatedAt: string;
  works: { slug: string; updatedAt: string }[];
};

export type WorkImageInput = Pick<
  WorkImageRow,
  'storage_path' | 'width' | 'height' | 'alt' | 'position'
>;
