# KomaDeck

Plataforma para ilustradores y artesanos: una **app móvil** para gestionar clientes y encargos, subir obras y responder mensajes, y una **web pública** con el portfolio de cada negocio y formas de contacto (formulario y chat en directo).

> **Estado:** las 5 fases completadas: base de datos con RLS, web pública (portfolio, contacto y chat en directo), app (trabajos, clientes, mensajes y avisos push), sugerencias de Claude y publicación en redes con Make.

---

## Índice

1. [Estructura](#estructura)
2. [Requisitos](#requisitos)
3. [Instalación](#instalación)
4. [Supabase](#supabase)
5. [App móvil (Expo)](#app-móvil-expo)
6. [Web pública (Next.js)](#web-pública-nextjs)
7. [Edge Functions](#edge-functions)
8. [Desplegar la web (Vercel o Render)](#desplegar-la-web-en-vercel)
9. [Claude (sugerencias con IA)](#claude-sugerencias-con-ia)
10. [Redes sociales con Make](#redes-sociales-con-make)
    - [Cobros: señales con Stripe y facturas](#cobros-señales-con-stripe-y-facturas)
11. [App en el móvil con EAS Build](#app-en-el-móvil-con-eas-build)
12. [Lista de despliegue completa](#lista-de-despliegue-completa)
13. [Datos de demostración](#datos-de-demostración)
14. [Calidad: lint, tipos y tests](#calidad-lint-tipos-y-tests)
15. [Identidad visual](#identidad-visual)
16. [Seguridad de las cuentas](#seguridad-de-las-cuentas)
17. [Seguridad y claves](#seguridad-y-claves)

---

## Estructura

```
komadeck/
├─ apps/
│  ├─ mobile/            App Expo (React Native + Expo Router) para el empresario
│  └─ web/               Web pública Next.js 16 (directorio, portfolio, contacto, SEO)
├─ packages/
│  └─ shared/            Tokens de diseño, logo, esquemas Zod, tipos y cliente de Supabase
├─ supabase/
│  ├─ migrations/        Tablas, RLS, Storage y Realtime
│  ├─ seed.sql           2 negocios de DEMOSTRACIÓN
│  ├─ tests/             Tests de RLS (Postgres embebido con PGlite)
│  ├─ functions/         Edge Functions (Deno): contacto, chat, correo, push, Claude y Make
│  └─ scripts/           sync-shared: copia los esquemas Zod de packages/shared a las funciones
├─ MAKE_SETUP.md         Guía paso a paso del escenario de Make
├─ DEMO.md               Guion de la demo (12 min) con planes B
├─ render.yaml           Despliegue de la web en Render (opcional)
├─ turbo.json            Orquestación de tareas (Turborepo)
└─ pnpm-workspace.yaml
```

## Requisitos

| Herramienta    | Versión                | Para qué                                            |
| -------------- | ---------------------- | --------------------------------------------------- |
| Node.js        | 22 (ver `.nvmrc`)      | Todo el monorepo                                    |
| pnpm           | 10 (`corepack enable`) | Gestor de paquetes                                  |
| Docker Desktop | reciente               | Solo para Supabase en local                         |
| Supabase CLI   | 2.x o superior         | Migraciones y entorno local (`pnpm dlx supabase …`) |
| Expo Go        | en tu móvil            | Probar la app sin compilarla                        |

## Instalación

```bash
git clone <tu-repo> komadeck && cd komadeck
corepack enable
pnpm install
```

## Supabase

### Opción A: en local (recomendado para desarrollar)

Necesitas Docker abierto.

```bash
pnpm dlx supabase start
```

Al terminar verás `API URL` y `anon key`. Las migraciones y el seed se aplican solos. El panel (Studio) queda en http://127.0.0.1:54323.

Para empezar de cero (borra todo y vuelve a cargar migraciones + seed):

```bash
pnpm dlx supabase db reset
```

### Opción B: proyecto en la nube

1. Crea un proyecto en https://supabase.com/dashboard (región Europa si tus clientes están en España).
2. **Authentication → Sign In / Providers**:
   - Activa **Email**.
   - Activa **Allow anonymous sign-ins** (lo usa el chat de la web para que cada visitante vea solo su conversación).
3. **Authentication → URL Configuration → Redirect URLs**: añade `komadeck://**` (enlaces de confirmación y de recuperar contraseña de la app).
4. Enlaza el proyecto y sube las migraciones:
   ```bash
   pnpm dlx supabase login
   pnpm dlx supabase link --project-ref <ref-de-tu-proyecto>
   pnpm dlx supabase db push
   ```
5. Opcional (solo en un proyecto de pruebas): carga los datos de demostración con el **SQL Editor** pegando `supabase/seed.sql`.
6. Copia **Project Settings → API → Project URL** y la clave **anon / publishable** a los `.env` de las apps.

> La clave **service_role / secret** nunca va en la app ni en la web. Solo se usará dentro de las Edge Functions (Fases 2–5).

### Modelo de datos (resumen)

| Tabla                        | Contenido                                                  | Quién accede                                                                     |
| ---------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `businesses`                 | Negocio (1 por usuario), slug de su página, redes, ajustes | Propietario. El público usa la vista `public_businesses` (sin columnas internas) |
| `works` + `work_images`      | Trabajos y sus imágenes (orden, tamaño, texto alternativo) | Propietario; el público solo lee los publicados                                  |
| `clients`                    | Pequeño CRM: estado, notas, origen                         | Solo propietario                                                                 |
| `client_works`               | Trabajos relacionados con un cliente                       | Solo propietario                                                                 |
| `conversations` + `messages` | Chat y correo unificados                                   | Propietario; el visitante del chat solo ve la suya                               |
| `social_posts`               | Estado de cada publicación en redes                        | Propietario (lectura); escriben las Edge Functions                               |
| `push_tokens`                | Dispositivos para notificaciones                           | Propietario                                                                      |
| `rate_limits`                | Antispam de las Edge Functions                             | Solo `service_role`                                                              |

Automatismos en la base de datos:

- Al llegar un mensaje se actualizan el último mensaje, el contador de no leídos y la fecha de último contacto del cliente.
- Si respondes a un cliente en estado _Nuevo_, pasa a _En conversación_.
- Límite antispam en el chat: 8 mensajes por minuto y conversación.
- No se puede cambiar el propietario de un negocio ni su marca de demostración.

## App móvil (Expo)

```bash
cp apps/mobile/.env.example apps/mobile/.env   # rellena URL y anon key
pnpm --filter @komadeck/mobile dev
```

Escanea el QR con **Expo Go** (Android) o con la cámara (iOS).

> **En un móvil físico con Supabase local:** `127.0.0.1` es el propio móvil. Pon en `EXPO_PUBLIC_SUPABASE_URL` la IP de tu ordenador en la red Wi-Fi, por ejemplo `http://192.168.1.40:54321`.

### Qué hace la app

| Pestaña        | Funciones                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Inicio**     | Mensajes sin leer, clientes nuevos, últimos trabajos y enlace a tu página                                                                                                                                                                                                                                                                                                                                                                     |
| **Trabajos**   | Lista con estado (publicado/borrador) y estado en cada red. Subir/editar: fotos desde cámara o galería (hasta 10, se comprimen a 2048 px y JPEG 80 % antes de subir), orden y portada, título, descripción, categoría, "Publicado en tu web" y "Publicar también en redes" con texto propio. Al guardar, la web se actualiza al momento ✨ Claude propone el texto para redes; cada red muestra su estado y puedes reintentar las que fallen. |
| **Mensajes**   | Bandeja unificada de chat y correo con filtros (no leídos, chat, correo), conversación en tiempo real, estado de entrega de cada correo, ✨ respuesta sugerida por Claude (la revisas tú) y contador de no leídos en la pestaña                                                                                                                                                                                                               |
| **Clientes**   | Buscador (nombre, email o teléfono, sin tildes), filtro por estado, alta manual. Ficha: estado editable, datos, notas, llamar/escribir, historial de conversaciones y trabajos relacionados                                                                                                                                                                                                                                                   |
| **Calendario** | Plazos del estudio por mes, con un color por persona (filtro por persona y «Sin asignar»), «Lo próximo» con atrasados, alta y edición de plazos (fecha, responsable, cliente, notas, hecho) y tiempo real para todo el equipo                                                                                                                                                                                                                 |
| **Ajustes**    | Perfil del negocio (logo, portada, dirección de la página, contacto, visibilidad), fondo de la página (6 colores claros o imagen propia con capa clara para que se lea el texto), redes (enlaces y publicación automática) y notificaciones                                                                                                                                                                                                   |

### Qué puedes probar

1. **Con un usuario demo** (`lumen@demo.komadeck.app`): Inicio muestra 1 mensaje sin leer y 1 cliente nuevo.
2. **Trabajos → Subir trabajo:** haz una foto o elige varias de la galería, pon un título y guarda. Abre la web (`/estudio-lumen-demo`) y el trabajo ya está ahí. Para que la web se actualice al momento, `EXPO_PUBLIC_WEB_URL` debe apuntar a la web arrancada; si no, se actualiza sola en menos de una hora.
3. **Edita el trabajo:** reordena fotos (la primera es la portada), quita una, pásalo a borrador. Desaparece de la web.
4. **Clientes:** busca "marta", filtra por "Presupuesto enviado", abre a Jorge y cambia su estado, añade notas y vincula un trabajo.
5. **Ajustes → Perfil:** cambia el logo o la portada y revisa la web.
6. **Ajustes → Fondo de tu página:** elige «Papel» o sube una imagen, guarda y recarga la web: el fondo cambia.
7. **Calendario:** mira los plazos del mes con un punto de color por persona, filtra por Lucía o Nora, crea un plazo («Nuevo plazo»), márcalo como hecho y cambia los colores en «Cambiar los colores del equipo». Si Nora lo tiene abierto en otro móvil, lo ve al momento.

### Qué puedes probar en la Fase 1

1. **Registro:** crea una cuenta (en local no hace falta confirmar el email).
2. **Asistente de alta:** cuatro pasos (negocio y dirección de tu página, presentación, contacto y redes, resumen). La dirección se sugiere a partir del nombre y se comprueba que esté libre.
3. **Pestañas:** Inicio (datos del negocio y enlace a tu página), Ajustes (perfil, redes, cerrar sesión). Trabajos, Mensajes y Clientes llegan en las Fases 3 y 4.
4. **Inicio de sesión con un usuario demo** (ver abajo): entras directamente a las pestañas, con el aviso de "negocio de demostración".
5. **Recuperar contraseña:** en local el email llega a Inbucket (http://127.0.0.1:54324).

## Web pública (Next.js)

```bash
cp apps/web/.env.example apps/web/.env.local   # URL y anon key de Supabase + URL del sitio
pnpm --filter @komadeck/web dev                # http://localhost:3000
```

**Sin Supabase:** para ver la web con los datos de demostración sin levantar nada más:

```bash
KOMADECK_FIXTURES=1 pnpm --filter @komadeck/web dev
```

(El formulario no enviará nada en este modo, porque no hay Edge Function.)

### Páginas

| Ruta                          | Qué es                                                                                                                                                                                                               |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                           | Directorio con buscador (ignora tildes), filtros por sector y ciudad, y paginación                                                                                                                                   |
| `/[slug]`                     | Página del profesional: portada, trabajos, "Sobre…", formulario de contacto y **chat en directo** (botón flotante; el visitante deja nombre y email, y la conversación se guarda en su navegador para volver a ella) |
| `/[slug]/trabajos/[trabajo]`  | Detalle con galería y lightbox (teclado: ← → Esc)                                                                                                                                                                    |
| `/privacidad`, `/aviso-legal` | Plantillas RGPD/LSSI: **rellena tus datos** en `apps/web/src/config/legal.ts` (o variables `NEXT_PUBLIC_LEGAL_*`) y haz que las revise un profesional                                                                |
| `/sitemap.xml`, `/robots.txt` | Generados automáticamente (los negocios demo no se incluyen)                                                                                                                                                         |

### Rendimiento y SEO

- Cada página de negocio y de trabajo se genera la primera vez que alguien la visita y queda en caché (ISR). Se refresca cada hora o al momento con `/api/revalidate`.
- `next/image` sirve AVIF/WebP del tamaño justo, con dimensiones reservadas para que la página no salte al cargar.
- Metadatos por página: título, descripción, canonical, Open Graph y Twitter.
  - Al compartir un **trabajo**, se ve su foto real.
  - Al compartir un **negocio** o la portada, se ve una tarjeta generada con la marca.
- Datos estructurados JSON-LD: `LocalBusiness` y `CreativeWork`.
- Fuentes autoalojadas: no hay peticiones a Google Fonts.
- Los negocios de demostración llevan `noindex`.

### Revalidación al momento

`POST /api/revalidate` admite dos formas de autenticarse:

- **Desde la app** (Fase 3): `Authorization: Bearer <token de sesión>`. Solo revalida el negocio de ese usuario.
- **Desde un webhook o script:** cabecera `x-revalidate-secret: <REVALIDATE_SECRET>` y cuerpo `{"tags": ["business:mi-slug", "directory"]}`.

## Edge Functions

### Funciones

| Función            | Quién la llama                                | Qué hace                                                                      |
| ------------------ | --------------------------------------------- | ----------------------------------------------------------------------------- |
| `contact-submit`   | Formulario de la web                          | Antispam + crea o vincula el cliente + mensaje + push                         |
| `chat-start`       | Widget de chat (visitante con sesión anónima) | Abre la conversación de chat + push                                           |
| `chat-send`        | Widget de chat                                | Mensaje del visitante en _su_ conversación + push                             |
| `email-send`       | App (empresario)                              | Guarda la respuesta y la envía por correo con Resend (o la simula)            |
| `email-inbound`    | Webhook de Resend                             | Mete la respuesta del cliente en su conversación (sin el texto citado) + push |
| `ai-social-text`   | App (editor de trabajos)                      | Claude propone 3 textos para redes                                            |
| `ai-reply-suggest` | App (conversación)                            | Claude redacta un borrador de respuesta (nunca se envía solo)                 |
| `social-publish`   | App (al guardar un trabajo)                   | Envía el trabajo al escenario de Make                                         |
| `social-callback`  | Make                                          | Actualiza el estado de cada red y avisa al empresario                         |
| `team-invite`      | App (Ajustes → Equipo)                        | Envía el email de invitación al equipo (o lo simula)                          |
| `billing-connect`  | App (Ajustes → Facturación y cobros)          | Conecta el negocio con su propia cuenta de Stripe (Stripe Connect Express)    |
| `deposit-create`   | App (ficha del cliente → Pedir señal)         | Crea la señal, el enlace de pago de Stripe y lo envía por correo              |
| `stripe-webhook`   | Webhook de Stripe                             | Marca la señal como pagada (comprueba la firma) + push                        |
| `invoice-send`     | App (factura)                                 | Genera el PDF de la factura y lo envía por correo como adjunto                |

Todos los mensajes de clientes entran por estas funciones (los visitantes no pueden escribir directamente en la base de datos), así que todos generan aviso y pasan el antispam.

### contact-submit (formulario de la web)

1. Comprueba el origen (CORS con `ALLOWED_ORIGINS`) y el tamaño de la petición.
2. **Antispam:** campo trampa y tiempo mínimo de relleno (2,5 s). Si parece un bot, responde "ok" sin guardar nada.
3. Valida con el mismo esquema Zod que la web (`contactFormSchema`).
4. **Límite de envíos:** 5 por hora e IP, 3 por hora y email en cada negocio, y 100 al día por negocio. Las IP y los emails se guardan cifrados con hash.
5. Llama a `submit_contact` (SQL), que crea o vincula el cliente por email, reutiliza su conversación de correo y guarda el mensaje.

## Correo con Resend: tres niveles

| Nivel                    | Qué configuras                                   | Qué pasa al responder un correo desde la app                                                                                                                                                    |
| ------------------------ | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Simulado**          | Nada                                             | Se guarda en la conversación como "Simulado (no enviado)"                                                                                                                                       |
| **2. Resend en pruebas** | `RESEND_API_KEY`                                 | Se envía de verdad, **pero solo a tu propio email** (el de tu cuenta de Resend). Remitente `onboarding@resend.dev`. Si el cliente responde, su respuesta llega al email de contacto del negocio |
| **3. Completo**          | Clave + dominio verificado + recepción + webhook | Se envía a cualquier cliente desde tu dominio, y su respuesta entra sola en la misma conversación                                                                                               |

### Nivel 2 (sin dominio): pasos

1. Crea una cuenta en https://resend.com con el email en el que quieres recibir las pruebas.
2. **API Keys → Create API Key**, permiso **Full access**. Copia la clave (`re_…`) y no la compartas.
3. Ponla en `supabase/functions/.env` (en local) o en los secretos de Supabase (en producción):
   ```bash
   pnpm dlx supabase secrets set RESEND_API_KEY=re_tu_clave
   ```
4. Para probar: en la app, responde a una conversación de **correo** cuyo cliente tenga **tu** email. Por ejemplo, escríbete a ti mismo desde el formulario de la web.

### Nivel 3 (con dominio): pasos

1. **Domains → Add Domain** → `mail.tudominio.com` → copia los registros DNS en tu proveedor (IONOS, Spaceship…) → **Verify**.
2. Activa la **recepción** en el subdominio `respuestas.tudominio.com` (registro **MX** en ese subdominio, nunca en el dominio principal).
3. **Webhooks → Add Endpoint**:
   - URL: `https://<tu-proyecto>.supabase.co/functions/v1/email-inbound`
   - Evento: `email.received`
   - Copia el **signing secret** (`whsec_…`).
4. Guarda los secretos de las funciones:
   ```bash
   pnpm dlx supabase secrets set EMAIL_FROM="{business} vía KomaDeck <hola@mail.tudominio.com>" INBOUND_DOMAIN=respuestas.tudominio.com RESEND_WEBHOOK_SECRET=whsec_...
   ```
5. Prueba: responde a un cliente desde la app; cuando conteste a ese email, su respuesta aparece en la conversación y te llega un aviso.

> ⚠️ La forma exacta del webhook de recepción de Resend se ha programado con un adaptador tolerante (`email-inbound/handler.ts`, `parseInboundEvent`), pero no se ha podido probar contra Resend real. Al activar el nivel 3, envía un correo de prueba y revisa los logs de la función (**Supabase → Edge Functions → email-inbound → Logs**).

### Simular la respuesta de un cliente (sin dominio)

Recorre el camino real (webhook firmado → base de datos → push) sin necesitar dominio:

```bash
pnpm dlx supabase status   # copia la "service_role key"
```

```bash
SUPABASE_SERVICE_ROLE_KEY=<service_role> pnpm --filter @komadeck/db simulate:reply -- --texto "¡Perfecto, el martes me va bien!"
```

Usa la conversación de correo más reciente (o `--conversacion <id>`). Necesita `supabase functions serve` en marcha y el mismo `RESEND_WEBHOOK_SECRET` en `supabase/functions/.env`. **Solo en local:** la clave service_role nunca debe salir de tu ordenador.

## Notificaciones push (Expo)

1. Crea una cuenta en https://expo.dev → **Create a project** → nombre `komadeck`.
2. Copia el **ID** del proyecto en `apps/mobile/.env` → `EAS_PROJECT_ID=...` (no es secreto).
3. Abre la app con un usuario y acepta el permiso de notificaciones (o **Ajustes → Notificaciones → Activar notificaciones**).
4. Escríbete desde el chat o el formulario de la web: te llega el aviso, y al tocarlo se abre la conversación.

Notas:

- Las push necesitan un **móvil real**; en el simulador no funcionan.
- **Android:** Expo Go no admite notificaciones push. Para probarlas hace falta una "versión de desarrollo" de la app (se prepara con EAS Build en la Fase 5). En iPhone puedes probar con Expo Go; si no te llegan, usa también la versión de desarrollo.
- En **Ajustes → Notificaciones** eliges qué avisos recibir: mensajes, clientes nuevos y redes.
- Al cerrar sesión, ese móvil deja de recibir avisos.

### Probar en local

```bash
cp supabase/functions/.env.example supabase/functions/.env
pnpm dlx supabase functions serve --env-file supabase/functions/.env
```

Con eso, el formulario de la web local envía a `http://127.0.0.1:54321/functions/v1/contact-submit`.

### Desplegar

```bash
pnpm dlx supabase secrets set ALLOWED_ORIGINS=https://tu-dominio.com
```

```bash
for f in contact-submit chat-start chat-send email-send email-inbound ai-social-text ai-reply-suggest social-publish social-callback team-invite billing-connect deposit-create stripe-webhook invoice-send; do pnpm dlx supabase functions deploy $f --no-verify-jwt; done
```

(Las funciones comprueban el token por su cuenta: los visitantes del chat usan sesiones anónimas y el webhook de Resend va firmado.)

> Los esquemas de `packages/shared` se copian a `supabase/functions/_shared/komadeck` (Deno exige extensiones `.ts`). Si cambias un esquema, ejecuta `pnpm --filter @komadeck/db sync:shared`. Un test falla si la copia se queda desactualizada.

## Desplegar la web en Vercel

1. En https://vercel.com → **Add New → Project** → importa el repositorio.
2. **Root Directory:** `apps/web`. Vercel detecta Next.js y pnpm. Deja el comando de build por defecto; Turborepo compila `packages/shared` solo.
3. **Environment Variables:**
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SITE_URL`: tu dominio, por ejemplo `https://komadeck.app`
   - `REVALIDATE_SECRET`: genera uno con `openssl rand -hex 32`
   - Opcional: `NEXT_PUBLIC_LEGAL_OWNER`, `NEXT_PUBLIC_LEGAL_TAX_ID`, `NEXT_PUBLIC_LEGAL_ADDRESS`, `NEXT_PUBLIC_LEGAL_EMAIL`
4. Deploy. Después añade tu dominio a `ALLOWED_ORIGINS` de las Edge Functions y a las **Redirect URLs** de Supabase.

### Alternativa: Render

El archivo `render.yaml` ya está preparado.

1. En https://render.com → **New → Blueprint** → elige el repositorio.
2. Rellena `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `NEXT_PUBLIC_SITE_URL` (por ejemplo `https://komadeck-web.onrender.com`). `REVALIDATE_SECRET` se genera solo.
3. Pon esa URL en `ALLOWED_ORIGINS` y `WEB_URL` (secretos de las funciones) y en `EXPO_PUBLIC_WEB_URL` (app).

> En el plan gratuito, Render "duerme" la web si nadie la visita en un rato: la primera visita tarda unos 30–60 s. Ábrela un minuto antes de una presentación.

## Seguridad de las cuentas

**Contraseñas largas y únicas**

- Mínimo 12 caracteres, con letras y números (en la app y en Supabase: `minimum_password_length = 12` y `password_requirements = "letters_digits"` en `supabase/config.toml`).
- No pueden contener tu nombre ni tu email, ni palabras típicas («contraseña», «qwerty», «komadeck»…) o secuencias («12345», «aaaa»).
- Al crearla o cambiarla, la app comprueba que no aparezca en filtraciones conocidas con [Have I Been Pwned](https://haveibeenpwned.com/API/v3#PwnedPasswords). Solo se envían los 5 primeros caracteres del hash SHA-1 (k-anonimato): ni la contraseña ni el email salen del móvil. Sin conexión no bloquea.

**Verificación en dos pasos obligatoria**

- La primera vez que alguien entra, la app le pide activar una app de códigos (Google Authenticator, Microsoft Authenticator, 1Password…) con un código QR o la clave. Después, cada inicio de sesión pide el código de 6 números.
- No es solo la app: la base de datos (migración `20261201000011_mfa.sql`) exige sesión verificada (`aal2`) para ver o tocar cualquier dato de un negocio, subir imágenes o usar las funciones del equipo. Los visitantes anónimos del chat de la web no tienen cuenta y no se ven afectados.
- **Ajustes → Seguridad**: lista de dispositivos, añadir uno de reserva (recomendado por si pierdes el móvil) y quitar los que sobren (nunca el último).

**En el proyecto de Supabase en la nube** (Authentication → Sign In / Providers → Email, y Authentication → Multi-Factor):

1. Pon la longitud mínima de contraseña en **12** y los requisitos en **letras y números**.
2. Comprueba que **TOTP (app authenticator)** está activado (lo está por defecto).
3. Si tu plan lo permite, activa **«Prevent use of leaked passwords»**: así Supabase también rechaza contraseñas filtradas aunque alguien no use la app.

**Panel de administración con PIN de 6 números**

- En **Ajustes**, el dueño y los administradores tienen un apartado **Panel de administración** (perfil del negocio, fondo de la página, redes y gestión del equipo). Cada vez que entran les pide su **PIN de 6 números**; los empleados no lo ven.
- La primera vez se crea el PIN. No vale cualquiera: nada de repeticiones ni secuencias (`111111`, `123456`, `121212`…).
- Una vez desbloqueado, el panel sigue abierto **10 minutos** (o hasta pulsar «Bloquear» o salir de la app).
- **5 intentos fallidos** lo bloquean **15 minutos**.
- **¿PIN olvidado?** Cierra sesión y vuelve a entrar con tu contraseña y el código de dos pasos: durante los 10 minutos siguientes puedes crear uno nuevo sin el anterior. Para cambiarlo en otro momento: **Ajustes → Seguridad** (pide el actual).
- No es solo una pantalla: la base de datos (migración `20261201000013_admin_pin.sql`) rechaza cambios en el negocio, el logo, la portada o el fondo, invitar, expulsar o cambiar roles y el color de otra persona si el panel no está desbloqueado. El PIN se guarda cifrado con bcrypt y nadie puede leerlo desde la app. Cambiar tus propios avisos o tu color no pide PIN.

Las cuentas de demostración no tienen la verificación activada: al entrar por primera vez, la app te pedirá activarla con tu app de códigos.

## Equipos: varias personas en la misma empresa

Cada persona entra en la **misma app** con **su propia cuenta**, y todos trabajan sobre los datos de la misma empresa.

| Rol               | Puede                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------ |
| **Dueño**         | Todo: editar el negocio, invitar y quitar a cualquiera, cambiar roles. No puede salir del equipo |
| **Administrador** | Editar el negocio y las redes, invitar y quitar **empleados**                                    |
| **Empleado**      | Trabajos, clientes y mensajes. No edita el negocio ni el equipo. Puede salir                     |

### Invitar a un empleado

1. **Ajustes → Equipo → Invitar a alguien**: email y rol. Le llega un correo con los pasos (o, sin Resend, la invitación se crea igual y se lo dices tú).
2. La persona instala la app y **se registra con ese mismo email**.
3. Antes del asistente de alta ve «Te han invitado a … → **Unirme**». Si prefiere, puede crear su propio negocio.

Cada cuenta pertenece a una sola empresa. Las invitaciones caducan a los 14 días, y en **Equipo** se ven las pendientes y se pueden cancelar.

Los avisos push de mensajes y clientes nuevos llegan a los móviles de **todo el equipo**.

Usuario de demostración: `equipo@demo.komadeck.app` / `demo-komadeck-2026` (empleada de Estudio Lumen). También hay una invitación pendiente para `invitado@demo.komadeck.app`: regístrate con ese email para probar el «Unirme».

### Expulsar a alguien del equipo

En **Ajustes → Equipo**, el botón **Expulsar** aparece junto a cada persona que puedes sacar: el dueño puede expulsar a cualquiera (menos a sí mismo) y un administrador solo a empleados. Antes de hacerlo, la app pide confirmación.

- Pierde el acceso al momento: la base de datos deja de enseñarle clientes, mensajes, trabajos y calendario, y su móvil deja de recibir avisos.
- Sus plazos pendientes del calendario pasan a «Sin asignar» (los hechos se conservan) y la app te dice cuántos.
- Deja de contar en la tarifa por miembros.
- Si cambias de idea, vuelve a invitarle.

### Tarifa por miembros

- **Plan base: 15 € al mes**, con **5 miembros** incluidos (dueño incluido). Cada miembro extra cuesta **2 € al mes**.
- En **Equipo** se ve el uso y el total mensual, por ejemplo «7 miembros · 2 extra · Total: 19,00 €/mes», y al invitar por encima del límite la app pide confirmación mostrando el coste.
- El precio y el límite están en la tabla `pricing` y solo se cambian desde Supabase (SQL Editor), nunca desde la app:
  ```sql
  update public.pricing set base_plan_cents = 1500, included_members = 5, extra_member_cents = 200;
  ```
- ⚠️ **Esto calcula y muestra el coste, pero no cobra.** Para cobrar hace falta una pasarela de pago (por ejemplo, Stripe con suscripciones por cantidad).

## Cobros: señales con Stripe y facturas

Desde la ficha de cada cliente: **Pedir señal** y **Nueva factura**. En Ajustes → **Facturas y señales** está todo lo emitido, lo cobrado y lo pendiente.

### Señales (pago por adelantado)

1. Escribes el encargo, el precio total y el porcentaje (30 % por defecto). La app calcula la señal.
2. Se crea un **enlace de pago de Stripe** y, si el cliente tiene email, se le envía por correo. También puedes compartirlo por WhatsApp.
3. El cliente paga con tarjeta en la página de Stripe y vuelve a `/pago` en la web. La señal pasa a **Pagada** sola (webhook) y te llega un aviso al móvil.
4. ¿Te ha pagado por transferencia, Bizum o en efectivo? Pulsa **Marcar pagada**. Esto funciona aunque no tengas Stripe.

El enlace caduca en 24 horas (límite de Stripe); con **Crear enlace de pago** se hace otro.

**El dinero va directamente a la cuenta de Stripe de cada negocio** (Stripe Connect Express). KomaDeck no lo toca ni cobra comisión. Stripe cobra la suya.

### Facturas

- Datos fiscales del negocio en Ajustes → **Facturación y cobros** (panel de administración, con PIN): nombre o razón social, NIF, dirección, IBAN, IVA e IRPF por defecto, porcentaje de señal y serie.
- En la ficha del cliente puedes guardar su **NIF y dirección de facturación**.
- **Nueva factura:** conceptos con cantidad y precio sin IVA, IVA (21, 10, 4 o 0 % con motivo de exención), retención de IRPF (0, 7 o 15 %) y vencimiento. Los totales se ven mientras escribes y las **señales ya pagadas se descuentan** de lo que falta por pagar.
- **Numeración correlativa por año y sin huecos** (`F2026-0001`, `F2026-0002`…), calculada en la base de datos.
- **Una factura emitida no se puede modificar ni borrar.** Solo cambia su estado: _Emitida_, _Enviada_ o _Cobrada_. Los datos del emisor y del cliente se guardan tal como estaban al emitirla.
- **Ver PDF** abre la factura (A4, con IVA, IRPF, señal y pendiente). **Enviar factura** la manda al cliente por correo con el PDF adjunto, a través de Resend. Las respuestas van al email de contacto del negocio.

Los totales se calculan igual en la app (`invoiceTotals` en `packages/shared`) y en la base de datos (`issue_invoice`), y hay tests que lo comprueban.

### Quién puede hacer qué

| Acción                                                   | Quién                                             |
| -------------------------------------------------------- | ------------------------------------------------- |
| Pedir señales, emitir facturas, enviarlas, marcar cobros | Todo el equipo (con la verificación en dos pasos) |
| Datos fiscales y conectar Stripe                         | Dueño y administradores, con el PIN del panel     |
| Marcar una señal como pagada con tarjeta                 | Solo el webhook de Stripe (con firma)             |

### ⚠️ Lo que no hace (consulta a tu gestoría)

- **No envía las facturas a Hacienda (VeriFactu)** ni hace facturas rectificativas. Si te equivocas en una factura, la rectificativa hay que hacerla aparte.
- No hace facturas de anticipo: la señal cobrada se descuenta en la factura final como _ya pagado_.
- Los tipos de IVA e IRPF dependen de tu actividad. La app solo ofrece los habituales.

### Configurar Stripe (cuenta necesaria)

Necesitas una **cuenta de Stripe** (gratis, en dashboard.stripe.com). **No pegues las claves en el chat ni en la app**: van solo como secretos de las Edge Functions.

1. En Stripe, activa **Connect** (Ajustes → Connect) y elige cuentas **Express**.
2. Copia la **clave secreta** (Desarrolladores → Claves de API; usa `sk_test_…` para probar) y guárdala:
   ```bash
   pnpm dlx supabase secrets set STRIPE_SECRET_KEY=sk_test_...
   ```
3. Crea el webhook (Desarrolladores → Webhooks → Añadir endpoint):
   - URL: `https://<tu-proyecto>.supabase.co/functions/v1/stripe-webhook`
   - Marca **«Escuchar eventos de cuentas conectadas»**.
   - Eventos: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired` y `account.updated`.
4. Copia su **secreto de firma** (`whsec_…`) y guárdalo:
   ```bash
   pnpm dlx supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
   ```
5. Comprueba que `WEB_URL` apunta a tu web: Stripe devuelve al cliente a `WEB_URL/pago`.
6. En la app, cada negocio entra en Ajustes → Facturación y cobros → **Conectar Stripe** y completa el alta de Stripe.

Sin `STRIPE_SECRET_KEY` todo lo demás funciona: las señales se guardan y se marcan como pagadas a mano, y las facturas se emiten y se envían.

## Claude (sugerencias con IA)

| Dónde                                                         | Qué hace                                                                                                                                                                | Qué no hace nunca                                  |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| **Trabajos → Texto para redes → ✨ Sugerir texto con Claude** | 3 propuestas (cercana, profesional, breve) a partir del título, la descripción y la categoría                                                                           | Publicar sin que elijas y guardes                  |
| **Mensajes → conversación → ✨ Sugerir respuesta**            | Borrador en el cuadro de texto, teniendo en cuenta la conversación y tus notas del cliente. Si falta un dato (precio, fecha…), deja un hueco como `[precio]` y te avisa | Enviar nada: siempre lo revisas y pulsas enviar tú |

Configuración:

1. Entra en https://console.anthropic.com → **API Keys → Create Key**. Añade saldo en **Billing**: estos textos son cortos y cuestan céntimos.
2. Guárdala como secreto (nunca en la app ni en la web):
   ```bash
   pnpm dlx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
   ```
   En local, ponla en `supabase/functions/.env`.

Detalles técnicos:

- Modelo `claude-opus-5-5` con esfuerzo bajo (son textos cortos), respuesta en JSON validada con Zod y respaldo automático del servidor si el modelo rechaza una petición.
- Límite: 30 sugerencias por hora y usuario.
- Los textos de clientes y trabajos se envían como _datos_ (entre etiquetas y escapados): un cliente no puede "dar órdenes" a Claude escribiéndolas en un mensaje.

## Redes sociales con Make

Guía completa para principiantes: **[MAKE_SETUP.md](MAKE_SETUP.md)**.

Resumen:

1. Al guardar un trabajo **publicado** con "Publicar también en redes", la app llama a `social-publish`. Esta función crea una fila "Pendiente" por red conectada y envía el trabajo al webhook de Make.
2. El escenario de Make publica en cada red y llama a `social-callback` con el resultado. La app lo muestra al momento ("Publicado" o "Error" con el motivo) y te llega una notificación.
3. Las redes ya publicadas no se repiten al editar el trabajo. Si una falla: **"Reintentar las que fallaron"**.

Secretos:

```bash
pnpm dlx supabase secrets set MAKE_WEBHOOK_URL="https://hook.eu1.make.com/..." MAKE_CALLBACK_SECRET="$(openssl rand -hex 32)"
```

## App en el móvil con EAS Build

Expo Go sirve para casi todo, pero las **notificaciones push en Android** necesitan una "versión de desarrollo" propia. Se compila en los servidores de Expo; no necesitas Android Studio ni Xcode.

### 1. Preparar

```bash
npm install -g eas-cli
```

```bash
cd apps/mobile && eas login
```

En `apps/mobile/.env` deben estar `EAS_PROJECT_ID` (de expo.dev) y `EXPO_OWNER` (tu usuario de Expo).

### 2. Android: credenciales de notificaciones (FCM)

Google exige su servicio (Firebase Cloud Messaging) para las push en Android:

1. https://console.firebase.google.com → **Add project** → `komadeck` (Analytics no hace falta).
2. **Add app → Android** → paquete `app.komadeck.mobile` → descarga **google-services.json** y guárdalo en `apps/mobile/` (está en `.gitignore`).
3. Firebase → **Project settings → Service accounts → Generate new private key** (un JSON).
4. Sube ese JSON a Expo:
   ```bash
   eas credentials
   ```
   Elige **Android → production → Google Service Account → FCM V1**. También puedes hacerlo en expo.dev → tu proyecto → **Credentials**.

> Expo cambia a veces estos menús. Si algo no coincide, sigue la guía oficial: https://docs.expo.dev/push-notifications/fcm-credentials/

### 3. Compilar e instalar la versión de desarrollo

```bash
eas build --profile development --platform android
```

Al terminar (unos 10–20 min), Expo te da un enlace o un QR para **instalar el APK** en tu móvil. Después arranca el servidor de desarrollo y abre la app instalada (no Expo Go):

```bash
pnpm --filter @komadeck/mobile exec expo start --dev-client
```

Para iPhone, `eas build --profile development --platform ios` necesita una cuenta de Apple Developer (de pago). Para clase basta con Android, o con Expo Go en iPhone.

### 4. Versión para enseñar o publicar

```bash
eas build --profile preview --platform android
```

Genera un APK instalable para compartir. Para las tiendas: `eas build --profile production` y `eas submit` (necesitas cuentas de Google Play y Apple).

## Lista de despliegue completa

1. **Supabase (nube):** crea el proyecto, activa los inicios de sesión anónimos, añade las Redirect URLs (`komadeck://**` y la URL de la web) y ejecuta `supabase link` y `supabase db push`.
2. **Secretos de las funciones:**
   ```bash
   pnpm dlx supabase secrets set ALLOWED_ORIGINS=https://tu-web WEB_URL=https://tu-web RESEND_API_KEY=re_... ANTHROPIC_API_KEY=sk-ant-... MAKE_WEBHOOK_URL=https://hook... MAKE_CALLBACK_SECRET=...
   ```
   Con dominio propio, añade `EMAIL_FROM`, `INBOUND_DOMAIN` y `RESEND_WEBHOOK_SECRET`. Para cobrar señales con tarjeta, añade `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET` (ver _Cobros → Configurar Stripe_).
3. **Funciones:** despliégalas con el bucle de la sección _Edge Functions → Desplegar_.
4. **Web:** en Vercel o Render, con las variables de `apps/web/.env.example`.
5. **App:** `apps/mobile/.env` con la URL y la anon key de Supabase, la URL de la web, `EAS_PROJECT_ID` y `EXPO_OWNER`; después `eas build`.
6. **Make:** sigue [MAKE_SETUP.md](MAKE_SETUP.md).
7. **Legal:** rellena `apps/web/src/config/legal.ts` (o las variables `NEXT_PUBLIC_LEGAL_*`).

## Datos de demostración

`supabase/seed.sql` crea **2 negocios ficticios**, marcados con `is_demo = true` y "(demo)" en el nombre:

| Negocio                                                  | Slug                 | Usuario                    | Contraseña           |
| -------------------------------------------------------- | -------------------- | -------------------------- | -------------------- |
| Estudio Lumen (demo), ilustración y cerámica en Valencia | `estudio-lumen-demo` | `lumen@demo.komadeck.app`  | `demo-komadeck-2026` |
| Taller Roble (demo), carpintería artesanal en Bilbao     | `taller-roble-demo`  | `roble@demo.komadeck.app`  | `demo-komadeck-2026` |
| Empleada de Estudio Lumen (rol empleado)                 | —                    | `equipo@demo.komadeck.app` | `demo-komadeck-2026` |

Las imágenes de demostración son ilustraciones con el sello "DEMO", generadas por `apps/web/scripts/generate-demo-images.mjs` y servidas desde `apps/web/public/demo/`. Lumen tiene **datos fiscales ficticios** (NIF de ejemplo `B00000000`), una señal pagada por Bizum (Marta) y otra pendiente (Jorge), sin Stripe conectado. Incluyen trabajos (uno en borrador), clientes en distintos estados, conversaciones de chat y correo, y publicaciones en redes con estados _publicado_, _error_ y _pendiente_. **No cargues el seed en producción.**

## Calidad: lint, tipos y tests

```bash
pnpm check          # lint + typecheck + tests de todo el monorepo
pnpm format         # formatea con Prettier
```

| Paquete                     | Tests                                                                                                                                                                                                                                                                |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared`           | Contraste WCAG de todos los pares de color, logo, esquemas Zod, antispam, utilidades de correo (texto citado, direcciones de respuesta, HTML seguro) y cliente de Supabase                                                                                           |
| `supabase` (base de datos)  | **RLS real:** ejecuta las migraciones y el seed en un Postgres embebido (PGlite) que simula Supabase, y comprueba qué pueden ver y hacer el público, cada empresario y cada visitante del chat; además, las funciones SQL de contacto, chat, correo, push y buscador |
| `supabase` (Edge Functions) | Contacto, chat, correo (niveles 1–3, errores de Resend, firma del webhook, texto citado), push de Expo (preferencias, tokens caducados), Claude (prompts sin inyección, errores, formato) y Make (payload, reintentos, token HMAC). `deno check` en CI               |
| `apps/web`                  | Vitest: filtros, SEO, revalidación, tokens CSS iguales a `shared`, formulario (validación, 422, 429, sin conexión), lightbox y chat (inicio, tiempo real sin duplicados, volver a la conversación, errores, Escape)                                                  |
| `apps/web` (e2e)            | Playwright en escritorio y móvil con datos de ejemplo: búsqueda, envío del formulario, lightbox con teclado, metadatos, sitemap, 404                                                                                                                                 |
| `apps/mobile`               | Asistente de alta, inicio de sesión, fotos (compresión y plan de cambios), clientes (buscador y filtros), bandeja y conversación (filtros, marcar leído, estado de entrega), sugerencias de Claude (no se envían solas) y reintento en redes                         |

Los e2e de la web (compilan la web con datos de ejemplo):

```bash
pnpm --filter @komadeck/web exec playwright install chromium
```

```bash
pnpm --filter @komadeck/web e2e
```

`deno check` de las Edge Functions (necesita Deno instalado):

```bash
pnpm --filter @komadeck/db check:functions
```

GitHub Actions ejecuta `pnpm check`, `deno check` de las funciones y los e2e en cada push (`.github/workflows/ci.yml`).

## Identidad visual

Los tokens viven en `packages/shared/src/tokens` y los usan la app y la web. Son los mismos de la landing de KomaDeck.

- **Paleta:** Rosa Eléctrico `#FF2E93`, Mandarina Ácido `#FF6B00`, Cyan Vibrante `#00E5FF`, Tinta Profunda `#140E2E`, Negro Mate `#0B081A`, Off-White `#F8F9FA`.
- **Gradiente** rosa → mandarina: solo en el botón principal de cada pantalla (`<Button variant="primary">`).
- **Tipografías:** Space Grotesk (titulares y botones), Inter (texto) y Plus Jakarta Sans (solo el logotipo).
- **Forma:** tarjetas con radio de 20 px; botones y etiquetas en píldora.
- **Logo:** `packages/shared/src/brand/logo.ts` genera el isotipo en SVG (color, mono claro y mono oscuro). Los iconos de la app salen de ahí.

**Accesibilidad (decisiones verificadas con tests):**

- El texto blanco sobre rosa (3,5:1) o mandarina (2,9:1) **no llega a 4,5:1**. Por eso el texto del botón con gradiente va en **Tinta** (5,4:1 y 6,5:1).
- Para textos y enlaces rosas sobre fondo claro se usa `#D4006F` (4,9:1). El `#FF2E93` queda para iconos, indicadores y fondos.

## Seguridad y claves

- Las apps solo usan la clave **pública** de Supabase. `createKomaClient` se niega a arrancar si detecta una clave secreta.
- Los secretos (Anthropic, Resend, Make, Stripe, service role) viven solo como secretos de las Edge Functions (`supabase secrets set`). Ni la app ni la web los conocen.
- Cada app tiene su `.env.example` sin valores reales; los `.env` están en `.gitignore`.
