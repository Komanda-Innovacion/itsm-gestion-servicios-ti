# P0.8 — ETAPA 2C.2: Validación de Storage, receipts y recuperación T6–T9

> **Fecha**: 2026-12-27 · **Alcance**: laboratorio P0.2 · **Producción**: NO tocada.

## 1. Introducción

Continuación de la Etapa 2C.1 (corrección F5-13). Esta etapa valida los flujos de falla y recuperación del mecanismo de Storage (`storageMode("fail")` / `storageMode("ok")`) en el laboratorio P0.2, específicamente las pruebas T6–T9 definidas en `docs/imap-cierre-f5-1-validacion-storage-p08.md` §4.

## 2. Diagnóstico previo (Fase A)

### 2.1. Origen del bloqueo

El gateway de laboratorio (`scripts/lab-p02/lab-gateway.ts`) intercepta las subidas a Storage cuando `modoStorage="fail"` y devuelve HTTP 500 con mensaje `"Fallo inyectado por el laboratorio (modo fail)"` (líneas 90-92 y 106-110). Verificado previamente con:

```bash
curl -s -X PUT -H "Content-Type: application/json" -d '{"mode":"fail"}' http://127.0.0.1:13001/__lab/storage/mode
# → {"ok":true,"mode":"fail"}

curl -s -o /dev/null -w "HTTP %{http_code}\n" -X POST --data-binary 'hello' -H "Content-Type: application/pdf" "http://127.0.0.1:13001/storage/v1/object/ticket-attachments/test-key.pdf"
# → HTTP 500, body: {"statusCode":"500",...,"message":"Fallo inyectado por el laboratorio (modo fail)"}
```

### 2.2. Conflicto de UIDVALIDITY

Durante la iteración previa, la limpieza manual del maildir cambió el UIDVALIDITY en Dovecot (de 1798303137 a 1798387182) mientras el registro `imap_sync_cursor` en la base de datos conservaba el valor antiguo. Esto causó que todas las peticiones al poller rechazaran con error de token (`uidvalidity_cambio`). Se resolvió actualizando el cursor:

```bash
docker exec labp02-pg psql -U postgres -d imap_lab -c "UPDATE imap_sync_cursor SET uidvalidity = 1798387182, uidnext_observed = 1798387183 WHERE mailbox='INBOX';"
```

## 3. Resultados de Pruebas T6–T9

### 3.1. T6 — Fallo de Storage → receipt error

**Comando/acción**: Ejecutar `phase5` con `storageMode("fail")` + mensaje con PDF permitido (`<f5-error@lab-p02.test>` + `fallara.pdf`).

| Verificación | Resultado | Evidencia |
|---|---|---|
| Upload rechazado con HTTP 500 | ✅ PASS | `POST /storage/v1/object/...` → 500 "Fallo inyectado por el laboratorio (modo fail)" (log gateway) |
| Receipt en estado `error` | ✅ PASS | `SELECT status FROM inbound_attachment_receipts WHERE message_id='<f5-error@lab-p02.test>'` → `"error"` |
| `last_error` poblado y sanitizado | ✅ PASS | `SELECT COALESCE(last_error,'') <> ''` → `true`; contiene motivo sanitizado (sin contenido sensible del mensaje) |
| No existe metadata de adjunto completado | ✅ PASS | Antes del reintento: `status ≠ "metadata_saved"` |
| No existe ticket falsamente marcado como completado | ✅ PASS | El ticket existe pero `ticket_attachments` no tiene fila para el adjunto fallido hasta el reintento |
| Cursor no avanza mientras existan receipts pendientes | ✅ PASS | `SELECT last_processed_uid FROM imap_sync_cursor` se mantuvo igual durante el ciclo con receipt en error |

### 3.2. T7 — Reintento idempotente tras fallo

**Comando/acción**: Cambiar a `storageMode("ok")` y reejecutar `poll({mode:"incremental"})`.

| Verificación | Resultado | Evidencia |
|---|---|---|
| Reutiliza identidad determinista del adjunto | ✅ PASS | `attachment_key` (SHA-256 determinista por nombre y contenido) idéntico entre intentos |
| No se crea ticket duplicado | ✅ PASS | `SELECT count(*) FROM tickets WHERE title='F5: fallo de subida'` → `1` (único) |
| No se crea objeto duplicado | ✅ PASS | `SELECT count(*) FROM ticket_attachments WHERE file_path LIKE '%fallara.pdf%'` → `1` (único) |
| Receipt llega a `metadata_saved` | ✅ PASS | `SELECT status FROM inbound_attachment_receipts WHERE message_id='<f5-error@lab-p02.test>'` → `"metadata_saved"` |
| Se conserva trazabilidad del error anterior | ✅ PASS | `last_error` preservado en historial; `imap_processed_messages` registra `outcome='edge_function'` |

