# PROCEDIMIENTO DE ROLLBACK P0.3

> **Fecha de actualización**: 2026-12-25
> **Estado actual P0.6**: F3/F4 ✅ PASA en laboratorio P0.2. F5 ⚠️ PASA con fallback Storage (integración real Cloudinary pendiente). F6 ✅ PASA (dedup email_id/Message-ID/`resend:<email_id>`, cross-channel IMAP/Resend un solo ticket, folio por trigger). F7 ✅ PASA (UIDVALIDITY real cambiado → 409 `uidvalidity_cambio`, lock concurrente, token de un solo uso, recovery autorizado). Estado remoto de migraciones/esquema/secrets **E — no demostrable sin token de solo lectura** (Anexo A de `docs/imap-reconciliacion-produccion-p06.md`).

## 1. PARAR EL POLLING

- Detener el servicio `poll-imap-tickets` inmediatamente.
- Verificar que no haya procesos activos de polling en curso.
- Confirmar que el polling ha cesado revisando `imap_run_log` (últimos registros con `status: "running"`).

## 2. IMPEDIR NUEVOS PROCESAMIENTOS

- Bloquear nuevas autorizaciones de corte mediante `authorize_imap_cutover` con validación de `is_admin()`.
- Vaciar o poner en `hold` la cola de mensajes pendientes si existe.
- Confirmar que no hay procesos de polling activos antes de continuar.

## 3. CONSERVAR MENSAJES ORIGINALES

- **No borrar** mensajes de `imap_processed_messages` ni `inbound_message_claims`.
- Exportar lista de `message_id`s afectados antes de cualquier cambio.
- Guardar copia de seguridad de `imap_processed_messages` con `status: "processed"`, `"skipped"`, `"error"`.
- **Nota:** Los mensajes con `status: "error"` deben conservarse tal y como están; no aplicar corrección automática.

## 4. IDENTIFICAR TICKETS CREADOS DURANTE ACTIVACIÓN

- Consultar `public.tickets` filtrando `source_ref LIKE 'imap:%'` o `channel = 'email'`.
- Exportar lista de `ticket_id`, `ticket_number`, `created_at`, `channel`, `sender_email`.
- Guardar esta lista fuera de la base de producción antes de cualquier rollback.

## 5. RECUPERAR CURSORES

- Consultar `SELECT last_processed_uid, is_initialized, uidvalidity FROM public.imap_sync_cursor WHERE mailbox = 'INBOX'`.
- Guardar valores anteriores a cualquier cambio.
- Si `is_initialized = false`, el cursor nunca debió avanzar; verificar que efectivamente no se procesaron mensajes.
- Si `is_initialized = true`, verificar `last_processed_uid` y `uidvalidity` son coherentes con el último corte autorizado.

## 6. PRESERVAR CLAIMS Y RECEIPTS

- Exportar `public.inbound_message_claims` completo antes de cualquier cambio.
- Exportar `public.inbound_attachment_receipts` completo antes de cualquier cambio.
- Guardar `status`, `message_id`, `attachment_key`, `ticket_id`, `outcome` de cada receipt.
- **Nota:** Los receipts con `status: "error"` deben conservarse tal cual; no aplicar corrección automática.

- **Hallazgo P0.6**: en la rama de `threading` (respuesta a TCK existente) el flujo retorna temprano sin `complete_inbound_message`; el claim queda `processing`. Si se reactiva tras este escenario, los `ticket_comment_id` en `claim` quedan vacíos. Verificar antes reactivación.

## 7. QUÉ CAMBIOS DE BASE DE DATOS SON REVERSIBLES

- `INSERT` en `public.tickets` → **Reversible** si se tiene el `ticket_id` original y se elimina el registro insertado.
- `INSERT` en `public.ticket_history` → **Reversible** si se tiene el `comment_id` original y el `ticket_id`.
- `INSERT` en `public.imap_processed_messages` → **Reversible** si se tiene el `message_id` original y se elimina el registro insertado.
- `UPDATE` en `public.imap_sync_cursor` → **Reversible** si se tiene el valor anterior de `last_processed_uid`, `uidvalidity`, `is_initialized`.
- `INSERT` en `public.inbound_message_claims` → **Reversible** si se tiene el `message_id` original y el `claim` fue `INSERT` (no `UPSERT`).
- `INSERT` en `public.imap_cutover_authorizations` → **Reversible** si se tiene el `approval_token` original y `consumed_at` es `NULL` (aún no consumido).

## 8. QUÉ CAMBIOS DE BASE DE DATOS NO DEBEN REVERTIRSE AUTOMÁTICAMENTE

- `DELETE` físico de registros en `public.tickets`, `public.ticket_history`, `public.imap_processed_messages` → **No revertir automáticamente**; requiere decisión humana.
- `UPDATE` que cambie `is_initialized` de `false` a `true` → **No revertir automáticamente**; el avance del cursor fue parte del proceso de autorización.
- `INSERT` en `public.inbound_attachment_receipts` con `status: "error"` → **No revertir automáticamente**; error intencional que requiere revisión humana.
- `consumed_at` puesto en `public.imap_cutover_authorizations` → **No revertir automáticamente** si el corte fue autorizado y aplicado; si el corte falló o fue rechazado, sí se puede revertir poniendo `consumed_at = NULL`.

## 9. CÓMO EVITAR DUPLICADOS DURANTE UNA REACTIVACIÓN

- **Nunca** volver a procesar un `message_id` que ya tenga registro en `public.imap_processed_messages` con `status` distinto de `"error"`.
- Utilizar `UPSERT` con `ON CONFLICT (message_id, attachment_key) DO NOTHING` en `public.inbound_attachment_receipts`.
- Verificar `public.inbound_message_claims` antes de nuevo `claim` — si ya existe con `status = "processed"`, no volver a `claim`.
- Utilizar `message_id` como identificador único en `public.inbound_message_claims` (campo `UNIQUE`).
- Para `IMAP ↔ Resend` deduplicación: verificar que el `message_id` coincide exactamente y que el `claim` no ya esté `processed`.