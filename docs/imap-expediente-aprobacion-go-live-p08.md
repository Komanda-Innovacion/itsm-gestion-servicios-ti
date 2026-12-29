# Expediente de aprobación para go-live IMAP (P0.8 ETAPA 3.1)

> **Actualización ETAPA 3.2 (2026-12-28)**: T5 pasó de *BLOCKED* a **PASS por ejecución instrumentada** (27/27). Se actualizaron §6 (Storage), §7 (Resultados de pruebas), §8 (Riesgos residuales) y §13 (Criterios de aceptación). Cierre de T5: `docs/imap-cierre-t5-web-p08.md`.
>
> **Actualización ETAPA 3.4 (2026-12-28)**: cierre del bypass de escritura directa al bucket `ticket-attachments` (validación server-side + cierre de políticas de `INSERT`). Detalle: `docs/imap-cierre-bypass-adjuntos-p08.md`.
>
> **Actualización ETAPA 3.5 (2026-12-28) — revisión final de seguridad**: se corrigieron **afirmaciones que la revisión demostró falsas** (§5, §6, §8) y se añadió §14 con el dictamen, la matriz de seguridad, la secuencia de despliegue y las condiciones de autorización. Detalle: `docs/imap-revision-final-adjuntos-p08.md`.
>
> **Actualización ETAPA 3.6.2 (2026-12-28) — ejecución de integración Svix**: 10/10 escenarios PASS en laboratorio aislado (firma válida/inválida, headers ausentes/incompletos, timestamp vencido, payload alterado, secret ausente, repetición de `email_id`/`svix-id` y concurrencia). Cero efectos secundarios en rechazos, sin duplicados y secret fuera de logs. Detalle y evidencia en §15 y `docs/imap-validacion-integracion-h01-p08.md`.
>
> **Actualización ETAPA 3.6.3 (2026-12-28) — preparación final de despliegue H-01**: plan de despliegue preparado y documentado (orden secret → deploy, comprobaciones, rollback, riesgos y criterios de éxito). Sin despliegue, sin configuración de secrets, sin migraciones, sin Cron, sin commits ni push. Detalle: `docs/imap-plan-despliegue-h01-p08.md` y §16.

## 1. Arquitectura final

La arquitectura final de IMAP incluye:

1. **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS + shadcn/ui
2. **Backend**: Edge Functions (Deno) para polling IMAP, webhooks de Resend, y procesamiento de correos
3. **Base de datos**: Supabase Postgres con esquemas especializados para IMAP
4. **Almacenamiento**: Supabase Storage privado para adjuntos de tickets (bucket `ticket-attachments`)
5. **Autenticación**: JWT con verificación en Edge Functions (service_role para operaciones privilegiadas)
6. **Cron/Workflows**: Vercel Schedules para polling IMAP periódico, Workflows para operaciones controladas

## 2. Migraciones aplicadas

Todas las migraciones C-class están registradas en `supabase_migrations.schema_migrations` y aplicadas en producción:

- `20261224004703_imap_recepcion_persistencia.sql`
- `20261224005000_inbound_attachment_receipts.sql`
- `20261224203004_imap_cutover_authorizations.sql`
- `20261224203005_imap_cutover_p01_correcciones.sql`
- `20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql`

## 3. Evidencia de esquema

Verificación de esquema mediante consultas de solo lectura en producción (requiere `SUPABASE_ACCESS_TOKEN`):

- Todas las tablas IMAP están presentes: `inbound_message_claims`, `inbound_attachment_receipts`, `imap_sync_cursor`, `imap_run_log`, `imap_cutover_authorizations`, `imap_uidvalidity_events`
- RPCs requeridas están creadas: `claim_inbound_message`, `complete_inbound_message`, `fail_inbound_message`, `claim_imap_sync`, `release_imap_sync`, `advance_imap_cursor`, `update_imap_observation`, `process_imap_message`, `authorize_imap_cutover`, `apply_imap_cutover`, `purge_imap_cutover_authorizations`, `sha256_hex`, `is_admin`, `next_ticket_number`
- RLS aplicada a tablas IMAP: `authenticated` solo lectura, `service_role` SELECT/INSERT/UPDATE, `anon` REVOKED de acceso a tablas clave

## 4. Edge Functions y versiones

