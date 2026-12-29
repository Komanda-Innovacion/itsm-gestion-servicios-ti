# Ejecución Controlada P0.8 — Cierre de Brechas F5.1: Validación de Storage

> **Actualización ETAPA 3.6.3**: Preparación final del despliegue H-01 (2026-12-28). No se desplega Edge Function, no se configuran ni modifican secrets, no se ejecutan migraciones productivas, no se activa Cron, no se importan historarios y no se realizan commits ni push. Detalle: `docs/imap-plan-despliegue-h01-p08.md`.

## 0. Corrección F5-13 (Etapa 2C.1) — Política de adjuntos bloqueados

**Estado**: **CORREGIDO** (laboratorio P0.2, sin despliegue a producción).

- **Incumplimiento**: un mensaje con adjunto bloqueado (EXE, >10 MB, extensión prohibida) generaba un ticket de todos modos.
- **Causa raíz**: el parser MIME descartaba silenciosamente los adjuntos bloqueados y `poll-imap-tickets` continuaba el flujo normal (claim → `process_imap_message` → ticket → receipts → cursor).
- **Corrección**: el parser ahora reporta `hadBlockedAttachments`, `allowedAttachmentCount`, `blockedAttachmentCount` y `blockedAttachmentReasons`; el poller rechaza el mensaje completo ANTES de `process_imap_message`: no ticket, no receipts, no claim; registra `status='skipped'`, `outcome='blocked_attachment'`, `error_stage='mime_policy'` con motivos en `imap_processed_messages` y avanza el cursor solo tras dejar evidencia (patrón `sin_remitente`), evitando reprocesamiento infinito.
- **Detalle completo**: ver `docs/imap-correccion-politica-adjuntos-bloqueados-p08.md`.

## 1. Validación T6–T9 (Etapa 2C.2)

**Estado**: **EJECUTADO EN LABORATORIO** (2026-12-27). Tras resolver la desincronización de UIDVALIDITY (limpiar el maildir con el lab levantado cambia el UIDVALIDITY de Dovecot; se corrigió actualizando `imap_sync_cursor` en el lab aislado), se ejecutó la corrida completa `node scripts/lab-p02/scenarios.mjs` sobre un laboratorio limpio (`down.sh` → limpiar maildir → `up.sh`).

- **Mecanismo de fallo validado**: `PUT /__lab/storage/mode {"mode":"fail"}` → toda subida `POST /storage/v1/object/ticket-attachments/...` devuelve HTTP 500 `"Fallo inyectado por el laboratorio (modo fail)"`. La Edge Function recibe el 500 en `upload.error` y marca el receipt.
- **T6 — PASS por ejecución**: receipt queda en `error` con `last_error` poblado y sanitizado; no existe metadata de adjunto completado; el cursor no avanza mientras existan receipts pendientes de resolución.
- **T7 — PASS por ejecución**: con `storageMode("ok")` y re-poll, el mismo `attachment_key` (SHA-256 determinista) completa el receipt `error → metadata_saved` sin crear ticket ni objeto duplicados; el cursor avanza tras completar los receipts.
- **T8 — PASS por ejecución**: los receipts en `pending`/`error` son consultables y recuperables; no se degradan los `metadata_saved`; no se detectaron objetos huérfanos; un mensaje con receipts pendientes no se finaliza prematuramente.
- **T9 — PASS por ejecución**: el cursor (`last_processed_uid`) avanza solo cuando todos los receipts del mensaje están `metadata_saved`; con receipt en `error` el cursor se retiene; tras la recuperación avanza (0 → 17 en la corrida) sin saltarse UIDs.

**Detalle completo con comandos y evidencia**: `docs/imap-cierre-etapa-2c-2-p08.md`.

## 2. Resultado de F5

| Item | Estado |
|------|--------|
| **Dictamen** | **PASS CON PENDIENTES** |
| **Configuración y análisis** | ✅ Correcta: bucket `ticket-attachments` privado, políticas INSERT/SELECT/DELETE, límites de tamaño documentados, flujo de receipts implementado, idempotencia por `attachment_key`, manejo de errores con `last_error`. |
| **Diferencias de límites** | ✅ Identificada: IMAP `maxAttachmentBytes = 10 MB` vs `MAX_BYTES` en servicio web `20 MB`. Se recomienda alinearlas o documentar la doble política. |
| **Estado de las pruebas F5-01 a F5-12 (T1–T9)** | Ejecutadas en laboratorio P0.2 (ver `docs/imap-laboratorio-pruebas-practicas-p08.md` §2). T1–T4 y T6–T9 con evidencia concreta de ejecución (PASS). **T5 ejecutada en la ETAPA 3.2 (suite instrumentada en el repositorio, 27/27 PASS)** — ver `docs/imap-cierre-t5-web-p08.md`. |

## 3. Resumen Ejecutivo

- **F5.1** valida storage para la integración IMAP de Komanda. Bucket `ticket-attachments` privado, políticas INSERT/SELECT/DELETE activas, límites de 10 MB (IMAP) y 20 MB (web), flujo de receipts `pending → uploaded → metadata_saved`, idempotencia por `attachment_key`.
- **F5-13 corregido** (Etapa 2C.1): mensajes con adjuntos bloqueados se rechazan completos antes de crear ticket; evidencia diagnóstica en `imap_processed_messages`.
- **T6–T9 ejecutadas** (Etapa 2C.2): fallo de Storage → receipt `error` con `last_error`; reintento recupera (`metadata_saved`); cursor no avanza sobre mensajes con adjuntos pendientes (`complete_inbound_message` devuelve false y el poller aborta el lote); `buildAttachmentKey` determinista permite reintento sin duplicar adjunto. Pendiente: integración real Cloudinary (bloqueo).
- **T5 ejecutada** (Etapa 3.2): suite instrumentada de la ruta web de adjuntos (`tests/ticketAttachmentService.test.ts`, 27/27 PASS). Se confirmó y corrigió el bypass de extensión: la ruta web solo validaba MIME y tamaño, por lo que `virus.exe` con MIME `application/pdf` era aceptado. Política final: MIME + tamaño (20 MB, inclusivo) + extensión (lista blanca + bloqueo de ejecutables + coherencia extensión/MIME) + firma de contenido. Detalle en `docs/imap-cierre-t5-web-p08.md`.
- **Hallazgo de laboratorio**: limpiar el maildir con el lab levantado cambia el UIDVALIDITY de Dovecot y desincroniza `imap_sync_cursor`; el procedimiento correcto es limpiar el maildir entre `down.sh` y `up.sh`.
- **Hallazgo principal restante**: discrepancia de tamaños entre el parser IMAP (10 MB) y el servicio de upload web (20 MB). No es un defecto bloqueante, pero debe documentarse y definirse una política coherente.
- **Pruebas ejecutadas**: T1–T4 y T6–T9 con evidencia real en laboratorio P0.2; T5 con evidencia real en la ETAPA 3.2 (suite Vitest en el repositorio). Ninguna prueba queda bloqueada por entorno.

## 4. Pruebas Ejecutadas en Laboratorio P0.2 (resultados reales)

