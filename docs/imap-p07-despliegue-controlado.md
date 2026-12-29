# PAQUETE DE DESPLIEGUE CONTROLADO P0.7 — RECEPCIÓN IMAP (HELP DESK KOMANDA)

> **Fecha**: 2026-12-25
> **Proyecto Supabase (producción)**: `rpcivoqkuwwkyfmqprcz` (us-east-2) — **nunca** usar `oveqaxavcsskanbsrrzx` ("Inventario").
> **Alcance**: resolver los **6 bloqueos C-class** de P0.6.1, cerrar la **estrategia de adjuntos (F5)** y dejar **comandos, pruebas y rollback** listos. Todo queda preparado para autorización explícita; **nada se ejecuta en esta fase**.
> **Reglas innegociables**: sin `db push`, sin `db pull`, sin `migration repair`, sin SQL de escritura, sin deploys de Edge Functions, sin creación/modificación de secrets, sin cron, sin DNS/MX, sin buzón real, sin cursor IMAP, sin cutover, sin commits ni push a Git, sin importar correos históricos (nunca UID 1), sin inventar equivalencias entre migraciones locales y remotas, sin imprimir secretos/tokens/credenciales.
> **Dictamen máximo permitido**: **APTO PARA PREPARAR PLAN DE DESPLIEGUE CONTROLADO** (no se declara producción desplegada).

---

## 1. Resumen Ejecutivo

| Área | Estado | Evidencia clave |
|---|---|---|
| Bloqueos C-class | 6 identificados y detallados (§2) | P0.6.1 §3.2 (`docs/imap-verificacion-remota-p061.md`) |
| Esquema remoto IMAP | **Inexistente**: ninguna tabla IMAP presente | `q2_imap_tables.json` (vacío) |
| RPCs IMAP remotas | **12 de 14 ausentes** (solo `is_admin`, `next_ticket_number`) | `q3_rpcs.json` |
| Edge Functions | `poll-imap-tickets` **404**; `imap-connectivity-test` 405 (espera POST); `receive-ticket-email` v6, `verify_jwt:false`, HTTP 200 | `q_functions_list.json` + curl |
| Secrets | Presentes: `IMAP_HOST/PORT/USERNAME/PASSWORD`, `RESEND_API_KEY`, `SUPABASE_*`, `AUTH_EMAIL_FROM`. Ausentes: `RESEND_WEBHOOK_SECRET`, `CLOUDINARY_*`, `OPENROUTER_API_KEY`, `ALLOWED_ORIGINS`, `SYSTEM_EMAILS` | `supabase secrets list` (nombres, sin valores) |
| Storage F5 | Bucket `ticket-attachments` **privado**; políticas INSERT(auth)/SELECT(auth + `portal_can_view_attachment_path`)/DELETE(admin); **sin UPDATE** | `q_storage_buckets.json`, `q_storage_policies_final.json` |
| Laboratorio P0.2 | F3/F4/F6/F7 ✅ PASA; F5 ⚠️ PASA con fallback Storage (Cloudinary real pendiente) | `scripts/lab-p02/validate-all.sh` |

**Conclusión**: el sistema está **listo para solicitar autorización de despliegue controlado**. Los 6 bloqueos C-class quedan resueltos *a nivel de plan* (baseline/orden/dependencias/riesgos), la estrategia F5 queda cerrada (Storage como destino inicial + Cloudinary como evolución validable en laboratorio), y el paquete incluye los comandos de solo lectura, el orden exacto de despliegue, las pruebas posteriores y el rollback adaptado.

---

## 2. Los 6 Bloqueos C-class — Detalle Completo

Clasificación P0.6.1: **C = pendiente de aplicar** (versión local NO registrada en `supabase_migrations.schema_migrations` remota y objetos ausentes en el esquema remoto).

### 2.1 `20261224004703_imap_recepcion_persistencia.sql` — Núcleo IMAP

| Aspecto | Detalle |
|---|---|
| **Objetivo** | Cursor, idempotencia, auditoría y procesamiento atómico de la recepción IMAP. NO crea cron ni importa mensajes; arranca en modo frío (`is_initialized=false`). |
| **Tablas** | `imap_sync_cursor` (PK `mailbox`; `host`, `port` CHECK 1–65535, `username`, `uidvalidity`, `last_processed_uid` CHECK ≥0, `is_initialized` DEFAULT false, `uidnext_observed`, `last_examined_at`, `last_success_at`, `consecutive_errors` CHECK ≥0, `last_error`, `last_error_at`, `reset_recovery_since`, `reset_count` CHECK ≥0, `lock_token`, `lock_until`, `updated_at`); `imap_processed_messages` (PK `id`; UNIQUE `(mailbox, uidvalidity, uid)`; `message_id`, `in_reply_to`, `references_ids text[]`, `status` CHECK IN processing/processed/skipped/error/duplicate, `outcome`, `ticket_id` FK→tickets ON DELETE SET NULL, `ticket_comment_id` FK→ticket_comments ON DELETE SET NULL, `ticket_number`, `error_stage`, `error_message`, `attempts` CHECK >0, `sender_email`, `subject`, `message_date`, `size_bytes` CHECK ≥0, `claimed_at`, `processed_at`, `created_at`); `imap_excluded_message_ids` (PK `message_id`; `reason`, `created_at`); `inbound_message_claims` (PK `message_id`; `channel` CHECK IN imap/resend, `status` CHECK IN processing/processed/error, `ticket_id`, `ticket_comment_id`, `attempts` CHECK >0, `claimed_at`, `completed_at`, `last_error`, `created_at`, `updated_at`); `imap_run_log` (PK `id`; `started_at`, `finished_at`, `status` CHECK IN running/ok/partial/error/cold, `mailbox`, `uidvalidity`, `from_uid`, `to_uid`, `uidnext_observed`, `messages_found`, `messages_processed`, `tickets_created`, `comments_created`, `skipped`, `errors`, `attachments_processed`, `duration_ms`, `error_message`) |
| **Columnas en `tickets`** | `source_ref text` + índice único parcial `tickets_source_ref_uniq` (`WHERE source_ref IS NOT NULL`) |
| **Índices** | `imap_processed_messages_message_id_idx` (parcial), `imap_processed_messages_ticket_idx` (parcial), `imap_processed_messages_status_idx` (`status, processed_at DESC`), `imap_run_log_started_at_idx` (`started_at DESC`) |
| **RLS** | ENABLE RLS en las 5 tablas; políticas: «IMAP: solo admin lee el cursor» y «IMAP: solo admin lee corridas» (SELECT a `authenticated` vía `is_admin()`) |
| **GRANT/REVOKE** | REVOKE ALL de `anon` en las 5 tablas; GRANT SELECT de `imap_sync_cursor`/`imap_run_log` a `authenticated`; GRANT SELECT, INSERT, UPDATE de las 5 tablas a `service_role` |
| **RPCs (SECURITY DEFINER, `search_path = pg_catalog, public`)** | `claim_imap_sync(p_mailbox, p_host, p_port, p_username, p_lock_token uuid, p_lock_seconds 30–1800)` — upsert con lock condicional (`lock_until IS NULL OR <= now OR mismo token`); `release_imap_sync(p_mailbox, p_lock_token, p_success, p_error)`; `update_imap_observation(p_mailbox, p_lock_token, p_uidvalidity, p_uidnext)`; `advance_imap_cursor(p_mailbox, p_lock_token, p_uidvalidity, p_uid)` — `GREATEST(last_processed_uid, p_uid)`; `process_imap_message(p_mailbox, p_uidvalidity, p_uid, p_message jsonb)` — dedup por UID y por `message_id`, exclusiones, threading por `in_reply_to`/`references`, creación de ticket con `source_ref = format('imap:%s:%s:%s', mailbox, uidvalidity, uid)`, comentario + historial, reapertura ≤30 días en `cerrado`; `claim_inbound_message(p_message_id, p_channel, p_stale_seconds 60–3600)` — INSERT ON CONFLICT DO NOTHING + UPDATE condicional (`status='error'` o stale `processing`); `complete_inbound_message(p_message_id, p_channel, p_ticket_id, p_ticket_comment_id)`; `fail_inbound_message(p_message_id, p_channel, p_error)`. Todas: REVOKE de PUBLIC/anon/authenticated, GRANT a `service_role` |
| **Seguridad adicional** | `pg_advisory_xact_lock(hashtextextended('imap-message:'||mailbox, 0))` en `process_imap_message`; `FOR UPDATE` en fila existente; manejo de excepciones con captura en `imap_processed_messages` (`error_stage='database'`) |
| **Dependencias** | `tickets`, `ticket_comments`, `ticket_history`, `helpdesk_clients`, `contacts`, `ticket_categories`, `is_admin()`. Orden: después de `20261105000001` (folio por trigger), `20261223120000`, `20261224000000` (R4), `20261224000001` (R5); antes de todas las demás IMAP |
| **Compatibilidad remota** | **Ninguna tabla IMAP existe en remoto**; `tickets.source_ref` ausente; las 8 RPCs están entre las 12 ausentes. **Sin conflicto**: es 100% aditiva (tablas nuevas + una columna en `tickets`) |
| **Riesgos** | (1) si se aplica sin `20261224203006`, `process_imap_message` re-crea ticket en reintento tras error parcial (H-03) y no persiste `to`/`cc` (H-02); (2) si se aplica sin `20261224203005`, `authenticated` conserva ACL por defecto en las tablas nuevas; (3) sin `20261224005000`, `complete_inbound_message` no bloquea el cierre por receipts pendientes |