- **poll-imap-tickets**: versión desplegada en producción (los puertos 18000/18001 son los del **laboratorio**, no de producción)
- **receive-ticket-email**: versión desplegada en producción
- **JWT configuración**: `verify_jwt = true` en `poll-imap-tickets` y `send-ticket-email`, `verify_jwt = false` en `receive-ticket-email` (correcto: Resend no envía JWT — la autenticación debe ser la **firma Svix**, que es la que falta, ver §5)
- **RPC de dependencias**: Todas las funciones Edge dependen de RPCs definidas en Supabase
- **Procesamiento**: No hay Cron IMAP activo; el polling se ejecuta mediante Vercel Schedules
- **Cursor**: Inicializado como no inicializado al inicio de la ejecución (cursor.is_initialized = false)
- **Secretos**: `RESEND_WEBHOOK_SECRET` **ausente en producción**; solo existe en el laboratorio efímero (`lab.env`), junto a `RESEND_API_KEY`. Su valor no fue leído ni impreso.

## 5. Configuración de Resend

- **Resend API Key**: `RESEND_API_KEY` en `lab.env` (efímera, generada por `openssl rand`)
- **Endpoint**: `http://127.0.0.1:18001/` (laboratorio), sin conexión a producción
- **Firma Svix (laboratorio)**: `createHmac(sha256, clave, id.ts.texto)` para firmar solicitudes — el laboratorio firma el **cuerpo crudo**
- **Validación (conectada en ETAPA 3.5; ejecutada en ETAPA 3.6.2)**: el verificador existe y está probado (`supabase/functions/_shared/resend-webhook.ts`, `tests/resendWebhook.test.ts` 2/2 PASS); `receive-ticket-email` lee el cuerpo crudo (`await req.text()`), valida la firma Svix (`svix-id`, `svix-timestamp`, `svix-signature`) con ventana de ±300 s y responde **401** si la firma es inválida, faltan headers o falta `RESEND_WEBHOOK_SECRET` (fail-closed). **Validado por ejecución real en laboratorio: 10/10 escenarios PASS** (§7 y §15). El import corregido a `../_shared/resend-webhook.ts` es necesario para arrancar en Deno 2.9. **El bloqueante persiste** solo por el **secret en producción** (`RESEND_WEBHOOK_SECRET` **AUSENTE**) y el despliegue pendiente. **No existe verificación JWT ni de usuario en este webhook** (es correcto que no haya JWT: Resend no lo envía; la autenticación es la firma Svix). Detalle: `docs/imap-cierre-h01-webhook-resend-p08.md`.
- **Corrección implementada y validada en laboratorio (bloqueante P-01 en producción)**: leer el cuerpo crudo → `verifyResendWebhookSignature(...)` → **401** si la firma no valida, y **fallar cerrado** si `RESEND_WEBHOOK_SECRET` no está. Sin ese secret la función no procesa nada. Pendiente: configurar el secret en producción con autorización y desplegar la función corregida. **Documentado en §14 y §15**.
- **Estado del secret en producción**: `RESEND_WEBHOOK_SECRET` **AUSENTE** (P0.6.1/P0.7: `supabase secrets list` → solo `RESEND_API_KEY`). Su valor no fue leído ni impreso. En laboratorio el secret es efímero (`lab.env`) y se verificó que no aparece en logs (`secret_en_logs = false`).
- **Consecuencia mientras no se despliegue con el secret**: el endpoint es **público** (su URL es derivable del bundle del frontend, que expone `VITE_SUPABASE_URL`); el código actual falla cerrado si falta el secret, pero el entorno productivo aún ejecuta la versión previa sin validación Svix. **Es el bloqueante del go-live de la recepción de correo.**

## 6. Storage

- **Bucket**: `ticket-attachments` (privado, `public=false`)
- **Políticas (ETAPA 3.4, estado de destino)**: **0 políticas de escritura** (`INSERT`/`UPDATE`) sobre el bucket para `authenticated`/`anon`/`public`; se conservan `SELECT` (aislada por ticket) y `DELETE` (admin). La lectura y el borrado por admin siguen disponibles; `service_role` conserva la escritura (es la vía de la Edge Function). **Pendiente de aplicar en producción** con la migración `20261228120000_cerrar_escritura_directa_adjuntos.sql`.
- **Topes**: `file_size_limit = 20 MB` por bucket (defensa en profundidad). **Pendiente de verificar**: el límite **global** del proyecto tiene precedencia sobre el del bucket → si fuera < 20 MB, el tope efectivo real sería el global (H-10).
- **Validación (ruta web, ETAPA 3.4 — ahora en el servidor)**: la fuente única es `supabase/functions/_shared/attachment-policy.ts` con dos perfiles; la **barrera real** es la Edge Function `upload-ticket-attachment` (`verify_jwt = true`), que valida identidad → autorización (`portal_can_view_ticket` con el JWT del usuario) → existencia del ticket → política del archivo (MIME, tamaño, extensión y **firma del contenido**) **antes** de cualquier escritura privilegiada; la ruta del objeto la construye el servidor. La validación del cliente se conserva como **defensa en profundidad**. Detalle: `docs/imap-cierre-bypass-adjuntos-p08.md` y `docs/imap-revision-final-adjuntos-p08.md`.
- **Integración**:
  - Web: `src/services/ticketAttachmentService.ts` → invoca la Edge Function `upload-ticket-attachment` (ya **no** escribe en Storage desde el navegador)
  - Portal de Soporte: `create-portal-ticket` (perfil web, ruta canónica)
  - Backend: `poll-imap-tickets` (IMAP, perfil de correo entrante + *receipts* y reintento idempotente) y `receive-ticket-email` (webhook, perfil de correo entrante)

