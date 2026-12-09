-- ════════════════════════════════════════════════════════════════════════
--  KomaDeck · DATOS DE DEMOSTRACIÓN
--  Todo lo que hay aquí es ficticio y está marcado con is_demo = true y
--  "(demo)" en el nombre. No usar en producción.
--
--  Usuarios demo (solo entorno local):
--    lumen@demo.komadeck.app  / demo-komadeck-2026
--    roble@demo.komadeck.app  / demo-komadeck-2026
-- ════════════════════════════════════════════════════════════════════════

-- ─── Usuarios demo ────────────────────────────────────────────────────────
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values
  ('00000000-0000-0000-0000-000000000000', 'd0000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'lumen@demo.komadeck.app', extensions.crypt('demo-komadeck-2026', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Lucía Demo"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'd0000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'roble@demo.komadeck.app', extensions.crypt('demo-komadeck-2026', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Iker Demo"}', now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values
  ('d0000000-0000-4000-8000-0000000000a1', 'd0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   '{"sub":"d0000000-0000-4000-8000-000000000001","email":"lumen@demo.komadeck.app","email_verified":true}', 'email', now(), now(), now()),
  ('d0000000-0000-4000-8000-0000000000a2', 'd0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000002',
   '{"sub":"d0000000-0000-4000-8000-000000000002","email":"roble@demo.komadeck.app","email_verified":true}', 'email', now(), now(), now());

-- ─── Negocios demo ────────────────────────────────────────────────────────
insert into public.businesses (
  id, owner_id, name, slug, tagline, description, logo_url, cover_url, sector, city,
  contact_email, phone, website, social_links, connected_networks, is_demo
) values
  ('b0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   'Estudio Lumen (demo)', 'estudio-lumen-demo',
   'Ilustración por encargo y cerámica hecha a mano',
   'Negocio de DEMOSTRACIÓN. Estudio ficticio de ilustración y cerámica en Valencia: retratos por encargo, portadas de libros y piezas de gres pintadas a mano.',
   'demo/lumen-logo.png', 'demo/lumen-cover.jpg', 'Ilustración', 'Valencia',
   'lumen@demo.komadeck.app', '+34 600 000 001', null,
   '{"instagram":"https://instagram.com/komadeck_demo"}', '{instagram,facebook}', true),
  ('b0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000002',
   'Taller Roble (demo)', 'taller-roble-demo',
   'Carpintería artesanal y muebles de madera maciza',
   'Negocio de DEMOSTRACIÓN. Taller de carpintería artesanal ficticio en Bilbao: mobiliario a medida, restauración y piezas de madera hechas a mano.',
   'demo/roble-logo.png', 'demo/roble-cover.jpg', 'Carpintería', 'Bilbao',
   'roble@demo.komadeck.app', '+34 600 000 002', null,
   '{"linkedin":"https://linkedin.com/company/komadeck-demo"}', '{linkedin}', true);

-- Fondo de la página pública (Lumen usa el color «Papel»).
update public.businesses set background_preset = 'papel'
  where id = 'b0000000-0000-4000-8000-000000000001';

-- ─── Trabajos demo ────────────────────────────────────────────────────────
insert into public.works (id, business_id, title, slug, description, category, published, publish_to_social, created_at) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001',
   'Retrato ilustrado de Luna', 'retrato-ilustrado-de-luna',
   'Retrato en acuarela de una perra para regalo de cumpleaños, en papel de algodón de 30 × 40 cm.',
   'Retratos', true, false, now() - interval '20 days'),
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001',
   'Juego de tazas esmaltadas', 'juego-de-tazas-esmaltadas',
   'Tazas de gres torneadas a mano, con esmalte azul y golondrinas pintadas a pincel.',
   'Cerámica', true, true, now() - interval '9 days'),
  ('c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001',
   'Portada para novela juvenil', 'portada-para-novela-juvenil',
   'Borrador: boceto de portada con la protagonista en un bosque de noche.',
   'Portadas', false, false, now() - interval '2 days'),
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000002',
   'Mesa de comedor de nogal', 'mesa-de-comedor-de-nogal',
   'Mesa de 2,40 m en nogal macizo con patas en forma de V y acabado al aceite.',
   'Mobiliario', true, true, now() - interval '15 days'),
  ('c0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000002',
   'Restauración de cómoda antigua', 'restauracion-de-comoda-antigua',
   'Restauración de una cómoda de los años 40: limpieza, encolado y barniz a muñequilla.',
   'Restauración', true, false, now() - interval '4 days');

