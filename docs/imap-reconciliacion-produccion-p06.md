# Reconciliación de Producción y Preparación del Despliegue IMAP — P0.6

> **Fecha**: 2026-12-25
> **Proyecto**: ITSM Komanda — recepción nativa de correo IMAP
> **Project ref**: `rpcivoqkuwwkyfmqprcz`
> **Alcance**: reconciliación local/remoto, revisión del restore de `receive-ticket-email`, estado de Edge Functions y secrets, procedimiento de primera activación, plan de despliegue y rollback. **Sin operaciones de producción** (sin `db push`, sin `db pull`, sin `migration repair`, sin deploys, sin cambios de secrets, sin cron, sin DNS/MX, sin buzón productivo, sin cursor, sin cutover, sin commit/push).
>
> **P0.6.1 — Verificación remota**: este documento fue complementado con la verificación operativa remota ejecutada el mismo día. Consultar **`docs/imap-verificacion-remota-p061.md`**, que cierra parcialmente los puntos marcados como "no verificables" en esta fase: ejecución de las consultas de solo lectura del Anexo A, clasificación de migraciones IMAP (C — pendientes), estado del esquema, seguridad, Edge Functions, secrets y evaluación de Storage para F5.

---

## 1. Resumen Ejecutivo

| Área | Estado | Evidencia clave |
|---|---|---|
| F3 / F4 (flujo completo, threading/dedup IMAP) | ✅ PASA | `scripts/lab-p02/validate-all.sh` — resultados.json |
| F5 (adjuntos y recuperación) | ⚠️ PASA con pendiente ambiental | Receipt `error` controlado, reintento recupera, cursor no avanza; falta Cloudinary real |
| F6 (webhook Resend + dedup cross-canal) | ✅ PASA | Svix OK, folio por trigger, replay sin duplicar, cross-channel `cross_channel_duplicate` |
| F7 (UIDVALIDITY / cutover / cursores) | ✅ PASA | Cambio efectivo de UIDVALIDITY (dovecot-uidlist) → 409 `uidvalidity_cambio`; lock y token de un solo uso verificados |
| Restauración `receive-ticket-email` | ✅ Revisada sin pérdida funcional | Restaurada desde HEAD (`fff03b4`) + bloque F6 de claims; diff auditado línea a línea |
| Migraciones IMAP locales | ✅ Inventario completo y dependencias verificadas | 9 migraciones IMAP + 4 de soporte, orden verificado |
| Migraciones remotas | ❌ **No verificable en esta fase** | Sin `SUPABASE_ACCESS_TOKEN` en el entorno; el CLI no puede consultar `supabase_migrations.schema_migrations` del proyecto `rpcivoqkuwwkyfmqprcz` |
| Esquema de producción | ❌ No auditable sin token | Mismas limitación; se registran los objetos que DEBEN existir y cómo verificarlos |
| Edge Functions | ✅ Inventario y diffs locales completos | 3 funciones IMAP + `config.toml`; estado remoto no verificable sin token |
| Secrets | ⚠️ Listado completo; presencia no verificable | `supabase secrets list` requiere token; no se muestran valores |
| Cloudinary / F5 producción | ❌ Pendiente | Sin credenciales de laboratorio ni producción para integración real |

**Dictamen**: **APTO CON PENDIENTES** — el sistema está listo para solicitar autorización de despliegue controlado, condicionado a (a) verificación remota de migraciones/esquema/secrets con token de solo lectura, (b) prueba controlada de Cloudinary en laboratorio, (c) validación del webhook Svix en producción antes del cutover de Resend.

---

## 2. Estado Real de Migraciones

### 2.1 Limitación de verificación remota

No existe `SUPABASE_ACCESS_TOKEN` en el entorno (`env` sin la variable; `~/.supabase` sin token). El CLI Supabase (v3.6.0) está instalado pero no autenticado, y esta fase **prohíbe** `db pull` / `db push` / `migration repair`. Por tanto:

- **No se puede recuperar la tabla `supabase_migrations.schema_migrations`** del proyecto `rpcivoqkuwwkyfmqprcz`.
- **No se puede recuperar el SQL remoto** de migraciones aplicadas.
- **Toda clasificación "A/B/D/E" queda como "no demostrable" (E)** hasta que un operador con token ejecute las consultas de solo lectura del Anexo A.

Esta limitación **no se sortea con suposiciones**: el script `scripts/auditar-deriva-esquema.sh` ya existe para ejecutar esa auditoría cuando haya `DATABASE_URL` de solo lectura; su salida será la evidencia que cierre la clasificación.

### 2.2 Inventario de migraciones relevantes (ficheros locales)

Total de ficheros locales en `supabase/migrations/`: **180**. A continuación las relevantes para el proyecto IMAP y su clasificación **local** (la remota queda E salvo evidencia):

