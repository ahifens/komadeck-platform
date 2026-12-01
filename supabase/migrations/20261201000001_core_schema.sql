-- KomaDeck · Esquema principal
-- Identificadores en inglés; la interfaz traduce los valores (ver packages/shared).

-- ─── Tipos ────────────────────────────────────────────────────────────────
create type public.client_status as enum ('new', 'in_conversation', 'quote_sent', 'client', 'lost');
create type public.contact_origin as enum ('chat', 'form', 'email', 'manual');
create type public.channel as enum ('chat', 'email');
create type public.message_author as enum ('client', 'business');
create type public.social_network as enum ('instagram', 'facebook', 'linkedin');
create type public.social_status as enum ('pending', 'published', 'error');

-- ─── Utilidades ───────────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Slugs reservados por rutas de la web.
create or replace function public.is_reserved_slug(s text)
returns boolean language sql immutable as $$
  select s = any (array[
    'api', 'admin', 'app', 'auth', 'login', 'registro', 'privacidad', 'aviso-legal',
    'cookies', 'sitemap', 'robots', 'buscar', 'profesionales', 'komadeck', '_next', 'static'
  ]);
$$;

-- ─── businesses ───────────────────────────────────────────────────────────
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60
           and not public.is_reserved_slug(slug)),
  tagline text check (char_length(tagline) <= 140),
  description text check (char_length(description) <= 2000),
  logo_url text,
  cover_url text,
  sector text check (char_length(sector) <= 60),
  city text check (char_length(city) <= 80),
  contact_email text check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (char_length(phone) <= 30),
  website text check (char_length(website) <= 200),
  -- Enlaces públicos a perfiles: {"instagram": "https://…", …}
  social_links jsonb not null default '{}'::jsonb check (jsonb_typeof(social_links) = 'object'),
  -- Redes en las que Make publica automáticamente.
  connected_networks public.social_network[] not null default '{}',
  notification_settings jsonb not null
    default '{"messages": true, "new_clients": true, "social": true}'::jsonb,
  published boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger businesses_updated_at before update on public.businesses
  for each row execute function public.set_updated_at();
create index businesses_published_idx on public.businesses (published, created_at desc);

-- Impide cambiar propietario o marca de demostración desde la API.
create or replace function public.protect_business_columns()
returns trigger language plpgsql as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'No se puede cambiar el propietario del negocio';
  end if;
  if new.is_demo is distinct from old.is_demo then
    raise exception 'No se puede cambiar la marca de demostración';
  end if;
  return new;
end $$;
create trigger businesses_protect before update on public.businesses
  for each row execute function public.protect_business_columns();

-- ─── works ────────────────────────────────────────────────────────────────
create table public.works (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text check (char_length(description) <= 5000),
  category text check (char_length(category) <= 60),
  published boolean not null default true,
  published_at timestamptz,
  publish_to_social boolean not null default false,
  social_text text check (char_length(social_text) <= 2200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, slug)
);
create trigger works_updated_at before update on public.works
  for each row execute function public.set_updated_at();
create index works_business_idx on public.works (business_id, created_at desc);

create or replace function public.set_work_published_at()
returns trigger language plpgsql as $$
begin
  if new.published and (tg_op = 'INSERT' or not old.published) and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end $$;
create trigger works_published_at before insert or update of published on public.works
  for each row execute function public.set_work_published_at();

-- ─── work_images ──────────────────────────────────────────────────────────
-- storage_path: ruta en el bucket "works" ({business_id}/{work_id}/{fichero})
-- o URL absoluta (solo en datos de demostración).
create table public.work_images (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  storage_path text not null,
  width integer check (width > 0),
  height integer check (height > 0),
  alt text check (char_length(alt) <= 200),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index work_images_work_idx on public.work_images (work_id, position);

-- La imagen debe pertenecer al mismo negocio que el trabajo.
create or replace function public.check_same_business_work()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.works w where w.id = new.work_id and w.business_id = new.business_id) then
    raise exception 'El trabajo no pertenece a este negocio';
  end if;
  return new;
end $$;
create trigger work_images_same_business before insert or update on public.work_images
  for each row execute function public.check_same_business_work();

-- ─── clients ──────────────────────────────────────────────────────────────
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  email text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (char_length(phone) <= 30),
  status public.client_status not null default 'new',
  notes text check (char_length(notes) <= 10000),
  origin public.contact_origin not null default 'manual',
  last_contact_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger clients_updated_at before update on public.clients
  for each row execute function public.set_updated_at();
create unique index clients_business_email_uidx on public.clients (business_id, lower(email))
  where email is not null;
create index clients_business_status_idx on public.clients (business_id, status, last_contact_at desc);