## 7. Resultados de pruebas

- **T6**: PASS - Fallo Storage → receipt `error` con `last_error` poblado y sanitizado, cursor retenido
- **T7**: PASS - Reintento idempotente (error → metadata_saved) sin duplicados
- **T8**: PASS - Recuperación de receipts pendientes/error operativa
- **T9**: PASS - Control de avance del cursor condicional confirmado
- **T5**: **PASS por ejecución instrumentada (ETAPA 3.2, 2026-12-28)** - Suite `tests/ticketAttachmentService.test.ts` (27 casos, 27/27 PASS) con mocks de Supabase. Cubre: PDF válido <20 MB aceptado; exactamente 20 MB aceptado (límite inclusivo, documentado); 20 MB + 1 byte rechazado; `.exe` con MIME `application/pdf` rechazado; extensión no permitida con MIME permitido rechazado; sin extensión / ambigua rechazado (*fail-closed*); doble extensión, nombre manipulado y homoglifos rechazados; ejecutable renombrado a `.pdf` rechazado por firma de contenido. **Evidencia de regresión**: contra el código original la misma suite falla 15/27 ("promise resolved instead of rejecting"), lo que prueba que el bypass existía y que la suite lo detecta. Detalle completo en `docs/imap-cierre-t5-web-p08.md`
- **Suite completa del repositorio**: 479/481 pruebas pasan (ETAPA 3.5); los 2 fallos (`tests/ticketEmailTemplates.test.ts`, `tests/transferService.test.ts`) son **preexistentes y ajenos a T5** (reproducidos sin los cambios de esta etapa)
- **Laboratorio de adjuntos (ETAPA 3.4, re-ejecutado en la ETAPA 3.5)**: `bash scripts/test-adjuntos-aislado.sh` → **18 escenarios etiquetados** (2 de demostración del bypass en el estado previo + 16 de aceptación A1–A11 con sub-casos), PostgreSQL 16.16 aislado, `exit = 0`. El bypass queda **reproducido y cerrado**. Detalle: `docs/imap-revision-final-adjuntos-p08.md` §6.1
- **Integración Svix en laboratorio (ETAPA 3.6.2, 2026-12-28)**: `node scripts/lab-p02/svix-scenarios.mjs` → **10/10 escenarios PASS** contra `receive-ticket-email` real (`labp02-webhook`, red `labp02-net`). Firma válida: +1 ticket/claim/adjunto, +2 historial, +1 objeto Storage. Rechazos (firma inválida, headers ausentes/incompletos, timestamp vencido, payload alterado, secret ausente): `401` con Δ=0 en tickets, claims, attachments, history y Storage, y 0 líneas de log de procesamiento. Repeticiones `email_id`/`svix-id`: `200 duplicate` con Δ=0. Concurrencia: `200` + `200` con exactamente 1 solicitud procesando y 1 ticket/claim/adjunto/objeto. `secret_en_logs = false`; producción no utilizada. Detalle: §15 y `docs/imap-validacion-integracion-h01-p08.md`

## 8. Riesgos residuales

> **Reordenados y recalificados en la ETAPA 3.5.** El punto 1 original («validación de adjuntos solo del lado del cliente») **quedó cerrado** por la ETAPA 3.4; el punto 3 («paridad por duplicación») **quedó cerrado** por la ETAPA 3.4 (fuente única + 31 pruebas de paridad). Se añade el hallazgo **H-01**, que es el bloqueante vigente.

