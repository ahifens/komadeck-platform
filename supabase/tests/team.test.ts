import { beforeAll, describe, expect, it } from 'vitest';
import { as, createTestDb, IDS, type Db } from './db';

let db: Db;
const owner = {
  role: 'authenticated',
  sub: IDS.lumenOwner,
  email: 'lumen@demo.komadeck.app',
} as const;
const employee = {
  role: 'authenticated',
  sub: IDS.lumenEmployee,
  email: 'equipo@demo.komadeck.app',
} as const;
const robleOwner = {
  role: 'authenticated',
  sub: IDS.robleOwner,
  email: 'roble@demo.komadeck.app',
} as const;
const NEW_USER = 'e0000000-0000-4000-8000-0000000000b1';
const newcomer = {
  role: 'authenticated',
  sub: NEW_USER,
  email: 'invitado@demo.komadeck.app',
  fullName: 'Iván Nuevo',
} as const;
const fail = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: Error) => e.message,
  );

beforeAll(async () => {
  db = await createTestDb();
  await db.query(`insert into auth.users (id, email) values ($1, 'invitado@demo.komadeck.app')`, [
    NEW_USER,
  ]);
});

describe('miembros del equipo', () => {
  it('el seed deja a cada dueño como "owner" y a la empleada en Lumen', async () => {
    const r = await db.query<{ email: string; role: string }>(
      `select email, role from public.business_members order by email`,
    );
    expect(r.rows).toEqual([
      { email: 'equipo@demo.komadeck.app', role: 'member' },
      { email: 'lumen@demo.komadeck.app', role: 'owner' },
      { email: 'roble@demo.komadeck.app', role: 'owner' },
    ]);
  });

  it('la empleada ve y trabaja con los datos de su empresa, no con los de otra', async () => {
    await as(db, employee, async (q) => {
      expect((await q(`select id from public.businesses`)).rows).toEqual([{ id: IDS.lumen }]);
      expect((await q(`select 1 from public.clients`)).rows).toHaveLength(2);
      expect(
        (await q(`select 1 from public.works where business_id = $1`, [IDS.lumen])).rows,
      ).toHaveLength(3);
      await q(
        `insert into public.works (business_id, title, slug) values ($1, 'Trabajo de Nora', 'trabajo-de-nora')`,
        [IDS.lumen],
      );
      await q(
        `insert into public.messages (conversation_id, author, body) values ($1, 'business', 'Hola, soy Nora')`,
        [IDS.lumenEmailConversation],
      );
      expect(
        (await q(`select 1 from public.clients where business_id = $1`, [IDS.roble])).rows,
      ).toHaveLength(0);
      await q(`insert into storage.objects (bucket_id, name) values ('works', $1)`, [
        `${IDS.lumen}/w/foto.jpg`,
      ]);
    });
  });

  it('un empleado no edita el negocio, ni el logo, ni invita', async () => {
    await as(db, employee, async (q) => {
      const r = await q(`update public.businesses set name = 'Hackeado' where id = $1`, [
        IDS.lumen,
      ]);
      expect(r.affectedRows).toBe(0);
    });
    expect(
      await fail(
        as(db, employee, (q) =>
          q(`insert into storage.objects (bucket_id, name) values ('logos', $1)`, [
            `${IDS.lumen}/logo.jpg`,
          ]),
        ),
      ),
    ).toMatch(/row-level security/);
    expect(
      await fail(
        as(db, employee, (q) => q(`select public.invite_member('x@example.com', 'member')`)),
      ),
    ).toMatch(/dueño o un administrador/);
    expect(
      await fail(as(db, employee, (q) => q(`select public.remove_member($1)`, [IDS.lumenOwner]))),
    ).toMatch(/dueño/);
  });

  it('un empleado no puede crear otro negocio mientras esté en un equipo', async () => {
    expect(
      await fail(
        as(db, employee, (q) =>
          q(
            `insert into public.businesses (owner_id, name, slug) values ($1, 'Mío', 'mi-negocio-nora')`,
            [IDS.lumenEmployee],
          ),
        ),
      ),
    ).toMatch(/otra empresa/);
  });
});

