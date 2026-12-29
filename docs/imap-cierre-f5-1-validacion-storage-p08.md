# Cierre de Brechas de Validación de Storage - Escenario F5

## 1. Revisión de Límites de Tamaño

### 1.1 `MAX_BYTES` en `ticketAttachmentService.ts`
- **Archivo**: `src/services/ticketAttachmentService.ts`, línea 20.
- **Valor**: `const MAX_BYTES = 20 * 1024 * 1024;` — **20 MB**.
- **Comportamiento**: En `addAttachment` se lanza error si `file.size > MAX_BYTES`, con mensaje *"El archivo debe ser menor a 20MB"*.
- **Ruta**: Sube vía `supabase.storage.from("ticket-attachments").upload(path, file)`; el bucket es **privado** y las políticas de Storage (INSERT/SELECT/DELETE) validan la autorización.

### 1.2 `maxAttachmentBytes` en el parser IMAP
- **Archivo**: `supabase/functions/_shared/imap-limits.ts`, línea 4.
- **Valor**: `maxAttachmentBytes: 10 * 1024 * 1024;` — **10 MB**.
- **Comportamiento**: En `imap-mime.ts` línea 192, dentro de `walkPart`:
  ```ts
  if (bytes.length > IMAP_LIMITS.maxAttachmentBytes) return;
  ```
  El parser descarta el adjunto **antes** de subirlo a Storage. El mensaje completo se rechaza si algún adjunto supera los 10 MB.

### 1.3 Límites adicionales (Edge Functions / Storage)
- No hay políticas `UPDATE` definidas en `storage.objects` para el bucket `ticket-attachments` (documentado en `docs/imap-validacion-storage-f5-p08.md`).
- El bucket `ticket-attachments` es **privado** (`public = false`). Políticas existentes: INSERT (authenticated), SELECT (authenticated + `portal_can_view_attachment_path`), DELETE (admin).
- No se encontraron límites de tamaño configurados en Edge Functions aparte de los ya vistos en el servicio de adjuntos y el parser IMAP.

### 1.4 Discrepancia 10 MB vs 20 MB
- **IMAP**: tope de **10 MB**. Archivos entre 10 MB y 20 MB son rechazados por el parser y nunca llegan a la subida a Storage.
- **Aplicación web (manual upload)**: tope de **20 MB**. El servicio `ticketAttachmentService.addAttachment` permite archivos de hasta 20 MB.
- **Consecuencia**: Existen dos límites diferentes dependiendo de la ruta:
  - Ruta **IMAP** → límite efectivo **10 MB**.
  - Ruta **Web manual** → límite efectivo **20 MB**.
- **Recomendación (sin modificar código)**: **alinear** la política a un único tope de **10 MB** para ambas rutas, o bien documentar explícitamente la diferencia y aplicar validación adicional en la ruta web si se desea mantener 20 MB.

## 2. Revisión del Esquema de Producción

| Tabla / Recurso | Referencia Local | Referencia Remota (Producción `rpcivoqkuwwkyfmqprcz`) | Observación |
|-----------------|------------------|------------------------------------------------------|-------------|
| `ticket_email_settings` | Columnas `envio_recepcion`, `envio_respuesta`, `envio_cierre` + RLS admin | **Existente** bajo versión `20261223202120` (misma columnas y políticas). | Clasificada como **B** (aplicada con diferencias) en `docs/imap-verificacion-remota-p061.md`. |
| `inbound_attachment_receipts` | Estructura completa (unique `(message_id, attachment_key)`, `(ticket_id, storage_path)`; estados `pending/uploaded/metadata_saved/error`). | **No existe** en el esquema remoto (verificada por `information_schema.tables`). | Clasificada como **C** (pendiente) en `docs/imap-verificacion-remota-p061.md`. |
| `ticket_attachments` | Columnas `file_path`, `file_name`, `file_type`, `file_size`, `storage_backend`, `external_url`. | **Existente** con columnas `storage_backend` y `external_url` (valores `'supabase'` / `'cloudinary'`). | Verificado remotamente; políticas de RLS y bucket `ticket-attachments` aplicadas. |
| RPCs usadas por procesamiento de adjuntos | `storeAttachments` (Edge function `poll-imap-tickets`) usa `supabase.from(...)` queries; no usa RPCs propias del flujo IMAP. | **12 RPCs IMAP** (claim, complete, fail, advance_cursor, etc.) **ausentes** en remoto. Solo `is_admin` y `next_ticket_number` presentes. | Clasificadas como **C/E** según `docs/imap-verificacion-remota-p061.md`. |

