# Operación IMAP en producción — Recepción de correo a tickets

> **Estado verificado:** 2026-12-29 (UTC) · **Proyecto:** `rpcivoqkuwwkyfmqprcz`
> **Alcance:** IMAP solo se usa para **recibir** correo y convertirlo en tickets.
> El **envío** de correo sigue por **Resend** (`send-ticket-email`), sin cambios.
> Las respuestas de clientes a notificaciones usan el `Reply-To` configurado hacia
> Resend Inbound (`receive-ticket-email`); no redirigir ese flujo a IMAP.

## Estado actual

| Componente | Estado |
|---|---|
| Cron `poll-imap-tickets-every-minute` (`* * * * *`) | Activo; ~1 corrida/min, HTTP 200 |
| Edge Function `poll-imap-tickets` | Desplegada (`verify_jwt = true`), con auditoría `IMAP_SYNC` y filtro `SYSTEM_EMAILS` |
| Cursor `INBOX` | Inicializado; `uidvalidity=1676679274`, `last_processed_uid` avanza con cada correo |
| Secretos de función | `IMAP_HOST`, `IMAP_PORT`, `IMAP_USERNAME`, `IMAP_PASSWORD`, `RESEND_WEBHOOK_SECRET`, `RESEND_API_KEY` |
| Secretos de Vault | `resumen_itsm_base_url`, `imap_service_role_key` |
| Migraciones IMAP/adjuntos | Aplicadas en remoto (`04703`, `05000`, `203004`–`203006`, `20261224000000`, `20261224000001`, `20261228230000`, `20261228233000`) |
| Retención operativa | Migración `20261229130000_imap_retencion_logs.sql`: cron diario `purge-imap-operational-logs-daily` (03:25) |
| Alertas de salud | Migración `20261229140000_imap_alertas_salud.sql`: cron `imap-health-alert-check` cada 2 min; `audit_config.alert_email = eavalos@komanda.mx`; alerta CRITICAL a `send-audit-alert` |
| Auditoría | Eventos `IMAP_SYNC` / `IMAP_SYNC_FAILED` en `audit_log` (`module = 'imap'`) |

## Qué hace el poller

1. `poll-imap-tickets` lee los UID nuevos del `INBOX` desde `last_processed_uid + 1`.
2. Ignora remitentes del sistema (`SYSTEM_EMAILS`, por defecto
   `soporte@komanda.mx,noreply@komanda.mx,no-reply@komanda.mx`): los marca
   `skipped` / `remitente_sistema` y avanza el cursor. Evita que las
   notificaciones internas de Resend que llegan a `soporte@komanda.mx`
   generen tickets en bucle.
3. Adjuntos bloqueados (`.exe`, >20 MB, MIME/extensión/firma inválida) se
   omiten individualmente: nunca se almacenan, se registra auditoría
   `IMAP_MESSAGE_REJECTED` (`entity_type = imap_attachment`) y el correo sigue
   su curso para generar ticket o comentario con un aviso visible en el
   contenido (misma conducta que el webhook de Resend).
4. Convierte el correo en ticket (`tickets.source_ref = imap:INBOX:<uidvalidity>:<uid>`)
   o en comentario si es respuesta a un correo ya procesado (por `In-Reply-To` /
   `References` contra `imap_processed_messages.message_id`).
5. Sube adjuntos a Supabase Storage (o Cloudinary si está habilitado) con
   receipts idempotentes y solo avanza el cursor cuando el mensaje se completa.

## Monitoreo (solo lectura)

```sql
-- Última corrida y cursor
SELECT started_at, status, messages_found, messages_processed, tickets_created, errors, error_message
FROM public.imap_run_log ORDER BY started_at DESC LIMIT 5;

SELECT mailbox, uidvalidity, last_processed_uid, uidnext_observed,
       last_success_at, consecutive_errors, last_error, is_initialized
FROM public.imap_sync_cursor WHERE mailbox = 'INBOX';

-- Últimos mensajes procesados
SELECT status, outcome, sender_email, subject, processed_at
FROM public.imap_processed_messages ORDER BY processed_at DESC LIMIT 10;

-- Últimos eventos de auditoría IMAP
SELECT "timestamp", action, severity, entity_description
FROM public.audit_log WHERE module = 'imap' ORDER BY "timestamp" DESC LIMIT 10;

-- Adjuntos con receipt en error
SELECT message_id, file_name, status, last_error, updated_at
FROM public.inbound_attachment_receipts WHERE status = 'error' ORDER BY updated_at DESC;

-- Retención
SELECT jobid, jobname, schedule, active FROM cron.job WHERE jobname LIKE '%imap%';
```

