-- KomaDeck · Panel de administración protegido con PIN de 6 dígitos.
-- Dueño y administradores necesitan desbloquear el panel con su PIN para cambiar el negocio
-- (perfil, fondo, redes, logo/portada) y gestionar el equipo (invitar, expulsar, roles,
-- colores de otros). El desbloqueo dura 10 minutos. Se comprueba aquí, no solo en la app.
--   · El PIN se guarda con bcrypt; nunca en claro.
--   · 5 intentos fallidos bloquean 15 minutos.
--   · ¿PIN olvidado? Se puede crear uno nuevo sin el anterior durante 10 minutos después de
--     verificar el código de dos pasos (vuelve a iniciar sesión).

create table public.admin_pins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pin_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  unlocked_until timestamptz,
  updated_at timestamptz not null default now()
);
-- Sin políticas: solo se usa a través de las funciones de abajo.
alter table public.admin_pins enable row level security;

create or replace function public.admin_unlocked()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admin_pins p where p.user_id = auth.uid() and p.unlocked_until > now()
  );
$$;

create or replace function public.require_admin_unlocked()
returns void language plpgsql stable as $$
begin
  if not public.admin_unlocked() then
    raise exception 'Desbloquea el panel de administración con tu PIN' using errcode = '42501';
  end if;
end $$;

-- ¿Ha verificado el código de dos pasos hace menos de 10 minutos?
create or replace function public.recent_mfa()
returns boolean language sql stable as $$
  select exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
    where a ->> 'method' = 'totp'
      and (a ->> 'timestamp')::numeric > extract(epoch from now()) - 600
  );
$$;

-- Mismo criterio que adminPinProblem() en packages/shared.
create or replace function public.admin_pin_problem(p_pin text)
returns text language plpgsql immutable as $$
declare
  seq text := '01234567890';
  rev text := '09876543210';
begin
  if p_pin is null or p_pin !~ '^\d{6}$' then return 'El PIN tiene que tener 6 números'; end if;
  if p_pin ~ '^(\d)\1{5}$' or position(p_pin in seq) > 0 or position(p_pin in rev) > 0
     or p_pin ~ '^(\d\d)\1\1$' or p_pin ~ '^(\d\d\d)\1$' then
    return 'Ese PIN es muy fácil de adivinar. Evita repeticiones y secuencias';
  end if;
  return null;
end $$;

-- Solo dueño o administrador, con la verificación en dos pasos hecha.
create or replace function public.require_manager()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_mfa();
  if not exists (
    select 1 from public.business_members m where m.user_id = auth.uid() and m.role in ('owner', 'admin')
  ) then
    raise exception 'Solo el dueño o un administrador tienen panel de administración' using errcode = '42501';
  end if;
end $$;

