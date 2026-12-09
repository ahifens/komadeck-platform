// Datos de DEMOSTRACIÓN en memoria (mismos que supabase/seed.sql) para tests e2e y
// para ver la web sin Supabase (KOMADECK_FIXTURES=1). No se usan en producción.
import type { PublicBusinessRow } from '@komadeck/shared/types';
import { pageBackground } from './background';
import { normalizeText } from './normalize';
import { PAGE_SIZE, type Repository } from './repository';
import type { Img, PublicBusiness, PublicWork } from './types';

const img = (file: string, alt: string, portrait = false): Img => ({
  url: `/demo/${file}`,
  width: portrait ? 1200 : 1600,
  height: portrait ? 1600 : 1200,
  alt,
});

const businesses: PublicBusinessRow[] = [
  {
    id: 'b0000000-0000-4000-8000-000000000001',
    name: 'Estudio Lumen (demo)',
    slug: 'estudio-lumen-demo',
    tagline: 'Ilustración por encargo y cerámica hecha a mano',
    description:
      'Negocio de DEMOSTRACIÓN. Estudio ficticio de ilustración y cerámica en Valencia: retratos por encargo, portadas de libros y piezas de gres pintadas a mano.',
    logo_url: 'demo/lumen-logo.png',
    cover_url: 'demo/lumen-cover.jpg',
    sector: 'Ilustración',
    city: 'Valencia',
    contact_email: 'lumen@demo.komadeck.app',
    phone: '+34 600 000 001',
    website: null,
    social_links: { instagram: 'https://instagram.com/komadeck_demo' },
    is_demo: true,
    created_at: '2026-11-01T10:00:00Z',
    background_preset: 'papel',
    background_url: null,
  },
  {
    id: 'b0000000-0000-4000-8000-000000000002',
    name: 'Taller Roble (demo)',
    slug: 'taller-roble-demo',
    tagline: 'Carpintería artesanal y muebles de madera maciza',
    description:
      'Negocio de DEMOSTRACIÓN. Taller de carpintería artesanal ficticio en Bilbao: mobiliario a medida, restauración y piezas de madera hechas a mano.',
    logo_url: 'demo/roble-logo.png',
    cover_url: 'demo/roble-cover.jpg',
    sector: 'Carpintería',
    city: 'Bilbao',
    contact_email: 'roble@demo.komadeck.app',
    phone: '+34 600 000 002',
    website: null,
    social_links: { linkedin: 'https://linkedin.com/company/komadeck-demo' },
    is_demo: true,
    created_at: '2026-11-02T10:00:00Z',
    background_preset: 'claro',
    background_url: null,
  },
];

const works: PublicWork[] = [
  {
    id: 'c0000000-0000-4000-8000-000000000002',
    business_id: businesses[0]!.id,
    title: 'Juego de tazas esmaltadas',
    slug: 'juego-de-tazas-esmaltadas',
    description:
      'Tazas de gres torneadas a mano, con esmalte azul y golondrinas pintadas a pincel.',
    category: 'Cerámica',
    published_at: '2026-11-22T10:00:00Z',
    updated_at: '2026-11-22T10:00:00Z',
    images: [img('lumen-3.jpg', 'Tazas de gres con esmalte azul (imagen de demostración)')],
  },
  {
    id: 'c0000000-0000-4000-8000-000000000001',
    business_id: businesses[0]!.id,
    title: 'Retrato ilustrado de Luna',
    slug: 'retrato-ilustrado-de-luna',
    description:
      'Retrato en acuarela de una perra para regalo de cumpleaños, en papel de algodón de 30 × 40 cm.',
    category: 'Retratos',
    published_at: '2026-11-11T10:00:00Z',
    updated_at: '2026-11-11T10:00:00Z',
    images: [
      img('lumen-1.jpg', 'Retrato en acuarela de una perra (imagen de demostración)'),
      img(
        'lumen-2.jpg',
        'Detalle del papel de algodón y las aguadas (imagen de demostración)',
        true,
      ),
    ],
  },
  {
    id: 'c0000000-0000-4000-8000-000000000005',
    business_id: businesses[1]!.id,
    title: 'Restauración de cómoda antigua',
    slug: 'restauracion-de-comoda-antigua',
    description:
      'Restauración de una cómoda de los años 40: limpieza, encolado y barniz a muñequilla.',
    category: 'Restauración',
    published_at: '2026-11-27T10:00:00Z',
    updated_at: '2026-11-27T10:00:00Z',
    images: [img('roble-3.jpg', 'Cómoda restaurada (imagen de demostración)')],
  },
  {
    id: 'c0000000-0000-4000-8000-000000000004',
    business_id: businesses[1]!.id,
    title: 'Mesa de comedor de nogal',
    slug: 'mesa-de-comedor-de-nogal',
    description: 'Mesa de 2,40 m en nogal macizo con patas en forma de V y acabado al aceite.',
    category: 'Mobiliario',
    published_at: '2026-11-16T10:00:00Z',
    updated_at: '2026-11-16T10:00:00Z',
    images: [
      img('roble-1.jpg', 'Mesa de nogal con patas en V (imagen de demostración)'),
      img('roble-2.jpg', 'Veta del nogal al aceite (imagen de demostración)', true),
    ],
  },
];

function toPublic(b: PublicBusinessRow): PublicBusiness {
  return {
    ...b,
    logo: b.logo_url ? `/${b.logo_url}` : null,
    cover: b.cover_url
      ? { url: `/${b.cover_url}`, width: 2400, height: 1000, alt: `Portada de ${b.name}` }
      : null,
    background: pageBackground(b, (p) => `/${p}`),
  };
}

export const fixturesRepository: Repository = {
  async searchBusinesses(f) {
    const terms = normalizeText(f.q).split(/\s+/).filter(Boolean);
    const matches = businesses.filter((b) => {
      const hay = normalizeText([b.name, b.tagline, b.sector, b.city, b.description].join(' '));
      return (
        terms.every((t) => hay.includes(t)) &&
        (!f.sector || normalizeText(b.sector) === normalizeText(f.sector)) &&
        (!f.city || normalizeText(b.city) === normalizeText(f.city))
      );
    });
    const start = (f.page - 1) * PAGE_SIZE;
    return {
      items: matches.slice(start, start + PAGE_SIZE).map((b) => {
        const p = toPublic(b);
        return {
          id: b.id,
          name: b.name,
          slug: b.slug,
          tagline: b.tagline,
          sector: b.sector,
          city: b.city,
          isDemo: b.is_demo,
          logo: p.logo,
          cover: p.cover,
        };
      }),
      total: matches.length,
      page: f.page,
      pageSize: PAGE_SIZE,
    };
  },
  async facets() {
    return {
      sectors: [...new Set(businesses.map((b) => b.sector!))],
      cities: [...new Set(businesses.map((b) => b.city!))],
    };
  },
  async getBusiness(slug) {
    const b = businesses.find((x) => x.slug === slug);
    return b ? toPublic(b) : null;
  },
  async listWorks(businessId) {
    return works.filter((w) => w.business_id === businessId);
  },
  async getWork(businessId, workSlug) {
    return works.find((w) => w.business_id === businessId && w.slug === workSlug) ?? null;
  },
  async sitemap() {
    return businesses.map((b) => ({
      slug: b.slug,
      isDemo: b.is_demo,
      updatedAt: b.created_at,
      works: works
        .filter((w) => w.business_id === b.id)
        .map((w) => ({ slug: w.slug, updatedAt: w.updated_at })),
    }));
  },
};