insert into public.work_images (work_id, business_id, storage_path, width, height, alt, position) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'demo/lumen-1.jpg', 1600, 1200, 'Retrato en acuarela de una perra (imagen de demostración)', 0),
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'demo/lumen-2.jpg', 1200, 1600, 'Detalle del papel de algodón y las aguadas (imagen de demostración)', 1),
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'demo/lumen-3.jpg', 1600, 1200, 'Tazas de gres con esmalte azul (imagen de demostración)', 0),
  ('c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'demo/lumen-4.jpg', 1600, 1200, 'Portada para novela juvenil (imagen de demostración)', 0),
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000002', 'demo/roble-1.jpg', 1600, 1200, 'Mesa de nogal con patas en V (imagen de demostración)', 0),
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000002', 'demo/roble-2.jpg', 1200, 1600, 'Veta del nogal al aceite (imagen de demostración)', 1),
  ('c0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000002', 'demo/roble-3.jpg', 1600, 1200, 'Cómoda restaurada (imagen de demostración)', 0);

insert into public.social_posts (work_id, business_id, network, status, text, url) values
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'instagram', 'published',
   'Tazas de gres pintadas a mano, una a una ☕ #ceramica #valencia (demo)', 'https://instagram.com/p/demo'),
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'facebook', 'error',
   'Tazas de gres pintadas a mano, una a una ☕ (demo)', null),
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000002', 'linkedin', 'pending',
   'Nueva pieza del taller: mesa de comedor en nogal macizo. (demo)', null);
update public.social_posts set error = 'Demo: el token de Facebook ha caducado en Make.' where status = 'error';

