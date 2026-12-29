# Auditoría P0.8 Fase 7.2 — Dependencias DB, migraciones, colisión de timestamps, arquitectura de adjuntos y reproducibilidad

**Fecha:** 2026-12-28  
**Proyecto canónico Supabase:** `rpcivoqkuwwkyfmqprcz`  
**Modo:** auditoría de **solo lectura**. No se aplicaron migraciones, SQL de escritura ni cambios en producción; no se desplegaron Edge Functions, no se modificaron secretos, no se activó Cron ni se conectó un buzón real.  
**Worktree auditado:** `/home/elitetechmx/.t3/worktrees/itsm-gestion-servicios-ti/t3-ebf63ba5-669b82241fa51bd3`  
**Rama:** `fix/h01-resend-webhook-svix` → `017e1e82424a342da2dc906fd92799cf808bcfc9` (sincronizada con `origin/fix/h01-resend-webhook-svix`)

> **Restricciones respetadas:** no hubo commit, push, merge, rebase, cherry-pick, `git reset`, `git clean`, cambios de stashes, `git add` de archivos adicionales, `supabase db push/pull`, `migration repair`, despliegues, cambios en `supabase/config.toml`, `resend-webhook.ts`, `receive-ticket-email/index.ts`, `attachment-policy.ts` ni migraciones. El único archivo en índice sigue siendo `supabase/functions/_shared/attachment-policy.ts`.

---

## 1. Dictamen ejecutivo

**Dictamen: AUDITORÍA COMPLETADA — NO APTO PARA APLICAR MIGRACIONES, DESPLEGAR NI CERRAR EL BYPASS CON EL ESTADO ACTUAL.**

El diseño local de las RPC de recepción, de los receipts y de la migración de cierre es internamente coherente y las pruebas aisladas en PostgreSQL 16 pasan, pero el conjunto **no es reproducible desde un clon limpio** y **no está listo para aplicarse** por estos bloqueos concretos:

1. **`HEAD` está roto para `receive-ticket-email`:** el archivo rastreado importa `../_shared/attachment-policy.ts` (línea 13), pero ese archivo **no existe en `HEAD` ni en `origin/main`**; solo está en el índice (`A`). Un clon limpio no puede empaquetar la función.
2. **Dependencias DB fuera de Git:** las 9 migraciones untracked (incluidas las que definen `claim_inbound_message`, `complete_inbound_message`, `inbound_attachment_receipts` y el cierre de Storage) no están en `HEAD`. Además, la tabla `inbound_attachment_receipts` y el cierre de Storage **nunca se verificaron remotamente** en la evidencia disponible.
3. **Colisión de versión de migración:** `20261223120000_ticket_email_settings.sql` (tracked) y `20261223120000_agregar_nvidia_nim.sql` (untracked, ajeno a P0.8) comparten versión `20261223120000`. Solo puede existir un registro por versión en `schema_migrations`.
4. **El cierre de Storage rompería la carga web si se aplica ahora:** `src/services/ticketAttachmentService.ts` (tracked en `HEAD`) sigue subiendo directo a Storage y **no invoca** `upload-ticket-attachment`; `20261228120000` elimina las políticas de `INSERT` de `storage.objects` y de `public.ticket_attachments`. Aplicarla antes de desplegar la función y adaptar el frontend deja sin subida web/portal a los usuarios.
5. **Rutas que evaden la política compartida:** `create-portal-ticket` (tracked) usa una lista MIME local y sube con `service_role` sin `validateAttachmentFile`; `ticketAttachmentService.addAttachmentCloudinary` y `get-cloudinary-signature` permiten subida directa a Cloudinary sin validación de firma/contenido; `slim-html` inserta adjuntos Cloudinary sin pasar por la política. La migración de cierre no cierra estas rutas.
6. **Estado remoto contradictorio en la documentación:** `docs/imap-verificacion-remota-p061.md` (2026-12-25, con consultas de solo lectura) reporta las migraciones IMAP y las RPC `claim_inbound_message`/`complete_inbound_message` **ausentes**; `docs/imap-ejecucion-controlada-p08.md` §7 afirma que A–E están **aplicadas** en producción sin adjuntar evidencia de consulta posterior y contradiciéndose con su propio encabezado. Esta auditoría no puede resolverlo por la prohibición de consultar producción: **estado remoto = NO VERIFICADO**.
7. **`config.toml` sin entradas para las funciones nuevas:** no existen `[functions.upload-ticket-attachment]` ni `[functions.poll-imap-tickets]`; la prueba de contrato exige `verify_jwt = true` explícito para `upload-ticket-attachment`.
8. **Pruebas de contrato en rojo:** `tests/uploadTicketAttachment.test.ts` 30/36 (6 fallos), `tests/ticketAttachmentService.test.ts` 9/28 (19 fallos), `tests/cloudinaryUpload.test.ts` 1/2 (1 fallo). Son fallos coherentes con la implementación tracked/actual aún no migrada; no se declara PASS.
9. **Deno no disponible en el entorno:** no se ejecutaron `deno check`/pruebas Deno. No se declara PASS de compilación de Edge Functions.

Lo que **sí** queda verificado por ejecución local:

- `tests/attachmentPolicyParity.test.ts` **31/31 PASS**.
- `tests/inboundAttachmentReceipts.test.ts` **3/3 PASS**.
- `tests/resendWebhook.test.ts` **2/2 PASS**.
- `tests/imapMime.test.ts` **4/4 PASS** y `tests/imapMimeBoundaryCase.test.ts` **3/3 PASS**.
- `tests/imap-cutover-authorization.test.ts` **43/43 PASS**.
- `scripts/test-adjuntos-aislado.sh` **exit 0**: reproduce el bypass previo, aplica `20261228120000` en PostgreSQL efímero y pasa A1–A11.
- `scripts/test-imap-cutover-isolated.sh` **exit 0**: aplica `04703`, `203004` y `203005` en PostgreSQL efímero y pasa E1–E10 y purga.
- H-01 (`resend-webhook.ts` y `receive-ticket-email/index.ts`) **intacto** frente a `HEAD` y `origin/main`.

---

## 2. Estado Git, hashes y preservación

### 2.1 Estado registrado

