import { describe, expect, it, vi } from 'vitest';
import {
  handleSocialPublish,
  socialText,
  type SocialPublishDeps,
  type WorkForSocial,
} from '../../functions/social-publish/handler.ts';
import {
  handleSocialCallback,
  type SocialCallbackDeps,
} from '../../functions/social-callback/handler.ts';
import { hmacHex } from '../../functions/_shared/hmac.ts';

const owner = { id: 'u1', isAnonymous: false };
const WORK_ID = 'c0000000-0000-4000-8000-000000000001';
const req = (body: unknown) =>
  new Request('https://x/fn', {
    method: 'POST',
    headers: { authorization: 'Bearer t', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

const work = (o: Partial<WorkForSocial> = {}): WorkForSocial => ({
  id: WORK_ID,
  title: 'Cocina abierta',
  description: 'Isla de roble',
  social_text: null,
  slug: 'cocina-abierta',
  published: true,
  publish_to_social: true,
  imageUrls: ['https://cdn/x/1.jpg', 'https://cdn/x/2.jpg'],
  business: {
    id: 'b1',
    name: 'Estudio Lumen',
    slug: 'estudio-lumen',
    connected_networks: ['instagram', 'facebook'],
  },
  existing: [],
  ...o,
});

describe('social-publish', () => {
  const deps = (o: Partial<SocialPublishDeps> = {}): SocialPublishDeps => ({
    getUser: vi.fn(async () => owner),
    loadWork: vi.fn(async () => work()),
    markPending: vi.fn(async () => {}),
    markError: vi.fn(async () => {}),
    postToMake: vi.fn(async () => {}),
    tokenFor: (id) => hmacHex('secreto', `social:${id}`),
    config: {
      webUrl: 'https://komadeck.app',
      callbackUrl: 'https://x.supabase.co/functions/v1/social-callback',
    },
    ...o,
  });

  it('envía a Make un payload sencillo con una bandera por red', async () => {
    const d = deps();
    const res = await handleSocialPublish(req({ workId: WORK_ID }), d);
    expect(await res.json()).toEqual({ ok: true, networks: ['instagram', 'facebook'] });
    expect(d.markPending).toHaveBeenCalledWith(
      expect.anything(),
      ['instagram', 'facebook'],
      'Cocina abierta\n\nIsla de roble',
    );
    expect(d.postToMake).toHaveBeenCalledWith(
      expect.objectContaining({
        work_id: WORK_ID,
        link: 'https://komadeck.app/estudio-lumen/trabajos/cocina-abierta',
        image_url: 'https://cdn/x/1.jpg',
        instagram: true,
        facebook: true,
        linkedin: false,
        callback_token: await hmacHex('secreto', `social:${WORK_ID}`),
      }),
    );
  });

  it('no vuelve a publicar en redes ya publicadas o en curso; sí reintenta las que fallaron', async () => {
    const existing = [
      { network: 'instagram' as const, status: 'published' as const },
      { network: 'facebook' as const, status: 'error' as const },
    ];
    const d = deps({ loadWork: vi.fn(async () => work({ existing })) });
    expect(await (await handleSocialPublish(req({ workId: WORK_ID }), d)).json()).toEqual({
      ok: true,
      networks: ['facebook'],
    });
    const d2 = deps({ loadWork: vi.fn(async () => work({ existing })) });
    await handleSocialPublish(req({ workId: WORK_ID, retry: ['instagram', 'linkedin'] }), d2);
    expect(d2.markPending).toHaveBeenCalledWith(
      expect.anything(),
      ['instagram'],
      expect.any(String),
    ); // linkedin no está conectada
  });

  it('Instagram sin fotos queda en error; el resto sigue', async () => {
    const d = deps({ loadWork: vi.fn(async () => work({ imageUrls: [] })) });
    await handleSocialPublish(req({ workId: WORK_ID }), d);
    expect(d.markError).toHaveBeenCalledWith(
      WORK_ID,
      ['instagram'],
      'Instagram necesita al menos una foto.',
    );
    expect(d.markPending).toHaveBeenCalledWith(expect.anything(), ['facebook'], expect.any(String));
  });

  it('sin Make configurado o si Make falla, deja un error explicativo', async () => {
    const off = deps({ postToMake: undefined });
    await handleSocialPublish(req({ workId: WORK_ID }), off);
    expect(off.markError).toHaveBeenCalledWith(
      WORK_ID,
      ['instagram', 'facebook'],
      expect.stringMatching(/MAKE_SETUP/),
    );
    const down = deps({
      postToMake: vi.fn(async () => {
        throw new Error('500');
      }),
    });
    expect((await handleSocialPublish(req({ workId: WORK_ID }), down)).status).toBe(502);
    expect(down.markError).toHaveBeenCalledWith(
      WORK_ID,
      ['instagram', 'facebook'],
      expect.stringMatching(/activado/),
    );
  });

  it('solo trabajos propios, publicados y con la opción activada', async () => {
    expect(
      (
        await handleSocialPublish(
          req({ workId: WORK_ID }),
          deps({ loadWork: vi.fn(async () => null) }),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await handleSocialPublish(
          req({ workId: WORK_ID }),
          deps({ loadWork: vi.fn(async () => work({ published: false })) }),
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await handleSocialPublish(
          req({ workId: WORK_ID }),
          deps({ getUser: vi.fn(async () => null) }),
        )
      ).status,
    ).toBe(401);
  });

  it('usa el texto escrito por el empresario si existe', () => {
    expect(socialText({ title: 'T', description: 'D', social_text: '  Mi texto  ' })).toBe(
      'Mi texto',
    );
    expect(socialText({ title: 'T', description: null, social_text: null })).toBe('T');
  });
});

describe('social-callback', () => {
  const deps = (o: Partial<SocialCallbackDeps> = {}): SocialCallbackDeps => ({
    tokenFor: (id) => hmacHex('secreto', `social:${id}`),
    update: vi.fn(async () => ({ business_id: 'b1', title: 'Cocina abierta' })),
    notify: vi.fn(async () => ({ sent: 1 })),
    ...o,
  });
  const body = async (o: object = {}) => ({
    work_id: WORK_ID,
    network: 'instagram',
    status: 'published',
    url: 'https://instagram.com/p/abc',
    token: await hmacHex('secreto', `social:${WORK_ID}`),
    ...o,
  });

  it('actualiza el estado y avisa al empresario', async () => {
    const d = deps();
    expect((await handleSocialCallback(req(await body()), d)).status).toBe(200);
    expect(d.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'published', url: 'https://instagram.com/p/abc' }),
    );
    expect(d.notify).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({ kind: 'social', title: 'Publicado en Instagram ✓' }),
    );
  });

  it('acepta errores de Make y url vacía', async () => {
    const d = deps();
    await handleSocialCallback(
      req(await body({ status: 'error', url: '', error: 'Token de Facebook caducado' })),
      d,
    );
    expect(d.notify).toHaveBeenCalledWith(
      'b1',
      expect.objectContaining({
        title: 'No se pudo publicar en Instagram',
        body: 'Token de Facebook caducado',
      }),
    );
  });

  it('rechaza tokens falsos, de otro trabajo o datos incompletos', async () => {
    expect(
      (await handleSocialCallback(req(await body({ token: 'f'.repeat(64) })), deps())).status,
    ).toBe(401);
    const otherToken = await hmacHex('secreto', 'social:c0000000-0000-4000-8000-000000000002');
    expect(
      (await handleSocialCallback(req(await body({ token: otherToken })), deps())).status,
    ).toBe(401);
    const res = await handleSocialCallback(req({ work_id: WORK_ID }), deps());
    expect(res.status).toBe(422);
    expect(JSON.stringify(await res.json())).toContain('network');
  });
});