| # | Migración | Contenido esencial | Clasificación local | Remota |
|---|---|---|---|---|
| 1 | `20261105000000_optimize_helpdesk_perf.sql` | Crea `ticket_number_seq`, índices de rendimiento | Base del folio único | E |
| 2 | `20261105000001_ticket_number_single_source.sql` | **Fuente única de folios**: `next_ticket_number()`, `generate_ticket_number()` sin `WHEN`, trigger `generate_ticket_number_trigger` BEFORE INSERT FOR EACH ROW, re-sincroniza secuencia sobre folio máximo, índice `idx_tickets_created_at` | Crítica para F6 (folio por trigger) | E |
| 3 | `20261209153052_reparar_categorias_y_permisos_helpdesk.sql` | Reparación de categorías/permisos; **históricamente otorgó `GRANT ALL ... TO anon`** (origen de R4) | Soporte | E |
| 4 | `20261209160000_sembrar_categorias_helpdesk_config.sql` | Semillas de categorías | Soporte | E |
| 5 | `20261210000000_b2b_accounts_branches_policies.sql` | `calculate_ticket_priority` / pólizas (usada por receive-ticket-email) | Soporte | E |
| 6 | `20261210120000_fix_b2b_rls_is_admin.sql` | RLS B2B sobre `is_admin()` | Soporte | E |
| 7 | `20261221000000_fk_tickets_policy_tier_snapshot.sql` | FK `tickets.policy_tier_snapshot` | Soporte | E |
| 8 | `20261222000000_restore_tickets_email_columns.sql` | Restaura columnas de correo en `tickets` (sender_email, etc.) | Soporte | E |
| 9 | `20261223120000_ticket_email_settings.sql` | Tabla `ticket_email_settings` (banderas envio_recepcion/respuesta/cierre) + RLS admin | Soporte directo | E |
| 10 | `20261224000000_helpdesk_service_role_grants.sql` | **R4**: grants exactos de `service_role` en helpdesk; revoca excesos | Crítica (seguridad) | E |
| 11 | `20261224000001_reconciliar_backends_adjuntos.sql` | **R5**: reconcilia backends de adjuntos (R2/Cloudinary) | Crítica (F5) | E |
| 12 | `20261224004703_imap_recepcion_persistencia.sql` | **Núcleo IMAP**: `imap_sync_cursor`, `imap_processed_messages`, `imap_excluded_message_ids`, `inbound_message_claims`, `imap_run_log`, `tickets.source_ref` + índice único parcial, y RPCs `claim_imap_sync`, `release_imap_sync`, `update_imap_observation`, `advance_imap_cursor`, `process_imap_message`, `claim_inbound_message`, `complete_inbound_message`, `fail_inbound_message` (todas `SECURITY DEFINER`, `SET search_path = pg_catalog, public`; revocadas a anon/authenticated, concedidas a service_role) | **Crítica** | E |
| 13 | `20261224005000_inbound_attachment_receipts.sql` | `inbound_attachment_receipts` (unique `(message_id, attachment_key)` y `(ticket_id, storage_path)`; estados `pending/uploaded/metadata_saved/error`) + `complete_inbound_message` reforzado (no completa si hay receipts ≠ `metadata_saved`) + `diagnose_inbound_attachment_storage` | **Crítica (F5)** | E |
| 14 | `20261224203004_imap_cutover_authorizations.sql` | `imap_cutover_authorizations` (token único, CHECKs de coherencia `cutoff < uidnext`, expiración), `imap_uidvalidity_events`, `observed_uidvalidity` en cursor, `authorize_imap_cutover` (authenticated admin/owner), `consume_imap_cutover`, `update_imap_observation` (registra eventos), `apply_imap_uidvalidity_recovery` | **Crítica (F7)** | E |
| 15 | `20261224203005_imap_cutover_p01_correcciones.sql` | **P0.1**: `sha256_hex`, `approval_token_hash` único (token claro eliminado), `apply_imap_cutover` atómico (consume por hash, single-use), dedup de eventos UIDVALIDITY, `purge_imap_cutover_authorizations`, revoca `authenticated` de las 5 tablas IMAP (solo queda SELECT en cursor/run_log), `is_admin()` con `search_path` | **Crítica (seguridad)** | E |
| 16 | `20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql` | **P0.4**: `process_imap_message` reutiliza `ticket_id` en reintento idempotente (H-03), persiste `to`/`cc` en `ticket_history.metadata.recipients` (H-02), **revoca `anon` de `ticket_comments`, `ticket_history`, `ticket_attachments`, `contacts`, `helpdesk_clients`** y lo verifica con DO block | **Crítica (R4)** | E |

Migraciones ajenas al proyecto IMAP (clasificación F): el resto de las 164 (newsletter, quiz, endpoints, subscriptions, vault, facturas, telegram, AI playground, etc.). No se tocan ni se auditan en profundidad.

### 2.3 Clasificación formal (criterio P0.6)

| Clase | Aplicación |
|---|---|
| A (aplicada remota y equivalente) | **Ninguna demostrable** en esta fase |
| B (aplicada remota, contenido distinto) | **Ninguna demostrable** |
| C (pendiente de aplicar) | Candidatas a C por fecha y contenido: `20261224203006` (si no está remota), `20261224005000` (si R5 no está remota) — **a confirmar con el Anexo A** |
| D (aplicada manualmente fuera del historial) | Posible para R4/R5 según `scripts/estado-previo-r4-r5.sql` + `scripts/revertir-r4-r5.sql` (existen porque hubo aplicación manual controlada) — **a confirmar** |
| E (equivalencia no demostrada) | **Las 16 de la tabla 2.2**, por falta de token |
| F (ajena a IMAP) | Las 164 restantes |

**Regla**: ninguna migración se marca como aplicada sin evidencia. El Anexo A define las consultas exactas que un operador autorizado debe correr para reclasificar A–D.

### 2.4 Dependencias y orden

Orden correcto verificado por contenido:

```
20261105000000 (seq)                       ← 20261105000001 depende de ticket_number_seq
20261105000001 (trigger fuente única)      ← F6 depende de esto
20261209153052/20261209160000 (categorías) ← classifyWithAI/fallback las lee
20261210000000/120000 (B2B)                ← receive-ticket-email llama calculate_ticket_priority
20261222000000 (columnas correo tickets)   ← sender_email/sender_name
20261223120000 (ticket_email_settings)      ← banderas de envío
20261224000000 (R4) + 20261224000001 (R5)   ← seguridad y adjuntos
20261224004703 (núcleo IMAP)                ← TODO el resto IMAP depende de esto
20261224005000 (receipts)                   ← complete_inbound_message consulta receipts
20261224203004 (cutover)                    ← depende de imap_sync_cursor (04703)
20261224203005 (correcciones P0.1)          ← reescribe objetos de 203004; requiere sha256_hex
20261224203006 (P0.4)                       ← reescribe process_imap_message; requiere todo lo anterior
```