| # | Riesgo | Estado tras la ETAPA 3.5 |
|---|--------|---------------------------|
| 1 | ~~Validación de adjuntos solo del lado del cliente~~ | ✅ **CERRADO** (ETAPA 3.4): validación server-side en la Edge Function + políticas de `INSERT` cerradas + `CHECK` de `file_path` + ruta canónica construida por el servidor |
| 2 | **Verificación end-to-end de T5 pendiente**: la suite instrumentada usa mocks; falta la prueba con frontend real y sesión | ⚠️ **ABIERTO**: los **12 escenarios manuales** quedan **preparados** con comandos reproducibles (`docs/imap-revision-final-adjuntos-p08.md` §6.3) |
| 3 | ~~Paridad web ↔ IMAP por duplicación~~ | ✅ **CERRADO** (ETAPA 3.4): fuente única `attachment-policy.ts` con perfiles explícitos; 31 pruebas de paridad |
| 4 | **Límites divergentes 20 MB (web) vs 10 MB (IMAP)**: doble política vigente | ⚠️ **ABIERTO por decisión de negocio**: la ETAPA 3.4 los conserva como **perfiles explícitos** (web 20 MB, correo entrante 10 MB); los criterios de **seguridad** (extensiones ejecutables, MIME, firma) son **idénticos**. Además, el **techo efectivo del cuerpo HTTP** puede ser menor que 20 MB (sobre multipart) → medir en ambiente de pruebas (M-12c) |
| 5 | ~~Sin firma de contenido para los formatos office legados~~ | ✅ **CERRADO** (ETAPA 3.4): `.doc`/`.xls` exigen OLE2 (`D0 CF 11 E0`) o paquete OOXML; el PDF exige `%PDF-` en el offset 0 |
| 6 | **Sin antivirus** en ninguna capa del flujo de adjuntos | 🟢 **Riesgo aceptado**: la ETAPA 3.4 añade **firma de contenido** server-side (detecta un ejecutable renombrado), pero no hay análisis antimalware. Riesgo residual de un archivo con MIME/extensión válidos y firma válida que contenga carga útil maliciosa |
| 7 | **F6**: deduplicación de webhooks Resend | ✅ **CERRADO en laboratorio (ETAPA 3.6.2)**: dedup cross-canal, folio por trigger y autenticidad Svix validados (10/10 PASS, §15); pendiente solo despliegue productivo con `RESEND_WEBHOOK_SECRET` (ver H-01) |
| 8 | **F7**: cambio de UIDVALIDITY en Dovecot | ✅ **CERRADO** (procedimiento validado) |
| 9 | **Migración `20261223120000_ticket_email_settings.sql`**: documentada como inexistente en algunos documentos | ✅ **CERRADO** (existe localmente con hash coincidente con el backup; no re-aplicar) |
| 10 | **H-01 — webhook de Resend sin firma Svix** (ETAPA 3.5; corregido y validado en lab en ETAPA 3.6.2) | 🟠 **BLOQUEANTE solo en producción**: endpoint público mientras no se despliegue la función corregida y se configure `RESEND_WEBHOOK_SECRET` (**requiere autorización**). El código local ya lee el cuerpo crudo, valida firma Svix con ventana ±300 s, responde **401** si falla o falta secret y falla cerrado; validado 10/10 PASS en laboratorio (§15) con import `.ts` corregido. Sin el secret de producción el despliegue quedaría fail-closed. Ver `docs/imap-cierre-h01-webhook-resend-p08.md` y `docs/imap-validacion-integracion-h01-p08.md`. |
| 11 | **H-02 — `get-cloudinary-signature` firma `itsm-images/` para cualquier usuario autenticado** (nuevo) | 🟠 **CONDICIONANTE**: si `VITE_CLOUDINARY_ENABLED=true` en producción, el cierre de Storage **no cubre** los adjuntos de tickets → hay que **restringir** la firma a `itsm-invoices/` antes de dar por cerrado el bypass (control D-2) |
| 12 | **H-03 — compensación Storage↔metadata ausente en webhook y portal** (nuevo) | 🟡 Objetos huérfanos (coste/retención); **no** reabre el bypass. La ruta web sí compensa, con prueba |
| 13 | **H-05 — `deleteTicket` no borra los objetos de Storage** (nuevo) | 🟡 Retención de datos y coste: un adjunto borrado sigue disponible por URL firmada hasta 1 h. No es un bypass |
| 14 | **H-11 — techo efectivo del cuerpo HTTP < 20 MB** (nuevo) | 🟢 Riesgo aceptado (sin impacto de seguridad) + control D-4 (medir en ambiente de pruebas) |

## 9. Procedimiento de corte

1. **Validación final**: Ejecutar consultas de solo lectura contra producción con `SUPABASE_ACCESS_TOKEN`
2. **Aprobación técnica**: Validar arquitectura, migraciones y Edge Functions
3. **Aprobación de negocio**: Confirmar que el flujo de recepción IMAP cumple con los requisitos de negocio
4. **Activación incremental**: Ejecutar despliegue controlado con aprobación, iniciar cron de polling IMAP
5. **Monitoreo**: Observar indicadores de éxito (tickets creados, receipts procesados, errores mínimos)