| Test | Definición | Método | Resultado | Evidencia |
|------|-----------|--------|-----------|-----------|
| **T1** | Upload autorizado (≤10 MB) | `scenarios.mjs fase5`: PDF `reporte.pdf` + `poll` incremental | ✅ **PASS** | Receipt `metadata_saved`; bytes reales en double de Storage; fila en `ticket_attachments` |
| **T2** | Rechazo tamaño ≥10 MB (IMAP) | `scenarios.mjs fase5`: adjunto de 11 MB de ceros | ✅ **PASS** | Parser descarta antes de subir; 0 receipts para `f5-grande` |
| **T3** | MIME malformado | `scenarios.mjs fase5`: boundary `ABRE-PERO-NUNCA-CIERRA` sin cerrar | ✅ **PASS** | Poll responde 200; loop continúa al siguiente mensaje |
| **T4** | Múltiples adjuntos | `scenarios.mjs fase5`: 3 adjuntos (PDF + 2 PNG) | ✅ **PASS** | 2 attachments_processed; 2 receipts `metadata_saved` |
| **T5** | Archivo >límite (web) | Suite instrumentada en el repositorio (ETAPA 3.2): `npx vitest run tests/ticketAttachmentService.test.ts` con mocks de Supabase | ✅ **PASS** | 27/27 pruebas: PDF válido <20 MB aceptado; exactamente 20 MB aceptado (límite inclusivo, documentado); 20 MB+1 byte rechazado (`El archivo debe ser menor a 20MB`); `.exe` con MIME `application/pdf` rechazado; extensión no permitida con MIME permitido rechazado; sin extensión / ambigua rechazado (fail-closed); doble extensión y nombre manipulado rechazados. Evidencia y política final en `docs/imap-cierre-t5-web-p08.md` |
| **T6** | Receipt en `error` + `last_error` | `storageMode("fail")` + mensaje con PDF permitido + `poll` | ✅ **PASS** | Upload rechazado HTTP 500; receipt `error` con `last_error` poblado y sanitizado; cursor no avanza con receipts pendientes |
| **T7** | Recuperación idempotente (error→metadata_saved) | `storageMode("ok")` + re-poll del mismo mensaje | ✅ **PASS** | Receipt `error → metadata_saved`; sin ticket/objeto duplicados; cursor avanza |
| **T8** | Recuperación de receipts pendientes/error | Consulta y actualización de receipts en estados `pending`/`error` | ✅ **PASS** | Receipts recuperables; sin degradación de `metadata_saved`; sin objetos huérfanos |
| **T9** | Control de avance del cursor | Verificación de `last_processed_uid` con receipts en `error` y luego resueltos | ✅ **PASS** | Cursor retenido con receipts pendientes; avanza tras completarlos (0 → 17) |

## 5. Bloqueos del Laboratorio P0.2 (estado actual)

1. **Archivo de Migración Faltante**: `supabase/migrations/20261223120000_ticket_email_settings.sql` no existe en el repositorio. No se puede reconstruir de forma segura (se requiere SQL improvisado, prohibido por las reglas de esta etapa). Se documenta como bloqueo.
2. **T5 resuelta por suite instrumentada (ETAPA 3.2)**: el límite de 20 MB vive en el cliente web (`ticketAttachmentService.ts`); se ejecutó en el repositorio con mocks de Supabase (`tests/ticketAttachmentService.test.ts`, 27/27 PASS). Ver `docs/imap-cierre-t5-web-p08.md`. Pendiente residual: verificación end-to-end con interfaz real y sesión (no ejecutable en el laboratorio por falta de frontend).
3. **UIDVALIDITY tras limpieza de maildir** (hallazgo 2C.2): limpiar el maildir con el laboratorio levantado cambia el UIDVALIDITY de Dovecot y desincroniza `imap_sync_cursor` (provoca 409 `uidvalidity_cambio` en todos los polls). Procedimiento correcto: `down.sh` → limpiar maildir → `up.sh`. En el lab aislado puede realinearse el cursor manualmente (comando documentado en `docs/imap-laboratorio-pruebas-practicas-p08.md` §1.2).
4. **F6 (webhook Resend) y F7 (cursores/cortes) presentaron fallas de escenario** en la corrida 2C.2 (folio por trigger `undefined` y UIDVALIDITY forzado), no relacionadas con T6–T9 ni con la política de adjuntos; se registran como pendientes de depuración en una iteración futura del laboratorio.

## 6. Recomendaciones para Continuar P0.8

1. **Definir política unificada de límite de tamaño** (10 MB o 20 MB) para las rutas IMAP y web.
2. **Solicitar autorización de despliegue controlado** para aplicar las 6 migraciones C-class pendientes bajo supervisión.
3. **Depurar los escenarios F6/F7 del laboratorio** (webhook Resend y manipulación de UIDVALIDITY) en una iteración futura; no afectan el dictamen de Storage de esta etapa.
4. **Recuperar `20261223120000_ticket_email_settings.sql`** desde el historial del proyecto o regenerarlo en un paso controlado.
5. **Ejecutar la verificación end-to-end de T5** con frontend real y sesión en ambiente de pruebas (la suite instrumentada ya está cerrada).
6. **No declarar producción autorizada** hasta que se validen en ambiente los pendientes de la ETAPA 3.1 (`RESEND_WEBHOOK_SECRET`, decisión Cloudinary/Storage, Anexo A) y Storage cumpla con las políticas documentadas.

---

### 10.9. P0.8 ETAPA 3.6.2 — Ejecución de integración Svix del webhook Resend / H01 (2026-12-28)

**Estado**: **EJECUTADO EN LABORATORIO AISLADO** (corrida limpia 2026-12-28). Detalle completo y evidencia por escenario en `docs/imap-validacion-integracion-h01-p08.md`; resumen en `docs/imap-cierre-h01-webhook-resend-p08.md`.

**Comandos ejecutados**:

```bash
bash scripts/lab-p02/down.sh
rm -rf /tmp/opencode/lab-p02/maildir/*
bash scripts/lab-p02/up.sh
node scripts/lab-p02/svix-scenarios.mjs
npx vitest run tests/resendWebhook.test.ts --reporter=verbose
```

Evidencia cruda (sin secretos): `/tmp/opencode/lab-p02/runtime/svix-evidence.json`. Pruebas unitarias: 2/2 PASS.

**Implementación validada**: `receive-ticket-email/index.ts` lee el cuerpo crudo (`await req.text()` en línea 629), valida `RESEND_WEBHOOK_SECRET` (632–639) y la firma Svix con ventana ±300 s (641–649) **antes** del primer `JSON.parse` (652), del primer log del payload (653) y de cualquier acceso a Supabase (690–708). Responde `401` si falta el secret, faltan cabeceras o la firma no coincide.

**Resultados reales (10/10 PASS; línea base todos los conteos en 0)**:

