// Email de invitación al equipo. La invitación ya la ha creado la app (RPC invite_member);
// esta función solo avisa por correo. Sin RESEND_API_KEY → modo simulado.
import { z } from 'zod';
import { escapeHtml } from '../_shared/komadeck/email/index.ts';
import { bearerToken, json, readJson } from '../_shared/http.ts';
import { ResendError, type OutgoingEmail } from '../_shared/resend.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

export type InvitationContext = {
  email: string;
  role: 'admin' | 'member';
  businessName: string;
  inviterName: string;
};

export type TeamInviteDeps = {
  getUser: (token: string) => Promise<{ id: string; isAnonymous: boolean } | null>;
  /** Solo si quien llama es dueño o administrador del negocio de la invitación y sigue pendiente. */
  loadInvitation: (invitationId: string, userId: string) => Promise<InvitationContext | null>;
  sendEmail?: (email: OutgoingEmail) => Promise<{ id: string }>;
  config: { from: string; webUrl: string };
  log?: (msg: string, extra?: unknown) => void;
};

export function invitationEmail(ctx: InvitationContext, webUrl: string) {
  const role = ctx.role === 'admin' ? 'administrador/a' : 'miembro del equipo';
  const subject = `${ctx.inviterName} te invita a ${ctx.businessName} en KomaDeck`;
  const steps = [
    'Descarga la app KomaDeck en tu móvil.',
    `Regístrate con este mismo email: ${ctx.email}`,
    `Pulsa «Unirme» en la invitación de ${ctx.businessName}.`,
  ];
  const text = `¡Hola!\n\n${ctx.inviterName} te ha invitado a unirte a ${ctx.businessName} en KomaDeck como ${role}.\n\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\nLa invitación caduca en 14 días.\n\n${webUrl}`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#F8F9FA;font-family:Arial,Helvetica,sans-serif;color:#140E2E;font-size:16px;line-height:1.5">
<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:20px;padding:28px">
<p style="margin:0 0 14px"><strong>${escapeHtml(ctx.inviterName)}</strong> te ha invitado a unirte a <strong>${escapeHtml(ctx.businessName)}</strong> en KomaDeck como ${role}.</p>
<ol style="margin:0 0 14px;padding-left:20px">${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>
<p style="margin:0;color:#646075;font-size:14px">La invitación caduca en 14 días.</p>
</div></body></html>`;
  return { subject, text, html };
}

export async function handleTeamInvite(req: Request, deps: TeamInviteDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, CORS);
  const token = bearerToken(req);
  const user = token ? await deps.getUser(token) : null;
  if (!user || user.isAnonymous) return json({ error: 'Inicia sesión de nuevo.' }, 401, CORS);

  const parsed = z.object({ invitationId: z.uuid() }).safeParse(await readJson(req, 1_000));
  if (!parsed.success) return json({ error: 'Petición no válida' }, 422, CORS);
  const ctx = await deps.loadInvitation(parsed.data.invitationId, user.id);
  if (!ctx) return json({ error: 'Invitación no encontrada' }, 404, CORS);

  if (!deps.sendEmail) return json({ ok: true, delivery: 'simulated' }, 200, CORS);
  const { subject, text, html } = invitationEmail(ctx, deps.config.webUrl);
  try {
    await deps.sendEmail({
      from: deps.config.from.replace('{business}', ctx.businessName.replace(/[<>"]/g, '')),
      to: ctx.email,
      subject,
      text,
      html,
    });
    return json({ ok: true, delivery: 'sent' }, 200, CORS);
  } catch (e) {
    deps.log?.('team-invite: error de Resend', e);
    const error =
      e instanceof ResendError ? e.friendly : 'No se pudo enviar el email de invitación.';
    // La invitación existe igualmente: basta con que la persona se registre con ese email.
    return json({ ok: false, delivery: 'failed', error }, 200, CORS);
  }
}
