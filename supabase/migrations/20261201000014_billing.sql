-- KomaDeck · Cobros: datos de facturación, señales (cobro online con Stripe) y facturas.
--   · Los importes se guardan en céntimos (integer).
--   · Datos fiscales y conexión con Stripe: panel de administración (PIN).
--   · Pedir señales y emitir facturas: cualquier persona del equipo (con dos pasos hechos).
--   · Las facturas no se pueden borrar ni cambiar una vez emitidas (numeración correlativa
--     por año). Solo cambian su estado (enviada, cobrada).
--   · Stripe (cuenta conectada, sesión de pago, pago recibido) solo lo escriben las Edge
--     Functions con service_role.

-- /pago es una ruta de la web (vuelta desde Stripe).
create or replace function public.is_reserved_slug(s text)
returns boolean language sql immutable as $$
  select s = any (array[
    'api', 'admin', 'app', 'auth', 'login', 'registro', 'privacidad', 'aviso-legal',
    'cookies', 'sitemap', 'robots', 'buscar', 'profesionales', 'komadeck', '_next', 'static',
    'pago'
  ]);
$$;

-- ─── Datos fiscales del negocio ────────────────────────────────────────────
create table public.billing_profiles (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  legal_name text not null check (char_length(legal_name) between 1 and 120),
  tax_id text not null check (tax_id ~ '^[A-Z0-9]{9}$'),
  address text not null check (char_length(address) between 1 and 200),
  postal_code text not null check (postal_code ~ '^\d{5}$'),
  city text not null check (char_length(city) between 1 and 80),
  province text check (char_length(province) <= 80),
  iban text check (iban ~ '^ES\d{22}$'),
  invoice_prefix text not null default 'F' check (invoice_prefix ~ '^[A-Z]{1,4}$'),
  default_vat numeric(4, 2) not null default 21 check (default_vat in (0, 4, 10, 21)),
  default_irpf numeric(4, 2) not null default 0 check (default_irpf in (0, 7, 15)),
  deposit_percent integer not null default 30 check (deposit_percent between 1 and 100),
  payment_terms text check (char_length(payment_terms) <= 500),
  stripe_account_id text,
  stripe_charges_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger billing_profiles_updated_at before update on public.billing_profiles
  for each row execute function public.set_updated_at();

-- Desde la app: PIN desbloqueado y sin tocar la conexión con Stripe.
create or replace function public.billing_profiles_guard()
returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated' then
    perform public.require_admin_unlocked();
    if tg_op = 'INSERT' then
      new.stripe_account_id := null;
      new.stripe_charges_enabled := false;
    elsif new.stripe_account_id is distinct from old.stripe_account_id
       or new.stripe_charges_enabled is distinct from old.stripe_charges_enabled then
      raise exception 'La conexión con Stripe se gestiona desde «Conectar Stripe»' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger billing_profiles_guard before insert or update on public.billing_profiles
  for each row execute function public.billing_profiles_guard();

alter table public.billing_profiles enable row level security;
create policy "member_read_billing_profile" on public.billing_profiles
  for select to authenticated using (public.is_business_member(business_id));
create policy "manager_insert_billing_profile" on public.billing_profiles
  for insert to authenticated with check (public.is_business_manager(business_id));
create policy "manager_update_billing_profile" on public.billing_profiles
  for update to authenticated
  using (public.is_business_manager(business_id)) with check (public.is_business_manager(business_id));

-- ─── Datos fiscales del cliente ──────────────────────────────────────────
alter table public.clients
  add column tax_id text check (tax_id ~ '^[A-Z0-9]{9}$'),
  add column billing_address text check (char_length(billing_address) <= 300);

-- ─── Señales ───────────────────────────────────────────────────────────────
create table public.deposits (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  client_id uuid not null references public.clients (id),
  concept text not null check (char_length(concept) between 1 and 200),
  total_cents integer not null check (total_cents between 100 and 100000000),
  percent integer not null check (percent between 1 and 100),
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  payment_method text check (payment_method in ('card', 'transfer', 'bizum', 'cash')),
  stripe_session_id text,
  checkout_url text,
  checkout_expires_at timestamptz,
  stripe_payment_intent text,
  paid_at timestamptz,
  invoice_id uuid,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index deposits_business_idx on public.deposits (business_id, created_at desc);
create index deposits_client_idx on public.deposits (client_id);
create unique index deposits_stripe_session_idx on public.deposits (stripe_session_id);
create trigger deposits_updated_at before update on public.deposits
  for each row execute function public.set_updated_at();

alter table public.deposits enable row level security;
-- Solo lectura directa; se crean y cambian con las funciones de abajo.
create policy "member_read_deposits" on public.deposits
  for select to authenticated using (public.is_business_member(business_id));

-- ─── Facturas ─────────────────────────────────────────────────────────────
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  client_id uuid not null references public.clients (id),
  number text not null,
  year integer not null,
  seq integer not null check (seq > 0),
  issue_date date not null default current_date,
  due_date date,
  lines jsonb not null check (jsonb_typeof(lines) = 'array'),
  vat_rate numeric(4, 2) not null check (vat_rate in (0, 4, 10, 21)),
  irpf_rate numeric(4, 2) not null check (irpf_rate in (0, 7, 15)),
  vat_exempt_reason text check (char_length(vat_exempt_reason) <= 200),
  subtotal_cents integer not null,
  vat_cents integer not null,
  irpf_cents integer not null,
  total_cents integer not null,
  deposit_cents integer not null default 0 check (deposit_cents >= 0),
  due_cents integer not null check (due_cents >= 0),
  issuer jsonb not null,
  customer jsonb not null,
  notes text check (char_length(notes) <= 1000),
  status text not null default 'issued' check (status in ('issued', 'sent', 'paid')),
  sent_at timestamptz,
  sent_to text,
  paid_at timestamptz,
  payment_method text check (payment_method in ('card', 'transfer', 'bizum', 'cash')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (business_id, year, seq),
  unique (business_id, number)
);
create index invoices_business_idx on public.invoices (business_id, issue_date desc, seq desc);
create index invoices_client_idx on public.invoices (client_id);
alter table public.deposits
  add constraint deposits_invoice_fk foreign key (invoice_id) references public.invoices (id);

-- Una factura emitida no se modifica: solo su estado de envío y cobro.
create or replace function public.invoices_immutable()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    -- Solo desaparecen si se borra la cuenta del negocio entera (borrado en cascada).
    if exists (select 1 from public.businesses b where b.id = old.business_id) then
      raise exception 'Las facturas emitidas no se pueden borrar' using errcode = '42501';
    end if;
    return old;
  end if;
  if (to_jsonb(new) - array['status', 'sent_at', 'sent_to', 'paid_at', 'payment_method'])
     is distinct from (to_jsonb(old) - array['status', 'sent_at', 'sent_to', 'paid_at', 'payment_method']) then
    raise exception 'Una factura emitida no se puede modificar' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger invoices_immutable before update or delete on public.invoices
  for each row execute function public.invoices_immutable();

alter table public.invoices enable row level security;
create policy "member_read_invoices" on public.invoices
  for select to authenticated using (public.is_business_member(business_id));

do $$
declare t text;
begin
  foreach t in array array['billing_profiles', 'deposits', 'invoices'] loop
    execute format(
      'create policy "require_mfa" on public.%I as restrictive for all to authenticated
         using (public.mfa_ok()) with check (public.mfa_ok())', t);
  end loop;
end $$;

-- ─── Funciones ─────────────────────────────────────────────────────────────
-- Negocio de quien llama (miembro con dos pasos hechos).
create or replace function public.my_business_id()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  perform public.require_mfa();
  select m.business_id into v from public.business_members m where m.user_id = auth.uid();
  if v is null then
    raise exception 'No perteneces a ningún negocio' using errcode = '42501';
  end if;
  return v;
end $$;

create or replace function public.create_deposit(
  p_client_id uuid, p_concept text, p_total_cents integer, p_percent integer
) returns public.deposits
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := public.my_business_id();
  v_row public.deposits;
begin
  if not exists (select 1 from public.clients c where c.id = p_client_id and c.business_id = v_business) then
    raise exception 'Cliente no encontrado';
  end if;
  insert into public.deposits (business_id, client_id, concept, total_cents, percent, amount_cents)
  values (v_business, p_client_id, trim(p_concept), p_total_cents, p_percent,
          round(p_total_cents::numeric * p_percent / 100)::integer)
  returning * into v_row;
  return v_row;
end $$;

-- Pago recibido fuera de Stripe (transferencia, Bizum, efectivo).
create or replace function public.mark_deposit_paid(p_deposit_id uuid, p_method text)
returns public.deposits
language plpgsql security definer set search_path = public as $$
declare v_row public.deposits;
begin
  if p_method not in ('transfer', 'bizum', 'cash') then
    raise exception 'Forma de pago no válida';
  end if;
  update public.deposits d set status = 'paid', payment_method = p_method, paid_at = now(),
    checkout_url = null
  where d.id = p_deposit_id and d.business_id = public.my_business_id() and d.status = 'pending'
  returning * into v_row;
  if v_row.id is null then raise exception 'Esta señal ya no está pendiente'; end if;
  return v_row;
end $$;

create or replace function public.cancel_deposit(p_deposit_id uuid)
returns public.deposits
language plpgsql security definer set search_path = public as $$
declare v_row public.deposits;
begin
  update public.deposits d set status = 'cancelled', checkout_url = null
  where d.id = p_deposit_id and d.business_id = public.my_business_id() and d.status = 'pending'
  returning * into v_row;
  if v_row.id is null then raise exception 'Esta señal ya no está pendiente'; end if;
  return v_row;
end $$;

-- Solo para la Edge Function del webhook de Stripe (service_role).
create or replace function public.stripe_deposit_paid(
  p_deposit_id uuid, p_session_id text, p_payment_intent text, p_account text
) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  update public.deposits d set status = 'paid', payment_method = 'card', paid_at = now(),
    stripe_payment_intent = p_payment_intent, checkout_url = null
  from public.billing_profiles b
  where d.id = p_deposit_id and d.stripe_session_id = p_session_id and d.status = 'pending'
    and b.business_id = d.business_id and b.stripe_account_id = p_account
  returning d.id into v_id;
  return v_id is not null;
end $$;

create or replace function public.issue_invoice(
  p_client_id uuid,
  p_lines jsonb,
  p_vat_rate numeric,
  p_irpf_rate numeric,
  p_vat_exempt_reason text default null,
  p_due_date date default null,
  p_notes text default null,
  p_deposit_ids uuid[] default '{}'
) returns public.invoices
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := public.my_business_id();
  v_profile public.billing_profiles;
  v_client public.clients;
  v_lines jsonb := '[]'::jsonb;
  v_line jsonb;
  v_qty numeric;
  v_unit integer;
  v_subtotal integer := 0;
  v_vat integer;
  v_irpf integer;
  v_total integer;
  v_deposit integer := 0;
  v_year integer := extract(year from current_date)::integer;
  v_seq integer;
  v_row public.invoices;
begin
  select * into v_profile from public.billing_profiles where business_id = v_business;
  if v_profile.business_id is null then
    raise exception 'Completa antes tus datos de facturación en Ajustes › Facturación y cobros';
  end if;
  select * into v_client from public.clients where id = p_client_id and business_id = v_business;
  if v_client.id is null then raise exception 'Cliente no encontrado'; end if;
  if p_vat_rate not in (0, 4, 10, 21) or p_irpf_rate not in (0, 7, 15) then
    raise exception 'Tipo de IVA o IRPF no permitido';
  end if;
  if p_vat_rate = 0 and coalesce(trim(p_vat_exempt_reason), '') = '' then
    raise exception 'Con IVA 0 %% indica el motivo de la exención';
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 30 then
    raise exception 'La factura necesita entre 1 y 30 conceptos';
  end if;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_qty := (v_line ->> 'quantity')::numeric;
    v_unit := (v_line ->> 'unit_cents')::integer;
    if coalesce(char_length(trim(v_line ->> 'concept')), 0) not between 1 and 200
       or v_qty is null or v_qty <= 0 or v_qty > 10000 or v_qty <> round(v_qty, 2)
       or v_unit is null or v_unit < 0 or v_unit > 100000000 then
      raise exception 'Revisa los conceptos: texto, cantidad y precio';
    end if;
    v_lines := v_lines || jsonb_build_object(
      'concept', trim(v_line ->> 'concept'), 'quantity', v_qty, 'unit_cents', v_unit,
      'total_cents', round(v_qty * v_unit)::integer);
    v_subtotal := v_subtotal + round(v_qty * v_unit)::integer;
  end loop;
  v_vat := round(v_subtotal * p_vat_rate / 100)::integer;
  v_irpf := round(v_subtotal * p_irpf_rate / 100)::integer;
  v_total := v_subtotal + v_vat - v_irpf;

  -- Señales ya cobradas de este cliente que se descuentan de lo que queda por pagar.
  if coalesce(array_length(p_deposit_ids, 1), 0) > 0 then
    if (select count(*) from public.deposits d
        where d.id = any (p_deposit_ids) and d.business_id = v_business and d.client_id = p_client_id
          and d.status = 'paid' and d.invoice_id is null) <> array_length(p_deposit_ids, 1) then
      raise exception 'Alguna señal no está pagada, es de otro cliente o ya está en otra factura';
    end if;
    select coalesce(sum(amount_cents), 0) into v_deposit from public.deposits where id = any (p_deposit_ids);
  end if;
  if v_deposit > v_total then
    raise exception 'Las señales descontadas superan el total de la factura';
  end if;

  -- Numeración correlativa por negocio y año, sin huecos.
  perform pg_advisory_xact_lock(hashtext('invoice:' || v_business::text || ':' || v_year));
  select coalesce(max(seq), 0) + 1 into v_seq
  from public.invoices where business_id = v_business and year = v_year;

  insert into public.invoices (
    business_id, client_id, number, year, seq, due_date, lines, vat_rate, irpf_rate,
    vat_exempt_reason, subtotal_cents, vat_cents, irpf_cents, total_cents, deposit_cents,
    due_cents, issuer, customer, notes
  ) values (
    v_business, p_client_id,
    v_profile.invoice_prefix || v_year || '-' || lpad(v_seq::text, 4, '0'),
    v_year, v_seq, p_due_date, v_lines, p_vat_rate, p_irpf_rate,
    nullif(trim(p_vat_exempt_reason), ''), v_subtotal, v_vat, v_irpf, v_total, v_deposit,
    v_total - v_deposit,
    jsonb_build_object('legal_name', v_profile.legal_name, 'tax_id', v_profile.tax_id,
      'address', v_profile.address, 'postal_code', v_profile.postal_code, 'city', v_profile.city,
      'province', v_profile.province, 'iban', v_profile.iban,
      'payment_terms', v_profile.payment_terms),
    jsonb_build_object('name', v_client.name, 'tax_id', v_client.tax_id,
      'address', v_client.billing_address, 'email', v_client.email),
    nullif(trim(p_notes), '')
  ) returning * into v_row;

  update public.deposits set invoice_id = v_row.id where id = any (p_deposit_ids);
  if v_total - v_deposit = 0 then
    update public.invoices set status = 'paid', paid_at = now() where id = v_row.id returning * into v_row;
  end if;
  return v_row;
end $$;

-- Lo llama la Edge Function invoice-send con el token de quien envía.
create or replace function public.mark_invoice_sent(p_invoice_id uuid, p_to text)
returns public.invoices
language plpgsql security definer set search_path = public as $$
declare v_row public.invoices;
begin
  update public.invoices i
  set sent_at = now(), sent_to = p_to, status = case when i.status = 'paid' then 'paid' else 'sent' end
  where i.id = p_invoice_id and i.business_id = public.my_business_id()
  returning * into v_row;
  if v_row.id is null then raise exception 'Factura no encontrada'; end if;
  return v_row;
end $$;

create or replace function public.mark_invoice_paid(p_invoice_id uuid, p_method text)
returns public.invoices
language plpgsql security definer set search_path = public as $$
declare v_row public.invoices;
begin
  if p_method not in ('card', 'transfer', 'bizum', 'cash') then
    raise exception 'Forma de pago no válida';
  end if;
  update public.invoices i set status = 'paid', paid_at = now(), payment_method = p_method
  where i.id = p_invoice_id and i.business_id = public.my_business_id() and i.status <> 'paid'
  returning * into v_row;
  if v_row.id is null then raise exception 'Esta factura ya está cobrada'; end if;
  return v_row;
end $$;

-- Para «Conectar Stripe»: solo dueño/administrador con el panel desbloqueado.
create or replace function public.billing_connect_check()
returns table (business_id uuid, business_name text, contact_email text, stripe_account_id text,
  has_profile boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_manager();
  perform public.require_admin_unlocked();
  return query
    select b.id, b.name, b.contact_email, p.stripe_account_id, p.business_id is not null
    from public.business_members m
    join public.businesses b on b.id = m.business_id
    left join public.billing_profiles p on p.business_id = b.id
    where m.user_id = auth.uid();
end $$;

revoke all on function public.stripe_deposit_paid(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.stripe_deposit_paid(uuid, text, text, text) to service_role;
do $$
declare f text;
begin
  foreach f in array array[
    'my_business_id()', 'create_deposit(uuid, text, integer, integer)',
    'mark_deposit_paid(uuid, text)', 'cancel_deposit(uuid)',
    'issue_invoice(uuid, jsonb, numeric, numeric, text, date, text, uuid[])',
    'mark_invoice_sent(uuid, text)', 'mark_invoice_paid(uuid, text)', 'billing_connect_check()']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ─── PDFs de facturas (bucket privado; solo las Edge Functions escriben) ─────
-- Ruta: {business_id}/{invoice_id}.pdf. Se descargan con un enlace firmado de pocos minutos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('invoices', 'invoices', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;

create policy "member_read_invoice_pdfs" on storage.objects
  for select to authenticated
  using (bucket_id = 'invoices' and public.is_business_member(public.storage_business_id(name)));

-- Tiempo real: el móvil ve al momento cuándo se ha pagado una señal.
alter publication supabase_realtime add table public.deposits, public.invoices;