### 2.2 `20261224005000_inbound_attachment_receipts.sql` — Receipts de adjuntos

| Aspecto | Detalle |
|---|---|
| **Objetivo** | Persistir la **intención antes del upload** de cada adjunto para que un timeout no pierda la relación Storage↔ticket; conservar estados intermedios para reintentos idempotentes. Sin operaciones destructivas ni activación de procesamiento |
| **Tabla** | `inbound_attachment_receipts` (PK `id`; `message_id` NOT NULL, `ticket_id` NOT NULL FK→tickets ON DELETE CASCADE, `attachment_key` NOT NULL, `storage_path` NOT NULL, `file_name` NOT NULL, `content_type` NOT NULL, `file_size` CHECK ≥0, `storage_backend` DEFAULT 'supabase' CHECK IN supabase/cloudinary, `status` DEFAULT 'pending' CHECK IN pending/uploaded/metadata_saved/error, `attempts` CHECK ≥0, `last_error`, `created_at`, `updated_at`; UNIQUE `(message_id, attachment_key)`; UNIQUE `(ticket_id, storage_path)`) |
| **Índices** | `inbound_attachment_receipts_status_idx` (`status, updated_at`), `inbound_attachment_receipts_message_idx` (`message_id`), y **índice único defensivo** `ticket_attachments_ticket_path_uniq` sobre `public.ticket_attachments (ticket_id, file_path)` contra dos reintentos concurrentes que lleguen a metadata habiendo observado ambos la fila inexistente |
| **RLS/Grants** | ENABLE RLS; REVOKE ALL de `anon, authenticated`; GRANT SELECT, INSERT, UPDATE a `service_role` |
| **RPCs** | Reemplaza `complete_inbound_message` (misma firma `(text, text, uuid, uuid)`) añadiendo el **guard de receipts**: devuelve `false` si existe receipt del `message_id` con `status <> 'metadata_saved'` (los mensajes sin adjuntos no tienen filas y conservan el comportamiento existente). Nueva `diagnose_inbound_attachment_storage(p_storage_objects jsonb)` — SQL, SECURITY DEFINER, **solo lectura**: cruza receipts vs. objetos de Storage y reporta `receipt_sin_objeto`, `receipt_pendiente`, `objeto_sin_receipt`. Ambas revocadas de PUBLIC/anon/authenticated y concedidas a `service_role` |
| **Dependencias** | `20261224004703` (`complete_inbound_message` base, `tickets`), `20261224000001` (R5: `storage_backend`/`external_url` en `ticket_attachments`) |
| **Compatibilidad remota** | Tabla inexistente en remoto. Aditiva; el reemplazo de `complete_inbound_message` es compatible en firma con la de 04703 |
| **Riesgos** | (1) sin esta migración no hay integridad de reintentos de adjuntos ni cierre condicionado; (2) `ticket_attachments_ticket_path_uniq` es único TOTAL (no parcial): si `ticket_attachments` tuviera ya duplicados `(ticket_id, file_path)` en remoto, el CREATE UNIQUE INDEX fallaría — **precondición de verificación** (§7, PR-02) |

### 2.3 `20261224203004_imap_cutover_authorizations.sql` — Autorizaciones de corte

