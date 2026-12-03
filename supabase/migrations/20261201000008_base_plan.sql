-- KomaDeck · Plan base: 15 €/mes con 5 miembros incluidos; +2 €/mes por miembro extra.
alter table public.pricing add column base_plan_cents integer not null default 1500 check (base_plan_cents >= 0);
update public.pricing set base_plan_cents = 1500;

-- team_usage() pasa a devolver también el plan base y el total mensual.
drop function public.team_usage();
create function public.team_usage()
returns table (
  members integer,
  pending_invitations integer,
  included_members integer,
  extra_members integer,
  extra_member_cents integer,
  extra_total_cents integer,
  base_plan_cents integer,
  total_cents integer,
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
         p.base_plan_cents,
         p.base_plan_cents + greatest(c.members - p.included_members, 0) * p.extra_member_cents,
         p.currency, p.period
  from counts c cross join public.pricing p
  where exists (select 1 from mine);
$$;
revoke execute on function public.team_usage() from public, anon;
grant execute on function public.team_usage() to authenticated;
