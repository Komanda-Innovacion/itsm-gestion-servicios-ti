# CHECKLIST DE AUTORIZACIÓN PARA PRODUCCIÓN P0.3

> **Fecha de actualización**: 2026-12-25
> **Estado actual P0.6**: F3/F4 ✅ PASA en laboratorio P0.2. F5 ⚠️ PASA con fallback Storage (integración real Cloudinary pendiente). F6 ✅ PASA (dedup email_id/Message-ID/`resend:<email_id>`, cross-channel IMAP/Resend un solo ticket, folio por trigger). F7 ✅ PASA (UIDVALIDITY real cambiado → 409 `uidvalidity_cambio`, lock concurrente, token de un solo uso, recovery autorizado). Estado remoto de migraciones/esquema/secrets **E — no demostrable sin token de solo lectura** (Anexo A de `docs/imap-reconciliacion-produccion-p06.md`).

## checklist_items:

- [ ] Migraciones reconciliadas:
  - [ ] `20261224203004_imap_cutover_authorizations.sql` aplicada y verificada
  - [ ] `20261224203005_imap_cutover_p01_correcciones.sql` aplicada y verificada
  - [ ] Migraciones R4 (`20261224000000_helpdesk_service_role_grants.sql`) verificada
  - [ ] Migraciones R5 (`20261224000001_reconciliar_backends_adjuntos.sql`) verificada

- [ ] R4 verificadas:
  - [ ] `anon` sin privilegios sobre `ticket_comments`, `ticket_history`, `ticket_attachments`, `contacts`, `helpdesk_clients`
  - [ ] `service_role` con privilegios exactly definidos (SELECT, INSERT, UPDATE, DELETE en tablas correspondientes)
  - [ ] No hay `GRANT ALL` sobre tablas sensibles para `anon`
  - [ ] `is_admin()` tiene `SET search_path = pg_catalog, public`

- [ ] F5-7 aprobado:
  - [ ] Escenario de subida fallida produce receipt `error` y no `metadata_saved`
  - [ ] Reintento posterior recupera el adjunto (`metadata_saved`)
  - [ ] Cursor no avanza indebidamente
  - [ ] No se crea ticket duplicado

- [ ] F6-8 aprobado en ambos sentidos:
  - [ ] IMAP primero, Resend después: un solo ticket, claim lógico único
  - [ ] Resend primero, IMAP después: un solo ticket, claim lógico único
  - [ ] `message_id` correctamente asociado en ambos sentidos
  - [ ] Sin tickets duplicados
  - [ ] Sin pérdida de información

- [ ] F7 corte válido aprobado:
  - [ ] Autorización válida se aplica una sola vez
  - [ ] Autorización inválida no modifica estado
  - [ ] Token no consumido en rechazo previo a aplicación
  - [ ] Cursor y exclusiones corresponden exactamente al corte autorizado
  - [ ] Rechazo 403 por rango observable probado
  - [ ] Reutilización de token rechazada (403)

- [ ] Rollback documentado:
  - [ ] Cómo detener el polling
  - [ ] Cómo impedir nuevos procesamientos
  - [ ] Cómo conservar mensajes originales
  - [ ] Cómo identificar tickets creados durante activación
  - [ ] Cómo recuperar cursores
  - [ ] Cómo preservar claims y receipts
  - [ ] Qué cambios de BD son reversibles
  - [ ] Qué cambios no deben revertirse automáticamente
  - [ ] Cómo evitar duplicados durante reactivación

- [ ] Monitoreo preparado:
  - [ ] Indicadores definidos (última ejecución, duración, mensajes, tickets, duplicados, receipts en error, auth errors, conexión errors, UIDVALIDITY, cursor state, locks)
  - [ ] Umbrales iniciales propuestos
  - [ ] Condiciones para detener procesamiento

- [ ] Aprobación del responsable técnico: [ ] Nombre: __________ Fecha: __________

- [ ] Aprobación del responsable de negocio: [ ] Nombre: __________ Fecha: __________

## CRITERIO DE CIERRE

Solo emitir dictamen de cierre cuando:
- F5-7 demuestra recuperación real.
- F6-8 demuestra deduplicación en ambos sentidos.
- Resend genera folio válido.
- F7 demuestra aplicación de corte autorizado y rechazo del reúso.
- La corrida completa es reproducible.
- No existen contradicciones entre las tablas, logs y resultados.json.

El dictamen máximo permitido es:

**APTO PARA PREPARAR UN PLAN DE DESPLIEGUE CONTROLADO.**

No autorizar producción.

No ejecutar operaciones productivas.

No realizar commits ni push.