## 10. Plan de rollback

- **Rollback de migraciones**: `supabase/db pull --project-ref rpcivoqkuwwkyfmqprcz` para recuperar estado previo
- **Rollback de Edge Functions**: Revertir cambios en `poll-imap-tickets/index.ts` y redeploy
- **Rollback de configuración**: Restaurar `.env.example` como `.env.local` y reiniciar servicios
- **Validación previa**: Ejecutar `scripts/activar-cron-imap.sql` en laboratorio para probar flujo completo

> **CORREGIDO en la ETAPA 3.5.** El plan anterior (“recuperar el estado previo con `supabase db pull`”) **no es un rollback**: `db pull` descarga el esquema, no deshace una migración aplicada; y **restaurar el estado previo reabriría el bypass** (la política permisiva de `INSERT` volvería a admitir cualquier objeto). La reversión **segura** está en `docs/imap-revision-final-adjuntos-p08.md` §7.4. Resumen:
>
> | Escenario | Reversión correcta | Reversión **incorrecta** |
> |---|---|---|
> | La Edge Function falla | **Corregir hacia delante** (republicar la función). Es una función **nueva**: no hay versión previa que recuperar | — |
> | El frontend nuevo da problemas | **Revertir el frontend**: el bundle viejo sube directo a Storage y, con la política cerrada, **falla** → *fail-closed*, **no** exposición | Revertir **y** recrear la política de `INSERT` permisiva ← **reabre el bypass** |
> | La migración debe deshacerse | `DROP` de la política/constraint y restaurar `file_size_limit`, **junto con** la reversión de frontend y función en el **mismo** movimiento | Dejar la migración aplicada y el frontend viejo: los adjuntos fallan (*fail-closed*) y la reversión parcial agota la ventana |
> | Adjuntos deben seguir operativos durante una reversión | Política **reducida** (ruta bajo `tickets/` + filtro de pertenencia) **y** topes por bucket, con **aceptación explícita del riesgo y fecha de caducidad** | Recrear la política **exactamente** como estaba (admite cualquier objeto, sin filtro de ruta) |
>
> - **Nunca** revertir: `file_size_limit = 20 MB` y el `REVOKE` de `anon` (solo endurecen). `chk_ticket_attachments_file_path` **puede** revertirse sin riesgo (es una restricción de forma de datos, no una barrera de escritura).
> - **Validación previa**: `bash scripts/test-adjuntos-aislado.sh` en laboratorio; `supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz` antes de cualquier `db push`.
> - **Tras cualquier reversión**, reejecutar las consultas V-1 y V-2 (`docs/imap-revision-final-adjuntos-p08.md` §7.6): deben seguir dando **0 filas**.

## 11. Procedimiento de recuperación de correo

1. **Identificación**: Localizar correo en bandeja de entrada IMAP
2. **Validación**: Verificar que el remitente no esté en `SYSTEM_EMAILS`
3. **Validación de tamaño**: Verificar que el adjunto no supere 20MB
4. **Validación de MIME**: Verificar que el adjunto tenga MIME type permitido
5. **Reenvío**: Usar Resend para enviar correo de acuse de recibo al cliente
6. **Registro**: Registrar en bitácora de IMAP con estado `sent`
7. **Confirmación**: Verificar que el cliente recibe el correo y responde si es necesario

## 12. Responsables técnicos y de negocio

- **Técnico**: Equipo de ITSM (Liderazgo Técnico, Desarrolladores Backend, QA)
- **Negocio**: Gerencia de Servicios de TI, Representante de Negocio (PO)
- **Aprobación**: Comité de Aprobación Organizacional (Técnico + Negocio)

## 13. Criterios de aceptación

- Todas las migraciones C-class están registradas y aplicadas en producción
- Edge Functions están desplegadas y configuradas correctamente
- Schema de base de datos verificado mediante consultas de solo lectura
- Configuración de Resend y Storage validada
- Pruebas T1–T9 ejecutadas con evidencia real: T1–T4 y T6–T9 en laboratorio P0.2; **T5 en la ETAPA 3.2 (suite instrumentada, 27/27 PASS)** — ver `docs/imap-cierre-t5-web-p08.md`
- Documentación de procedimientos de corte y recuperación actualizada
- Riesgos residuales documentados y mitigados (la validación de adjuntos en el servidor y la prueba end-to-end de T5 siguen pendientes y están registradas en §8)

### 13.1 Criterios añadidos en la ETAPA 3.5 (cierre del bypass de adjuntos)

