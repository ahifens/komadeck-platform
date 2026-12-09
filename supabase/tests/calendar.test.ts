import { beforeAll, describe, expect, it } from 'vitest';
import { as, createTestDb, IDS, type Db } from './db';

let db: Db;
const owner = { role: 'authenticated', sub: IDS.lumenOwner } as const;
const employee = { role: 'authenticated', sub: IDS.lumenEmployee } as const;
const roble = { role: 'authenticated', sub: IDS.robleOwner } as const;
beforeAll(async () => {
  db = await createTestDb();
});

const fail = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: Error) => e.message,
  );

describe('calendario: colores del equipo', () => {
  it('cada miembro del estudio tiene un color distinto', async () => {
    await as(db, owner, async (q) => {
      const r = await q<{ user_id: string; color: string }>(
        `select user_id, color from public.business_members where business_id = $1`,
        [IDS.lumen],
      );
      const colors = r.rows.map((m) => m.color);
      expect(colors).toHaveLength(2);
      expect(new Set(colors).size).toBe(2);
    });
  });

  it('a quien entra se le da un color libre', async () => {
    await db.query(
      `insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000ff', 'x@example.com')`,
    );
    const r = await db.query<{ color: string }>(
      `insert into public.business_members (business_id, user_id, role)
       values ($1, '00000000-0000-4000-8000-0000000000ff', 'member') returning color`,
      [IDS.roble],
    );
    expect(r.rows[0]?.color).toBe('naranja');
  });

  it('cada uno cambia su color; solo los responsables el de otros', async () => {
    await as(db, employee, async (q) => {
      await q(`select public.set_member_color($1, 'verde')`, [IDS.lumenEmployee]);
      const r = await q<{ color: string }>(
        `select color from public.business_members where user_id = $1`,
        [IDS.lumenEmployee],
      );
      expect(r.rows[0]?.color).toBe('verde');
    });
    const msg = await fail(
      as(db, employee, (q) => q(`select public.set_member_color($1, 'azul')`, [IDS.lumenOwner])),
    );
    expect(msg).toMatch(/Solo el dueño o un administrador/);
    await as(db, owner, (q) =>
      q(`select public.set_member_color($1, 'cian')`, [IDS.lumenEmployee]),
    );
    const outsider = await fail(
      as(db, roble, (q) => q(`select public.set_member_color($1, 'azul')`, [IDS.lumenEmployee])),
    );
    expect(outsider).toMatch(/no está en tu equipo/);
  });
});

describe('calendario: plazos', () => {
  it('todo el equipo ve y crea plazos de su estudio', async () => {
    await as(db, employee, async (q) => {
      const r = await q(`select id from public.deadlines where business_id = $1`, [IDS.lumen]);
      expect(r.rows.length).toBeGreaterThanOrEqual(5);
      await q(
        `insert into public.deadlines (business_id, title, due_date, assignee_id)
         values ($1, 'Barnizar la mesa', current_date + 1, $2)`,
        [IDS.lumen, IDS.lumenOwner],
      );
    });
  });

  it('otro negocio no ve ni crea plazos ajenos', async () => {
    await as(db, roble, async (q) => {
      const r = await q(`select id from public.deadlines where business_id = $1`, [IDS.lumen]);
      expect(r.rows).toHaveLength(0);
    });
    const msg = await fail(
      as(db, roble, (q) =>
        q(
          `insert into public.deadlines (business_id, title, due_date) values ($1, 'Intruso', current_date)`,
          [IDS.lumen],
        ),
      ),
    );
    expect(msg).toMatch(/row-level security/);
  });

  it('no se puede asignar a alguien de otro estudio ni a un cliente ajeno', async () => {
    const who = await fail(
      as(db, owner, (q) =>
        q(
          `insert into public.deadlines (business_id, title, due_date, assignee_id)
           values ($1, 'Plazo', current_date, $2)`,
          [IDS.lumen, IDS.robleOwner],
        ),
      ),
    );
    expect(who).toMatch(/no es de tu equipo/);
    const client = await fail(
      as(db, roble, (q) =>
        q(
          `insert into public.deadlines (business_id, title, due_date, client_id)
           values ($1, 'Plazo', current_date, $2)`,
          [IDS.roble, IDS.lumenClientMarta],
        ),
      ),
    );
    expect(client).toMatch(/mismo negocio/);
  });
});
