import { beforeAll, describe, expect, it } from 'vitest';
import { as, createTestDb, IDS, type Db } from './db';

let db: Db;
const VISITOR = 'e0000000-0000-4000-8000-0000000000f1';
const STRANGER = 'e0000000-0000-4000-8000-0000000000f2';
const lumenOwner = { role: 'authenticated', sub: IDS.lumenOwner } as const;
const robleOwner = { role: 'authenticated', sub: IDS.robleOwner } as const;
const visitor = { role: 'authenticated', sub: VISITOR, isAnonymous: true } as const;
const stranger = { role: 'authenticated', sub: STRANGER, isAnonymous: true } as const;

async function expectError(p: Promise<unknown>, match?: RegExp) {
  const err = await p.then(
    () => null,
    (e: Error) => e,
  );
  expect(err, 'se esperaba un error').not.toBeNull();
  if (match) expect(err!.message).toMatch(match);
}

beforeAll(async () => {
  db = await createTestDb();
  // Visitante anónimo con una conversación de chat en Estudio Lumen.
  await db.query(
    `insert into auth.users (id, email, is_anonymous) values ($1, null, true), ($2, null, true)`,
    [VISITOR, STRANGER],
  );
  await db.query(`update public.conversations set visitor_id = $1 where id = $2`, [
    VISITOR,
    IDS.lumenChatConversation,
  ]);
});

describe('migraciones y seed', () => {
  it('crean los 2 negocios de demostración marcados como demo', async () => {
    const { rows } = await db.query<{ name: string; is_demo: boolean }>(
      `select name, is_demo from public.businesses order by name`,
    );
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.is_demo && r.name.includes('(demo)'))).toBe(true);
  });

  it('rechazan slugs reservados', async () => {
    await expectError(
      db.query(
        `insert into public.businesses (owner_id, name, slug) values ($1, 'X', 'privacidad')`,
        [VISITOR],
      ),
      /check/i,
    );
  });
});

describe('público (anon)', () => {
  it('lee negocios publicados solo por la vista pública', async () => {
    await as(db, { role: 'anon' }, async (q) => {
      expect((await q(`select * from public.public_businesses`)).rows).toHaveLength(2);
      expect((await q(`select * from public.businesses`)).rows).toHaveLength(0);
      const cols = (await q(`select * from public.public_businesses limit 1`)).fields.map(
        (f) => f.name,
      );
      expect(cols).not.toContain('owner_id');
      expect(cols).not.toContain('notification_settings');
      expect(cols).toContain('background_preset');
      expect(cols).toContain('background_url');
    });
  });

  it('solo ve trabajos publicados y sus imágenes', async () => {
    await as(db, { role: 'anon' }, async (q) => {
      const works = (await q<{ id: string }>(`select id from public.works`)).rows.map((r) => r.id);
      expect(works).toHaveLength(4);
      expect(works).not.toContain(IDS.lumenDraftWork);
      const imgs = await q(`select 1 from public.work_images where work_id = $1`, [
        IDS.lumenDraftWork,
      ]);
      expect(imgs.rows).toHaveLength(0);
    });
  });

  it('no ve clientes, conversaciones, mensajes ni publicaciones en redes', async () => {
    await as(db, { role: 'anon' }, async (q) => {
      for (const t of [
        'clients',
        'conversations',
        'messages',
        'social_posts',
        'push_tokens',
        'rate_limits',
      ]) {
        expect((await q(`select 1 from public.${t}`)).rows, t).toHaveLength(0);
      }
    });
  });

  it('no puede escribir mensajes ni clientes', async () => {
    await expectError(
      as(db, { role: 'anon' }, (q) =>
        q(
          `insert into public.messages (conversation_id, business_id, author, body) values ($1, $2, 'client', 'hola')`,
          [IDS.lumenChatConversation, IDS.lumen],
        ),
      ),
      /row-level security/,
    );
    await expectError(
      as(db, { role: 'anon' }, (q) =>
        q(`insert into public.clients (business_id, name) values ($1, 'X')`, [IDS.lumen]),
      ),
      /row-level security/,
    );
  });

  it('no puede ejecutar el limitador de envíos', async () => {
    await expectError(
      as(db, { role: 'anon' }, (q) => q(`select public.hit_rate_limit('x', 1, 60)`)),
      /permission denied/,
    );
  });
});

