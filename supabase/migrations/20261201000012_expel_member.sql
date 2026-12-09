-- KomaDeck · Expulsar a un miembro del equipo.
-- · Exige verificación en dos pasos (como el resto de funciones del equipo).
-- · Sus plazos pendientes del calendario quedan "Sin asignar" para que nadie los pierda.
-- · Devuelve cuántos plazos se han liberado (para avisar en la app).

drop function public.remove_member(uuid);
create function public.remove_member(p_user_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_business uuid;
  v_my_role public.business_role;
  v_target public.business_role;
  v_freed integer;
begin
  perform public.require_mfa();
  select m.business_id, m.role into v_business, v_my_role from public.business_members m where m.user_id = auth.uid();
  select m.role into v_target from public.business_members m where m.user_id = p_user_id and m.business_id = v_business;
  if v_target is null then
    raise exception 'Esa persona no está en tu equipo' using errcode = 'P0002';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Para salir tú, usa "Salir del equipo"' using errcode = '22023';
  end if;
  if v_target = 'owner' then
    raise exception 'No se puede expulsar al dueño' using errcode = '42501';
  end if;
  if not (v_my_role = 'owner' or (v_my_role = 'admin' and v_target = 'member')) then
    raise exception 'No tienes permiso para expulsar a esta persona' using errcode = '42501';
  end if;
  update public.deadlines set assignee_id = null
   where business_id = v_business and assignee_id = p_user_id and not done;
  get diagnostics v_freed = row_count;
  delete from public.push_tokens where user_id = p_user_id and business_id = v_business;
  delete from public.business_members where user_id = p_user_id and business_id = v_business;
  return v_freed;
end $$;
revoke all on function public.remove_member(uuid) from public, anon;
grant execute on function public.remove_member(uuid) to authenticated;

-- Cambiar roles e invitar también exigen el segundo paso.
alter function public.set_member_role(uuid, public.business_role) rename to set_member_role_inner;
alter function public.invite_member(text, public.business_role) rename to invite_member_inner;
revoke all on function public.set_member_role_inner(uuid, public.business_role) from public, anon, authenticated;
revoke all on function public.invite_member_inner(text, public.business_role) from public, anon, authenticated;

create function public.set_member_role(p_user_id uuid, p_role public.business_role)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_mfa();
  perform public.set_member_role_inner(p_user_id, p_role);
end $$;

create function public.invite_member(p_email text, p_role public.business_role default 'member')
returns public.business_invitations language plpgsql security definer set search_path = public as $$
begin
  perform public.require_mfa();
  return public.invite_member_inner(p_email, p_role);
end $$;

revoke all on function public.set_member_role(uuid, public.business_role) from public, anon;
revoke all on function public.invite_member(text, public.business_role) from public, anon;
grant execute on function public.set_member_role(uuid, public.business_role) to authenticated;
grant execute on function public.invite_member(text, public.business_role) to authenticated;
