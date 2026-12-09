import { ogSize, renderOg } from '@/lib/og';

export const alt = 'KomaDeck: encuentra ilustradores y artesanos y mira su obra';
export const size = ogSize;
export const contentType = 'image/png';

export default function Image() {
  return renderOg({
    title: 'Encuentra ilustradores y artesanos',
    subtitle: 'Trabajos reales, contacto directo.',
  });
}
