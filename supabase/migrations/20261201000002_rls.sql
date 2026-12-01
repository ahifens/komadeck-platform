-- KomaDeck · Row Level Security
-- Reglas:
--   · Cada empresario solo ve y modifica los datos de su negocio.
--   · El público lee negocios publicados (vía vista public_businesses) y trabajos publicados.
--   · El visitante (usuario anónimo de Supabase) lee/escribe solo en sus conversaciones de chat.
--   · Las altas desde la web (formulario, inicio de chat) pasan por Edge Functions con service_role.

-- ─── Funciones auxiliares (security definer: no dependen de la RLS de otras tablas) ─
create or replace function public.is_anonymous_user()
returns boolean language sql stable as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
$$;

create or replace function public.is_business_owner(p_business_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.businesses b
    where b.id = p_business_id and b.owner_id = auth.uid()
  ) and not public.is_anonymous_user();
$$;

create or replace function public.is_business_public(p_business_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.businesses b where b.id = p_business_id and b.published);
$$;

create or replace function public.is_work_public(p_work_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.works w join public.businesses b on b.id = w.business_id
    where w.id = p_work_id and w.published and b.published
  );
$$;

create or replace function public.is_conversation_visitor(p_conversation_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id and c.visitor_id = auth.uid() and c.channel = 'chat'
  );
$$;

-- ─── Activar RLS en todas las tablas ─────────────────────────────────────
alter table public.businesses enable row level security;
alter table public.works enable row level security;
alter table public.work_images enable row level security;
alter table public.clients enable row level security;
alter table public.client_works enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.social_posts enable row level security;
alter table public.push_tokens enable row level security;
alter table public.rate_limits enable row level security; -- sin políticas: solo service_role

-- ─── businesses ───────────────────────────────────────────────────────────
-- El público NO lee la tabla (contiene owner_id, ajustes…): usa la vista public_businesses.
create policy "owner_select_business" on public.businesses
  for select to authenticated using (owner_id = auth.uid());
create policy "owner_insert_business" on public.businesses
  for insert to authenticated
  with check (owner_id = auth.uid() and not public.is_anonymous_user() and is_demo = false);
create policy "owner_update_business" on public.businesses
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "owner_delete_business" on public.businesses
  for delete to authenticated using (owner_id = auth.uid());

-- Vista pública con solo las columnas seguras.
create view public.public_businesses
with (security_barrier = true) as
  select id, name, slug, tagline, description, logo_url, cover_url, sector, city,
         contact_email, phone, website, social_links, is_demo, created_at
  from public.businesses
  where published;
grant select on public.public_businesses to anon, authenticated;

-- ─── works ────────────────────────────────────────────────────────────────
create policy "public_select_works" on public.works
  for select to anon, authenticated using (published and public.is_business_public(business_id));
create policy "owner_all_works" on public.works
  for all to authenticated
  using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));

-- ─── work_images ──────────────────────────────────────────────────────────
create policy "public_select_work_images" on public.work_images
  for select to anon, authenticated using (public.is_work_public(work_id));
create policy "owner_all_work_images" on public.work_images
  for all to authenticated
  using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));

-- ─── clients / client_works (solo propietario) ───────────────────────────
create policy "owner_all_clients" on public.clients
  for all to authenticated
  using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));
create policy "owner_all_client_works" on public.client_works
  for all to authenticated
  using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));

-- ─── conversations ────────────────────────────────────────────────────────
create policy "owner_all_conversations" on public.conversations
  for all to authenticated
  using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));
-- El visitante solo LEE su conversación de chat (la crea la Edge Function chat-start).
create policy "visitor_select_conversation" on public.conversations
  for select to authenticated using (channel = 'chat' and visitor_id = auth.uid());

-- ─── messages ─────────────────────────────────────────────────────────────
create policy "owner_select_messages" on public.messages
  for select to authenticated using (public.is_business_owner(business_id));
create policy "owner_insert_messages" on public.messages
  for insert to authenticated
  with check (author = 'business' and public.is_business_owner(business_id));
create policy "owner_update_messages" on public.messages
  for update to authenticated
  using (public.is_business_owner(business_id)) with check (public.is_business_owner(business_id));

create policy "visitor_select_messages" on public.messages
  for select to authenticated using (public.is_conversation_visitor(conversation_id));
create policy "visitor_insert_messages" on public.messages
  for insert to authenticated
  with check (author = 'client' and public.is_conversation_visitor(conversation_id)
              and attachments = '[]'::jsonb and email_message_id is null and read_at is null);

-- ─── social_posts (lectura del propietario; escritura vía Edge Functions) ─
create policy "owner_select_social_posts" on public.social_posts
  for select to authenticated using (public.is_business_owner(business_id));

-- ─── push_tokens ──────────────────────────────────────────────────────────
create policy "owner_all_push_tokens" on public.push_tokens
  for all to authenticated
  using (user_id = auth.uid() and public.is_business_owner(business_id))
  with check (user_id = auth.uid() and public.is_business_owner(business_id));

-- ─── Permisos de funciones ───────────────────────────────────────────────
revoke execute on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;
revoke execute on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
