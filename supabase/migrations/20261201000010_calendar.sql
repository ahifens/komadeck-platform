-- KomaDeck · Calendario de plazos del estudio, con un color por persona.

-- ─── Color de cada miembro en el calendario ──────────────────────────────
-- Paleta en packages/shared/src/types/calendar.ts (memberColors).
alter table public.business_members
  add column color text not null default 'rosa'
    check (color in ('rosa', 'naranja', 'cian', 'violeta', 'verde', 'ambar', 'azul', 'marron'));

-- Al entrar alguien nuevo se le da el primer color que nadie use en el estudio.
create or replace function public.assign_member_color()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_palette text[] := array['rosa', 'naranja', 'cian', 'violeta', 'verde', 'ambar', 'azul', 'marron'];
  v_count int;
begin
  select coalesce(
    (select c from unnest(v_palette) with ordinality as p(c, i)
      where c not in (select m.color from public.business_members m where m.business_id = new.business_id)
      order by i limit 1),
    v_palette[1 + (select count(*)::int from public.business_members m where m.business_id = new.business_id) % 8]
  ) into new.color;
  return new;
end;
$$;
create trigger business_members_color before insert on public.business_members
  for each row execute function public.assign_member_color();

-- Miembros ya existentes: colores por orden de llegada.
with ranked as (
  select business_id, user_id, row_number() over (partition by business_id order by created_at, user_id) as n
  from public.business_members
)
update public.business_members m
set color = (array['rosa', 'naranja', 'cian', 'violeta', 'verde', 'ambar', 'azul', 'marron'])[1 + (r.n - 1)::int % 8]
from ranked r where r.business_id = m.business_id and r.user_id = m.user_id;

-- Cambiar el color: cada persona el suyo; dueño y administradores, el de cualquiera.
create or replace function public.set_member_color(p_user_id uuid, p_color text)
returns void language plpgsql security definer set search_path = public as $$
declare v_business uuid;
begin
  select m.business_id into v_business from public.business_members m where m.user_id = p_user_id;
  if v_business is null or not public.is_business_member(v_business) then
    raise exception 'Esa persona no está en tu equipo';
  end if;
  if p_user_id <> auth.uid() and not public.is_business_manager(v_business) then
    raise exception 'Solo el dueño o un administrador pueden cambiar el color de otra persona';
  end if;
  update public.business_members set color = p_color where user_id = p_user_id;
end;
$$;
revoke all on function public.set_member_color(uuid, text) from public, anon;
grant execute on function public.set_member_color(uuid, text) to authenticated;

-- ─── Plazos ──────────────────────────────────────────────────────────────
create table public.deadlines (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  due_date date not null,
  notes text check (char_length(notes) <= 1000),
  assignee_id uuid references auth.users (id) on delete set null,
  client_id uuid references public.clients (id) on delete set null,
  done boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index deadlines_business_date_idx on public.deadlines (business_id, due_date);
create trigger deadlines_updated_at before update on public.deadlines
  for each row execute function public.set_updated_at();

-- La persona asignada y el cliente deben ser del mismo estudio.
create or replace function public.check_deadline_refs()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.assignee_id is not null and not exists (
    select 1 from public.business_members m where m.user_id = new.assignee_id and m.business_id = new.business_id
  ) then
    raise exception 'La persona asignada no es de tu equipo';
  end if;
  if new.client_id is not null and not exists (
    select 1 from public.clients c where c.id = new.client_id and c.business_id = new.business_id
  ) then
    raise exception 'El cliente debe ser del mismo negocio';
  end if;
  return new;
end;
$$;
create trigger deadlines_refs before insert or update on public.deadlines
  for each row execute function public.check_deadline_refs();

alter table public.deadlines enable row level security;
create policy "member_all_deadlines" on public.deadlines
  for all to authenticated
  using (public.is_business_member(business_id)) with check (public.is_business_member(business_id));

-- Tiempo real: el calendario se actualiza en los móviles de todo el estudio.
alter publication supabase_realtime add table public.deadlines;