describe('empresario', () => {
  it('ve solo su negocio, sus trabajos (incluidos borradores) y sus clientes', async () => {
    await as(db, lumenOwner, async (q) => {
      expect((await q(`select id from public.businesses`)).rows).toEqual([{ id: IDS.lumen }]);
      const own = await q(`select 1 from public.works where business_id = $1`, [IDS.lumen]);
      expect(own.rows).toHaveLength(3);
      expect(
        (await q(`select 1 from public.clients where business_id = $1`, [IDS.roble])).rows,
      ).toHaveLength(0);
      expect((await q(`select 1 from public.clients`)).rows).toHaveLength(2);
      expect(
        (await q(`select 1 from public.messages where business_id = $1`, [IDS.roble])).rows,
      ).toHaveLength(0);
      expect((await q(`select 1 from public.social_posts`)).rows).toHaveLength(2);
    });
  });

  it('no puede crear ni modificar datos de otro negocio', async () => {
    await expectError(
      as(db, lumenOwner, (q) =>
        q(`insert into public.works (business_id, title, slug) values ($1, 'Intruso', 'intruso')`, [
          IDS.roble,
        ]),
      ),
      /row-level security/,
    );
    await as(db, lumenOwner, async (q) => {
      const r = await q(`update public.works set title = 'hackeado' where id = $1`, [
        IDS.robleWork,
      ]);
      expect(r.affectedRows).toBe(0);
      const d = await q(`delete from public.clients where business_id = $1`, [IDS.roble]);
      expect(d.affectedRows).toBe(0);
    });
  });

  it('puede crear trabajos y clientes propios', async () => {
    await as(db, lumenOwner, async (q) => {
      const w = await q<{ published_at: string | null }>(
        `insert into public.works (business_id, title, slug) values ($1, 'Nuevo', 'nuevo') returning published_at`,
        [IDS.lumen],
      );
      expect(w.rows[0]?.published_at).not.toBeNull();
      await q(
        `insert into public.clients (business_id, name, email) values ($1, 'Nuevo', 'n@example.com')`,
        [IDS.lumen],
      );
    });
  });

  it('no puede cambiar propietario ni marca de demo', async () => {
    await expectError(
      as(db, lumenOwner, (q) =>
        q(`update public.businesses set is_demo = false where id = $1`, [IDS.lumen]),
      ),
      /demostración/,
    );
    await expectError(
      as(db, lumenOwner, (q) =>
        q(`update public.businesses set owner_id = $2 where id = $1`, [IDS.lumen, IDS.robleOwner]),
      ),
    );
  });

  it('no puede crear un negocio a nombre de otro ni como demo', async () => {
    await expectError(
      as(db, lumenOwner, (q) =>
        q(
          `insert into public.businesses (owner_id, name, slug) values ($1, 'Otro', 'otro-negocio')`,
          [STRANGER],
        ),
      ),
      /row-level security/,
    );
  });

  it('un usuario anónimo no puede crear negocios', async () => {
    await expectError(
      as(db, stranger, (q) =>
        q(
          `insert into public.businesses (owner_id, name, slug) values ($1, 'Anon', 'anon-negocio')`,
          [STRANGER],
        ),
      ),
      /row-level security/,
    );
  });

  it('marca conversaciones como leídas solo si son suyas', async () => {
    await as(db, robleOwner, async (q) => {
      await q(`select public.mark_conversation_read($1)`, [IDS.lumenEmailConversation]);
    });
    const before = await db.query<{ unread_count: number }>(
      `select unread_count from public.conversations where id = $1`,
      [IDS.lumenEmailConversation],
    );
    expect(before.rows[0]?.unread_count).toBe(1);
    await as(db, lumenOwner, async (q) => {
      await q(`select public.mark_conversation_read($1)`, [IDS.lumenEmailConversation]);
      const r = await q<{ unread_count: number }>(
        `select unread_count from public.conversations where id = $1`,
        [IDS.lumenEmailConversation],
      );
      expect(r.rows[0]?.unread_count).toBe(0);
    });
  });
});

