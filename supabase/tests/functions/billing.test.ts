import { describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  createStripe,
  formEncode,
  signStripePayload,
  verifyStripeSignature,
} from '../../functions/_shared/stripe.ts';
import { buildInvoicePdf, pdfSafe } from '../../functions/_shared/invoice-pdf.ts';
import {
  handleBillingConnect,
  type BillingConnectDeps,
} from '../../functions/billing-connect/handler.ts';
import {
  depositEmail,
  handleDepositCreate,
  type DepositContext,
  type DepositCreateDeps,
} from '../../functions/deposit-create/handler.ts';
import {
  handleStripeWebhook,
  type StripeWebhookDeps,
} from '../../functions/stripe-webhook/handler.ts';
import {
  handleInvoiceSend,
  invoiceEmail,
  type InvoiceContext,
  type InvoiceSendDeps,
} from '../../functions/invoice-send/handler.ts';
import { ResendError } from '../../functions/_shared/resend.ts';

const req = (body: unknown) =>
  new Request('https://x/fn', {
    method: 'POST',
    headers: { authorization: 'Bearer t' },
    body: JSON.stringify(body),
  });
const getUser = vi.fn(async () => ({ id: 'u1', isAnonymous: false }));
const CLIENT = '20000000-0000-4000-8000-000000000001';
const DEP = '30000000-0000-4000-8000-000000000001';
const INV = '40000000-0000-4000-8000-000000000001';

describe('stripe: utilidades', () => {
  it('codifica parámetros anidados como Stripe espera', () => {
    expect(
      formEncode({
        mode: 'payment',
        line_items: [{ quantity: 1, price_data: { unit_amount: 7200 } }],
        x: undefined,
      }),
    ).toBe(
      'mode=payment&line_items%5B0%5D%5Bquantity%5D=1&line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=7200',
    );
  });

  it('envía la cuenta conectada y la clave de idempotencia', async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ id: 'cs_1' }), { status: 200 }),
    );
    const stripe = createStripe('sk_test_x', fetchImpl as unknown as typeof fetch);
    await stripe(
      'POST',
      '/checkout/sessions',
      { mode: 'payment' },
      { account: 'acct_1', idempotencyKey: 'k' },
    );
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.stripe.com/v1/checkout/sessions');
    expect(init.headers).toMatchObject({ 'Stripe-Account': 'acct_1', 'Idempotency-Key': 'k' });
  });

  it('traduce los errores de Stripe', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(JSON.stringify({ error: { message: 'Invalid API Key' } }), { status: 401 }),
    );
    const stripe = createStripe('sk_bad', fetchImpl as unknown as typeof fetch);
    await expect(stripe('GET', '/accounts/a')).rejects.toMatchObject({
      friendly: expect.stringContaining('STRIPE_SECRET_KEY'),
    });
  });

  it('verifica la firma del webhook y rechaza la caducada o manipulada', async () => {
    const t = 1_800_000_000;
    const sig = await signStripePayload('{"a":1}', 'whsec_x', t);
    expect(await verifyStripeSignature('{"a":1}', sig, 'whsec_x', t + 10)).toBe(true);
    expect(await verifyStripeSignature('{"a":2}', sig, 'whsec_x', t + 10)).toBe(false);
    expect(await verifyStripeSignature('{"a":1}', sig, 'otro', t + 10)).toBe(false);
    expect(await verifyStripeSignature('{"a":1}', sig, 'whsec_x', t + 301)).toBe(false);
    expect(await verifyStripeSignature('{"a":1}', null, 'whsec_x', t)).toBe(false);
  });
});

