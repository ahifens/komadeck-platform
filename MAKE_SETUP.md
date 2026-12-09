# Publicar en redes con Make: guía paso a paso

Esta guía explica cómo crear en **Make** (make.com) el "escenario" que publica tus trabajos en **Instagram, Facebook y LinkedIn** cuando los guardas en la app con **"Publicar también en redes"** activado.

No necesitas saber programar: todo se hace arrastrando bloques en la web de Make.

> ℹ️ Los nombres de los botones y módulos de Make pueden variar un poco con el tiempo. Si algo no coincide exactamente, busca el más parecido (por ejemplo, "Create a Post" en lugar de "Create a Photo Post").

---

## Cómo funciona

```
App KomaDeck ──(guardar trabajo)──► Edge Function social-publish
                                          │
                                          ▼  (webhook con los datos del trabajo)
                                   Escenario de Make
                                    ├─► Instagram ─┐
                                    ├─► Facebook  ─┼─► avisa a KomaDeck (social-callback)
                                    └─► LinkedIn  ─┘        │
                                                            ▼
                                          La app muestra "Publicado ✓" o el error
```

1. Al guardar un trabajo, KomaDeck envía a Make **un mensaje** (webhook) con el título, el texto, las fotos y qué redes usar.
2. Make publica en cada red activada.
3. Al terminar cada red, Make **avisa a KomaDeck** con el resultado. La app lo muestra al momento y te llega una notificación.

---

## Antes de empezar

| Necesitas                                                                            | Por qué                                                                                                                        |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Cuenta gratuita en **make.com**                                                      | Para crear el escenario                                                                                                        |
| **Página de Facebook** de tu negocio                                                 | Facebook solo permite publicar automáticamente en páginas, no en perfiles personales                                           |
| **Instagram profesional** (empresa o creador) **vinculado a esa página de Facebook** | Es un requisito de Meta para publicar desde otras apps                                                                         |
| Perfil o página de empresa en **LinkedIn**                                           | Para publicar en LinkedIn                                                                                                      |
| Las Edge Functions **desplegadas en Supabase** (README → Edge Functions)             | Make necesita poder llamar a `social-callback` por internet. Con Supabase solo en tu ordenador, Make no puede avisar de vuelta |

Usa solo las redes que quieras: si no tienes LinkedIn, no hagas esa parte.

---

## Paso 1. Crear el escenario y el webhook

1. Entra en **make.com** y pulsa **Create a new scenario** (o **+ Create scenario**).
2. Pulsa el **+** grande del centro, busca **Webhooks** y elige **Custom webhook**.
3. Pulsa **Add** (o **Create a webhook**), llámalo `komadeck` y pulsa **Save**.
4. Make te muestra una **URL** del tipo `https://hook.eu1.make.com/abc123…`. Pulsa **Copy address to clipboard**.
5. Guárdala como secreto de Supabase. Desde la carpeta del proyecto:
   ```bash
   pnpm dlx supabase secrets set MAKE_WEBHOOK_URL="https://hook.eu1.make.com/abc123..."
   ```
6. Crea también el secreto con el que Make demostrará que es él quien avisa de vuelta:
   ```bash
   pnpm dlx supabase secrets set MAKE_CALLBACK_SECRET="$(openssl rand -hex 32)"
   ```
   No tienes que copiarlo en Make: KomaDeck se lo envía en cada mensaje como `callback_token`.

## Paso 2. Enseñar a Make cómo son los datos

Make necesita recibir **un ejemplo** para saber qué campos llegan.

