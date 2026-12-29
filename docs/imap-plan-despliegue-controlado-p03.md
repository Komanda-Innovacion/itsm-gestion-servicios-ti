# PLAN DE DESPLIEGUE CONTROLADO IMAP KOMANDA - FASE P0.3

**Objetivo:** Preparar un plan técnico y operativo para desplegar la recepción IMAP en el ITSM de Komanda.
**Estado:** Análisis y documentación. **Validado en laboratorio P0.2 (F3/F4 PASA). F5–F7 pendientes de producción; estado remoto no verificable sin token de solo lectura.**

> **Fecha de actualización**: 2026-12-25
> **Estado actual P0.6**: F3/F4 ✅ PASA en laboratorio P0.2. F5 ⚠️ PASA con fallback Storage (integración real Cloudinary pendiente). F6 ✅ PASA (dedup email_id/Message-ID/`resend:<email_id>`, cross-channel IMAP/Resend un solo ticket, folio por trigger). F7 ✅ PASA (UIDVALIDITY real cambiado → 409 `uidvalidity_cambio`, lock concurrente, token de un solo uso, recovery autorizado). Estado remoto de migraciones/esquema/secrets **E — no demostrable sin token de solo lectura** (Anexo A de `docs/imap-reconciliacion-produccion-p06.md`).

## REGLAS INNEGOCIABLES
1. No ejecutar SQL en producción.
2. No ejecutar `db push`, `db pull` ni `migration repair`.
3. No desplegar Edge Functions.
4. No conectarse al buzón real.
5. No modificar DNS, MX ni configuración de Resend.
6. No activar Cron.
7. No inicializar cursores reales.
8. No ejecutar cortes históricos.
9. No modificar secretos.
10. No realizar commits ni push.
11. No modificar R4/R5.
12. No corregir automáticamente la deriva de migraciones.
13. No modificar código ajeno al alcance.
14. No considerar pruebas simuladas como pruebas reales.

## FASE 1 — INVENTARIO DE MIGRACIONES

| Migración | Local | Remota | Estado | Evidencia | Riesgo |
|---|---|---|---|---|---|
| 20261105000001_ticket_number_single_source.sql | SÍ (crea `ticket_number_seq`, trigger BEFORE INSERT) | E | Local | HEAD + diff | Si falta en contenedor, F6 ticket_number undefined |
| 20261223120000_ticket_email_settings.sql | SÍ (banderas envio) | E | Local | HEAD | — |
| 20261224000000_helpdesk_service_role_grants.sql | SÍ (R4 grants exactos) | E | Local | HEAD | — |
| 20261224000001_reconciliar_backends_adjuntos.sql | SÍ (R5 backends adjuntos) | E | Local | HEAD | — |
| 20261224004703_imap_recepcion_persistencia.sql | SÍ (núcleo IMAP) | E | Local | HEAD | — |
| 20261224005000_inbound_attachment_receipts.sql | SÍ (receipts) | E | Local | HEAD | — |
| 20261224203004_imap_cutover_authorizations.sql | SÍ (authorizations) | E | Local (correcciones 05) | HEAD | — |
| 20261224203005_imap_cutover_p01_correcciones.sql | SÍ (correcciones cutover) | E | Local (correcciones) | HEAD | — |
| 20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql | SÍ (P0.4 reintentos/destinatarios) | E | Local | HEAD | — |

Migraciones adicionales (newsletter, quiz, endpoints, subscriptions, vault, facturas, telegram, AI playground, etc.) no tocadas en esta fase.

## FASE 2 — AUDITORÍA DE SEGURIDAD

Revisar RLS, ACL, anon, authenticated, service_role, SECURITY DEFINER, search_path, RPCs, protección del token, logs y retención. Separar: estado local comprobado, estado laboratorio comprobado, estado producción conocido, estado producción no verificado. Prestar especial atención a R4 y privilegios efectivos de anon. No realizar cambios productivos.

## FASE 3 — INVENTARIO EDGE FUNCTIONS Y SECRETOS

Documentar función, propósito, autenticación, dependencias, secretos requeridos, riesgos, orden de despliegue, verificaciones posteriores. No mostrar valores de secretos.

- `poll-imap-tickets`: verify_jwt=true, JWT del gateway, rol service_role, CORS, RPCs cursor/cutover/claims. Completa (860 líneas auditadas).
- `imap-connectivity-test`: verify_jwt=true, solo lectura, TLS/LOGIN/EXAMINE, no mensajes. Completa.
- `receive-ticket-email`: verify_jwt=false (webhook público Resend), firma Svix observada (Fase 1A), CORS restringido. Creado pero detenido; bloque F6 (ticket_number).