| Elemento | Valor verificado |
|---|---|
| `HEAD` | `017e1e82424a342da2dc906fd92799cf808bcfc9` (`docs: imap-git-cierre-h01-p08.md`) |
| `origin/fix/h01-resend-webhook-svix` | Mismo SHA que `HEAD` |
| `origin/main` | `4aed3a8b673c91177e4fb185ed715dade0a48045` |
| `git diff --cached --stat` | Solo `supabase/functions/_shared/attachment-policy.ts` (`A`, 479 líneas) |
| `git diff --stat` (working tree vs índice) | Vacío |
| `git diff --stat HEAD -- ':!supabase/functions/_shared/attachment-policy.ts'` | Vacío |
| Untracked al cierre | 96 archivos antes de este documento; 97 incluyéndolo |
| Stashes | `stash@{0}`…`stash@{3}`; ninguno modificado |
| Worktrees | Este worktree; principal `main` en `4aed3a8`; `/tmp/itsm-main-auth` prunable; ninguno tocado |

### 2.2 Hashes SHA-256 de archivos críticos

| Archivo | Estado Git | SHA-256 |
|---|---|---|
| `supabase/functions/_shared/attachment-policy.ts` | **Solo índice (`A`), ausente en `HEAD`** | `0bfd4b71531077a8e685ebcddbed98973ba5c91a2219bf7256cccae28aaa1264` |
| `supabase/functions/_shared/resend-webhook.ts` | Tracked, sin cambios vs `HEAD` | `bda07804f11138a72dea3b2af1da09744e259000413906feab8f37fec2c812ea` |
| `supabase/functions/receive-ticket-email/index.ts` | Tracked, sin cambios vs `HEAD` | `96da4068a380b9549460f040e29185fc6c7fce1f3e14a90b7339f13afd0a5329` |
| `supabase/functions/upload-ticket-attachment/index.ts` | Untracked | `918fff56411d817666cfcbcfdf212af3e49c00d7614495822cd295e07f2a92aa` |
| `supabase/functions/_shared/attachment-upload.ts` | Untracked | `38b65717e755c79e7d4bcacaba398238915dab08dd34e3a074ac9b2e8e2c1576` |
| `src/services/attachmentPolicy.ts` | Untracked | `506d5cda52cc5e20f473d98df6b3599189223dc4aeb4ed493cc18c3c1f554231` |
| `src/services/ticketAttachmentService.ts` | Tracked | `8f5951d7f875ae8eb6b834dba1cc607d1d9ee77fde91648d14a5ef2888d092fb` |
| `supabase/config.toml` | Tracked, idéntico a `origin/main` | `cef39e1df93f5cd14a967b88aec9c291c43d7c22aef9b4c5c7f58daae886b301` |
| `supabase/migrations/20261223120000_ticket_email_settings.sql` | Tracked (`fff03b4`) | `1b4c9ccad33f3e358cbf77c1e4df6188249b27b522584df6a5f74baa43a0c68b` |
| `supabase/migrations/20261223120000_agregar_nvidia_nim.sql` | Untracked | `7344e739eaf3e3db9306637bb59bd618e234e682918bfd06d6d2fcd24d142a66` |
| `supabase/migrations/20261224004703_imap_recepcion_persistencia.sql` | Untracked | `1878856540286d465ad5f21ce13acb7deb50db1355f13cbd29d0c40cdcba4a11` |
| `supabase/migrations/20261224005000_inbound_attachment_receipts.sql` | Untracked | `b3bb7736b66d59860adad7780eb9ace0c851314a22b0af5bf6d3d5355afd17be` |
| `supabase/migrations/20261228120000_cerrar_escritura_directa_adjuntos.sql` | Untracked | `f3450aa68e0a5ee83c26cee46bd471adcd9b0e68128b612be866421444e933ec` |

### 2.3 H-01 preservado

- `supabase/functions/_shared/resend-webhook.ts`, `supabase/functions/receive-ticket-email/index.ts` y `tests/resendWebhook.test.ts`: sin diferencias frente a `origin/main`.
- `git diff --stat origin/main HEAD` solo muestra `docs/imap-git-cierre-h01-p08.md`.
- `tests/resendWebhook.test.ts`: **2/2 PASS**.
- No se modificó ninguno de estos archivos en esta fase.

---

## 3. RPC y dependencias de base de datos

### 3.1 Funciones que consumen las Edge Functions

| Llamador | RPC invocada | Parámetros enviados | Definición local | Observaciones |
|---|---|---|---|---|
| `receive-ticket-email/index.ts` (~L726) | `claim_inbound_message` | `p_message_id` (Message-ID en minúsculas o `resend:<email_id>`), `p_channel: "resend"`, `p_stale_seconds: 900` | `20261224004703` L581 | **Ignora el error de la RPC**; si la función no existe, el flujo continúa sin deduplicación |
| `receive-ticket-email/index.ts` (~L1212) | `complete_inbound_message` | `p_message_id`, `p_channel: "resend"`, `p_ticket_id`; omite `p_ticket_comment_id` | `20261224004703` L646; redefinida en `20261224005000` L50 | **Ignora el resultado/error**; se llama **antes** de procesar adjuntos; no registra receipts |
| `receive-ticket-email/index.ts` (~L1099) | `calculate_ticket_priority` | (cálculo de prioridad) | Migraciones base previas | No pertenece al bloque P0.8; preexistente |
| `poll-imap-tickets/index.ts` (~L712) | `claim_inbound_message` | `p_message_id` (Message-ID o `imap:<mailbox>:<uidvalidity>:<uid>`), `p_channel: "imap"`, `p_stale_seconds: 900` | `20261224004703` L581 | Verifica error y `claimed`; si es duplicado cross-canal usa `ticket_id` para adjuntos y avanza cursor |
| `poll-imap-tickets/index.ts` (~L803) | `complete_inbound_message` | `p_message_id`, `p_channel: "imap"`, `p_ticket_id`, `p_ticket_comment_id` | `20261224005000` L50 | Exige `true`; si no, lanza error y el cursor no avanza |
| `poll-imap-tickets/index.ts` (~L825) | `fail_inbound_message` | `p_message_id`, `p_channel: "imap"`, `p_error` | `20261224004703` L684 | Solo marca `error` el claim en `processing` |
| `poll-imap-tickets/index.ts` | `claim_imap_sync`, `release_imap_sync`, `update_imap_observation`, `advance_imap_cursor`, `process_imap_message`, `apply_imap_cutover` | Múltiples | `20261224004703`, `20261224203004`, `20261224203005`, `20261224203006` | Cadena IMAP completa; fuera de la ruta web y dependiente de migraciones untracked |
| `upload-ticket-attachment/index.ts` (~L124) | `portal_can_view_ticket` | `p_ticket_id` (con JWT del usuario) | Migraciones previas del Portal | Autoriza al usuario sobre el ticket; la función usa `service_role` solo tras autorizar |