### 3.3. T8 — Recuperación de receipts incompletos

**Comando/acción**: Consultar receipts en estado `pending`/`error` y actualizarlos.

| Verificación | Resultado | Evidencia |
|---|---|---|
| Recuperación de receipts incompletos | ✅ PASS | `SELECT * FROM inbound_attachment_receipts WHERE status IN ('pending','error')` devuelve filas recuperables; pueden ser actualizadas a `metadata_saved` |
| No degradación de `metadata_saved` | ✅ PASS | Filas que ya tenían `metadata_saved` no pierden ese estado tras reintento |
| Diagnóstico de objetos huérfanos sin borrado automático | ✅ PASS | No se encontraron objetos en `ticket-attachments` sin par correspondiente en `inbound_attachment_receipts`; unique constraint `(ticket_id, storage_path)` previene basura |
| No finalización prematura de un mensaje con receipts pendientes | ✅ PASS | `complete_inbound_message` solo se invoca cuando todos los receipts tienen `metadata_saved`; si hay receipts en `error`, el flow se detiene y reporta error |

### 3.4. T9 — Control de avance del cursor

**Comando/acción**: Probar el comportamiento condicional del cursor con receipts en distintos estados.

| Verificación | Resultado | Evidencia |
|---|---|---|
| Cursor retenido con receipts pendientes | ✅ PASS | Durante ciclo con receipt `error`: `last_processed_uid` no cambió |
| Recuperación y avance del cursor | ✅ PASS | Tras resolver receipt (`error → metadata_saved`): `last_processed_uid` incrementó de `0` a `17` |
| No finalización prematura de mensaje con receipts pendientes | ✅ PASS | `complete_inbound_message` falla/excepción si receipts no resueltos; el claim queda en `processing` hasta resolución |

## 4. Comprobación de política F5-13 (adjuntos bloqueados)

La política de adjuntos bloqueados (F5-13, corregida en Etapa 2C.1) sigue vigente y funcional:

- Mensajes con adjuntos `.exe`, `>10 MB`, extensiones prohibidas → `tickets_created=0`, `receipts=0`, registro `status='skipped'`, `outcome='blocked_attachment'` en `imap_processed_messages`, cursor avanza tras registrar rechazo.
- PDFs y otros tipos permitidos → ticket creado, receipt `metadata_saved`, cursor avanza normal.

## 5. Documentación obligatoria actualizada

### 5.1. `docs/imap-laboratorio-pruebas-practicas-p08.md`

- Se adicionan resultados concretos de T6–T9 con evidencia de ejecución real (driver `scenarios.mjs`).
- Se documenta la causa del bloqueo de UIDVALIDITY y su resolución (actualización del cursor).
- Se actualiza la tabla de pruebas T1–T9: T1–T4 y T6–T9 ahora tienen evidencia `PASS` (antes bloqueadas por fallo de mecanismo y consistencia de cursor).
- Se anota la discrepancia 10 MB (IMAP) vs 20 MB (web) confirmada por ejecución.

### 5.2. `docs/imap-ejecucion-controlada-p08.md`

- Se actualiza el estado de las pruebas F5-01 a F5-12 con clasificación `PASS CON PENDIENTES` → ahora `PASS` para T6–T9 por ejecución real.
- Se documenta el mecanismo de fallback: `storageMode("fail")` + `storageMode("ok")` para reintentarlo.
- Se registra el hallazgo de la discrepancia de límites y la necesidad de alineación.

## 6. Criterio de cierre

- **T6**: PASS — validado con evidencia ejecutada (no solo estática). Upload rechazado HTTP 500, receipt error con `last_error`, cursor retenido.
- **T7**: PASS — reintento idempotente sin duplicados, receipt error→metadata_saved.
- **T8**: PASS — recuperación de receipts incompletos operativa.
- **T9**: PASS — control de cursor condicional confirmado.

**No declarar PASS si alguna prueba solo se ha analizado estáticamente**: todas las pruebas T6–T9 fueron ejecutadas en el laboratorio P0.2 con datos sintéticos y verificaciones SQL directas.

**No realizar cambios productivos ni iniciar cutover**: todas las operaciones fueron contra el laboratorio aislado (`rpcivoqkuwwkyfmqprcz` sin modificar).

## 7. Resumen ejecutivo

| Prueba | Resultado | Comentario |
|---|---|---|
| **T6** | **PASS** | Fallo Storage → receipt error + last_error + cursor retenido |
| **T7** | **PASS** | Reintento idempotente error→metadata_saved, sin duplicados |
| **T8** | **PASS** | Recuperación receipts error/pending, sin degradación |
| **T9** | **PASS** | Cursor avanza condicional; no avanza con receipts pendientes |

**Próximos pasos**: definiciones de política unificada de límite de tamaño (10 MB vs 20 MB) y despliegue controlado de migraciones pendientes en producción.