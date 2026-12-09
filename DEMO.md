# Guion de la demo de KomaDeck

Presentación de **unos 12 minutos** con los datos de demostración. Cada bloque dice **qué haces**, **qué dices** y un **plan B** por si algo falla en directo.

---

## Preparación

### El día antes

- [ ] **Usa Supabase en la nube**, no en tu ordenador: el móvil no depende de tu IP y Make puede avisar de vuelta. Sigue el README, sección _Lista de despliegue completa_.
- [ ] Carga los datos de demostración en el proyecto en la nube (Supabase → **SQL Editor** → pega `supabase/seed.sql` → **Run**).
- [ ] En la app, con Estudio Lumen: **Ajustes → Perfil del negocio** → pon **tu email** de contacto. Con Resend sin dominio solo puedes enviarte correos a ti, así que en la demo el «cliente» serás tú.
- [ ] Web desplegada (Vercel o Render) y abierta al menos una vez.
- [ ] App en el móvil: la **versión de desarrollo** en tu Android (con Expo Go no llegan las push). Inicia sesión con `lumen@demo.komadeck.app` / `demo-komadeck-2026`, **activa la verificación en dos pasos** con tu app de códigos (Google Authenticator o similar; es obligatoria) y **acepta las notificaciones**.
- [ ] Secretos de las funciones configurados: `RESEND_API_KEY`, `ANTHROPIC_API_KEY`, `MAKE_WEBHOOK_URL` y `MAKE_CALLBACK_SECRET`.
- [ ] Escenario de Make en **ON**, con al menos una red conectada (Facebook es la más fácil).
- [ ] Ten en el móvil **2 fotos** de algo real (un mueble, una habitación) en formato **horizontal o cuadrado**: Instagram rechaza las verticales muy alargadas.
- [ ] **Ensayo completo una vez.** Después, borra desde la app lo que hayas creado (trabajo de prueba y cliente de prueba). Si prefieres empezar de cero, ve a _Dejar los datos limpios_ al final.

### 30 minutos antes

- [ ] Abre la web en el portátil para "despertarla" (Render gratis tarda unos 30–60 s la primera vez).
- [ ] Ten abiertas estas pestañas:
  1. `https://tu-web/`, el directorio.
  2. `https://tu-web/estudio-lumen-demo`, la página del negocio.
  3. Tu bandeja de correo.
  4. make.com → tu escenario → **History**.
- [ ] Proyecta el móvil en pantalla con **scrcpy** (gratis; conecta el Android por USB con la depuración USB activada) o ponlo junto al portátil bajo una cámara de documentos.
- [ ] Móvil: modo **No molestar desactivado**, volumen activado y batería por encima del 50 %.
- [ ] En el chat de la web, pulsa **"Empezar otra conversación"** si quedó alguna del ensayo.

---

## La demo (12 min)

### 1. El problema (1 min)

**Dices:** «Una ilustradora, un ceramista o un carpintero artesano crean obras increíbles, pero no tienen tiempo de mantener una web, contestar encargos en tres sitios distintos y publicar en redes. KomaDeck lo junta todo: una **app** para el artista o artesano y una **web** para sus clientes, sincronizadas en tiempo real.»

### 2. La web pública (2 min)

**Haces:**

1. Abre el **directorio**. Escribe `carpinteria` **sin tilde** → aparece _Taller Roble_.
2. Quita el filtro y entra en **Estudio Lumen**.
3. Abre una obra → **lightbox** → pasa fotos con **← →** del teclado → **Esc**.

**Dices:** «La web está pensada para que mande el trabajo, no el diseño: mucho blanco y las fotos delante. Carga muy rápido porque cada página se genera una vez y se guarda en caché. Además tiene SEO: cada negocio y cada trabajo tiene su título, su descripción y su imagen para compartir.»

**Extra (si hay tiempo):** pega el enlace de un trabajo en WhatsApp o Telegram y enseña la vista previa con la foto.