### 3.2 Contrato de las RPC de recepción

**`public.claim_inbound_message(p_message_id text, p_channel text, p_stale_seconds integer DEFAULT 900)`**  
`RETURNS TABLE(claimed boolean, status text, ticket_id uuid, ticket_comment_id uuid)` · `SECURITY DEFINER` · `SET search_path = pg_catalog, public`.

- Normaliza `message_id` a minúsculas/trim y exige no vacío y canal `imap` o `resend` (error `22023`).
- Inserta en `inbound_message_claims` con `ON CONFLICT (message_id) DO NOTHING`; si es nuevo devuelve `(true, 'processing', NULL, NULL)`.
- Si ya existe, **reclama** solo si `status = 'error'` o `status = 'processing'` con `claimed_at` mayor a `p_stale_seconds` (limitado entre 60 y 3600 s); actualiza canal, `attempts + 1`, limpia `completed_at`/`last_error`.
- En otro caso devuelve `claimed = false` con el estado y `ticket_id`/`ticket_comment_id` existentes (permite detectar duplicado cross-canal y reutilizar el ticket).
- Permisos: `REVOKE ALL ... FROM PUBLIC, anon, authenticated`; `GRANT EXECUTE ... TO service_role`.

**`public.complete_inbound_message(p_message_id text, p_channel text, p_ticket_id uuid DEFAULT NULL, p_ticket_comment_id uuid DEFAULT NULL)`**  
`RETURNS boolean` · `SECURITY DEFINER` · `SET search_path = pg_catalog, public`.

- Definición final en `20261224005000`: primero comprueba que **todos** los `inbound_attachment_receipts` del `message_id` estén en `metadata_saved`; si hay alguno en otro estado devuelve `false` **sin modificar el claim**.
- Si no hay receipts pendientes, actualiza el claim `processing` del mismo `message_id` y `channel` a `processed`, con `COALESCE` para `ticket_id`/`ticket_comment_id`; devuelve `true` solo si actualizó exactamente una fila.
- Permisos: solo `service_role`.

**`public.fail_inbound_message(p_message_id text, p_channel text, p_error text)`**  
`RETURNS boolean` · `SECURITY DEFINER`. Pasa `processing` → `error` y guarda `left(p_error, 1000)`. Permisos: solo `service_role`.

**`public.diagnose_inbound_attachment_storage(p_storage_objects jsonb DEFAULT '[]'::jsonb)`**  
`RETURNS TABLE(storage_path text, issue text, detail text)` · `SECURITY DEFINER` · solo lectura. Detecta receipts sin objeto, receipts pendientes y objetos sin receipt. Permisos: solo `service_role`. No es invocada por ninguna Edge Function auditada.

### 3.3 RLS, tablas y permisos

- `inbound_attachment_receipts` (en `20261224005000`): PK uuid, FK a `tickets(id) ON DELETE CASCADE`, únicos `(message_id, attachment_key)` y `(ticket_id, storage_path)`, CHECK de estados `pending/uploaded/metadata_saved/error` y backend `supabase/cloudinary`. RLS activa; `REVOKE ALL` de `anon`/`authenticated`; `GRANT SELECT, INSERT, UPDATE` a `service_role`.
- Índice único adicional `ticket_attachments_ticket_path_uniq` en `(ticket_id, file_path)` como defensa ante dos reintentos concurrentes. **Riesgo a verificar antes de aplicar:** si existen filas duplicadas preexistentes, la creación del índice fallará.
- Tablas IMAP de `20261224004703` (cursor, processed, excluded, claims, run log), RLS y revocaciones de `anon`/`authenticated`; `20261224203005` revoca también `authenticated` en `imap_sync_cursor`/`imap_run_log`; `20261224203006` revoca `ALL` de `anon` sobre `ticket_comments`, `ticket_history`, `ticket_attachments`, `contacts` y `helpdesk_clients`.
- Grants `service_role` sobre tablas Help Desk: `20261224000000` (R4) concede exactamente `SELECT/INSERT` en `ticket_comments`/`ticket_history`, `SELECT/INSERT/UPDATE/DELETE` en `ticket_attachments`, `SELECT` en `contacts`/`helpdesk_clients`, y verifica que `anon` no tenga privilegios. Es requisito de escrituras `service_role` de webhook/IMAP/Edge de adjuntos.
- `20261224000001` (R5) añade `storage_backend` y `external_url` a `ticket_attachments` e `invoice_files`, CHECK de backend e índices, y reemplaza `insert_invoice_file_metadata` a 7 parámetros. El código actual (frontend tracked, `receive-ticket-email`, `poll-imap-tickets`, `upload-ticket-attachment`) ya escribe `storage_backend`; si R5 no está aplicada, esos inserts fallan.

### 3.4 Comportamiento de `receive-ticket-email` frente a los RPC (hallazgos)

1. **Errores silenciados:** en `claim_inbound_message` solo se desestructura `data` (no `error`); si el RPC devuelve error, `claimResult` es nulo y el flujo sigue. En `complete_inbound_message` no se verifica `data` ni `error`. Si las migraciones no están aplicadas, el webhook sigue creando tickets pero **sin deduplicación persistente ni cierre de claim**.
2. **`complete` antes de adjuntos:** se invoca al crear el ticket (~L1212) y el bucle de adjuntos empieza después (~L1258). En cambio, `poll-imap-tickets` llama primero a `storeAttachments` y completa después, exigiendo `true`. En el webhook Resend los receipts no se usan; si existiera un receipt IMAP pendiente para el mismo Message-ID, `complete` devolvería `false` y el error pasaría inadvertido.
3. **Rama de respuesta hilada sin `complete`:** cuando el correo se adjunta a un ticket existente (`threadedTicket`), la función retorna en ~L980/L1003 **sin llamar a `complete_inbound_message`**; el claim queda en `processing` y solo puede reclamarse tras 900 s, con riesgo de reprocesamiento tardío del mismo mensaje.
4. **Sin `fail_inbound_message`:** si el procesamiento falla tras el claim, el `catch` final no marca error el claim; queda `processing` hasta expirar el stale.
5. **Adjuntos del webhook:** valida con `INBOUND_MAIL_ATTACHMENT_POLICY` (10 MB, MIME/extensión/firma) antes de subir; ruta `tickets/<ticket_id>/<uuid>-<nombre saneado>`; prefiere Cloudinary si está configurado y cae a Storage si falla; inserta metadata con `service_role`. Omite el adjunto bloqueado y conserva el ticket (comportamiento aceptado R-6). No crea receipts.
6. **`poll-imap-tickets`:** es la ruta robusta de referencia: valida identidad, deduplica cross-canal, usa receipts con `buildAttachmentKey` determinista (SHA-256 de mensaje+índice+nombre+MIME+tamaño+hash), sube con `upsert: true`, registra metadata, y solo avanza cursor si `complete_inbound_message` devuelve `true`; ante error llama a `fail_inbound_message`. No implementa Cloudinary (siempre `storage_backend: "supabase"`).