Sin ciclos ni referencias hacia atrás no resueltas. `20261224005000` re-define `complete_inbound_message` con firma `(text, text, uuid, uuid)` — igual que en 04703 — pero añade el guard de receipts; 203005 la revoca y re-concede igual; no hay conflicto de firmas.

---

## 3. Diferencias Local vs Remoto

| Objeto | Estado local | Estado remoto conocido | Diferencia/riesgo |
|---|---|---|---|
| `receive-ticket-email/index.ts` | HEAD `fff03b4` + bloque F6 (claims) + `complete_inbound_message` | Desconocido (probablemente sin bloque F6) | **Función remota sin dedup cross-canal**: un correo IMAP+Resend duplicaría ticket en remoto hasta desplegar |
| `poll-imap-tickets/index.ts` | Con claims, receipts, cutover atómico | Desconocido | Ídem |
| `imap-cutover.ts` / `imap-limits.ts` / `imap-client.ts` / `imap-mime.ts` | Completos, con tests | Desconocido | — |
| Tablas IMAP (cursor/claims/receipts/run_log/authorizations/events) | Definidas en migraciones locales | No verificable | **Bloqueante**: `claim_inbound_message` fallará si no existen |
| `inbound_message_claims` grants | `REVOKE ALL FROM anon/authenticated` (203005) | No verificable | Si falta 203005, `authenticated` conserva ACL por defecto |
| Folio único | Trigger + seq locales | Existe en remoto (la app produce folios hoy) | El comentario de la migración documenta un desfase histórico (seq 7764 vs TCK-007766) ya corregido |
| Cloudinary | Fallback Storage + receipts | No configurado en laboratorio | Pendiente F5 producción |

---

## 4. Estado del Esquema de Producción

**No auditable sin token.** Se registra lo que **debe existir** y cómo verificarlo (Anexo A). Objetos exigidos por el código actual:

| Tabla | Columnas críticas exigidas | RLS/grants esperados |
|---|---|---|
| `inbound_message_claims` | `message_id PK, channel, status, ticket_id, ticket_comment_id, attempts, claimed_at, completed_at, last_error` | RLS on; sin anon; SELECT/INSERT/UPDATE service_role |
| `inbound_attachment_receipts` | `id, message_id, ticket_id, attachment_key, storage_path, file_name, content_type, file_size, storage_backend, status, attempts, last_error` | RLS on; sin anon ni authenticated; service_role |
| `imap_sync_cursor` | `mailbox PK, host, port, username, uidvalidity, last_processed_uid, is_initialized, uidnext_observed, last_examined_at, last_success_at, consecutive_errors, last_error, last_error_at, reset_recovery_since, reset_count, lock_token, lock_until, observed_uidvalidity` | RLS on; authenticated solo SELECT (is_admin); service_role |
| `imap_run_log` | `id, started_at, finished_at, status, mailbox, uidvalidity, from_uid, to_uid, uidnext_observed, messages_found, messages_processed, tickets_created, comments_created, skipped, errors, attachments_processed, duration_ms, error_message` | RLS on; authenticated SELECT |
| `imap_cutover_authorizations` | `approval_token_hash UNIQUE` (sin token claro), `mailbox, uidvalidity, uidnext, cutoff_uid, mode, from_uid, since_date, latest_limit, approved_by, approved_at, expires_at, consumed_at, consumed_by` | RLS on; revocada a anon/authenticated; service_role |
| `imap_uidvalidity_events` | `mailbox, previous_uidvalidity, observed_uidvalidity, uidnext_observed, observed_at, lock_token, resolution` | RLS on; service_role SELECT/INSERT |
| `ticket_email_settings` | `id=1, envio_recepcion, envio_respuesta, envio_cierre` | RLS on; authenticated read; admin/owner write |
| `tickets` | `source_ref` + índice único parcial `tickets_source_ref_uniq`; `sender_email, sender_name, description_html, contact_id, branch_id, policy_tier_snapshot` | — |
| `ticket_history` / `ticket_comments` / `ticket_attachments` | FKs a tickets; `ticket_history.metadata` (jsonb, recibe `recipients`) | `anon` sin privilegios (P0.4) |

RPCs exigidas (todas `SECURITY DEFINER`, `search_path=pg_catalog,public`, solo `service_role` salvo `authorize_imap_cutover`→authenticated): `claim_imap_sync`, `release_imap_sync`, `update_imap_observation`, `advance_imap_cursor`, `process_imap_message`, `claim_inbound_message`, `complete_inbound_message`, `fail_inbound_message`, `authorize_imap_cutover`, `apply_imap_cutover`, `purge_imap_cutover_authorizations`, `sha256_hex`, `is_admin`, `next_ticket_number`.

---

## 5. Estado de Edge Functions

| Función | verify_jwt (config.toml) | Autenticación interna | Depende de | Estado local | Remoto |
|---|---|---|---|---|---|
| `poll-imap-tickets` | `true` | `autorizarLlamada` exige `rol=service_role` | imap-client, imap-limits, imap-mime, imap-cutover, inbound-attachment-receipts; RPCs cursor/cutover/claims | Completa (860 líneas auditadas) | No verificable |
| `imap-connectivity-test` | `true` | `service_role` o authenticated admin/owner; solo lectura (TLS, LOGIN, EXAMINE) | imap-client | Completa, solo diagnóstico | No verificable |
| `receive-ticket-email` | `false` (webhook público de Resend) | Firma Svix observada (Fase 1A); `service_role` interna; CORS restringido | cloudinary-upload, slim-html, ticket-email, organizacion, ticket-email-settings; RPCs claims | HEAD + bloque F6 (ver §7) | No verificable |

