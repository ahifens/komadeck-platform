import { revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { createKomaClient } from '@komadeck/shared/supabase';
import { env } from '@/lib/env';
import { decideRevalidation } from '@/lib/revalidate';

/**
 * POST /api/revalidate
 *  - App: Authorization: Bearer <token de sesión de Supabase>  → revalida su negocio.
 *  - Webhook: x-revalidate-secret: <REVALIDATE_SECRET> + {"tags": ["business:mi-slug"]}
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const decision = await decideRevalidation(req.headers, body, {
    secret: process.env.REVALIDATE_SECRET,
    slugForToken: async (token) => {
      if (env.useFixtures) return null;
      const sb = createKomaClient(env.supabaseUrl, env.supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
      const { data: user } = await sb.auth.getUser(token);
      if (!user.user) return null;
      // RLS: con el token del usuario solo se ve su propio negocio.
      const { data } = await sb
        .from('businesses')
        .select('slug')
        .eq('owner_id', user.user.id)
        .maybeSingle();
      return data?.slug ?? null;
    },
  });

  if (decision.status !== 200)
    return NextResponse.json({ error: decision.error }, { status: decision.status });
  for (const tag of decision.tags) revalidateTag(tag, 'max');
  return NextResponse.json({ revalidated: decision.tags, now: Date.now() });
}
