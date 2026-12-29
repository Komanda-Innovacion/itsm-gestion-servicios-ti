# Revisión final de seguridad y preparación del despliegue de adjuntos (P0.8 ETAPA 3.5)

**Etapa**: P0.8 ETAPA 3.5 — revisión final del código de ETAPA 3.4 y preparación del despliegue.
**Fecha de ejecución**: 2026-12-28.
**Ámbito**: repositorio local `itsm-gestion-servicios-ti` (worktree `t3-ebf63ba5-669b82241fa51bd3`), rama `main`.
**Entorno**: Node v26.13.0 · Vitest 5.0.5 · Docker 29.9.3 · PostgreSQL 16.16 en contenedor efímero (`postgres:16-alpine`, sin puertos publicados) · **sin conexión a Supabase, Storage, Cloudinary ni Resend**.

> **Restricciones respetadas**: no se desplegó ninguna Edge Function, no se aplicó ninguna migración, no se modificó producción, no se cambiaron secrets, no se tocó Storage remoto, no se activó Cron ni polling, no se procesaron correos, no se hizo commit ni push. No se modificó ningún archivo del producto: la única escritura de esta etapa son los tres documentos de §1.1.

---

## 1. Dictamen

**PASS CON UN BLOQUEANTE AJENO AL CIERRE DEL BYPASS** — el bypass de escritura directa al
bucket `ticket-attachments` **está cerrado y verificado por ejecución**, y la secuencia de
despliegue es ejecutable tal como está documentada. Pero **la autenticidad del webhook de
Resend no está implementada** (H-01), y la documentación vigente afirma lo contrario.

| # | Dictamen por ámbito | Estado |
|---|---|---|
| D-1 | Cierre del bypass de escritura directa a Storage | ✅ **CERRADO** (verificado en PostgreSQL 16.16 aislado) |
| D-2 | Cierre de la inserción directa de metadatos | ✅ **CERRADO** (A8/A9 + trazado de políticas) |
| D-3 | Autorización real del usuario sobre el ticket antes de escribir | ✅ **CERRADO** (JWT del usuario, `portal_can_view_ticket`) |
| D-4 | Validación server-side del contenido del adjunto (MIME/tamaño/extensión/firma) | ✅ **CERRADO** (fuente única compartida por las 3 rutas) |
| D-5 | Compensación ante fallo entre Storage y metadata | ⚠️ **PARCIAL** — sí en la ruta web; **no** en webhook ni portal (H-03) |
| D-6 | **Autenticidad del webhook de Resend** | ❌ **BLOQUEANTE** — el verificador Svix existe pero no está conectado (H-01) |
| D-7 | Ausencia de regresiones en `receive-ticket-email` y `create-portal-ticket` | ✅ **SIN REGRESIONES** (479/481 Vitest; los 2 fallos son preexistentes y ajenos) |
| D-8 | Despliegue controlado | ✅ **APTO**, con las 3 condiciones de §7.5 |
| D-9 | Pendientes residuales | 16 en total: **1 bloqueante** (H-01) · **5 riesgos aceptados** (H-07, H-10, H-11, H-13, Anexo A) · **10 mejoras posteriores** |

> **No se declara el despliegue de la ruta web de adjuntos como “listo” sin resolver**: no hay
> vulnerabilidades **críticas ni altas** sin resolver **en la ruta que esta etapa despliega**
> (web → Storage). La única alta detectada (H-01) está en una **ruta distinta** (webhook de
> correo entrante) que **esta etapa no despliega** ni modifica. Su corrección requiere
> además un secret que no existe en producción (`RESEND_WEBHOOK_SECRET`, ausente según
> P0.6.1/P0.7), es decir, **autorización de secretos**, que excede el alcance de ETAPA 3.5.

### 1.1 Documentos de esta etapa

| Acción | Documento |
|---|---|
| **Nuevo** | `docs/imap-revision-final-adjuntos-p08.md` (este documento) |
| **Actualizado** | `docs/imap-ejecucion-controlada-p08.md` → nueva §10.8 |
| **Actualizado** | `docs/imap-expediente-aprobacion-go-live-p08.md` → §5, §6, §8, §13 y nueva §14 (corregidas afirmaciones que la revisión demostró falsas) |

---

## 2. Alcance, método y evidencia

### 2.1 Qué se revisó

| Artefacto | SHA-256 (16) | Nota |
|---|---|---|
| `supabase/functions/_shared/attachment-policy.ts` | `0bfd4b71531077a8` | Política compartida (2 perfiles) |
| `supabase/functions/_shared/attachment-upload.ts` | `38b65717e755c79e` | Orquestador puro del orden de operaciones |
| `supabase/functions/upload-ticket-attachment/index.ts` | `918fff56411d8176` | ⚠️ **el hash registrado en la ETAPA 3.4 (`14c71cb46fcbad16`) ya no coincide con el árbol de trabajo** (ver nota §2.3) |
| `supabase/functions/_shared/resend-webhook.ts` | `bda07804f11138a7` | Verificador Svix (**nunca invocado**) |
| `supabase/functions/receive-ticket-email/index.ts` | `ee88af2775441376` | Webhook de correo entrante |
| `supabase/functions/create-portal-ticket/index.ts` | `cbb362a2c64e164b` | Alta desde el Portal de Soporte |
| `supabase/functions/poll-imap-tickets/index.ts` | `bdd4899a39828805` | Ruta IMAP |
| `supabase/functions/_shared/edge-auth.ts` | — | `autorizarLlamada()` (identidad) |
| `supabase/migrations/20261228120000_cerrar_escritura_directa_adjuntos.sql` | `f3450aa68e0a5ee8` | Migración de cierre |
| `src/services/ticketAttachmentService.ts` | `e4ff78c2172d05d6` | Cliente web (nuevo flujo) |
| `src/services/attachmentPolicy.ts` | `506d5cda52cc5e20` | Fachada de la política compartida |
| `src/push-sw.ts` | `1fb9d178c27ffa17` | Service worker (control deInvalidación de caché) |
| `tests/uploadTicketAttachment.test.ts` | `3ac9342e73f99ddf` | 36 pruebas (17 + 19 *contract-locks*) |
| `tests/attachmentPolicyParity.test.ts` | `de4444292fb08dc7` | 31 pruebas de paridad |
| `tests/sql/adjuntos/20_acceptance.sql` | `13c4c446709a29f0` | Aceptación en PostgreSQL aislado |
| `scripts/test-adjuntos-aislado.sh` | `c42279583ecb90ba` | Runner del laboratorio |

### 2.2 Evidencia ejecutada en esta etapa

```
$ bash scripts/test-adjuntos-aislado.sh
==> Contenedor efímero adjuntos-34-1681894 (imagen postgres:16-alpine, sin puertos expuestos)
==> Estado previo de las políticas (demuestra el bypass)
NOTICE:  BYPASS reproducido en el estado previo: staff y cliente escriben libremente en el bucket.
==> Migración real de la ETAPA 3.4
NOTICE:  OK: 0 políticas de escritura directa sobre el bucket; bucket privado; SELECT=1 y DELETE=1
         políticas preservadas; file_path canónico restringido; service_role conserva INSERT
         sobre ticket_attachments.
==> Pruebas de aceptación (PostgreSQL aislado)
NOTICE:  A1/A2/A3 OK / A4 OK / A5 OK / A6 OK / A7 OK / A8/A9 OK / A10 OK / A11 OK
PASA: ETAPA 3.4 — el bypass de escritura directa al bucket está cerrado.
exit = 0

$ npx vitest run
 Test Files  2 failed | 42 passed (44)
      Tests  2 failed | 479 passed (481)
```

Los **2 fallos son preexistentes y ajenos a los adjuntos** (mismos que registró la ETAPA 3.2):
`tests/ticketEmailTemplates.test.ts` (depende de `VITE_APP_URL`) y
`tests/transferService.test.ts` (prioridad ESCALADA). Ninguno importa un archivo de esta etapa.

### 2.3 Nota de integridad de evidencia

El hash de `supabase/functions/upload-ticket-attachment/index.ts` registrado en
`docs/imap-cierre-bypass-adjuntos-p08.md` §4.1 (`14c71cb46fcbad16`) **no coincide** con el del
árbol de trabajo revisado aquí (`918fff56411d8176`); el `mtime` del archivo (08:07:39) es
posterior al del documento de ETAPA 3.4 (08:06:41). El archivo nunca se versionó (está
untracked), por lo que **no existe una copia anterior con la que diferenciar** y no es posible
determinar el contenido del cambio. Todos los demás hashes de la ETAPA 3.4 **sí** coinciden
byte a byte.

