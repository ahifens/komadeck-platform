import { describe, expect, it, vi } from 'vitest';
import {
  handleTeamInvite,
  invitationEmail,
  type TeamInviteDeps,
} from '../../functions/team-invite/handler.ts';
import { ResendError } from '../../functions/_shared/resend.ts';

const req = (body: unknown) =>
  new Request('https://x/fn', {
    method: 'POST',
    headers: { authorization: 'Bearer t' },
    body: JSON.stringify(body),
  });
const ID = '20000000-0000-4000-8000-000000000001';
const ctx = {
  email: 'nora@example.com',
  role: 'member' as const,
  businessName: 'Estudio <Lumen>',
  inviterName: 'Lucía',
};
const deps = (o: Partial<TeamInviteDeps> = {}): TeamInviteDeps => ({
  getUser: vi.fn(async () => ({ id: 'u1', isAnonymous: false })),
  loadInvitation: vi.fn(async () => ctx),
  sendEmail: vi.fn(async () => ({ id: 're_1' })),
  config: {
    from: '{business} vía KomaDeck <onboarding@resend.dev>',
    webUrl: 'https://komadeck.app',
  },
  ...o,
});

describe('team-invite', () => {
  it('envía el email con los pasos para unirse', async () => {
    const d = deps();
    expect(await (await handleTeamInvite(req({ invitationId: ID }), d)).json()).toEqual({
      ok: true,
      delivery: 'sent',
    });
    expect(d.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'nora@example.com',
        subject: 'Lucía te invita a Estudio <Lumen> en KomaDeck',
        from: 'Estudio Lumen vía KomaDeck <onboarding@resend.dev>',
      }),
    );
  });

  it('escapa el HTML y explica que debe registrarse con ese email', () => {
    const { html, text } = invitationEmail(ctx, 'https://komadeck.app');
    expect(html).toContain('Estudio &lt;Lumen&gt;');
    expect(text).toContain('Regístrate con este mismo email: nora@example.com');
  });

  it('modo simulado sin clave; si Resend falla la invitación sigue siendo válida', async () => {
    expect(
      await (
        await handleTeamInvite(req({ invitationId: ID }), deps({ sendEmail: undefined }))
      ).json(),
    ).toEqual({ ok: true, delivery: 'simulated' });
    const err = new ResendError('x', 403, 'Resend está en modo de pruebas');
    const res = await handleTeamInvite(
      req({ invitationId: ID }),
      deps({
        sendEmail: vi.fn(async () => {
          throw err;
        }),
      }),
    );
    expect(await res.json()).toEqual({
      ok: false,
      delivery: 'failed',
      error: 'Resend está en modo de pruebas',
    });
  });

  it('solo dueño/administrador de esa empresa (404 en otro caso) y con sesión', async () => {
    expect(
      (
        await handleTeamInvite(
          req({ invitationId: ID }),
          deps({ loadInvitation: vi.fn(async () => null) }),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await handleTeamInvite(
          req({ invitationId: ID }),
          deps({ getUser: vi.fn(async () => null) }),
        )
      ).status,
    ).toBe(401);
  });
});
