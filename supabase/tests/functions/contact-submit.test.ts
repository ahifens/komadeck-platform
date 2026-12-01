import { describe, expect, it, vi } from 'vitest';
import {
  BusinessNotFoundError,
  handleContact,
  LIMITS,
  type ContactDeps,
} from '../../functions/contact-submit/handler.ts';

const ORIGIN = 'https://komadeck.app';
const NOW = 1_700_000_000_000;

function deps(overrides: Partial<ContactDeps> = {}): ContactDeps {
  return {
    allowedOrigins: [ORIGIN, 'http://localhost:3000'],
    rateLimit: vi.fn(async () => true),
    submitContact: vi.fn(async () => ({
      business_id: 'b',
      client_id: 'c',
      conversation_id: 'v',
      is_new_client: true,
    })),
    now: () => NOW,
    ...overrides,
  };
}

const valid = {
  businessSlug: 'estudio-lumen-demo',
  name: 'Marta',
  email: 'Marta@Example.com',
  message: 'Hola, quiero información sobre una reforma.',
  acceptPrivacy: true,
  website_url: '',
  startedAt: NOW - 15_000,
};

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://x.supabase.co/functions/v1/contact-submit', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: ORIGIN,
      'x-forwarded-for': '1.2.3.4, 10.0.0.1',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('contact-submit', () => {
  it('responde al preflight CORS con el origen permitido', async () => {
    const res = await handleContact(
      new Request('https://x/f', { method: 'OPTIONS', headers: { origin: ORIGIN } }),
      deps(),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });

  it('rechaza orígenes no permitidos y métodos distintos de POST', async () => {
    expect(
      (await handleContact(post(valid, { origin: 'https://malo.example' }), deps())).status,
    ).toBe(403);
    expect(
      (await handleContact(new Request('https://x/f', { method: 'GET' }), deps())).status,
    ).toBe(405);
  });

  it('guarda un envío válido con el email normalizado', async () => {
    const d = deps();
    const res = await handleContact(post(valid), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(d.submitContact).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'marta@example.com', name: 'Marta' }),
    );
  });

  it('descarta en silencio el campo trampa relleno o los envíos demasiado rápidos', async () => {
    for (const body of [
      { ...valid, website_url: 'http://spam' },
      { ...valid, startedAt: NOW - 300 },
    ]) {
      const d = deps();
      const res = await handleContact(post(body), d);
      expect(res.status).toBe(200);
      expect(d.submitContact).not.toHaveBeenCalled();
      expect(d.rateLimit).not.toHaveBeenCalled();
    }
  });

  it('devuelve errores por campo (422) y exige aceptar la privacidad', async () => {
    const res = await handleContact(post({ ...valid, email: 'no', acceptPrivacy: false }), deps());
    expect(res.status).toBe(422);
    const body = (await res.json()) as { fieldErrors: Record<string, string> };
    expect(body.fieldErrors.email).toBe('Escribe un email válido');
    expect(body.fieldErrors.acceptPrivacy).toMatch(/política de privacidad/);
  });

  it('rechaza JSON no válido o demasiado grande', async () => {
    expect((await handleContact(post('{no-json'), deps())).status).toBe(400);
    expect(
      (await handleContact(post({ ...valid, message: 'x'.repeat(30_000) }), deps())).status,
    ).toBe(413);
  });

  it('aplica los límites de envío sin guardar IPs ni emails en claro', async () => {
    const rateLimit = vi.fn(async (key: string) => !key.startsWith('contact:ip:'));
    const d = deps({ rateLimit });
    const res = await handleContact(post(valid), d);
    expect(res.status).toBe(429);
    expect(d.submitContact).not.toHaveBeenCalled();
    const keys = rateLimit.mock.calls.map((c) => c[0] as string);
    expect(keys.join()).not.toContain('1.2.3.4');
    expect(keys.join()).not.toContain('marta@example.com');
    expect(rateLimit).toHaveBeenCalledWith(
      expect.stringMatching(/^contact:ip:[0-9a-f]{24}$/),
      LIMITS.perIpPerHour,
      3600,
    );
  });

  it('404 si el negocio no existe; 500 genérico ante otros fallos', async () => {
    const notFound = deps({
      submitContact: vi.fn(async () => {
        throw new BusinessNotFoundError();
      }),
    });
    expect((await handleContact(post(valid), notFound)).status).toBe(404);
    const boom = deps({
      submitContact: vi.fn(async () => {
        throw new Error('db caída');
      }),
      log: vi.fn(),
    });
    const res = await handleContact(post(valid), boom);
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('db caída');
  });

  it('un fallo al notificar no impide confirmar el envío', async () => {
    const d = deps({
      notify: vi.fn(async () => {
        throw new Error('push caído');
      }),
      log: vi.fn(),
    });
    expect((await handleContact(post(valid), d)).status).toBe(200);
    expect(d.log).toHaveBeenCalled();
  });
});
