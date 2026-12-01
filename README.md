# KomaDeck

Plataforma para profesionales y pequeños negocios: una **app móvil** para gestionar clientes, subir trabajos y responder mensajes, y una **web pública** con el portfolio de cada negocio y formas de contacto (formulario y chat en directo).

> **Estado:** Fase 1 completada (monorepo, base de datos con RLS, datos de demostración y autenticación en la app).
> Las secciones marcadas con 🔜 se completan en las fases siguientes.

---

## Índice

1. [Estructura](#estructura)
2. [Requisitos](#requisitos)
3. [Instalación](#instalación)
4. [Supabase](#supabase)
5. [App móvil (Expo)](#app-móvil-expo)
6. [Datos de demostración](#datos-de-demostración)
7. [Calidad: lint, tipos y tests](#calidad-lint-tipos-y-tests)
8. [Identidad visual](#identidad-visual)
9. [Seguridad y claves](#seguridad-y-claves)
10. [Próximas fases](#próximas-fases)

---

## Estructura

```
komadeck/
├─ apps/
│  ├─ mobile/            App Expo (React Native + Expo Router) para el empresario
│  └─ web/               🔜 Web pública Next.js (Fase 2)
├─ packages/
│  └─ shared/            Tokens de diseño, logo, esquemas Zod, tipos y cliente de Supabase
├─ supabase/
│  ├─ migrations/        Tablas, RLS, Storage y Realtime
│  ├─ seed.sql           2 negocios de DEMOSTRACIÓN
│  ├─ tests/             Tests de RLS (Postgres embebido con PGlite)
│  └─ functions/         🔜 Edge Functions (Fases 2–5)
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

### Qué puedes probar en la Fase 1

1. **Registro:** crea una cuenta (en local no hace falta confirmar el email).
2. **Asistente de alta:** cuatro pasos (negocio y dirección de tu página, presentación, contacto y redes, resumen). La dirección se sugiere a partir del nombre y se comprueba que esté libre.
3. **Pestañas:** Inicio (datos del negocio y enlace a tu página), Ajustes (perfil, redes, cerrar sesión). Trabajos, Mensajes y Clientes llegan en las Fases 3 y 4.
4. **Inicio de sesión con un usuario demo** (ver abajo): entras directamente a las pestañas, con el aviso de "negocio de demostración".
5. **Recuperar contraseña:** en local el email llega a Inbucket (http://127.0.0.1:54324).

## Datos de demostración

`supabase/seed.sql` crea **2 negocios ficticios**, marcados con `is_demo = true` y "(demo)" en el nombre:

| Negocio                                        | Slug                 | Usuario                   | Contraseña           |
| ---------------------------------------------- | -------------------- | ------------------------- | -------------------- |
| Estudio Lumen (demo), interiorismo en Valencia | `estudio-lumen-demo` | `lumen@demo.komadeck.app` | `demo-komadeck-2026` |
| Taller Roble (demo), carpintería en Bilbao     | `taller-roble-demo`  | `roble@demo.komadeck.app` | `demo-komadeck-2026` |

Incluyen trabajos (uno en borrador), clientes en distintos estados, conversaciones de chat y correo, y publicaciones en redes con estados _publicado_, _error_ y _pendiente_. **No cargues el seed en producción.**

## Calidad: lint, tipos y tests

```bash
pnpm check          # lint + typecheck + tests de todo el monorepo
pnpm format         # formatea con Prettier
```

| Paquete           | Tests                                                                                                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared` | Contraste WCAG de todos los pares de color, logo, esquemas Zod, antispam, cliente de Supabase                                                                                                 |
| `supabase`        | **RLS real:** ejecuta las migraciones y el seed en un Postgres embebido (PGlite) que simula Supabase, y comprueba qué puede ver y hacer el público, cada empresario y cada visitante del chat |
| `apps/mobile`     | Lógica del asistente de alta, traducción de errores y pantalla de inicio de sesión                                                                                                            |

GitHub Actions ejecuta `pnpm check` en cada push (`.github/workflows/ci.yml`).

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
- Los secretos (Anthropic, Resend, Make, service role) irán solo como variables de entorno de las Edge Functions.
- Cada app tiene su `.env.example` sin valores reales; los `.env` están en `.gitignore`.

## Próximas fases

- 🔜 **Fase 2:** web pública (directorio, página de cada negocio, lightbox, formulario de contacto con antispam, SEO, Open Graph, sitemap) y despliegue en Vercel.
- 🔜 **Fase 3:** app con trabajos (cámara/galería, compresión, subida) y clientes.
- 🔜 **Fase 4:** chat en tiempo real, correo con Resend y notificaciones push.
- 🔜 **Fase 5:** Claude (textos y respuestas sugeridas) y publicación en redes con Make (`MAKE_SETUP.md`), además de EAS Build.
