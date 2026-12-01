import { beforeAll, describe, expect, it } from 'vitest';
import { as, createTestDb, IDS, type Db } from './db';

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

type Result = {
  business_id: string;
  client_id: string;
  conversation_id: string;
  message_id: string;
  is_new_client: boolean;
};

const call = (q: Db['query'], args: unknown[]) =>
  q<Result>(
    `select * from public.submit_contact($1, $2, $3, $4, $5, $6::public.contact_origin, $7)`,
    args,
  );

describe('submit_contact', () => {
  it('solo la puede ejecutar service_role', async () => {
    for (const actor of [
      { role: 'anon' } as const,
      { role: 'authenticated', sub: IDS.lumenOwner } as const,
    ]) {
      const err = await as(db, actor, (q) =>
        call(q, ['estudio-lumen-demo', 'X', 'x@example.com', 'Hola', null, 'form', null]),
      ).then(
        () => null,
        (e: Error) => e,
      );
      expect(err?.message).toMatch(/permission denied/);
    }
  });

  it('crea cliente nuevo, conversación de correo y mensaje', async () => {
    await as(db, { role: 'service_role' }, async (q) => {
      const r = (
        await call(q, [
          'estudio-lumen-demo',
          ' Nuria ',
          'Nuria@Example.com ',
          'Quiero reformar el baño',
          '600 000 000',
          'form',
          null,
        ])
      ).rows[0]!;
      expect(r.is_new_client).toBe(true);
      expect(r.business_id).toBe(IDS.lumen);
      const c = (
        await q<{ name: string; email: string; origin: string; status: string }>(
          `select name, email, origin, status from public.clients where id = $1`,
          [r.client_id],
        )
      ).rows[0];
      expect(c).toEqual({
        name: 'Nuria',
        email: 'nuria@example.com',
        origin: 'form',
        status: 'new',
      });
      const conv = (
        await q<{ channel: string; unread_count: number; subject: string }>(
          `select channel, unread_count, subject from public.conversations where id = $1`,
          [r.conversation_id],
        )
      ).rows[0];
      expect(conv).toEqual({ channel: 'email', unread_count: 1, subject: 'Mensaje desde tu web' });
    });
  });

  it('vincula al cliente existente por email y reutiliza la conversación', async () => {
    await as(db, { role: 'service_role' }, async (q) => {
      // Marta ya existe en el seed con una conversación de correo.
      const r = (
        await call(q, [
          'estudio-lumen-demo',
          'Marta',
          'MARTA@example.com',
          'Otra pregunta',
          '611',
          'form',
          null,
        ])
      ).rows[0]!;
      expect(r.is_new_client).toBe(false);
      expect(r.client_id).toBe(IDS.lumenClientMarta);
      expect(r.conversation_id).toBe(IDS.lumenEmailConversation);
      const n = await q(
        `select 1 from public.clients where business_id = $1 and lower(email) = 'marta@example.com'`,
        [IDS.lumen],
      );
      expect(n.rows).toHaveLength(1);
      const phone = await q<{ phone: string }>(`select phone from public.clients where id = $1`, [
        IDS.lumenClientMarta,
      ]);
      expect(phone.rows[0]?.phone).toBe('+34 611 111 111'); // no sobrescribe el que había
    });
  });

  it('un cliente perdido que vuelve a escribir pasa a nuevo', async () => {
    await db.query(`update public.clients set status = 'lost' where id = $1`, [
      IDS.lumenClientMarta,
    ]);
    await as(db, { role: 'service_role' }, async (q) => {
      await call(q, [
        'estudio-lumen-demo',
        'Marta',
        'marta@example.com',
        'He cambiado de idea',
        null,
        'form',
        null,
      ]);
      const s = await q<{ status: string }>(`select status from public.clients where id = $1`, [
        IDS.lumenClientMarta,
      ]);
      expect(s.rows[0]?.status).toBe('new');
    });
  });

  it('el mismo email en otro negocio es otro cliente', async () => {
    await as(db, { role: 'service_role' }, async (q) => {
      const r = (
        await call(q, [
          'taller-roble-demo',
          'Marta',
          'marta@example.com',
          'Hola Roble',
          null,
          'form',
          null,
        ])
      ).rows[0]!;
      expect(r.is_new_client).toBe(true);
      expect(r.business_id).toBe(IDS.roble);
    });
  });

  it('falla si el negocio no existe o no está publicado', async () => {
    await db.query(`update public.businesses set published = false where id = $1`, [IDS.roble]);
    for (const slug of ['no-existe', 'taller-roble-demo']) {
      const err = await as(db, { role: 'service_role' }, (q) =>
        call(q, [slug, 'X', 'x@example.com', 'Hola', null, 'form', null]),
      ).then(
        () => null,
        (e: Error) => e,
      );
      expect(err?.message).toMatch(/Negocio no encontrado/);
    }
    await db.query(`update public.businesses set published = true where id = $1`, [IDS.roble]);
  });

  it('chat: exige visitante y crea conversación de chat a su nombre', async () => {
    const visitor = 'e0000000-0000-4000-8000-0000000000c1';
    await db.query(`insert into auth.users (id, is_anonymous) values ($1, true)`, [visitor]);
    await as(db, { role: 'service_role' }, async (q) => {
      const err = await call(q, [
        'estudio-lumen-demo',
        'Pau',
        'pau@example.com',
        'Hola',
        null,
        'chat',
        null,
      ]).then(
        () => null,
        (e: Error) => e,
      );
      expect(err?.message).toMatch(/visitante/);
    });
    await as(db, { role: 'service_role' }, async (q) => {
      const r = (
        await call(q, [
          'estudio-lumen-demo',
          'Pau',
          'pau@example.com',
          'Hola',
          null,
          'chat',
          visitor,
        ])
      ).rows[0]!;
      const conv = await q<{ channel: string; visitor_id: string }>(
        `select channel, visitor_id from public.conversations where id = $1`,
        [r.conversation_id],
      );
      expect(conv.rows[0]).toEqual({ channel: 'chat', visitor_id: visitor });
    });
  });
});