describe('billing-connect', () => {
  const ctx = {
    businessId: 'b1',
    businessName: 'Lumen',
    contactEmail: 'l@example.com',
    stripeAccountId: null,
    hasProfile: true,
  };
  const deps = (o: Partial<BillingConnectDeps> = {}): BillingConnectDeps => ({
    getUser,
    check: vi.fn(async () => ctx),
    saveAccount: vi.fn(async () => {}),
    stripe: vi.fn(async (_m: string, path: string) =>
      path === '/accounts' ? { id: 'acct_new' } : { url: 'https://connect.stripe.com/x' },
    ) as unknown as BillingConnectDeps['stripe'],
    config: { webUrl: 'https://komadeck.app' },
    ...o,
  });

  it('crea la cuenta Express, la guarda y devuelve el enlace de alta', async () => {
    const d = deps();
    const res = await handleBillingConnect(req({}), d);
    expect(await res.json()).toEqual({ url: 'https://connect.stripe.com/x' });
    expect(d.saveAccount).toHaveBeenCalledWith('b1', 'acct_new', false);
    expect(d.stripe).toHaveBeenCalledWith(
      'POST',
      '/account_links',
      expect.objectContaining({
        account: 'acct_new',
        return_url: 'https://komadeck.app/pago?estado=stripe-listo',
      }),
    );
  });

  it('sin PIN o sin rol responde el error de la base de datos', async () => {
    const res = await handleBillingConnect(
      req({}),
      deps({ check: async () => ({ error: 'Desbloquea el panel de administración con tu PIN' }) }),
    );
    expect(res.status).toBe(403);
  });

  it('pide antes los datos fiscales y avisa si falta la clave de Stripe', async () => {
    expect(
      (
        await handleBillingConnect(
          req({}),
          deps({ check: async () => ({ ...ctx, hasProfile: false }) }),
        )
      ).status,
    ).toBe(409);
    const res = await handleBillingConnect(req({}), deps({ stripe: undefined }));
    expect(res.status).toBe(503);
  });

  it('refresh actualiza si ya puede cobrar', async () => {
    const d = deps({
      check: async () => ({ ...ctx, stripeAccountId: 'acct_1' }),
      stripe: vi.fn(async () => ({
        charges_enabled: true,
      })) as unknown as BillingConnectDeps['stripe'],
    });
    expect(await (await handleBillingConnect(req({ action: 'refresh' }), d)).json()).toEqual({
      connected: true,
      charges_enabled: true,
    });
    expect(d.saveAccount).toHaveBeenCalledWith('b1', 'acct_1', true);
  });
});

describe('deposit-create', () => {
  const dep: DepositContext = {
    id: DEP,
    business_id: 'b1',
    concept: 'Retrato <acuarela>',
    total_cents: 24000,
    percent: 30,
    amount_cents: 7200,
    status: 'pending',
    client: { name: 'Marta', email: 'marta@example.com' },
    business: { name: 'Lumen', slug: 'lumen', contact_email: 'l@example.com' },
  };
  const deps = (o: Partial<DepositCreateDeps> = {}): DepositCreateDeps => ({
    getUser,
    createDeposit: vi.fn(async () => ({ id: DEP })),
    loadDeposit: vi.fn(async () => dep),
    stripeAccount: vi.fn(async () => ({ id: 'acct_1', enabled: true })),
    saveSession: vi.fn(async () => {}),
    stripe: vi.fn(async () => ({
      id: 'cs_1',
      url: 'https://checkout.stripe.com/c/1',
    })) as unknown as DepositCreateDeps['stripe'],
    sendEmail: vi.fn(async () => ({ id: 're_1' })),
    config: { webUrl: 'https://komadeck.app', from: '{business} vía KomaDeck <a@b.c>' },
    now: () => 1_800_000_000_000,
    ...o,
  });
  const body = { client_id: CLIENT, concept: 'Retrato', total_cents: 24000, percent: 30 };

  it('crea la señal, el pago en la cuenta del negocio y envía el enlace', async () => {
    const d = deps();
    const r = await (await handleDepositCreate(req(body), d)).json();
    expect(r).toMatchObject({
      ok: true,
      payment: 'link',
      url: 'https://checkout.stripe.com/c/1',
      delivery: 'sent',
    });
    const [, , params, opts] = (d.stripe as unknown as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(opts).toMatchObject({ account: 'acct_1' });
    expect(params).toMatchObject({
      metadata: { deposit_id: DEP },
      line_items: [{ price_data: { unit_amount: 7200, currency: 'eur' } }],
      success_url: 'https://komadeck.app/pago?estado=ok&negocio=lumen',
    });
    expect(d.saveSession).toHaveBeenCalledWith(DEP, expect.objectContaining({ id: 'cs_1' }));
    expect(d.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'marta@example.com', replyTo: 'l@example.com' }),
    );
  });

  it('valida en el servidor (Zod) antes de crear nada', async () => {
    const d = deps();
    const res = await handleDepositCreate(req({ ...body, percent: 0 }), d);
    expect(res.status).toBe(422);
    expect(d.createDeposit).not.toHaveBeenCalled();
  });

  it('sin Stripe conectado deja la señal creada y explica cómo seguir', async () => {
    const r = await (
      await handleDepositCreate(
        req(body),
        deps({ stripeAccount: async () => ({ id: null, enabled: false }) }),
      )
    ).json();
    expect(r).toMatchObject({ ok: true, payment: 'not_connected' });
    expect(r.error).toMatch(/conecta Stripe/);
    const r2 = await (await handleDepositCreate(req(body), deps({ stripe: undefined }))).json();
    expect(r2.payment).toBe('unavailable');
  });

  it('no regenera el enlace de una señal ya pagada', async () => {
    const res = await handleDepositCreate(
      req({ deposit_id: DEP }),
      deps({ loadDeposit: async () => ({ ...dep, status: 'paid' }) }),
    );
    expect(res.status).toBe(409);
  });

  it('si el correo falla el enlace sigue valiendo', async () => {
    const r = await (
      await handleDepositCreate(
        req(body),
        deps({
          sendEmail: async () => Promise.reject(new ResendError('x', 422, 'Resend ha rechazado')),
        }),
      )
    ).json();
    expect(r).toMatchObject({
      ok: true,
      payment: 'link',
      delivery: 'failed',
      email_error: 'Resend ha rechazado',
    });
  });

  it('el email escapa el HTML y explica el importe', () => {
    const { html, text } = depositEmail(dep, 'https://checkout.stripe.com/c/1');
    expect(html).toContain('Retrato &lt;acuarela&gt;');
    expect(text).toContain('72,00 € (30 % de 240,00 €)');
  });
});