| # | Criterio | Estado |
|---|----------|--------|
| A-1 | El bypass de escritura directa al bucket está **cerrado y verificado por ejecución** | ✅ (18 escenarios en PostgreSQL 16.16 aislado, `exit = 0`) |
| A-2 | La autorización sobre el ticket la decide la base de datos **con el JWT del propio usuario**, y **ninguna** operación privilegiada ocurre antes de autorizar | ✅ (orden congelado en `_shared/attachment-upload.ts`, probado) |
| A-3 | El `INSERT` directo en `ticket_attachments` está cerrado | ✅ (A8/A9 + trazado de políticas) |
| A-4 | La ruta del objeto la construye el servidor; no hay *path traversal* ni sobrescrituras | ✅ (A10/A10b/A10c + `sanitizeStorageSegment` + `upsert: false`) |
| A-5 | La compensación ante fallo Storage↔metadata existe **en la ruta web** | ✅ (prueba: “elimina el archivo cuando falla el registro de metadatos”) — ⚠️ **no** en webhook ni portal (H-03) |
| A-6 | La **autenticidad del webhook de Resend** está implementada y validada | ✅ **CUMPLIDO EN LABORATORIO (ETAPA 3.6.2)** — 10/10 escenarios PASS (§15): firma válida procesa; firma inválida/headers ausentes/incompletos/timestamp vencido/payload alterado/secret ausente → 401 con Δ=0; replay y concurrencia sin duplicados; sin procesamiento del payload antes de la firma; `secret_en_logs=false`. ⚠️ **Pendiente productivo**: desplegar la función corregida y configurar `RESEND_WEBHOOK_SECRET` en producción (requiere autorización; bloqueante P-01, §5, §8.10). Ver `docs/imap-cierre-h01-webhook-resend-p08.md` y `docs/imap-validacion-integracion-h01-p08.md`. |
| A-7 | La secuencia de despliegue (función → frontend → migración) está documentada con periodo de exposición, controles operativos y **reversión que no reabre la vulnerabilidad** | ✅ (`docs/imap-revision-final-adjuntos-p08.md` §7) |
| A-8 | Los **12 escenarios manuales de aceptación** están preparados | ✅ (preparados; **no ejecutados** — esta etapa no ejecuta nada contra producción) |
| A-9 | El **techo real del cuerpo HTTP** y el **límite global de Storage** están verificados | ⏳ pendiente (controles D-3 y D-4, antes del despliegue) |

---

## 14. Dictamen de la ETAPA 3.5 — Revisión final de seguridad (2026-12-28)

**Dictamen**: **PASS CON UN BLOQUEANTE AJENO AL CIERRE DEL BYPASS.**

### 14.1 Qué se verificó

| Ámbito | Veredicto |
|---|---|
| Cierre de la escritura directa al bucket `ticket-attachments` | ✅ **CERRADO** |
| Cierre de la inserción directa de metadatos | ✅ **CERRADO** |
| Autorización real del usuario sobre el ticket | ✅ **CERRADO** |
| Ausencia de operaciones privilegiadas antes de autorizar | ✅ **CERRADO** |
| Validación server-side del contenido (fuente única, 3 rutas) | ✅ **CERRADO** |
| Compensación Storage↔metadata | ⚠️ **PARCIAL** (solo ruta web) |
| **Autenticidad del webhook de Resend** | ✅ **CERRADO EN LABORATORIO (ETAPA 3.6.2, §15)** — verificación Svix validada 10/10 PASS; el bloqueante H-01/P-01 persiste solo en producción hasta desplegar la función corregida y configurar `RESEND_WEBHOOK_SECRET`. Ver `docs/imap-cierre-h01-webhook-resend-p08.md`. |
| Ausencia de regresiones en `receive-ticket-email` y `create-portal-ticket` | ✅ **NINGUNA** |
| Secuencia de despliegue y rollback | ✅ **APTA**, con 7 controles y 7 condiciones |

### 14.2 Condiciones para el despliegue

1. **Desplegar en orden**: Edge Function `upload-ticket-attachment` (+ `supabase config push`) → frontend → migración `20261228120000_cerrar_escritura_directa_adjuntos.sql`. La migración **antes** deja los adjuntos sin subida.
2. **Ventana única ≤ 15 min** entre el frontend y la migración (el periodo de exposición es, por definición, el tiempo que la política de `INSERT` historic siga activa).
3. **Decidir el backend de adjuntos** (`VITE_CLOUDINARY_ENABLED`): si es `true`, hay que **restringir** `get-cloudinary-signature` a `itsm-invoices/` antes de dar por cerrado el bypass (H-02).
4. **Verificar el límite global de tamaño de Storage** (≥ 20 MB) y **medir el techo real del cuerpo HTTP** (19 MB / 20 MB / 20 MB+1).
5. **Ejecutar la verificación remota** (V-1…V-7) y los **12 escenarios manuales** tras el despliegue.
6. **H-01 (P-01)**: o se implementa la firma Svix (requiere crear `RESEND_WEBHOOK_SECRET` en producción → **autorización de secretos**) o su riesgo se acepta **por escrito**, con responsable y fecha.

