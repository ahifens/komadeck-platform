import { describe, expect, it, vi } from 'vitest';
import { handleChatStart, type ChatStartDeps } from '../../functions/chat-start/handler.ts';
import { handleChatSend, type ChatSendDeps } from '../../functions/chat-send/handler.ts';
import {
  handleEmailSend,
  subjectFor,
  type ConversationContext,
  type EmailSendDeps,
} from '../../functions/email-send/handler.ts';
import {
  handleEmailInbound,
  type EmailInboundDeps,
} from '../../functions/email-inbound/handler.ts';
import { NotFoundError, RateLimitedError, ForbiddenError } from '../../functions/_shared/errors.ts';
import { createNotifier } from '../../functions/_shared/push.ts';
import {
  ResendError,
  friendlyResendError,
  sendWithResend,
} from '../../functions/_shared/resend.ts';
import { signWebhook, verifyWebhook } from '../../functions/_shared/webhook.ts';

const ORIGIN = 'http://localhost:3000';
const NOW = 1_700_000_000_000;
const visitor = { id: 'v1', isAnonymous: true };
const owner = { id: 'u1', isAnonymous: false };

const req = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: ORIGIN,
      authorization: 'Bearer tok',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('chat-start', () => {
  const valid = {
    businessSlug: 'estudio-lumen-demo',
    name: 'Pau',
    email: 'pau@example.com',
    message: 'Hola, ¿hacéis baños?',
    acceptPrivacy: true,
    website_url: '',
    startedAt: NOW - 10_000,
  };
  const deps = (o: Partial<ChatStartDeps> = {}): ChatStartDeps => ({
    allowedOrigins: [ORIGIN],
    getUser: vi.fn(async () => visitor),
    rateLimit: vi.fn(async () => true),
    startChat: vi.fn(async () => ({
      business_id: 'b1',
      client_id: 'c1',
      conversation_id: 'conv1',
      is_new_client: true,
    })),
    notify: vi.fn(async () => ({ sent: 1 })),
    now: () => NOW,
    ...o,
  });

  it('abre el chat a nombre del visitante y avisa de cliente nuevo', async () => {
    const d = deps();
    const res = await handleChatStart(req('https://x/chat-start', valid), d);
    expect(await res.json()).toEqual({ ok: true, conversationId: 'conv1' });
    expect(d.startChat).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'pau@example.com' }),
      'v1',
    );
    expect(d.notify).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({
        kind: 'new_client',
        title: 'Nuevo cliente: Pau',
        data: { conversationId: 'conv1' },
      }),
    );
  });

  it('exige una sesión anónima (no vale la de un empresario ni ninguna)', async () => {
    expect(
      (await handleChatStart(req('https://x', valid), deps({ getUser: vi.fn(async () => owner) })))
        .status,
    ).toBe(401);
    expect(
      (await handleChatStart(req('https://x', valid), deps({ getUser: vi.fn(async () => null) })))
        .status,
    ).toBe(401);
  });

  it('antispam: campo trampa y límites', async () => {
    const d = deps();
    const bot = await handleChatStart(req('https://x', { ...valid, website_url: 'spam' }), d);
    expect(await bot.json()).toEqual({ ok: true, conversationId: null });
    expect(d.startChat).not.toHaveBeenCalled();
    expect(
      (
        await handleChatStart(
          req('https://x', valid),
          deps({ rateLimit: vi.fn(async () => false) }),
        )
      ).status,
    ).toBe(429);
  });

  it('404 si el negocio no existe y 422 con errores por campo', async () => {
    expect(
      (
        await handleChatStart(
          req('https://x', valid),
          deps({
            startChat: vi.fn(async () => {
              throw new NotFoundError();
            }),
          }),
        )
      ).status,
    ).toBe(404);
    const bad = await handleChatStart(req('https://x', { ...valid, acceptPrivacy: false }), deps());
    expect(bad.status).toBe(422);
  });
});