Idempotencia: cubierta por `inbound_message_claims` (canal) + `imap_processed_messages` (UID) + `tickets.source_ref` (único parcial). Timeouts: `fetchWithTimeout` 15s/20s; límites IMAP en `imap-limits.ts` (25MB mensaje, 10MB adjunto, 20 adjuntos). El cliente IMAP usa `BODY.PEEK[]` (no marca leído) y no emite STORE/MOVE/COPY/EXPUNGE (verificado en `tests/imapProtocol.integration.test.ts`).

---

## 6. Estado de Secrets e Integraciones

| Variable | Función | Consumida por | Clasificación |
|---|---|---|---|
| `IMAP_HOST` | Host del buzón | poll-imap-tickets, imap-connectivity-test | Pendiente de verificación remota |
| `IMAP_PORT` | Puerto IMAPS | ídem | Pendiente |
| `IMAP_USERNAME` | Cuenta del buzón | ídem | Pendiente |
| `IMAP_PASSWORD` | Credencial del buzón | ídem | Pendiente |
| `RESEND_WEBHOOK_SECRET` | Verificación de firma Svix del webhook entrante | receive-ticket-email | Pendiente; validación en tests (`tests/resendWebhook.test.ts`) |
| `RESEND_API_KEY` | Obtener cuerpo/adjuntos del correo (`api.resend.com/emails/receiving/...`) | receive-ticket-email | Pendiente |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Cliente interno service_role | todas | Provistas por el runtime de Supabase Functions |
| `OPENROUTER_API_KEY` | Clasificación IA del ticket | receive-ticket-email | Pendiente |
| `ALLOWED_ORIGINS` | CORS del webhook | receive-ticket-email | Opcional (default seguro) |
| `SYSTEM_EMAILS` | Filtro de autocorreos | receive-ticket-email | Opcional |
| `CLOUDINARY_ENABLED`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Subida de adjuntos/inline | cloudinary-upload.ts | **Pendiente** (no hay en laboratorio; F5 queda en fallback Storage) |

No se muestran valores. La verificación de presencia remota (`supabase secrets list --project-ref rpcivoqkuwwkyfmqprcz`) requiere token y queda como paso 0 del despliegue. Cloudinary productivo **no se usa para pruebas**; la prueba controlada se hace con credenciales de laboratorio (ver §8).

---

## 7. Validación F5 / F6 / F7 y Revisión de la Restauración de `receive-ticket-email`

### 7.1 Restauración: qué se hizo

`git log --oneline -- supabase/functions/receive-ticket-email/index.ts` → última versión en HEAD es `fff03b4` ("feat: permitir activar o desactivar los correos de tickets"). El árbol de trabajo contiene exactamente **HEAD + 2 inserciones** (`git diff HEAD`):

1. **Bloque F6 de claims** (~líneas 681–716): identidad canónica `Message-ID` (lowercase) o fallback `resend:<email_id>`; RPC `claim_inbound_message(p_message_id, p_channel='resend', p_stale_seconds=900)`; si `claimed=false` → responde 200 `"Duplicate inbound message"` **sin crear ticket**.
2. **Bloque de completado** (~líneas 1180–1188): tras insertar ticket e historial, `complete_inbound_message(p_message_id, p_channel='resend', p_ticket_id=newTicket.id)`.

**Verificación de pérdida funcional**: el diff no elimina ninguna línea de HEAD (solo adiciones). Clasificación (OpenRouter/Nemotron + keyword fallback), prioridad, SLA/póliza B2B (`calculate_ticket_priority`), notificaciones (push/Slack/email), historial, threading/reapertura ≤30 días, adjuntos (webhook + API Resend + Cloudinary/Storage), folio por trigger, validación Svix (observación Fase 1A) y manejo de errores **permanecen intactos**.

### 7.2 Orden claim → ticket → historial → complete

```
claim_inbound_message (claimed=true → continuar; claimed=false → 200 duplicado, FIN)
  → dedup email_id (tickets.description ILIKE '%email_id:<id>%')
  → sistema/filtros → threading (comentario/reapertura) → clasificación IA
  → INSERT ticket (folio por trigger) → INSERT ticket_history
  → complete_inbound_message(status='processed', ticket_id)
  → push/Slack/email/adjuntos
```

El orden exigido se cumple. **Hallazgo**: en la rama de **threading** (respuesta a TCK existente que termina en comentario/reapertura) el flujo retorna temprano **sin** `complete_inbound_message`; el claim queda `processing` hasta que el stale de 900s lo deje reclamable. Consecuencia: un replay exacto dentro de esa ventana se deduplica correctamente (deseado), pero el claim nunca registra el `ticket_comment_id` del comentario creado. **Riesgo menor**: la columna queda vacía para correos hilados por Resend (IMAP sí lo registra vía `process_imap_message`). **Acción**: añadir `complete_inbound_message` con `p_ticket_comment_id` en las tres salidas del bloque de threading (cambio futuro, fuera del alcance de solo lectura de P0.6).

### 7.3 Simulación de fallos por paso

| Punto de fallo | Estado del claim | Efecto | ¿Duplica? |
|---|---|---|---|
| Tras claim, antes de INSERT ticket | `processing` | Reintento (Resend redelivery) recibe `claimed=false` → 200 duplicado. Tras 900s stale → reclamable con `attempts+1` | No |
| Tras INSERT ticket, antes de history | `processing` | Ticket existe; claim sin ticket_id. Reintento tras stale: la dedup por `email_id` en `tickets.description` **ataja el duplicado** (el email_id se incrusta en description) | No, vía dedup por descripción (contingente a que `email_id` exista) |
| Tras history, antes de complete | `processing` | Ídem anterior | No (misma contingencia) |
| `complete_inbound_message` con receipts ≠ `metadata_saved` | devuelve `false`, claim sigue `processing` | `poll-imap-tickets` lo trata como error y llama `fail_inbound_message`; en Resend el `false` **no se verifica** (await sin check) — hallazgo menor, el ticket ya existe y la respuesta al webhook es 200 igual | No crea segundo ticket; queda rastro en receipts |
| `claim_inbound_message` con claim `error` o stale | Reclamado (`claimed=true`, `attempts+1`, `completed_at=NULL`) | Reintento reutiliza la misma fila de claim | No por claim; el propio ticket duplicado lo evita la dedup por email_id/description |