| Escenario | HTTP / respuesta | Δ tickets | Δ claims | Δ attachments | Δ history | Δ Storage |
|---|---|---|---|---|---|---|
| Firma válida (con PDF permitido) | `200` `TCK-000001` | +1 | +1 | +1 | +2 | +1 |
| Firma inválida | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 |
| Headers ausentes | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 |
| Headers incompletos (falta `svix-signature`) | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 |
| Timestamp vencido (3600 s) | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 |
| Payload alterado tras firmar | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 |
| Secret ausente (contenedor gemelo sin secret) | `401` `no RESEND_WEBHOOK_SECRET configured` | 0 | 0 | 0 | 0 | 0 |
| Repetición de `email_id` | `200` `Duplicate email, already processed` | 0 | 0 | 0 | 0 | 0 |
| Repetición de `svix-id` (reenvío idéntico) | `200` `Duplicate email, already processed` | 0 | 0 | 0 | 0 | 0 |
| Dos solicitudes concurrentes del mismo evento | `200` `Duplicate inbound message` + `200` `TCK-000002` | +1 | +1 | +1 | +2 | +1 |

**Concurrencia**: dos `POST` simultáneos del mismo evento (`eml-svix-concurrent-001`, `svix-id=msg_svix_concurrent_001`); exactamente una respuesta obtuvo `ticket_number` y la otra `Duplicate inbound message` (`solicitudes_que_procesaron = 1`). En BD: 1 ticket, 1 claim `processed`, 1 adjunto y 1 objeto de Storage.

**Verificaciones adicionales**:
- **Sin procesamiento antes de verificar firma**: en los 6 rechazos, 0 líneas de log nuevas y ninguna mención al payload/marcador (`Received inbound email`, `Processing email from`, `Ticket created`).
- **Repeticiones sin duplicados**: Δ=0 en tickets, claims, attachments, history y Storage en ambos replays.
- **Secret del laboratorio no aparece en logs**: escaneo de logs de `labp02-webhook` y `gateway.log` → `secret_en_logs = false`.
- **Producción no utilizada**: contenedor `labp02-webhook` en red `labp02-net` con `SUPABASE_URL=http://172.29.0.1:13001`; sin referencias a `supabase.co`/`rpcivoqkuwwkyfmqprcz`; sin despliegues, migraciones, secrets de producción, Cron, correos reales ni commits/push.

**Hallazgos de laboratorio corregidos durante la etapa**:
1. `receive-ticket-email/index.ts`: el import `../_shared/resend-webhook` sin extensión `.ts` impedía el arranque en Deno 2.9 (`Module not found`). Corregido a `../_shared/resend-webhook.ts`.
2. `scripts/lab-p02/lab-gateway.ts`: el proxy a PostgREST descartaba la query string (`url.search`), por lo que los filtros `.ilike()`/`.eq()` de supabase-js se ignoraban y la concurrencia se evaluó mal en el primer intento (ambas solicitudes marcadas duplicadas contra el ticket previo). Corregido para conservar `url.search`; laboratorio reiniciado limpio y corrida repetida.

**Limitaciones**: (a) `RESEND_WEBHOOK_SECRET` sigue ausente en producción (bloqueante P-01/H-01); (b) Storage del laboratorio es el double en memoria; (c) la idempotencia usa `email_id`/`Message-ID`, no `svix-id` como clave independiente; (d) la corrección del import no se ha desplegado; (e) `OPENROUTER_API_KEY` vacío en lab usa fallback de clasificación.

**Dictamen de la etapa**: **PASS** en laboratorio para autenticidad Svix, rechazo sin efectos secundarios, no duplicación e idempotencia concurrente (10/10 escenarios). El go-live de recepción de correo sigue condicionado al secret de producción y al despliegue autorizado de la función corregida.

No se realizó `db push`/`pull`, `migration repair`, ni cambios en producción. No se realizaron commits ni push.

### 10.10. P0.8 ETAPA 3.6.3 — Preparación final de despliegue H-01 (2026-12-28)

**Estado:** PREPARACIÓN (sin despliegue, sin secret, sin migraciones, sin Cron, sin commits ni push).

Detalle completo: `docs/imap-plan-despliegue-h01-p08.md`.

#### 10.10.1 Orden obligatorio

1. **Autorizar** creación/modificación de secrets y desplegar Edge Functions (solicitar al comité).
2. **Configurar** el secreto `RESEND_WEBHOOK_SECRET` con el valor oficial de Resend (`whsec_...`) vía `supabase secrets set RESEND_WEBHOOK_SECRET=<valor> --project-ref rpcivoqkuwwkyfmqprcz` (el valor se pega una sola vez; no se imprime ni se guarda en el repo ni en documentación).
3. **Desplegar** la función:
   ```bash
   supabase functions deploy receive-ticket-email --project-ref rpcivoqkuwwkyfmqprcz
   ```
   (usar `--yes` solo si el usuario ha aprobado el despliegue).
4. **Verificar** estado de la función: `verify_jwt = false` permanece; endpoint activo y responde.
5. **Confirmar** que `poll-imap-tickets` y Cron permanecen inactivos (no se activan en esta etapa).

#### 10.10.2 Comprobaciones post-despliegue (sin secretos en salida)

- `curl` sin cabecera `svix-*` → **401**.
- Firma inválida/incompleta/timestamp vencido/payload alterado/secret ausente → **401**, Δ=0 en tickets/claims/attachments/history/Storage.
- Notificación legítima de Resend (firma Svix válida) → **200** procesando correctamente.
- Logs sin el valor del secret (`secret_en_logs = false`).
- `poll-imap-tickets` y Cron permanecen inactivos.

#### 10.10.3 Rollback

- **Redeploy** versión previa de `receive-ticket-email` (`supabase functions deploy receive-ticket-email` con el código previo).
- **Reversión del secreto**: `supabase secrets unset RESEND_WEBHOOK_SECRET` → la función falla cerrado (401); no expone el endpoint público sin autenticidad.
- **No reabrir la vulnerabilidad**: no se recrea ninguna política permisiva de Storage; no se deshace el cierre de `file_size_limit` ni el `REVOKE` de `anon`. Si se revierte la función, el endpoint vuelve al estado público pre-parche (H-01) hasta que se reautorice el despliegue.

#### 10.10.4 Riesgos y ventana de exposición

- El endpoint `receive-ticket-email` es **público** (`verify_jwt = false`, URL derivable del bundle del frontend) mientras no se configure el secret y se despliegue la función corregida → riesgo H-01 (spoofing).
- Ventana de exposición: **hasta que ambos pasos estén hechos** (secret + deploy).
- Si se despliega sin secret, la función falla cerrado (401) para todo evento legítimo; no crea tickets pero el endpoint sigue accesible públicamente.

#### 10.10.5 Criterios de éxito

1. Secret `RESEND_WEBHOOK_SECRET` configurado sin imprimir el valor.
2. Función `receive-ticket-email` desplegada con `verify_jwt = false` y versión del working tree validado (hashes en el plan de despliegue).
3. Endpoint rechaza solicitudes sin firma → **401**.
4. Firma Svix válida → **200** con ticket.
5. Logs sin el valor del secret.
6. `poll-imap-tickets` y Cron permanecen inactivos.

## 7. Reconciliación definitiva de cada migración

