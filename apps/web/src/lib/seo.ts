import type { Metadata } from 'next';
import { env } from './env';

export const SITE_NAME = 'KomaDeck';
export const SITE_DESCRIPTION =
  'Encuentra ilustradores y artesanos cerca de ti, mira sus obras y encárgales la tuya directamente.';

export function truncate(text: string | null | undefined, max = 160): string {
  const t = (text ?? '').replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

export function canonical(path: string): Metadata['alternates'] {
  return { canonical: `${env.siteUrl}${path}` };
}
