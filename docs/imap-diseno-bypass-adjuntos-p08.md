# Diseño — Corrección de seguridad server-side para adjuntos (P0.8 ETAPA 3.4)

**Etapa**: P0.8 ETAPA 3.4 — diseño previo a la implementación.
**Fecha**: 2026-12-28.
**Ámbito**: repositorio local `itsm-gestion-servicios-ti` (worktree `t3-ebf63ba5-669b82241fa51bd3`), rama `main`.
**Estado**: solo diseño. Ningún cambio de código, despliegue ni llamada a producción.

> **Nota sobre el documento de referencia**: la tarea cita
> `docs/imap-auditoria-frontera-adjuntos-p08.md`. **Ese archivo no existe en el
> repositorio** (verificado con `ls docs/`). La auditoría de frontera que sí
> existe y describe el riesgo equivalente es
> `docs/imap-auditoria-recepcion-correo-imap.md` (61 KB) junto con
> `docs/imap-cierre-t5-web-p08.md` (cierre de T5). El diseño de abajo se
> reconstruyó a partir del **código real** del repositorio, que es la fuente
> primaria; el diseño no depende de un documento que no está en el repo.

---

## 1. Diagnóstico: el bypass, demostrado con código

### 1.1 La política de Storage que abre la puerta

`supabase/migrations/20261022000001_portal_de_soporte.sql:302-315` creó:

```sql
CREATE POLICY "Portal: staff y cliente suben adjuntos a sus tickets"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'ticket-attachments'
  AND (
    public.portal_is_support_staff()
    OR (
      (storage.foldername(name))[1] = 'tickets'
      AND public.portal_can_view_attachment_path(name)
    )
  )
);
```

Esa es la **única** política de `INSERT` vigente sobre el bucket: la anterior
("Authenticated users can upload ticket attachments", más laxa: bastaba con
`auth.uid() IS NOT NULL`) ya fue eliminada por la misma migración, en su
línea 299. La política actual exige, eso sí, que la ruta empiece por
`tickets/` y que el usuario "vea" ese ticket.

**Consecuencia**: cualquier usuario con sesión válida (staff, auditor, técnico
o cliente del portal de un ticket propio) puede insertar **cualquier objeto** en
el bucket `ticket-attachments` con una llamada directa a la API de Storage:

```
POST {SUPABASE_URL}/storage/v1/object/ticket-attachments/tickets/<ticket_uuid>/payload.exe
Authorization: Bearer <JWT del usuario>
```

La única condición es que la ruta empiece por `tickets/` y que el usuario
"vea" ese ticket. **No hay ninguna validación de MIME, extensión, tamaño ni
firma en el servidor.** El bucket es privado (`public = false`, migración
`20261022000001:295-297`), lo que evita la *lectura* anónima, pero no la
*escritura* de contenido arbitrario.

Comprobado por ejecución en PostgreSQL aislado (ver §7 y
`tests/sql/adjuntos/10_politicas_previas.sql`): en el estado previo, tanto un
staff como el cliente de un ticket **consiguen** insertar un `.exe` y una ruta
arbitraria en el bucket.

### 1.2 La única validación existente vive en el navegador

`src/services/attachmentPolicy.ts` (creado en la ETAPA 3.2, cierre de T5) es la
**única** barrera contra un ejecutable, un MIME falsificado o un doble
extensión. Se ejecuta en el cliente: el usuario que controla el navegador
controla la validación. El servicio `src/services/ticketAttachmentService.ts`
la invoca y después sube el archivo directamente a Storage con la sesión del
usuario (`supabase.storage.from("ticket-attachments").upload(...)`, línea 43).

Por tanto el bypass es real y trivial:

| Vector | Control que lo detiene | Resultado |
|---|---|---|
| `.exe` subido por la UI | `attachmentPolicy.ts` (cliente) | **bloqueado** |
| `.exe` subido por `POST /storage/v1/object/...` | ninguna política valida contenido | **PERMITIDO** |

### 1.3 Defectos de consistencia asociados (mismo flujo)

1. **Doble escritura no atómica**: primero se sube el objeto (línea 43) y después
   se inserta la fila en `ticket_attachments` (línea 49). Si el `insert` falla,
   queda un **objeto huérfano** sin metadatos; si el `upload` falla, no hay fila
   (correcto). No hay compensación en ningún sentido.