create or replace function public.admin_pin_status()
returns table (has_pin boolean, unlocked_until timestamptz, locked_until timestamptz, can_reset boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_manager();
  return query
    select p.user_id is not null,
           case when p.unlocked_until > now() then p.unlocked_until end,
           case when p.locked_until > now() then p.locked_until end,
           public.recent_mfa()
    from (select 1) one
    left join public.admin_pins p on p.user_id = auth.uid();
end $$;

-- Intento fallido: suma y bloquea al quinto. Devuelve el mensaje para la app.
create or replace function public.admin_pin_fail()
returns text language plpgsql security definer set search_path = public as $$
declare v_attempts integer;
begin
  update public.admin_pins set failed_attempts = failed_attempts + 1, updated_at = now()
   where user_id = auth.uid() returning failed_attempts into v_attempts;
  if v_attempts >= 5 then
    update public.admin_pins set failed_attempts = 0, locked_until = now() + interval '15 minutes',
           unlocked_until = null
     where user_id = auth.uid();
    return 'PIN incorrecto. Has hecho 5 intentos: el panel queda bloqueado 15 minutos';
  end if;
  return format('PIN incorrecto. Te quedan %s intentos', 5 - v_attempts);
end $$;

create or replace function public.unlock_admin(p_pin text)
returns table (ok boolean, message text, unlocked_until timestamptz)
language plpgsql security definer set search_path = public as $$
declare p public.admin_pins%rowtype;
begin
  perform public.require_manager();
  select * into p from public.admin_pins a where a.user_id = auth.uid() for update;
  if p.user_id is null then
    return query select false, 'Primero crea tu PIN de administración', null::timestamptz; return;
  end if;
  if p.locked_until > now() then
    return query select false, format('Demasiados intentos. Vuelve a probar a las %s',
      to_char(p.locked_until at time zone 'Europe/Madrid', 'HH24:MI')), null::timestamptz;
    return;
  end if;
  if p.pin_hash = extensions.crypt(coalesce(p_pin, ''), p.pin_hash) then
    update public.admin_pins a set failed_attempts = 0, locked_until = null,
           unlocked_until = now() + interval '10 minutes', updated_at = now()
     where a.user_id = auth.uid();
    return query select true, 'Panel desbloqueado', now() + interval '10 minutes'; return;
  end if;
  return query select false, public.admin_pin_fail(), null::timestamptz;
end $$;

-- Crear o cambiar el PIN. Para cambiarlo hace falta el actual, salvo justo después de
-- verificar el código de dos pasos (PIN olvidado).
create or replace function public.set_admin_pin(p_new text, p_current text default null)
returns table (ok boolean, message text, unlocked_until timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  p public.admin_pins%rowtype;
  v_problem text := public.admin_pin_problem(p_new);
begin
  perform public.require_manager();
  if v_problem is not null then
    return query select false, v_problem, null::timestamptz; return;
  end if;
  select * into p from public.admin_pins a where a.user_id = auth.uid() for update;
  if p.user_id is not null and not public.recent_mfa() then
    if p.locked_until > now() then
      return query select false, 'Demasiados intentos. Espera unos minutos', null::timestamptz; return;
    end if;
    if p_current is null or p.pin_hash <> extensions.crypt(p_current, p.pin_hash) then
      return query select false, public.admin_pin_fail(), null::timestamptz; return;
    end if;
  end if;
  insert into public.admin_pins as a (user_id, pin_hash, unlocked_until)
  values (auth.uid(), extensions.crypt(p_new, extensions.gen_salt('bf', 10)), now() + interval '10 minutes')
  on conflict (user_id) do update
    set pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = null,
        unlocked_until = excluded.unlocked_until, updated_at = now();
  return query select true, 'PIN guardado', now() + interval '10 minutes';
end $$;

create or replace function public.lock_admin()
returns void language sql security definer set search_path = public as $$
  update public.admin_pins set unlocked_until = null where user_id = auth.uid();
$$;

revoke all on function public.admin_pin_status() from public, anon;
revoke all on function public.unlock_admin(text) from public, anon;
revoke all on function public.set_admin_pin(text, text) from public, anon;
revoke all on function public.lock_admin() from public, anon;
revoke all on function public.admin_pin_fail() from public, anon, authenticated;
grant execute on function public.admin_pin_status() to authenticated;
grant execute on function public.unlock_admin(text) to authenticated;
grant execute on function public.set_admin_pin(text, text) to authenticated;
grant execute on function public.lock_admin() to authenticated;

-- ─── Lo que exige el panel desbloqueado ──────────────────────────────────
-- Datos del negocio: todo menos los avisos (notification_settings), que son de cada día.
create or replace function public.businesses_require_admin()
returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated'
     and (to_jsonb(new) - 'notification_settings' - 'updated_at')
         is distinct from (to_jsonb(old) - 'notification_settings' - 'updated_at') then
    perform public.require_admin_unlocked();
  end if;
  return new;
end $$;
create trigger businesses_require_admin before update on public.businesses
  for each row execute function public.businesses_require_admin();

create policy "require_admin_delete" on public.businesses as restrictive
  for delete to authenticated using (public.admin_unlocked());

-- Logo, portada y fondo.
create policy "require_admin_logos_insert" on storage.objects as restrictive
  for insert to authenticated with check (bucket_id <> 'logos' or public.admin_unlocked());
create policy "require_admin_logos_update" on storage.objects as restrictive
  for update to authenticated
  using (bucket_id <> 'logos' or public.admin_unlocked())
  with check (bucket_id <> 'logos' or public.admin_unlocked());
create policy "require_admin_logos_delete" on storage.objects as restrictive
  for delete to authenticated using (bucket_id <> 'logos' or public.admin_unlocked());

-- Invitaciones (anular una).
create policy "require_admin_invitations_write" on public.business_invitations as restrictive
  for delete to authenticated using (public.admin_unlocked());

-- Gestión del equipo.
alter function public.remove_member(uuid) rename to remove_member_inner;
revoke all on function public.remove_member_inner(uuid) from public, anon, authenticated;
create function public.remove_member(p_user_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin_unlocked();
  return public.remove_member_inner(p_user_id);
end $$;

create or replace function public.set_member_role(p_user_id uuid, p_role public.business_role)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_mfa();
  perform public.require_admin_unlocked();
  perform public.set_member_role_inner(p_user_id, p_role);
end $$;

create or replace function public.invite_member(p_email text, p_role public.business_role default 'member')
returns public.business_invitations language plpgsql security definer set search_path = public as $$
begin
  perform public.require_mfa();
  perform public.require_admin_unlocked();
  return public.invite_member_inner(p_email, p_role);
end $$;

-- El color propio se cambia sin PIN; el de otra persona, con el panel desbloqueado.
alter function public.set_member_color(uuid, text) rename to set_member_color_inner;
revoke all on function public.set_member_color_inner(uuid, text) from public, anon, authenticated;
create function public.set_member_color(p_user_id uuid, p_color text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user_id <> auth.uid() and public.is_business_manager(
       (select m.business_id from public.business_members m where m.user_id = p_user_id)) then
    perform public.require_admin_unlocked();
  end if;
  perform public.set_member_color_inner(p_user_id, p_color);
end $$;

revoke all on function public.remove_member(uuid) from public, anon;
revoke all on function public.set_member_color(uuid, text) from public, anon;
grant execute on function public.remove_member(uuid) to authenticated;
grant execute on function public.set_member_color(uuid, text) to authenticated;