### 3.5 Estado remoto: evidencia documental contradictoria

| Documento | Fecha | Qué afirma | Valor para esta auditoría |
|---|---|---|---|
| `docs/imap-verificacion-remota-p061.md` | 2026-12-25 | Consultas de solo lectura ejecutadas contra `rpcivoqkuwwkyfmqprcz`: 154 versiones registradas vs 180 locales; `20261224004703`, `20261224005000`, `20261224203004`–`203006` **no registradas**; `claim_inbound_message`/`complete_inbound_message` **ausentes**; R4/R5 clasificación A; `ticket_email_settings` B vía `20261223202120`; `RESEND_WEBHOOK_SECRET` ausente; secretos Cloudinary ausentes | Es la única evidencia con consultas de solo lectura identificadas. **No actualizada** para el estado posterior al 25-dic |
| `docs/imap-ejecucion-controlada-p08.md` §7 | Sin fecha de consulta; encabezado actualizado 2026-12-28 | Afirma que A–E están aplicadas en producción y todos los objetos existen; a la vez dice que la verificación de `schema_migrations` requiere token ausente y que no se ejecutaron migraciones productivas | **Contradictorio** con P0.6.1 y consigo mismo; no adjunta salida de consulta |
| `local_versions.txt` | Untracked | Listado auxiliar con versiones locales/remotas parciales | No es prueba del estado real |

**Conclusión operativa:** no se puede afirmar que las RPC/tablas IMAP o `20261228120000` existan o no en producción. Antes de cualquier despliegue o `db push` autorizado, operadores con acceso de solo lectura deben ejecutar de nuevo el Anexo A contra `rpcivoqkuwwkyfmqprcz` y registrar la salida. Esta auditoría **no ejecutó** el CLI ni SQL remoto.

---

## 4. Migraciones: inventario, dependencias y colisión

### 4.1 Inventario

- `supabase/migrations/`: **181 archivos locales**, de los cuales **172 tracked** y **9 untracked**.
- Migración de cierre añadida tras P0.6.1: `20261228120000_cerrar_escritura_directa_adjuntos.sql` (untracked).

| Migración | Versión | Git | Efecto principal | Dependencias locales relevantes |
|---|---|---|---|---|
| `20261223120000_agregar_nvidia_nim.sql` | `20261223120000` | Untracked | Claves/config de proveedor NVIDIA NIM y redefine `obtener_config_proveedores_ia` | **Ajeno a P0.8**; colisiona con la migración tracked de correo |
| `20261223120000_ticket_email_settings.sql` | `20261223120000` | Tracked (`fff03b4`) | Tabla `ticket_email_settings`, banderas y RLS admin | Base de `_shared/ticket-email-settings.ts`; remoto P0.6.1: aplicada como `20261223202120` (clase B) |
| `20261224000000_helpdesk_service_role_grants.sql` | `20261224000000` | Untracked | Grants mínimos de `service_role` en tablas Help Desk; valida `anon` sin privilegios | Requerida por Edge de adjuntos/webhook/IMAP; P0.6.1 la clasifica A |
| `20261224000001_reconciliar_backends_adjuntos.sql` | `20261224000001` | Untracked | Repara deriva: `storage_backend`/`external_url` en `ticket_attachments`/`invoice_files`, CHECKs, índices, `insert_invoice_file_metadata` 7 params | Columnas usadas por frontend/webhook/poller/Edge; P0.6.1 la clasifica A |
| `20261224004703_imap_recepcion_persistencia.sql` | `20261224004703` | Untracked | Tablas IMAP, `tickets.source_ref`, RPC `claim/complete/fail_inbound_message` y cadena IMAP | Requerida por `receive-ticket-email` (aunque ignora errores) y base de 05000/203004–203006 |
| `20261224005000_inbound_attachment_receipts.sql` | `20261224005000` | Untracked | `inbound_attachment_receipts`, índice único en `ticket_attachments(ticket_id,file_path)`, redefinición de `complete_inbound_message`, `diagnose_inbound_attachment_storage` | **Depende de 04703**; usada por `poll-imap-tickets` |
| `20261224203004_imap_cutover_authorizations.sql` | `20261224203004` | Untracked | Tabla de autorizaciones de corte UI/UIDVALIDITY, eventos y RPC de autorización/corte | **Depende de 04703** |
| `20261224203005_imap_cutover_p01_correcciones.sql` | `20261224203005` | Untracked | Endurecimiento P0.1 del corte: token solo hash, transacción, revoca `authenticated` de cursor/run log | **Depende de 04703 + 203004** |
| `20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql` | `20261224203006` | Untracked | Reintento idempotente, destinatarios en `ticket_history`, revoca `anon` de 5 tablas Help Desk | **Depende de 04703 + 20261224000000 + 20261209153052** |
| `20261228120000_cerrar_escritura_directa_adjuntos.sql` | `20261228120000` | Untracked | Cierra `INSERT` directo en `storage.objects` y `ticket_attachments`; CHECK `chk_ticket_attachments_file_path`; `file_size_limit = 20971520`; verifica `service_role INSERT` | Requiere R4 (grant `INSERT` a `service_role`) y la ruta Edge/frontend adaptada antes de aplicar; **no** depende de IMAP |

### 4.2 Colisión `20261223120000`

- Existen **dos archivos con la misma versión** `20261223120000`:
  - `20261223120000_ticket_email_settings.sql` — **tracked** en `HEAD` (commit `fff03b4`), SHA-256 `1b4c9cc...`; ya tiene equivalente remoto bajo versión `20261223202120` (clase B según P0.6.1).
  - `20261223120000_agregar_nvidia_nim.sql` — **untracked**, SHA-256 `7344e73...`, sin relación con correo/adjuntos/IMAP. No tiene historial Git.
