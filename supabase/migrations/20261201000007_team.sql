-- KomaDeck · Equipos: varias personas trabajan en la misma empresa con su propia cuenta.
--
-- Roles:
--   owner  (dueño)          → todo, incluido borrar el negocio y cambiar roles
--   admin  (administrador)  → todo menos borrar el negocio y cambiar roles; invita y quita empleados
--   member (empleado)       → trabajos, clientes y mensajes; no edita el negocio ni el equipo
--
-- Cada cuenta pertenece a UNA empresa (la app trabaja con un único negocio activo).
-- Invitación por email: el empleado se registra con ese email y acepta desde la app.

create type public.business_role as enum ('owner', 'admin', 'member');

create table public.business_members (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null unique references auth.users (id) on delete cascade,
  role public.business_role not null default 'member',
  email text,
  full_name text,
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index business_members_business_idx on public.business_members (business_id);

create table public.business_invitations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.business_role not null default 'member' check (role <> 'owner'),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz
);
create unique index business_invitations_pending_uidx
  on public.business_invitations (business_id, lower(email)) where accepted_at is null;

-- ─── El dueño actual de cada negocio pasa a ser miembro "owner" ──────────
insert into public.business_members (business_id, user_id, role, email, full_name)
select b.id, b.owner_id, 'owner', u.email, u.raw_user_meta_data ->> 'full_name'
from public.businesses b join auth.users u on u.id = b.owner_id
on conflict do nothing;

-- Al crear un negocio, su creador entra como dueño (falla si ya pertenece a otra empresa).
create or replace function public.businesses_add_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.business_members (business_id, user_id, role, email, full_name)
  select new.id, new.owner_id, 'owner', u.email, u.raw_user_meta_data ->> 'full_name'
  from auth.users u where u.id = new.owner_id;
  return new;
exception when unique_violation then
  raise exception 'Ya perteneces a otra empresa. Sal de ese equipo antes de crear un negocio.' using errcode = '23505';
end $$;
create trigger businesses_add_owner after insert on public.businesses
  for each row execute function public.businesses_add_owner();

-- ─── Funciones de permisos ────────────────────────────────────────────────
create or replace function public.has_business_role(p_business_id uuid, p_roles public.business_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id and m.user_id = auth.uid() and m.role = any (p_roles)
  ) and not public.is_anonymous_user();
$$;