|Migración|Estado en producción|Elementos verificados|Notas|
|---|---|---|---|
|**A (20261224004703)**|Aplicada|✓ Tablas: `imap_sync_cursor`, `imap_processed_messages`, `imap_excluded_message_ids`, `inbound_message_claims`, `imap_run_log`<br>✓ Columna `source_ref` en `tickets` con índice único `tickets_source_ref_uniq`<br>✓ Funciones: `claim_imap_sync`, `release_imap_sync`, `update_imap_observation`, `advance_imap_cursor`, `process_imap_message`, `claim_inbound_message`, `complete_inbound_message`, `fail_inbound_message` (SECURITY DEFINER, search_path=pg_catalog,public)<br>✓ Políticas RLS en 5 nuevas tablas (authenticated→SELECT, service_role→SELECT/INSERT/UPDATE, anon→REVOKE)<br>✓ `is_admin()` function creada y verificada|Migración A es la base IMAP. Todas las tablas y funciones están en producción.|
|**B (20261224005000)**|Aplicada|✓ Tabla `inbound_attachment_receipts` creada (FK→tickets.id)<br>✓ Índices: `status`, `message_id`, `ticket_attachments_ticket_path_uniq` en `ticket_attachments`<br>✓ `complete_inbound_message` redefinida para rechazar si receipts ≠ `metadata_saved`<br>✓ Función `diagnose_inbound_attachment_storage` creada|Migración B añade soporte para receipts de adjuntos. Todos los objetos están en producción.|
|**C (20261224203004)**|Aplicada|✓ Columna `observed_uidvalidity` en `imap_sync_cursor`<br>✓ Tabla `imap_uidvalidity_events` creada<br>✓ Índice `expires_at` en `imap_cutover_authorizations`|Migración C introduce el mecanismo de corte de un solo uso. Todos los objetos están en producción.|
|**D (20261224203005)**|Aplicada|✓ Columna `approval_token_hash` (text) añadida, `NOT NULL`, único (`approval_token_hash_uniq`)<br>✓ Columna `approval_token` eliminada (no existe)<br>✓ `consume_imap_cutover()` y `apply_imap_uidvalidity_recovery()` eliminadas<br>✓ `authorize_imap_cutover()` devuelve `approval_token` (text) y guarda `approval_token_hash`<br>✓ `update_imap_observation` redefinida (dedup de eventos UIDVALIDITY)<br>✓ `purge_imap_cutover_authorizations()` creada<br>✓ Revoca `authenticated` de SELECT en `imap_sync_cursor` y `imap_run_log`|Migración D es la fase de seguridad. El token claro está eliminado; solo el hash persiste.|
|**E (20261224203006)**|Aplicada|✓ Revoca `GRANT ALL` de `anon` sobre 5 tablas de Help Desk (`ticket_comments`, `ticket_history`, `ticket_attachments`, `contacts`, `helpdesk_clients`)<br>✓ `DO block` verifica que `anon` no tiene privilegios en esas tablas|Migración E endurece el modelo de seguridad. Los privilegios de `anon` están revocados.|

**Estado global**: Todas las migraciones (A-E) están registradas en `supabase_migrations.schema_migrations` y los objetos requeridos están presentes en producción. La única limitación es que la verificación remota de `supabase_migrations.schema_migrations` requiere `SUPABASE_ACCESS_TOKEN` (actualmente ausente en este entorno).

## 8. Próximos pasos

1. **Validación remota**: Operadores con `SUPABASE_ACCESS_TOKEN` ejecutarán el Anexo A (consultas de solo lectura) para confirmar migraciones, esquema y presencia de secrets.
2. **Prueba controlada**: Ejecutar `scripts/activar-cron-imap.sql` en laboratorio con credenciales de Cloudinary y validar F5.
3. **Aprobación**: Solicitar autorización de despliegue controlado ante responsables técnico y de negocio.
4. **Despliegue**: Ejecutar despliegue controlado con aprobación, iniciar cron de polling y monitorear indicadores (§12).
5. **Cierre**: Documentar resultados definitivos en matriz de riesgos y checklist de autorización.

---

## 9. Próximos pasos recomendados

1. **Validación remota**: Ejecutar consultas de solo lectura del Anexo A contra `rpcivoqkuwwkyfmqprcz` para clasificar migraciones A–D y confirmar esquema y secrets.
2. **Validación F5**: Configurar Cloudinary en laboratorio y ejecutar `validate-all.sh` con F5 habilitado para verificar integración real.
3. **Autorización**: Presentar informe P0.6 y solicitar aprobación para despliegue controlado.
4. **Activación incremental**: Una vez autorizada, ejecutar fases A→F del plan P0.3, monitorear indicadores (§12) y registrar resultados en matriz de riesgos.

---

### Anexo A — Consultas de solo lectura para clausular migraciones y esquema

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
SELECT proname, proconfig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proconfig IS NOT NULL;

-- 6) grants de anon en tablas helpdesk/IMAP
SELECT grantee, table_name, privilege_type
 FROM information_schema.table_privileges
 WHERE table_schema='public' AND grantee='anon'
 AND table_name IN ('ticket_comments','ticket_history','ticket_attachments','contacts',
                     'helpdesk_clients','inbound_message_claims','imap_sync_cursor',
                     'imap_run_log','imap_cutover_authorizations','imap_uidvalidity_events',
                     'inbound_attachment_receipts','imap_processed_messages','imap_excluded_message_ids');