- La clave de versión de `supabase_migrations.schema_migrations` es la versión (prefijo). Dos archivos con la misma versión son una **colisión de orden y registro**: el CLI puede abortar, omitir una o registrar solo una versión.
- **Decisión de auditoría:** no tocar ninguno. La migración de NVIDIA debe **excluirse del bloque P0.8** y, si se requiere, renumerarse en un cambio separado autorizado con su propia validación. No se confirmó que NVIDIA dependa de ningún objeto P0.8.

### 4.3 Estado de migraciones: definición local vs registro remoto vs objeto en producción

| Clasificación | Pedida para el dictamen | Evidencia disponible |
|---|---|---|
| Migraciones base tracked (incluida `ticket_email_settings`) | Registro local en Git; remoto según P0.6.1 | 172 archivos tracked en `HEAD`; P0.6.1: la mayoría A/B, algunas C/D por deriva histórica |
| R4 `...24000000` y R5 `...24000001` | Locales untracked; P0.6.1: A remota | Única evidencia de lectura P0.6.1; no verificable ahora |
| IMAP `04703`, `05000`, `203004`–`203006` | Locales untracked; **no aplicadas** según P0.6.1; **aplicadas** según ejecución controlada §7 | Conflicto documental no resoluble sin consulta remota; tratar como **pendientes/no verificadas** |
| Cierre `...28120000` | Local untracked; sin registro remoto en ninguna evidencia | No aplicada; no se ejecutó ni se consultó remoto |
| NVIDIA `...23120000_agregar_nvidia_nim` | Local untracked; colisión de versión | Excluir/renumerar; no aplicar en P0.8 |

### 4.4 `supabase/config.toml`

- Idéntico a `origin/main` (`git diff origin/main -- supabase/config.toml` vacío); SHA-256 `cef39e1d...`.
- Contiene `[functions.receive-ticket-email] verify_jwt = false` y `[functions.imap-connectivity-test] verify_jwt = true`.
- **No contiene** `[functions.upload-ticket-attachment]` ni `[functions.poll-imap-tickets]`.
- `tests/uploadTicketAttachment.test.ts` exige explícitamente `[functions.upload-ticket-attachment] verify_jwt = true` (falla actualmente en el test). La función `upload-ticket-attachment` además rechaza `anon`/`service_role` en su lógica, por lo que la entrada explícita es parte del contrato de configuración y no fue modificada en esta fase.
- Para `poll-imap-tickets` debe definirse la decisión de `verify_jwt`/autenticación del cron antes de cualquier despliegue; hoy no está declarada y la función no se despliega ni se activa en P0.8.
- Historial: `supabase/config.toml` no fue tocado; `stash@{0}` contiene una versión antigua que elimina `[functions.imap-connectivity-test]`, regresiva y no aplicable.

---

## 5. Arquitectura de adjuntos — matriz de rutas

| # | Ruta / archivo | Estado | Validación de contenido | Escritura Storage/Cloudinary | Escritura `ticket_attachments` | ¿Cumple cierre `20261228120000`? |
|---|---|---|---|---|---|---|
| 1 | Web Help Desk: `src/services/ticketAttachmentService.ts::addAttachment` (tracked) | **Activa en `HEAD`** | Solo cliente: MIME en lista local + 20 MB; **sin firma ni extensión** | Navegador → `storage.from("ticket-attachments").upload(...)` (`tickets/<id>/<timestamp>-<name>`) | Insert directo con sesión `authenticated` + `storage_backend`/`external_url` | **NO**: usa escritura directa que la migración bloquea; además su contrato de pruebas espera la Edge Function y no la invoca |
| 2 | Web Cloudinary: `ticketAttachmentService.ts::addAttachmentCloudinary` (tracked) | Activa si `VITE_CLOUDINARY_ENABLED=true` y cloud name presente | Solo cliente (MIME/tamaño); **sin firma de contenido** | Navegador → `get-cloudinary-signature` → `POST api.cloudinary.com/.../auto/upload` directo | Insert directo en `ticket_attachments` | **NO**: la migración bloquea el insert de metadata pero **no** la firma ni la subida a Cloudinary; deja posible asset huérfano y no aplica política compartida |
| 3 | `src/utils/fileUpload.ts` (tracked) / `get-cloudinary-signature` (tracked) | Activa para facturas/avatares/imágenes | Facturas: solo MIME cliente + 10 MB; **sin firma** de contenido | Subida directa a Cloudinary con firma del Edge (carpetas `itsm-invoices/*` e `itsm-images/*`) o Storage directo para otros buckets | No aplica a `ticket_attachments` en facturas; pero comparte `get-cloudinary-signature` con adjuntos de ticket | Fuera del alcance del cierre de ticket, pero `get-cloudinary-signature` sigue siendo una vía directa a Cloudinary sin política de contenido para `tickets/` |
| 4 | Nueva Edge `upload-ticket-attachment/index.ts` + `_shared/attachment-upload.ts` (untracked) | **No desplegada, no invocada por frontend tracked** | Servidor: `autorizarLlamada` (solo `authenticated` con `getUser`) → `portal_can_view_ticket` con JWT del usuario → ticket existe → `validateAttachmentBytes(WEB_ATTACHMENT_POLICY)` (MIME/extensión/20 MB/firma) → ruta servidor UUID `tickets/<id>/<uuid>-<name>` | `service_role` upload `upsert:false` a bucket; o `uploadToCloudinary` si backend `cloudinary` | `service_role` insert; compensa borrando objeto si falla metadata; registra historial | **SÍ en diseño**; pero depende de R4/R5, de `attachment-policy.ts` en Git y de que el frontend la invoque; falta configuración `verify_jwt` y su prueba de contrato falla por configuración/frontend |
| 5 | Portal de Soporte: `create-portal-ticket/index.ts` (tracked) | **Activa en `HEAD`** | Local: lista `ALLOWED_MIME` y 20 MB sobre `f.type` del multipart; **no usa la política compartida** ni firma de contenido ni extensión | `admin` (`service_role`) → `storage.from("ticket-attachments").upload(...)` (`tickets/<id>/<timestamp>-<name>`) | `admin.from("ticket_attachments").insert(...)` (`service_role`) | **NO cumple política compartida** (el test exige `validateAttachmentFile` y falla). Sigue funcionando tras la migración porque usa `service_role`, que omite RLS; por tanto la migración no cierra esta validación débil |
| 6 | Webhook Resend: `receive-ticket-email/index.ts` (tracked) | Activa en `HEAD` | Compartida: `validateAttachmentBytes(INBOUND_MAIL_ATTACHMENT_POLICY)` (10 MB, MIME/extensión/firma); omite adjunto bloqueado y conserva ticket | `service_role` → Cloudinary preferido (`uploadToCloudinary`) o Storage fallback (`upsert:false`) ruta `tickets/<id>/<uuid>-<name>` | `service_role` insert con `storage_backend`/`external_url`; historial | **Sí** respecto de validación; pero `complete_inbound_message` ocurre antes de adjuntos y sin receipts; no usa `inbound_attachment_receipts`; `slim-html` inserta imágenes inline Cloudinary sin política compartida |
| 7 | Inline HTML: `_shared/slim-html.ts` (tracked) | Activa si Cloudinary configurado | Solo tope 20 MB por data URI; **no** `validateAttachmentBytes` ni lista MIME/extensiones | `uploadToCloudinary` desde el webhook/backfill | `service_role` insert (`storage_backend: cloudinary`, `file_name: inline-N`) | No validado por la política de adjuntos; ruta de imágenes inline de correo, revisar en fase siguiente |
| 8 | IMAP: `poll-imap-tickets/index.ts` + `_shared/imap-mime.ts` (untracked) | Código inerte; no desplegado ni Cron | `parseImapEmail` valida con `INBOUND_MAIL_ATTACHMENT_POLICY`; si hay bloqueados rechaza el mensaje completo antes de `process_imap_message` (regla F5-13) | `service_role` → Storage `upload(path, bytes, {upsert:true})` ruta determinista `tickets/<id>/inbound-<hash32>-<name>` | `service_role` insert; receipts `pending→uploaded→metadata_saved/error`; historial | **Sí** en diseño; depende de tablas/RPC untracked y de R4/R5. No usa Cloudinary |
| 9 | Lectura / borrado: `fetchTicketAttachments`, `ticketCrudService.deleteTicket` | Tracked | No aplica | Lectura Storage/Cloudinary por RLS/URL firmada; borrado no elimina objetos | `fetch` directo; `deleteTicket` borra filas | Observación heredada: `deleteTicket` deja objetos huérfanos en Storage (R-4 de doc previo) |