## FASE 4 — PROCEDIMIENTO DE DESPLIEGUE

Secuencia detallada:
1. Prevalidaciones.
2. Respaldo.
3. Revisión de migraciones.
4. Aplicación autorizada de migraciones.
5. Despliegue de funciones.
6. Pruebas de conectividad.
7. Validación de recepción.
8. Validación de adjuntos.
9. Validación de Resend.
10. Autorización del primer procesamiento.
11. Monitoreo posterior.

Cada paso: responsable, precondiciones, acción, evidencia esperada, criterio de éxito, criterio de suspensión, procedimiento de rollback. No ejecutar los pasos.

## FASE 5 — PLAN DE ROLLBACK

No proponer borrar tickets, claims, mensajes ni adjuntos como procedimiento automático. Detener polling, impedir nuevos procesamientos, conservar mensajes originales, identificar tickets creados durante la activación, recuperar cursores, preservar claims/receipts, cambiar BD reversibles vs no automáticos, evitar duplicados.

## FASE 6 — ACTIVACIÓN PROGRESIVA

Etapas A→F con aprobación humana antes de avanzar. No asumir que una autorización de una etapa autoriza las siguientes.

## FASE 7 — MONITOREO Y OPERACIÓN

Indicadores: última ejecución, duración, mensajes encontrados/procesados/tickets/duplicados/adjuntos pendientes/receipts erróneos/errores autenticación/conexión/UIDVALIDITY/cursor/locks/concurrent executions.

## FASE 8 — MATRIZ DE RIESGOS

Deriva de migraciones, permisos RLS/ACL, UIDVALIDITY, procesamiento histórico accidental, duplicados Resend e IMAP, adjuntos incompletos, fallos Cloudinary, threading, reintentos, tokens/autorizaciones, indisponibilidad IMAP. Asignar probabilidad, impacto, mitigación, responsable y riesgo residual.

## FASE 9 — MATRIZ DE AUTORIZACIÓN

Checklist: migraciones reconciliadas, R4/R5 verificadas, seguridad aprobada, F5-7 aprobado, F6-8 aprobado en ambos sentidos, F7 corte válido aprobado, rollback documentado, monitoreo preparado, respaldo verificado, aprobaciones técnicas y de negocio.

## ENTREGABLES

1. `docs/imap-plan-despliegue-controlado-p03.md`
2. `docs/imap-matriz-riesgos-p03.md`
3. `docs/imap-checklist-autorizacion-produccion-p03.md`
4. `docs/imap-procedimiento-rollback-p03.md`

## DICTAMEN FINAL

**Dictamen**: **APTO CON PENDIENTES** (P0.6, ver `docs/imap-reconciliacion-produccion-p06.md` §14): el plan de despliegue controlado está preparado; los pendientes (verificación remota con token `SUPABASE_ACCESS_TOKEN`, integración real de Cloudinary o aceptación formal del fallback Storage, validación del webhook Svix en producción) deben cerrarse antes de solicitar la autorización de despliegue controlado.

No autorizar producción. No ejecutar operaciones productivas. No realizar commits ni push.

---

## ACTUALIZACIÓN P0.6 (2026-12-25)

El estado actual completo, el plan de despliegue detallado y el procedimiento de primera activación están en `docs/imap-reconciliacion-produccion-p06.md` (secciones 9, 10 y 14). Resumen de próximos pasos:

1. Ejecutar el Anexo A del informe P0.6 (consultas de solo lectura, con token `SUPABASE_ACCESS_TOKEN`) para clasificar las migraciones A–D y validar esquema y secrets remotos.
2. Resolver el pendiente F5: integración real de Cloudinary o aceptación formal del fallback Storage; validar el webhook Svix en producción.
3. Aprobar el punto de corte (P0.6 §9) y activar el polling incremental (`scripts/activar-cron-imap.sql` como referencia), iniciando con un solo correo de prueba nuevo tras el corte.
4. Solicitar la autorización de despliegue controlado ante los responsables técnico y de negocio, presentando el informe P0.6 con la evidencia remota validada.

No ejecutar ninguna operación de escritura en producción, deploys, modificaciones de secrets, inicialización de cursores ni cutover hasta que los pasos previos estén completos y el dictamen se actualice a "APTO PARA SOLICITAR AUTORIZACIÓN DE DESPLIEGUE CONTROLADO".
