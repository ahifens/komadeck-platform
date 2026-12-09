import { beforeAll, describe, expect, it } from 'vitest';
import { invoiceTotals } from '../../packages/shared/src/types/billing';
import { as, createTestDb, IDS, type Db } from './db';

let db: Db;
const owner = { role: 'authenticated', sub: IDS.lumenOwner } as const;
const employee = { role: 'authenticated', sub: IDS.lumenEmployee } as const;
const roble = { role: 'authenticated', sub: IDS.robleOwner } as const;
const JORGE = 'f0000000-0000-4000-8000-000000000002';
beforeAll(async () => {
  db = await createTestDb();
});

const fail = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: Error) => e.message,
  );

const lines = [
  { concept: 'Retrato a acuarela', quantity: 1, unit_cents: 24000 },
  { concept: 'Marco', quantity: 2, unit_cents: 1250 },
];

type Inv = {
  id: string;
  number: string;
  subtotal_cents: number;
  vat_cents: number;
  irpf_cents: number;
  total_cents: number;
  deposit_cents: number;
  due_cents: number;
  status: string;
  issuer: { legal_name: string };
  customer: { tax_id: string };
};

const issue = (q: Db['query'], extra = '', params: unknown[] = []) =>
  q<Inv>(`select * from public.issue_invoice($1, $2::jsonb, 21, 15${extra})`, [
    IDS.lumenClientMarta,
    JSON.stringify(lines),
    ...params,
  ]).then((r) => r.rows[0]!);

describe('cobros: datos de facturación', () => {
  it('el equipo los ve; Roble no', async () => {
    expect(
      await as(db, employee, (q) => q(`select legal_name from public.billing_profiles`)).then(
        (r) => r.rows.length,
      ),
    ).toBe(1);
    expect(
      await as(db, roble, (q) => q(`select 1 from public.billing_profiles`)).then(
        (r) => r.rows.length,
      ),
    ).toBe(0);
  });

  it('solo dueño/administración con el PIN desbloqueado los cambia, y nunca Stripe', async () => {
    await as(db, employee, async (q) => {
      const r = await q(`update public.billing_profiles set city = 'Madrid' returning 1`);
      expect(r.rows).toHaveLength(0);
    });
    await db.query(`update public.admin_pins set unlocked_until = null where user_id = $1`, [
      IDS.lumenOwner,
    ]);
    expect(
      await fail(as(db, owner, (q) => q(`update public.billing_profiles set city = 'Madrid'`))),
    ).toMatch(/PIN/);
    await db.query(
      `update public.admin_pins set unlocked_until = now() + interval '1 day' where user_id = $1`,
      [IDS.lumenOwner],
    );
    await as(db, owner, async (q) => {
      await q(`update public.billing_profiles set city = 'Madrid'`);
    });
    expect(
      await fail(
        as(db, owner, (q) => q(`update public.billing_profiles set stripe_charges_enabled = true`)),
      ),
    ).toMatch(/Stripe/);
  });
});

describe('cobros: señales', () => {
  it('cualquiera del equipo pide una señal y se calcula el importe', async () => {
    await as(db, employee, async (q) => {
      const d = (
        await q<{ amount_cents: number; status: string }>(
          `select * from public.create_deposit($1, 'Portada', 45001, 30)`,
          [JORGE],
        )
      ).rows[0]!;
      expect(d).toMatchObject({ amount_cents: 13500, status: 'pending' });
    });
  });

  it('no se pueden crear ni tocar directamente ni para clientes de otro negocio', async () => {
    expect(
      await fail(
        as(db, roble, (q) => q(`select public.create_deposit($1, 'x', 1000, 30)`, [JORGE])),
      ),
    ).toMatch(/Cliente no encontrado/);
    expect(
      await fail(
        as(db, owner, (q) =>
          q(
            `insert into public.deposits (business_id, client_id, concept, total_cents, percent, amount_cents)
             values ($1, $2, 'x', 1000, 10, 100)`,
            [IDS.lumen, JORGE],
          ),
        ),
      ),
    ).toMatch(/row-level security/);
    await as(db, owner, async (q) => {
      const r = await q(`update public.deposits set status = 'paid' returning 1`);
      expect(r.rows).toHaveLength(0);
    });
  });

  it('marcar pagada por Bizum y anular', async () => {
    await as(db, owner, async (q) => {
      const d = (
        await q<{ id: string }>(`select id from public.create_deposit($1, 'Mural', 10000, 50)`, [
          JORGE,
        ])
      ).rows[0]!;
      const paid = (
        await q<{ status: string; payment_method: string }>(
          `select * from public.mark_deposit_paid($1, 'bizum')`,
          [d.id],
        )
      ).rows[0]!;
      expect(paid).toMatchObject({ status: 'paid', payment_method: 'bizum' });
      expect(await fail(q(`select public.cancel_deposit($1)`, [d.id]))).toMatch(
        /ya no está pendiente/,
      );
    });
  });

  it('el webhook de Stripe solo marca pagada si la cuenta conectada es la del negocio', async () => {
    const d = (
      await db.query<{ id: string }>(
        `insert into public.deposits (business_id, client_id, concept, total_cents, percent, amount_cents, stripe_session_id)
         values ($1, $2, 'Taza', 3000, 100, 3000, 'cs_test_1') returning id`,
        [IDS.lumen, JORGE],
      )
    ).rows[0]!;
    await db.query(
      `update public.billing_profiles set stripe_account_id = 'acct_lumen' where business_id = $1`,
      [IDS.lumen],
    );
    await as(db, { role: 'service_role' }, async (q) => {
      const bad = await q<{ ok: boolean }>(
        `select public.stripe_deposit_paid($1, 'cs_test_1', 'pi_1', 'acct_otro') as ok`,
        [d.id],
      );
      expect(bad.rows[0]?.ok).toBe(false);
      const ok = await q<{ ok: boolean }>(
        `select public.stripe_deposit_paid($1, 'cs_test_1', 'pi_1', 'acct_lumen') as ok`,
        [d.id],
      );
      expect(ok.rows[0]?.ok).toBe(true);
    });
    expect(
      await fail(
        as(db, owner, (q) =>
          q(`select public.stripe_deposit_paid($1, 'cs_test_1', 'pi_1', 'acct_lumen')`, [d.id]),
        ),
      ),
    ).toMatch(/permission denied/);
  });
});