### 14.3 Consecuencias sobre el go-live IMAP

- **NO** se declara listo el **go-live de la recepción de correo** (webhook Resend / IMAP) mientras H-01 siga abierto: sin él, el endpoint de entrada es público.
- **SÍ** se declara apto para **despliegue controlado** el cierre del bypass de la **ruta web de adjuntos** (función + frontend + migración), condicionado a §14.2: en esa ruta no hay vulnerabilidades críticas ni altas sin resolver.
- El **Anexo A** (verificación remota de las migraciones A–E) sigue pendiente de ejecutarse por operadores con `SUPABASE_ACCESS_TOKEN`.

**Detalle completo**: `docs/imap-revision-final-adjuntos-p08.md`.

---

## 15. P0.8 ETAPA 3.6.2 — Ejecución de integración Svix (2026-12-28)

**Dictamen de la etapa**: **PASS** — 10/10 escenarios obligatorios ejecutados en laboratorio aislado con evidencia verificable.

### 15.1 Comandos ejecutados

```bash
bash scripts/lab-p02/down.sh
rm -rf /tmp/opencode/lab-p02/maildir/*
bash scripts/lab-p02/up.sh
node scripts/lab-p02/svix-scenarios.mjs
npx vitest run tests/resendWebhook.test.ts --reporter=verbose
```

Sin despliegues, sin cambios de secrets ni migraciones de producción, sin correos reales, sin Cron, sin importación de históricos y sin commits/push. Evidencia cruda sin secretos: `/tmp/opencode/lab-p02/runtime/svix-evidence.json`.

### 15.2 Resultados por escenario (línea base todos los conteos en 0)

| Escenario | HTTP / respuesta | tickets ant→des | claims ant→des | attachments ant→des | history ant→des | Storage ant→des | Resultado |
|---|---|---|---|---|---|---|---|
| Firma válida (PDF permitido) | `200` `TCK-000001` | 0→1 | 0→1 | 0→1 | 0→2 | 0→1 | ✅ PASS |
| Firma inválida | `401` `Invalid webhook signature` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ PASS (Δ=0) |
| Headers ausentes | `401` `Invalid webhook signature` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ PASS (Δ=0) |
| Headers incompletos (falta `svix-signature`) | `401` `Invalid webhook signature` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ PASS (Δ=0) |
| Timestamp vencido (3600 s) | `401` `Invalid webhook signature` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ PASS (Δ=0) |
| Payload alterado tras firmar | `401` `Invalid webhook signature` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ PASS (Δ=0) |
| Secret ausente (contenedor gemelo sin secret) | `401` `no RESEND_WEBHOOK_SECRET configured` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ PASS (Δ=0) |
| Repetición de `email_id` | `200` `Duplicate email, already processed` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ PASS (sin duplicados) |
| Repetición de `svix-id` (reenvío idéntico) | `200` `Duplicate email, already processed` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ PASS (sin duplicados) |
| Dos solicitudes concurrentes del mismo evento | `200` `Duplicate inbound message` + `200` `TCK-000002` | 1→2 | 1→2 | 1→2 | 2→4 | 1→2 | ✅ PASS (solo 1 procesó) |

Estado final del laboratorio: `tickets=2`, `inbound_message_claims=2` (`processed`), `ticket_attachments=2`, `ticket_history=4` (`creado` ×2 + `adjunto` ×2), `storage_objects=2`.

### 15.3 Validaciones adicionales

- **Orden de verificación**: en `receive-ticket-email/index.ts`, `req.text()` (629) → `RESEND_WEBHOOK_SECRET` (632–639) → `verifyResendWebhookSignature` (641–649) → primer `JSON.parse` (652) → primer log del payload (653) → primer acceso a Supabase (690–708). En los 6 rechazos: 0 líneas nuevas de log y ninguna mención al marcador del payload.
- **Concurrencia**: `solicitudes_que_procesaron=1`; `solo_una_proceso=true`; 1 ticket, 1 claim `processed`, 1 adjunto y 1 objeto de Storage para el evento concurrente.
- **Secret fuera de logs**: `secret_en_logs=false` en logs de `labp02-webhook` y `gateway.log` (ni valor completo ni parte codificada).
- **Aislamiento**: `labp02-webhook` en red `labp02-net`, `SUPABASE_URL=http://172.29.0.1:13001` (gateway del laboratorio), sin referencia a `supabase.co` ni `rpcivoqkuwwkyfmqprcz`.
- **Pruebas unitarias**: `tests/resendWebhook.test.ts` 2/2 PASS.