describe('invitaciones', () => {
  it('solo el dueño invita administradores; no se invita a quien ya está', async () => {
    await as(db, owner, async (q) => {
      const r = await q<{ email: string; role: string }>(
        `select email, role from public.invite_member(' Nuevo@Example.com ', 'admin')`,
      );
      expect(r.rows[0]).toEqual({ email: 'nuevo@example.com', role: 'admin' });
      expect(
        await fail(q(`select public.invite_member('equipo@demo.komadeck.app', 'member')`)),
      ).toMatch(/ya está en tu equipo/);
    });
    expect(
      await fail(as(db, owner, (q) => q(`select public.invite_member('a@b.com', 'owner')`))),
    ).toMatch(/dueño/);
  });

  it('el invitado ve la invitación con su email y la acepta', async () => {
    await as(db, newcomer, async (q) => {
      const inv = await q<{ id: string; business_name: string; invited_by_name: string }>(
        `select * from public.my_invitations()`,
      );
      expect(inv.rows).toHaveLength(1);
      expect(inv.rows[0]).toMatchObject({ business_name: 'Estudio Lumen (demo)' });
      const b = await q<{ accept_invitation: string }>(`select public.accept_invitation($1)`, [
        inv.rows[0]!.id,
      ]);
      expect(b.rows[0]?.accept_invitation).toBe(IDS.lumen);
      expect((await q(`select id from public.businesses`)).rows).toEqual([{ id: IDS.lumen }]);
      const me = await q<{ full_name: string; role: string }>(
        `select full_name, role from public.business_members where user_id = $1`,
        [NEW_USER],
      );
      expect(me.rows[0]).toEqual({ full_name: 'Iván Nuevo', role: 'member' });
    });
  });

  it('nadie acepta una invitación de otro email, caducada o si ya tiene empresa', async () => {
    const { rows } = await db.query<{ id: string }>(
      `select id from public.business_invitations where email = 'invitado@demo.komadeck.app'`,
    );
    const id = rows[0]!.id;
    expect(
      await fail(
        as(db, { ...newcomer, email: 'otro@example.com' }, (q) =>
          q(`select public.accept_invitation($1)`, [id]),
        ),
      ),
    ).toMatch(/otro email/);
    expect(
      await fail(
        as(db, { ...robleOwner, email: 'invitado@demo.komadeck.app' }, (q) =>
          q(`select public.accept_invitation($1)`, [id]),
        ),
      ),
    ).toMatch(/Ya perteneces/);
    await db.query(
      `update public.business_invitations set expires_at = now() - interval '1 day' where id = $1`,
      [id],
    );
    expect(
      await fail(as(db, newcomer, (q) => q(`select public.accept_invitation($1)`, [id]))),
    ).toMatch(/caducado/);
    await db.query(
      `update public.business_invitations set expires_at = now() + interval '14 days' where id = $1`,
      [id],
    );
  });

  it('otro negocio no ve las invitaciones ni el equipo de Lumen', async () => {
    await as(db, robleOwner, async (q) => {
      expect((await q(`select 1 from public.business_invitations`)).rows).toHaveLength(0);
      expect(
        (await q<{ email: string }>(`select email from public.business_members`)).rows,
      ).toEqual([{ email: 'roble@demo.komadeck.app' }]);
    });
  });
});