### 5.1 Qué cierra exactamente `20261228120000_cerrar_escritura_directa_adjuntos.sql`

1. Elimina la política `INSERT` en `storage.objects` `"Portal: staff y cliente suben adjuntos a sus tickets"` y la histórica `"Authenticated users can upload ticket attachments"`; verifica que no quede ninguna política `INSERT/UPDATE/ALL` que aplique a `authenticated`/`public`/`anon` sobre el bucket.
2. Añade `chk_ticket_attachments_file_path`: rechaza nulo, `..` como segmento, `/` inicial, `//` y longitud fuera de 1..512. **No exige** el prefijo `tickets/<uuid>/` ni un UUID: un `file_path` como `x` pasaría el CHECK; la seguridad de la clave depende de que el servidor construya la ruta.
3. Fija `storage.buckets.file_size_limit = 20971520` solo si es nulo o mayor a 20 MB (no baja un límite menor preexistente).
4. Elimina la política `INSERT` de `public.ticket_attachments` `"Portal: staff y cliente suben adjuntos a sus tickets"`; mantiene `SELECT` y `DELETE` de administración.
5. Verifica en bloque `DO`: 0 políticas de escritura para roles normales, bucket privado, política `SELECT` presente, CHECK presente y `service_role` conserva `INSERT` en `ticket_attachments` (si no, aborta).
6. **No** modifica: `get-cloudinary-signature`, el frontend tracked, `create-portal-ticket`, `slim-html`, `receive-ticket-email`, `poll-imap-tickets`, `upload-ticket-attachment`, `config.toml`, ni políticas `SELECT`/`UPDATE`/`DELETE`.

### 5.2 Riesgos de aplicar el cierre antes de tiempo

- **Rotura inmediata de la carga web:** `ticketAttachmentService.addAttachment` (tracked) será rechazado al subir a Storage y al insertar en `ticket_attachments`. La ruta Cloudinary fallará al insertar metadata (aunque la subida a Cloudinary ocurra antes), dejando assets huérfanos.
- **Falsa sensación de cierre:** `create-portal-ticket` y `slim-html` usan `service_role` y siguen insertando sin la política compartida; `get-cloudinary-signature` sigue permitiendo subida directa a Cloudinary sin validar contenido. El bypass de validación de adjuntos no queda cerrado en todas las rutas.
- **El test de contrato del frontend no pasa** (`tests/ticketAttachmentService.test.ts` 19 fallos; `tests/uploadTicketAttachment.test.ts` 6 fallos; `tests/cloudinaryUpload.test.ts` 1 fallo). Aplicar la migración con estas suites en rojo contradice el orden obligatorio documentado en `docs/imap-cierre-bypass-adjuntos-p08.md` §6.
- **Reversión reabre el bypass:** la propia migración documenta que recrear la política `INSERT` de `storage.objects` reabre la escritura directa; es solo una medida de emergencia.
- **Posible fallo de la migración:** si existen `ticket_attachments.file_path` no canónicos (nulos, `..`, `//`, `>512`), el bloque `DO` lanza excepción antes de aplicar el CHECK; si faltan grants de `service_role` (R4 no aplicada), falla la verificación final; si hay duplicados `(ticket_id, file_path)`, falla `20261224005000` antes. Deben preverificarse en la ventana autorizada.

---

## 6. Reproducibilidad desde un clon limpio

Se verificó estáticamente contra `HEAD` (`017e1e8`) y `origin/main` (`4aed3a8`), sin ejecutar clon ni instalar dependencias:

