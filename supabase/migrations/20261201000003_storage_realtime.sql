-- KomaDeck · Storage y Realtime

-- ─── Buckets ──────────────────────────────────────────────────────────────
-- works: imágenes de trabajos (lectura pública). Ruta: {business_id}/{work_id}/{fichero}
-- logos: logo y portada del negocio (lectura pública). Ruta: {business_id}/{fichero}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('works', 'works', true, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('logos', 'logos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;

-- Primer segmento de la ruta como uuid (o null si no lo es).
create or replace function public.storage_business_id(p_name text)
returns uuid language plpgsql immutable as $$
begin
  return (storage.foldername(p_name))[1]::uuid;
exception when others then
  return null;
end $$;

create policy "public_read_brand_buckets" on storage.objects
  for select to anon, authenticated using (bucket_id in ('works', 'logos'));

create policy "owner_insert_brand_buckets" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('works', 'logos') and public.is_business_owner(public.storage_business_id(name)));

create policy "owner_update_brand_buckets" on storage.objects
  for update to authenticated
  using (bucket_id in ('works', 'logos') and public.is_business_owner(public.storage_business_id(name)))
  with check (bucket_id in ('works', 'logos') and public.is_business_owner(public.storage_business_id(name)));

create policy "owner_delete_brand_buckets" on storage.objects
  for delete to authenticated
  using (bucket_id in ('works', 'logos') and public.is_business_owner(public.storage_business_id(name)));

-- ─── Realtime ─────────────────────────────────────────────────────────────
-- Realtime respeta la RLS de SELECT: cada suscriptor solo recibe sus filas.
alter publication supabase_realtime add table public.messages, public.conversations, public.social_posts;