describe('chat-send', () => {
  const body = { conversationId: '10000000-0000-4000-8000-000000000002', body: '¿Y el precio?' };
  const deps = (o: Partial<ChatSendDeps> = {}): ChatSendDeps => ({
    allowedOrigins: [ORIGIN],
    getUser: vi.fn(async () => visitor),
    rateLimit: vi.fn(async () => true),
    sendMessage: vi.fn(async () => ({ business_id: 'b1', client_name: 'Pau', message_id: 'm1' })),
    notify: vi.fn(async () => ({ sent: 1 })),
    ...o,
  });

  it('envía y notifica al empresario', async () => {
    const d = deps();
    const res = await handleChatSend(req('https://x', body), d);
    expect(await res.json()).toEqual({ ok: true, messageId: 'm1' });
    expect(d.sendMessage).toHaveBeenCalledWith(body.conversationId, 'v1', '¿Y el precio?');
    expect(d.notify).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({ title: 'Pau te escribe por chat' }),
    );
  });

  it('traduce errores: conversación ajena (404), spam (429), mensaje vacío (422)', async () => {
    expect(
      (
        await handleChatSend(
          req('https://x', body),
          deps({
            sendMessage: vi.fn(async () => {
              throw new NotFoundError();
            }),
          }),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await handleChatSend(
          req('https://x', body),
          deps({
            sendMessage: vi.fn(async () => {
              throw new RateLimitedError();
            }),
          }),
        )
      ).status,
    ).toBe(429);
    expect((await handleChatSend(req('https://x', { ...body, body: '   ' }), deps())).status).toBe(
      422,
    );
  });
});

describe('email-send', () => {
  const ctx: ConversationContext = {
    conversation: {
      id: 'conv1',
      business_id: 'b1',
      subject: 'Encargo de retrato',
      reply_token: 'a'.repeat(32),
      channel: 'email',
    },
    client: { name: 'Marta', email: 'marta@example.com' },
    business: { name: 'Estudio Lumen', slug: 'estudio-lumen', contact_email: 'hola@lumen.es' },
    lastClientEmailId: '<prev@mail>',
  };
  const body = {
    conversationId: '10000000-0000-4000-8000-000000000001',
    body: '¡Claro! ¿Te va bien el martes?',
  };
  const deps = (o: Partial<EmailSendDeps> = {}): EmailSendDeps => ({
    getUser: vi.fn(async () => owner),
    loadContext: vi.fn(async () => ctx),
    insertMessage: vi.fn(async () => 'm1'),
    updateDelivery: vi.fn(async () => {}),
    sendEmail: vi.fn(async () => ({ id: 'resend-1' })),
    config: { from: '{business} vía KomaDeck <onboarding@resend.dev>', webUrl: 'https://k.app' },
    ...o,
  });

  it('modo simulado sin clave de Resend: guarda y marca "simulado"', async () => {
    const d = deps({ sendEmail: undefined });
    const res = await handleEmailSend(req('https://x', body), d);
    expect(await res.json()).toEqual({ ok: true, messageId: 'm1', delivery: 'simulated' });
    expect(d.updateDelivery).toHaveBeenCalledWith('m1', 'simulated', null, null);
  });

  it('nivel 2 (sin dominio de recepción): responde al email del negocio, en el mismo hilo', async () => {
    const d = deps();
    await handleEmailSend(req('https://x', body), d);
    expect(d.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Estudio Lumen vía KomaDeck <onboarding@resend.dev>',
        to: 'marta@example.com',
        replyTo: 'hola@lumen.es',
        subject: 'Re: Encargo de retrato',
        headers: { 'In-Reply-To': '<prev@mail>', References: '<prev@mail>' },
      }),
    );
    expect(d.updateDelivery).toHaveBeenCalledWith('m1', 'sent', null, 'resend-1');
  });

  it('nivel 3 (con dominio): las respuestas vuelven a reply+token@dominio', async () => {
    const d = deps({
      config: {
        from: 'x <a@b.c>',
        webUrl: 'https://k.app',
        inboundDomain: 'respuestas.ejemplo.com',
      },
    });
    await handleEmailSend(req('https://x', body), d);
    expect(d.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ replyTo: `reply+${'a'.repeat(32)}@respuestas.ejemplo.com` }),
    );
  });

  it('si Resend falla, el mensaje queda guardado con el error explicado', async () => {
    const err = new ResendError(
      'You can only send testing emails to your own email address',
      403,
      friendlyResendError(403, 'You can only send testing emails to your own email address'),
    );
    const d = deps({
      sendEmail: vi.fn(async () => {
        throw err;
      }),
    });
    const res = await handleEmailSend(req('https://x', body), d);
    expect(res.status).toBe(502);
    expect(d.insertMessage).toHaveBeenCalled();
    expect(d.updateDelivery).toHaveBeenCalledWith(
      'm1',
      'failed',
      expect.stringMatching(/modo de pruebas/),
      null,
    );
  });

  it('solo el dueño, solo conversaciones de correo y clientes con email', async () => {
    expect(
      (await handleEmailSend(req('https://x', body), deps({ getUser: vi.fn(async () => visitor) })))
        .status,
    ).toBe(401);
    expect(
      (
        await handleEmailSend(
          req('https://x', body),
          deps({ loadContext: vi.fn(async () => null) }),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await handleEmailSend(
          req('https://x', body),
          deps({
            loadContext: vi.fn(async () => ({
              ...ctx,
              conversation: { ...ctx.conversation, channel: 'chat' as const },
            })),
          }),
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await handleEmailSend(
          req('https://x', body),
          deps({
            loadContext: vi.fn(async () => ({ ...ctx, client: { name: 'X', email: null } })),
          }),
        )
      ).status,
    ).toBe(422);
  });

  it('asunto sin "Re: Re:"', () => {
    expect(subjectFor('Re: Hola', 'X')).toBe('Re: Hola');
    expect(subjectFor(null, 'Lumen')).toBe('Mensaje de Lumen');
  });
});

