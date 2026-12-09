import { beforeAll, describe, expect, it } from 'vitest';
import { as, createTestDb, IDS, type Db } from './db';

let db: Db;
const owner = { role: 'authenticated', sub: IDS.lumenOwner } as const;
const employee = { role: 'authenticated', sub: IDS.lumenEmployee } as const;
beforeAll(async () => {
  db = await createTestDb();
});

const fail = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: Error) => e.message,
  );

describe('expulsar a un miembro', () => {
  it('exige la verificación en dos pasos', async () => {
    const msg = await fail(
      as(db, { ...owner, aal: 'aal1' }, (q) =>
        q(`select public.remove_member($1)`, [IDS.lumenEmployee]),
      ),
    );
    expect(msg).toMatch(/verificación en dos pasos/);
    for (const sql of [
      `select public.set_member_role('${IDS.lumenEmployee}', 'admin')`,
      `select public.invite_member('nuevo@example.com', 'member')`,
    ]) {
      expect(await fail(as(db, { ...owner, aal: 'aal1' }, (q) => q(sql))), sql).toMatch(
        /verificación en dos pasos/,
      );
    }
  });

  it('libera sus plazos pendientes, conserva los hechos y le quita el acceso', async () => {
    await as(db, owner, async (q) => {
      const before = await q<{ n: number }>(
        `select count(*)::int as n from public.deadlines where assignee_id = $1 and not done`,
        [IDS.lumenEmployee],
      );
      const r = await q<{ freed: number }>(`select public.remove_member($1) as freed`, [
        IDS.lumenEmployee,
      ]);
      expect(r.rows[0]?.freed).toBe(before.rows[0]?.n);
      expect(r.rows[0]?.freed).toBeGreaterThan(0);
      const left = await q(`select 1 from public.deadlines where assignee_id = $1 and not done`, [
        IDS.lumenEmployee,
      ]);
      expect(left.rows).toHaveLength(0);
      const done = await q(`select 1 from public.deadlines where assignee_id = $1 and done`, [
        IDS.lumenEmployee,
      ]);
      expect(done.rows.length).toBeGreaterThan(0);
    });
  });

  it('la persona expulsada ya no ve nada del estudio', async () => {
    await db.query(`delete from public.business_members where user_id = $1`, [IDS.lumenEmployee]);
    await as(db, employee, async (q) => {
      for (const table of ['businesses', 'clients', 'deadlines', 'business_members']) {
        expect((await q(`select 1 from public.${table}`)).rows, table).toHaveLength(0);
      }
    });
  });
});
