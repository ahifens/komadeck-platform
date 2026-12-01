-- KomaDeck · Alta de contactos desde la web (formulario y, en la Fase 4, chat)
-- La llaman SOLO las Edge Functions (service_role) después de validar y aplicar antispam.

create or replace function public.submit_contact(
  p_business_slug text,
  p_name text,
  p_email text,
  p_message text,
  p_phone text default null,
  p_origin public.contact_origin default 'form',
  p_visitor_id uuid default null
)
returns table (business_id uuid, client_id uuid, conversation_id uuid, message_id uuid, is_new_client boolean)
language plpgsql security definer set search_path = public as $$
declare
  v_business_id uuid;
  v_client_id uuid;
  v_conversation_id uuid;
  v_message_id uuid;
  v_new boolean := false;
  v_channel public.channel := case when p_origin = 'chat' then 'chat'::public.channel else 'email'::public.channel end;
  v_email text := lower(trim(p_email));
begin
  if p_origin not in ('form', 'chat') then
    raise exception 'Origen no válido: %', p_origin using errcode = '22023';
  end if;
  if p_origin = 'chat' and p_visitor_id is null then
    raise exception 'El chat necesita un visitante' using errcode = '22023';
  end if;

  select b.id into v_business_id from public.businesses b where b.slug = p_business_slug and b.published;
  if v_business_id is null then
    raise exception 'Negocio no encontrado' using errcode = 'P0002';
  end if;

  -- Cliente: se vincula por email dentro del negocio.
  select c.id into v_client_id from public.clients c
   where c.business_id = v_business_id and lower(c.email) = v_email
   for update;

  if v_client_id is null then
    insert into public.clients (business_id, name, email, phone, origin)
    values (v_business_id, left(trim(p_name), 120), v_email, nullif(trim(p_phone), ''), p_origin)
    returning id into v_client_id;
    v_new := true;
  else
    -- Completa el teléfono si no lo teníamos; un cliente "perdido" que vuelve pasa a "nuevo".
    update public.clients c
       set phone = coalesce(c.phone, nullif(trim(p_phone), '')),
           status = case when c.status = 'lost' then 'new'::public.client_status else c.status end
     where c.id = v_client_id;
  end if;

  -- Conversación: reutiliza la última del mismo canal (y del mismo visitante en el chat).
  select cv.id into v_conversation_id from public.conversations cv
   where cv.client_id = v_client_id and cv.channel = v_channel
     and (v_channel = 'email' or cv.visitor_id = p_visitor_id)
   order by cv.last_message_at desc
   limit 1;

  if v_conversation_id is null then
    insert into public.conversations (business_id, client_id, channel, subject, visitor_id)
    values (
      v_business_id, v_client_id, v_channel,
      case when v_channel = 'email' then 'Mensaje desde tu web' end,
      case when v_channel = 'chat' then p_visitor_id end
    )
    returning id into v_conversation_id;
  end if;

  insert into public.messages (conversation_id, business_id, author, body)
  values (v_conversation_id, v_business_id, 'client', trim(p_message))
  returning id into v_message_id;

  return query select v_business_id, v_client_id, v_conversation_id, v_message_id, v_new;
end $$;

revoke execute on function public.submit_contact(text, text, text, text, text, public.contact_origin, uuid)
  from public, anon, authenticated;
grant execute on function public.submit_contact(text, text, text, text, text, public.contact_origin, uuid)
  to service_role;
