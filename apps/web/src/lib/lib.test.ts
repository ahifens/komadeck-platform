import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { palette } from '@komadeck/shared/tokens';
import { decideRevalidation } from './revalidate';
import { directoryHref, parseDirectoryParams } from './search-params';
import { truncate } from './seo';
import { normalizeText } from './normalize';
import { fixturesRepository } from './fixtures';

describe('parámetros del directorio', () => {
  it('sanea valores y la página', () => {
    expect(
      parseDirectoryParams({ q: '  cocina\u0000 ', sector: ['Carpintería', 'x'], pagina: '-3' }),
    ).toEqual({
      q: 'cocina',
      sector: 'Carpintería',
      city: undefined,
      page: 1,
    });
    expect(parseDirectoryParams({ pagina: '2' }).page).toBe(2);
    expect(parseDirectoryParams({ q: 'x'.repeat(500) }).q).toHaveLength(80);
  });
  it('construye URLs conservando filtros', () => {
    expect(directoryHref({ q: 'mesa nogal', city: 'Bilbao', page: 2 })).toBe(
      '/?q=mesa+nogal&ciudad=Bilbao&pagina=2#profesionales',
    );
    expect(directoryHref({ page: 1 })).toBe('/#profesionales');
  });
});

describe('SEO', () => {
  it('trunca descripciones por palabras', () => {
    expect(truncate('uno dos tres cuatro', 12)).toBe('uno dos…');
    expect(truncate('  corto  ')).toBe('corto');
  });
});

describe('normalizeText', () => {
  it('quita tildes como la función SQL', () => {
    expect(normalizeText('Carpintería VALÈNCIA Ñandú')).toBe('carpinteria valencia nandu');
  });
});

describe('fixtures', () => {
  it('buscan como el directorio real', async () => {
    const r = await fixturesRepository.searchBusinesses({ q: 'carpinteria', page: 1 });
    expect(r.items.map((b) => b.slug)).toEqual(['taller-roble-demo']);
    expect((await fixturesRepository.searchBusinesses({ city: 'valencia', page: 1 })).total).toBe(
      1,
    );
  });
});

describe('tokens de marca en CSS', () => {
  it('globals.css usa los mismos colores que packages/shared', () => {
    const css = readFileSync(join(__dirname, '../app/globals.css'), 'utf8').toLowerCase();
    const expected: Record<string, string> = {
      'koma-pink': palette.pink,
      'koma-orange': palette.orange,
      'koma-cyan': palette.cyan,
      'koma-ink': palette.ink,
      'koma-black': palette.black,
      'koma-off': palette.off,
      'koma-line': palette.line,
      'koma-pink-text': palette.pinkText,
      'koma-ink-muted': palette.inkMuted,
    };
    for (const [name, hex] of Object.entries(expected)) {
      expect(css, name).toContain(`--color-${name}: ${hex.toLowerCase()};`);
    }
  });
});

describe('revalidación', () => {
  const deps = {
    secret: 'super-secreto',
    slugForToken: vi.fn(async (t: string) => (t === 'token-ok' ? 'mi-negocio' : null)),
  };
  const h = (init: Record<string, string>) => new Headers(init);

  it('con token de sesión revalida solo el negocio del usuario', async () => {
    const r = await decideRevalidation(
      h({ authorization: 'Bearer token-ok' }),
      { tags: ['business:otro'] },
      deps,
    );
    expect(r).toEqual({ status: 200, tags: ['business:mi-negocio', 'directory', 'sitemap'] });
  });
  it('incluye la dirección anterior si ha cambiado', async () => {
    const r = await decideRevalidation(
      h({ authorization: 'Bearer token-ok' }),
      { previousSlug: 'viejo' },
      deps,
    );
    expect(r.status === 200 && r.tags).toContain('business:viejo');
  });
  it('rechaza tokens no válidos o ausentes', async () => {
    expect((await decideRevalidation(h({ authorization: 'Bearer malo' }), {}, deps)).status).toBe(
      401,
    );
    expect((await decideRevalidation(h({}), {}, deps)).status).toBe(401);
  });
  it('con secreto acepta solo etiquetas válidas', async () => {
    expect(
      await decideRevalidation(
        h({ 'x-revalidate-secret': 'super-secreto' }),
        { tags: ['directory'] },
        deps,
      ),
    ).toEqual({ status: 200, tags: ['directory'] });
    expect(
      (
        await decideRevalidation(
          h({ 'x-revalidate-secret': 'super-secreto' }),
          { tags: ['../hack'] },
          deps,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await decideRevalidation(
          h({ 'x-revalidate-secret': 'otro' }),
          { tags: ['directory'] },
          deps,
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await decideRevalidation(
          h({ 'x-revalidate-secret': 'x' }),
          { tags: ['directory'] },
          { ...deps, secret: undefined },
        )
      ).status,
    ).toBe(401);
  });
});
