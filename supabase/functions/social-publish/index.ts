// Edge Function: enviar un trabajo a Make para publicarlo en redes.
// Secretos: MAKE_WEBHOOK_URL, MAKE_CALLBACK_SECRET, WEB_URL.
import { createAdminClient, membershipOf, userFromToken } from '../_shared/supabase-admin.ts';
import { hmacHex } from '../_shared/hmac.ts';
import { handleSocialPublish, type Network, type WorkForSocial } from './handler.ts';

const admin = createAdminClient();
const makeUrl = Deno.env.get('MAKE_WEBHOOK_URL');
const secret = Deno.env.get('MAKE_CALLBACK_SECRET') ?? '';
const supabaseUrl = Deno.env.get('SUPABASE_URL')!.replace(/\/$/, '');
const webUrl = Deno.env.get('WEB_URL') ?? 'http://localhost:3000';

function imageUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  if (path.startsWith('demo/')) return `${webUrl.replace(/\/$/, '')}/${path}`;
  return `${supabaseUrl}/storage/v1/object/public/works/${path}`;
}

type WorkRow = Omit<WorkForSocial, 'imageUrls' | 'business' | 'existing'> & {
  businesses: {
    id: string;
    name: string;
    slug: string;
    connected_networks: Network[];
  };
  work_images: { storage_path: string; position: number }[];
  social_posts: { network: Network; status: 'pending' | 'published' | 'error' }[];
};

Deno.serve((req) =>
  handleSocialPublish(req, {
    getUser: userFromToken(admin),
    loadWork: async (workId, userId) => {
      const { data } = await admin
        .from('works')
        .select(
          'id, title, description, social_text, slug, published, publish_to_social, businesses!inner(id, name, slug, connected_networks), work_images(storage_path, position), social_posts(network, status)',
        )
        .eq('id', workId)
        .maybeSingle();
      const w = data as unknown as WorkRow | null;
      if (!w || (await membershipOf(admin, userId))?.business_id !== w.businesses.id) return null; // solo su equipo
      return {
        id: w.id,
        title: w.title,
        description: w.description,
        social_text: w.social_text,
        slug: w.slug,
        published: w.published,
        publish_to_social: w.publish_to_social,
        imageUrls: [...w.work_images]
          .sort((a, b) => a.position - b.position)
          .map((i) => imageUrl(i.storage_path)),
        business: {
          id: w.businesses.id,
          name: w.businesses.name,
          slug: w.businesses.slug,
          connected_networks: w.businesses.connected_networks,
        },
        existing: w.social_posts,
      };
    },
    markPending: async (work, networks, text) => {
      const { error } = await admin.from('social_posts').upsert(
        networks.map((network) => ({
          work_id: work.id,
          business_id: work.business.id,
          network,
          status: 'pending',
          text,
          error: null,
          url: null,
        })),
        { onConflict: 'work_id,network' },
      );
      if (error) throw error;
    },
    markError: async (workId, networks, error) => {
      // Si la fila no existe aún (p. ej. Instagram sin foto), la creamos con el error.
      const { data: w } = await admin.from('works').select('business_id').eq('id', workId).single();
      await admin.from('social_posts').upsert(
        networks.map((network) => ({
          work_id: workId,
          business_id: w!.business_id,
          network,
          status: 'error',
          error,
        })),
        { onConflict: 'work_id,network' },
      );
    },
    postToMake: makeUrl
      ? async (payload) => {
          const res = await fetch(makeUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (!res.ok) throw new Error(`Make respondió ${res.status}`);
        }
      : undefined,
    tokenFor: (workId) => hmacHex(secret, `social:${workId}`),
    config: { webUrl, callbackUrl: `${supabaseUrl}/functions/v1/social-callback` },
    log: (msg, extra) => console.error(msg, extra ?? ''),
  }),
);