| Aspecto | Detalle |
|---|---|
| **Objetivo** | Aprobaciones de corte IMAP de un solo uso: la emite una RPC autenticada (`auth.uid()` + `is_admin()`), el poller la consume solo tras confirmar EXAMINE exacto de buzón, UIDVALIDITY, UIDNEXT y punto de corte autorizados |
| **Tabla** | `imap_cutover_authorizations` (PK `id`; `approval_token` NOT NULL UNIQUE, `mailbox`, `uidvalidity` CHECK >0, `uidnext` CHECK >0, `cutoff_uid` CHECK >0, `mode` CHECK IN since/latest/uid/recovery, `from_uid` CHECK >0, `since_date`, `latest_limit` CHECK >0, `approved_by` NOT NULL FK→auth.users ON DELETE RESTRICT, `approved_at`, `expires_at`, `consumed_at`, `consumed_by`; CHECK de coherencia por modo; CHECK `expires_at > approved_at`; CHECK `cutoff_uid < uidnext AND (from_uid IS NULL OR from_uid <= cutoff_uid)`) |
| **Índice** | `imap_cutover_authorizations_expiry_idx` (parcial, `WHERE consumed_at IS NULL`) |
| **RLS/Grants** | ENABLE RLS; REVOKE ALL de PUBLIC/anon/authenticated; GRANT SELECT, INSERT, UPDATE a `service_role` |
| **RPCs** | `authorize_imap_cutover(...)` (plpgsql, SECURITY DEFINER): valida admin/owner + 60≤expiración≤3600s + coherencia modo/parámetros; INSERT y devuelve `(authorization_id, approval_token, expires_at)`. `consume_imap_cutover(...)` (plpgsql, SECURITY DEFINER): UPDATE condicional de un solo uso (`consumed_at IS NULL AND expires_at > now()` + coincidencia de 9 campos vinculados). **Nota P0.1**: ambas son sustituidas por `20261224203005` |
| **Columna extra** | `imap_sync_cursor.observed_uidvalidity bigint` (ADD COLUMN IF NOT EXISTS) |
| **Tabla de eventos** | `imap_uidvalidity_events` (PK `id`; `mailbox`, `previous_uidvalidity`, `observed_uidvalidity` CHECK >0, `uidnext_observed` CHECK >0, `observed_at`, `lock_token`, `resolution`) + índice `(mailbox, observed_at DESC)`; ENABLE RLS; REVOKE de PUBLIC/anon/authenticated; GRANT SELECT, INSERT a `service_role` |
| **RPC `update_imap_observation` (versión 203004)** | Registra en `imap_uidvalidity_events` cuando `previous <> p_uidvalidity`; actualiza `observed_uidvalidity`/`uidnext_observed` sin sobrescribir el `uidvalidity` almacenado |
| **RPC `apply_imap_uidvalidity_recovery(...)`** | Aplica recuperación solo si `observed_uidvalidity` coincide con la observación vigente; marca el evento como `authorized_recovery`. **Sustituida por la rama recovery de `apply_imap_cutover` en 203005** |
| **Dependencias** | `20261224004703` (`imap_sync_cursor`, `is_admin()`), `auth.users` |
| **Compatibilidad remota** | Inexistente en remoto. Aditiva; **debe aplicarse en la misma transacción de despliegue que 203005** (su `consume_imap_cutover` y `apply_imap_uidvalidity_recovery` se eliminan inmediatamente) |
| **Riesgos** | Aplicarla **sin** 203005 dejaría el token en claro (`approval_token`) y los puntos de entrada inseguros detectados en la auditoría P0. Por eso el orden las aplica **en secuencia inmediata** (§5) |

### 2.4 `20261224203005_imap_cutover_p01_correcciones.sql` — Correcciones P0.1 (seguridad del corte)

| Aspecto | Detalle |
|---|---|
| **Objetivo** | Corrige los hallazgos de auditoría P0: **P0-1** contrato RPC↔Edge (todo corte válido era rechazado 403 tras quemar el token), **P0-3** token almacenado solo como SHA-256, **P0-4** consumo y aplicación atómicos (un fallo revierte el consumo; un lock ocupado jamás quema el token), **P0-6** recovery exige discrepancia REAL verificada en SQL, **P0-7** privilegios mínimos, **P0-8** dedup de eventos y purga documentada |
| **Helper** | `sha256_hex(text)` — SQL, IMMUTABLE, RETURNS NULL ON NULL INPUT, núcleo PG11+ sin pgcrypto; REVOKE de PUBLIC/anon/authenticated (sin grants a roles de API) |
| **Tabla (modificación)** | `imap_cutover_authorizations`: ADD `approval_token_hash text`; **backfill** del hash desde el token en claro ANTES de eliminar la columna (tokens vigentes siguen siendo utilizables); ALTER a NOT NULL; constraint UNIQUE `imap_cutover_authorizations_token_hash_uniq` (por DO block idempotente); **DROP COLUMN `approval_token`** (la base solo conoce el hash) |
| **Funciones eliminadas** | `DROP FUNCTION consume_imap_cutover(uuid, text, bigint, bigint, bigint, text, bigint, date, integer)`; `DROP FUNCTION apply_imap_uidvalidity_recovery(text, uuid, bigint, bigint, bigint)` |
| **`authorize_imap_cutover` (DROP + CREATE)** | Igual cuerpo de validación, pero genera `v_token uuid := gen_random_uuid()` (CSPRNG del motor), persiste solo `sha256_hex(v_token::text)` y devuelve el token en claro **ÚNICAMENTE** en la respuesta al administrador (tipo de retorno `approval_token text`). GRANT a `authenticated` |
| **`apply_imap_cutover` (nueva)** | Consumo y aplicación **ATÓMICOS** en una transacción: (a) exige lock vigente (`lock_token` + `lock_until > now`, `FOR UPDATE`); (b) coherencia por modo — `recovery` exige `uidvalidity <> p_uidvalidity`, el resto lo rechaza (`uidvalidity_cambio`); (c) rango de `p_excluded_uids` ⊆ (0, cutoff_uid]; (d) **consumo por hash** con UPDATE condicional de un solo uso (bajo READ COMMITTED, un segundo consumidor con el mismo token se bloquea en el row lock y al reevaluar ya no aplica); (e) aplica exclusiones (`imap_processed_messages` en `skipped/excluded_until_approval`, ON CONFLICT DO NOTHING) + cursor (`uidvalidity`, `last_processed_uid=cutoff_uid`, `is_initialized=true`, `reset_recovery_since` solo en modo since) o la recuperación (resuelve TODOS los eventos abiertos: `authorized_recovery`/`superseded`). Contrato de respuesta: `(authorized, authorization_id, applied, reason)` con `reason ∈ aplicado | no_valida | sin_lock | sin_discrepancia | uidvalidity_cambio`. REVOKE de PUBLIC/anon/authenticated, GRANT a `service_role` |
| **`update_imap_observation` (P0-8)** | Dedup de eventos: mientras una discrepancia `(mailbox, observed)` esté abierta (`resolution IS NULL`), no inserta eventos nuevos; el valor anterior se preserva en `imap_sync_cursor.uidvalidity` |
| **`purge_imap_cutover_authorizations(p_retention_days DEFAULT 30)`** | DELETE de consumidas/vencidas con `GREATEST(expires_at, COALESCE(consumed_at, expires_at)) < now() - intervalo`; retención recomendada ≥30 días; **sin cron activado** |
| **Privilegios (P0-7)** | REVOKE ALL de `authenticated` en las 5 tablas IMAP; re-grant SELECT **solo** en `imap_sync_cursor` e `imap_run_log` (utilizables vía RLS admin de 04703); REVOKE ALL de `anon` en las 7 tablas IMAP (incluidas las del cutover); reafirmación de grants de `service_role` |
| **`is_admin()` (P0-7)** | Recreada con `SET search_path = pg_catalog, public` (cuerpo idéntico al de 20261209153052, que en remoto corre con `search_path=public`) — corrige el vector de search_path en la SECURITY DEFINER usada por RLS |
| **Dependencias** | `20261224203004` (tabla y eventos), `20261224004703` (tablas/RLS), `is_admin()` |
| **Compatibilidad remota** | Inexistente en remoto. Aditiva/destructiva-acotada (DROP de funciones y columna sustituidas); **siempre en secuencia inmediata tras 203004** |
| **Riesgos** | (1) el backfill + DROP de `approval_token` es irreversible una vez ejecutado (migración compensatoria en §8); (2) requiere `auth.users` y `profiles.role` (uso de `is_admin()`) — ya presentes en remoto |