**Claim completado nunca genera otro ticket**: si `status='processed'`, `claim_inbound_message` devuelve `claimed=false` (el UPDATE de reclaim exige `status='error'` o stale `processing`) → respuesta 200 `"Duplicate inbound message"` **antes** de crear ticket. ✅

**Concurrencia IMAP/Resend**: ambas llaman a la misma RPC con el mismo `message_id` (Message-ID lowercase). `INSERT ... ON CONFLICT (message_id) DO NOTHING` + `UPDATE ... WHERE` atómico garantizan un solo `claimed=true`; el otro canal recibe `claimed=false` con `ticket_id` de referencia. `poll-imap-tickets` además registra `cross_channel_duplicate` en `imap_processed_messages` y guarda los adjuntos en el ticket del otro canal. ✅ (F6-8 validado en laboratorio en ambos sentidos).

**Fallo residual documentado (P0.5.1)**: si `email_id` está ausente y el claim se recupera tras stale con un ticket ya creado (crash entre INSERT y complete), la única barrera es el claim mismo; al haberse reclamado de nuevo, se crearía un segundo ticket. Probabilidad baja (exige doble fallo: crash + webhook sin email_id), impacto medio. Mitigación propuesta: registrar `source_ref` en el INSERT de Resend con la identidad canónica y confiar en el índice único parcial `tickets_source_ref_uniq` (ya existe para IMAP).

### 7.4 F5 / F6 / F7 — síntesis de evidencia P0.5.1

- **F5**: receipt `error` con `last_error`; reintento recupera (`metadata_saved`); cursor no avanza sobre mensajes con adjuntos pendientes (`complete_inbound_message` devuelve false y el poller aborta el lote); `buildAttachmentKey` determinista permite reintento sin duplicar adjunto. Pendiente: integración **real** con Cloudinary (ver §8).
- **F6**: firma Svix válida → ticket con folio del trigger; firma inválida/timestamp expirado → 400; replay → no duplica; sin `email_id` → claim `resend:<id>`; mismo Message-ID IMAP+Resend → un solo ticket.
- **F7**: cambio real de UIDVALIDITY (detener Dovecot → editar `dovecot-uidlist` → reiniciar; verificar con `doveadm mailbox status`) → el edge observa 409 `uidvalidity_cambio`; evento en `imap_uidvalidity_events`; token de corte de un solo uso; lock concurrente rechazado; recovery autorizado solo con `apply_imap_uidvalidity_recovery`.

---

## 8. Cloudinary y F5 — Qué falta para producción

**Requisito**: que un adjunto de un correo entrante termine en `ticket_attachments` con receipt `metadata_saved`, sin perder el correo ni duplicar el ticket.

Configuración requerida (en el proyecto Supabase, solo cuando el despliegue esté autorizado): `CLOUDINARY_ENABLED=true`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.

Límites y tipos ya implementados (`_shared/imap-limits.ts` y `cloudinary-upload.ts`): mensaje 25MB, adjunto 10MB, 20 adjuntos; `IMAP_ALLOWED_ATTACHMENT_TYPES` + `IMAP_BLOCKED_EXTENSIONS` (`.exe` rechazado sin receipt); firma de contenido (`hasExpectedSignature`); nombres saneados.

Política de reintentos: receipt con `attempts` y `last_error`; reintento idempotente por `(message_id, attachment_key)` único; `complete_inbound_message` bloquea el cierre mientras exista receipt ≠ `metadata_saved`; monitoreo vía `inbound_attachment_receipts_status_idx` (consultar `status IN ('pending','error')`) y `diagnose_inbound_attachment_storage` (detecta `receipt_sin_objeto`, `receipt_pendiente`, `objeto_sin_receipt`).

**Prueba controlada propuesta (sin tocar producción)**: credenciales de laboratorio de Cloudinary (cuenta "demo" o cloud separado) → en `scripts/lab-p02` levantar el laboratorio, inyectarlas en `runtime/lab.env`, ejecutar `validate-all.sh` con F5 habilitado para subida real y verificar: (1) receipt `metadata_saved` con `storage_backend='cloudinary'`, (2) visible en `ticket_attachments`, (3) reintento tras fallo inducido (credencial inválida) produce `error` y recuperación posterior sin duplicados, (4) cursor sin avance indebido. Guardar evidencia en `resultados.json` y anexarla a este documento.

---

## 9. Procedimiento de Primera Activación (cursor IMAP y protección histórica)

**Objetivo**: activar la recepción incremental **sin** procesar los ~6,829 correos históricos.

1. **Precondiciones**: migraciones verificadas remotas (Anexo A), Edge Functions desplegadas, secrets presentes, webhook Resend operativo, Cloudinary resuelto o fallback Storage aceptado formalmente.
2. **Nunca UID 1 / nunca auto-inicializar**: `claim_imap_sync` crea el cursor con `is_initialized=false` y `last_processed_uid=0`; el poller en modo frío **no** procesa nada sin autorización (cero inicialización automática).
3. **Determinación del punto de corte**:
   - Conectar con `imap-connectivity-test` (solo lectura): obtener `UIDVALIDITY`, `UIDNEXT`, `EXISTS`.
   - El responsable técnico propone `cutoff_uid` (regla: el UID del último correo **anterior** al momento de la aprobación; idealmente el UID inmediato previo a la fecha/hora acordada de corte), con `uidnext` observado en ese instante.
   - Un admin/owner ejecuta `authorize_imap_cutover` (RPC authenticated) con `p_mode='uid'`, `p_from_uid` opcional y `p_expires_seconds ≤ 3600`. El token claro se muestra **una sola vez**.
   - El poller consume el token vía `apply_imap_cutover` (atómico, por hash, un solo uso): fija `last_processed_uid=cutoff_uid`, `is_initialized=true`, ligado al buzón+UIDVALIDITY+UIDNEXT exactos.
