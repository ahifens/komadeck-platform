import { beforeAll, describe, expect, it } from 'vitest';
import { as, createTestDb, IDS, type Db } from './db';

let db: Db;
let replyToken: string;
const lumenOwner = { role: 'authenticated', sub: IDS.lumenOwner } as const;
const service = { role: 'service_role' } as const;
const fail = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: Error) => e.message,
  );

beforeAll(async () => {
  db = await createTestDb();
  const r = await db.query<{ reply_token: string }>(
    `select reply_token from public.conversations where id = $1`,
    [IDS.lumenEmailConversation],
  );
  replyToken = r.rows[0]!.reply_token;
});

type Reply = { conversation_id: string; duplicate: boolean; message_id: string };
const reply = (q: Db['query'], from: string, msgId: string, body = 'Perfecto, ¿cuándo empezáis?') =>
  q<Reply>(`select * from public.receive_email_reply($1, $2, $3, $4)`, [
    replyToken,
    from,
    body,
    msgId,
  ]);

describe('receive_email_reply', () => {
  it('guarda la respuesta del cliente en su conversación y suma no leídos', async () => {
    await as(db, service, async (q) => {
      const r = (await reply(q, ' MARTA@example.com ', '<abc@mail>')).rows[0]!;
      expect(r).toMatchObject({ conversation_id: IDS.lumenEmailConversation, duplicate: false });
      const c = await q<{ unread_count: number }>(
        `select unread_count from public.conversations where id = $1`,
        [IDS.lumenEmailConversation],
      );
      expect(c.rows[0]?.unread_count).toBe(2);
    });
  });

  it('no duplica si Resend reintenta el mismo email', async () => {
    await as(db, service, async (q) => {
      await reply(q, 'marta@example.com', '<dup@mail>');
      const again = (await reply(q, 'marta@example.com', '<dup@mail>')).rows[0]!;
      expect(again.duplicate).toBe(true);
      const n = await q(`select 1 from public.messages where email_message_id = '<dup@mail>'`);
      expect(n.rows).toHaveLength(1);
    });
  });

  it('rechaza remitentes que no son el cliente y tokens desconocidos', async () => {
    expect(await fail(as(db, service, (q) => reply(q, 'intruso@example.com', '<x@mail>')))).toMatch(
      /remitente/,
    );
    expect(
      await fail(
        as(db, service, (q) =>
          q(
            `select * from public.receive_email_reply('no-existe', 'marta@example.com', 'x', '<y@mail>')`,
          ),
        ),
      ),
    ).toMatch(/no encontrada/);
  });

  it('no se puede llamar desde la app ni desde el navegador', async () => {
    expect(
      await fail(as(db, lumenOwner, (q) => reply(q, 'marta@example.com', '<z@mail>'))),
    ).toMatch(/permission denied/);
  });
});

describe('register_push_token', () => {
  const token = 'ExponentPushToken[abc123]';

  it('registra el token del dueño para su negocio y es idempotente', async () => {
    await as(db, lumenOwner, async (q) => {
      await q(`select public.register_push_token($1, 'ios')`, [token]);
      await q(`select public.register_push_token($1, 'ios')`, [token]);
      const r = await q<{ business_id: string }>(`select business_id from public.push_tokens`);
      expect(r.rows).toEqual([{ business_id: IDS.lumen }]);
    });
  });

  it('reasigna el token si el móvil cambia de cuenta', async () => {
    // Alta real (fuera de la transacción de prueba) a nombre de Lumen.
    await db.query(
      `insert into public.push_tokens (user_id, business_id, token) values ($1, $2, $3)`,
      [IDS.lumenOwner, IDS.lumen, token],
    );
    await as(db, { role: 'authenticated', sub: IDS.robleOwner }, async (q) => {
      await q(`select public.register_push_token($1, 'android')`, [token]);
      const r = await q<{ business_id: string }>(
        `select business_id from public.push_tokens where token = $1`,
        [token],
      );
      expect(r.rows).toEqual([{ business_id: IDS.roble }]);
    });
  });

  it('rechaza tokens con formato no válido y usuarios anónimos', async () => {
    expect(
      await fail(as(db, lumenOwner, (q) => q(`select public.register_push_token('hola', 'ios')`))),
    ).toMatch(/no válido/);
    expect(
      await fail(
        as(
          db,
          { role: 'authenticated', sub: 'e0000000-0000-4000-8000-0000000000aa', isAnonymous: true },
          (q) => q(`select public.register_push_token($1, 'ios')`, [token]),
        ),
      ),
    ).toMatch(/iniciar sesión/);
  });

  it('un empresario no ve los tokens de otro', async () => {
    // El token de Lumen sigue guardado; Roble no lo ve.
    await as(db, { role: 'authenticated', sub: IDS.robleOwner }, async (q) => {
      expect((await q(`select 1 from public.push_tokens`)).rows).toHaveLength(0);
    });
    await as(db, lumenOwner, async (q) => {
      expect((await q(`select 1 from public.push_tokens`)).rows).toHaveLength(1);
    });
  });
});
