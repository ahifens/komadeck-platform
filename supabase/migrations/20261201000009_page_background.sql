-- KomaDeck · Fondo personalizable de la página pública.
-- background_preset: color de fondo predefinido o 'imagen' (usa background_url, ruta en el bucket "logos").
alter table public.businesses
  add column background_preset text not null default 'claro'
    check (background_preset in ('claro', 'papel', 'rosa', 'cielo', 'salvia', 'arena', 'imagen')),
  add column background_url text,
  add constraint businesses_background_image_check
    check (background_preset <> 'imagen' or background_url is not null);

-- La vista pública expone también el fondo (columnas añadidas al final).
create or replace view public.public_businesses
with (security_barrier = true) as
  select id, name, slug, tagline, description, logo_url, cover_url, sector, city,
         contact_email, phone, website, social_links, is_demo, created_at,
         background_preset, background_url
  from public.businesses
  where published;
