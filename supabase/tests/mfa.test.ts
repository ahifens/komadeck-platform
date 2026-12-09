import { beforeAll, describe, expect, it } from 'vitest';
import { as, createTestDb, IDS, type Db } from './db';

let db: Db;
const ownerAal1 = { role: 'authenticated', sub: IDS.lumenOwner, aal: 'aal1' } as const;
const ownerAal2 = { role: 'authenticated', sub: IDS.lumenOwner, aal: 'aal2' } as const;
beforeAll(async () => {
  db = await createTestDb();
});

const fail = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: Error) => e.message,
  );

describe('verificación en dos pasos obligatoria', () => {
  it('sin el segundo paso no se ven los datos del negocio', async () => {
    await as(db, ownerAal1, async (q) => {
      for (const table of [
        'businesses',
        'clients',
        'conversations',
        'deadlines',
        'business_members',
      ]) {
        expect((await q(`select 1 from public.${table}`)).rows, table).toHaveLength(0);
      }
    });
    await as(db, ownerAal2, async (q) => {
      expect((await q(`select 1 from public.clients`)).rows.length).toBeGreaterThan(0);
    });
  });

  it('sin el segundo paso no se puede escribir ni crear un negocio', async () => {
    const insert = await fail(
      as(db, ownerAal1, (q) =>
        q(
          `insert into public.deadlines (business_id, title, due_date) values ($1, 'Plazo', current_date)`,
          [IDS.lumen],
        ),
      ),
    );
    expect(insert).toMatch(/row-level security/);
    const update = await as(db, ownerAal1, (q) =>
      q(`update public.businesses set tagline = 'x' where id = $1 returning id`, [IDS.lumen]),
    );
    expect(update.rows).toHaveLength(0);
  });

  it('las funciones del equipo piden el segundo paso', async () => {
    for (const sql of [
      `select * from public.team_usage()`,
      `select * from public.my_invitations()`,
      `select public.leave_business()`,
    ]) {
      const msg = await fail(as(db, ownerAal1, (q) => q(sql)));
      expect(msg, sql).toMatch(/verificación en dos pasos/);
    }
    const ok = await as(db, ownerAal2, (q) => q(`select * from public.team_usage()`));
    expect(ok.rows).toHaveLength(1);
    const color = await fail(
      as(db, ownerAal1, (q) => q(`select public.set_member_color($1, 'azul')`, [IDS.lumenOwner])),
    );
    expect(color).toMatch(/no está en tu equipo/);
  });

  it('el visitante anónimo del chat sigue funcionando sin segundo paso', async () => {
    const r = await as(db, { role: 'authenticated', sub: IDS.lumenOwner, isAnonymous: true }, (q) =>
      q(`select public.mfa_ok() as ok`),
    );
    expect(r.rows[0]).toEqual({ ok: true });
  });
});