create or replace function public.is_business_member(p_business_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_business_role(p_business_id, array['owner', 'admin', 'member']::public.business_role[]);
$$;

create or replace function public.is_business_manager(p_business_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_business_role(p_business_id, array['owner', 'admin']::public.business_role[]);
$$;

-- Compatibilidad: las funciones antiguas pasan a significar "miembro del equipo".
create or replace function public.is_business_owner(p_business_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_business_member(p_business_id);
$$;

-- ─── Reglas (RLS) por miembro y rol ───────────────────────────────────────
drop policy "owner_select_business" on public.businesses;
drop policy "owner_update_business" on public.businesses;
drop policy "owner_delete_business" on public.businesses;
create policy "member_select_business" on public.businesses
  for select to authenticated using (public.is_business_member(id));
create policy "manager_update_business" on public.businesses
  for update to authenticated using (public.is_business_manager(id)) with check (public.is_business_manager(id));
create policy "owner_delete_business" on public.businesses
  for delete to authenticated using (public.has_business_role(id, array['owner']::public.business_role[]));

-- works, work_images, clients, client_works, conversations, messages, social_posts y
-- push_tokens ya usan is_business_owner(), que ahora significa "miembro": no cambian.

-- Logos y portada: solo dueño y administradores. Fotos de trabajos: todo el equipo.
drop policy "owner_insert_brand_buckets" on storage.objects;
drop policy "owner_update_brand_buckets" on storage.objects;
drop policy "owner_delete_brand_buckets" on storage.objects;
create policy "team_insert_brand_buckets" on storage.objects
  for insert to authenticated
  with check (
    (bucket_id = 'works' and public.is_business_member(public.storage_business_id(name)))
    or (bucket_id = 'logos' and public.is_business_manager(public.storage_business_id(name)))
  );
create policy "team_update_brand_buckets" on storage.objects
  for update to authenticated
  using (
    (bucket_id = 'works' and public.is_business_member(public.storage_business_id(name)))
    or (bucket_id = 'logos' and public.is_business_manager(public.storage_business_id(name)))
  )
  with check (
    (bucket_id = 'works' and public.is_business_member(public.storage_business_id(name)))
    or (bucket_id = 'logos' and public.is_business_manager(public.storage_business_id(name)))
  );
create policy "team_delete_brand_buckets" on storage.objects
  for delete to authenticated
  using (
    (bucket_id = 'works' and public.is_business_member(public.storage_business_id(name)))
    or (bucket_id = 'logos' and public.is_business_manager(public.storage_business_id(name)))
  );

alter table public.business_members enable row level security;
alter table public.business_invitations enable row level security;

-- El equipo se ve entre sí; los cambios van por funciones (con sus reglas de rol).
create policy "member_select_members" on public.business_members
  for select to authenticated using (public.is_business_member(business_id));
create policy "manager_select_invitations" on public.business_invitations
  for select to authenticated using (public.is_business_manager(business_id));
create policy "manager_delete_invitations" on public.business_invitations
  for delete to authenticated using (public.is_business_manager(business_id) and accepted_at is null);

-- ─── Invitar ──────────────────────────────────────────────────────────────
create or replace function public.invite_member(p_email text, p_role public.business_role default 'member')
returns public.business_invitations
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid;
  v_my_role public.business_role;
  v_email text := lower(trim(p_email));
  v_inv public.business_invitations;
begin
  select m.business_id, m.role into v_business, v_my_role
  from public.business_members m where m.user_id = auth.uid();
  if v_business is null or v_my_role not in ('owner', 'admin') or public.is_anonymous_user() then
    raise exception 'Solo el dueño o un administrador pueden invitar' using errcode = '42501';
  end if;
  if p_role = 'owner' then
    raise exception 'No se puede invitar como dueño' using errcode = '22023';
  end if;
  if p_role = 'admin' and v_my_role <> 'owner' then
    raise exception 'Solo el dueño puede invitar administradores' using errcode = '42501';
  end if;
  if exists (select 1 from public.business_members m where m.business_id = v_business and lower(m.email) = v_email) then
    raise exception 'Esa persona ya está en tu equipo' using errcode = '23505';
  end if;

  -- Reinvitar renueva la invitación pendiente.
  delete from public.business_invitations i
   where i.business_id = v_business and lower(i.email) = v_email and i.accepted_at is null;
  insert into public.business_invitations (business_id, email, role, invited_by)
  values (v_business, v_email, p_role, auth.uid())
  returning * into v_inv;
  return v_inv;
end $$;

-- Invitaciones pendientes para el email de la cuenta (las ve el invitado).
create or replace function public.my_invitations()
returns table (id uuid, business_id uuid, business_name text, role public.business_role, invited_by_name text, expires_at timestamptz)
language sql stable security definer set search_path = public as $$
  select i.id, i.business_id, b.name, i.role,
         (select coalesce(m.full_name, m.email) from public.business_members m where m.user_id = i.invited_by),
         i.expires_at
  from public.business_invitations i
  join public.businesses b on b.id = i.business_id
  where i.accepted_at is null
    and i.expires_at > now()
    and lower(i.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    and not public.is_anonymous_user()
  order by i.created_at desc;
$$;

create or replace function public.accept_invitation(p_invitation_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_inv public.business_invitations%rowtype;
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null or public.is_anonymous_user() or v_email = '' then
    raise exception 'Necesitas iniciar sesión' using errcode = '42501';
  end if;
  select * into v_inv from public.business_invitations i where i.id = p_invitation_id for update;
  if v_inv.id is null or v_inv.accepted_at is not null or v_inv.expires_at <= now() then
    raise exception 'La invitación no existe o ha caducado. Pide que te inviten de nuevo.' using errcode = 'P0002';
  end if;
  if lower(v_inv.email) <> v_email then
    raise exception 'Esta invitación es para otro email' using errcode = '42501';
  end if;
  if exists (select 1 from public.business_members m where m.user_id = auth.uid()) then
    raise exception 'Ya perteneces a una empresa' using errcode = '23505';
  end if;

  insert into public.business_members (business_id, user_id, role, email, full_name)
  values (v_inv.business_id, auth.uid(), v_inv.role, v_email, auth.jwt() -> 'user_metadata' ->> 'full_name');
  update public.business_invitations set accepted_at = now() where id = v_inv.id;
  return v_inv.business_id;
end $$;

-- ─── Gestionar el equipo ──────────────────────────────────────────────────
create or replace function public.remove_member(p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_business uuid;
  v_my_role public.business_role;
  v_target public.business_role;
begin
  select m.business_id, m.role into v_business, v_my_role from public.business_members m where m.user_id = auth.uid();
  select m.role into v_target from public.business_members m where m.user_id = p_user_id and m.business_id = v_business;
  if v_target is null then
    raise exception 'Esa persona no está en tu equipo' using errcode = 'P0002';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Para salir tú, usa "Salir del equipo"' using errcode = '22023';
  end if;
  if v_target = 'owner' then
    raise exception 'No se puede quitar al dueño' using errcode = '42501';
  end if;
  if not (v_my_role = 'owner' or (v_my_role = 'admin' and v_target = 'member')) then
    raise exception 'No tienes permiso para quitar a esta persona' using errcode = '42501';
  end if;
  delete from public.push_tokens where user_id = p_user_id and business_id = v_business;
  delete from public.business_members where user_id = p_user_id and business_id = v_business;
end $$;

create or replace function public.set_member_role(p_user_id uuid, p_role public.business_role)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_business uuid;
begin
  select m.business_id into v_business from public.business_members m where m.user_id = auth.uid() and m.role = 'owner';
  if v_business is null then
    raise exception 'Solo el dueño puede cambiar roles' using errcode = '42501';
  end if;
  if p_role = 'owner' or p_user_id = auth.uid() then
    raise exception 'El dueño no se puede cambiar desde aquí' using errcode = '22023';
  end if;
  update public.business_members set role = p_role where user_id = p_user_id and business_id = v_business;
  if not found then
    raise exception 'Esa persona no está en tu equipo' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.leave_business()
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.business_members where user_id = auth.uid() and role = 'owner') then
    raise exception 'El dueño no puede salir del equipo' using errcode = '42501';
  end if;
  delete from public.push_tokens where user_id = auth.uid();
  delete from public.business_members where user_id = auth.uid();
end $$;

-- Tokens push: se registran para la empresa a la que pertenece la cuenta.
create or replace function public.register_push_token(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_business uuid;
begin
  if auth.uid() is null or public.is_anonymous_user() then
    raise exception 'Necesitas iniciar sesión' using errcode = '42501';
  end if;
  if p_token !~ '^(Exponent|Expo)PushToken\[.+\]$' then
    raise exception 'Token push no válido' using errcode = '22023';
  end if;
  select business_id into v_business from public.business_members where user_id = auth.uid();
  if v_business is null then
    raise exception 'Primero crea tu negocio o únete a uno' using errcode = 'P0002';
  end if;
  insert into public.push_tokens (user_id, business_id, token, platform)
  values (auth.uid(), v_business, p_token, p_platform)
  on conflict (token) do update
    set user_id = excluded.user_id, business_id = excluded.business_id,
        platform = excluded.platform, last_seen_at = now();
end $$;

revoke execute on function public.invite_member(text, public.business_role) from public, anon;
revoke execute on function public.my_invitations() from public, anon;
revoke execute on function public.accept_invitation(uuid) from public, anon;
revoke execute on function public.remove_member(uuid) from public, anon;
revoke execute on function public.set_member_role(uuid, public.business_role) from public, anon;
revoke execute on function public.leave_business() from public, anon;
grant execute on function public.invite_member(text, public.business_role) to authenticated;
grant execute on function public.my_invitations() to authenticated;
grant execute on function public.accept_invitation(uuid) to authenticated;
grant execute on function public.remove_member(uuid) to authenticated;
grant execute on function public.set_member_role(uuid, public.business_role) to authenticated;
grant execute on function public.leave_business() to authenticated;

-- ─── Tarifa por miembros ──────────────────────────────────────────────────
-- El plan base incluye N miembros (dueño incluido); cada miembro extra cuesta X al mes.
-- Configuración global: solo se cambia desde Supabase (SQL Editor), no desde la app.
-- ⚠️ Esto calcula y muestra el coste; cobrarlo requiere una pasarela de pago (p. ej. Stripe).
create table public.pricing (
  id boolean primary key default true check (id),
  included_members integer not null default 5 check (included_members >= 1),
  extra_member_cents integer not null default 200 check (extra_member_cents >= 0),
  currency text not null default 'EUR',
  period text not null default 'month' check (period in ('month', 'year'))
);
insert into public.pricing default values;
alter table public.pricing enable row level security;
create policy "authenticated_read_pricing" on public.pricing for select to authenticated using (true);

-- Uso del equipo y coste extra del negocio de la cuenta.
create or replace function public.team_usage()
returns table (
  members integer,
  pending_invitations integer,
  included_members integer,
  extra_members integer,
  extra_member_cents integer,
  extra_total_cents integer,
  currency text,
  period text
)
language sql stable security definer set search_path = public as $$
  with mine as (select business_id from public.business_members where user_id = auth.uid()),
  counts as (
    select
      (select count(*)::int from public.business_members m where m.business_id = (select business_id from mine)) as members,
      (select count(*)::int from public.business_invitations i
        where i.business_id = (select business_id from mine) and i.accepted_at is null and i.expires_at > now()) as pending
  )
  select c.members, c.pending, p.included_members,
         greatest(c.members - p.included_members, 0),
         p.extra_member_cents,
         greatest(c.members - p.included_members, 0) * p.extra_member_cents,
         p.currency, p.period
  from counts c cross join public.pricing p
  where exists (select 1 from mine);
$$;
revoke execute on function public.team_usage() from public, anon;
grant execute on function public.team_usage() to authenticated;