### Alertas automáticas de salud

El cron `imap-health-alert-check` (cada 2 minutos) ejecuta
`public.check_imap_health_alerts()` y alerta por correo a
`audit_config.alert_email` (`eavalos@komanda.mx`) cuando:

- `consecutive_errors > 0`,
- no hay ejecución exitosa en los últimos 5 minutos,
- o la última corrida quedó en `error`/`partial` o con `errors > 0`.

La alerta registra un evento `IMAP_SYNC_FAILED` con severidad `CRITICAL` en
`audit_log` y llama a `send-audit-alert` (máximo una alerta cada 30 minutos).
Si el cron `poll-imap-tickets-every-minute` está pausado deliberadamente, el
monitor no alerta. Slack queda pendiente hasta contar con un webhook.

## Operación

### Pausar el polling (rollback rápido)

```sql
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'poll-imap-tickets-every-minute';
```

No se pierde correo: los mensajes quedan en el buzón y se procesan al
reactivar. No borrar el cursor ni las tablas IMAP.

### Reactivar el polling

Ejecutar `scripts/activar-cron-imap.sql` (idempotente: desprograma y vuelve a
programar el job cada minuto usando los secretos de Vault). **No repetir el
corte** (`imap-corte-activar.sh`) con el cursor ya inicializado.

### Rotación de contraseña IMAP

Actualizar `IMAP_PASSWORD` en secretos de Supabase y verificar en la siguiente
corrida que `imap_run_log.status = 'ok'`; si falla autenticación, revertir el
secreto. No cambiar el usuario/host sin actualizar también `IMAP_USERNAME` e
`IMAP_HOST`.

### Cambio de UIDVALIDITY

El poller devuelve `409 uidvalidity_cambio` y registra el evento en
`imap_uidvalidity_events`. Seguir `docs/imap-procedimiento-rollback-p03.md` y
usar `scripts/imap-corte-activar.sh` solo si se requiere un corte nuevo
autorizado por admin.

## Retención

`public.purge_imap_operational_logs(30)` (SECURITY DEFINER, solo `service_role`)
elimina `imap_run_log` con más de 30 días y `imap_processed_messages` en estado
`skipped`/`duplicate` con más de 90 días. El cron diario
`purge-imap-operational-logs-daily` (03:25) lo ejecuta automáticamente.

## Validación ejecutada (2026-12-29)

- Pruebas del repositorio: 152/152 en el bloque IMAP/adjuntos/Resend
  (`imapMime`, `imapMimeBoundaryCase`, `imap-cutover-authorization`,
  `inboundAttachmentReceipts`, `attachmentPolicyParity`, `uploadTicketAttachment`,
  `ticketAttachmentService`, `cloudinaryUpload`, `resendWebhook`).
- E2E producción: correo nuevo vía Resend a `soporte@komanda.mx` → ticket
  creado por el cron en ≤1 minuto, cursor avanzado, evento `IMAP_SYNC` en
  `audit_log`. Los tickets y adjuntos de prueba se eliminaron al terminar.
- Filtro de auto-notificaciones: correo enviado desde `soporte@komanda.mx` →
  `skipped` / `remitente_sistema`, sin ticket nuevo y con cursor avanzado.
- Se mantiene el ticket real existente `TCK-000015` (procesado en el corte).

## Pendientes no bloqueantes

- Cloudinary sin credenciales en producción: los adjuntos usan Supabase Storage.
- Límite de adjuntos: 10 MB en correo (IMAP/Resend) vs 20 MB en web (decisión de producto).
- Aceptación manual M-1…M-12 de la ruta web de adjuntos.
- Los documentos históricos `docs/imap-*.md` anteriores a esta fecha describen
  estados previos; este documento rige el estado operativo actual.