describe('stripe-webhook', () => {
  const T = 1_800_000_000;
  const deps = (o: Partial<StripeWebhookDeps> = {}): StripeWebhookDeps => ({
    secret: 'whsec_x',
    markPaid: vi.fn(async () => true),
    expireSession: vi.fn(async () => {}),
    updateAccount: vi.fn(async () => {}),
    notifyPaid: vi.fn(async () => {}),
    now: () => T * 1000,
    ...o,
  });
  const signed = async (event: unknown) => {
    const body = JSON.stringify(event);
    return new Request('https://x/fn', {
      method: 'POST',
      headers: { 'stripe-signature': await signStripePayload(body, 'whsec_x', T) },
      body,
    });
  };

  it('marca la señal pagada con la cuenta conectada del evento y avisa al móvil', async () => {
    const d = deps();
    const res = await handleStripeWebhook(
      await signed({
        type: 'checkout.session.completed',
        account: 'acct_1',
        data: {
          object: {
            id: 'cs_1',
            payment_status: 'paid',
            payment_intent: 'pi_1',
            metadata: { deposit_id: DEP },
          },
        },
      }),
      d,
    );
    expect(res.status).toBe(200);
    expect(d.markPaid).toHaveBeenCalledWith({
      depositId: DEP,
      sessionId: 'cs_1',
      paymentIntent: 'pi_1',
      account: 'acct_1',
    });
    expect(d.notifyPaid).toHaveBeenCalledWith(DEP);
  });

  it('no marca nada si el pago aún no está hecho (p. ej. transferencia pendiente)', async () => {
    const d = deps();
    await handleStripeWebhook(
      await signed({
        type: 'checkout.session.completed',
        account: 'acct_1',
        data: { object: { id: 'cs_1', payment_status: 'unpaid', metadata: { deposit_id: DEP } } },
      }),
      d,
    );
    expect(d.markPaid).not.toHaveBeenCalled();
  });

  it('rechaza peticiones sin firma válida', async () => {
    const d = deps();
    const res = await handleStripeWebhook(
      new Request('https://x/fn', {
        method: 'POST',
        headers: { 'stripe-signature': 't=1,v1=00' },
        body: '{}',
      }),
      d,
    );
    expect(res.status).toBe(400);
    expect(d.markPaid).not.toHaveBeenCalled();
  });

  it('actualiza la cuenta y caduca enlaces', async () => {
    const d = deps();
    await handleStripeWebhook(
      await signed({
        type: 'account.updated',
        data: { object: { id: 'acct_1', charges_enabled: true } },
      }),
      d,
    );
    await handleStripeWebhook(
      await signed({ type: 'checkout.session.expired', data: { object: { id: 'cs_9' } } }),
      d,
    );
    expect(d.updateAccount).toHaveBeenCalledWith('acct_1', true);
    expect(d.expireSession).toHaveBeenCalledWith('cs_9');
  });
});

const invoice: InvoiceContext = {
  id: INV,
  business_id: 'b1',
  business: { name: 'Estudio Lumen', contact_email: 'l@example.com' },
  number: 'F2026-0001',
  issue_date: '2026-12-09',
  due_date: '2026-12-24',
  lines: [
    {
      concept: 'Retrato a acuarela 30×40 — con marco',
      quantity: 1,
      unit_cents: 24000,
      total_cents: 24000,
    },
    { concept: 'Envío 🚚', quantity: 1.5, unit_cents: 1000, total_cents: 1500 },
  ],
  vat_rate: 21,
  irpf_rate: 15,
  vat_exempt_reason: null,
  subtotal_cents: 25500,
  vat_cents: 5355,
  irpf_cents: 3825,
  total_cents: 27030,
  deposit_cents: 7200,
  due_cents: 19830,
  notes: 'Gracias',
  status: 'issued',
  issuer: {
    legal_name: 'Lucía Pérez',
    tax_id: '00000000T',
    address: 'Calle Ejemplo 1',
    postal_code: '46001',
    city: 'Valencia',
    iban: 'ES0000000000000000000000',
    payment_terms: 'Transferencia en 15 días',
  },
  customer: { name: 'Marta', tax_id: null, address: null, email: 'marta@example.com' },
};