2. **Ruta parcialmente controlada por el atacante**: el prefijo es
   `Date.now()` y el nombre viene del cliente (saneado a `[a-zA-Z0-9._-]`), pero
   conserva los puntos, de modo que la clave final es predecible y colisiona
   (`Date.now()` con milisegundo) o se repite entre reintentos.
3. **Fallback que filtra la ruta**: `resolveAttachmentUrl` (línea 153-164) cae a
   `getPublicUrl()` cuando la firma falla. Con el bucket privado devuelve una
   URL inútil, pero es un *fail-open* que expone el `file_path`.
4. **Rutas de escritura adicionales** al mismo bucket, todas con
   `service_role` (correctas por diseño, pero con validación propia):
   - `supabase/functions/create-portal-ticket/index.ts:368` — **ruta web**
     (Portal de Soporte): valida solo MIME y tamaño, **no** extensión ni
     firma. Es el mismo bypass con otro disfraz.
   - `supabase/functions/receive-ticket-email/index.ts:1324-1329` — **ruta de
     correo entrante** (webhook de Resend): **no validaba nada**. Ni MIME, ni
     tamaño, ni extensión, ni firma: cualquier adjunto del correo, incluido
     un ejecutable, entraba al bucket tal cual. Es el agujero más grave de los
     tres: aquí ni siquiera existía una barrera de cliente.
   - `supabase/functions/poll-imap-tickets/index.ts:152` — ruta IMAP: valida con
     `imap-limits.ts` (extensión bloqueada + firma), pero con un criterio
     distinto al de la ruta web.
   - `supabase/functions/migrate-ticket-images/index.ts:39-41` — script de
     backfill **fuera del flujo normal**: sube a una ruta que no empieza por
     `tickets/` (`<ticket_id>/<uuid>.<ext>`), **no inserta fila** en
     `ticket_attachments` y no está declarado en `config.toml`. Deja objetos
     huérfanos por diseño. Queda fuera del alcance de esta etapa (ver §6).
   - `supabase/functions/_shared/slim-html.ts:64` — imágenes inline a
     Cloudinary (no es el bucket de tickets).
5. **Ruta Cloudinary del frontend** (`addAttachmentCloudinary`,
   `ticketAttachmentService.ts:78-140`): el navegador sube **directo** a
   Cloudinary con una firma; la validación es solo de cliente, igual que en la
   ruta del bucket.

---

## 2. Decisiones de diseño

### D-1 — El servidor es la única autoridad de validación

Regla general: **ningún byte llega a un backend de almacenamiento sin pasar por
una validación server-side**. La validación del cliente se conserva como
*defensa en profundidad* y para dar feedback inmediato, pero deja de ser el
control de seguridad.

### D-2 — Toda escritura pasa por una Edge Function autenticada

Se crea `supabase/functions/upload-ticket-attachment`:

- `verify_jwt = true` en `supabase/config.toml`: el gateway valida la firma del
  token antes de que la función se ejecute.
- Dentro de la función, `autorizarLlamada()` (`_shared/edge-auth.ts`) **rechaza
  el rol `anon`** (la anon key es pública y equivale a "cualquiera") y valida la
  sesión contra Auth (`getUser()`), de modo que un token revocado o una sesión
  cerrada no sirve.
- **`service_role` no se usa como atajo de autorización**: la función usa el
  cliente privilegiado *después* de haber resuelto y comprobado la identidad del
  usuario. El orden es: `autorizarLlamada` → validar ticket → validar archivo →
  y solo entonces escribir.

### D-3 — La autorización sobre el ticket la decide la base de datos

No se reimplementa en TypeScript la regla de acceso al ticket (sería una
copia que puede divergir). La función llama al **helper ya existente**
`public.portal_can_view_ticket(uuid)` **con el JWT del propio usuario**:

```ts
const usuario = createClient(URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
const { data } = await usuario.rpc("portal_can_view_ticket", { p_ticket_id: ticketId });
```

El helper es `SECURITY DEFINER` y lee `auth.uid()` / `auth.jwt()` de los claims
de la petición, es decir, ve **exactamente lo mismo** que ven las políticas RLS
de `tickets`, `ticket_attachments` y `storage.objects`. Ventajas:

- Paridad por construcción con `Portal: staff y cliente ven adjuntos de sus
  tickets` y con `storage.objects` SELECT.
- `portal_is_support_staff()` cubre `('admin','owner','tecnico','auditor')`
  (versión vigente: `20261029000006_fix_helpers_y_listas_owner.sql:46-56`).
- Un cliente del portal solo puede adjuntar a **sus** tickets (`client_id` o
  `sender_email`).

Complemento obligatorio: `portal_can_view_ticket` devuelve `true` para staff
**aunque el ticket no exista**, así que la función valida además la **existencia
del ticket** y responde `404` si no existe.

### D-4 — Política de Storage: se cierra la puerta directa

Se eliminan las dos políticas de `INSERT` sobre `storage.objects` para el bucket
`ticket-attachments`:

- `"Authenticated users can upload ticket attachments"`
- `"Portal: staff y cliente suben adjuntos a sus tickets"`

Resultado: `authenticated` (y `anon`) **no pueden escribir** en el bucket. Las
escrituras legítimas pasan por la Edge Function, que usa `service_role`
(`rolebypassrls`, ya configurado en el proyecto) y por tanto no depende de las
políticas de `storage.objects`.

Se conservan:

- `SELECT` (`Portal: staff y cliente leen adjuntos de sus tickets`) — necesaria
  para `createSignedUrl`.
- `DELETE` (`Admins can delete ticket attachments`) — los admins borran
  objetos.
- No hay política de `UPDATE` en `storage.objects` para este bucket: nadie
  sobrescribe objetos.

La migración **verifica** el resultado (falla si queda alguna política de
escritura activa sobre el bucket) y lo documenta, para que una política futura
no reintroduzca el bypass por descuido.

### D-5 — Rutas únicas y protección contra sobrescritura

La ruta la construye **el servidor**, a partir de dos datos que el cliente no
controla:

```
tickets/<ticket_id>/<uuid4 sin guiones>-<nombre saneado>
```

- `<ticket_id>`: UUID validado del cuerpo (formato verificado con regex
  *y* contra la existencia real del ticket).
- `<uuid4>`: generado en el servidor (`crypto.randomUUID()`), con el prefijo de
  fecha ya no es necesario: garantiza unicidad y hace la ruta impredecible.
- `<nombre saneado>`: un **único segmento**; se eliminan separadores de ruta,
  se filtran caracteres de control y se restringe el alfabeto.

La clave no depende del contenido ni del reloj → **reintentos idénticos no
colisionan** y dos tickets nunca comparten objeto.

Sobre la sobrescritura, dos capas:

1. `upsert: false` en la llamada a Storage (por defecto): si la clave existe,
   Storage responde error y la función aborta. No se sobrescribe nada.
2. El UUID del servidor hace la colisión practically imposible.

El **nombre original** del archivo no se pierde: se guarda tal cual en
`ticket_attachments.file_name` (columna de metadatos, no ruta).

### D-6 — Consistencia entre Storage y `ticket_attachments`

Secuencia con compensación:

```
1. validar archivo          (si falla → 400, no se escribe nada)
2. subir objeto             (si falla → 500, no hay fila)
3. insertar fila            (si falla → BORRAR el objeto y devolver 500)
4. registrar en historial
```

- Nunca queda una fila sin objeto (el `insert` es posterior al `upload`).
- Nunca queda un objeto sin fila (el `insert` falla → se borra el objeto).
- El `file_path` de la fila **es** la clave del objeto, por construcción.

Se añade además una restricción de base de datos sobre
`ticket_attachments.file_path` que prohíbe traversal (`..` como segmento),
ruta absoluta, segmentos vacíos y rutas absurdamente largas. Es compatible con
las tres formas de ruta que existen hoy:

| Origen | Forma de `file_path` |
|---|---|
| Web (bucket) | `tickets/<uuid>/<uuid>-<nombre>` |
| IMAP | `tickets/<uuid>/inbound-<hash>-<nombre>` |
| Cloudinary | `itsm-images/tickets/<uuid>/<nombre>_<rand>` |

### D-7 — Un módulo de política compartido (paridad web ↔ IMAP)

