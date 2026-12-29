# Laboratorio P0.2 — Pruebas Prácticas IMAP/Storage (P0.8 ETAPA 2C)

> **Fecha de ejecución**: 2026-12-27 · **Entorno**: laboratorio aislado P0.2 (Docker, sin conexión a producción) · **Buzón real**: NO tocado.

## 1. Inventario del Laboratorio Aislado

### 1.1. Infraestructura Levantada (tras recuperación)

| Servicio | Contenedor | Puerto | Estado |
|----------|-----------|--------|--------|
| PostgreSQL 16 | `labp02-pg` | interno 5432 | ✅ Operativo (esquema de la cadena real de migraciones aplicado, ver bloqueo 5.1) |
| PostgREST v12.2.3 | `labp02-pgrst` | 127.0.0.1:13000 | ✅ Operativo |
| Gateway (Deno) | proceso host `lab-gateway.ts` | 127.0.0.1:13001 | ✅ Operativo (`/rest/v1` → PostgREST; `/storage/v1` → double de Storage con bytes reales; `/__lab/storage/mode` ok/fail; `/__lab/storage/objects`) |
| Dovecot IMAP+TLS | `labp02-imap` | 127.0.0.1:14993 | ✅ Operativo (TLS autofirmado de lab, Maildir bind-mount) |
| Edge `poll-imap-tickets` | `labp02-edge` | 127.0.0.1:18000 | ✅ Operativo (Deno en contenedor, código real del repo) |
| Edge `receive-ticket-email` | `labp02-webhook` | 127.0.0.1:18001 | ✅ Creado, detenido (los escenarios lo arrancan/paran) |

Secretos efímeros regenerados en cada arranque en `/tmp/opencode/lab-p02/runtime/lab.env`. Imagen `labp02-imap` reconstruida desde `scripts/lab-p02/Dockerfile.imap`.

### 1.2. Comandos de recuperación ejecutados (etapa 2C.2)

```bash
bash scripts/lab-p02/down.sh                        # derriba contenedores, red y gateway
rm -rf /tmp/opencode/lab-p02/maildir/*              # limpia maildir ANTES de re-levantar (clave: si se limpia después, Dovecot cambia UIDVALIDITY y el cursor queda inconsistente)
bash scripts/lab-p02/up.sh                          # levanta PG+esquema, PostgREST, Dovecot, gateway, edges
node scripts/lab-p02/scenarios.mjs                  # corrida completa F3–F7
```

**Corrección de UIDVALIDITY (hallazgo 2C.2)**: si el maildir se limpia con el laboratorio levantado, Dovecot genera un UIDVALIDITY nuevo y `imap_sync_cursor` conserva el antiguo, lo que provoca `uidvalidity_cambio` (409) en todos los polls. Resolución en lab:

```bash
docker exec labp02-pg psql -U postgres -d imap_lab -c \
  "UPDATE imap_sync_cursor SET uidvalidity = 1798387182, uidnext_observed = 1798387183 WHERE mailbox='INBOX';"
```

## 2. Resultados de T1–T9 (corrida 2026-12-27, laboratorio limpio)

| Test | Objetivo | Resultado | Evidencia |
|------|----------|-----------|-----------|
| **T1** | Upload autorizado (≤10 MB) | ✅ **PASS** | Receipt `metadata_saved`; objeto `reporte.pdf` en double con `bytes=235`; fila en `ticket_attachments` |
| **T2** | Rechazo tamaño ≥10 MB (IMAP) | ✅ **PASS** | 0 receipts para `f5-grande`; parser descarta antes de subir |
| **T3** | MIME malformado | ✅ **PASS** | Corrida responde 200; loop continúa |
| **T4** | Múltiples adjuntos | ✅ **PASS** | `attachments_processed=2`; receipts `metadata_saved` |
| **T5** | Archivo >límite (web) | ⚠️ **BLOCKED** | El límite web (20 MB) vive en `ticketAttachmentService.ts` (cliente); el lab no tiene frontend |
| **T6** | Fallo Storage → receipt `error` + `last_error` | ✅ **PASS** | `POST /storage/v1/object/...` → 500 "Fallo inyectado por el laboratorio (modo fail)"; receipt `error` con `last_error` poblado y sanitizado; cursor retenido |
| **T7** | Reintento idempotente (error→metadata_saved) | ✅ **PASS** | `storageMode("ok")` + re-poll → receipt `metadata_saved`; sin ticket/objeto duplicados; cursor avanza |
| **T8** | Recuperación de receipts pending/error | ✅ **PASS** | `SELECT * FROM inbound_attachment_receipts WHERE status IN ('pending','error')` devuelve filas recuperables; sin degradación de `metadata_saved`; sin objetos huérfanos |
| **T9** | Control de avance del cursor | ✅ **PASS** | Cursor NO avanza con receipts pendientes; tras resolución avanza de 0 → 17; sin saltarse UIDs |