describe('factura en PDF', () => {
  it('genera un PDF válido aunque haya emojis y muchos conceptos', async () => {
    const many = { ...invoice, lines: Array.from({ length: 30 }, () => invoice.lines[0]!) };
    const pdf = await buildInvoicePdf(many);
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBeGreaterThan(1);
    expect(doc.getTitle()).toBe('Factura F2026-0001');
  });

  it('quita lo que las fuentes del PDF no pueden pintar', () => {
    expect(pdfSafe('Envío 🚚 −5 € ×2 — ok')).toBe('Envío  -5 € ×2 — ok');
  });
});

describe('invoice-send', () => {
  const deps = (o: Partial<InvoiceSendDeps> = {}): InvoiceSendDeps => ({
    getUser,
    loadInvoice: vi.fn(async () => invoice),
    storePdf: vi.fn(async () => 'https://signed/pdf'),
    markSent: vi.fn(async () => {}),
    sendEmail: vi.fn(async () => ({ id: 're_1' })),
    config: { from: '{business} vía KomaDeck <a@b.c>' },
    ...o,
  });

  it('pdf: guarda la factura en su carpeta y devuelve un enlace temporal', async () => {
    const d = deps();
    const r = await (await handleInvoiceSend(req({ invoice_id: INV }), d)).json();
    expect(r).toEqual({ ok: true, url: 'https://signed/pdf' });
    expect(d.storePdf).toHaveBeenCalledWith(`b1/${INV}.pdf`, expect.any(Uint8Array));
    expect(d.sendEmail).not.toHaveBeenCalled();
  });

  it('send: adjunta el PDF, contesta al negocio y la marca enviada', async () => {
    const d = deps();
    const r = await (await handleInvoiceSend(req({ invoice_id: INV, action: 'send' }), d)).json();
    expect(r).toMatchObject({ ok: true, delivery: 'sent', to: 'marta@example.com' });
    expect(d.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        replyTo: 'l@example.com',
        subject: 'Factura F2026-0001 de Lucía Pérez',
        attachments: [expect.objectContaining({ filename: 'Factura-F2026-0001.pdf' })],
      }),
    );
    expect(d.markSent).toHaveBeenCalledWith('t', INV, 'marta@example.com');
  });

  it('sin email del cliente pide uno; con otro email lo usa', async () => {
    const noEmail = deps({
      loadInvoice: async () => ({ ...invoice, customer: { ...invoice.customer, email: null } }),
    });
    expect(
      (await handleInvoiceSend(req({ invoice_id: INV, action: 'send' }), noEmail)).status,
    ).toBe(422);
    const r = await (
      await handleInvoiceSend(
        req({ invoice_id: INV, action: 'send', to: 'Otro@Example.com' }),
        noEmail,
      )
    ).json();
    expect(r.to).toBe('otro@example.com');
  });

  it('si Resend falla no la marca enviada; sin clave es modo de prueba', async () => {
    const failing = deps({
      sendEmail: async () => Promise.reject(new ResendError('x', 403, 'modo de pruebas')),
    });
    expect(
      await (await handleInvoiceSend(req({ invoice_id: INV, action: 'send' }), failing)).json(),
    ).toMatchObject({
      ok: false,
      delivery: 'failed',
      error: 'modo de pruebas',
    });
    expect(failing.markSent).not.toHaveBeenCalled();
    const sim = await (
      await handleInvoiceSend(
        req({ invoice_id: INV, action: 'send' }),
        deps({ sendEmail: undefined }),
      )
    ).json();
    expect(sim.delivery).toBe('simulated');
  });

  it('factura de otro negocio: no encontrada', async () => {
    expect(
      (await handleInvoiceSend(req({ invoice_id: INV }), deps({ loadInvoice: async () => null })))
        .status,
    ).toBe(404);
  });

  it('el correo resume lo pagado y lo pendiente', () => {
    const { text } = invoiceEmail(invoice);
    expect(text).toContain('Total: 270,30 €. Ya pagado (señal): 72,00 €. Pendiente: 198,30 €.');
    expect(text).toContain('Forma de pago: Transferencia en 15 días');
  });
});