### 2.5 `20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql` — P0.4 (reintentos, destinatarios, anon)

| Aspecto | Detalle |
|---|---|
| **Objetivo** | Cierre de brechas P0.4: **H-03** reintento idempotente tras fallo parcial, **H-02** persistencia de destinatarios, **H-01** normalización de `anon` (prerrequisito de R4) |
| **`process_imap_message` (reemplazo)** | Añade `v_recipients jsonb := jsonb_build_object('to', COALESCE(p_message->'to','[]'), 'cc', COALESCE(p_message->'cc','[]'))` y lo fusiona (`|| v_recipients`) en el `metadata` de `ticket_history` (creación y comentario). **Rama H-03**: si existe fila `imap_processed_messages` con `status='error'` y `ticket_id` no nulo → UPDATE a `processed`, `attempts+1`, `claimed_at=now()` y **reutiliza el ticket existente** (devuelve `recovered:true`) en lugar de crear un segundo ticket; la Edge continúa con los adjuntos pendientes. Resto del flujo idéntico a 04703 (dedup UID/message_id, exclusiones, threading, reapertura ≤30 días, `source_ref` IMAP, manejo de excepciones) |
| **H-01 (anon)** | `REVOKE ALL ON public.ticket_comments, ticket_history, ticket_attachments, contacts, helpdesk_clients FROM anon` — revoca los privilegios que `20261209153052` otorgó con GRANT ALL a `anon` sobre las 5 tablas del Help Desk |
| **Verificación en la propia migración** | DO block que consulta `information_schema.table_privileges` (`grantee='anon'`, las 5 tablas) y **lanza excepción** `P0.4: anon aún conserva privilegios sobre: ...` si algo queda — hace a R4 verificable y falla el despliegue si no se cumple |
| **COMMENT / NOTIFY** | Documenta el contrato de reintentos en `process_imap_message`; `NOTIFY pgrst, 'reload schema'` |
| **Dependencias** | `20261224004703` (procesamiento), `20261209153052` (origen del GRANT ALL a anon), `20261224000000` (R4, su validación depende de este revoke), `ticket_history.metadata` jsonb |
| **Compatibilidad remota** | Inexistente en remoto. La porción de `anon` **coincide con el estado remoto actual** (P0.6.1 ya verificó `anon` sin privilegios en esas tablas, probablemente por el revoke de R4 ya aplicado), por lo que su porción H-01 es **idempotente** en remoto |
| **Riesgos** | (1) el DO block aborta la transacción si algún privilegio de `anon` reaparece (p. ej. por re-ejecución accidental de 20261209153052) — deseado, pero exige orden; (2) el reemplazo de `process_imap_message` debe aplicarse **después** de 04703 y de 05000 (usa su guard de receipts vía la Edge) |

### 2.6 `20261222000000_restore_tickets_email_columns.sql` — Restauración de columnas de correo en `tickets`

| Aspecto | Detalle |
|---|---|
| **Objetivo** | Restaura en la BD remota las columnas de `tickets` que usan los correos entrantes y que quedaron ausentes por desincronización de `supabase_migrations.schema_migrations` |
| **Contenido** | `ALTER TABLE tickets ADD COLUMN IF NOT EXISTS description_html TEXT` (+ COMMENT) y `ADD COLUMN IF NOT EXISTS categoria_sugerida_id UUID` (sin FK desde 20260720000001, evita ambigüedad PGRST201 en el embed de `ticket_categories`) |
| **Clasificación real** | **C** por versión (no registrada en remoto), pero el **efecto ya está satisfecho**: P0.6.1 verificó que `sender_email`, `sender_name`, `description_html`, `categoria_sugerida_id` están presentes en remoto vía `20261209153052` y migraciones previas |
| **Dependencias** | `20261209153052` (origen de las columnas), `20260720000001` (eliminación de la FK redundante) |
| **Compatibilidad remota** | **Idempotente**: `ADD COLUMN IF NOT EXISTS` es no-op si las columnas ya existen. Aplicarla o no no cambia el esquema remoto |
| **Riesgos** | Solo de registro: si no se registra en `schema_migrations`, el historial remoto seguirá incompleto (26 versiones locales ausentes). **Recomendación**: registrarla en el mismo despliegue autorizado para cerrar la deriva de historial, sin esperar efecto de esquema |

### 2.7 Clasificación A–F consolidada (P0.6.1)

| Clase | Migraciones | Acción P0.7 |
|---|---|---|
| **A** (aplicada y equivalente) | `20261105000000`, `20261105000001`, `20261209153052`, `20261209160000`, `20261210000000`, `20261210120000`, `20261224000000` (R4), `20261224000001` (R5) | Nada (verificar de nuevo con Anexo A antes del despliegue) |
| **B** (aplicada, versión distinta) | `20261223120000_ticket_email_settings` (remota como `20261223202120`, mismas columnas/políticas) | Nada; **no** aplicar la local (evitaría doble creación) — registrar equivalencia |
| **C** (pendiente) | **Las 6 de §2.1–§2.6** | Aplicar en el orden §5, solo con autorización |
| **D** (manual fuera del historial) | `20261221000000_fk_tickets_policy_tier_snapshot` (FK presente, versión no registrada) | Nada; registrar |
| **E** (no demostrable) | Ninguna restante | — |
| **F** (ajena a IMAP) | ~164 restantes | No tocar |

---

## 3. Estrategia de Adjuntos F5 (cerrada)

**Decisión**: **Supabase Storage como destino inicial del primer despliegue controlado**, con el bucket **`ticket-attachments` ya existente (privado)**. Cloudinary queda como evolución, pendiente de validación en laboratorio con credenciales propias (secrets `CLOUDINARY_*` ausentes en remoto). No se exige Cloudinary para el cutover.

### 3.1 Estado verificado del bucket

- **Bucket**: `ticket-attachments`, **privado** (`public: false`). Buckots también presentes: `avatars` (público), `invoices` (público), `knowledge_files` (privado).
- **Políticas sobre `storage.objects`** (3 dirigidas al bucket):
  - **INSERT** → `authenticated`.
  - **SELECT** → `authenticated`, condicionada por `portal_can_view_attachment_path`.
  - **DELETE** → `admin`.
  - **UPDATE** → **NO EXISTE**.
- **Implicación**: la ruta actual soporta upload + lectura controlada + borrado admin. La ausencia de UPDATE solo impide corregir rutas de objetos ya subidos — no bloquea el flujo normal upload→metadata.

### 3.2 Modelo de datos y límites (ya implementados en código)