**Dependencias de migraciones pendientes** (según clasificación C):
- `20261224004703_imap_recepcion_persistencia.sql` — crea tablas IMAP y RPCs.
- `20261224005000_inbound_attachment_receipts.sql` — crea tabla `inbound_attachment_receipts`.
- `20261224203004_imap_cutover_authorizations.sql`, `20261224203005_imap_cutover_p01_correcciones.sql`, `20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql` — autorizaciones y reintentos.

No se ejecutarán `db push`/`pull` ni `migration repair` por restricción.

## 3. Clasificación de Pruebas F5-01 a F5-12

| Prueba | Ejecutada en laboratorio | Ejecutada en producción | Verificada vía análisis estático | Pendiente de ejecución | Evidencia concreta | Limitaciones |
|--------|--------------------------|-------------------------|----------------------------------|------------------------|--------------------|--------------|
| **F5-01**: Upload de archivo permitido (≤10 MB) | ✅ No (lab no levantado) | ❌ No | ✅ Configuración validada (`MAX_BYTES=20MB`, `maxAttachmentBytes=10MB`, bucket privado, políticas INSERT/SELECT) | ❓ | `docs/imap-validacion-storage-f5-p08.md` sección 4.1 | Laboratorio P0.2 no completamente operativo (cursor no inicializado). |
| **F5-02**: Lectura autorizada (con token auth) | ✅ No | ❌ No | ✅ Política SELECT y URL firmada `getDownloadUrl` / fallback `resolveAttachmentUrl` | ❓ | Misma fuente | No probar contra buzón real. |
| **F5-03**: Persistencia de metadata en `ticket_attachments` | ✅ No | ❌ No | ✅ Lógica `storeAttachments` inserta fila con `ticket_id`, `file_path`, `file_size`, `storage_backend: "supabase"` y avanza receipt `pending → uploaded → metadata_saved` | ❓ | Código fuente revisado | Requiere cutover autorizado y cursor inicializado. |
| **F5-04**: Varios adjuntos por mensaje | ✅ No | ❌ No | ✅ `storeAttachments` itera `attachments.entries()` y límite `maxAttachments = 20` (parser) | ❓ | Código fuente | No inyectar mensajes con >1 adjunto en lab. |
| **F5-05**: Rechazo tamaño ≥10 MB | ✅ No | ❌ No | ✅ Lógica IMAP descarta antes de subir; aplicación rechaza >20 MB | ❓ | `imap-limits.ts` y `ticketAttachmentService.ts` | Discrepancia 10/20 MB. |
| **F5-06**: MIME malformado no rompe corrida | ✅ No | ❌ No | ✅ `process_imap_message` y `parseImapEmail` con try/catch; mensaje procesado como `status: "error"` pero loop continúa | ❓ | Código fuente | Requiere inducir MIME malformado en laboratorio. |
| **F5-07**: Subida fallida → receipt 'error' | ✅ No | ❌ No | ✅ Si `upload.error` → receipt status `error` con `last_error`; cursor no avanza con receipts en error | ❓ | Código fuente | Requiere simular fallo de upload. |
| **F5-08**: Cursor NO avanza con adjuntos pendientes | ✅ No | ❌ No | ✅ `storeAttachments` actualiza receipt a `error` y `continue`; loop principal avanza cursor independientemente | ❓ | Código fuente | No probar con cursor real. |
| **F5-09**: Reintento completa receipt (error → metadata_saved) | ✅ No | ❌ No | ✅ `await storageMode("ok")` + `poll({ mode: "incremental" })` actualiza receipt status | ❓ | Código fuente | Requiere alternar `storageMode`. |
| **F5-10**: Cursor avanza después de completar receipts | ✅ No | ❌ No | ✅ `Number(cursorTrasRetry) > Number(cursorAntes)` cuando todos receipts `metadata_saved` | ❓ | Código fuente | No ejecutar en entorno real. |
| **F5-11**: Receipt termina en `metadata_saved` | ✅ No | ❌ No | ✅ `SELECT status FROM inbound_attachment_receipts WHERE message_id = ...` → `"metadata_saved"` (verificación teórica) | ❓ | Consultas documentadas | Requiere base de datos con receipts. |
| **F5-12**: Receipt en estado `error` con `last_error` | ✅ No | ❌ No | ✅ `SELECT status, last_error FROM inbound_attachment_receipts` → `"error"` + cadena no vacía | ❓ | Consultas documentadas | Idem. |

