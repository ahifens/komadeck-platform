import type { Metadata } from 'next';
import { env } from './env';

export const SITE_NAME = 'KomaDeck';
export const SITE_DESCRIPTION =
  'Encuentra profesionales y pequeños negocios cerca de ti, mira sus trabajos y contacta con ellos directamente.';

export function truncate(text: string | null | undefined, max = 160): string {
  const t = (text ?? '').replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

export function canonical(path: string): Metadata['alternates'] {
  return { canonical: `${env.siteUrl}${path}` };
}
