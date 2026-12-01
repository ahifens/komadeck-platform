import { ogSize, renderOg } from '@/lib/og';

export const alt = 'KomaDeck: encuentra profesionales y mira su trabajo';
export const size = ogSize;
export const contentType = 'image/png';

export default function Image() {
  return renderOg({
    title: 'Encuentra profesionales y mira su trabajo',
    subtitle: 'Trabajos reales, contacto directo.',
  });
}