El criterio de adjuntos vive hoy duplicado en dos lugares que han divergido:

| Criterio | Web (`attachmentPolicy.ts`, T5) | IMAP (`imap-limits.ts`) |
|---|---|---|
| MIME permitido | 14 tipos (incluye `application/x-zip-compressed`) | 13 tipos |
| Tamaño | 20 MB | 10 MB |
| Extensión bloqueada | 27 extensiones, **todos** los segmentos | 27 extensiones, **solo el último** |
| Extensión obligatoria | sí (fail-closed) | no |
| Extensión en lista blanca | sí | no |
| Coherencia extensión ↔ MIME | sí | no |
| Firma PDF | `%PDF-` en los primeros 1024 bytes | `%PDF-` en el offset 0 |
| Firma office legado (`.doc`/`.xls`) | ninguna | PK u OLE2 |

Se crea **`supabase/functions/_shared/attachment-policy.ts`** como fuente
única, con dos *perfiles* explícitos:

```ts
export interface AttachmentPolicyProfile {
  maxBytes: number;
  allowedMimeTypes: readonly string[];
  requiresExtension: boolean;
}
export const WEB_ATTACHMENT_POLICY: AttachmentPolicyProfile;   // 20 MB, 14 MIME, extensión obligatoria
export const IMAP_ATTACHMENT_POLICY: AttachmentPolicyProfile;  // 10 MB, 13 MIME, extensión opcional
```

Lo que pasa a ser **compartido (una sola implementación)**:

- El conjunto de **extensiones ejecutables bloqueadas** (idéntico hoy en ambos).
- El **parseo** del nombre (segmentos, NFKC, puntos finales).
- La **tabla de firmas** del contenido.
- El **saneo del nombre** (`sanitizeAttachmentName`).
- La **construcción de la ruta** de Storage.

Lo que queda como **diferencia de perfil deliberada y documentada**:

| Perfil | MIME | Tamaño | Extensión obligatoria | Lista blanca de extensiones |
|---|---|---|---|---|
| Web | 14 (T5) | 20 MB | sí (T5, fail-closed) | sí |
| Correo entrante | 13 | 10 MB | no | no |

Las dos diferencias de la derecha son **restricciones de producto**, no de
seguridad, y están justificadas por el impacto operativo:

- **Extensión obligatoria**: en las rutas de correo un adjunto bloqueado
  implica **descartar el correo entero** (regla F5-13). Exigir extensión
  rechazaría correos legítimos cuyo adjunto no trae nombre de archivo, y el
  usuario se quedaría sin ticket. En la ruta web el usuario tiene interfaz
  para corregir el nombre antes de subir.
- **Lista blanca de extensiones**: un `.log` o un `.bak` con MIME `text/plain`
  es un adjunto legítimo de correo. Bloquearlo en la ruta de correo
  descartaría el correo entero por un archivo inocuo. En la ruta web, en
  cambio, el conjunto de formatos admitidos es cerrado y está publicado.

Lo que decide si algo entra —**extensiones ejecutables bloqueadas (sobre todos
los segmentos del nombre), MIME en la lista blanca y firma del
contenido**— es **idéntico en las dos rutas**. Eso es lo que verifica la suite
de paridad (`tests/attachmentPolicyParity.test.ts`).

Dos diferencias más, ya documentadas: el **tope de tamaño** (20 MB web / 10 MB
correo entrante) y el **conjunto de MIME** (14 / 13) son decisiones de negocio
ya fijadas (T5 §"Restricciones": el límite web de 20 MB no se modifica; la
ruta IMAP tiene su propio límite).

Un endurecimiento colateral de esta unificación: la ruta de correo entrante
ahora comprueba **todos** los segmentos de extensión (antes solo el último),
de modo que `factura.pdf.exe` queda bloqueado.

### D-8 — Endurecimiento de la regla de firma de PDF

La regla web (`%PDF-` en cualquier lugar de los primeros 1024 bytes) es
**más laxa** que la IMAP (`%PDF-` en el offset 0). La tolerancia al preámbulo
es una concesión del *lector* (ISO 32000-1 §7.5.2), no un requisito de
almacenamiento: un ejecutable cuyo primer kilobyte contenga la cadena `%PDF-`
la atravesaría.

