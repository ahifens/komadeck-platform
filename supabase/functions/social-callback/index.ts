// Edge Function: Make informa del resultado de cada publicación. Secreto: MAKE_CALLBACK_SECRET.
import { adminNotifier, createAdminClient } from '../_shared/supabase-admin.ts';
import { hmacHex } from '../_shared/hmac.ts';
import { handleSocialCallback } from './handler.ts';

const admin = createAdminClient();
const notify = await adminNotifier(admin);
const secret = Deno.env.get('MAKE_CALLBACK_SECRET') ?? '';

Deno.serve((req) =>
  handleSocialCallback(req, {
    tokenFor: (workId) => hmacHex(secret, `social:${workId}`),
    update: async (cb) => {
      const { data } = await admin
        .from('social_posts')
        .update({
          status: cb.status,
          url: cb.url ?? null,
          external_id: cb.external_id ?? null,
          error: cb.status === 'error' ? (cb.error ?? 'Error en Make') : null,
        })
        .eq('work_id', cb.work_id)
        .eq('network', cb.network)
        .select('business_id, works!inner(title)')
        .maybeSingle();
      const row = data as unknown as { business_id: string; works: { title: string } } | null;
      return row ? { business_id: row.business_id, title: row.works.title } : null;
    },
    notify,
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
