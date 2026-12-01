-- KomaDeck · Fase 4: chat, correo y notificaciones push
--
-- Todos los mensajes de clientes entran por Edge Functions (formulario, chat, email),
-- que validan, aplican antispam y avisan al empresario con una notificación push.

-- ─── Estado de entrega de los correos enviados ───────────────────────────
alter table public.messages
  add column delivery_status text check (delivery_status in ('sent', 'simulated', 'failed')),
  add column delivery_error text check (char_length(delivery_error) <= 500);

-- Un mismo email entrante no se guarda dos veces (Resend puede reintentar el webhook).
create unique index messages_conversation_email_uidx
  on public.messages (conversation_id, email_message_id) where email_message_id is not null;

-- ─── El visitante ya no inserta directamente: usa la Edge Function chat-send ─
drop policy if exists "visitor_insert_messages" on public.messages;

-- Mensaje del visitante en su conversación de chat (llamada por chat-send con service_role).
create or replace function public.visitor_send_message(p_conversation_id uuid, p_visitor_id uuid, p_body text)
returns table (business_id uuid, client_id uuid, message_id uuid)
language plpgsql security definer set search_path = public as $$
declare
  v_conv public.conversations%rowtype;
  v_id uuid;
begin
  select * into v_conv from public.conversations c
   where c.id = p_conversation_id and c.channel = 'chat' and c.visitor_id = p_visitor_id;
  if v_conv.id is null then
    raise exception 'Conversación no encontrada' using errcode = 'P0002';
  end if;
  insert into public.messages (conversation_id, business_id, author, body)
  values (v_conv.id, v_conv.business_id, 'client', trim(p_body))
  returning id into v_id;
  return query select v_conv.business_id, v_conv.client_id, v_id;
end $$;

-- Respuesta de un cliente por email (llamada por email-inbound con service_role).
-- Se localiza la conversación por el token de la dirección reply+<token>@… y solo se
-- acepta si el remitente es el email del cliente (evita que terceros inyecten mensajes).
create or replace function public.receive_email_reply(
  p_reply_token text,
  p_from_email text,
  p_body text,
  p_email_message_id text
)
returns table (business_id uuid, client_id uuid, conversation_id uuid, message_id uuid, duplicate boolean)
language plpgsql security definer set search_path = public as $$
declare
  v_conv public.conversations%rowtype;
  v_client_email text;
  v_id uuid;
begin
  select * into v_conv from public.conversations c where c.reply_token = p_reply_token and c.channel = 'email';
  if v_conv.id is null then
    raise exception 'Conversación no encontrada' using errcode = 'P0002';
  end if;

  select lower(cl.email) into v_client_email from public.clients cl where cl.id = v_conv.client_id;
  if v_client_email is distinct from lower(trim(p_from_email)) then
    raise exception 'El remitente no coincide con el cliente' using errcode = '42501';
  end if;

  select m.id into v_id from public.messages m
   where m.conversation_id = v_conv.id and m.email_message_id = p_email_message_id;
  if v_id is not null then
    return query select v_conv.business_id, v_conv.client_id, v_conv.id, v_id, true;
    return;
  end if;

  insert into public.messages (conversation_id, business_id, author, body, email_message_id)
  values (v_conv.id, v_conv.business_id, 'client', left(trim(p_body), 5000), p_email_message_id)
  returning id into v_id;

  -- Un cliente "perdido" que vuelve a escribir pasa a "nuevo".
  update public.clients set status = 'new' where id = v_conv.client_id and status = 'lost';

  return query select v_conv.business_id, v_conv.client_id, v_conv.id, v_id, false;
end $$;

-- Registra el token push de este dispositivo para el negocio del usuario.
-- security definer: si el token estaba asociado a otra cuenta (mismo móvil), se reasigna.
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
  select id into v_business from public.businesses where owner_id = auth.uid();
  if v_business is null then
    raise exception 'Primero crea tu negocio' using errcode = 'P0002';
  end if;
  insert into public.push_tokens (user_id, business_id, token, platform)
  values (auth.uid(), v_business, p_token, p_platform)
  on conflict (token) do update
    set user_id = excluded.user_id, business_id = excluded.business_id,
        platform = excluded.platform, last_seen_at = now();
end $$;

create or replace function public.unregister_push_token(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;

revoke execute on function public.visitor_send_message(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.receive_email_reply(text, text, text, text) from public, anon, authenticated;
grant execute on function public.visitor_send_message(uuid, uuid, text) to service_role;
grant execute on function public.receive_email_reply(text, text, text, text) to service_role;
revoke execute on function public.register_push_token(text, text) from public, anon;
revoke execute on function public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;