Se unifica la regla a la **estricta** (`%PDF-` en el offset 0) en ambos
perfiles. Es un **endurecimiento de la ruta web** y un cambio neutro en IMAP.
Los PDF reales empiezan con `%PDF-` en el offset 0 (Ghostscript, LaTeX, Word,
Chrome, macOS Preview); los preámbulos son residuales.

La regla de office legado (`.doc`, `.xls`) también se unifica a la de IMAP
(PK u OLE2), lo que **endurece** la ruta web: hoy un `.doc` con contenido
arbitrario pasa la validación del cliente.

Con estas dos unificaciones, la **paridad web ↔ correo entrante es exacta** en
todo lo que decide aceptar o rechazar un archivo, salvo los criterios de
perfil documentados arriba. Eso es lo que verifica la suite de paridad.

### D-9 — El frontend pasa a usar la Edge Function

`src/services/ticketAttachmentService.ts`:

- `addAttachment(ticketId, file)` → `supabase.functions.invoke("upload-ticket-attachment", { body: formData })`.
  `supabase-js` detecta `FormData` y **no** fija `Content-Type`, de modo que el
  navegador manda `multipart/form-data` con su `boundary` (comportamiento
  verificado en `node_modules/@supabase/functions-js/dist/main/FunctionsClient.js:62-66`).
  El `Authorization: Bearer <JWT del usuario>` lo añade el wrapper
  `fetchWithAuth` de `supabase-js` (`dist/main/lib/fetch.js:59-74`), que
  adjunta el access token de la sesión (o la anon key si no hay sesión → el rol
  `anon`, que la función rechaza).
- La ruta Cloudinary **también** pasa por la función, indicando el backend
  pedido (`supabase` | `cloudinary`) en un campo del formulario. El servidor
  valida los bytes y, si corresponde, sube a Cloudinary con el secreto del
  servidor (`_shared/cloudinary-upload.ts`, ya usado por `slim-html.ts`). Así
  ninguna ruta de carga web queda con validación solo de cliente.
- Se conserva la validación de cliente (`attachmentPolicy.ts`) como defensa en
  profundidad: el mensaje de error sigue siendo inmediato y barato.
- El mensaje de rechazo del **servidor** se propaga al usuario: `supabase-js`
  lanza `FunctionsHttpError` con la `Response` sin leer, y el servicio extrae
  el `error` del cuerpo JSON (por ejemplo «Extensión de archivo no
  permitida») en lugar del genérico «non-2xx status code».

### D-10 — Rutas de escritura backend

- `create-portal-ticket` (Portal de Soporte): se le aplica el perfil **web**
  del módulo compartido. Hoy solo validaba MIME y tamaño: un ejecutable
  renombrado a `.pdf` entraba por esta vía.
- `receive-ticket-email` (webhook de Resend): se le aplica el perfil
  **correo entrante**. Hoy **no validaba nada**: era el agujero más grande.
- `poll-imap-tickets` (IMAP): se le aplica el perfil **correo entrante**, con
  los mismos criterios que aplica hoy, más el chequeo de todos los segmentos
  de extensión (endurecimiento que no rechaza correo legítimo).
- `slim-html.ts`: escribe en Cloudinary, no en el bucket de tickets. Sin
  cambios.
- `migrate-ticket-images`: backfill puntual fuera del flujo normal, con ruta
  fuera de `tickets/` y sin fila de metadatos. **Fuera del alcance de esta
  etapa** (ver §6, riesgo residual R-5).

### D-11 — La decisión de seguridad se separa del adaptador de Deno

Para que la lógica crítica sea **verificable** y no solo "contract-locked",
se separa en dos piezas:

- `supabase/functions/_shared/attachment-upload.ts` — **orquestación pura**:
  recibe el archivo ya leído y un contexto de dependencias, y devuelve el
  veredicto. No importa nada de Deno ni de Supabase, así que se ejercita
  directamente en Vitest con dependencias falsas (401/403/404/400/500,
  compensación, orden de las comprobaciones, unicidad de la ruta).
- `supabase/functions/upload-ticket-attachment/index.ts` — **adaptador**:
  aporta Deno (`Deno.serve`, `formData`, `crypto.randomUUID`) y Supabase
  (clientes, Storage, RPC) y traduce el resultado a HTTP.

