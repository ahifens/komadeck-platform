import { beforeAll, describe, expect, it } from 'vitest';
import { as, createTestDb, IDS, type Db } from './db';

let db: Db;
const lumenOwner = { role: 'authenticated', sub: IDS.lumenOwner } as const;
beforeAll(async () => {
  db = await createTestDb();
});

const fail = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: Error) => e.message,
  );

describe('app: trabajos y clientes', () => {
  it('vincula un trabajo propio a un cliente propio', async () => {
    await as(db, lumenOwner, async (q) => {
      await q(
        `insert into public.client_works (client_id, work_id, business_id) values ($1, $2, $3)`,
        [IDS.lumenClientMarta, IDS.lumenPublishedWork, IDS.lumen],
      );
      const r = await q(`select 1 from public.client_works where client_id = $1`, [
        IDS.lumenClientMarta,
      ]);
      expect(r.rows).toHaveLength(1);
    });
  });

  it('no puede vincular un trabajo de otro negocio', async () => {
    const msg = await fail(
      as(db, lumenOwner, (q) =>
        q(`insert into public.client_works (client_id, work_id, business_id) values ($1, $2, $3)`, [
          IDS.lumenClientMarta,
          IDS.robleWork,
          IDS.lumen,
        ]),
      ),
    );
    expect(msg).toMatch(/mismo negocio/);
  });

  it('reordena y borra imágenes de sus trabajos', async () => {
    await as(db, lumenOwner, async (q) => {
      const imgs = await q<{ id: string }>(
        `select id from public.work_images where work_id = $1 order by position`,
        [IDS.lumenPublishedWork],
      );
      expect(imgs.rows).toHaveLength(2);
      const [a, b] = imgs.rows as [{ id: string }, { id: string }];
      await q(`update public.work_images set position = 1 where id = $1`, [a.id]);
      await q(`update public.work_images set position = 0 where id = $1`, [b.id]);
      const del = await q(`delete from public.work_images where id = $1`, [a.id]);
      expect(del.affectedRows).toBe(1);
    });
  });

  it('una imagen no puede apuntar a un trabajo de otro negocio', async () => {
    const msg = await fail(
      as(db, lumenOwner, (q) =>
        q(
          `insert into public.work_images (work_id, business_id, storage_path) values ($1, $2, 'x.jpg')`,
          [IDS.robleWork, IDS.lumen],
        ),
      ),
    );
    expect(msg).toMatch(/no pertenece/);
  });

  it('borra fotos solo de la carpeta de su negocio en Storage', async () => {
    await db.query(
      `insert into storage.objects (bucket_id, name) values ('works', $1), ('works', $2)`,
      [`${IDS.lumen}/w/a.jpg`, `${IDS.roble}/w/b.jpg`],
    );
    await as(db, lumenOwner, async (q) => {
      expect(
        (await q(`delete from storage.objects where name = $1`, [`${IDS.lumen}/w/a.jpg`]))
          .affectedRows,
      ).toBe(1);
      expect(
        (await q(`delete from storage.objects where name = $1`, [`${IDS.roble}/w/b.jpg`]))
          .affectedRows,
      ).toBe(0);
    });
  });

  it('el estado del cliente se puede cambiar a cualquier valor válido', async () => {
    await as(db, lumenOwner, async (q) => {
      for (const s of ['quote_sent', 'client', 'lost']) {
        await q(`update public.clients set status = $2 where id = $1`, [IDS.lumenClientMarta, s]);
      }
      expect(
        await fail(
          q(`update public.clients set status = 'vip' where id = $1`, [IDS.lumenClientMarta]),
        ),
      ).toMatch(/invalid input value/);
    });
  });
});
