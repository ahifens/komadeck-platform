// Edge Function: email de invitación al equipo. Secretos: RESEND_API_KEY (opcional), EMAIL_FROM, WEB_URL.
import { createAdminClient, membershipOf, userFromToken } from '../_shared/supabase-admin.ts';
import { sendWithResend } from '../_shared/resend.ts';
import { handleTeamInvite } from './handler.ts';

const admin = createAdminClient();
const apiKey = Deno.env.get('RESEND_API_KEY');

type InvRow = {
  email: string;
  role: 'admin' | 'member';
  business_id: string;
  accepted_at: string | null;
  businesses: { name: string };
};

Deno.serve((req) =>
  handleTeamInvite(req, {
    getUser: userFromToken(admin),
    loadInvitation: async (invitationId, userId) => {
      const me = await membershipOf(admin, userId);
      if (!me || me.role === 'member') return null;
      const { data } = await admin
        .from('business_invitations')
        .select('email, role, business_id, accepted_at, businesses!inner(name)')
        .eq('id', invitationId)
        .maybeSingle();
      const inv = data as unknown as InvRow | null;
      if (!inv || inv.business_id !== me.business_id || inv.accepted_at) return null;
      const { data: inviter } = await admin
        .from('business_members')
        .select('full_name, email')
        .eq('user_id', userId)
        .single();
      return {
        email: inv.email,
        role: inv.role,
        businessName: inv.businesses.name,
        inviterName: inviter?.full_name || inviter?.email || 'Tu equipo',
      };
    },
    sendEmail: apiKey ? (email) => sendWithResend(apiKey, email) : undefined,
    config: {
      from: Deno.env.get('EMAIL_FROM') ?? '{business} vía KomaDeck <onboarding@resend.dev>',
      webUrl: Deno.env.get('WEB_URL') ?? 'http://localhost:3000',
    },
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