describe('cobros: facturas', () => {
  it('calcula los totales igual que la app y numera F{año}-0001', async () => {
    await as(db, employee, async (q) => {
      const inv = await issue(q);
      const year = new Date().getFullYear();
      expect(inv.number).toBe(`F${year}-0001`);
      const t = invoiceTotals(lines, 21, 15);
      expect(inv).toMatchObject({
        subtotal_cents: t.subtotal_cents,
        vat_cents: t.vat_cents,
        irpf_cents: t.irpf_cents,
        total_cents: t.total_cents,
        status: 'issued',
      });
      expect(inv.subtotal_cents).toBe(26500);
      expect(inv.total_cents).toBe(26500 + 5565 - 3975);
      expect(inv.issuer.legal_name).toContain('Estudio Lumen');
      expect(inv.customer.tax_id).toBe('00000000T');
    });
  });

  it('numeración correlativa sin huecos', async () => {
    await as(db, owner, async (q) => {
      const a = await issue(q);
      const b = await issue(q);
      expect(Number(b.number.slice(-4))).toBe(Number(a.number.slice(-4)) + 1);
    });
  });

  it('descuenta la señal pagada y no deja usarla dos veces', async () => {
    await as(db, owner, async (q) => {
      const dep = (
        await q<{ id: string; amount_cents: number }>(
          `select id, amount_cents from public.deposits where client_id = $1 and status = 'paid'`,
          [IDS.lumenClientMarta],
        )
      ).rows[0]!;
      const inv = await issue(q, `, null, null, null, $3::uuid[]`, [[dep.id]]);
      expect(inv.deposit_cents).toBe(dep.amount_cents);
      expect(inv.due_cents).toBe(inv.total_cents - dep.amount_cents);
      expect(await fail(issue(q, `, null, null, null, $3::uuid[]`, [[dep.id]]))).toMatch(
        /ya está en otra factura/,
      );
    });
  });

  it('una factura emitida no se cambia ni se borra; sí su estado', async () => {
    const id = (
      await db.query<{ id: string }>(
        `insert into public.invoices (business_id, client_id, number, year, seq, lines, vat_rate, irpf_rate,
           subtotal_cents, vat_cents, irpf_cents, total_cents, due_cents, issuer, customer)
         values ($1, $2, 'T2000-0001', 2000, 1, '[]', 21, 0, 100, 21, 0, 121, 121, '{}', '{}') returning id`,
        [IDS.lumen, IDS.lumenClientMarta],
      )
    ).rows[0]!.id;
    expect(
      await fail(db.query(`update public.invoices set total_cents = 1 where id = $1`, [id])),
    ).toMatch(/no se puede modificar/);
    expect(await fail(db.query(`delete from public.invoices where id = $1`, [id]))).toMatch(
      /no se pueden borrar/,
    );
    await as(db, employee, async (q) => {
      const r = await q<{ status: string }>(
        `select status from public.mark_invoice_paid($1, 'transfer')`,
        [id],
      );
      expect(r.rows[0]?.status).toBe('paid');
      const s = await q<{ status: string; sent_to: string }>(
        `select status, sent_to from public.mark_invoice_sent($1, 'marta@example.com')`,
        [id],
      );
      expect(s.rows[0]).toEqual({ status: 'paid', sent_to: 'marta@example.com' });
    });
  });

  it('IVA 0 % exige motivo; sin datos de facturación no se emite', async () => {
    await as(db, owner, async (q) => {
      expect(
        await fail(
          q(`select public.issue_invoice($1, $2::jsonb, 0, 0)`, [
            IDS.lumenClientMarta,
            JSON.stringify(lines),
          ]),
        ),
      ).toMatch(/exención/);
    });
    expect(
      await fail(
        as(db, roble, (q) =>
          q(`select public.issue_invoice($1, $2::jsonb, 21, 0)`, [
            IDS.lumenClientMarta,
            JSON.stringify(lines),
          ]),
        ),
      ),
    ).toMatch(/datos de facturación/);
  });

  it('sin la verificación en dos pasos no se ve nada', async () => {
    const r = await as(db, { ...owner, aal: 'aal1' }, (q) => q(`select 1 from public.invoices`));
    expect(r.rows).toHaveLength(0);
    expect(
      await fail(
        as(db, { ...owner, aal: 'aal1' }, (q) =>
          q(`select public.create_deposit($1, 'x', 1000, 30)`, [JORGE]),
        ),
      ),
    ).toMatch(/dos pasos/);
  });

  it('borrar el negocio entero sí elimina sus facturas', async () => {
    await db.query(`delete from public.businesses where id = $1`, [IDS.lumen]);
    const r = await db.query(`select 1 from public.invoices where business_id = $1`, [IDS.lumen]);
    expect(r.rows).toHaveLength(0);
  });
});
