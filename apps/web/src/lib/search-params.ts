import type { DirectoryFilters } from './types';

const clean = (v: unknown, max = 80) => {
  const s = Array.isArray(v) ? v[0] : v;
  if (typeof s !== 'string') return undefined;
  const t = s
    // eslint-disable-next-line no-control-regex -- quitamos caracteres de control a propósito
    .replace(/[\u0000-\u001f]/g, '')
    .trim()
    .slice(0, max);
  return t || undefined;
};

/** Lee y sanea los filtros del directorio desde la URL. */
export function parseDirectoryParams(
  sp: Record<string, string | string[] | undefined>,
): DirectoryFilters {
  const page = Number.parseInt(clean(sp.pagina, 4) ?? '1', 10);
  return {
    q: clean(sp.q),
    sector: clean(sp.sector, 60),
    city: clean(sp.ciudad, 80),
    page: Number.isFinite(page) && page > 0 && page < 1000 ? page : 1,
  };
}

/** Construye la URL del directorio conservando los filtros. */
export function directoryHref(f: Partial<DirectoryFilters>): string {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.sector) p.set('sector', f.sector);
  if (f.city) p.set('ciudad', f.city);
  if (f.page && f.page > 1) p.set('pagina', String(f.page));
  const s = p.toString();
  return s ? `/?${s}#profesionales` : '/#profesionales';
}
