import 'server-only';
import { createKomaClient } from '@komadeck/shared/supabase';
import type { WorkImageRow } from '@komadeck/shared/types';
import { pageBackground } from './background';
import { env } from './env';
import { imageUrl, toImg } from './images';
import { PAGE_SIZE, type Repository } from './repository';
import type { BusinessCard, Img, PublicWork } from './types';

function client() {
  return createKomaClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    // La caché la gestiona unstable_cache (con etiquetas); aquí siempre datos frescos.
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });
}

function fail(what: string, error: { message: string }): never {
  throw new Error(`Supabase (${what}): ${error.message}`);
}

/** Primera imagen de cada negocio (portada de respaldo en el directorio). */
async function firstImages(businessIds: string[]): Promise<Map<string, Img>> {
  const map = new Map<string, Img>();
  if (!businessIds.length) return map;
  const { data, error } = await client()
    .from('work_images')
    .select('business_id, storage_path, width, height, alt, position, created_at')
    .in('business_id', businessIds)
    .order('position', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) fail('portadas', error);
  for (const row of data ?? []) {
    if (map.has(row.business_id)) continue;
    const img = toImg(row, 'Trabajo destacado');
    if (img) map.set(row.business_id, img);
  }
  return map;
}

function attachImages(
  works: Omit<PublicWork, 'images'>[],
  images: Pick<
    WorkImageRow,
    'work_id' | 'storage_path' | 'width' | 'height' | 'alt' | 'position'
  >[],
): PublicWork[] {
  return works.map((w) => ({
    ...w,
    images: images
      .filter((i) => i.work_id === w.id)
      .sort((a, b) => a.position - b.position)
      .map((i) => toImg(i, w.title))
      .filter((i): i is Img => !!i),
  }));
}

const WORK_COLUMNS =
  'id, business_id, title, slug, description, category, published_at, updated_at';

export const supabaseRepository: Repository = {
  async searchBusinesses(f) {
    const { data, error } = await client().rpc('search_businesses', {
      p_query: f.q ?? null,
      p_sector: f.sector ?? null,
      p_city: f.city ?? null,
      p_limit: PAGE_SIZE,
      p_offset: (f.page - 1) * PAGE_SIZE,
    });
    if (error) fail('directorio', error);
    const rows = data ?? [];
    const needCover = rows.filter((r) => !r.cover_url).map((r) => r.id);
    const fallbacks = await firstImages(needCover);
    const items: BusinessCard[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      tagline: r.tagline,
      sector: r.sector,
      city: r.city,
      isDemo: r.is_demo,
      logo: imageUrl(r.logo_url, 'logos'),
      cover: r.cover_url
        ? {
            url: imageUrl(r.cover_url, 'logos')!,
            width: 2400,
            height: 1000,
            alt: `Portada de ${r.name}`,
          }
        : (fallbacks.get(r.id) ?? null),
    }));
    return { items, total: Number(rows[0]?.total_count ?? 0), page: f.page, pageSize: PAGE_SIZE };
  },

  async facets() {
    const { data, error } = await client().rpc('directory_facets');
    if (error) fail('filtros', error);
    return {
      sectors: (data ?? []).filter((d) => d.kind === 'sector').map((d) => d.value),
      cities: (data ?? []).filter((d) => d.kind === 'city').map((d) => d.value),
    };
  },

  async getBusiness(slug) {
    const { data, error } = await client()
      .from('public_businesses')
      .select('*')
      .eq('slug', slug)
      .maybeSingle();
    if (error) fail('negocio', error);
    if (!data) return null;
    return {
      ...data,
      logo: imageUrl(data.logo_url, 'logos'),
      cover: data.cover_url
        ? {
            url: imageUrl(data.cover_url, 'logos')!,
            width: 2400,
            height: 1000,
            alt: `Portada de ${data.name}`,
          }
        : null,
      background: pageBackground(data, (p) => imageUrl(p, 'logos')),
    };
  },

  async listWorks(businessId) {
    const sb = client();
    const { data: works, error } = await sb
      .from('works')
      .select(WORK_COLUMNS)
      .eq('business_id', businessId)
      .order('published_at', { ascending: false });
    if (error) fail('trabajos', error);
    if (!works?.length) return [];
    const { data: images, error: e2 } = await sb
      .from('work_images')
      .select('work_id, storage_path, width, height, alt, position')
      .in(
        'work_id',
        works.map((w) => w.id),
      );
    if (e2) fail('imágenes', e2);
    return attachImages(works, images ?? []);
  },

  async getWork(businessId, workSlug) {
    const sb = client();
    const { data: work, error } = await sb
      .from('works')
      .select(WORK_COLUMNS)
      .eq('business_id', businessId)
      .eq('slug', workSlug)
      .maybeSingle();
    if (error) fail('trabajo', error);
    if (!work) return null;
    const { data: images, error: e2 } = await sb
      .from('work_images')
      .select('work_id, storage_path, width, height, alt, position')
      .eq('work_id', work.id);
    if (e2) fail('imágenes', e2);
    return attachImages([work], images ?? [])[0] ?? null;
  },

  async sitemap() {
    const sb = client();
    const [{ data: businesses, error }, { data: works, error: e2 }] = await Promise.all([
      sb.from('public_businesses').select('id, slug, is_demo, created_at'),
      sb.from('works').select('business_id, slug, updated_at'),
    ]);
    if (error) fail('sitemap', error);
    if (e2) fail('sitemap', e2);
    return (businesses ?? []).map((b) => {
      const own = (works ?? []).filter((w) => w.business_id === b.id);
      const latest =
        own
          .map((w) => w.updated_at)
          .sort()
          .at(-1) ?? b.created_at;
      return {
        slug: b.slug,
        isDemo: b.is_demo,
        updatedAt: latest,
        works: own.map((w) => ({ slug: w.slug, updatedAt: w.updated_at })),
      };
    });
  },
};
