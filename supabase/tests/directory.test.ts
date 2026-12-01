import { beforeAll, describe, expect, it } from 'vitest';
import { as, createTestDb, IDS, type Db } from './db';

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

type Row = { slug: string; total_count: string | number };
const search = (args: unknown[]) =>
  as(db, { role: 'anon' }, (q) =>
    q<Row>(`select slug, total_count from public.search_businesses($1, $2, $3, $4, $5)`, args),
  );

describe('search_businesses', () => {
  it('lista todos los negocios publicados sin filtros', async () => {
    const r = await search([null, null, null, 24, 0]);
    expect(r.rows.map((x) => x.slug).sort()).toEqual(['estudio-lumen-demo', 'taller-roble-demo']);
    expect(Number(r.rows[0]!.total_count)).toBe(2);
  });

  it('ignora mayúsculas y tildes y exige todas las palabras', async () => {
    expect(
      (await search(['CARPINTERIA bilbao', null, null, 24, 0])).rows.map((x) => x.slug),
    ).toEqual(['taller-roble-demo']);
    expect((await search(['valéncia', null, null, 24, 0])).rows.map((x) => x.slug)).toEqual([
      'estudio-lumen-demo',
    ]);
    expect((await search(['carpinteria valencia', null, null, 24, 0])).rows).toHaveLength(0);
  });

  it('filtra por sector y ciudad y pagina', async () => {
    expect((await search([null, 'interiorismo', null, 24, 0])).rows.map((x) => x.slug)).toEqual([
      'estudio-lumen-demo',
    ]);
    expect((await search([null, null, 'Bilbao', 24, 0])).rows.map((x) => x.slug)).toEqual([
      'taller-roble-demo',
    ]);
    const page2 = await search([null, null, null, 1, 1]);
    expect(page2.rows).toHaveLength(1);
    expect(Number(page2.rows[0]!.total_count)).toBe(2);
  });

  it('no devuelve negocios no publicados', async () => {
    await db.query(`update public.businesses set published = false where id = $1`, [IDS.roble]);
    expect((await search(['bilbao', null, null, 24, 0])).rows).toHaveLength(0);
    await db.query(`update public.businesses set published = true where id = $1`, [IDS.roble]);
  });

  it('el texto de búsqueda no permite inyectar SQL', async () => {
    expect((await search(["'; drop table businesses; --", null, null, 24, 0])).rows).toHaveLength(
      0,
    );
    expect((await db.query(`select count(*)::int as n from public.businesses`)).rows[0]).toEqual({
      n: 2,
    });
  });

  it('facetas de sector y ciudad', async () => {
    const r = await as(db, { role: 'anon' }, (q) =>
      q<{ kind: string; value: string }>(`select kind, value from public.directory_facets()`),
    );
    expect(r.rows).toEqual(
      expect.arrayContaining(
        [
          { kind: 'sector', value: 'Carpintería', total: expect.anything() },
          { kind: 'city', value: 'Valencia', total: expect.anything() },
        ].map(({ kind, value }) => ({ kind, value })),
      ),
    );
  });
});