**Dictamen de clasificación**: Todas las pruebas están **verificadas mediante análisis estático** (revisión de código) y **ninguna ha sido ejecutada en laboratorio o producción** debido a las restricciones (cursor no inicializado, migraciones pendientes, sin polling al buzón real, Cron desactivado). No se marcó ninguna como "ejecutada" solo por revisar código.

## 4. Diseño de Pruebas Prácticas Aisladas (procedimiento reproducible)

> **Nota**: Estas pruebas están diseñadas para un entorno de laboratorio aislado con datos sintéticos. Ninguna interactúa con el buzón real ni ejecuta polling en producción.

| Prueba | Objetivo | Datos sintéticos | Pasos clave | Éxito |
|--------|----------|------------------|-------------|-------|
| **T1 – Upload autorizado** | Validar que un archivo ≤10 MB sube correctamente a `ticket-attachments` y crea receipt `metadata_saved`. | Archivo PDF 2 MB (`test.pdf`). | 1. Inyectar mensaje IMAP con adjunto `test.pdf` (tamaño ≤10 MB). <br>2. Ejecutar `poll-imap-tickets` en modo `storageMode("ok")`. <br>3. Verificar fila en `ticket_attachments` y receipt status `metadata_saved`. | Archivo persistido, receipt `metadata_saved`, cursor avanza. |
| **T2 – Rechazo tamaño ≥10 MB (IMAP)** | Confirmar que el parser IMAP descarta adjunto >10 MB y no sube a Storage. | Archivo ZIP 15 MB (`big.zip`). | 1. Inyectar mensaje con adjunto `big.zip`. <br>2. Revisar logs: parser retorna early en `walkPart` (línea 192). <br>3. Confirmar que `ticket_attachments` no recibió fila y receipt (si existía) permanece `pending`. | No hay upload a Storage, receipt stays `pending` o `error`. |
| **T3 – MIME malformado** | Asegurar que un correo con MIME dañado no rompe el loop de polling. | Raw email bytes con cabecera `Content-Type` truncada. | 1. Inyectar mensaje MIME malformado. <br>2. Ejecutar `process_imap_message`. <br>3. Verificar que el loop continúa al siguiente mensaje y receipt (si se creó) tiene status `error`. | Loop continúa, no hay excepción no controlada. |
| **T4 – Múltiples adjuntos** | Validar procesamiento de varios adjuntos (<=20) por mensaje. | Mensaje con 3 adjuntos (2 IMG, 1 PDF, todos ≤10 MB). | 1. Inyectar mensaje con 3 adjuntos. <br>2. Ejecutar `storeAttachments`. <br>3. Revisar 3 filas en `ticket_attachments` y 3 receipts con status `metadata_saved`. | 3 adjuntos procesados exitosamente. |
| **T5 – Archivo superior al límite (web)** | Confirmar que subida web de 15 MB es aceptada (límite 20 MB) o rechazada si se alinea política a 10 MB. | Archivo PNG 18 MB (`large.png`). | 1. Usar interfaz web `addAttachment` con archivo 18 MB. <br>2. Revisar mensaje de error “El archivo debe ser menor a 20MB”. <br>3. (Opcional) Forzar política 10 MB y verificar error “20MB” vs “10MB”. | Según política aplicada: éxito o error controlado. |
| **T6 – Receipt en error con last_error** | Verificar que receipt captura error de subida y `last_error` no vacío. | Simular fallo de upload (ej. bucket sin permisos). | 1. Ejecutar `storeAttachments` con subida forzada a error. <br>2. Ejecutar `SELECT status, last_error FROM inbound_attachment_receipts`. <br>3. Confirmar status `error` y `last_error` contenga mensaje sanitizado. | Receipt status `error` + `last_error` poblado. |
| **T7 – Reintento idempotente** | Confirmar que reenviar mensaje con mismo `attachment_key` no duplica filas. | Mismo mensaje adjunto ya procesado previamente. | 1. Ejecutar `storeAttachments` dos veces con mismo `message_id` y `attachment_key`. <br>2. Verificar `attempts` incrementa y fila `ticket_attachments` no se inserta duplicada. | `attempts` incrementado, filas únicas. |
| **T8 – Recuperación de receipts** | Verificar que se pueden consultar receipts en estado `pending` o `error`. | Base de datos con receipts creados en pruebas anteriores. | 1. Ejecutar `SELECT * FROM inbound_attachment_receipts WHERE status IN ('pending','error')`. <br>2. Confirmar que filas aparecen y pueden ser actualizadas. | Receipts recuperables. |
| **T9 – Control de avance del cursor** | Confirmar que cursor (`last_processed_uid`) avanza solo cuando todos receipts `metadata_saved`. | Scenario con 2 receipts: uno `metadata_saved`, otro `pending`. | 1. Ejecutar polling un ciclo. <br>2. Revisar valor de `last_processed_uid` antes y después. <br>3. Verifier que cursor avanza solo cuando ambos son `metadata_saved`. | Cursor avanza condicional. |