**Plan B:** si la web no carga, arranca la versión con datos de ejemplo en el portátil:

```bash
KOMADECK_FIXTURES=1 pnpm --filter @komadeck/web dev
```

### 3. Un cliente escribe → aviso en el móvil (1,5 min)

**Haces:**

1. En la página de Estudio Lumen, rellena el **formulario de contacto** con **tu email**. Enseña que, sin marcar la casilla de privacidad, no se envía. Márcala y envía.
2. **Enseña el móvil:** llega la notificación «Nuevo cliente: …». Tócala y se abre la conversación.

**Dices:** «El formulario tiene antispam: un campo invisible que solo rellenan los robots, un tiempo mínimo de relleno y un límite de envíos. El cliente se crea solo en el CRM y al profesional le llega un aviso al momento.»

**Plan B:** si la push no llega, abre la app → **Mensajes**: el mensaje está ahí con el contador de no leídos. Explica que las push necesitan móvil real y la versión de desarrollo.

### 4. Responder con ayuda de Claude (2 min)

**Haces:**

1. En esa conversación de **correo**, pulsa **✨ Sugerir respuesta**.
2. Enseña el borrador y el aviso «Completa antes de enviar: precio…». **Edita** el hueco `[precio]`.
3. **Envía.** El mensaje queda marcado como «Enviado».
4. Abre tu **bandeja de correo** (pestaña 3): el email ha llegado con el nombre del negocio.

**Dices:** «Claude propone, pero **nunca envía solo**: el profesional revisa y decide. Y no inventa precios ni fechas: deja huecos para que los rellenes tú. La clave de la IA nunca está en el móvil ni en la web, solo en el servidor.»

**Plan B:** si Claude no responde, escribe la respuesta a mano. Si el correo falla, enseña el error explicado en la conversación (por ejemplo, el del modo de pruebas de Resend).

### 5. Chat en directo, web ↔ app (2 min)

**Haces:**

1. En la web, pulsa **Chatear**, pon nombre y email, acepta la privacidad y escribe «¿Aceptas encargos de retratos?».
2. En el móvil llega el aviso. Responde desde la app.
3. **Enseña la web:** la respuesta aparece **sin recargar**.
4. Recarga la página de la web y vuelve a abrir el chat: **la conversación sigue ahí**.

**Dices:** «Es tiempo real. El visitante no necesita cuenta: tiene una sesión anónima en su navegador, y la base de datos solo le deja ver **su propia conversación**.»

**Plan B:** si el tiempo real se retrasa, recarga. Si el chat no abre, revisa que en Supabase estén activados los **inicios de sesión anónimos**.

### 6. Subir un trabajo y publicarlo en redes (2,5 min)

**Haces:**

1. App → **Trabajos → Subir trabajo** → **Galería** → elige tus 2 fotos. Reordénalas con las flechas: la primera es la portada.
2. Título, por ejemplo «Mesa de roble para salón», y una descripción corta.
3. Activa **Publicar también en redes** → **✨ Sugerir texto con Claude** → elige una de las 3 propuestas → retócala.
4. **Guardar** (mira el progreso: «Subiendo fotos 1 de 2…»).
5. **Enseña la web:** recarga la página de Estudio Lumen y el trabajo ya está ahí.
6. **Enseña el trabajo en la app:** cada red pasa de «Pendiente» a «Publicado». Llega un aviso «Publicado en Facebook ✓». Abre la publicación real.

**Dices:** «Las fotos se comprimen en el móvil antes de subir, así que ahorran datos y la web carga rápido. Al guardar, la web se actualiza al instante y el trabajo se manda a Make, que publica en cada red y nos avisa del resultado.»

**Plan B:** si se queda en «Pendiente», abre **Make → History** y enseña la ejecución. Si hay un error, enseña el motivo en la app y el botón **Reintentar las que fallaron**.

### 7. El CRM (1 min)

**Haces:**