-- ─── Clientes, conversaciones y mensajes demo ────────────────────────────
insert into public.clients (id, business_id, name, email, phone, status, notes, origin) values
  ('f0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'Marta Demo', 'marta@example.com', '+34 611 111 111', 'new', null, 'form'),
  ('f0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'Jorge Demo', 'jorge@example.com', null, 'quote_sent', 'Quiere la portada de su novela juvenil para primavera. Presupuesto enviado el lunes.', 'chat'),
  ('f0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000002', 'Ane Demo', 'ane@example.com', null, 'client', 'Encargó la mesa de nogal.', 'email');

insert into public.client_works (client_id, work_id, business_id) values
  ('f0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000002');

insert into public.conversations (id, business_id, client_id, channel, subject) values
  ('10000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'email', 'Encargo de retrato'),
  ('10000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000002', 'chat', null),
  ('10000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000003', 'email', 'Mesa de comedor');

insert into public.messages (conversation_id, business_id, author, body, created_at) values
  ('10000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'client',
   'Hola, vi el retrato de Luna y me encantó. ¿Aceptas encargos de retratos de mascotas para regalo? (mensaje demo)', now() - interval '3 hours'),
  ('10000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'client',
   '¿Cuánto tardarías en ilustrar la portada de un libro? (mensaje demo)', now() - interval '3 days'),
  ('10000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'business',
   '¡Hola Jorge! Unas tres semanas, con dos rondas de cambios. Te paso presupuesto hoy mismo. (mensaje demo)', now() - interval '3 days' + interval '20 minutes'),
  ('10000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000002', 'client',
   'La mesa ha quedado preciosa, ¡gracias! (mensaje demo)', now() - interval '1 day');

-- El empresario ya respondió a Jorge: esa conversación está leída.
update public.conversations set unread_count = 0 where id = '10000000-0000-4000-8000-000000000002';
update public.messages set read_at = now() where conversation_id = '10000000-0000-4000-8000-000000000002' and author = 'client';

-- ─── Equipo demo ──────────────────────────────────────────────────────────
-- Empleada de Estudio Lumen (entra con su propia cuenta en la misma empresa):
--   equipo@demo.komadeck.app / demo-komadeck-2026
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values (
  '00000000-0000-0000-0000-000000000000', 'd0000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
  'equipo@demo.komadeck.app', extensions.crypt('demo-komadeck-2026', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{"full_name":"Nora Demo"}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('d0000000-0000-4000-8000-0000000000a3', 'd0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000003',
  '{"sub":"d0000000-0000-4000-8000-000000000003","email":"equipo@demo.komadeck.app","email_verified":true}', 'email', now(), now(), now());

insert into public.business_members (business_id, user_id, role, email, full_name) values
  ('b0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000003', 'member', 'equipo@demo.komadeck.app', 'Nora Demo');

-- Invitación pendiente (para probar el alta: regístrate con este email y verás "Unirme").
insert into public.business_invitations (business_id, email, role, invited_by) values
  ('b0000000-0000-4000-8000-000000000001', 'invitado@demo.komadeck.app', 'member', 'd0000000-0000-4000-8000-000000000001');

-- ─── Calendario demo ──────────────────────────────────────────────────────
-- Fechas relativas a hoy para que la demo siempre tenga plazos cerca.
-- Lucía (dueña, rosa) y Nora (empleada, naranja) tienen color propio.
update public.business_members set color = 'naranja'
  where user_id = 'd0000000-0000-4000-8000-000000000003';
insert into public.deadlines (business_id, title, due_date, notes, assignee_id, client_id, done, created_by) values
  ('b0000000-0000-4000-8000-000000000001', 'Boceto del retrato para Marta', current_date + 2,
   'Enviar dos propuestas de pose.', 'd0000000-0000-4000-8000-000000000001',
   'f0000000-0000-4000-8000-000000000001', false, 'd0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000001', 'Hornear tazas esmaltadas', current_date + 4,
   'Segunda cocción a 1.240 °C.', 'd0000000-0000-4000-8000-000000000003',
   null, false, 'd0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000001', 'Entrega de portada a Jorge', current_date + 12,
   'Archivo final en CMYK con sangrado.', 'd0000000-0000-4000-8000-000000000001',
   'f0000000-0000-4000-8000-000000000002', false, 'd0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000001', 'Pedir papel de algodón', current_date - 1,
   null, 'd0000000-0000-4000-8000-000000000003', null, false, 'd0000000-0000-4000-8000-000000000003'),
  ('b0000000-0000-4000-8000-000000000001', 'Fotos de las tazas para la web', current_date - 3,
   null, 'd0000000-0000-4000-8000-000000000003', null, true, 'd0000000-0000-4000-8000-000000000003');

-- ─── Cobros demo ──────────────────────────────────────────────────────────
-- Datos fiscales FICTICIOS (NIF B00000000 de ejemplo). Sin Stripe conectado: para cobrar
-- señales con tarjeta hay que conectar una cuenta de Stripe desde la app.
insert into public.billing_profiles (business_id, legal_name, tax_id, address, postal_code, city,
  province, default_vat, default_irpf, deposit_percent, payment_terms) values
  ('b0000000-0000-4000-8000-000000000001', 'Estudio Lumen (demo) — datos ficticios', 'B00000000',
   'Calle de Ejemplo 1 (demo)', '46001', 'Valencia', 'Valencia', 21, 0, 30,
   'DEMO: pago por transferencia en 15 días.');
update public.clients set tax_id = '00000000T', billing_address = 'Dirección de ejemplo (demo), Valencia'
  where id = 'f0000000-0000-4000-8000-000000000001';
insert into public.deposits (business_id, client_id, concept, total_cents, percent, amount_cents,
  status, payment_method, paid_at, created_by) values
  ('b0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001',
   'Retrato a acuarela 30×40 (demo)', 24000, 30, 7200, 'paid', 'bizum', now() - interval '3 days',
   'd0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000002',
   'Portada de libro (demo)', 45000, 40, 18000, 'pending', null, null,
   'd0000000-0000-4000-8000-000000000001');