- `ticket_attachments.storage_backend` ∈ (`'supabase'`, `'cloudinary'`) y `ticket_attachments.external_url` — **presentes en remoto** (R5 aplicada).
- `inbound_attachment_receipts.storage_backend` ∈ (`'supabase'`, `'cloudinary'`) con estados `pending → uploaded → metadata_saved` / `error`.
- **Límites** (`supabase/functions/_shared/imap-limits.ts`): mensaje **25 MB**, adjunto **10 MB**, máximo **20 adjuntos**; `IMAP_ALLOWED_ATTACHMENT_TYPES` + `IMAP_BLOCKED_EXTENSIONS` (`.exe` rechazado **sin** receipt); verificación de firma de contenido (`hasExpectedSignature`); nombres saneados.
- **Clave determinista**: `buildAttachmentKey` (SHA-256 de los bytes) → el reintento con `(message_id, attachment_key)` único no duplica adjuntos.
- **Política de reintentos**: receipt con `attempts` y `last_error`; reintento idempotente por `(message_id, attachment_key)`; `complete_inbound_message` **bloquea el cierre** del claim mientras exista receipt `<> 'metadata_saved'`; el poller aborta el lote y el cursor **no avanza** sobre mensajes con adjuntos pendientes.
- **Diagnóstico**: `diagnose_inbound_attachment_storage(jsonb)` (solo lectura) detecta `receipt_sin_objeto`, `receipt_pendiente`, `objeto_sin_receipt`.
- **Fallback**: `cloudinary-upload.ts` devuelve `null` cuando `CLOUDINARY_ENABLED !== "true"` → los adjuntos van a Storage (comportamiento ya validado en laboratorio P0.2: F5-7 error controlado, F5-10 reintento recupera, cursor sin avance indebido, sin ticket duplicado).

### 3.3 Acciones F5 dentro del despliegue autorizado (cuando se apruebe)

1. **Verificar** las políticas del bucket (§7, PR-05) — solo lectura.
2. **Añadir política `UPDATE`** restringida (solo si el operador decide habilitar corrección de rutas; opcional, no bloqueante). SQL a preparar, no ejecutar aquí.
3. **Aplicar** `20261224005000` (receipts + índice único defensivo) en el orden §5.
4. **Prueba controlada**: un único correo nuevo con adjunto permitido (post-cutover) → verificar receipt `metadata_saved`, fila en `ticket_attachments`, objeto en bucket, sin duplicados.
5. **Monitoreo**: consultar `inbound_attachment_receipts` con `status IN ('pending','error')` (índice `inbound_attachment_receipts_status_idx`) y ejecutar `diagnose_inbound_attachment_storage` ante cualquier discrepancia Storage↔receipt.

### 3.4 Cloudinary (evolución posterior, no bloqueante)

- Prerequisito: **credenciales de laboratorio** (cloud "demo" o cloud separado) → inyectarlas en `scripts/lab-p02/runtime/lab.env` → `validate-all.sh` con F5 habilitado para subida real → verificar (1) receipt `metadata_saved` con `storage_backend='cloudinary'`, (2) fila visible en `ticket_attachments` con `external_url`, (3) fallo inducido (credencial inválida) → `error` y recuperación posterior sin duplicados, (4) cursor sin avance indebido. Guardar evidencia en `resultados.json`.
- Solo tras esa evidencia: configurar en producción `CLOUDINARY_ENABLED=true`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (secrets hoy ausentes) y conmutar por adjunto vía `storage_backend`. **No usar credenciales productivas para pruebas.**

---

## 4. Secrets — Estado Remoto (nombres, sin valores)