Es el mismo patrón que ya usa el repo con `_shared/imap-cutover.ts` +
`poll-imap-tickets/index.ts`.

### D-12 — El `service_role` no es atajo de autorización

El orden dentro del orquestador es fijo y está verificado por pruebas:

```
1. identidad (401)  → 2. autorización sobre el ticket (403)
→ 3. existencia del ticket (404) → 4. política del archivo (400)
→ 5. subida → 6. metadatos (con compensación) → 7. historial
```

Nada se escribe (ni en Storage ni en la tabla) antes de los pasos 1 a 4, y el
rol `service_role` está **rechazado** en el paso 1: este endpoint es de
usuario, y sin sesión no hay identidad que validar.

---

## 3. Arquitectura resultante

```
Navegador                          Supabase (proyecto rpcivoqkuwwkyfmqprcz)
──────────                          ─────────────────────────────────────────
addAttachment(ticketId, file)
  ├─ validateAttachmentFile()  ← defensa en profundidad (cliente)
  └─ functions.invoke("upload-ticket-attachment", FormData)
                                    │
                                    ├─ gateway: verify_jwt = true
                                    ├─ autorizarLlamada()  → userId (rechaza anon)
                                    ├─ rpc portal_can_view_ticket(ticket) con el JWT del usuario
                                    ├─ ¿ticket existe? ─no→ 404
                                    ├─ validar archivo (perfil web, servidor)
                                    ├─ ruta canónica: tickets/<uuid>/<uuid>-<nombre>
                                    ├─ storage.upload(upsert:false)   ← service_role
                                    ├─ insert ticket_attachments       ← service_role
                                    │     └─ si falla → storage.remove() (compensación)
                                    └─ insert ticket_history

Escritura directa a Storage por un usuario normal
  └─ storage.objects: SIN política de INSERT → 400/403 del API de Storage
```

---

## 4. Contrato de la Edge Function

`POST /functions/v1/upload-ticket-attachment` — `multipart/form-data`:

| Campo | Tipo | Descripción |
|---|---|---|
| `ticket_id` | texto | UUID del ticket (obligatorio). |
| `backend` | texto | `supabase` (por defecto) o `cloudinary`. |
| `file` | archivo | Un solo archivo (obligatorio). |

Respuestas:

| Código | Cuerpo | Significado |
|---|---|---|
| 200 | `{ attachment: {…} }` | Adjunto subido y registrado. |
| 400 | `{ error, code }` | Archivo rechazado por la política (`code` ∈ `mime_no_permitido`, `tamano_excedido`, `extension_bloqueada`, `extension_no_permitida`, `extension_ausente`, `extension_mime_inconsistente`, `contenido_no_correspondiente`). |
| 401 | `{ error }` | Sin sesión válida (o rol `anon`). |
| 403 | `{ error }` | El usuario no puede ver ese ticket. |
| 404 | `{ error }` | El ticket no existe. |
| 409 | `{ error }` | Choque de ruta (no debería ocurrir: UUID del servidor). |
| 500 | `{ error }` | Fallo de Storage o de base de datos (con compensación). |

---

## 5. Artefactos de la etapa