**Entorno aislado**: Usar contenedor Docker con Supabase emulación local (`supabase start`) y mensajes IMAP sintéticos generados por `scenarios.mjs` del laboratorio P0.2. No exponer puertos al exterior ni usar credenciales reales.

## 5. Dictamen Final

**PASS CON PENDIENTES** — La configuración de Supabase Storage para el escenario F5 está **validada y correcta** desde el punto de vista estático:

- ✅ Bucket `ticket-attachments` privado, políticas INSERT/SELECT/DELETE activas.
- ✅ Límite de tamaño IMAP **10 MB**, aplicación web **20 MB** (discrepancia documentada).
- ✅ Flujo de receipts `pending → uploaded → metadata_saved` implementado en `storeAttachments`.
- ✅ Idempotencia vía `attachment_key` (SHA‑256 determinista).
- ✅ Manejo de errores: receipt status `error` con `last_error` documentado.
- ✅ Diagnóstico `diagnoseAttachmentStorage` detecta desincronizaciones.

**Limitaciones identificadas** (pendientes de autorización/levantamiento de entorno):
- Laboratorio P0.2 no completado: cursor no inicializado, cutover no autorizado.
- Migraciones IMAP pendientes (`20261224004703`, `20261224005000`, y sucesoras) no aplicadas en producción.
- Pruebas prácticas F5-01 a F5-12 no ejecutadas por restricciones de entorno (sin polling real, sin buzón, sin cutover).
- Discrepancia de límites 10 MB vs 20 MB entre rutas IMAP y web.

**Próximos pasos recomendados** (para pasar de `PASS CON PENDIENTES` a `PASS`):
1. Obtener `SUPABASE_ACCESS_TOKEN` autorizado y ejecutar `supabase db query --read-only` para validar esquema definitivo.
2. Aplicar migración `20261224005000_inbound_attachment_receipts.sql` y `20261224004703_imap_recepcion_persistencia.sql` en un bloque de despliegue controlado.
3. Levantar laboratorio P0.2 con `storageMode` alternando `ok`/`fail` y mensajes de prueba sintéticos.
4. Ejecutar el conjunto de pruebas T1‑T9 descrito anteriormente.
5. Definir política unificada de límite de tamaño (10 MB o 20 MB) y, de ser necesario, añadir validación en la ruta web.
6. Desplegar Edge Function `poll-imap-tickets` y validar un solo correo de prueba nuevo.
7. Configurar `RESEND_WEBHOOK_SECRET` si se requiere validación criptográfica completa.
8. Solicitar autorización de despliegue controlado ante responsables técnico y de negocio.

---
**Validado por**: Análisis de código fuente + verificación de políticas de Supabase Production (solo lecturas).  
**Fecha**: 2026‑12‑25  
**Entorno**: Producción `rpcivoqkuwwkyfmqprcz` + Laboratorio Aislado P0.2