**Consecuencia práctica**: el veredicto de esta revisión aplica al **contenido actual** del
archivo (revisado línea por línea, con el hash de arriba como referencia), que es además el
que se verificó con las 36 pruebas de `tests/uploadTicketAttachment.test.ts` (todas en verde) y con
el laboratorio PostgreSQL aislado. La discrepancia de hash **debe resolverse antes de
desplegar**: si la versión que se despliegue fuera distinta de la revisada, el contrato
auditado dejaría de aplicar.

---

## 3. Matriz de seguridad — los 10 puntos del encargo

| # | Punto a verificar | Veredicto | Evidencia |
|---|---|---|---|
| 1 | **Autenticación JWT de `upload-ticket-attachment`** | ✅ CUMPLE | `supabase/config.toml:170-176` → `verify_jwt = true` (se empuja con `supabase config push`). Dentro: `autorizarLlamada(req)` (`_shared/edge-auth.ts:28`) exige `rol === "authenticated"` **y** valida la sesión viva contra Auth con `auth.getUser()`; rechaza `anon` (la anon key es pública) y `service_role` (no es atajo de autorización). Pruebas: “exige identidad autenticada con sesión validada contra Auth”, “rechaza sin sesión y sin escribir nada”, “rechaza el rol service_role”. |
| 2 | **Autorización real del usuario sobre el ticket** | ✅ CUMPLE | `portal_can_view_ticket(uuid)` se invoca **con el JWT del propio usuario** (`upload-ticket-attachment/index.ts:112-129`: cliente *anon* + cabecera `Authorization` del request) → `auth.uid()` y `auth.jwt()` ven los claims del solicitante → el veredicto es **idéntico** al de las políticas RLS de `tickets`, `ticket_attachments` y `storage.objects`. El helper es `SECURITY DEFINER` con `search_path` fijo (`20261105000000_optimize_helpdesk_perf.sql:84`). Un staff pasa la autorización de **cualquier** id → por eso existe el paso 3 (existencia real del ticket). |
| 3 | **`service_role` correcto y sin operación privilegiada antes de autorizar** | ✅ CUMPLE | El orden está congelado en `_shared/attachment-upload.ts`: `puedeVerTicket` (línea 141) → `ticketExiste` (147) → `validateAttachmentBytes` (153) → `subir` (174) → `registrar` (187) → `eliminar` (199). El cliente `service_role` se **construye** en `index.ts:117` (construcción ≠ operación) y su **primer uso** es `ticketExiste`, ya después del 403. Las pruebas con espías verifican que en 401/403/404/400 **no se escribe nada**. |
| 4 | **Imposibilidad de escritura directa en Storage tras la migración** | ✅ CUMPLE | (a) Laboratorio PostgreSQL 16.16 aislado: A1–A5 rechazan, A6 confirma que `service_role` conserva la escritura, A11 confirma el catálogo (escritura=0). (b) Trazado manual de **todas** las políticas `storage.objects` del repositorio: **71** políticas creadas, de las cuales **5** tocan el bucket `ticket-attachments` (`20251211181402`: *upload*/*view*/*Admins can delete*; `20261022000001`: *suben*/*leen*) — de esas 5, la migración elimina las 2 de escritura y quedan **2 vivas** (`SELECT` del portal y `DELETE` de admin). Las **66 restantes** (`avatars`, `invoices`, `newsletter-images`, `platform-branding`, `subscription_attachments`, `subscription_docs`, `ai-assistant`, `activity-reports`, `quiz`, `asset-transfers`) **todas filtran por `bucket_id`** → ninguna habilita escritura en `ticket-attachments`. |
| 5 | **Imposibilidad de insertar metadata directamente** | ✅ CUMPLE | Trazado de las políticas de `public.ticket_attachments`: `INSERT` existió con tres nombres distintos a lo largo del historial (“Admins can manage…” FOR ALL → “Authenticated users can insert…” → “Portal: staff y cliente suben…”); **los tres se han eliminado**; el último lo elimina `20261228120000` (línea 109-110). Quedan `SELECT` (portal), `UPDATE` y `DELETE` (admin). Verificado por A8/A9 y por el `REVOKE ALL … FROM anon` de `20261224203006`. |
| 6 | **Rutas arbitrarias y *path traversal*** | ✅ CUMPLE | La ruta la construye el servidor: `tickets/<ticket_id>/<uuid4>-<segmento>` (`buildAttachmentStoragePath`, `attachment-policy.ts:468`). El segmento pasa por `sanitizeStorageSegment` (NFKC → descarta controles → `/` y `\` → `_` → colapsa `..` → quita puntos iniciales → alfabeto `[A-Za-z0-9._-]` → 120 car.), por lo que **no puede contener separadores ni `..`**. `ticket_id` se valida con `isUuid()` antes de autorizar. En la tabla, `chk_ticket_attachments_file_path` prohíbe traversal, ruta absoluta, segmentos vacíos y >512 car. (A10, A10b, A10c). |
| 7 | **Protección contra sobrescrituras** | ✅ CUMPLE | Web: `upsert: false` + token UUID (prueba: “dos cargas del mismo archivo no colisionan”). Webhook de correo: `upsert: false` + UUID. Portal: ruta con UUID. IMAP: `upsert: true` **con clave determinista derivada del contenido** (`buildAttachmentKey`, SHA-256 de messageId+índice+nombre+MIME+tamaño+hash) → la reescritura solo puede ocurrir con contenido **idéntico**, lo que es la **idempotencia del reintento**, no una sobrescritura arbitraria. |
| 8 | **Compensación segura ante fallos entre Storage y metadata** | ⚠️ **PARCIAL** | ✅ **Ruta web**: si falla el registro, `contexto.eliminar(...)` borra el objeto (`attachment-upload.ts:197-201`; prueba: “elimina el archivo cuando falla el registro de metadatos”). ❌ **Ruta webhook** (`receive-ticket-email:1376-1378`): registra el error y **no borra el objeto** → huérfano sin fila. ❌ **Ruta portal** (`create-portal-ticket:364`): el `insert` **ni siquiera se comprueba** → huérfano silencioso. ✅ **Ruta IMAP**: no borra, pero el mecanismo de *receipts* + reintento idempotente lo resuelve (T6/T7/T8/T9 verificados). → H-03, **mejora posterior** (no reabre el bypass: un huérfano no es alcanzable desde la app sin fila de metadatos). |
| 9 | **Separación entre autenticidad del webhook Resend y validación de adjuntos** | ❌ **FALLA (en la autenticidad)** | La **validación de adjuntos** es correcta y server-side (MIME/tamaño/extensión/firma) → protege el **contenido**. La **autenticidad del remitente** es un eje distinto y **no está implementada**: `receive-ticket-email` corre con `verify_jwt = false` (`config.toml:15-16`, inevitable: Resend no envía JWT) y **nunca** invoca `verifyResendWebhookSignature` (`_shared/resend-webhook.ts`), que sí existe y está unit-tested (`tests/resendWebhook.test.ts`). → **H-01, bloqueante** (§4.1). |
| 10 | **Ausencia de regresiones en `receive-ticket-email` y `create-portal-ticket`** | ✅ CUMPLE | `create-portal-ticket`: valida los adjuntos con el **perfil web** (MIME/tamaño/extensión/firma) **antes** de insertar el ticket; la identidad del solicitante sale **siempre del JWT** (nunca del cuerpo); la ruta del objeto la construye el servidor. `receive-ticket-email`: valida con el **perfil de correo entrante**; un adjunto bloqueado se **descarta** pero el **ticket se crea igual** (regla F5-13, documentada y aceptada). Suite Vitest: **479/481**, con los 2 fallos preexistentes y ajenos. |

---

## 4. Hallazgos

### 4.1 H-01 — BLOQUEANTE (Alta) — El webhook de Resend no valida la autenticidad de origen

**Qué pasa.** `supabase/config.toml:15-16` declara `verify_jwt = false` para
`receive-ticket-email`. Es **correcto e inevitable**: Resend no envía JWT, la única
autenticación posible es la **firma Svix**. Y esa verificación **está implementada y probada**
—`supabase/functions/_shared/resend-webhook.ts` (74 líneas, HMAC-SHA-256 con comparación en
tiempo constante, ventana de ±300 s sobre el *timestamp*) y `tests/resendWebhook.test.ts`— pero
**nunca se conectó** a la función:

```bash
$ grep -rn "verifyResendWebhookSignature" supabase/functions/
supabase/functions/_shared/resend-webhook.ts:25:export async function verifyResendWebhookSignature(

$ git log --all -S "verifyResendWebhookSignature" --oneline
(sin resultados — nunca estuvo conectado en el historial del repositorio)
```

**Consecuencia.** El endpoint es **público**: la URL
(`https://rpcivoqkuwwkyfmqprcz.supabase.co/functions/v1/receive-ticket-email`) es derivable del
propio bundle del frontend (`VITE_SUPABASE_URL` + ruta convencional), y `VITE_SUPABASE_URL`
está horneado en el JS que sirve la app. Un atacante puede, sin credenciales:

| Capacidad | Mecanismo |
|---|---|
| Inyectar tickets falsos | `POST` con un payload `type: "email.received"` fabricado → se crea el ticket y avanza el folio (`TCK-…`). |
| Usar la app como **relay de correo** | La función envía el acuse de recibo con `FROM_EMAIL` de la organización a **la dirección que indique el atacante** (`receive-ticket-email:1468-1510`). |
| Colocar objetos en el bucket | `service_role` sube el adjunto (dentro de la política: ≤10 MB, MIME y firma válidos) → queda en `tickets/<uuid>/…` **sin fila de metadatos** (el `INSERT` directo está cerrado) pero **visible para staff y para el cliente del ticket** (`portal_can_view_attachment_path` solo parsea la ruta). |
| Consumir cuota de clasificación | `OPENROUTER_API_KEY` se usa para clasificar cada correo. |
| Provocar subidas a Cloudinary | `slimTicketHtml` extrae imágenes inline y las sube. |

**Por qué no lo introdujo ETAPA 3.4**: es **preexistente** (la función ya usaba `service_role`
sin autenticación) y la ETAPA 3.4 no la tocó más que para **añadirle** validación de adjuntos.
La ETAPA 3.4 **no empeora** este hueco: le pone un límite de contenido al que antes no tenía.

**Corrección mínima (NO aplicada en esta etapa — excede el alcance)**:

1. Leer el **cuerpo crudo** antes de parsear (`await req.text()` → `JSON.parse`), porque la
   firma Svix cubre los bytes exactos: `signedPayload = \`${id}.${timestamp}.${payload}\``.
   El laboratorio ya firma el cuerpo crudo (`scripts/lab-p02/scenarios.mjs:138-148`), así que el
   contrato es compatible con una implementación correcta.
2. `await verifyResendWebhookSignature(cuerpoCrudo, req.headers, Deno.env.get("RESEND_WEBHOOK_SECRET") ?? "")`
   → si devuelve `false`, responder **401** y **no** procesar nada.
3. **Fallar cerrado** si el secret no está: sin secret, la función debe rechazar todo
   (o alternativamente exigir un token secreto compartido en la URL). Hoy `RESEND_WEBHOOK_SECRET`
   **no existe en producción** (P0.6.1/P0.7), de modo que un “fallar abierto” sería aún peor.
4. **No registrar el payload completo** (H-04).

> **Corrección documental obligatoria**: `docs/imap-ejecucion-controlada-p08.md` §10.2 afirma
> “firma inválida/expirada → 400” y `docs/imap-expediente-aprobacion-go-live-p08.md` §5 afirma
> “la función `receive-ticket-email` verifica JWT y valida el usuario contra Auth” y “Si la
> firma es inválida, el webhook responde 401 y el ticket no se crea”. **Las tres afirmaciones
> son falsas contra el código actual**: la función tiene **un único** camino de rechazo
> (`receive-ticket-email:783`, 400 por payload sin remitente) y no toca las cabeceras
> `svix-*` en ningún punto. Se han corregido en este documento y en el expediente (§1.1).

**Clasificación**: **BLOQUEANTE** para la ruta de correo entrante. **No bloqueante** para el
cierre del bypass de Storage (ruta distinta, no modificada por esta etapa).

### 4.2 H-02 — MEDIA — `get-cloudinary-signature` sigue concediendo firmas a cualquier usuario autenticado

`get-cloudinary-signature` (`verify_jwt = false`, pero valida `auth.getUser()` internamente)
firma subidas para las carpetas `itsm-invoices/` **y `itsm-images/`**. La carpeta
`itsm-images/tickets/<uuid>` sigue siendo firmable por **cualquier usuario autenticado**,
incluido un cliente del portal → permite **subir directamente a Cloudinary** sin pasar por la
validación de adjuntos: es el **mismo tipo de bypass** que se acaba de cerrar en Storage, pero
en el otro backend.

- El flujo de tickets **ya no lo usa** (`src/utils/fileUpload.ts` solo lo usa para facturas);
  `ticketAttachmentService.addAttachmentCloudinary` pasa ahora por la Edge Function, que
  valida en el servidor.
- **No permite** crear filas en `ticket_attachments` (el `INSERT` directo está cerrado) → los
  assets no quedan visibles en la app, pero sí quedan como objetos **públicos** en el dominio
  de Cloudinary.

**Clasificación**: **mejora posterior** si el backend de producción es Supabase Storage;
**riesgo aceptado** (y debe declararse) si `VITE_CLOUDINARY_ENABLED=true` en producción — en
ese caso, el cierre del bypass de Storage **no cubre** los adjuntos de tickets y hay que
restringir el prefijo de la firma a `itsm-invoices/`. → **control de despliegue D-2** (§7.5).

### 4.3 H-03 — MEDIA — La compensación Storage↔metadata solo existe en la ruta web

Detallado en la matriz (fila 8). Consecuencias: objetos huérfanos (coste, retención, y
adjuntos que sobreviven al borrado del ticket). **Clasificación**: mejora posterior.

### 4.4 H-04 — BAJA — El webhook registra el payload completo (PII y volumen)

`receive-ticket-email:629` → `console.log("Received inbound email:", JSON.stringify(webhookPayload, null, 2))`,
incluidos los adjuntos en base64. El límite oficial de un mensaje de log en Edge Functions es
10 000 caracteres. **Clasificación**: mejora posterior (reemplazar por un resumen con
remitente/asunto/id y el **hash** del adjunto).

### 4.5 H-05 — MEDIA — `deleteTicket` no borra los objetos de Storage

`src/services/ticketCrudService.ts:640-689` borra las filas de `ticket_comments`,
`ticket_attachments` y `ticket_notifications`, y el ticket; **no borra los objetos del bucket**
ni las filas de `ticket_history`. Un adjunto eliminado sigue siendo descargable con una URL
firmada durante su vigencia (1 h). **Clasificación**: **mejora posterior** con plazo (retención
de datos y coste), **no** bloqueante: no reabre el bypass y la nueva ruta de carga garantiza
que nunca hay fila sin objeto (lo contrario sí ocurre).

### 4.6 H-06 — BAJA — `migrate-ticket-images` escribe fuera del esquema canónico

`supabase/functions/migrate-ticket-images/index.ts`: sube a `<ticket_id>/<uuid>.<ext>` (**fuera
de `tickets/`**), **no registra** fila en `ticket_attachments` → huérfano; `getPublicUrl` sobre
un bucket **privado** → URL rota; `contentType: image/<ext>` **sin validar**; y no está
declarada en `config.toml` (no se ha desplegado). **Clasificación**: mejora posterior —
**retirarla** en favor de `migrate-ticket-html-to-cloudinary`, que sí registra metadatos.

### 4.7 H-07 — BAJA — La política de `DELETE` en `storage.objects` excluye a `owner`

“Admins can delete ticket attachments” (`20251211181402:26-34`) exige `role = 'admin'` sin
`owner`, porque el `DO` de `20261029000006` solo procesa `schemaname = 'public'`. Un `owner`
puede borrar las **filas** (`is_admin()` sí incluye `owner`) pero **no los objetos**.
**Clasificación**: riesgo aceptado (afecta a la operación, no a la seguridad; corregirlo
*afloja* una política de borrado).

### 4.8 H-08 — BAJA — La autoverificación de la migración no cubre una política sin filtro de bucket

`20261228120000` §5.1 cuenta políticas de escritura cuyo `qual`/`with_check` **mencionen**
`ticket-attachments`. Una política `FOR INSERT TO authenticated USING (true)` (sin filtro de
bucket) **no se contaría** → el bypass seguiría abierto y la migración no lo detectaría. Hoy
**no existe ninguna** (verificado: las 5 políticas del bucket y las 66 restantes del
repositorio filtran todas por `bucket_id`; §3 fila 4). **Clasificación**: mejora posterior —
añadir la aserción `AND qual !~ 'bucket_id'` al bloque de verificación (consulta de solo lectura
en §7.6, paso V-4).

### 4.9 H-09 — BAJA — La migración no comprueba que el `INSERT` de metadatos quedó cerrado

`20261228120000` §4 elimina la política de `INSERT` sobre `public.ticket_attachments`, pero su
bloque de verificación (§5) **no lo comprueba** (solo mira `storage.objects`). La cobertura la
aporta la prueba aislada A8, que no forma parte de la migración. **Clasificación**: mejora
posterior — consulta de verificación en §7.6, paso V-3.

### 4.10 H-10 — MEDIA (operativa) — El tope global de Storage puede ser menor que 20 MB

La migración fija `file_size_limit = 20 MB` **por bucket**, pero la documentación de Supabase
advierte que **el límite global tiene precedencia** (“You won’t be able to set a limit that is
greater than the global file upload size limit, as that takes precedence”). Si el límite global
del proyecto fuera < 20 MB, el **efectivo** sería el global, y el mensaje de error sería el de
la plataforma, no el de la política. **Clasificación**: riesgo aceptado + **control de
despliegue D-3** (§7.5): verificar el límite global en *Storage Settings* antes de desplegar.

### 4.11 H-11 — MEDIA (operativa) — El techo efectivo del cuerpo HTTP es menor que 20 MB

- La política y el bucket admiten **20 MB (inclusive)**: `ATTACHMENT_MAX_BYTES = 20971520`.
- El cuerpo HTTP real es **mayor** que el archivo: el sobre `multipart/form-data` (boundary +
  cabeceras de `ticket_id`, `backend` y `file`) se suma al contenido.
- La Edge Function **carga el cuerpo dos veces**: `req.formData()` (buffer) + `archivo.arrayBuffer()`
  (`index.ts:106`) → con un archivo de 20 MB, el pico de memoria es ~2×.
- El techo oficial de **memoria** de una Edge Function es **256 MB** y el de **duración**
  150 s (Free) / 400 s (Pro+); la documentación oficial de límites **no publica un techo de
  cuerpo** → la suposición “20 MB de la plataforma” que arrastra la ETAPA 3.4 (R-1) **no está
  verificada por ninguna fuente**.

**Clasificación**: riesgo aceptado (sin impacto de seguridad) + **control de despliegue D-4**
(§7.5): medir el techo real en un ambiente de pruebas con 19 MB / 20 MB / 20 MB+1.

### 4.12 H-12 — BAJA — `upload-ticket-attachment` responde con `Access-Control-Allow-Origin: "*"`

A diferencia de `create-portal-ticket` y `receive-ticket-email`, que filtran por
`ALLOWED_ORIGINS`. Con autenticación por portador (no cookies) el riesgo es bajo: el atacante
necesita el token. **Clasificación**: mejora posterior (alinear con `ALLOWED_ORIGINS`).

### 4.13 H-13 — BAJA — Un `admin` puede repuntar `file_path` a un objeto de otro ticket

“Admins can update ticket attachments” (`20261105000000:202-205`) permite `UPDATE` a
administradores. El `CHECK chk_ticket_attachments_file_path` restringe la **forma** de la ruta,
no su **pertenencia**: un admin podría apuntar una fila del ticket A a un objeto del ticket B
(hacerse visible para el cliente de A). Requiere privilegio de administrador.
**Clasificación**: riesgo aceptado.

---

## 5. Trazabilidad de las rutas de escritura

| Ruta | Quién escribe | Cómo | Validación server-side | Ruta del objeto | ¿Compacta? |
|---|---|---|---|---|---|
| **Web** | `upload-ticket-attachment` | `service_role` | ✅ perfil web (MIME/tamaño/extensión/firma) + identidad + autorización | `tickets/<uuid>/<uuid4>-<seg>` | ✅ **Sí** |
| **Web (caché vieja)** | navegador | sesión del usuario | ❌ (la ETAPA 3.4 la elimina del código nuevo) | `tickets/<uuid>/<epoch>-<seg>` | n/a — **bloqueada por RLS tras la migración** |
| **Portal de Soporte** | `create-portal-ticket` | `service_role` | ✅ perfil web | `tickets/<uuid>/<uuid4>-<seg>` | ❌ (H-03) |
| **Correo (Resend)** | `receive-ticket-email` | `service_role` | ✅ perfil de correo entrante | `tickets/<uuid>/<uuid4>-<seg>` | ❌ (H-03) |
| **IMAP** | `poll-imap-tickets` | `service_role` | ✅ perfil de correo entrante (en `imap-mime.ts`) | `tickets/<uuid>/inbound-<hash>-<seg>` | ❌ → *receipts* + reintento idempotente |
| **Backfill legado** | `migrate-ticket-images` | `service_role` | ❌ ninguna | `<uuid>/<uuid>.<ext>` | ❌ (H-06) — no desplegada |
| **Cloudinary (firma)** | `get-cloudinary-signature` | usuario autenticado | ❌ ninguna | `itsm-images/…` | ❌ (H-02) |

---

## 6. Pruebas

### 6.1 Laboratorio PostgreSQL aislado — inventario real de escenarios

`scripts/test-adjuntos-aislado.sh` levanta un contenedor **efímero** `postgres:16-alpine`
**sin puertos publicados** (solo `docker exec`), aplica un *stub* del esquema
(`storage`, `auth`, `profiles`, `tickets`, `helpdesk_clients`, `ticket_attachments` y los
helpers del Portal **copiados literalmente** de las migraciones reales), reproduce el **estado
previo real** de las políticas, aplica la **migración real** y ejecuta la aceptación con
`ON_ERROR_STOP=1`.

**Inventario efectivo de escenarios** (etiquetas reales del SQL):

| # | Escenario | Resultado | Evidencia |
|---|---|---|---|
| B-1 | *Estado previo*: staff inserta `tickets/<id>/payload.exe` | **PERMITIDO** → bypass | `NOTICE: BYPASS reproducido…` |
| B-2 | *Estado previo*: cliente inserta `tickets/<id>/../../otro/atajo.exe` | **PERMITIDO** → bypass | ídem |
| A-1 | Staff escribe un `.exe` directo | **RECHAZADO** (RLS) | `A1/A2/A3 OK` |
| A-2 | Carga directa con MIME falsificado | **RECHAZADO** | ídem |
| A-3 | Carga directa con ruta arbitraria (`../../otro/x.pdf`) | **RECHAZADO** | ídem |
| A-3b | Cliente **del** ticket escribe directo | **RECHAZADO** | ídem |
| A-4 | Cliente de **otro** ticket escribe directo | **RECHAZADO** | `A4 OK` |
| A-5 | `anon` escribe directo | **RECHAZADO** | `A5 OK` |
| A-6 | `service_role` escribe (vía de la Edge Function) | **PERMITIDO** | `A6 OK` |
| A-7 | Staff **lee** (para firmar las URLs) | **PERMITIDO** | `A7 OK` |
| A-7b | Cliente del ticket lee | **PERMITIDO** | ídem |
| A-7c | Cliente de **otro** ticket lee | **RECHAZADO** | ídem |
| A-8 | `authenticated` inserta metadatos directamente | **RECHAZADO** (RLS) | `A8/A9 OK` |
| A-9 | `service_role` registra metadatos | **PERMITIDO** | ídem |
| A-10 | `file_path` con forma web / IMAP / Cloudinary | **ACEPTADAS** | `A10 OK` |
| A-10b | `file_path` con ruta absoluta | **RECHAZADA** (CHECK) | ídem |
| A-10c | `file_path` con segmento vacío (`//`) | **RECHAZADA** (CHECK) | ídem |
| A-11 | Catálogo final: escritura=0, lectura≥1, borrado≥1, bucket privado, `file_size_limit`=20 MB, `CHECK` activa, `service_role` con `INSERT` | **VERIFICADO** | `A11 OK` |

**Total: 18 escenarios etiquetados** (2 de demostración del bypass + 16 de aceptación).

> ⚠️ **Discrepancia documental**: `docs/imap-ejecucion-controlada-p08.md` §10.7 afirma
> “`bash scripts/test-adjuntos-aislado.sh`, **15 escenarios**, `exit = 0`”. El número real es
> **18** (2 + 16). La afirmación se corrige en ese documento (§10.8 de la ETAPA 3.5).
>
> **Alcance probatorio**: el laboratorio prueba la **semántica de las políticas** con el motor de
> RLS real, pero sobre un **stub** de esquema; **no** es una verificación end-to-end sobre el
> proyecto remoto. Eso exige el Anexo A de solo lectura (§7.6) y los 12 escenarios manuales (§6.3).

### 6.2 Suite Vitest

| Suite | Pruebas | Qué cubren |
|---|---|---|
| `tests/attachmentPolicyParity.test.ts` | **31** | Paridad web ↔ correo entrante (13), diferencias de perfil (4), parser IMAP (5), ruta canónica (6) |
| `tests/uploadTicketAttachment.test.ts` | **36** | Comportamiento del orquestador (17) + *contract-locks* sobre los artefactos reales (19) |
| `tests/ticketAttachmentService.test.ts` | **28** | T5 migrada al nuevo flujo + “no envía al servidor ninguna ruta calculada por el cliente” |
| `tests/resendWebhook.test.ts` | — | Firma Svix **en aislamiento** (⚠️ no hay prueba de su *integración*, porque no está integrada — H-01) |

**Total del repositorio**: `479/481` pasan; los 2 fallos son **preexistentes y ajenos**
(`ticketEmailTemplates` depende de `VITE_APP_URL`; `transferService` prioriza ESCALADA).
Ningún archivo de esta etapa introduce fallos ni advertencias nuevas.

### 6.3 Los 12 escenarios manuales de aceptación (preparados)

> **Preparados, no ejecutados**: esta etapa no ejecuta ni autorizó nada contra el proyecto
> remoto. Comandos reproducibles por el operador con un JWT de sesión. Sustituir:
> `URL`, `TOKEN_STAFF`, `TOKEN_CLIENTE`, `TICKET`, `TICKET_AJENO`.

| # | Escenario | Preparación | Resultado esperado |
|---|---|---|---|
| **M-1** | **Carga válida** (detalle del ticket) | UI: *Help Desk → ticket → Archivos Adjuntos → subir* un PDF de 1 MB. Equivalente: `curl -sS -X POST "$URL/functions/v1/upload-ticket-attachment" -H "Authorization: Bearer $TOKEN_STAFF" -H "apikey: $ANON" -F "ticket_id=$TICKET" -F "backend=supabase" -F "file=@informe.pdf;type=application/pdf"` | `200` + `{ ok: true, attachment: {...} }`; aparece en “Archivos Adjuntos”; **se descarga** (URL firmada, 1 h). 1 fila en `ticket_attachments`, 1 objeto en `tickets/<TICKET>/`, 1 fila en `ticket_history` con `accion = 'adjunto'`. |
| **M-2** | **Carga válida** (comentario) | UI: *ticket → comentario → adjuntar* el mismo PDF | `200`; el comentario se publica **con** el adjunto; el adjunto listado es el mismo `id` que en M-1 (**no** se duplica). |
| **M-3** | **Carga válida** (Portal de Soporte) | Portal: alta con un PDF válido y `evidencia[]` | Ticket creado con folio `TCK-…`; adjunto en el bucket y en `ticket_attachments` con `storage_backend = 'supabase'`. |
| **M-4** | **Rechazo de escritura directa** (staff) | `curl -sS -o /dev/null -w '%{http_code}' -X POST "$URL/storage/v1/object/ticket-attachments/tickets/$TICKET/payload.exe" -H "Authorization: Bearer $TOKEN_STAFF" -H "apikey: $ANON" -H "content-type: application/pdf" --data-binary @payload.exe` | **`4xx`** (RLS: “new row violates row-level security policy”). El bucket **no** recibe el objeto. Repetir con `content-type: application/pdf` y con MIME falsificado → ambos rechazados. |
| **M-5** | **Rechazo de escritura directa** (cliente y `anon`) | Igual que M-4 con `TOKEN_CLIENTE` de **otro** ticket, y con `apikey: $ANON` **sin** `Authorization` | **`4xx`** en los tres casos. Verificar además que el cliente del ticket **sí** puede **leer** (firmar) su adjunto: `GET …/object/ticket-attachments/tickets/<TICKET>/<ruta>` → `200`. |
| **M-6** | **Rechazo de INSERT directo de metadatos** | `curl -sS -o /dev/null -w '%{http_code}' -X POST "$URL/rest/v1/ticket_attachments" -H "Authorization: Bearer $TOKEN_STAFF" -H "apikey: $ANON" -H "Content-Type: application/json" -d '{"ticket_id":"'$TICKET'","file_path":"tickets/x/y.pdf","file_name":"y.pdf","file_type":"application/pdf","file_size":1}'` | **`4xx`** (RLS). Con `service_role` (`Authorization: Bearer $SERVICE_ROLE`) → **`201`** (es la vía de la Edge Function). |
| **M-7** | **Rechazo de archivo malicioso** (extensión) | Subir `virus.exe` por la UI (el cliente ya lo rechaza: “Extensión de archivo no permitida”) y **reenviarlo** a la Edge Function saltándose la UI: `curl … -F "file=@virus.exe;type=application/pdf"` | **400** con `code: "extension_bloqueada"` / `"extension_no_permitida"`; **nada** escrito en Storage (0 objetos nuevos). |
| **M-8** | **Rechazo de archivo malicioso** (firma) | `curl … -F "file=@renombrado.pdf;type=application/pdf"` donde el contenido es un `MZ…` (ejecutable) | **400** con `code: "contenido_no_correspondiente"`; nada escrito. Repetir con un ZIP renombrado a `.pdf` → mismo rechazo. |
| **M-9** | **Autorización por ticket** | Con `TOKEN_CLIENTE` de un cliente **sin** acceso a `$TICKET` (o `$TICKET_AJENO`): `curl … -F "ticket_id=$TICKET_AJENO" -F "file=@informe.pdf"` | **403** `{"error":"No autorizado para este ticket"}`; **nada** escrito. Con `ticket_id` no-UUID → **400** “Ticket inválido”. Con `ticket_id` de un UUID inexistente → **404** “Ticket no encontrado”. Sin cabecera `Authorization` → **401**. |
| **M-10** | **Fallo de Storage** | Con el doble de Storage en modo `fail` (laboratorio) o inyectando el fallo en staging: `PUT /__lab/storage/mode {"mode":"fail"}` | **500** “No se pudo guardar el archivo”; **0** filas en `ticket_attachments`; **0** objetos nuevos en el bucket; **0** filas en `ticket_history`. |
| **M-11** | **Fallo de metadata + compensación y reintento** | Forzar el fallo del `insert` (p. ej. `CHECK` o indisponibilidad de la BD) en staging; después, reintentar la **misma** carga | **500** “No se pudo registrar el adjunto” y **el objeto se borra** (compensación: 0 objetos huérfanos). Al reintentar con la BD sana → **200** y **un solo** adjunto (la ruta la construye el servidor con UUID → **no** colisiona). Verificar en `ticket_attachments` que no hay **dos** filas con el mismo `file_path`. |
| **M-12** | **Lectura, eliminación y límites reales del cuerpo HTTP** | (a) Descargar el adjunto de M-1 con la URL firmada → `200` y bytes correctos (hash igual al del original). (b) `owner` vs `admin`: comprobar quién puede borrar el objeto (H-07). (c) Límites: subir **19 MB**, **exactamente 20 MB** y **20 MB + 1 byte**, y registrar el HTTP real y el mensaje (M-12c) | (a) `200`, contenido idéntico. (b) `admin` puede; `owner` **no** (H-07, riesgo aceptado). (c) 19 MB → `200`; 20 MB exacto → **`200` o `413` según el techo real de la plataforma** (registrar el valor observado y **alinear el mensaje** con el resultado); 20 MB+1 → `413` o `400 tamano_excedido`. El **techo real** medido es el que debe documentarse como límite operativo (H-11). |

**Notas de ejecución**:
- Los escenarios M-4/M-5/M-6 **deben** ejecutarse **después** de aplicar la migración: antes
  devolverían éxito (bypass abierto).
- M-10/M-11 requieren un modo de fallo inyectable; en el laboratorio P0.2 existe
  (`PUT /__lab/storage/mode {"mode":"fail"}`), en staging hay que construirlo o usar un
  bucket de prueba.
- M-12c es el que **cierra la incógnita H-11**: sin él, el límite declarado (20 MB) puede no
  ser el real.

---

## 7. Despliegue

### 7.1 Secuencia obligatoria

El orden es **imposible de alterar**: la migración es la que cierra la escritura directa; si se
aplica **antes** de desplegar la función y el frontend, **los adjuntos dejan de subir en
todas las rutas**.

| Paso | Acción | Comando | Verificación de salida |
|---|---|---|---|
| **0** | Preflight (sin cambios) | `supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz` | La única migración pendiente es `20261228120000_cerrar_escritura_directa_adjuntos.sql` |
| **0'** | Preflight de laboratorio | `bash scripts/test-adjuntos-aislado.sh` | `PASA…`, `exit = 0` |
| **1** | **Edge Function** | `supabase functions deploy upload-ticket-attachment --project-ref rpcivoqkuwwkyfmqprcz` | `Deployed Functions: upload-ticket-attachment` |
| **1'** | **Configuración** (empuja `verify_jwt = true`) | `supabase config push --project-ref rpcivoqkuwwkyfmqprcz` | `Applied config` |
| **1''** | Comprobación de la función desplegada | `curl -sS -o /dev/null -w '%{http_code}' -X POST "$URL/functions/v1/upload-ticket-attachment" -H "apikey: $ANON"` | **`401`** (no `404` → desplegada; ni `200` → el `verify_jwt` está activo) |
| **2** | **Frontend** | despliegue a Vercel del build con la ETAPA 3.4 | el bundle nuevo sirve `functions.invoke("upload-ticket-attachment")` (grep en el bundle servido) |
| **2'** | Evacuación de caché | automático: `src/push-sw.ts` hace `skipWaiting()` + `clientsClaim()` y **recarga todas las pestañas** del mismo origen al activarse | los bundles viejos se expulsan en la primera comprobación del SW |
| **3** | **Migración de cierre** | `supabase db push --include-all --project-ref rpcivoqkuwwkyfmqprcz` | `NOTICE: OK: 0 políticas de escritura directa sobre el bucket; …` (el propio `DO` aborta si algo queda) |
| **4** | **Verificación remota** (solo lectura) | §7.6 | 0 políticas de escritura; bucket privado; `file_size_limit` correcto; `CHECK` activa; `INSERT` de metadatos cerrado |
| **5** | **Aceptación manual** | §6.3 (M-1 … M-12) | los 12 escenarios conforme |
| **6** | **Monitorización** | §7.7 | sin errores de RLS en Storage; sin `413` inesperados |

> **Restricción operativa**: los pasos 1–3 deben ejecutarse en la **misma ventana de
> mantenimiento** (objetivo: ≤ 15 min entre el paso 2 y el paso 3) y con el equipo de soporte
> avisado, porque entre el paso 3 y la evacuación de caché hay usuarios con el bundle viejo
> que **FALLAN** la subida (fail-closed, §7.2).

### 7.2 Periodo de exposición

| Tramo | Estado de la política de `INSERT` | Exposición | Impacto |
|---|---|---|---|
| **Hoy → paso 3** | Abierta (“Portal: staff y cliente suben adjuntos a sus tickets”, `20261022000001:302-315`) | **CUALQUIER usuario autenticado** (staff **o** cliente del portal) puede escribir **cualquier objeto** en el bucket, con MIME/tamaño/extensión **sin validar** | El bypass sigue abierto. La ETAPA 3.4 **no lo reduce** mientras la migración no se aplique |
| **Paso 3 → evacuación de caché** | **Cerrada** | Ninguna | Los clientes con el **bundle viejo** fallan al subir (RLS) → **fail-closed**: error de Storage en el toast. No hay exposición, hay **disponibilidad** |
| **Tras la evacuación** | Cerrada | Ninguna | Normal |

**Matiz importante (H-01)**: la exposición por la política abierta es **de contenido**, no de
identidad: cualquiera con **cualquier** sesión autenticada (incluso la de un cliente del
portal, que no debería poder escribir nada) podía depositiar un `.exe` en el bucket. La
ventana de exposición es, por tanto, **del tamaño de la ventana de despliegue**.

**Clientes con el frontend en caché**:
- El bundle viejo (`ticketAttachmentService` de `HEAD`) sube **directo** a Storage con la
  sesión del usuario y calculaba la ruta en el cliente (`Date.now()` + nombre saneado).
- Con la política cerrada, esas subidas se **rechazan** (RLS). El mensaje que ve el usuario es
  el del error de Storage (`TicketAttachments.tsx:37` → `error.message`), no el texto de la
  política. **El usuario no puede distinguir “no permitido” de “fallo”**.
- Duración de la caché: el Service Worker (`src/push-sw.ts`) hace `skipWaiting()` +
  `clientsClaim()` y **recarga todas las pestañas** del mismo origen al activarse → el bundle
  viejo se expulsa en la **primera** actualización del SW (Workbox comprueba el SW en cada
  navegación y en cada *push*). Los usuarios que **no** navegan (pestaña abierta y quieta)
  conservan el bundle viejo hasta el siguiente push o hasta que recargan. Es un plazo
  **acotado por la actividad**, no por una TTL.
- **No es una vía de exposición** (la política cerrada la bloquea); es un impacto de
  **disponibilidad** acotado.

### 7.3 Controles operativos para minimizar el periodo de exposición

| # | Control | Momento | Efecto |
|---|---|---|---|
| **C-1** | **Ventana única** para los pasos 1–3 (objetivo ≤ 15 min entre 2 y 3), con el equipo avisado | antes del paso 1 | Reduce la ventana de exposición al mínimo operativo |
| **C-2** | **Endurecimiento previo del bucket** (SQL de solo ajuste, *sin* tocar RLS): `UPDATE storage.buckets SET file_size_limit = 20971520 WHERE id = 'ticket-attachments' AND (file_size_limit IS NULL OR file_size_limit > 20971520);` | **antes** del paso 1 | Limita el **tamaño** de lo que un atacante puede escribir mientras la política siga abierta. `allowed_mime_types` **no** se usa como control: el `content-type` lo declara el cliente (misma razón por la que T5/ETAPA 3.4 rechazaron la validación del cliente como barrera) |
| **C-3** | **Monitorización activa** durante la ventana: alertas sobre `row-level security` / `413` en los logs de Storage y de `upload-ticket-attachment` | durante | Detecta intentos de escritura directa (que solo pueden venir de un bundle viejo o de un cliente modificado) |
| **C-4** | **Verificación remota inmediata** (V-1…V-7 de §7.6) al cerrar el paso 3 | tras el paso 3 | Confirma el cierre en menos de 1 min |
| **C-5** | **Aviso a soporte**: “si falla la carga de un adjunto, recarga la página” (bundle viejo) | antes del paso 2 | Convierte un error de disponibilidad en una acción de 5 s |
| **C-6** | **Decisión de backend** (D-2): verificar `VITE_CLOUDINARY_ENABLED` en el entorno de producción | antes del paso 1 | Si es `true`, el cierre de Storage **no** cubre los adjuntos de tickets → hay que restringir `get-cloudinary-signature` a `itsm-invoices/` (H-02) |
| **C-7** | **Verificar el límite global de tamaño de Storage** (Storage Settings) | antes del paso 3 | Si es < 20 MB, el tope efectivo real es el global (H-10) |

### 7.4 Procedimiento de reversión (que no reabre la vulnerabilidad)

> **Regla de oro**: **no recrear** la política permisiva
> “Portal: staff y cliente suben adjuntos a sus tickets” tal como estaba. Recrearla reabre el
> bypass. Si se necesita una ventana de reversión con adjuntos operativos, la alternativa
> segura es **reducir** la política (fase 7.4.2).

**7.4.1 Reversión de la *aplicación* de la migración (si el `DO` de verificación aborta)**

| Orden | Acción | Resultado |
|---|---|---|
| 1 | `supabase db push` **aborta** por el `RAISE EXCEPTION` del bloque §5 → la migración **no** se aplica (es transaccional) | Estado sin cambios: la política sigue abierta (bypass abierto) → **el equipo de seguridad debe saberlo** |
| 2 | Corregir la causa (datos no canónicos → corregir `file_path`; política residual → eliminarla) y reintentar | — |
| 3 | Si la migración **sí** se aplicó y hay que revertirla: `DROP CONSTRAINT chk_ticket_attachments_file_path`, restaurar la política de `INSERT` **solo** si es imprescindible (§7.4.2) y **conservar** `file_size_limit = 20 MB` (endurece, no afloja) — **y** revertir **frontend y función** en el mismo movimiento | — |

**7.4.2 Reversión *funcional* (los adjuntos dejan de subir) — la que hay que saber hacer**

| Escenario | Reversión correcta | Reversión **incorrecta** (reabre el bypass) |
|---|---|---|
| La Edge Function falla (error 500 en la carga) | **Corregir hacia delante**: revisar los logs y republicar `upload-ticket-attachment` (es una función nueva, no hay versión previa que recuperar). Mientras tanto, el bucket queda en *fail-closed*: las subidas se rechazan — **es preferible a una subida sin validar** | — |
| El frontend nuevo da problemas | **Revertir el frontend** al bundle anterior: el bundle viejo sube **directo** a Storage y, con la política cerrada, **fallará** → *fail-closed*, no exposición | Revertir **y** recrear la política de `INSERT` “por funcionalidad” ← **esto reabre el bypass** |
| Hay que dejar los adjuntos operativos durante una reversión | **Política reducida**: `INSERT` solo con `bucket_id = 'ticket-attachments' AND (storage.foldername(name))[1] = 'tickets' AND public.portal_can_view_attachment_path(name)` **y** `file_size_limit`/`allowed_mime_types` por bucket, **más** un filtro de extensión equivalente en la capa de aplicación. Sigue siendo *más permisiva* que el estado final → **exige aceptación explícita del riesgo y fecha de caducidad** | Recrear la política **exactamente** como estaba (admite **cualquier** objeto, sin filtro de ruta) |
| La migración se aplicó pero el frontend viejo sigue en caché | **Nada que revertir**: es *fail-closed*. Recargar (C-5) | — |

**7.4.3 Qué NO se revierte nunca**

- `file_size_limit = 20 MB` del bucket (solo endurece: no se restaura a `NULL`).
- El `REVOKE` de `anon` sobre las tablas de Help Desk.

> `chk_ticket_attachments_file_path` sí puede revertirse **sin riesgo** (es una restricción de
> forma de datos, no una barrera de escritura): si la reversión lo requiere, dropping la
> constraint **no** reabre el bypass.

**7.4.4 Reversión del frontend — verificación de que no reabre nada**

```bash
# Tras cualquier reversión del frontend, confirmar que el bypass sigue cerrado:
supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz   # 0 migraciones pendientes
# y ejecutar las consultas V-1 y V-2 de §7.6 (deben dar 0 filas).
```

### 7.5 Condiciones de autorización (checklist de salida)

| # | Condición | Verificación |
|---|---|---|
| **D-1** | La Edge Function y el frontend están desplegados y la suite en verde | pasos 1–2 + `npx vitest run` → 479/481 |
| **D-2** | **Backend de adjuntos decided**: `VITE_CLOUDINARY_ENABLED` en producción es `false` (→ Storage) o `true` (→ hay que restringir `get-cloudinary-signature` a `itsm-invoices/`, H-02) | variables de entorno del proyecto Vercel |
| **D-3** | El **límite global** de tamaño de Storage es ≥ 20 MB | Storage Settings → *Global file size limit* (H-10) |
| **D-4** | El **techo real del cuerpo HTTP** está medido (19 MB / 20 MB / 20 MB+1) y el mensaje de error es coherente con el resultado | escenario M-12c (H-11) |
| **D-5** | La **verificación remota** (V-1…V-7) da el resultado esperado | §7.6 |
| **D-6** | Los **12 escenarios manuales** se ejecutaron y pasaron | §6.3 |
| **D-7** | **H-01 está resuelto o su riesgo está aceptado por escrito** (con fecha y responsable) | §4.1 |

> **D-2, D-3 y D-4 son condiciones de la ruta web**; sin ellas, el bypass **sí** queda cerrado
> (la barrera es la política de Storage + la validación del servidor), pero la **operación**
> puede fallar de forma confusa.

### 7.6 Verificación remota (solo lectura) — tras el paso 3

```sql
-- V-1) 0 políticas de ESCRITURA sobre el bucket para roles normales.
SELECT p.policyname, p.cmd, p.roles::text
FROM pg_policies p
WHERE p.schemaname = 'storage' AND p.tablename = 'objects'
  AND p.cmd IN ('INSERT','UPDATE','ALL')
  AND (p.roles::text LIKE '%authenticated%' OR p.roles::text LIKE '%anon%' OR p.roles::text LIKE '%public%')
  AND (COALESCE(p.qual,'') LIKE '%ticket-attachments%' OR COALESCE(p.with_check,'') LIKE '%ticket-attachments%');
-- esperado: 0 filas

-- V-2) Ninguna política de escritura SIN filtro de bucket (H-08).
SELECT p.policyname, p.cmd
FROM pg_policies p
WHERE p.schemaname = 'storage' AND p.tablename = 'objects'
  AND p.cmd IN ('INSERT','UPDATE','ALL')
  AND (COALESCE(p.qual,'') || COALESCE(p.with_check,'')) NOT LIKE '%bucket_id%';
-- esperado: 0 filas

-- V-3) El INSERT directo de metadatos está cerrado (H-09).
SELECT policyname, cmd FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'ticket_attachments' AND cmd = 'INSERT';
-- esperado: 0 filas

-- V-4) Bucket privado y con el tope correcto.
SELECT public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id = 'ticket-attachments';
-- esperado: public = false ; file_size_limit = 20971520 (o el global, si éste es menor → D-3)

-- V-5) La restricción de forma está activa.
SELECT conname FROM pg_constraint
WHERE conname = 'chk_ticket_attachments_file_path'
  AND conrelid = 'public.ticket_attachments'::regclass;
-- esperado: 1 fila

-- V-6) service_role conserva lo que usa la Edge Function.
SELECT privilege_type FROM information_schema.table_privileges
WHERE grantee = 'service_role' AND table_schema = 'public'
  AND table_name = 'ticket_attachments' AND privilege_type = 'INSERT';
-- esperado: 1 fila

-- V-7) No hay metadatos con ruta no canónica (debe ser 0; si no lo es, la migración habría abortado).
SELECT count(*) FROM public.ticket_attachments
WHERE file_path IS NULL OR file_path !~ '(^|/)\.\.(/|$)' OR file_path ~ '^/' OR file_path ~ '//' OR length(file_path) > 512;
-- esperado: 0
```

### 7.7 Monitorización post-despliegue (48 h)

| Indicador | Fuente | Umbral |
|---|---|---|
| Errores de RLS en Storage (`new row violates row-level security policy`) | logs de la API de Storage / alerts del proyecto | **cualquier** aparición → investigarr: solo puede venir de un bundle viejo (falso positivo esperado) o de un cliente modificado (**alarma**) |
| `413` en `upload-ticket-attachment` | logs de la función | > 0 con archivos < 19 MB → revisar D-4 |
| 500 en `upload-ticket-attachment` | logs de la función | sostenidos → revisar el contrato de despliegue |
| Objetos en el bucket **sin** fila en `ticket_attachments` | consulta de reconciliación | crecimiento sostenido → H-03 |
| Tickets creados por el webhook sin remitente legítimo | `tickets` con `source_ref` del canal Resend | Growth_anómalo → H-01 |

---

## 8. Pendientes residuales clasificados

| # | Pendiente | Clasificación | Justificación |
|---|---|---|---|
| **P-01** | **H-01 — el webhook de Resend no valida la firma Svix** | 🔴 **BLOQUEANTE** (para la ruta de correo entrante) | Endpoint público: inyección de tickets, relay de correo con la marca de la organización, objetos en el bucket sin fila, consumo de cuota de clasificación. La corrección exige además crear el secret `RESEND_WEBHOOK_SECRET` en producción (**autorización de secretos**, fuera del alcance de esta etapa) y tocar código de una ruta que **esta etapa no despliega**. El verificador ya existe y está probado → el coste técnico es bajo, pero **no se puede cerrar sin autorización de secretos**. Afecta a una ruta distinta de la que ETAPA 3.5 despliega → **no bloquea el cierre del bypass de Storage** |
| **P-02** | **H-02 — `get-cloudinary-signature` firma `itsm-images/` para cualquier usuario autenticado** | 🟠 **Mejora posterior** (o riesgo aceptado si Cloudinary es el backend → entonces es **bloqueante** del cierre) | Mismo tipo de bypass que el cerrado en Storage, pero en el otro backend. Hoy el flujo de tickets **no lo usa** y el `INSERT` de metadatos está cerrado → los assets no quedan visibles en la app. **Condicionante**: si `VITE_CLOUDINARY_ENABLED=true` en producción, hay que **restringir** la firma a `itsm-invoices/` antes de dar por cerrado el bypass (D-2) |
| **P-03** | **H-03 — compensación ausente en webhook y portal** | 🟡 **Mejora posterior** | Objetos huérfanos (coste y retención). **No** reabre el bypass: un huérfano no es alcanzable desde la app sin fila de metadatos. La ruta web (la que se despliega) sí compensa, con prueba |
| **P-04** | **H-05 — `deleteTicket` no borra los objetos** | 🟡 **Mejora posterior** (con plazo) | Retención de datos y coste; un adjunto borrado sigue disponible por URL firmada hasta 1 h. No es un bypass. Prioridad: **media**, plazo sugerido: 2 etapas |
| **P-05** | **H-06 — `migrate-ticket-images`** | 🟡 **Mejora posterior** | Backfill puntual, **no desplegado**, no declarado en `config.toml`. Retirarlo en favor de `migrate-ticket-html-to-cloudinary` |
| **P-06** | **H-07 — `DELETE` de Storage excluye a `owner`** | 🟢 **Riesgo aceptado** | Afecta a la operación, no a la seguridad. Corregirlo *afloja* una política de borrado → no se toca sin decisión explícita |
| **P-07** | **H-08 — la autoverificación no cubre políticas sin filtro de bucket** | 🟡 **Mejora posterior** | Hoy **no existe** ninguna (verificado en las **71** políticas `storage.objects` del repositorio: las 5 del bucket y las 66 restantes, **todas** con filtro `bucket_id`). La migración es efectiva; la aserción es robustez futura. Consulta V-2 ya preparada |
| **P-08** | **H-09 — la migración no verifica el cierre del `INSERT` de metadatos** | 🟡 **Mejora posterior** | Cubierto por A8 en el laboratorio; la consulta V-3 ya preparada |
| **P-09** | **H-10 — el tope global de Storage puede ser < 20 MB** | 🟢 **Riesgo aceptado** (+ control D-3) | Afecta al techo efectivo, no a la seguridad. Se verifica antes del despliegue |
| **P-10** | **H-11 — techo efectivo del cuerpo HTTP < 20 MB** | 🟢 **Riesgo aceptado** (+ control D-4) | Sin impacto de seguridad; se mide en M-12c y se documenta como límite operativo |
| **P-11** | **H-12 — CORS `*` en `upload-ticket-attachment`** | 🟡 **Mejora posterior** | Autenticación por portador: el atacante necesita el token. Alinear con `ALLOWED_ORIGINS` |
| **P-12** | **H-13 — un `admin` puede repuntar `file_path`** | 🟢 **Riesgo aceptado** | Requiere privilegio de administrador; los administradores ya ven todo |
| **P-13** | **H-04 — el webhook registra el payload completo** | 🟡 **Mejora posterior** | PII y volumen en los logs (límite oficial: 10 000 car./mensaje). Se corrige junto con P-01 |
| **P-14** | Discrepancia de hash de `upload-ticket-attachment/index.ts` (§2.3) | 🟡 **Mejora posterior** (antes de desplegar) | Sin historial del archivo no se puede diferenciar. **Resolver antes del paso 1**: confirmar que el contenido desplegado es el auditado |
| **P-15** | Verificación end-to-end con frontend real y sesión | 🟡 **Mejora posterior** | Cubierto por los 12 escenarios manuales (M-1…M-12) |
| **P-16** | Anexo A (verificación remota de migraciones A–E) | 🟢 **Riesgo aceptado** (depende de token) | Bloqueante **para el go-live IMAP**, no para el cierre del bypass |

---

## 9. Matriz de riesgos

| ID | Riesgo | Prob. | Impacto | Severidad | Tratamiento | Riesgo residual |
|---|---|---|---|---|---|---|
| R-01 | Escritura directa al bucket mientras la política siga abierta (pasos 1→3) | Alta | Alto | **Alta** | C-1, C-2, C-4 | **Media** durante la ventana; **nula** tras el paso 3 |
| R-02 | Inyección de tickets / relay de correo por el webhook (H-01) | Alta | Alto | **Alta** | P-01 (pendiente) | **Alta** hasta que se conecte la firma Svix |
| R-03 | Subida directa a Cloudinary (H-02) | Media | Medio | **Media** | D-2 + P-02 | **Baja** si el backend es Storage |
| R-04 | Objetos huérfanos (H-03, H-05) | Media | Bajo | **Baja** | P-03, P-04 | **Baja** |
| R-05 | Duplicado de adjuntos por el bundle viejo en caché | Media | Bajo | **Baja** | C-5, `skipWaiting`+`clientsClaim` | **Baja** |
| R-06 | Error confuso al usuario (RLS en vez de mensaje de política) | Media | Bajo | **Baja** | C-5 | **Baja** |
| R-07 | Rechazo inesperado de archivos válidos cerca de 20 MB (H-11) | Media | Bajo | **Baja** | D-4, M-12c | **Baja** |
| R-08 | Repunto de `file_path` por un admin (H-13) | Baja | Medio | **Baja** | P-12 | **Baja** |
| R-09 | Tope global de Storage < 20 MB (H-10) | Media | Bajo | **Baja** | D-3 | **Baja** |
| R-10 | Desalineación entre la versión auditada y la desplegada (§2.3) | Baja | Alto | **Media** | P-14 | **Baja** |

---

## 10. Dictamen final

1. **El bypass de escritura directa al bucket `ticket-attachments` está cerrado** y el cierre es
   verificable por ejecución en PostgreSQL 16.16 aislado (18 escenarios, `exit = 0`) y por
   trazado manual de las **71** políticas `storage.objects` del repositorio.
2. **La autorización es real**: la decide la base de datos con el JWT del propio usuario, y
   **ninguna** operación privilegiada ocurre antes de autorizar.
3. **La validación del contenido del adjunto es server-side y es la fuente única** para las
   tres rutas (web, portal y correo entrante).
4. **La secuencia de despliegue de la ETAPA 3.4 es correcta** (función → frontend → migración)
   y se puede ejecutar tal como está; con el periodo de exposición dimensionado (§7.2) y un
   rollback que **no** reabre el bypass (§7.4).
5. **Existe una vulnerabilidad alta sin resolver (H-01)** en la **autenticidad del webhook de
   Resend**. Por tanto:
   - **NO** se declara **listo para producción** el **go-live de la recepción de correo**
     (webhook Resend / IMAP): falta la firma Svix conectada y el secret en producción.
   - **SÍ** se declara **apto para despliegue controlado** el **cierre del bypass de la ruta
     web de adjuntos** (Edge Function + frontend + migración), condicionado a D-1…D-7 (§7.5),
     porque **en esa ruta no hay vulnerabilidades críticas ni altas sin resolver** y la
     vulnerabilidad alta detectada está en otra ruta, que esta etapa no despliega ni modifica.
6. **No se ejecutó nada contra el proyecto remoto** `rpcivoqkuwwkyfmqprcz`: ni despliegue de
   funciones, ni migraciones, ni cambios de secrets, ni Storage remoto, ni Cron/polling, ni
   procesamiento de correos, ni commits ni push.

---

## 11. Trazabilidad

| Documento | Contenido |
|---|---|
| `docs/imap-cierre-bypass-adjuntos-p08.md` | ETAPA 3.4: diseño e implementación del cierre (reproducción del bypass, evidencia, 12 escenarios) |
| `docs/imap-diseno-bypass-adjuntos-p08.md` | ETAPA 3.4: diseño, 12 decisiones, arquitectura, contrato, riesgos |
| `docs/imap-cierre-t5-web-p08.md` | ETAPA 3.2: cierre de T5 (validación del cliente) → ahora defensa en profundidad |
| `docs/imap-laboratorio-pruebas-practicas-p08.md` | ETAPA 2C.2: T1–T9 (laboratorio IMAP) |
| `docs/imap-ejecucion-controlada-p08.md` | Registro de etapas → **§10.8** (esta etapa) |
| `docs/imap-expediente-aprobacion-go-live-p08.md` | Expediente de aprobación → **§5, §6, §8, §13 corregidos y §14 nueva** (esta etapa) |
| `docs/imap-p07-despliegue-controlado.md` | P0.7: estado remoto verificado (ausencia de `RESEND_WEBHOOK_SECRET`) |

*No se realizaron commits ni push. No se modificó ningún archivo del producto.*