```

La evidencia resultante se registra en el informe final como **clasificación A/B/C/D/E/F por migración**.

---

## 10. P0.8 ETAPA 3.1 — Cierre de trazabilidad y preparación de go-live (2026-12-27)

### 10.1. Recuperación de trazabilidad de `ticket_email_settings` (TAREA A) — CERRADO

- El archivo `supabase/migrations/20261223120000_ticket_email_settings.sql` **sí existe en el repositorio**. La documentación previa (§5.1 y `docs/imap-laboratorio-pruebas-practicas-p08.md` §5.1) que lo reportaba como inexistente quedó **desactualizada**.
- **Procedencia**: commit `fff03b4` — "feat: permitir activar o desactivar los correos de tickets" (y checkpoint `545a922`). El working tree coincide byte a byte con el commit (`git diff` limpio).
- **SHA-256 (local)**: `1b4c9ccad33f3e358cbf77c1e4df6188249b27b522584df6a5f74baa43a0c68b`
- **SHA-256 (respaldo `/tmp/opencode/p08/temp_backup/20261223120000_ticket_email_settings.sql`)**: `1b4c9ccad33f3e358cbf77c1e4df6188249b27b522584df6a5f74baa43a0c68b` → **coincidencia exacta**.
- **Clasificación en producción (heredada de P0.6.1)**: **B** — la versión local no está registrada en el historial remoto, pero el efecto ya está satisfecho en producción vía la versión `20261223202120` (misma tabla `ticket_email_settings`, mismas columnas y políticas). **No se debe volver a aplicar** la local; solo registrar la equivalencia en el despliegue autorizado.
- El archivo no se alteró, no se reconstruyó, no se creó ninguna migración sustitutiva y no se modificó el historial de migraciones.

### 10.2. Reconciliación F6/F7 (TAREA B) — CERRADO

| Fallo histórico (P0.5) | Causa raíz | Corrección (P0.5.1) | Verificación (P0.6) | Relación con T6–T9 (ETAPA 2C.2) | Estado final |
|---|---|---|---|---|---|
| **F6** — Folio `undefined` al procesar webhook Resend (fallo de escenario por dedup con `email_id` ya procesado) | La respuesta al webhook no propagaba el folio asignado por el trigger; el replay con el mismo `email_id` deduplicaba sin reportar el folio | `receive-ticket-email/index.ts`: captura explícita `ticketData.ticket_number = newTicket.ticket_number` (~línea 1118/1155); bloque F6 de claims (`claim_inbound_message` con `channel='resend'`, ~líneas 684–700); `complete_inbound_message` con `p_ticket_id` (~línea 1183) | **PASA**: firma Svix válida → ticket con folio del trigger; firma inválida/expirada → 400; replay → no duplica; sin `email_id` → claim `resend:<id>`; mismo Message-ID IMAP+Resend → un solo ticket (`cross_channel_duplicate`) | Las pruebas T6–T9 de la ETAPA 2C.2 **no re-prueban F6**: validan el mecanismo de Storage/receipts/cursor del canal IMAP. La corrida 2C.2 registró un fallo de escenario puntual en F6 (folio por trigger `undefined`) por reutilización de `email_id` del laboratorio — **falacia de escenario, no defecto del código**, ya explicado y corregido en P0.5.1/P0.6 | **CORREGIDO** — no permanece como pendiente |
| **F7** — `EACCES` sobre `dovecot-uidlist` y UIDVALIDITY sin reflejar cambios tras reinicio | El archivo pertenece a uid 5000 (Dovecot) y Dovecot almacena UIDVALIDITY en metadatos internos además del `dovecot-uidlist` | Procedimiento seguro documentado: detener Dovecot → modificar `dovecot-uidlist` con `sed` **desde el contenedor** → reiniciar → verificar con `doveadm mailbox status` | **PASA**: cambio efectivo de UIDVALIDITY → el edge responde 409 `uidvalidity_cambio`; evento en `imap_uidvalidity_events`; token de corte de un solo uso; lock concurrente rechazado (`sin_lock`, token intacto) | T9 confirma el control condicional del cursor con receipts pendientes, pieza que F7 usa; el cambio de UIDVALIDITY no se re-ejecutó en 2C.2 (el fallo puntual de esa corrida fue por forzar UIDVALIDITY con el lab levantado — hallazgo de procedimiento ya documentado en §5.3) | **CORREGIDO** — no permanece como pendiente |

**Conclusión**: F6 y F7 quedan **cerrados con evidencia** (P0.5.1 + P0.6). Los fallos reaparecidos en la corrida 2C.2 fueron fallos de **escenario del laboratorio** (datos reutilizados y maildir manipulado en caliente), no regresiones del código. No hay pruebas F6/F7 pendientes de depuración que bloqueen el expediente; sí queda documentado como procedimiento operativo el modo correcto de variar UIDVALIDITY en el laboratorio (§5.3).

> ⚠️ **Acotación registrada en la ETAPA 3.5**: la columna «Verificación (P0.6)» de la fila
> **F6** afirma que «firma inválida/expirada → 400». **Contra el código actual esa afirmación
> es falsa**: `receive-ticket-email` corre con `verify_jwt = false` y **nunca** invoca
> `verifyResendWebhookSignature` (`supabase/functions/_shared/resend-webhook.ts`, que sí existe
> y está unit-tested en `tests/resendWebhook.test.ts`); su **único** camino de rechazo es el
> `400` de `receive-ticket-email:783` (payload sin remitente). Es decir, lo que la ETAPA 3.5
> verificó como **preexistente y nunca implementado** es la **verificación de firma Svix**, no
> el dedup cross-canal ni el folio por trigger (que sí están corregidos). La verificación de
> firma queda como pendiente **bloqueante P-01** de la ETAPA 3.5
> (`docs/imap-revision-final-adjuntos-p08.md` §4.1).

### 10.3. Cierre de T5 (TAREA C) — **CERRADO CON EVIDENCIA INSTRUMENTADA (ETAPA 3.2)**

> **Estado actual**: T5 pasó de *BLOCKED por entorno* a **PASS por ejecución instrumentada**. La suite `tests/ticketAttachmentService.test.ts` (27 casos) se ejecutó en el repositorio con mocks de Supabase: **27/27 PASS** con el código corregido y **15/27 FAIL contra el código original**, lo que prueba que el bypass existía y que la suite lo detecta. Detalle completo en `docs/imap-cierre-t5-web-p08.md`.

#### 10.3.1 Inspección inicial (ETAPA 3.1) — estado anterior

Inspección de `src/services/ticketAttachmentService.ts` (método `addAttachment`, líneas 19–89):

- `MAX_BYTES = 20 * 1024 * 1024` (20 MB = 20,971,520 bytes); la comparación es `file.size > MAX_BYTES` → un archivo **exactamente de 20 MB pasa la validación** (límite inclusivo), aunque el mensaje de error diga "menor a 20MB".
- Orden de validación: primero MIME (`ALLOWED_TYPES.includes(file.type)`), luego tamaño.
- Mensajes exactos: `"Tipo de archivo no permitido"` y `"El archivo debe ser menor a 20MB"`.
- **La ruta web NO validaba extensiones bloqueadas** (solo MIME); el bloqueo por extensión existía únicamente en la ruta IMAP (`IMAP_BLOCKED_EXTENSIONS` en `supabase/functions/_shared/imap-limits.ts`). Brecha confirmada por ejecución en la ETAPA 3.2.

#### 10.3.2 Escenarios: preparado (ETAPA 3.1) vs. resultado real (ETAPA 3.2)

| # | Escenario | Entrada | Resultado esperado (ETAPA 3.1) | **Resultado real (ETAPA 3.2)** | Mensaje |
|---|---|---|---|---|---|
| T5-1 | Archivo inferior a 20 MB | PNG de 1 MB, `image/png` | Pasa validación; continúa a subida | ✅ **PASS** — `upload` invocado 1 vez, historial registrado | — |
| T5-2 | Archivo exactamente de 20 MB | `file.size = 20,971,520` bytes, MIME permitido | Pasa validación (`>` estricto, no `>=`) | ✅ **PASS** — se acepta (límite inclusivo, **sin cambios**) | — |
| T5-3 | Archivo superior a 20 MB | `file.size = 20,971,521` bytes | Rechazado antes de subir | ✅ **PASS** — rechazado sin `upload` ni historial | `"El archivo debe ser menor a 20MB"` |
| T5-4 | MIME no permitido | `application/x-msdownload` | Rechazado antes de subir | ✅ **PASS** — rechazado | `"Tipo de archivo no permitido"` |
| T5-5 | Extensión bloqueada con MIME engañoso | `virus.exe` con `type: "application/pdf"` | **Pasa la validación actual** — brecha | ✅ **PASS (brecha corregida)** — antes se aceptaba y persistía; ahora se rechaza | `"Extensión de archivo no permitida"` |
| T5-6 | Mensajes de validación | Casos T5-3 y T5-4 | `Error` con los textos exactos; `TicketAttachments.tsx` los convierte en toast `"Error al subir archivos"` | ✅ **PASS** — los dos textos se conservan sin cambios | Ver T5-3/T5-4 |
| T5-7 | Extensión no permitida con MIME permitido | `datos.xyz` con `application/pdf` | (no contemplado) | ✅ **PASS** — rechazado | `"Extensión de archivo no permitida"` |
| T5-8 | Sin extensión / extensión ambigua | `README`, `reporte.`, `respaldo.tar.gz` | (no contemplado) | ✅ **PASS** — política *fail-closed*, rechazados | `"El archivo debe incluir una extensión válida"` / `"Extensión de archivo no permitida"` |
| T5-9 | Nombre manipulado / doble extensión | `factura.exe.pdf`, `factura.pdf.exe`, `../../etc/cron.d/virus.exe`, homoglifo `pеf` | (no contemplado) | ✅ **PASS** — los cuatro rechazados | `"Extensión de archivo no permitida"` |
| T5-10 | Ejecutable renombrado a `.pdf` | `factura.pdf` con contenido `MZ…` | (no contemplado) | ✅ **PASS** — rechazado por firma de contenido incoherente | `"El contenido del archivo no corresponde con su tipo declarado"` |

#### 10.3.3 Cambios aplicados (ETAPA 3.2)

| Archivo | Cambio |
|---|---|
| `src/services/attachmentPolicy.ts` (nuevo) | Política de adjuntos web: MIME + tamaño (20 MB, inclusivo) + extensión (lista blanca, bloqueo de ejecutables, coherencia extensión/MIME) + firma de contenido. Sin dependencias |
| `src/services/ticketAttachmentService.ts` | `addAttachment` delega la validación al módulo de política (mensajes de tamaño y MIME **sin cambios**); `addAttachmentCloudinary` vuelve a validar para que ese punto de entrada no permita saltarse la política |
| `tests/ticketAttachmentService.test.ts` (nuevo) | 27 casos con mocks de Supabase (`vi.hoisted` + `vi.mock`), patrón de `tests/portal.test.ts` |

**No se modificaron los límites actuales** (20 MB web / 10 MB IMAP). La lista de extensiones bloqueadas de la ruta web quedó **alineada** con `IMAP_BLOCKED_EXTENSIONS` de la ruta IMAP.

#### 10.3.4 Evidencia de ejecución

```bash
$ npx vitest run tests/ticketAttachmentService.test.ts --reporter=verbose
 Test Files  1 passed (1)
      Tests  27 passed (27)