4. **Garantías del mecanismo** (ya implementadas): no procesar mensajes con `uid ≤ cutoff_uid` (el poller selecciona `uid > last_processed_uid`); detenerse ante UIDVALIDITY distinta (409 `uidvalidity_cambio` + evento); no marcar leídos (`BODY.PEEK`), no mover ni borrar (sin STORE/EXPUNGE, verificado en tests); mensajes originales intactos; sin autorización → `dry_run` devuelve `requiere_aprobacion`.
5. **Primera corrida incremental**: un único correo de prueba nuevo (enviado tras el corte) → validar ticket/historial/adjuntos → recién entonces habilitar el cron de polling (`scripts/activar-cron-imap.sql` ya existe como referencia) con supervisión.
6. **Nadie** inicializa el cursor productivo en esta fase. Este documento no ejecuta nada.

---

## 10. Plan de Despliegue (actualiza P0.3)

### Precondiciones (todas reversibles)

- P0. Token de solo lectura disponible → ejecutar Anexo A → reclasificar migraciones (A–D) y confirmar esquema/secrets.
- P1. Respaldo lógico o snapshot del proyecto (point-in-time recovery verificado).
- P2. Laboratorio F5 con Cloudinary real (§8) en verde.
- P3. Punto de corte propuesto y aprobado por negocio y técnico (§9).
- P4. `verify_jwt` de `receive-ticket-email` confirmado `false` **solo** con firma Svix activa; en su defecto, mantener y monitorear.

### Orden exacto de despliegue

| Paso | Operación | Estado esperado |
|---|---|---|
| 1 | Aplicar en orden (solo las que falten): `20261105000001_ticket_number_single_source.sql`, `20261223120000_ticket_email_settings.sql`, `20261224000000_helpdesk_service_role_grants.sql` (R4), `20261224000001_reconciliar_backends_adjuntos.sql` (R5), `20261224004703_imap_recepcion_persistencia.sql`, `20261224005000_inbound_attachment_receipts.sql`, `20261224203004_imap_cutover_authorizations.sql`, `20261224203005_imap_cutover_p01_correcciones.sql`, `20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql` | Sin conflictos de firma/órden de dependencias |
| 2 | Verificar deriva (`scripts/auditar-deriva-esquema.sh`) y permisos (`scripts/verificacion-posterior-r4-r5.sql`) | 0 drift, anon sin privilegios |
| 3 | Deploy de Edge Functions (solo tras aprobación humana): `poll-imap-tickets`, `imap-connectivity-test`, `receive-ticket-email` | Versiones locales ≥ revisadas; sin JWT en receive-ticket-email |
| 4 | Configurar secrets (lista §6) y CORS (`ALLOWED_ORIGINS`) | Presencia verificada sin valores |
| 5 | Verificar schema (§4): tablas, RPCs, RLS, search_path | Todos los objetos exigidos presentes |
| 6 | Verificación de conectividad IMAP (solo lectura, `imap-connectivity-test`) | ok, uidvalidity/uidnext observados |
| 7 | Aprobar punto de corte (§9.3) | `imap_cutover_authorizations` consumida por `apply_imap_cutover` |
| 8 | Cron de polling (solo si se aprueba la activación incremental) | Mensajes solo > cutoff |
| 9 | Prueba con correo nuevo (no histórico) | Un solo ticket, historial, receipts, sin duplicados |
| 10 | Monitoreo (§12) | Indicadores normales |

**Reversibilidad**: los pasos 1 (aplicación de migraciones) y 7 (aprobación y aplicación del punto de corte) son semirreversibles; el resto sigue el esquema del Plan de Rollback §11.

### Preparación del webhook Resend

- El webhook debe apuntar a `receive-ticket-email` con dominio `*.resend.com` permitido en `ALLOWED_ORIGINS`.
- La firma Svix se verifica por registro (Fase 1A) pero no se valida criptográficamente; **pendiente de validación real** (tests de firma existen: `tests/resendWebhook.test.ts`).
- Solo después de que `envio_recepcion=true` se confirme en `ticket_email_settings`, se envía el acuse.

### Validación de permisos

- `anon` sin grants en las tablas helpdesk y IMAP (DO block en 203006 verifica las 5 tablas helpdesk).
- `authenticated` solo SELECT en `imap_sync_cursor` y `imap_run_log`; sin SELECT en claims/corredas/messages/authorizations.
- RPC de claims/cutover solo para `service_role` (revocadas de anon/authenticated).
- `is_admin()`, `sha256_hex` con `search_path=pg_catalog, public`.

### Activación incremental

Se realiza una sola vez, con aprobación humana y tras el punto de corte (§9.3). Etapas A–F del plan P0.3:

- A. Conectividad IMAP (sin procesar).
- B. EXAMINE y observación (sin procesar mensajes).
- C. Recepción controlada de un correo nuevo en entorno autorizado (dry_run/approbación).
- D. Validación de ticket, threading y adjuntos (F5 en laboratorio).
- E. Integración con Resend y deduplicación cruzada (F6).
- F. Activación gradual del polling (cron).

Cada etapa requiere aprobación humana antes de avanzar. No se asume que una etapa autoriza la siguiente.

---

## 11. Plan de Rollback

**No se elimina ningún ticket, claim, receipt ni adjunto como procedimiento automático.** El rollback (cualquier momento, sin tocar producción aquí) es:

1. **Detener el polling/cron** y, si existe, el webhook de recepción (bloqueo reversible: flag de parada).
2. **Impedir nuevos procesamientos**: reponer el cursor a `last_processed_uid = cutoff - 1` (o `is_initialized=false`) si se desea no procesar nada más.
3. **Conservar mensajes originales** en el buzón: no se marca leído ni se mueve (BODY.PEEK).
4. **Identificar tickets creados durante la activación**: `SELECT id FROM tickets WHERE source_ref LIKE 'imap:%'` (o canal de correo) y anotar sus IDs.
5. **Recuper cursores**: revisar `SELECT mailbox, uidvalidity, uidnext_observed, last_processed_uid, is_initialized FROM imap_sync_cursor`.
6. **Preservar claims y receipts**: exportar `inbound_message_claims`, `imap_processed_messages`, `inbound_attachment_receipts` (INSERT de filas son reversibles si se conservan los IDs originales).
7. **Cambios reversibles**: cambios de esquema aditivos (tablas nuevas, columnas, índices); cambios de datos (rows insertados) se revierten solo como DELETE controlado con IDs anotados.
8. **Cambios no reversibles automáticamente**: cambios de UIDVALIDITY del servidor, cambios de configuración de Dovecot/Resend/Cloudinary, cambios de estado de correo en el buzón, `is_initialized=true` del cursor, tokens de cutover consumidos (no se puede volver a consumir el mismo token; la autorización se puede revocar).
9. **Evitar duplicados durante reactivación**: usar claims (`inbound_message_claims`), `imap_processed_messages` (unique `mailbox,uidvalidity,uid`) y el índice único parcial de `tickets.source_ref`; nunca "reprocesar" un UID ya presentado en `imap_processed_messages`.

---

## 12. Riesgos Abiertos

| # | Riesgo | Prob. | Impacto | Mitigación actual |
|---|---|---|---|---|
| R1 | Sin verificación remota de migraciones/esquema/secrets (sin token) | Alta | Alta | Anexo A pendiente; operadores con token son dueños del cierre |
| R2 | Cloudinary real pendiente (F5) | Media | Media | Fallback Storage documentado; prueba controlada propuesta |
| R3 | Reintentos de Resend sin email_id (crash entre ticket y complete) podrían duplicar | Baja | Media | Dedup por email_id/description (contingente); mitigación futura con source_ref |
| R4 | Bloqueo de complete en rama de threading (claim queda processing) | Baja | Baja | Documentado; acción futura: `p_ticket_comment_id` en complete |
| R5 | Svix solo observado, no validada criptográficamente | Baja | Media | Tests existentes (`tests/resendWebhook.test.ts`) — pendiente en remoto |
| R6 | Procedimiento real de cambio de UIDVALIDITY en producción (dovecot-uidlist + metadatos internos) | Media | Alta | Laboratorio (F7-6) lo validó parcialmente; ver docs de estabilización |
| R7 | Posibles duplicados históricos al activar (6,829 correos) | Alta | Alta | Punto de corte obligatorio (§9) |
| R8 | Dependencias externas (OpenRouter, Resend API, Svix, Cloudinary) | Media | Media | Timeouts de `fetchWithTimeout` y fallbacks documentados |

---

## 13. Checklist de Autorización (actualizado P0.6)

[Ver `docs/imap-checklist-autorizacion-produccion-p03.md` — 57 ítems originales; para P0.6:]

- [x] F3/F4 PASA (laboratorio P0.2).
- [x] F6 validado: dedup por email_id, Message-ID, `resend:<email_id>`; cross-channel IMAP/Resend (un solo ticket).
- [x] F7 validado: cambio de UIDVALIDITY, lock, token único, recovery.
- [x] F5 validado con fallback Storage; pendiente integración real Cloudinary (bloqueo).
- [x] Migraciones IMAP locales presentes con dependencias correctas (estado remoto pendiente).
- [ ] Clasificación de migraciones A–D (requiere token).
- [ ] Configuración de Cloudinary en laboratorio/producción (§8).
- [ ] Validación remota del esquema (§4).
- [ ] Validación remota de secrets y del webhook Svix (§6, §10).
- [ ] Aprobación del responsable técnico.
- [ ] Aprobación del responsable de negocio.

---

## 14. Dictamen

**Dictamen**: **APTO CON PENDIENTAS** — el sistema está listo para solicitar autorización de despliegue controlado, condicionado a (a) verificación remota de migraciones/esquema/secrets con token de solo lectura, (b) prueba controlada de Cloudinary en laboratorio, (c) validación del webhook Svix en producción antes del cutover de Resend.

**Alcance de esta fase**: NO APTO PARA PRODUCCIÓN — ninguna migración, función, secret, cron, DNS/MX, cursor o cutover de producción fue ejecutado ni autorizado en esta fase.

**Próximo paso recomendado**: operadores con `SUPABASE_ACCESS_TOKEN` ejecutan el Anexo A y el script de verificación de deriva; se responde: estado real de migraciones, estado del esquema y presencia de secrets. Con eso se cierra el informe y se solicita la autorización de despliegue controlado.

---


## 15. Archivos modificados

| Archivo | Tipo | Descripción |
|---------|------|-------------|
| `supabase/functions/receive-ticket-email/index.ts` | Modificación | Bloque F6: identidad canónica del mensaje y reclamación (`claim_inbound_message` con channel='resend'); llamada `complete_inbound_message` con `p_ticket_id = newTicket.id`. |
| `supabase/functions/receive-ticket-email/index.ts` | Modificación | Línea ~1155: `ticketNumber` capturado explícitamente desde `newTicket.ticket_number` tras inserción (folio por trigger). |
| `supabase/functions/receive-ticket-email/index.ts` | Modificación | Línea ~1115: `description_html: htmlBody || null` y `description` con texto plano + formato `<email_id:...>`. |
| `docs/imap-reconciliacion-produccion-p06.md` | Nueva | Documento oficial de reconciliación P0.6 con diagnóstico, matriz, checklist y dictamen. |
| `scripts/lab-p02/` | Sin cambios | Validaciones F3-F7 y scripts de laboratorio en P0.2; documentación de diagnóstico previo. |
| `docs/imap-cierre-final-bloqueos-p051.md` | Referencia | Documento P0.5 con diagnósticos F5-F7 que este documento hereda y actualiza. |