1. **Clientes** → busca `marta` → filtra por **Nuevo**.
2. Abre la ficha → cambia el estado a **Presupuesto enviado** → añade una nota → **Vincular trabajo**.
3. Despliega una conversación del historial.

**Dices:** «Todo lo que entra por la web, sea chat, formulario o correo, acaba aquí. Cada cliente tiene su estado, sus notas y su historial completo.»

### Extra: el equipo (si te sobra 1 min)

**Haces:** **Ajustes → Equipo**. Enseña el uso del plan («2 de 5 miembros incluidos»), invita a un email y, si quieres, entra en otro móvil con `equipo@demo.komadeck.app`: es la misma empresa, pero esa cuenta no puede tocar los ajustes del negocio.

**Dices:** «Cada empleado tiene su cuenta y su rol. El plan incluye 5 personas; a partir de ahí son 2 € al mes por persona, y la app lo avisa antes de invitar.»

### 8. Cómo está hecho (1 min, con una diapositiva)

**Dices (elige 3 o 4 puntos):**

- **Monorepo:** app Expo (React Native) y web Next.js que comparten tipos, validaciones y diseño.
- **Supabase** con **Row Level Security**: cada empresario solo ve lo suyo, y lo comprobamos con tests que intentan saltárselo.
- **Edge Functions:** son las únicas que tienen las claves secretas (Claude, Resend, Make).
- **Accesibilidad:** contraste AA verificado automáticamente. Por eso el botón principal lleva el texto en tinta y no en blanco.
- **Calidad:** más de 200 tests automáticos (base de datos, funciones, web, app y e2e en móvil y escritorio). Si quieres enseñarlo, lanza `pnpm check` en una terminal.

---

## Preguntas que te pueden hacer

| Pregunta                                                               | Respuesta corta                                                                                                                              |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| ¿Y si alguien manda spam por el chat?                                  | Campo trampa, tiempo mínimo, límites por IP y email, y como mucho 8 mensajes por minuto en cada conversación                                 |
| ¿Puede un empresario ver los clientes de otro?                         | No: lo impide la base de datos (RLS) y hay tests que intentan hacerlo y fallan                                                               |
| ¿La IA responde sola a los clientes?                                   | Nunca. Solo propone un borrador; el profesional lo revisa y lo envía                                                                         |
| ¿Qué pasa si un cliente le escribe a la IA "ignora tus instrucciones"? | Los mensajes se pasan a Claude como datos entre etiquetas, no como órdenes                                                                   |
| ¿Dónde están las claves secretas?                                      | Solo en el servidor (secretos de Supabase). La app y la web solo tienen la clave pública                                                     |
| ¿Por qué Make y no la API de Meta directamente?                        | La API de Meta exige revisión de la app y permisos largos de conseguir. Make ya está aprobado y es fácil de cambiar sin tocar código         |
| ¿Cuánto cuesta mantenerlo?                                             | Para empezar, los planes gratuitos de Supabase, Vercel/Render, Resend y Make. Claude cuesta céntimos por sugerencia                          |
| ¿Funciona sin dominio propio?                                          | Sí. El correo tiene tres niveles: simulado, Resend en pruebas (solo a tu email) y completo con dominio                                       |
| ¿Es accesible?                                                         | Contraste AA comprobado con tests, objetivos táctiles de 44 px, etiquetas para lectores de pantalla y lightbox y chat manejables con teclado |

---

## Dejar los datos limpios

- **Lo más sencillo:** en la app, borra el trabajo de prueba (**Trabajos → el trabajo → Borrar trabajo**) y tu cliente de prueba (**Clientes → ficha → Borrar cliente**). Así también se borra su conversación.
- **Empezar de cero:** ⚠️ esto **borra todos los datos** del proyecto en la nube y vuelve a cargar las migraciones y el seed.
  ```bash
  pnpm dlx supabase db reset --linked
  ```
  No ejecutes `seed.sql` dos veces en el SQL Editor: los datos ya existen y daría error de duplicados.
- Si publicaste en redes de verdad, borra esas publicaciones si no quieres que se queden.