| Tipo | Archivo | Contenido |
|---|---|---|
| Nuevo | `supabase/functions/_shared/attachment-policy.ts` | Política compartida (mecanismos + perfiles web / correo entrante). |
| Nuevo | `supabase/functions/_shared/attachment-upload.ts` | Orquestación pura de la carga (orden de comprobaciones, veredicto, compensación). |
| Nuevo | `supabase/functions/upload-ticket-attachment/index.ts` | Edge Function de carga (adaptador de Deno/Supabase). |
| Nuevo | `supabase/migrations/20261228120000_cerrar_escritura_directa_adjuntos.sql` | Cierre de políticas de Storage + restricción de `file_path` + tope de tamaño del bucket. |
| Nuevo | `tests/attachmentPolicyParity.test.ts` | Paridad web ↔ correo entrante + reglas del módulo + ruta canónica. |
| Nuevo | `tests/uploadTicketAttachment.test.ts` | Comportamiento del orquestador + contract-locks de los artefactos reales. |
| Nuevo | `tests/sql/adjuntos/00_stub_storage_schema.sql` | Stub de esquema para PostgreSQL aislado (storage, auth, helpers del portal). |
| Nuevo | `tests/sql/adjuntos/10_politicas_previas.sql` | Estado previo real de las políticas + **demostración del bypass**. |
| Nuevo | `tests/sql/adjuntos/20_acceptance.sql` | Aceptación del estado cerrado (A1–A11). |
| Nuevo | `scripts/test-adjuntos-aislado.sh` | Runner del laboratorio PostgreSQL aislado (contenedor efímero, sin puertos). |
| Modificado | `src/services/attachmentPolicy.ts` | Reexporta el módulo compartido (misma API pública). |
| Modificado | `src/services/ticketAttachmentService.ts` | Usa la Edge Function; propaga el mensaje del servidor. |
| Modificado | `src/components/helpdesk/TicketAttachments.tsx`, `TicketSidebar.tsx`, `TicketComments.tsx` | Muestran el motivo real del rechazo. |
| Modificado | `supabase/functions/_shared/imap-limits.ts` | Delega en el módulo compartido (API conservada). |
| Modificado | `supabase/functions/_shared/imap-mime.ts` | Aplica la política compartida y reporta el motivo por código. |
| Modificado | `supabase/functions/create-portal-ticket/index.ts` | Valida con el perfil web. |
| Modificado | `supabase/functions/receive-ticket-email/index.ts` | Valida con el perfil de correo entrante. |
| Modificado | `supabase/config.toml` | Declara la función con `verify_jwt = true`. |
| Modificado | `tests/ticketAttachmentService.test.ts` | Se adapta al nuevo flujo (ya no sube directo a Storage). |
| Nuevo | `docs/imap-cierre-bypass-adjuntos-p08.md` | Informe de cierre con evidencia (Fase C). |

---

## 6. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación |
|---|---|---|
| El cierre de `storage.objects` rompe alguna ruta de escritura no inventariada | Adjuntos no suben | Inventario exhaustivo de rutas de escritura (Fase A) + las tres rutas backend usan `service_role` (no dependen de políticas de `authenticated`) + `service_role` conserva el `BYPASSRLS` |
| **Orden de despliegue**: aplicar la migración antes de desplegar la función | Los adjuntos dejan de subir | El encabezado de la migración documenta el orden obligatorio: (1) función + frontend, (2) migración, (3) verificación |
| Tope de 20 MB del cuerpo de las Edge Functions | Un archivo de ~20 MB podría rebasar el límite de la plataforma al sumar el sobre multipart | El límite de política sigue siendo 20 MB (paridad con T5); el techo efectivo es ligeramente menor. Se documenta como restricción operativa y el mensaje de error es explícito |
| Endurecer la firma de PDF en la ruta web | Rechazo de PDF con preámbulo | Regla estricta aplicada en ambos perfiles; los PDF legítimos empiezan con `%PDF-` en el offset 0 |
| Endurecer la firma de office legado en la ruta web | Rechazo de `.doc`/`.xls` que no sean OLE2 ni ZIP | Coincide con lo que ya hacía la ruta IMAP |
| Endurecer la ruta IMAP con el chequeo de todos los segmentos | Un correo con `factura.pdf.exe` deja de generar ticket | Consistente con F5-13 (fail-closed); el caso es patológico |
| Endurecer el webhook de correo (antes no validaba nada) | Adjuntos legítimos > 10 MB o con MIME no listado dejan de almacenarse | Perfil de correo entrante (10 MB, 13 MIME); el correo **sigue generando ticket**, solo se omite el adjunto, con aviso en el log |
| Duplicar lógica entre cliente y servidor | Deriva futura | Un solo módulo compartido; el cliente reexporta, no copia |
| `service_role` usado como atajo | Escalada de privilegios | La función resuelve y valida la identidad **antes** de usar el cliente privilegiado; `autorizarLlamada` rechaza `anon`; el orquestador rechaza `service_role` |
| **R-5** `migrate-ticket-images` deja huérfanos y escribe fuera de `tickets/` | Objetos no registrados, invisibles en la UI | Fuera del alcance de esta etapa (backfill puntual, sin fila de metadatos). Recomendación: retirarlo en favor de `migrate-ticket-html-to-cloudinary` |
| **R-6** La política de `DELETE` en `storage.objects` exige `role = 'admin'` sin `owner` | Un `owner` no puede borrar objetos del bucket (aunque sí las filas) | Observación heredada del `DO` block de `20261029000006` (solo procesa `schemaname='public'`). No se cambia en esta etapa: es una política de borrado, ajena al bypass |
| **R-7** `ticketCrudService.deleteTicket` borra las filas pero no los objetos | Objetos huérfanos al borrar un ticket | Preexistente y ajeno al bypass; la nueva ruta de carga no lo empeora |