describe('gestionar el equipo', () => {
  it('el dueño cambia roles y quita miembros; nadie quita al dueño', async () => {
    await as(db, owner, async (q) => {
      await q(`select public.set_member_role($1, 'admin')`, [IDS.lumenEmployee]);
      expect(
        (
          await q<{ role: string }>(`select role from public.business_members where user_id = $1`, [
            IDS.lumenEmployee,
          ])
        ).rows[0]?.role,
      ).toBe('admin');
      await q(`select public.remove_member($1)`, [IDS.lumenEmployee]);
      expect(
        (await q(`select 1 from public.business_members where user_id = $1`, [IDS.lumenEmployee]))
          .rows,
      ).toHaveLength(0);
    });
    await db.query(`update public.business_members set role = 'admin' where user_id = $1`, [
      IDS.lumenEmployee,
    ]);
    expect(
      await fail(as(db, employee, (q) => q(`select public.remove_member($1)`, [IDS.lumenOwner]))),
    ).toMatch(/dueño/);
    expect(
      await fail(
        as(db, employee, (q) => q(`select public.set_member_role($1, 'member')`, [IDS.lumenOwner])),
      ),
    ).toMatch(/Solo el dueño/);
    await db.query(`update public.business_members set role = 'member' where user_id = $1`, [
      IDS.lumenEmployee,
    ]);
  });

  it('un administrador edita el negocio y quita empleados, pero no a otros administradores', async () => {
    await db.query(`update public.business_members set role = 'admin' where user_id = $1`, [
      IDS.lumenEmployee,
    ]);
    await db.query(
      `insert into auth.users (id, email) values ('e0000000-0000-4000-8000-0000000000b2', 'x@x.com')`,
    );
    await db.query(
      `insert into public.business_members (business_id, user_id, role, email) values ($1, 'e0000000-0000-4000-8000-0000000000b2', 'admin', 'x@x.com')`,
      [IDS.lumen],
    );
    await as(db, employee, async (q) => {
      expect(
        (await q(`update public.businesses set tagline = 'Nuevo lema' where id = $1`, [IDS.lumen]))
          .affectedRows,
      ).toBe(1);
      expect(
        await fail(q(`select public.remove_member('e0000000-0000-4000-8000-0000000000b2')`)),
      ).toMatch(/permiso/);
    });
    await db.query(`update public.business_members set role = 'member' where user_id = $1`, [
      IDS.lumenEmployee,
    ]);
  });

  it('un empleado puede salir; el dueño no', async () => {
    await as(db, employee, async (q) => {
      await q(`select public.leave_business()`);
      expect((await q(`select 1 from public.businesses`)).rows).toHaveLength(0);
    });
    expect(await fail(as(db, owner, (q) => q(`select public.leave_business()`)))).toMatch(
      /dueño no puede salir/,
    );
  });

  it('los avisos push llegan a los móviles de todo el equipo', async () => {
    await as(db, employee, async (q) => {
      await q(`select public.register_push_token('ExponentPushToken[nora]', 'android')`);
      const r = await q<{ business_id: string }>(
        `select business_id from public.push_tokens where token = 'ExponentPushToken[nora]'`,
      );
      expect(r.rows[0]?.business_id).toBe(IDS.lumen);
    });
  });
});

describe('tarifa por miembros', () => {
  type Usage = {
    members: number;
    included_members: number;
    extra_members: number;
    extra_total_cents: number;
    pending_invitations: number;
  };
  const usage = (actor: { role: 'authenticated'; sub: string; email: string }) =>
    as(db, actor, (q) => q<Usage>(`select * from public.team_usage()`)).then((r) => r.rows[0]!);

  it('hasta 5 miembros no hay coste extra', async () => {
    const u = await usage(owner);
    // Dueño + Nora + el administrador de prueba del bloque anterior.
    expect(u).toMatchObject({
      members: 3,
      included_members: 5,
      extra_members: 0,
      extra_total_cents: 0,
    });
    expect(u.pending_invitations).toBeGreaterThanOrEqual(1);
  });

  it('a partir del sexto, 2 € al mes por miembro', async () => {
    for (let i = 0; i < 5; i++) {
      const id = `e0000000-0000-4000-8000-0000000001${i}0`;
      await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `m${i}@x.com`]);
      await db.query(
        `insert into public.business_members (business_id, user_id, email) values ($1, $2, $3)`,
        [IDS.lumen, id, `m${i}@x.com`],
      );
    }
    const u = await usage(owner);
    expect(u).toMatchObject({
      members: 8,
      extra_members: 3,
      extra_total_cents: 600,
      base_plan_cents: 1500,
      total_cents: 2100,
    });
    // Roble no paga nada por el equipo de Lumen.
    expect(await usage(robleOwner)).toMatchObject({ members: 1, extra_members: 0 });
  });

  it('nadie puede cambiar la tarifa desde la app', async () => {
    await as(db, owner, async (q) => {
      expect((await q(`update public.pricing set extra_member_cents = 0`)).affectedRows).toBe(0);
      expect(
        (await q<{ included_members: number }>(`select included_members from public.pricing`))
          .rows[0]?.included_members,
      ).toBe(5);
    });
  });
});