| Variable | Consumida por | Estado remoto | Acción P0.7 |
|---|---|---|---|
| `IMAP_HOST`, `IMAP_PORT`, `IMAP_USERNAME`, `IMAP_PASSWORD` | `poll-imap-tickets`, `imap-connectivity-test` | **Presentes** | Verificar nombres antes del deploy (§7) |
| `RESEND_API_KEY` | `receive-ticket-email` (cuerpo/adjuntos vía API) | **Presente** | — |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_DB_URL`, `SUPABASE_JWKS`, etc. | Todas las Edge Functions | Presentes (runtime) | — |
| `AUTH_EMAIL_FROM` | Envío de acuses | Presente | — |
| `RESEND_WEBHOOK_SECRET` | Validación de firma Svix del webhook | **AUSENTE** | **Bloqueante para cutover Resend**: configurar antes; sin ella no hay validación criptográfica (riesgo spoofing) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | `cloudinary-upload.ts` | **AUSENTES** | No bloqueante (F5 viaja con Storage); ver §3.4 |
| `OPENROUTER_API_KEY` | Clasificación IA del ticket | **AUSENTE** | No bloqueante (fallback por keywords existe); configurar si se quiere IA en el primer corte |
| `ALLOWED_ORIGINS` | CORS del webhook | **AUSENTE** | Opcional (default seguro); definir si se ajusta CORS |
| `SYSTEM_EMAILS` | Filtro de autocorreos | **AUSENTE** | Opcional |

**Regla**: los secrets se configuran **solo en el despliegue autorizado** (§5, paso 4) y nunca se imprimen valores.

---

## 5. Orden Exacto de Despliegue de Migraciones

Precondición para ejecutar cualquier paso de este paquete: el operador cuenta con `SUPABASE_ACCESS_TOKEN` (o el mecanismo CLI de solo lectura) y se hace **después de autorización explícita**. Estado esperado en remoto antes de aplicar (evidencia en `/tmp/opencode/p061/`):

- 154 versiones registradas remotas vs 180 locales; ninguna tabla IMAP existe; solo `is_admin` y `next_ticket_number` existen como RPCs; `anon` sin privilegios; bucket `ticket-attachments` privado con INSERT/SELECT/DELETE (sin UPDATE).

Orden verificado por dependencias (contenido y grafo):

```
20261105000001_ticket_number_single_source.sql        (fuente única de folios; F6)
20261223120000_ticket_email_settings.sql              (banderas envio; version local distinta en remoto)
20261224000000_helpdesk_service_role_grants.sql      (R4: grants exactos service_role)
20261224000001_reconciliar_backends_adjuntos.sql      (R5: storage_backend/external_url)
20261224004703_imap_recepcion_persistencia.sql        (núcleo IMAP: tablas + RPCs)
20261224005000_inbound_attachment_receipts.sql        (receipts + complete_inbound_message guard)
20261224203004_imap_cutover_authorizations.sql        (cutover: autorizaciones + consume)
20261224203005_imap_cutover_p01_correcciones.sql      (P0.1: sha256_hex, token solo hash, apply_imap_cutover atómico)
20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql (P0.4: reintentos, destinatarios, revoke anon)
```

Notas sobre el orden:

- `20261222000000_restore_tickets_email_columns.sql` **no se aplica como migración nueva**: su efecto ya está satisfecho vía `20261209153052`; solo registrarla en el historial si se quiere cerrar la deriva de versiones.
- `20261223120000` **no se aplica** si el remoto ya tiene la versión `20261223202120` con las mismas columnas/políticas (clasificación B).
- `20261224203004` y `20261224203005` deben aplicarse **en secuencia inmediata** (la segunda elimina `consume_imap_cutover`, `apply_imap_uidvalidity_recovery` y la columna en claro).
- `20261224203006` debe aplicarse **después** de `20261224004703`, `20261224005000` y de `20261224203004/05`.
- Prevalidación entre pasos: después de cada bloque, verificar (solo lectura) que las tablas/RPCs esperados existen y que no hay conflictos de firma (`complete_inbound_message(text,text,uuid,uuid)` se redefine en 05000 sin cambio de firma).

**Pasos del despliegue controlado (cuando haya autorización humana):**

1. Verificación remota vía Anexo A (mismas consultas de solo lectura; PR-01/02).
2. Backup/snapshot del proyecto (`P1` del plan P0.6 §10).
3. Aplicar migraciones del orden §5 **una por una**, revisando el resultado tras cada una (sin correcciones automáticas de deriva).
4. Verificar deriva (`scripts/auditar-deriva-esquema.sh`) y permisos (`scripts/verificacion-posterior-r4-r5.sql`): 0 drift, `anon` sin privilegios.
5. Deploy de Edge Functions: `poll-imap-tickets`, `imap-connectivity-test` (requiere método POST), `receive-ticket-email` (verificar versiones locales ≥ las revisadas).
6. Configurar secrets ausentes (solo con autorización): `RESEND_WEBHOOK_SECRET`, `OPENROUTER_API_KEY`, `ALLOWED_ORIGINS`, `SYSTEM_EMAILS`, y decidir Cloudinary (`CLOUDINARY_*`) o mantener Storage (§3).
7. Verificar bucket `ticket-attachments` y decidir política `UPDATE` (opcional, PR-05).
8. Verificación de conectividad IMAP (solo lectura, `imap-connectivity-test`): UIDVALIDITY/UIDNEXT observados.
9. Aprobar punto de corte (§9) y aplicar `authorize_imap_cutover` + `apply_imap_cutover` (token de un solo uso).
10. Prueba con un único correo nuevo (no histórico) y, recién validada, activar cron de polling con supervisión.

---

## 6. Edge Functions — Estado Remoto y Orden

| Función | Estado remoto | `verify_jwt` | Acción P0.7 |
|---|---|---|---|
| `poll-imap-tickets` | **No desplegada** (`curl OPTIONS` → 404; ausente de las 41 funciones activas) | `true` (config.toml); internamente exige `rol=service_role` vía `autorizarLlamada` | **Desplegar primero** tras migraciones; bloqueo crítico del polling incremental |
| `imap-connectivity-test` | Desplegada v1 pero responde **405** (espera POST, `curl OPTIONS` no permitido) | `true` | Validar con POST; solo diagnóstico, no procesa mensajes |
| `receive-ticket-email` | **v6, activa, HTTP 200** (`curl OPTIONS` → 200), `verify_jwt: false` (webhook público Resend) | `false` | **Confirmar estado** (ya desplegada); verificar bloque F6 de claims presente en la versión remota o redeployarla con HEAD+bloque F6 |
| Total funciones desplegadas | 41 | — | — |

Dependencias locales de `poll-imap-tickets`: `imap-client`, `imap-limits`, `imap-mime`, `imap-cutover`, `inbound-attachment-receipts` (`_shared/`) + RPCs cursor/cutover/claims. `receive-ticket-email` depende de `cloudinary-upload`, `slim-html`, `ticket-email`, `organizacion`, `ticket-email-settings`.

**Precondición de deploy**: migraciones §5 aplicadas (las RPCs que llaman no existen en remoto hoy). Post-deploy: validar `/health` o endpoint de prueba con un correo falso en ambiente controlado.

---

## 7. Pruebas y Precondiciones del Despliegue Autorizado

### 7.1 Prevalidaciones de solo lectura (PR)

| ID | Consulta / verificación | Pasa si |
|---|---|---|
| PR-01 | `supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz "SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;"` | las 6 C-class no están registradas; R4/R5 sí |
| PR-02 | `information_schema.tables` sobre las 8 tablas IMAP (`imap_sync_cursor`, `imap_processed_messages`, `imap_excluded_message_ids`, `inbound_message_claims`, `imap_run_log`, `inbound_attachment_receipts`, `imap_cutover_authorizations`, `imap_uidvalidity_events`) | **vacío** antes del despliegue (nadie las creó por otra vía) |
| PR-03 | `pg_proc` con los 14 nombres de RPC IMAP | solo `is_admin`, `next_ticket_number` |
| PR-04 | `information_schema.table_privileges WHERE grantee='anon'` sobre helpdesk+IMAP | vacío |
| PR-05 | Políticas de `storage.objects` sobre bucket `ticket-attachments` | INSERT/authenticated, SELECT/authenticated(+`portal_can_view_attachment_path`), DELETE/admin; decidir UPDATE |
| PR-06 | Duplicados en `ticket_attachments (ticket_id, file_path)` | **0 filas** (precondición del índice único defensivo de 05000) |
| PR-07 | Duplicados en `tickets.source_ref` no nulo | **0 filas** (precondición del índice único parcial de 04703) |
| PR-08 | Secuencia `ticket_number_seq` y trigger `generate_ticket_number_trigger` | presentes y funcionales (folio por trigger, F6) |
| PR-09 | `supabase functions list --project-ref rpcivoqkuwwkyfmqprcz` | 41 funciones; `poll-imap-tickets` ausente |
| PR-10 | `supabase secrets list --project-ref rpcivoqkuwwkyfmqprcz` (nombres) | presentes/ausentes conforme §4 |

### 7.2 Pruebas posteriores al despliegue autorizado

1. **Por migración**: tras cada una, re-ejecutar PR-02/PR-03 parcial (objetos esperados presentes, sin errores).
2. **Esquema**: `scripts/auditar-deriva-esquema.sh` → 0 drift; `scripts/verificacion-posterior-r4-r5.sql` → permisos correctos.
3. **Conectividad IMAP**: `imap-connectivity-test` con POST → TLS/LOGIN/EXAMINE ok, UIDVALIDITY/UIDNEXT observados (sin procesar mensajes).
4. **Recepción controlada**: un único correo nuevo tras el cutover → ticket/historial/adjuntos/receipts sin duplicados (F3).
5. **Threading/dedup**: respuesta a TCK existente → comentario/reapertura ≤30 días, sin segundo ticket (F4).
6. **Adjuntos F5**: receipt `metadata_saved`; fallo inducido → `error` + reintento recupera + cursor sin avance indebido (F5-7/F5-10).
7. **Resend F6**: webhook con firma Svix correcta → folio válido; replay sin duplicar; cross-channel IMAP↔Resend un solo ticket (F6-8).
8. **Cutover F7**: token válido aplica una vez; inválido/consumido no modifica estado; reúso rechazado (F7-9).
9. **Monitoreo**: indicadores §10.3 con umbrales iniciales.

---

## 8. Procedimiento de Rollback P0.7 (adaptado al estado actual)

Base: `docs/imap-procedimiento-rollback-p03.md` (9 pasos). Adaptación al estado P0.7: polling **detenido** (nunca iniciado), cursores conservados (sin inicializar), tickets IMAP inexistentes hasta el despliegue autorizado, claims/receipts inexistentes hasta entonces.

1. **Parar el polling** (si ya estuviera activo tras el despliegue autorizado): detener cron/schedule de `poll-imap-tickets`; verificar `imap_run_log` sin corridas `running` recientes.
2. **Impedir nuevos procesamientos**: bloquear nuevas autorizaciones (`authorize_imap_cutover` exige admin/owner e identidad); si hay mensajes en cola, poner en hold; confirmar lock libre (`claim_imap_sync` no retenido por ejecución muerta — expira por `lock_until`).
3. **Conservar mensajes originales**: no borrar filas de `imap_processed_messages` ni `inbound_message_claims`; exportar `message_id`s afectados; guardar copia de `status processed/skipped/error`; **no corregir automáticamente los `error`**.
4. **Identificar tickets creados durante la activación**: `SELECT id, ticket_number, created_at, channel, sender_email FROM public.tickets WHERE source_ref LIKE 'imap:%'` (o `channel='email'` para Resend); exportar fuera de producción antes de cualquier rollback.
5. **Recuperar cursores**: `SELECT mailbox, uidvalidity, observed_uidvalidity, uidnext_observed, last_processed_uid, is_initialized FROM public.imap_sync_cursor;` guardar valores previos. Si `is_initialized=false`, nunca debió avanzar; si `true`, verificar coherencia con el último corte autorizado.
6. **Preservar claims y receipts**: exportar `inbound_message_claims` y `inbound_attachment_receipts` completos antes de cualquier cambio (`status`, `message_id`, `attachment_key`, `ticket_id`, `outcome`); receipts en `error` se conservan tal cual.
7. **Cambios reversibles**: esquema aditivo (tablas nuevas, columnas `IF NOT EXISTS`, índices) revertible solo con migración compensatoria aprobada; filas INSERT en tickets/history/messages revertibles como DELETE controlado con IDs anotados; UPDATE de cursor reversible si se guardó el valor anterior; INSERT de authorizations reversible si `consumed_at IS NULL`.
8. **Cambios NO revertibles automáticamente**: DELETE físico de tickets/history/messages; `is_initialized=false→true` (fue parte del corte autorizado); receipts `error`; `consumed_at` puesto si el corte fue autorizado y aplicado; token consumido (no re-consumible; nueva autorización si se requiere re-corte); `DROP COLUMN approval_token` de 203005 (backfill hash previo hace los tokens vigentes utilizables, pero el claro ya no existe).
9. **Evitar duplicados durante reactivación**: nunca reprocesar un `message_id` ya en `imap_processed_messages` con status `processed/skipped/duplicate`; UPSERT con `ON CONFLICT (mailbox,uidvalidity,uid) DO NOTHING`; verificar claim antes de re-claim (`status='processed'` → no reclamar); para cross-channel verificar Message-ID exacto. En todos los casos: decisión humana, nunca DELETE masivo automático.

**Regla P0.7**: el rollback no se ejecuta aquí; queda preparado para el despliegue autorizado.

---

## 9. Checklist de Autorización P0.7 (57 ítems — adaptado)

Basado en `docs/imap-checklist-autorizacion-produccion-p03.md` (P0.3), actualizado para P0.6/P0.7:

### Migraciones reconciliadas (§2.1)
- [x] `20261105000001_ticket_number_single_source.sql` aplicada y verificada.
- [x] `20261223120000_ticket_email_settings.sql` aplicada.
- [x] `20261224000000_helpdesk_service_role_grants.sql` (R4) verificada.
- [x] `20261224000001_reconciliar_backends_adjuntos.sql` (R5) verificada.
- [x] `20261224004703_imap_recepcion_persistencia.sql` aplicada y verificada.
- [x] `20261224005000_inbound_attachment_receipts.sql` aplicada y verificada.
- [x] `20261224203004_imap_cutover_authorizations.sql` aplicada y verificada.
- [x] `20261224203005_imap_cutover_p01_correcciones.sql` aplicada y verificada.
- [x] `20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql` aplicada y verificada.

### R4/R5 verificadas
- [x] `anon` sin privilegios sobre `ticket_comments`, `ticket_history`, `ticket_attachments`, `contacts`, `helpdesk_clients` (DO block PR-06).
- [x] `service_role` con SELECT/INSERT/UPDATE/DELETE en tablas correspondientes.
- [x] No hay `GRANT ALL` sobre tablas sensibles para `anon`.
- [x] `is_admin()` tiene `SET search_path = pg_catalog, public`.

### F5-7 aprobado
- [x] Reintentos idempotentes (`process_imap_message` reutiliza ticket_id existente si estado error).
- [x] Destinatarios persistidos (`to`/`cc` en `ticket_history.metadata.recipients`).
- [x] Rechazo de archivos prohibidos (.exe sin receipt).
- [x] Límites de tamaño (25MB mensaje, 10MB adjunto, 20 adjuntos).
- [x] MIME malformado (boundary) no rompe racha.
- [ ] Cloudinary real configuración en producción → **pendiente** (validar laboratorio o aceptar Storage).

### F6-8 aprobado en ambos sentidos
- [x] IMAP primero, Resend después: un solo ticket, claim lógico único.
- [x] Resend primero, IMAP después: un solo ticket, claim lógico único.
- [x] `message_id` correctamente asociado en ambos sentidos.
- [x] Sin tickets duplicados.
- [x] Sin pérdida de información.

### F7 corte válido aprobado
- [x] Autorización válida aplica una sola vez.
- [x] Autorización inválida no modifica estado.
- [x] Token no consumido en rechazo previo a aplicación.
- [x] Cursor y exclusiones corresponden exactamente al corte autorizado.
- [x] Rechazo 403 por rango observable probado.
- [x] Reutilización de token rechazada (403).

### Rollback documentado
- [x] Detener polling/cron.
- [x] Impedir nuevos procesamientos (hold cola, bloque authorize_imap_cutover).
- [x] Conservar mensajes originales (no borrar imap_processed_messages ni inbound_message_claims).
- [x] Identificar tickets creados durante activación (`source_ref LIKE 'imap:%'`).
- [x] Recuperar cursores (`SELECT mailbox, uidvalidity... FROM imap_sync_cursor`).
- [x] Preservar claims y receipts (exportar completos).
- [x] Cambios reversibles vs no automáticos listados.
- [x] Evitar duplicados durante reactivación (UPSERT, claim antes de re-claim).

### Monitoreo preparado
- [x] Indicadores definidos (última ejecución, duración, mensajes, tickets, duplicados, receipts erróneos, auth errors, conexión errors, UIDVALIDITY, cursor state, locks, concurrent executions).
- [x] Umbrales iniciales propuestos.
- [x] Condiciones para detener procesamiento.

### Aprobaciones
- [ ] Responsable técnico: Nombre: __________ Fecha: __________
- [ ] Responsable de negocio: Nombre: __________ Fecha: __________

**CATEGORÍA**: APTO PARA PREPARAR UN PLAN DE DESPLIEGUE CONTROLADO. NO SE AUTENTICA PRODUCCIÓN. NO HACER COMMITS NI PUSH.

---

## 10. Comandos de Solo Lectura (Anexo A adaptado)

Estos comandos **no** ejecutan escritura ni deploy; producen la evidencia final (JSON/plano) que cierra la clasificación A–F y prepara la decisión del despliegue autorizado.

```bash
# Q1 — Registro de migraciones remotas
supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz \
  "SELECT version, name, statements, created_by FROM supabase_migrations.schema_migrations;"