---

## 7. Plan de pruebas (Fase C)

### 7.1 Laboratorio PostgreSQL aislado (`scripts/test-adjuntos-aislado.sh`)

Reproduce el estado previo real (donde el bypass queda **demostrado**),
aplica la migración real y comprueba el estado cerrado.

| # | Escenario | Resultado esperado |
|---|---|---|
| 0 | **Estado previo**: staff inserta `payload.exe` en el bucket | **Permitido** (bypass reproducido) |
| 0 | **Estado previo**: cliente del ticket inserta ruta `../../otro/atajo.exe` | **Permitido** (bypass reproducido) |
| A1 | Carga directa a Storage con ejecutable (staff) | **Rechazada** por RLS |
| A2 | Carga directa con MIME falsificado | **Rechazada** por RLS |
| A3 | Carga directa con ruta arbitraria (`../../otro/atajo.exe`) | **Rechazada** por RLS |
| A3b | Carga directa por el cliente del ticket | **Rechazada** por RLS |
| A4 | Carga directa por el cliente de otro ticket | **Rechazada** por RLS |
| A5 | Carga directa por `anon` | **Rechazada** por RLS |
| A6 | `service_role` (Edge Function) escribe en el bucket | **Permitida** |
| A7 | Lectura: staff y cliente del ticket | **Permitida** (firma de URLs) |
| A7c | Lectura: cliente de otro ticket | **Rechazada** |
| A8 | Inserción directa en `ticket_attachments` como `authenticated` | **Rechazada** por RLS |
| A9 | `service_role` registra metadatos | **Permitida** |
| A10 | `file_path` con las tres formas canónicas (web / IMAP / Cloudinary) | **Aceptadas** |
| A10 | `file_path` con traversal / absoluta / segmento vacío | **Rechazadas** por el CHECK |
| A11 | Catálogo final: 0 políticas de escritura, SELECT y DELETE preservadas, bucket privado con `file_size_limit = 20 MB` | **Verificado** |

### 7.2 Suite Vitest

| # | Escenario | Resultado esperado |
|---|---|---|
| 1 | Carga válida desde el frontend (PDF) | 200; objeto en `tickets/<id>/…`; fila en `ticket_attachments`; historial |
| 2 | Carga directa a Storage con ejecutable | **Rechazada** (ver A1–A5) |
| 3 | Carga directa con MIME falsificado | **Rechazada** (ver A2) |
| 4 | Carga directa con ruta arbitraria | **Rechazada** (ver A3) |
| 5 | Carga por la Edge Function con `.exe` | 400 `extension_bloqueada`; sin objeto, sin fila |
| 6 | Carga por la Edge Function con MIME falsificado | 400 `extension_mime_inconsistente` |
| 7 | Carga por la Edge Function con contenido que no corresponde | 400 `contenido_no_correspondiente` |
| 8 | Carga por la Edge Function con archivo > 20 MB | 400 `tamano_excedido` |
| 9 | Usuario sin acceso al ticket | 403; sin objeto, sin fila |
| 10 | Token `anon` (sin sesión) | 401; sin objeto, sin fila |
| 11 | Token `service_role` | 401; sin objeto, sin fila |
| 12 | Ticket inexistente | 404 |
| 13 | Dos cargas del mismo archivo | Dos objetos con rutas distintas (UUID); sin sobrescritura |
| 14 | Fallo del `insert` de metadatos | El objeto se borra (compensación) |
| 15 | Paridad web ↔ correo entrante | Mismos veredictos de aceptación/rechazo |
| 16 | El parser IMAP bloquea lo mismo que la política compartida | Verificado con correo MIME real |