describe('email-inbound', () => {
  const SECRET = `whsec_${btoa('secreto-de-prueba-123')}`;
  const token = 'b'.repeat(32);
  const event = {
    type: 'email.received',
    data: {
      email_id: 'em1',
      from: 'Marta <marta@example.com>',
      to: [`reply+${token}@respuestas.ejemplo.com`],
      subject: 'Re: Reforma',
      text: 'Perfecto, el martes.\n\nEl lun, 1 dic 2026, Lumen <x@y>\nescribió:\n> ¿Martes?',
      message_id: '<nuevo@mail>',
    },
  };

  async function signed(body: unknown, secret = SECRET, ts = Math.floor(Date.now() / 1000)) {
    const raw = JSON.stringify(body);
    return new Request('https://x/email-inbound', {
      method: 'POST',
      headers: {
        'svix-id': 'msg_1',
        'svix-timestamp': String(ts),
        'svix-signature': await signWebhook(secret, 'msg_1', ts, raw),
      },
      body: raw,
    });
  }
  const deps = (o: Partial<EmailInboundDeps> = {}): EmailInboundDeps => ({
    verify: (h, b) => verifyWebhook(SECRET, h, b),
    receiveReply: vi.fn(async () => ({
      business_id: 'b1',
      conversation_id: 'conv1',
      client_name: 'Marta',
      duplicate: false,
    })),
    notify: vi.fn(async () => ({ sent: 1 })),
    ...o,
  });

  it('guarda solo el texto nuevo (sin la cita) y notifica', async () => {
    const d = deps();
    const res = await handleEmailInbound(await signed(event), d);
    expect(res.status).toBe(200);
    expect(d.receiveReply).toHaveBeenCalledWith(
      token,
      'marta@example.com',
      'Perfecto, el martes.',
      '<nuevo@mail>',
    );
    expect(d.notify).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({ title: 'Marta ha respondido a tu correo' }),
    );
  });

  it('rechaza firmas falsas, alteradas o antiguas', async () => {
    expect(
      (await handleEmailInbound(await signed(event, `whsec_${btoa('otro')}`), deps())).status,
    ).toBe(401);
    const tampered = await signed(event);
    const forged = new Request(tampered.url, {
      method: 'POST',
      headers: tampered.headers,
      body: JSON.stringify({ ...event, data: { ...event.data, text: 'hack' } }),
    });
    expect((await handleEmailInbound(forged, deps())).status).toBe(401);
    expect(
      (
        await handleEmailInbound(
          await signed(event, SECRET, Math.floor(Date.now() / 1000) - 3600),
          deps(),
        )
      ).status,
    ).toBe(401);
  });

  it('ignora con 200 lo que no es para nosotros (sin reintentos de Resend)', async () => {
    const d = deps();
    expect(
      await (await handleEmailInbound(await signed({ type: 'email.sent', data: {} }), d)).json(),
    ).toEqual({ ignored: 'evento no relevante' });
    expect(
      await (
        await handleEmailInbound(
          await signed({ ...event, data: { ...event.data, to: ['hola@x.com'] } }),
          d,
        )
      ).json(),
    ).toEqual({ ignored: 'no es una respuesta a KomaDeck' });
    const forbidden = deps({
      receiveReply: vi.fn(async () => {
        throw new ForbiddenError('El remitente no coincide con el cliente');
      }),
    });
    expect((await handleEmailInbound(await signed(event), forbidden)).status).toBe(200);
    expect(d.receiveReply).not.toHaveBeenCalled();
  });

  it('no notifica dos veces un email repetido y pide el contenido si no viene', async () => {
    const fetchContent = vi.fn(async () => ({ text: 'Contenido pedido a la API' }));
    const d = deps({
      fetchContent,
      receiveReply: vi.fn(async () => ({
        business_id: 'b1',
        conversation_id: 'c',
        client_name: 'M',
        duplicate: true,
      })),
    });
    await handleEmailInbound(
      await signed({ ...event, data: { ...event.data, text: undefined } }),
      d,
    );
    expect(fetchContent).toHaveBeenCalledWith('em1');
    expect(d.receiveReply).toHaveBeenCalledWith(
      token,
      'marta@example.com',
      'Contenido pedido a la API',
      '<nuevo@mail>',
    );
    expect(d.notify).not.toHaveBeenCalled();
  });
});