1. En el módulo del webhook, pulsa **Redetermine data structure** (o deja el módulo "escuchando" con **Run once**).
2. Envíale un ejemplo. La forma más fácil: en otra terminal, con la URL de tu webhook:
   ```bash
   curl -X POST "https://hook.eu1.make.com/abc123..." -H "Content-Type: application/json" -d '{
     "work_id": "c0000000-0000-4000-8000-000000000001",
     "title": "Retrato ilustrado de Luna",
     "text": "¡Nuevo retrato terminado! Acuarela sobre papel de algodón. #ilustracion #valencia",
     "link": "https://tu-web.com/estudio-lumen/trabajos/retrato-ilustrado-de-luna",
     "image_url": "https://picsum.photos/id/1/1080/1080.jpg",
     "image_urls": ["https://picsum.photos/id/1/1080/1080.jpg"],
     "business_name": "Estudio Lumen",
     "instagram": true,
     "facebook": true,
     "linkedin": true,
     "callback_url": "https://TU-PROYECTO.supabase.co/functions/v1/social-callback",
     "callback_token": "token-de-ejemplo"
   }'
   ```
   (La otra opción es guardar un trabajo desde la app con "Publicar también en redes" activado.)
3. Make debe decir **Successfully determined**. Ya conoce los campos: `title`, `text`, `image_url`, `instagram`, `facebook`, `linkedin`, `callback_url` y `callback_token`.

| Campo                                 | Qué es                                                              |
| ------------------------------------- | ------------------------------------------------------------------- |
| `text`                                | Texto de la publicación (el que escribiste o el que sugirió Claude) |
| `image_url`                           | Foto de portada, como URL pública en JPEG                           |
| `image_urls`                          | Todas las fotos (por si quieres hacer carruseles más adelante)      |
| `link`                                | Enlace a la página del trabajo en tu web                            |
| `instagram` / `facebook` / `linkedin` | `true` si hay que publicar en esa red                               |
| `callback_url` / `callback_token`     | Para avisar a KomaDeck del resultado (paso 5)                       |

## Paso 3. Separar por redes (Router)

1. Pasa el ratón por el lado derecho del webhook y pulsa el **+**. Busca **Flow Control** y elige **Router**.
2. Del router salen ramas. Crea **una rama por red** (pulsa el **+** del router para añadir más).
3. En cada rama, pulsa la **llave inglesa** o el punto entre el router y el siguiente módulo y elige **Set up a filter**:
   - **Rama Instagram:** etiqueta `Instagram`; condición: `instagram` (del webhook) → **Boolean operators: Equal to** → `true`.
   - **Rama Facebook:** lo mismo con `facebook`.
   - **Rama LinkedIn:** lo mismo con `linkedin`.

Así cada rama solo se ejecuta si esa red está activada para el trabajo.

## Paso 4. Un módulo de publicación en cada rama

La primera vez, cada módulo te pedirá **conectar tu cuenta** (botón **Add** o **Create a connection**) e iniciar sesión en esa red. Acepta los permisos que pida.

### Instagram

- Módulo: **Instagram for Business → Create a Photo Post**.
- **Page / Account:** tu cuenta de Instagram profesional.
- **Photo URL:** mapea `image_url`.
- **Caption:** mapea `text`.

> Instagram solo acepta fotos **JPEG** con proporción entre **4:5** (vertical) y **1,91:1** (horizontal). Las fotos más alargadas (por ejemplo, 3:4) dan error. Si te pasa, recórtalas un poco antes de subirlas.

### Facebook

- Módulo: **Facebook Pages → Create a Photo Post** (o **Create a Post** si quieres solo texto + enlace).
- **Page:** tu página.
- **Photo URL:** `image_url`.
- **Message:** `text`. Puedes añadir al final un salto de línea y el `link`.

### LinkedIn

- Módulo: **LinkedIn → Create a User Image Post** (perfil personal) o **Create an Organization Image Post** (página de empresa).
- **Content / Text:** `text`.
- **Image:** `image_url`.

## Paso 5. Avisar a KomaDeck del resultado

Al final de **cada rama**, añade un módulo que diga a KomaDeck si ha ido bien.

