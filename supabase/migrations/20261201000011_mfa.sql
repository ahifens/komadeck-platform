-- KomaDeck · Verificación en dos pasos obligatoria para el equipo.
-- Sin el segundo paso (sesión "aal2") una cuenta no ve ni toca datos de ningún negocio.
-- Los visitantes anónimos del chat de la web no tienen cuenta: no se les pide.

create or replace function public.mfa_ok()
returns boolean language sql stable as $$
  select public.is_anonymous_user() or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

-- Todos los permisos de equipo (is_business_member / is_business_manager / is_business_owner)
-- pasan por aquí, así que también las funciones que los usan.
create or replace function public.has_business_role(p_business_id uuid, p_roles public.business_role[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id and m.user_id = auth.uid() and m.role = any (p_roles)
  ) and not public.is_anonymous_user() and public.mfa_ok();
$$;

-- Reglas restrictivas: se suman (AND) a las que ya hay en cada tabla.
do $$
declare t text;
begin
  foreach t in array array['businesses', 'works', 'work_images', 'clients', 'client_works',
    'conversations', 'messages', 'social_posts', 'push_tokens', 'business_members',
    'business_invitations', 'deadlines']
  loop
    execute format(
      'create policy "require_mfa" on public.%I as restrictive for all to authenticated
         using (public.mfa_ok()) with check (public.mfa_ok())', t);
  end loop;
end $$;

-- Subir, cambiar o borrar imágenes también exige el segundo paso.
create policy "require_mfa_insert" on storage.objects as restrictive
  for insert to authenticated with check (public.mfa_ok());
create policy "require_mfa_update" on storage.objects as restrictive
  for update to authenticated using (public.mfa_ok()) with check (public.mfa_ok());
create policy "require_mfa_delete" on storage.objects as restrictive
  for delete to authenticated using (public.mfa_ok());

-- Funciones security definer que no usan has_business_role: se envuelven con la comprobación.
create or replace function public.require_mfa()
returns void language plpgsql stable as $$
begin
  if not public.mfa_ok() then
    raise exception 'Activa la verificación en dos pasos para continuar' using errcode = '42501';
  end if;
end $$;

alter function public.my_invitations() rename to my_invitations_inner;
alter function public.accept_invitation(uuid) rename to accept_invitation_inner;
alter function public.leave_business() rename to leave_business_inner;
alter function public.register_push_token(text, text) rename to register_push_token_inner;
alter function public.unregister_push_token(text) rename to unregister_push_token_inner;
alter function public.team_usage() rename to team_usage_inner;
revoke all on function public.my_invitations_inner() from public, anon, authenticated;
revoke all on function public.accept_invitation_inner(uuid) from public, anon, authenticated;
revoke all on function public.leave_business_inner() from public, anon, authenticated;
revoke all on function public.register_push_token_inner(text, text) from public, anon, authenticated;
revoke all on function public.unregister_push_token_inner(text) from public, anon, authenticated;
revoke all on function public.team_usage_inner() from public, anon, authenticated;

create function public.my_invitations()
returns table (id uuid, business_id uuid, business_name text, role public.business_role, invited_by_name text, expires_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_mfa();
  return query select * from public.my_invitations_inner();
end $$;

create function public.accept_invitation(p_invitation_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  perform public.require_mfa();
  return public.accept_invitation_inner(p_invitation_id);
end $$;

create function public.leave_business()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_mfa();
  perform public.leave_business_inner();
end $$;

create function public.register_push_token(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_mfa();
  perform public.register_push_token_inner(p_token, p_platform);
end $$;

create function public.unregister_push_token(p_token text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_mfa();
  perform public.unregister_push_token_inner(p_token);
end $$;

create function public.team_usage()
returns table (
  members integer, pending_invitations integer, included_members integer, extra_members integer,
  extra_member_cents integer, extra_total_cents integer, base_plan_cents integer,
  total_cents integer, currency text, period text
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_mfa();
  return query select * from public.team_usage_inner();
end $$;

revoke all on function public.my_invitations() from public, anon;
revoke all on function public.accept_invitation(uuid) from public, anon;
revoke all on function public.leave_business() from public, anon;
revoke all on function public.register_push_token(text, text) from public, anon;
revoke all on function public.unregister_push_token(text) from public, anon;
revoke all on function public.team_usage() from public, anon;
grant execute on function public.my_invitations() to authenticated;
grant execute on function public.accept_invitation(uuid) to authenticated;
grant execute on function public.leave_business() to authenticated;
grant execute on function public.register_push_token(text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;
grant execute on function public.team_usage() to authenticated;