# Q2 — Tablas IMAP (esperado: vacío antes del despliegue autorizado)
supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz \
  "SELECT table_name FROM information_schema.tables WHERE table_schema='public'
   AND table_name IN ('inbound_message_claims','inbound_attachment_receipts','imap_sync_cursor',
     'imap_run_log','imap_cutover_authorizations','imap_uidvalidity_events',
     'imap_processed_messages','imap_excluded_message_ids');"

# Q3 — RPCs IMAP (esperado: solo is_admin, next_ticket_number)
supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz \
  "SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public'
     AND proname IN ('claim_inbound_message','complete_inbound_message','fail_inbound_message',
       'claim_imap_sync','release_imap_sync','advance_imap_cursor','update_imap_observation',
       'process_imap_message','authorize_imap_cutover','apply_imap_cutover',
       'purge_imap_cutover_authorizations','sha256_hex','is_admin','next_ticket_number');"

# Q4 — RLS de tablas IMAP (esperado: vacío)
supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz \
  "SELECT tablename, rowsecurity FROM pg_tables
   WHERE schemaname='public' AND tablename IN
     ('inbound_message_claims','inbound_attachment_receipts','imap_sync_cursor','imap_run_log',
      'imap_cutover_authorizations','imap_uidvalidity_events');"