### 15.4 Hallazgos corregidos durante la etapa

1. `receive-ticket-email/index.ts`: import de `resend-webhook` sin extensión `.ts` impedía el arranque en Deno 2.9 (`Module not found`) → corregido a `../_shared/resend-webhook.ts`.
2. `scripts/lab-p02/lab-gateway.ts`: el proxy a PostgREST descartaba `url.search`, ignorando filtros `.ilike()`/`.eq()` (primera corrida de concurrencia falsamente duplicada) → corregido para conservar la query string; laboratorio reiniciado y corrida repetida limpia.

### 15.5 Limitaciones

- `RESEND_WEBHOOK_SECRET` sigue **ausente en producción** y la función corregida **no está desplegada**: el go-live de recepción de correo sigue condicionado a autorización de secretos + despliegue.
- Storage del laboratorio es el double en memoria (no el bucket real).
- La deduplicación de reenvíos se apoya en `email_id`/`Message-ID`/claim; `svix-id` no se persiste como clave independiente.
- `OPENROUTER_API_KEY` vacío en laboratorio usa la clasificación fallback por keywords, sin impacto en autenticidad/idempotencia.

Detalle completo: `docs/imap-validacion-integracion-h01-p08.md` y `docs/imap-cierre-h01-webhook-resend-p08.md`.

---

## 16. P0.8 ETAPA 3.6.3 — Preparación final de despliegue H-01 (2026-12-28)

**Dictamen de la etapa**: **APTO PARA SOLICITAR AUTORIZACIÓN DE DESPLIEGUE** (solo preparación; nada se ejecutó contra producción).

**Documento de la etapa**: `docs/imap-plan-despliegue-h01-p08.md`.

### 16.1 Verificaciones realizadas

| Verificación | Resultado |
|---|---|
| Diff completo de `receive-ticket-email/index.ts` (+102/−3 vs HEAD `36c3c06`) y `_shared/resend-webhook.ts` (nuevo) | ✅ Catalogado línea a línea; todos los cambios dentro del alcance autorizado |
| El código a desplegar es exactamente el probado en laboratorio (ETAPA 3.6.2, 10/10 PASS) | ✅ Mismo working tree; hashes SHA-256 documentados (`96da4068…`, `bda07804…`) |
| Import con extensión `.ts` y arranque en Deno 2.9 | ✅ `../_shared/resend-webhook.ts`; arranque verificado en laboratorio |
| Sin cambios fuera de alcance en lógica de tickets, adjuntos, claims e historial | ✅ Solo bloques autorizados: verificación Svix, reclamación F6, política de adjuntos |
| `verify_jwt = false` en `supabase/config.toml`; autenticidad = firma Svix | ✅ Confirmado |
| `poll-imap-tickets` y Cron no se activan | ✅ Fuera de alcance de esta etapa; 404 / sin schedules |

### 16.2 Plan de despliegue preparado (no ejecutado)

1. Autorización de secretos y despliegue (comité técnico + negocio).
2. `supabase secrets set RESEND_WEBHOOK_SECRET=<valor oficial de Resend> --project-ref rpcivoqkuwwkyfmqprcz` (el valor se pega una sola vez; jamás se imprime ni se almacena en documentación).
3. `supabase functions deploy receive-ticket-email --project-ref rpcivoqkuwwkyfmqprcz` (`--yes` solo con aprobación explícita).
4. Comprobaciones post-despliegue: sin firma → 401; firma válida → 200; logs sin secret; `poll-imap-tickets` y Cron inactivos.
5. Rollback: redeploy de la versión previa de `receive-ticket-email`; `supabase secrets unset RESEND_WEBHOOK_SECRET` (fail-closed). Nota: revertir la función reabre H-01 hasta reautorización.

### 16.3 Criterios para declarar exitoso el despliegue (resumen)

1. Secret `RESEND_WEBHOOK_SECRET` configurado sin imprimir el valor.
2. Función `receive-ticket-email` desplegada con `verify_jwt = false` y versión del working tree validado (hashes en el plan de despliegue).
3. Endpoint rechaza solicitudes sin firma → **401**.
4. Firma Svix válida → **200** con ticket.
5. Logs sin el valor del secret.
6. `poll-imap-tickets` y Cron permanecen inactivos.

### 16.4 Restricciones respetadas

No se desplegó ninguna Edge Function; no se configuraron ni modificaron secrets; no se ejecutaron migraciones productivas; no se activó Cron; no se importaron historarios; no se realizaron commits ni push.