1. Tras el módulo de la red, pulsa **+** y elige **HTTP → Make a request**.
2. Configúralo así:
   - **URL:** mapea `callback_url` (del webhook).
   - **Method:** `POST`.
   - **Body type:** `Raw`.
   - **Content type:** `JSON (application/json)`.
   - **Request content** (ejemplo para la rama de Instagram):
     ```json
     {
       "work_id": "{{1.work_id}}",
       "network": "instagram",
       "status": "published",
       "url": "",
       "token": "{{1.callback_token}}"
     }
     ```
     - `{{1.work_id}}` y `{{1.callback_token}}` se insertan **mapeando** los campos del webhook. Haz clic en el cuadro y elígelos de la lista; no los escribas a mano.
     - Si el módulo de la red devuelve un enlace a la publicación (Permalink, URL o similar), mapéalo en `"url"`. Si no, déjalo vacío.
     - En las otras ramas cambia `"network"` por `"facebook"` o `"linkedin"`.

### Avisar también si falla (recomendado)

Así la app te dirá _por qué_ no se publicó.

1. Haz clic derecho sobre el módulo de la red (Instagram, Facebook o LinkedIn) y elige **Add error handler**.
2. Elige **Ignore** (para que el resto del escenario siga) y, antes de él, añade otro **HTTP → Make a request** igual que el anterior, pero con:
   ```json
   {
     "work_id": "{{1.work_id}}",
     "network": "instagram",
     "status": "error",
     "error": "{{error.message}}",
     "token": "{{1.callback_token}}"
   }
   ```
   `{{error.message}}` también se mapea desde la lista. Si no la ves, escribe un texto fijo como `"Error al publicar en Instagram"`.

## Paso 6. Activar el escenario

1. Pulsa **Save** (el disquete, abajo).
2. Activa el interruptor **Scheduling** / **ON** y elige **Immediately** ("en cuanto lleguen datos").
3. ¡Listo! Si el escenario está **OFF**, KomaDeck marcará las publicaciones con el error "Make no ha respondido".

---

## Probarlo

1. En la app: **Ajustes → Redes** → activa "Publicar mis trabajos en…" para tus redes.
2. **Trabajos → Subir trabajo** → foto, título, "Publicar también en redes" activado (prueba antes **✨ Sugerir texto con Claude**) → **Guardar**.
3. En el trabajo verás cada red en **Pendiente**, y en unos segundos pasará a **Publicado** o **Error** (con el motivo).
4. En Make, **History** muestra cada ejecución, paso a paso, por si algo falla.

## Problemas frecuentes

| Qué ves                                                    | Qué hacer                                                                                                             |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| "Falta configurar Make (MAKE_WEBHOOK_URL)"                 | Repite el paso 1.5 y vuelve a desplegar las funciones                                                                 |
| "Make no ha respondido"                                    | El escenario está **OFF** o la URL del webhook ha cambiado                                                            |
| Se queda en **Pendiente** para siempre                     | El módulo HTTP del final no llega. Revisa la URL (`callback_url`) y que las funciones estén desplegadas (no en local) |
| Error 401 en el módulo HTTP                                | El `token` no es el `callback_token` mapeado o has cambiado `MAKE_CALLBACK_SECRET`                                    |
| Error 422 en el módulo HTTP                                | Falta algún campo o tiene otro nombre: `work_id`, `network`, `status` y `token` son obligatorios                      |
| Instagram: "aspect ratio"                                  | Usa fotos entre 4:5 y 1,91:1                                                                                          |
| Instagram: "Instagram necesita al menos una foto"          | Los trabajos sin fotos no se publican en Instagram                                                                    |
| Facebook o Instagram dejan de funcionar al cabo de semanas | La conexión de Meta caduca: en Make, **Connections → Reauthorize**                                                    |

## Reintentar

Si una red falla, en la app abre el trabajo y pulsa **"Reintentar las que fallaron"**. Solo se reenvían esas redes; las ya publicadas no se repiten.

## Límites del plan gratuito de Make

El plan gratuito tiene un número limitado de **operaciones al mes** (cada módulo que se ejecuta cuenta como una). Para un proyecto de clase sobra, pero vigílalo en **Organization → Usage** si publicas mucho.
