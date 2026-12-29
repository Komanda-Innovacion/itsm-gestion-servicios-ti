# Recepción IMAP — implementación y operación

## Estado

La implementación está preparada en código y migraciones, pero **no está activada
en producción**. No se creó ningún Cron y no se importaron mensajes históricos.

## Componentes

- `supabase/functions/_shared/imap-client.ts`: sesión TLS IMAP, `EXAMINE`,
  `UID SEARCH`, `UID FETCH (BODY.PEEK[])`, timeouts y cierre seguro.
- `supabase/functions/_shared/imap-mime.ts`: headers, MIME multipart, texto,
  HTML sanitizado, Message-ID, referencias y adjuntos limitados.
- `supabase/functions/_shared/imap-limits.ts`: límites centralizados y
  validación de extensiones/firmas básicas.
- `supabase/functions/poll-imap-tickets/index.ts`: sincronización incremental
  protegida por JWT y lock de base de datos.
- `supabase/functions/receive-ticket-email/index.ts`: deduplicación cooperativa
  con mensajes ya procesados por IMAP.
- `20261224004703_imap_recepcion_persistencia.sql`: cursor, mensajes procesados,
  exclusiones, bitácora, RPC atómicas y `tickets.source_ref`.

## Seguridad y no duplicación

- El buzón se abre con `EXAMINE`, nunca `SELECT`.
- Solo se usa `BODY.PEEK[]`; no se ejecuta `STORE`, `MOVE`, `COPY` ni `EXPUNGE`.
- Los Secrets `IMAP_*` solo se leen desde `Deno.env`; nunca se imprimen.
- La función exige `verify_jwt = true` y rechaza `anon`.
- El lock se guarda por buzón con expiración.
- La identidad primaria es `(mailbox, uidvalidity, uid)`.
- `Message-ID`, `In-Reply-To`, `References` y `tickets.source_ref` son defensas
  adicionales.
- Los folios los asigna el trigger existente de `tickets`.

## Arranque seguro

1. Desplegar la migración y la función.
2. Ejecutar `POST /functions/v1/poll-imap-tickets` con `{ "mode": "cold" }`.
   Esto solo inspecciona el buzón y devuelve UIDVALIDITY/UIDNEXT.
3. Ejecutar un dry-run controlado, por ejemplo:
   `{ "mode": "since", "since": "YYYY-MM-DD", "dry_run": true }`.
4. Revisar el informe `requiere_aprobacion: true`.
5. Con aprobación explícita, ejecutar el mismo modo sin `dry_run` para marcar
   el histórico excluido y fijar el cursor.
6. Ejecutar una llamada incremental manual con `{ "mode": "incremental" }`.
7. Solo después crear el Cron usando `scripts/activar-cron-imap.sql`.

El modo por defecto es `cold`: un cursor no inicializado nunca barre los
6,829 mensajes existentes. La inicialización queda marcada explícitamente solo
después de aprobar un corte `since`, `latest` o `uid`; una llamada incremental
antes de ese paso devuelve `409` y no procesa correo.

## Recuperación

- Error de red/MIME/base: el cursor no avanza más allá del UID fallido.
- La siguiente ejecución reintenta el mensaje mediante la clave única.
- `imap_run_log` conserva el estado y el error sin cuerpos completos ni secretos.
- Un cambio de UIDVALIDITY devuelve `requiere_aprobacion: true`; no se inicia
  un re-barrido automático.
- Si Storage acepta el archivo pero falla el registro de metadata, el objeto
  se elimina inmediatamente.

## Límites

- Mensaje: 25 MiB.
- Adjunto: 10 MiB.
- Adjuntos por mensaje: 20.
- Profundidad MIME: 10.
- Partes MIME: 100.
- Lote: 25 mensajes.

## Pendiente para producción

- Aplicar la migración nueva tras revisión.
- Desplegar `poll-imap-tickets`.
- Ejecutar cold/dry-run y aprobar el corte.
- Crear el secreto Vault `imap_service_role_key` sin mostrar su valor.
- Activar el Cron de un minuto únicamente después de esas verificaciones.