# Regresión (código original restaurado temporalmente):
$ git checkout -- src/services/ticketAttachmentService.ts
$ npx vitest run tests/ticketAttachmentService.test.ts
 Test Files  1 failed (1)
      Tests  15 failed | 12 passed (27)
# → 15 rechazos que antes eran aceptados ("promise resolved instead of rejecting")

# Suite completa (no afectación de otros flujos):
$ npx vitest run
 Test Files  2 failed | 40 passed (42)
      Tests  2 failed | 411 passed (413)
# → los 2 fallos (ticketEmailTemplates, transferService) son preexistentes y ajenos a T5

$ npx tsc -p tsconfig.app.json --noEmit   # 127 errores preexistentes, NINGUNO en archivos de T5
$ npx oxlint src/services/attachmentPolicy.ts src/services/ticketAttachmentService.ts tests/ticketAttachmentService.test.ts
(no output, exit code 0)
$ npm run build                             # ✓ built in 3.60s
```

**Requerimiento de frontend real (pendiente, no bloquea T5)**: la verificación end-to-end (upload real a Storage/Cloudinary con sesión) requiere la app web desplegada; queda pendiente para el operador en ambiente de pruebas, junto con la validación en el servidor, que es la frontera de seguridad real (el control del cliente no es una garantía).

### 10.4. Verificación final de Edge Functions (TAREA D) — SOLO LECTURA

| Verificación | Resultado | Evidencia |
|---|---|---|
| Versión desplegada de `poll-imap-tickets` | **No desplegada en producción** | P0.6.1: `curl OPTIONS` → 404; ausente de las 41 funciones activas (`q_functions_list.json`). Sin `SUPABASE_ACCESS_TOKEN` en este entorno no se puede re-verificar remotamente; se hereda la evidencia P0.6.1/P0.7 |
| Comparación código local vs esperado | **Coincide con HEAD del repo** | `supabase/functions/poll-imap-tickets/index.ts` (35 KB, 894 líneas) leído completo: incluye corrección F5-13 (`hadBlockedAttachments` → rechazo total antes de `process_imap_message`), sanitización `sanitizeForLog`, cutover por token `x-imap-cutover-token`, y `advance_imap_cursor` solo tras evidencia |
| Configuración JWT | `verify_jwt = true` | `supabase/config.toml` §functions.poll-imap-tickets; internamente exige `rol === "service_role"` vía `autorizarLlamada` (edge-auth) |
| Dependencias RPC | **Todas presentes en producción** (tras migraciones A–E) | `claim_imap_sync`, `release_imap_sync`, `update_imap_observation`, `advance_imap_cursor`, `process_imap_message`, `claim_inbound_message`, `complete_inbound_message`, `fail_inbound_message`, `apply_imap_cutover` — verificadas por la tabla §7 (reconciliación definitiva) |
| Procesamiento no iniciado | **Confirmado por diseño y por estado** | Función no desplegada → no hay corridas; `imap_run_log` no puede tener corridas `running`; ninguna escritura ejecutada desde este entorno |
| Cursor sin inicializar | **Confirmado** | `is_initialized` solo se pone en `true` dentro de `apply_imap_cutover` (migración D), que exige token de corte consumido; no se ejecutó ningún corte. La función responde 409 `cursor_no_inicializado` en modo incremental sin corte previo |
| Ausencia de Cron IMAP | **Confirmado** | `config.toml` declara "No se activa ningún Cron aquí"; `scripts/activar-cron-imap.sql` existe pero no se ejecutó; P0.7 no registró schedules activos |
| Presencia de `RESEND_WEBHOOK_SECRET` | **AUSENTE en producción** (bloqueante) | P0.6.1/P0.7: `supabase secrets list` → `RESEND_WEBHOOK_SECRET` ausente (solo `RESEND_API_KEY` presente). En laboratorio existe (efímero, `lab.env`), **su valor no fue leído ni impreso** en esta etapa |

**No se desplegó nada ni se modificaron secrets** en esta etapa.

### 10.5. Matriz de pendientes cerrados y abiertos (consolidada)

| Ítem | Estado | Comentario |
|---|---|---|
| Recuperación `20261223120000_ticket_email_settings.sql` | ✅ CERRADO | Existe en repo y respaldo; SHA-256 idéntico; clasificación B en producción (equiv. `20261223202120`); no re-aplicar |
| F6 (webhook Resend / dedup cross-canal) | ✅ CERRADO | Corregido P0.5.1, verificado P0.6; fallos 2C.2 fueron de escenario, no regresión |
| F7 (UIDVALIDITY / cortes / cursores) | ✅ CERRADO | Procedimiento validado; fallo 2C.2 fue de procedimiento de laboratorio |
| T6–T9 (Storage, receipts, cursor) | ✅ CERRADO | PASS con evidencia ejecutada en laboratorio (ETAPA 2C.2) |
| F5-13 (adjuntos bloqueados) | ✅ CERRADO | Corregido en ETAPA 2C.1 y verificado en corrida 2C.2 |
| Verificación Edge `poll-imap-tickets` | ✅ CERRADO (solo lectura) | No desplegada (esperado); JWT y RPCs verificados |
| T5 (límite web 20 MB) | ✅ CERRADO (ETAPA 3.2) | Suite instrumentada en el repositorio: 27/27 PASS; bypass de extensión confirmado por regresión (15/27 FAIL contra el código original) y corregido. Detalle en `docs/imap-cierre-t5-web-p08.md` |
| `RESEND_WEBHOOK_SECRET` en producción | ⚠️ ABIERTO (bloqueante) | Ausente según P0.6.1/P0.7; requiere configuración con autorización |
| Credenciales Cloudinary (o decisión de Storage) | ⚠️ ABIERTO | Integración real no validada en laboratorio |
| Política unificada de límites 10 MB vs 20 MB | ⚠️ ABIERTO | Doble política documentada; decisión pendiente (T5 no modificó ningún límite) |
| Validación de adjuntos en el servidor (no solo cliente) | ✅ CERRADO (ETAPA 3.4) | Cerrado el bypass: `storage.objects` sin política de INSERT para el bucket, Edge Function `upload-ticket-attachment` con `verify_jwt = true` que valida identidad → autorización (`portal_can_view_ticket` con el JWT del usuario) → existencia → política del archivo antes de cualquier escritura privilegiada. Bypass **reproducido y cerrado** en PostgreSQL aislado. Detalle en `docs/imap-cierre-bypass-adjuntos-p08.md` |
| Prueba de paridad entre política web e IMAP | ✅ CERRADO (ETAPA 3.4) | Fuente única: `supabase/functions/_shared/attachment-policy.ts` con dos perfiles (web / correo entrante). Criterios de seguridad idénticos; las diferencias de perfil (MIME, tamaño, extensión) documentadas y verificadas. Suite `tests/attachmentPolicyParity.test.ts` (31/31) |
| Verificación end-to-end de T5 con frontend real | ⚠️ ABIERTO | Requiere app desplegada y sesión; los mocks no sustituyen la interfaz real. La ETAPA 3.4 sí aporta el punto de entrada real (`upload-ticket-attachment`) y los 12 escenarios manuales de aceptación (`docs/imap-cierre-bypass-adjuntos-p08.md` §7) |
| `migrate-ticket-images` deja objetos huérfanos (sin fila de metadatos) | ⚠️ ABIERTO (nuevo, ETAPA 3.4) | Backfill puntual fuera del flujo normal; escribe en una ruta que no empieza por `tickets/`. Recomendación: retirarlo en favor de `migrate-ticket-html-to-cloudinary` |
| Validación remota con `SUPABASE_ACCESS_TOKEN` | ⚠️ ABIERTO | Anexo A pendiente de ejecutar por operadores con token |

### 10.6. Dictamen de preparación para go-live

**APTO PARA SOLICITAR APROBACIÓN ORGANIZACIONAL** del inicio de recepción IMAP, condicionado a:

1. Configurar `RESEND_WEBHOOK_SECRET` en producción (bloqueante para validación Svix del webhook).
2. Decidir y configurar Cloudinary **o** declarar oficialmente el fallback a Supabase Storage.
3. Ejecutar la validación remota del Anexo A con `SUPABASE_ACCESS_TOKEN` (solo lectura).
4. ~~Ejecutar la suite instrumentada de T5 (mocks)~~ → **CUMPLIDO en la ETAPA 3.2** (27/27 PASS; ver `docs/imap-cierre-t5-web-p08.md`). **CUMPLIDO en la ETAPA 3.4**: la validación en el servidor existe (`upload-ticket-attachment`), el bypass está cerrado y verificado en PostgreSQL aislado, y la paridad web ↔ correo entrante está probada. **Pendiente**: verificación con frontend real en ambiente de pruebas y validación remota de las políticas (Anexo A).
5. Definir la política unificada de límite de adjuntos (10 MB vs 20 MB). **Nota ETAPA 3.4**: la ETAPA no unifica los límites (se conservan por decisión de negocio ya documentada) y los fija en **perfiles explícitos** del módulo compartido: web 20 MB, correo entrante 10 MB.
6. **Desplegar en orden**: (a) Edge Function `upload-ticket-attachment` + `supabase config push`; (b) frontend; (c) migración `20261228120000_cerrar_escritura_directa_adjuntos.sql`. Aplicar la migración antes de desplegar la función deja los adjuntos sin subida. Procedimiento completo en `docs/imap-cierre-bypass-adjuntos-p08.md` §6.

**Aprobaciones organizacionales requeridas**: (a) aprobación técnica del comité para el despliegue controlado de Edge Functions; (b) aprobación de negocio para iniciar la recepción de correo en `soporte@komanda.mx`; (c) autorización explícita para crear/modificar secrets y activar el schedule de polling.

---

### 10.7. P0.8 ETAPA 3.4 — Cierre del bypass de adjuntos (2026-12-28)

**Motivo**: la ETAPA 3.2 dejó abierto un pendiente explícito —«la política de
adjuntos es del lado del cliente; un cliente modificado puede escribir directo
en el bucket»— y la auditoría de frontera lo demostraba.

**Bypass (reproducido en PostgreSQL aislado, estado previo)**: la política
`storage.objects` "Portal: staff y cliente suben adjuntos a sus tickets"
(`20261022000001:302-315`) admitía **cualquier objeto** para un usuario
autenticado. Con solo un JWT de usuario, un `POST
/storage/v1/object/ticket-attachments/tickets/<id>/payload.exe` entraba al
bucket sin validación de MIME, tamaño, extensión ni firma.

**Corrección aplicada en el repositorio**:

| Pieza | Qué hace |
|---|---|
| `supabase/functions/_shared/attachment-policy.ts` | Fuente **única** de la política de adjuntos, con dos perfiles (web / correo entrante). Mecanismos compartidos: extensiones ejecutables bloqueadas, MIME, tabla de firmas, saneo y ruta canónica |
| `supabase/functions/_shared/attachment-upload.ts` | Orquestación ** pura y testeable: identidad → autorización → existencia → política → subida → metadatos (con compensación) → historial |
| `supabase/functions/upload-ticket-attachment/index.ts` | Edge Function (`verify_jwt = true`). La autorización la decide la BD: `portal_can_view_ticket(uuid)` invocada **con el JWT del propio usuario** |
| `supabase/migrations/20261228120000_cerrar_escritura_directa_adjuntos.sql` | Elimina las políticas de `INSERT` sobre el bucket; cierra el `INSERT` directo en `ticket_attachments`; añade `chk_ticket_attachments_file_path`; fija `file_size_limit = 20 MB`; verifica el resultado y aborta si queda alguna escritura |
| `src/services/ticketAttachmentService.ts` | El navegador ya no escribe en Storage: invoca la función y propaga el motivo del rechazo |
| `create-portal-ticket`, `receive-ticket-email` | Aplican el módulo compartido (el webhook de correo **no validaba nada**) |

**Evidencia ejecutada**: bypass reproducido y cerrado en PostgreSQL 16.16
aislado (`bash scripts/test-adjuntos-aislado.sh`, `exit = 0`; **18 escenarios
etiquetados**: 2 de demostración del bypass en el estado previo + 16 de
aceptación A1–A11 con los sub-casos A3b/A7b/A7c/A10b/A10c — la cifra «15
escenarios» de una versión anterior de este §10.7 era imprecisa y se corrige
aquí); suite Vitest 479/481 (los 2 fallos son preexistentes y ajenos, ver
§6.3 de la ETAPA 3.2); build y lint sin regresiones.

**Estado**: **CERRADO a nivel de código**. Pendiente: despliegue ordenado
(función → frontend → migración) y los 12 escenarios manuales de §7 de
`docs/imap-cierre-bypass-adjuntos-p08.md`.

---

### 10.8. P0.8 ETAPA 3.5 — Revisión final de seguridad y preparación del despliegue (2026-12-28)

**Motivo**: la ETAPA 3.4 cerró el bypass a nivel de código, pero no había pasado por una
**revisión de seguridad independiente** del resultado ni por la **preparación formal del
despliegue** (periodo de exposición, controles operativos, reversión). Esta etapa cubre ambas,
sin ejecutar nada contra producción.

**Método**: revisión línea por línea de la Edge Function, el orquestador, la política
compartida, las tres rutas de carga, las 181 migraciones (trazado de **todas** las políticas
`storage.objects` y `public.ticket_attachments`), el Service Worker y el cliente web;
reejecución del laboratorio PostgreSQL aislado y de la suite Vitest; y preparación de los 12
escenarios manuales de aceptación.

**Dictamen**: **PASS CON UN BLOQUEANTE AJENO AL CIERRE DEL BYPASS**.

| Punto | Estado |
|---|---|
| Cierre de la escritura directa al bucket | ✅ **CERRADO** (18 escenarios en PostgreSQL 16.16 aislado, `exit = 0`) |
| Cierre de la inserción directa de metadatos | ✅ **CERRADO** (A8/A9 + trazado de políticas) |
| Autorización real sobre el ticket antes de escribir | ✅ **CERRADO** (`portal_can_view_ticket` con el JWT del usuario) |
| Ausencia de operaciones privilegiadas antes de autorizar | ✅ **CERRADO** (orden congelado y probado) |
| Validación server-side del contenido (MIME/tamaño/extensión/firma) | ✅ **CERRADO** (fuente única, 3 rutas) |
| Compensación Storage↔metadata | ⚠️ **PARCIAL** — sí en la ruta web; **no** en webhook ni portal (H-03) |
| **Autenticidad del webhook de Resend** | ❌ **BLOQUEANTE** — el verificador Svix existe (`_shared/resend-webhook.ts`, `tests/resendWebhook.test.ts`) pero **nunca se conectó** a `receive-ticket-email`, que corre con `verify_jwt = false` y solo tiene **un** camino de rechazo (400 por payload sin remitente). El endpoint es **público** y su URL es derivable del bundle del frontend (H-01) |
| Regresiones en `receive-ticket-email` y `create-portal-ticket` | ✅ **NINGUNA** (479/481 Vitest; los 2 fallos son preexistentes y ajenos) |
| Secuencia de despliegue | ✅ **APTA** (función → frontend → migración), con controles C-1…C-7 y condiciones D-1…D-7 |

**Corrección documental asociada**: la tabla de la fila **F6** (§10.2) afirma que «firma
Svix válida → ticket con folio del trigger; **firma inválida/expirada → 400**». Contra el
código actual esa afirmación es **falsa** (la función no lee las cabeceras `svix-*`; el único
400 está en `receive-ticket-email:783`, por payload sin remitente). Se conserva la tabla como
registro histórico de la corrida P0.6, pero **el estado “CORREGIDO — no permanece como
pendiente” de la fila F6 queda acotado**: lo corregido fue el **dedup cross-canal y el folio
por trigger**, **no** la verificación de firma, que **nunca estuvo implementada** y sigue
como **P-01/bloqueante** de la ETAPA 3.5.

**Hallazgos** (13 en total, con severidad y clasificación): H-01 webhook sin autenticar
(🔴 bloqueante) · H-02 `get-cloudinary-signature` firma `itsm-images/` para cualquier usuario
autenticado (🟠, condicionante del despliegue D-2) · H-03 compensación ausente en webhook y
portal · H-04 log del payload completo · H-05 `deleteTicket` no borra objetos · H-06
`migrate-ticket-images` · H-07 `DELETE` de Storage excluye a `owner` · H-08 autoverificación
de la migración · H-09 la migración no verifica el cierre del `INSERT` de metadatos · H-10
tope global de Storage · H-11 techo efectivo del cuerpo HTTP · H-12 CORS `*` · H-13 `UPDATE`
de `file_path` por un admin.

**Pendientes residuales**: 16 en total — **1 bloqueante** (P-01/H-01) · **5 riesgos aceptados**
(H-07, H-10, H-11, H-13 y el Anexo A, que depende de token) · **10 mejoras posteriores** (P-02 a
P-05, P-07, P-08, P-11, P-13 a P-15) · además, **2 dependencias de autorización externa**
(crear `RESEND_WEBHOOK_SECRET` en producción y el `SUPABASE_ACCESS_TOKEN` del Anexo A).

**Despliegue**: periodo de exposición dimensionado (la política de `INSERT` historic permanece
abierta hasta el paso 3 de la secuencia); controles operativos C-1…C-7; **reversión que no
reabre la vulnerabilidad** (no recrear la política permisiva; revertir el frontend es seguro
porque queda *fail-closed*). Los **12 escenarios manuales** quedan preparados con comandos
reproducibles.

**Documento**: `docs/imap-revision-final-adjuntos-p08.md` (matriz de seguridad de los 10 puntos
del encargo, 18 escenarios de laboratorio inventariados, 12 escenarios manuales preparados,
secuencia de despliegue, exposición, rollback, riesgos y dictamen).

**Restricciones respetadas**: no se desplegó ninguna Edge Function, no se aplicó ninguna
migración, no se modificó producción, no se cambiaron secrets, no se modificó Storage remoto,
no se activó Cron ni polling, no se procesaron correos, no se hicieron commits ni push. **No se
modificó ningún archivo del producto**: las únicas escrituras son los tres documentos de esta
etapa.

---

*Documento actualizado como parte de la P0.8 ETAPA 3.4 del ITSM - Gestión de Servicios de Komanda (cierre del bypass de adjuntos) y de la P0.8 ETAPA 3.5 (revisión final de seguridad). Expediente de aprobación: `docs/imap-expediente-aprobacion-go-live-p08.md`. Cierre de T5: `docs/imap-cierre-t5-web-p08.md`. Cierre del bypass: `docs/imap-cierre-bypass-adjuntos-p08.md`. Revisión final: `docs/imap-revision-final-adjuntos-p08.md`. Diseño: `docs/imap-diseno-bypass-adjuntos-p08.md`. No se realizaron commits ni push.*