describe('notificaciones push (Expo)', () => {
  const target = {
    tokens: ['ExponentPushToken[a]', 'ExponentPushToken[b]'],
    settings: { messages: true, new_clients: false, social: true },
  };

  it('envía a todos los móviles y borra los desinstalados', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            data: [
              { status: 'ok' },
              { status: 'error', details: { error: 'DeviceNotRegistered' } },
            ],
          }),
        ),
    );
    const deleteTokens = vi.fn(async () => {});
    const notify = createNotifier({
      getTarget: async () => target,
      deleteTokens,
      fetch: fetchMock as unknown as typeof fetch,
    });
    const r = await notify('b1', {
      kind: 'message',
      title: 'Hola',
      body: 'x'.repeat(300),
      data: { conversationId: 'c' },
    });
    expect(r).toEqual({ sent: 1 });
    expect(deleteTokens).toHaveBeenCalledWith(['ExponentPushToken[b]']);
    const sent = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    );
    expect(sent[0]).toMatchObject({
      to: 'ExponentPushToken[a]',
      title: 'Hola',
      data: { conversationId: 'c' },
    });
    expect(sent[0].body.length).toBe(140);
  });

  it('respeta las preferencias del empresario', async () => {
    const fetchMock = vi.fn();
    const notify = createNotifier({
      getTarget: async () => target,
      deleteTokens: vi.fn(),
      fetch: fetchMock as unknown as typeof fetch,
    });
    expect(await notify('b1', { kind: 'new_client', title: 'x', body: 'y' })).toEqual({
      sent: 0,
      skipped: 'desactivado en ajustes',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Resend', () => {
  it('envía con la API REST y traduce errores', async () => {
    const ok = vi.fn(async () => new Response(JSON.stringify({ id: 're_1' }), { status: 200 }));
    expect(
      await sendWithResend(
        'key',
        { from: 'a <a@b.c>', to: 'x@y.z', subject: 's', text: 't', html: '<p>t</p>' },
        ok as unknown as typeof fetch,
      ),
    ).toEqual({ id: 're_1' });
    const bad = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ message: 'You can only send testing emails to your own email address' }),
          { status: 403 },
        ),
    );
    await expect(
      sendWithResend(
        'key',
        { from: 'a', to: 'x', subject: 's', text: 't', html: 'h' },
        bad as unknown as typeof fetch,
      ),
    ).rejects.toMatchObject({ friendly: expect.stringMatching(/modo de pruebas/) });
  });
});