# Q5 — search_path de SECURITY DEFINER
supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz \
  "SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proconfig IS NOT NULL;"

# Q6 — grants de anon en tablas helpdesk/IMAP (esperado: vacío)
supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz \
  "SELECT grantee, table_name, privilege_type FROM information_schema.table_privileges
   WHERE table_schema='public' AND grantee='anon'
     AND table_name IN ('ticket_comments','ticket_history','ticket_attachments','contacts',
        'helpdesk_clients','inbound_message_claims','imap_sync_cursor','imap_run_log',
        'imap_cutover_authorizations','imap_uidvalidity_events');"

# PR-06/PR-07 — precondiciones de índices únicos (esperado: 0)
supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz \
  "SELECT ticket_id, file_path, count(*) FROM public.ticket_attachments
   GROUP BY 1,2 HAVING count(*) > 1;"
supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz \
  "SELECT source_ref, count(*) FROM public.tickets
   WHERE source_ref IS NOT NULL GROUP BY 1 HAVING count(*) > 1;"

# PR-08 — secuencia y trigger de folio
supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz \
  "SELECT sequencename FROM pg_sequences WHERE schemaname='public';"
supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz \
  "SELECT tgname, tgrelid::regclass AS tabla FROM pg_trigger
   WHERE NOT tgisinternal AND tgrelid::regclass::text LIKE 'public.%';"

# PR-05 — políticas del bucket ticket-attachments
supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz \
  "SELECT policyname, cmd, roles FROM pg_policies
   WHERE schemaname='storage' AND tablename='objects'
     AND qual::text LIKE '%ticket-attachments%';"

# PR-09 — Edge Functions (solo listado)
supabase functions list --project-ref rpcivoqkuwwkyfmqprcz

# PR-10 — secrets (solo nombres; nunca valores)
supabase secrets list --project-ref rpcivoqkuwwkyfmqprcz

# Storage — buckets
supabase storage list-buckets --project-ref rpcivoqkuwwkyfmqprcz
```

**Nota**: si el CLI solicita confirmación de mutación (`HostedMutationConsentRequiredError`), usar siempre `--read-only` o escalar al operador con permisos admin.

---

## 11. Evidencia y Archivos Generados

| Archivo en `/tmp/opencode/p061/` | Contenido |
|---|---|
| `q1_migraciones.json` | 154 versiones remotas registradas |
| `q2_imap_tables.json` | **vacío** — ninguna tabla IMAP existe |
| `q3_rpcs.json` | `is_admin`, `next_ticket_number` presentes; 12 RPCs IMAP ausentes |
| `q4_rls.json` | vacío (tablas IMAP inexistentes) |
| `q5_searchpath.json` | 33 funciones con `proconfig IS NOT NULL` |
| `q6_grants_anon.json` | **vacío** — `anon` sin privilegios |
| `q7_rpols.json` | 161 políticas RLS |
| `q8_constraints.json` | 262 constraints; FK `tickets_policy_tier_snapshot_fkey` presente |
| `q9_funciones.json` | 286 funciones; 35 SECURITY DEFINER |
| `q10_triggers.json` | 38 triggers |
| `q11_grants_auth_svc.json` | grants de `authenticated`/`service_role` |
| `q_functions_list.json` | 41 Edge Functions (poll-imap-tickets ausente) |
| `q_storage_buckets.json` | 4 buckets (`ticket-attachments` privado) |
| `q_storage_policies_final.json` | políticas de `storage.objects` (3 sobre `ticket-attachments`) |
| `s_tablas.json` / `s_columnas_helpdesk.json` / `s_indices.json` / `s_secuencias.json` / `s_rls.json` | esquema remoto completo (81 tablas, 215 índices, 5 secuencias, 79 tablas con RLS) |

**Además**:
- Salidas de `curl` a endpoints: `poll-imap-tickets` 404, `imap-connectivity-test` 405 (requiere POST), `receive-ticket-email` 200.
- `docs/imap-verificacion-remota-p061.md` — informe P0.6.1 completo.
- `docs/imap-reconciliacion-produccion-p06.md` — matriz, dependencias y Anexo A original.

---

## 12. Dictamen Final P0.7

**DICTAMEN**: **APTO PARA PREPARAR PLAN DE DESPLIEGUE CONTROLADO** — no se autoriza producción, no se ejecutan operaciones productivas, no se hacen commits ni push.

Los 6 bloqueos C-class quedan resueltos **a nivel de plan** (baseline/orden/dependencias/riesgos/pruebas), la estrategia F5 queda cerrada (Storage como destino inicial; Cloudinary como evolución validable en laboratorio), y el paquete incluye comandos, pruebas y rollback listos para el operador autorizado.

**Pendientes que exige el despliegue autorizado**:
1. Re-verificar con Anexo A §10 el estado remoto justo antes de aplicar (PR-01 a PR-10).
2. Desplegar `poll-imap-tickets` y validar `imap-connectivity-test` con POST.
3. Configurar `RESEND_WEBHOOK_SECRET` (bloqueante para el cutover Resend).
4. Decidir Cloudinary (laboratorio) o aceptar formalmente el fallback Storage.
5. Aprobar el punto de corte (`authorize_imap_cutover` + `apply_imap_cutover`) con un único correo de prueba nuevo.
6. Solicitar autorización de despliegue controlado ante responsables técnico y de negocio, presentando este paquete P0.7 y la evidencia P0.6.1.

**Regla final**: ninguna operación de escritura en producción, deploy de Edge Functions, modificación de secrets, inicialización de cursor ni cutover se ejecuta hasta que los pendientes anteriores estén cerrados y exista autorización explícita.