| Falta en `HEAD` / clon limpio | Consecuencia |
|---|---|
| `supabase/functions/_shared/attachment-policy.ts` (solo en índice `A`) | **`receive-ticket-email/index.ts` de `HEAD` importa ese módulo (L13) y falla al resolverlo**; no se puede empaquetar/desplegar la función desde Git. Es un bloqueo crítico aunque el archivo esté «staged» localmente |
| 9 migraciones untracked | Un entorno reconstruido desde `HEAD` no crea `inbound_message_claims`, `inbound_attachment_receipts`, tablas IMAP, RPC `claim/complete/fail_inbound_message`, columnas R5 ni el cierre de Storage; además la colisión NVIDIA no está resuelta |
| 6 módulos `_shared` untracked (`attachment-upload`, `imap-client`, `imap-cutover`, `imap-limits`, `imap-mime`, `inbound-attachment-receipts`) y 2 Edge Functions untracked (`poll-imap-tickets`, `upload-ticket-attachment`) | Las funciones no existen en un clon; las rutas de adjuntos/IMAP no son reproducibles ni desplegables |
| `src/services/attachmentPolicy.ts` untracked (no importado por código tracked) | La fachada frontend planeada no está en Git; el servicio tracked no la usa |
| 14 pruebas untracked (9 TS + 5 SQL), 23 scripts, 39+ docs, `deno.lock`, `local_versions.txt` | Las validaciones ejecutadas aquí no son reproducibles desde el repositorio; `deno.lock` no está versionado |
| `supabase/config.toml` sin `[functions.upload-ticket-attachment]` ni `[functions.poll-imap-tickets]` | Aunque se versionaran las funciones, la configuración de despliegue no está declarada; la prueba exige `verify_jwt = true` para `upload-ticket-attachment` |

**Verificación de dependencias relativas:** todas las importaciones relativas de los archivos untracked resuelven a archivos existentes en el worktree actual (`attachment-policy.ts`, `edge-auth.ts`, `cloudinary-upload.ts`, `imap-*`, `inbound-attachment-receipts.ts`). El único import roto en `HEAD` es el archivo tracked `receive-ticket-email/index.ts` → `_shared/attachment-policy.ts` ausente de Git.

**Conclusión:** el worktree local es autocontenido **solo si se conservan los archivos untracked y el índice**; `HEAD` no lo es. No es un entregable reproducible desde un clon limpio. Deno no está instalado en este entorno, por lo que no se pudo comprobar el empaquetado real de las Edge Functions.

---

## 7. Validaciones locales ejecutadas

Todas las pruebas se ejecutaron en el worktree local, sin credenciales productivas y sin instalar dependencias.

| Validación / comando | Resultado real | Limitación / observación |
|---|---|---|
| `npx vitest run tests/attachmentPolicyParity.test.ts` | **PASS — 31/31** (1 archivo) | Archivo untracked |
| `npx vitest run tests/inboundAttachmentReceipts.test.ts` | **PASS — 3/3** | Prueba helpers de receipts; no prueba SQL real |
| `npx vitest run tests/resendWebhook.test.ts` | **PASS — 2/2** | Confirma H-01 local |
| `npx vitest run tests/imapMime.test.ts` | **PASS — 4/4** | Parser MIME |
| `npx vitest run tests/imapMimeBoundaryCase.test.ts` | **PASS — 3/3** | Casos límite MIME |
| `npx vitest run tests/imap-cutover-authorization.test.ts` | **PASS — 43/43** | Lógica TS de autorización de corte |
| `npx vitest run tests/uploadTicketAttachment.test.ts` | **FAIL — 6 fallos / 30 PASS** | Fallan: `verify_jwt = true` en `config.toml`; frontend tracked no invoca `functions.invoke("upload-ticket-attachment")`, no usa `validateAttachmentFile`/`mensajeDelServidor` y sigue subiendo directo; `create-portal-ticket` no usa `validateAttachmentFile` |
| `npx vitest run tests/ticketAttachmentService.test.ts` | **FAIL — 19 fallos / 9 PASS** | `ticketAttachmentService` tracked aún es la versión de subida directa; no rechaza ejecutables renombrados/dobles extensiones/firmas ni Cloudinary antes de invocar Edge |
| `npx vitest run tests/cloudinaryUpload.test.ts` | **FAIL — 1 fallo / 1 PASS** | Espera que `uploadToCloudinary` acepte un 6.º parámetro de `public_id` determinista y envíe `public_id` + `overwrite=false`; la implementación actual tiene 5 parámetros y no los envía |
| `bash scripts/test-adjuntos-aislado.sh` | **PASS — exit 0** | PostgreSQL 16 en contenedor efímero sin puertos publicados: reproduce bypass, aplica `20261228120000` real y pasa A1–A11. No toca Supabase remoto |
| `bash scripts/test-imap-cutover-isolated.sh` | **PASS — exit 0** | PostgreSQL 16 efímero: aplica `04703`, `203004` y `203005` y pasa E1–E10 y purga. No incluye `05000` ni `203006` |
| `npx tsc -p tsconfig.app.json --noEmit` | **FAIL — exit 2, 127 errores preexistentes** | Errores en `src/services/transferService.ts`, `transferStatsService.ts`, `ContactsManagement.tsx` y otros ajenos; ninguno atribuido a los archivos de adjuntos/auditoría. No es un PASS de typecheck |
| `deno --version` / `deno check` | **NO EJECUTADO** | `deno` no está instalado en el entorno; no se declara PASS |
| `git diff --stat HEAD -- resend-webhook.ts receive-ticket-email/index.ts` | **PASS — vacío** | H-01 intacto |
| `git diff --cached --name-status` | **PASS — solo `A supabase/functions/_shared/attachment-policy.ts`** | Índice preservado; ningún otro archivo agregado |
| `supabase db push --dry-run` / consultas remotas | **NO EJECUTADO** | Prohibido por la fase; no se usó ningún project ref distinto de `rpcivoqkuwwkyfmqprcz` |

No se declara PASS de las pruebas no ejecutadas ni de las suites en rojo.

---

## 8. Riesgos y bloqueos priorizados