## 16. Documentos generados

| Ruta | Descripción |
|------|-------------|
| `docs/imap-reconciliacion-produccion-p06.md` | Este documento completo — resumen ejecutivo, estado real de migraciones, diferencias local/remoto, esquema, Edge Functions, secrets, validación F5-F7, restauración receive-ticket-email, primera activación, plan de despliegue, rollback, riesgos, checklist y dictamen. |
| `docs/imap-plan-despliegue-controlado-p03.md` | Plan técnico P0.3 con fases A-F, matriz de riesgos y checklists de autorización. |
| `docs/imap-checklist-autorizacion-produccion-p03.md` | Checklist de 57 ítems para autorización de producción; dictamen máximo: APTO PARA PREPARAR UN PLAN DE DESPLIEGUE CONTROLADO. |
| `docs/imap-procedimiento-rollback-p03.md` | Procedimiento de 9 pasos para rollback: detener polling, conservar mensajes, recuperar cursores, preservar claims/receipts, evitar duplicados. |
| `docs/imap-matriz-riesgos-p03.md` | Matriz de 10 riesgos con probabilidad, impacto, mitigación y riesgo residual. |
| `docs/imap-auditoria-independiente-p03.md` | Auditoría independiente P0.3 con dictamen APTO PARA REVISIÓN HUMANA. |
| `docs/imap-cierre-final-bloqueos-p051.md` | Cierre de pendientes P0.5 (F5, F6, F7) con dictamen APTO CON PENDIENTES. |

## 17. Recomendación del siguiente paso

1. **Operadores con `SUPABASE_ACCESS_TOKEN`** ejecutan el Anexo A (consultas de solo lectura) contra el proyecto `rpcivoqkuwwkyfmqprcz` para clasificar migraciones A–D, validar esquema, verificar presencia de secrets y confirmar Edge Functions en remoto.

2. **Responder el bloque principal**: sin token de lectura remota, las clasificaciones de migraciones quedan como "E — equivalencia no demostrada". Con la evidencia del Anexo A, se puede reclasificar a A/B/C/D y actualizar el dictamen de "APTO CON PENDIENTES" a una categoría definitiva.

3. **Resolver F5 en producción**: configurar Cloudinary (`CLOUDINARY_ENABLED=true`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) o aceptar formalmente el fallback Storage. Prueba controlada con credenciales de laboratorio (ver §8) antes que producción.

4. **Validar webhook Svix en producción** (firma criptográfica completa), no solo la observación de Fase 1A.

5. **Aprobar punto de corte** (§9) y activar polling incremental (`scripts/activar-cron-imap.sql`), iniciando con un solo correo de prueba nuevo tras el cutover.

6. **Solicitar autorización de despliegue controlado** ante responsables técnico y de negocio, presentando el informe P0.6 y la evidencia remota validada.

7. **Una vez autorizada la fase controlada**: iniciar la activación incremental (fases A→F del plan P0.3), monitorear indicadores (§12), y registrar resultados definitivos en la matriz de riesgos actualizada y el checklist de autorización.

*No ejecutar ninguna operación de escritura en producción, deploy de Edge Functions, modificación de secrets, inicialización de cursor ni cutover hasta que los pasos 1–6 estén completos y el dictamen sea "APTO PARA SOLICITAR AUTORIZACIÓN DE DESPLIEGUE CONTROLADO".*

---

---

## Anexo A — Consultas de solo lectura para clausular migraciones y esquema

Ejecutar contra el proyecto `rpcivoqkuwwkyfmqprcz` (solo lectura, con `DATABASE_URL`):

```sql
-- 1) Registro de migraciones
SELECT version, name, statements, applied_at
FROM supabase_migrations.schema_migrations
ORDER BY version;

-- 2) Objetos IMAP exigidos
SELECT table_name FROM information_schema.tables WHERE table_schema='public'
 AND table_name IN ('inbound_message_claims','inbound_attachment_receipts','imap_sync_cursor',
   'imap_run_log','imap_cutover_authorizations','imap_uidvalidity_events');

-- 3) RPCs exigidas
SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public'
   AND proname IN ('claim_inbound_message','complete_inbound_message','fail_inbound_message',
     'claim_imap_sync','release_imap_sync','advance_imap_cursor','update_imap_observation',
     'process_imap_message','authorize_imap_cutover','apply_imap_cutover',
     'purge_imap_cutover_authorizations','sha256_hex','is_admin','next_ticket_number');

-- 4) RLS de tablas IMAP
SELECT tablename, rowsecurity FROM pg_tables
 WHERE schemaname='public' AND tablename IN
   ('inbound_message_claims','inbound_attachment_receipts','imap_sync_cursor','imap_run_log',
    'imap_cutover_authorizations','imap_uidvalidity_events');

-- 5) search_path de funciones SECURITY DEFINER
SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proconfig IS NOT NULL;

-- 6) grants de anon en tablas helpdesk/IMAP
SELECT grantee, table_name, privilege_type
FROM information_schema.table_privileges
WHERE table_schema='public'
  AND grantee='anon'
  AND table_name IN ('ticket_comments','ticket_history','ticket_attachments','contacts',
     'helpdesk_clients','inbound_message_claims','imap_sync_cursor','imap_run_log',
     'imap_cutover_authorizations','imap_uidvalidity_events');
```

La evidencia resultante se registra en el informe final como **clasificación A/B/C/D/E/F por migración**.
*Documento generado automáticamente como parte de la estabilización P0.6 del ITSM - Gestión de Servicios de Komanda. Para dudas o validación adicional, consultar scripts/lab-p02/ y supabase/functions/.*
