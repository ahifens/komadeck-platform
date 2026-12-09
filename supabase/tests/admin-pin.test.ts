import { beforeEach, describe, expect, it } from 'vitest';
import { as, createTestDb, IDS, type Db } from './db';

let db: Db;
const owner = { role: 'authenticated', sub: IDS.lumenOwner } as const;
const employee = { role: 'authenticated', sub: IDS.lumenEmployee } as const;
// Se necesita el propio PIN de la base de datos en cada test (sin desbloqueos previos).
beforeEach(async () => {
  db = await createTestDb();
  await db.query(`delete from public.admin_pins`);
});

const fail = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: Error) => e.message,
  );
type Res = { ok: boolean; message: string; unlocked_until: string | null };
const rpc = (sql: string, params: unknown[] = []) =>
  as(db, owner, async (q) => (await q<Res>(sql, params)).rows[0]!);

describe('panel de administración con PIN', () => {
  it('sin desbloquear no se cambia el negocio ni se gestiona el equipo', async () => {
    const msgs = await Promise.all([
      fail(
        as(db, owner, (q) =>
          q(`update public.businesses set tagline = 'x' where id = $1`, [IDS.lumen]),
        ),
      ),
      fail(as(db, owner, (q) => q(`select public.remove_member($1)`, [IDS.lumenEmployee]))),
      fail(as(db, owner, (q) => q(`select public.invite_member('a@example.com', 'member')`))),
      fail(
        as(db, owner, (q) => q(`select public.set_member_role($1, 'admin')`, [IDS.lumenEmployee])),
      ),
      fail(
        as(db, owner, (q) => q(`select public.set_member_color($1, 'azul')`, [IDS.lumenEmployee])),
      ),
      fail(
        as(db, owner, (q) =>
          q(`insert into storage.objects (bucket_id, name, owner) values ('logos', $1, $2)`, [
            `${IDS.lumen}/logo-x.jpg`,
            IDS.lumenOwner,
          ]),
        ),
      ),
    ]);
    for (const m of msgs.slice(0, 5)) expect(m).toMatch(/Desbloquea el panel/);
    expect(msgs[5]).toMatch(/row-level security/);
  });

  it('los avisos y el color propio no necesitan PIN', async () => {
    await as(db, owner, async (q) => {
      const r = await q(
        `update public.businesses set notification_settings = '{"messages":false,"new_clients":true,"social":true}' where id = $1`,
        [IDS.lumen],
      );
      expect(r.affectedRows).toBe(1);
      await q(`select public.set_member_color($1, 'azul')`, [IDS.lumenOwner]);
    });
  });

  it('crea el PIN, rechaza los fáciles y desbloquea 10 minutos', async () => {
    expect((await rpc(`select * from public.set_admin_pin('111111')`)).message).toMatch(/fácil/);
    expect((await rpc(`select * from public.set_admin_pin('123456')`)).message).toMatch(/fácil/);
    expect((await rpc(`select * from public.set_admin_pin('121212')`)).message).toMatch(/fácil/);
    expect((await rpc(`select * from public.set_admin_pin('12a456')`)).message).toMatch(
      /6 números/,
    );
    await as(db, owner, async (q) => {
      const set = (await q<Res>(`select * from public.set_admin_pin('730194')`)).rows[0]!;
      expect(set.ok).toBe(true);
      // Mismo transacción: ya desbloqueado, puede cambiar el negocio.
      const r = await q(`update public.businesses set tagline = 'Nuevo' where id = $1`, [
        IDS.lumen,
      ]);
      expect(r.affectedRows).toBe(1);
      // Nadie puede leer los PIN (ni su hash) desde la app.
      expect((await q(`select pin_hash from public.admin_pins`)).rows).toHaveLength(0);
    });
  });

  it('5 intentos fallidos bloquean 15 minutos', async () => {
    await db.query(
      `insert into public.admin_pins (user_id, pin_hash) values ($1, extensions.crypt('730194', extensions.gen_salt('bf', 4)))`,
      [IDS.lumenOwner],
    );
    // Los intentos se guardan aunque la respuesta sea "incorrecto" (no se revierte).
    for (let i = 1; i <= 4; i++) {
      await db.query(`select set_config('request.jwt.claims', $1, false)`, [
        JSON.stringify({ sub: IDS.lumenOwner, role: 'authenticated', aal: 'aal2' }),
      ]);
      const r = await db.query<Res>(`select * from public.unlock_admin('000001')`);
      expect(r.rows[0]?.message).toBe(`PIN incorrecto. Te quedan ${5 - i} intentos`);
    }
    const fifth = await db.query<Res>(`select * from public.unlock_admin('000001')`);
    expect(fifth.rows[0]?.message).toMatch(/bloqueado 15 minutos/);
    const blocked = await db.query<Res>(`select * from public.unlock_admin('730194')`);
    expect(blocked.rows[0]).toMatchObject({ ok: false });
    expect(blocked.rows[0]?.message).toMatch(/Demasiados intentos/);
    await db.query(`update public.admin_pins set locked_until = now() - interval '1 minute'`);
    const ok = await db.query<Res>(`select * from public.unlock_admin('730194')`);
    expect(ok.rows[0]?.ok).toBe(true);
    await db.query(`select set_config('request.jwt.claims', '', false)`);
  });

  it('cambiar el PIN pide el actual, salvo justo después del código de dos pasos', async () => {
    await db.query(
      `insert into public.admin_pins (user_id, pin_hash) values ($1, extensions.crypt('730194', extensions.gen_salt('bf', 4)))`,
      [IDS.lumenOwner],
    );
    expect((await rpc(`select * from public.set_admin_pin('582047')`)).ok).toBe(false);
    expect((await rpc(`select * from public.set_admin_pin('582047', '730194')`)).ok).toBe(true);
    const now = Math.floor(Date.now() / 1000);
    await as(db, { ...owner, amr: [{ method: 'totp', timestamp: now - 60 }] }, async (q) => {
      const r = (await q<Res>(`select * from public.set_admin_pin('582047')`)).rows[0]!;
      expect(r.ok).toBe(true);
    });
    await as(db, { ...owner, amr: [{ method: 'totp', timestamp: now - 3600 }] }, async (q) => {
      const r = (await q<Res>(`select * from public.set_admin_pin('582047')`)).rows[0]!;
      expect(r.ok).toBe(false);
    });
  });

  it('un empleado no tiene panel de administración', async () => {
    const msg = await fail(as(db, employee, (q) => q(`select * from public.admin_pin_status()`)));
    expect(msg).toMatch(/Solo el dueño o un administrador/);
  });

  it('el PIN se guarda cifrado con bcrypt', async () => {
    await db.query(`select set_config('request.jwt.claims', $1, false)`, [
      JSON.stringify({ sub: IDS.lumenOwner, role: 'authenticated', aal: 'aal2' }),
    ]);
    await db.query(`select * from public.set_admin_pin('730194')`);
    const r = await db.query<{ pin_hash: string }>(`select pin_hash from public.admin_pins`);
    expect(r.rows[0]?.pin_hash).toMatch(/^\$2[aby]\$/);
    await db.query(`select set_config('request.jwt.claims', '', false)`);
  });
});