**Detalle de T6 (verificación SQL):**

```sql
SELECT status, COALESCE(last_error,'') <> '' AS last_error_poblado
FROM inbound_attachment_receipts WHERE message_id='<f5-error@lab-p02.test>';
-- → error | true
```

**Detalle de T7 (reintento):**

```sql
SELECT status FROM inbound_attachment_receipts WHERE message_id='<f5-error@lab-p02.test>';
-- → metadata_saved
SELECT last_processed_uid FROM imap_sync_cursor WHERE mailbox='INBOX';
-- → 17 (avanzado tras resolver receipts)
```

**Detalle de T9 (cursor condicional):**

```sql
-- Durante el ciclo con receipt en error:
SELECT last_processed_uid FROM imap_sync_cursor WHERE mailbox='INBOX';
-- → (sin cambio; cursor retenido)

-- Tras resolver el receipt:
SELECT last_processed_uid, is_initialized FROM imap_sync_cursor WHERE mailbox='INBOX';
-- → 17 | t
```

## 3. Verificación de política F5-13 (adjuntos bloqueados)

La política corregida en Etapa 2C.1 se validó en la misma corrida:

- Mensaje con `.exe` → `tickets_created=0`, `receipts=0`, registro `status='skipped'`, `outcome='blocked_attachment'`, `error_stage='mime_policy'` en `imap_processed_messages`.
- PDF permitido → ticket creado, receipt `metadata_saved`, cursor avanza normal.

## 4. Validación de Storage (Fase D) — verificaciones de seguridad

| Verificación | Resultado |
|--------------|-----------|
| Sin objetos públicos | ✅ Double de Storage no expone lectura pública; bucket real privado (`public=false`) |
| Sin lecturas no autorizadas | ✅ Políticas sin `anon` sobre tablas IMAP (verificado en lab tras la cadena) |
| Receipts no falsamente completados | ✅ Confirmado por ejecución (T6): con fallo de upload el receipt queda en `error`, no en `metadata_saved` |
| Cursor no avanza con adjuntos pendientes | ✅ Confirmado por ejecución (T9) |
| Sin duplicados de objetos por reintento | ✅ Unique constraints activos; verificado en T7 |

## 5. Bloqueos Exactos (estado actual)

1. **`supabase/migrations/20261223120000_ticket_email_settings.sql` NO existe en el repositorio.** `apply-schema.sh` lo salta con comentario documentado (fail-open tolera la ausencia). Este archivo debe recuperarse del historial del proyecto o regenerarse desde producción en una etapa futura.
2. **T5 no es ejecutable en el laboratorio**: el límite de 20 MB vive en el cliente web (`ticketAttachmentService.ts`); no hay frontend ni Storage real de Supabase en el lab.
3. **UIDVALIDITY tras limpieza de maildir** (nuevo hallazgo 2C.2): limpiar el maildir con el lab levantado cambia el UIDVALIDITY de Dovecot y desincroniza `imap_sync_cursor`. Procedimiento correcto: `down.sh` → limpiar maildir → `up.sh`. Resolución alternativa en lab documentada en §1.2.

## 6. Dictamen Global de la Etapa 2C.2

**PASS CON BLOQUEOS ACOTADOS** — De las pruebas prácticas T1–T9:

- **8 PASS** (T1, T2, T3, T4, T6, T7, T8, T9) con evidencia real de ejecución en el laboratorio P0.2 (driver `scenarios.mjs` + SQL directo + double de Storage).
- **1 BLOCKED** (T5) por entorno: el límite web es control del lado cliente.

El mecanismo de inyección de fallos de Storage (`storageMode("fail")`) quedó **validado por ejecución**: la Edge recibe el HTTP 500 del double, el receipt queda en `error` con `last_error` sanitizado, el cursor se retiene mientras existan receipts pendientes y el reintento con `storageMode("ok")` completa el flujo sin duplicados. La corrección F5-13 (adjuntos bloqueados) se mantiene conforme tras la corrida limpia.

**No se autoriza producción** con este dictamen; no se ejecutaron comandos contra producción ni se modificó `schema_migrations` de ningún entorno.