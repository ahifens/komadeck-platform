import { getBusiness } from '@/lib/data';
import { ogSize, renderOg } from '@/lib/og';

export const alt = 'Página del profesional en KomaDeck';
export const size = ogSize;
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const b = await getBusiness(slug);
  if (!b) return renderOg({ title: 'KomaDeck' });
  return renderOg({
    eyebrow: [b.sector, b.city].filter(Boolean).join(' · ') || undefined,
    title: b.name,
    subtitle: b.tagline ?? 'Mira sus trabajos y contacta directamente.',
  });
}
