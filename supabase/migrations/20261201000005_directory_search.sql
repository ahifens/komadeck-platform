-- KomaDeck · Buscador del directorio (ignora mayúsculas y tildes)

create or replace function public.normalize_text(t text)
returns text language sql immutable parallel safe as $$
  select translate(lower(coalesce(t, '')),
    'áàäâãéèëêíìïîóòöôõúùüûñç',
    'aaaaaeeeeiiiiooooouuuunc');
$$;

-- Devuelve negocios publicados que coinciden con el texto, sector y ciudad,
-- más el total (para paginar). Los demo van al final.
create or replace function public.search_businesses(
  p_query text default null,
  p_sector text default null,
  p_city text default null,
  p_limit integer default 24,
  p_offset integer default 0
)
returns table (
  id uuid, name text, slug text, tagline text, logo_url text, cover_url text,
  sector text, city text, is_demo boolean, created_at timestamptz, total_count bigint
)
language sql stable security definer set search_path = public as $$
  with terms as (
    select unnest(string_to_array(public.normalize_text(trim(coalesce(p_query, ''))), ' ')) as term
  ),
  filtered as (
    select b.* from public.businesses b
    where b.published
      and (p_sector is null or public.normalize_text(b.sector) = public.normalize_text(p_sector))
      and (p_city is null or public.normalize_text(b.city) = public.normalize_text(p_city))
      and not exists (
        select 1 from terms t
        where t.term <> ''
          and position(t.term in public.normalize_text(
                concat_ws(' ', b.name, b.tagline, b.sector, b.city, b.description))) = 0
      )
  )
  select f.id, f.name, f.slug, f.tagline, f.logo_url, f.cover_url, f.sector, f.city, f.is_demo, f.created_at,
         count(*) over () as total_count
  from filtered f
  order by f.is_demo asc, f.created_at desc
  limit least(greatest(p_limit, 1), 48) offset greatest(p_offset, 0);
$$;

-- Valores para los filtros del directorio.
create or replace function public.directory_facets()
returns table (kind text, value text, total bigint)
language sql stable security definer set search_path = public as $$
  select 'sector', sector, count(*) from public.businesses where published and sector is not null group by sector
  union all
  select 'city', city, count(*) from public.businesses where published and city is not null group by city
  order by 1, 3 desc, 2;
$$;

grant execute on function public.search_businesses(text, text, text, integer, integer) to anon, authenticated;
grant execute on function public.directory_facets() to anon, authenticated;