describe('visitante del chat (usuario anónimo)', () => {
  it('lee solo su conversación de chat y sus mensajes', async () => {
    await as(db, visitor, async (q) => {
      expect((await q<{ id: string }>(`select id from public.conversations`)).rows).toEqual([
        { id: IDS.lumenChatConversation },
      ]);
      expect((await q(`select 1 from public.messages`)).rows).toHaveLength(2);
      expect((await q(`select 1 from public.clients`)).rows).toHaveLength(0);
    });
    await as(db, stranger, async (q) => {
      expect((await q(`select 1 from public.conversations`)).rows).toHaveLength(0);
      expect((await q(`select 1 from public.messages`)).rows).toHaveLength(0);
    });
  });

  it('no puede insertar mensajes directamente (usa la Edge Function chat-send)', async () => {
    for (const author of ['client', 'business']) {
      await expectError(
        as(db, visitor, (q) =>
          q(
            `insert into public.messages (conversation_id, business_id, author, body) values ($1, $2, $3, 'x')`,
            [IDS.lumenChatConversation, IDS.lumen, author],
          ),
        ),
        /row-level security/,
      );
    }
  });

  it('visitor_send_message: solo en su conversación y business_id lo fija el servidor', async () => {
    await as(db, { role: 'service_role' }, async (q) => {
      const r = await q<{ business_id: string }>(
        `select * from public.visitor_send_message($1, $2, ' Hola ')`,
        [IDS.lumenChatConversation, VISITOR],
      );
      expect(r.rows[0]?.business_id).toBe(IDS.lumen);
    });
    await expectError(
      as(db, { role: 'service_role' }, (q) =>
        q(`select * from public.visitor_send_message($1, $2, 'x')`, [
          IDS.lumenChatConversation,
          STRANGER,
        ]),
      ),
      /no encontrada/,
    );
    await expectError(
      as(db, visitor, (q) =>
        q(`select * from public.visitor_send_message($1, $2, 'x')`, [
          IDS.lumenChatConversation,
          VISITOR,
        ]),
      ),
      /permission denied/,
    );
  });

  it('el chat tiene límite de mensajes por minuto', async () => {
    await expectError(
      as(db, { role: 'service_role' }, async (q) => {
        for (let i = 0; i < 9; i++) {
          await q(`select * from public.visitor_send_message($1, $2, $3)`, [
            IDS.lumenChatConversation,
            VISITOR,
            `spam ${i}`,
          ]);
        }
      }),
      /Demasiados mensajes/,
    );
  });
});

describe('triggers de mensajes', () => {
  it('actualizan resumen, no leídos y estado del cliente', async () => {
    await as(db, lumenOwner, async (q) => {
      await q(
        `insert into public.messages (conversation_id, business_id, author, body) values ($1, $2, 'business', 'Te respondo enseguida')`,
        [IDS.lumenEmailConversation, IDS.lumen],
      );
      const c = await q<{ last_message_preview: string; unread_count: number }>(
        `select last_message_preview, unread_count from public.conversations where id = $1`,
        [IDS.lumenEmailConversation],
      );
      expect(c.rows[0]?.last_message_preview).toBe('Te respondo enseguida');
      expect(c.rows[0]?.unread_count).toBe(1);
      const cl = await q<{ status: string }>(`select status from public.clients where id = $1`, [
        IDS.lumenClientMarta,
      ]);
      expect(cl.rows[0]?.status).toBe('in_conversation');
    });
  });
});

describe('limitador de envíos (service_role)', () => {
  it('bloquea al superar el máximo de la ventana', async () => {
    await as(db, { role: 'service_role' }, async (q) => {
      const results: boolean[] = [];
      for (let i = 0; i < 4; i++) {
        const r = await q<{ ok: boolean }>(
          `select public.hit_rate_limit('ip:1.2.3.4', 3, 3600) as ok`,
        );
        results.push(r.rows[0]!.ok);
      }
      expect(results).toEqual([true, true, true, false]);
    });
  });
});

describe('storage', () => {
  it('el empresario sube solo a la carpeta de su negocio', async () => {
    await as(db, lumenOwner, async (q) => {
      await q(`insert into storage.objects (bucket_id, name) values ('works', $1)`, [
        `${IDS.lumen}/w/foto.jpg`,
      ]);
    });
    await expectError(
      as(db, lumenOwner, (q) =>
        q(`insert into storage.objects (bucket_id, name) values ('works', $1)`, [
          `${IDS.roble}/w/foto.jpg`,
        ]),
      ),
      /row-level security/,
    );
    await expectError(
      as(db, lumenOwner, (q) =>
        q(`insert into storage.objects (bucket_id, name) values ('works', 'no-uuid/foto.jpg')`),
      ),
      /row-level security/,
    );
    await expectError(
      as(db, { role: 'anon' }, (q) =>
        q(`insert into storage.objects (bucket_id, name) values ('works', $1)`, [
          `${IDS.lumen}/w/x.jpg`,
        ]),
      ),
      /row-level security/,
    );
  });
});