| Prioridad | Riesgo / bloqueo | Evidencia | Efecto si se ignora |
|---|---|---|---|
| **P0** | `HEAD` importa `_shared/attachment-policy.ts` ausente en Git | `git cat-file` no existe en `HEAD` ni `origin/main`; import en L13 | Deploy/build de `receive-ticket-email` falla en clon limpio |
| **P0** | `20261228120000` antes que función + frontend | `ticketAttachmentService` tracked sube directo; migración borra `INSERT` en Storage y `ticket_attachments` | Carga web/portal de adjuntos deja de funcionar; usuarios sin carga |
| **P0** | Estado remoto no verificado / contradictorio | P0.6.1 ausente vs ejecución controlada §7 aplicada | `db push` puede duplicar, fallar por colisión o asumir objetos que no existen |
| **P0** | Colisión `20261223120000` | Dos archivos misma versión; NVIDIA ajeno a P0.8 | `db push` falla u omite migración; historial inconsistente |
| **P1** | `receive-ticket-email` ignora errores/resultados de RPC; completa antes de adjuntos; rama hilada sin `complete`; sin `fail` | Lectura de L719–740, L980/L1003, L1211–1216; contraste con `poll-imap-tickets` L803+ | Duplicados tras stale, claims atascados o marcados procesados con adjuntos fallidos |
| **P1** | Rutas que no usan política compartida: portal (`create-portal-ticket`), Cloudinary frontend (`get-cloudinary-signature`), `slim-html` | Código tracked y tests fallidos | Bypass de validación de contenido persiste aunque se aplique el cierre de Storage |
| **P1** | `config.toml` sin entradas para funciones nuevas | `grep [functions.*]`; test falla | Despliegue con `verify_jwt` no declarado/contrato incumplido |
| **P1** | Dependencias untracked de RPC/IMAP/receipts | 9 migraciones y módulos untracked | No hay reproducibilidad ni despliegue íntegro desde Git |
| **P2** | Pruebas de contrato en rojo y Deno no ejecutado | Resultados §7 | No se puede afirmar que la integración web/Edge esté cerrada |
| **P2** | `chk_ticket_attachments_file_path` no exige prefijo `tickets/<uuid>/`; `deleteTicket` no borra objetos | Lectura de migración 20261228120000 y `ticketCrudService` | Defensa en profundidad parcial; huérfanos preexistentes |

---

## 9. Orden de integración recomendado (solo propuesta; NO ejecutado)

1. **Autorización y preservación:** mantener intacto H-01 y el índice actual; obtener autorización explícita para una fase de integración con rama/worktree temporal. No usar stashes ni el segundo worktree.
2. **Versionar el manifiesto mínimo P0.8** (sin mezclar NVIDIA):
   - `supabase/functions/_shared/attachment-policy.ts` (ya en índice) y decidir el resto de archivos funcionales de adjuntos/IMAP;
   - migraciones `20261224000000`, `20261224000001`, `20261224004703`, `20261224005000`, `20261224203004`–`203006` y `20261228120000`;
   - `src/services/attachmentPolicy.ts`, `_shared/attachment-upload.ts`, Edge Functions, pruebas TS/SQL y scripts de laboratorio revisados.
   Con ello un clon limpio debe compilar `receive-ticket-email` y reproducir las pruebas.
3. **Resolver la colisión `20261223120000`:** conservar `ticket_email_settings.sql` (tracked); excluir `agregar_nvidia_nim.sql` de P0.8 y, si procede, renumerarlo en un cambio separado con verificación propia. No modificar migraciones en esta fase.
4. **Actualizar la configuración de funciones** (en la fase de integración, no aquí): declarar explícitamente `[functions.upload-ticket-attachment] verify_jwt = true`; definir la política de autenticación de `poll-imap-tickets` si se va a desplegar en modo frío.
5. **Ventana de verificación remota autorizada:** con acceso de solo lectura al proyecto `rpcivoqkuwwkyfmqprcz`, ejecutar el Anexo A actualizado: `schema_migrations`, existencia de tablas/RPC/índices, `ticket_attachments.file_path` no canónicos/duplicados, `service_role` grants, secretos solo por presencia (sin valores). Resolver documentalmente la contradicción P0.6.1 vs `imap-ejecucion-controlada-p08.md` §7. Después, `supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz` y revisión de la salida.
6. **Bloque DB base:** aplicar (si están ausentes) R4 → R5 → `04703` → `05000`; verificar después con consultas de solo lectura. La cadena IMAP `203004` → `203005` → `203006` va en fase IMAP separada, en modo frío, sin activar Cron.
7. **Ruta web de adjuntos:** adaptar `ticketAttachmentService` para invocar `upload-ticket-attachment` (contrato de `tests/ticketAttachmentService.test.ts`), con validación de cliente como defensa en profundidad; corregir `create-portal-ticket` para usar la política compartida en servidor; decidir y cerrar la ruta Cloudinary directa (`get-cloudinary-signature`/`addAttachmentCloudinary`) y revisar `slim-html`; desplegar la Edge Function y verificar `verify_jwt = true`; pasar `tests/uploadTicketAttachment.test.ts`, `tests/ticketAttachmentService.test.ts`, `tests/cloudinaryUpload.test.ts` y paridad.
8. **Aplicar `20261228120000`** solo cuando el paso 7 esté desplegado y verificado, con preverificación de `file_path`, grants R4 y escenarios de producción §7 de `docs/imap-cierre-bypass-adjuntos-p08.md`. Mantener reversión de emergencia documentada, sabiendo que reabre el bypass.
9. **Cierre IMAP:** mantener `poll-imap-tickets` inactivo, sin Cron, sin buzón real; cualquier activación requiere expediente y autorización separada. No ejecutar `scripts/activar-cron-imap.sql`.
10. **Reproducibilidad final:** validar desde clon limpio: `deno check` (con Deno instalado), `vitest`, pruebas SQL aisladas, `npx tsc -p tsconfig.app.json --noEmit` (los 127 errores preexistentes deben tratarse aparte), revisión de `git status` sin dependencias untracked fuera de alcance y despliegue en entorno no productivo antes de tocar `rpcivoqkuwwkyfmqprcz`.

---

## 10. Confirmación de cierre de fase

- **Sin cambios funcionales:** no se modificó `receive-ticket-email/index.ts`, `_shared/resend-webhook.ts`, `attachment-policy.ts`, `_shared/attachment-upload.ts`, `upload-ticket-attachment/index.ts`, `src/services/ticketAttachmentService.ts`, `src/services/attachmentPolicy.ts`, `config.toml` ni ninguna migración.
- **Sin operaciones Git destructivas ni de integración:** no commit, no push, no stash, no reset/clean, no merge/rebase/cherry-pick.
- **Índice preservado:** únicamente `A  supabase/functions/_shared/attachment-policy.ts`.
- **Documentación actualizada:** este documento, `docs/plan-recuperacion-p08.md` (§12) y `docs/incidente-recuperacion-worktree-h01.md` (Fase 7.2), sin `git add`.
- **Detenerse aquí:** cualquier versión de archivos, migración, despliegue, cambio de configuración o activación requiere autorización explícita posterior.