-- ─── client_works (trabajos relacionados con un cliente) ─────────────────
create table public.client_works (
  client_id uuid not null references public.clients (id) on delete cascade,
  work_id uuid not null references public.works (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (client_id, work_id)
);

create or replace function public.check_same_business_client_work()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.clients c where c.id = new.client_id and c.business_id = new.business_id)
     or not exists (select 1 from public.works w where w.id = new.work_id and w.business_id = new.business_id) then
    raise exception 'Cliente y trabajo deben pertenecer al mismo negocio';
  end if;
  return new;
end $$;
create trigger client_works_same_business before insert or update on public.client_works
  for each row execute function public.check_same_business_client_work();

-- ─── conversations ────────────────────────────────────────────────────────
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  channel public.channel not null,
  subject text check (char_length(subject) <= 200),
  -- Usuario anónimo de Supabase que inició el chat desde la web.
  visitor_id uuid references auth.users (id) on delete set null,
  -- Token para la dirección de respuesta de correo (reply+<token>@…).
  reply_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  last_message_at timestamptz not null default now(),
  last_message_preview text,
  unread_count integer not null default 0 check (unread_count >= 0),
  created_at timestamptz not null default now()
);
create index conversations_business_idx on public.conversations (business_id, last_message_at desc);
create index conversations_client_idx on public.conversations (client_id);
create index conversations_visitor_idx on public.conversations (visitor_id) where visitor_id is not null;

create or replace function public.check_same_business_conversation()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.clients c where c.id = new.client_id and c.business_id = new.business_id) then
    raise exception 'El cliente no pertenece a este negocio';
  end if;
  return new;
end $$;
create trigger conversations_same_business before insert or update on public.conversations
  for each row execute function public.check_same_business_conversation();

-- ─── messages ─────────────────────────────────────────────────────────────
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  author public.message_author not null,
  body text not null check (char_length(body) between 1 and 5000),
  attachments jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments) = 'array'),
  email_message_id text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);
create index messages_email_id_idx on public.messages (email_message_id) where email_message_id is not null;

-- Rellena business_id desde la conversación (el cliente no puede falsearlo).
create or replace function public.messages_fill_business()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select c.business_id into new.business_id from public.conversations c where c.id = new.conversation_id;
  if new.business_id is null then
    raise exception 'Conversación no encontrada';
  end if;
  return new;
end $$;
create trigger messages_fill_business before insert on public.messages
  for each row execute function public.messages_fill_business();

-- Antispam del chat: máx. 8 mensajes de cliente por conversación y minuto.
create or replace function public.messages_rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.author = 'client' and (
    select count(*) from public.messages m
    where m.conversation_id = new.conversation_id and m.author = 'client'
      and m.created_at > now() - interval '1 minute'
  ) >= 8 then
    raise exception 'Demasiados mensajes seguidos. Espera un momento.' using errcode = 'P0429';
  end if;
  return new;
end $$;
create trigger messages_rate_limit before insert on public.messages
  for each row execute function public.messages_rate_limit();

-- Actualiza resumen de la conversación, no leídos y datos del cliente.
create or replace function public.messages_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_client_id uuid;
begin
  update public.conversations
     set last_message_at = new.created_at,
         last_message_preview = left(new.body, 140),
         unread_count = unread_count + case when new.author = 'client' then 1 else 0 end
   where id = new.conversation_id
  returning client_id into v_client_id;

  update public.clients
     set last_contact_at = new.created_at,
         status = case when new.author = 'business' and status = 'new' then 'in_conversation'::public.client_status
                       else status end
   where id = v_client_id;
  return null;
end $$;
create trigger messages_after_insert after insert on public.messages
  for each row execute function public.messages_after_insert();

-- ─── social_posts ─────────────────────────────────────────────────────────
create table public.social_posts (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references public.works (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  network public.social_network not null,
  status public.social_status not null default 'pending',
  text text check (char_length(text) <= 2200),
  url text,
  external_id text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (work_id, network)
);
create trigger social_posts_updated_at before update on public.social_posts
  for each row execute function public.set_updated_at();

-- ─── push_tokens ──────────────────────────────────────────────────────────
create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  token text not null unique,
  platform text check (platform in ('ios', 'android', 'web')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- ─── rate_limits (antispam de Edge Functions; solo service_role) ─────────
create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (key, window_start)
);

-- Devuelve true si se permite la acción; suma un intento a la ventana actual.
create or replace function public.hit_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  insert into public.rate_limits as r (key, window_start) values (p_key, v_window)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning hits into v_hits;
  delete from public.rate_limits where window_start < now() - interval '1 day';
  return v_hits <= p_max;
end $$;

-- Marca como leída una conversación (lo usa la app del empresario).
create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void language plpgsql security invoker set search_path = public as $$
begin
  update public.conversations set unread_count = 0 where id = p_conversation_id;
  update public.messages set read_at = now()
   where conversation_id = p_conversation_id and author = 'client' and read_at is null;
end $$;
