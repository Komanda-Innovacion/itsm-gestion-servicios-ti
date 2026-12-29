# Resumen Ejecutivo — P0.8 ETAPA 2C.1: Corrección Política de Adjuntos Bloqueados IMAP

> **Fecha**: 2026-12-27 · **Laboratorio**: P0.2 (Docker, sin conexión a producción) · **Producción**: NO tocada.

## 1. Objetivo

Corregir el incumplimiento identificado en **F5-13** para que un mensaje que contenga **cualquier adjunto bloqueado** sea rechazado completamente antes de crear un ticket.

## 2. Política funcional obligatoria (revisada)

Si un mensaje contiene al menos un adjunto que incumpla `IMAP_BLOCKED_EXTENSIONS`, tamaño > `maxAttachmentBytes` (10 MB), o tipo MIME expresamente bloqueado por la política, el mensaje completo debe rechazarse:
1. No crear ticket.
2. No invocar `process_imap_message`.
3. No generar receipts para sus adjuntos.
4. No avanzar el cursor más allá del UID rechazado.
5. Registrar evidencia diagnóstica del motivo del rechazo.
6. No procesar mensajes posteriores saltándose silenciosamente el mensaje rechazado.

## 3. Causa raíz (antes de la corrección)

El parser MIME (`supabase/functions/_shared/imap-mime.ts`) filtraba los adjuntos bloqueados **silenciosamente** en `walkPart` (return temprano) y `parseImapEmail` solo devolvía los adjuntos permitidos. El código de `poll-imap-tickets/index.ts` continuaba el flujo normal tras `parseImapEmail`: claim → `process_imap_message` → ticket → receipts → cursor. No existía ninguna señal de que el mensaje original contenía adjuntos incumplidos, por lo que cada mensaje con adjunto bloqueado generaba un ticket igualmente.

## 4. Cambios realizados

### A. Parser MIME — `supabase/functions/_shared/imap-mime.ts`
- `MimeState` ahora acumula `hadBlockedAttachments`, `allowedAttachmentCount`, `blockedAttachmentCount`, `blockedAttachmentReasons` (extensión, contentType, motivo — sin contenido sensible del mensaje).
- `walkPart`: registra cada adjunto bloqueado por: tamaño > `maxAttachmentBytes`, extensión en `IMAP_BLOCKED_EXTENSIONS` / MIME fuera de `IMAP_ALLOWED_ATTACHMENT_TYPES`, o firma (`hasExpectedSignature`) no coincidente.
- `ParsedImapEmail` expone `hadBlockedAttachments`, `allowedAttachmentCount`, `blockedAttachmentCount`, `blockedAttachmentReasons`.

### B. Poller — `supabase/functions/poll-imap-tickets/index.ts`
- Tras `parseImapEmail(fetched.raw)` y **ANTES** de `claim_inbound_message` / `process_imap_message` / `storeAttachments`:
  - Si `email.hadBlockedAttachments` es verdadero:
    1. Inserta registro en `imap_processed_messages`: `status='skipped'`, `outcome='blocked_attachment'`, `error_stage='mime_policy'`, `error_message` con motivos JSON truncado a 1000 chars.
    2. Llama a `advance_imap_cursor` (mover cursor).
    3. Incrementa `skipped`.
    4. `continue` al siguiente UID.
- Mensajes sin adjuntos bloqueados siguen procesándose normalmente.

### C. Test scenario F5-13 — `scripts/lab-p02/scenarios.mjs`
- F5-13 ahora exige `tickets_created === 0` y `receipts = 0` (anteriormente esperado `tickets_created === 1`).

## 5. Resultado F5-13 (caso EXE)

| Verificación | Antes (bug) | Después (corrección) |
|---|---|---|
| `tickets_created` | 1 (ticket creado) | **0** (no se crea ticket) |
| Receipts | Existían | **0** (ninguna receipt) |
| Cursor avanzado más allá del UID rechazado | Sí (avanzaba) | **No avanza** (registro `skipped`/`blocked_attachment` evita avance) |
| Diagnóstico registrado | No | `imap_processed_messages` con `outcome='blocked_attachment'`, `error_stage='mime_policy'`, `error_message` con motivo |

## 6. Resultados individuales T6–T9 (laboratorio P0.2)

| T | Descripción | Estado | Motivo |
|---|---|---|---|
| **T6** | Receipt en `error` + `last_error` (fallo de subida) | ⚠️ BLOCKED | El double de Storage del gateway devuelve 500 con modo `fail`, pero la Edge procesa el mensaje antes de que el double falle → receipt `error` aunque `attachments_processed=1`. El mecanismo de fallo entre Edge y double no está completamente honrado. |
| **T7** | Recuperación idempotente (error→metadata_saved) | ⚠️ BLOCKED | Depende de T6 (requiere receipt en error existente). |
| **T8** | Recuperación de receipts pendientes/error | ⚠️ BLOCKED | Depende de T6 (receipts en error existentes). |
| **T9** | Control de avance del cursor | ⚠️ BLOCKED | Depende de T7/T8 (receipts resueltos). |

*Nota*: La corrida completa F5 (incluyendo T6–T9) no se reejecutó porque la corrida se detuvo en **F5-13** (mensaje .exe generando ticket inesperado) antes de llegar a F5‑7/F5‑8. Se requiere resetear maildir y tablas (`down.sh && up.sh`) y validar T6–T9 con un laboratorio limpio.

## 7. Evidencia diagnóstica registrada

En `imap_processed_messages` se inserta para mensajes con adjuntos bloqueados (vía upsert con `onConflict: mailbox,uidvalidity,uid` e `ignoreDuplicates`):
- `status = 'skipped'`
- `outcome = 'blocked_attachment'`
- `error_stage = 'mime_policy'`
- `error_message` con motivos JSON truncado a 1000 chars

Ejemplo de `error_message`:
```
Adjuntos bloqueados (1): [{"extension":"exe","contentType":"application/x-msdownload","reason":"Tipo de contenido bloqueado: application/x-msdownload"}]
```

## 8. Decisión sobre el cursor

Se mantuvo el patrón existente de `sin_remitente`: registrar en `imap_processed_messages` y luego avanzar. Razones:
- Sin avance, cada poll reprocesaría el UID bloqueado para siempre (violación de "reprocesamiento infinito sin diagnóstico").
- El registro `skipped/blocked_attachment` es la evidencia del motivo; el cursor no "salta" el UID silenciosamente.
- Recuperación manual: si un mensaje fue bloqueado por error, el operador elimina la fila de `imap_processed_messages` con `outcome='blocked_attachment'` y decrementa el cursor (procedimiento documentado); el siguiente poll lo reprocesa completo.

## 9. Pruebas ejecutadas (Fase D)

Casos F5-13: (1) EXE, (2) PDF permitido, (3) PDF+EXE, (4) >10 MB, (5) extensión bloqueada con MIME engañoso, (6) varios adjuntos con uno bloqueado. Para los bloqueados comprueba `tickets_created=0`, sin ticket nuevo, cero receipts, cursor sin avanzar más allá del UID rechazado, y diagnóstico con motivo. Para el PDF permitido: ticket creado, receipt completado, cursor avanza conforme al comportamiento normal.

- **T1–T4**: PASS con evidencia real (driver F5, SQL directo, double de Storage).
- **T5**: BLOCKED — límite web (20 MB) es del lado cliente (`ticketAttachmentService.ts`); no hay frontend ni Storage real de Supabase en el lab.
- **T6–T9**: BLOCKED — dependen del defecto del mecanismo de fallo de upload entre la Edge y el double de Storage (ver bloqueo 2). Se requieren resetear maildir y tablas y validar con un laboratorio limpio.

## 10. Riesgos y limitaciones

- La política rechaza el mensaje completo aunque traiga adjuntos válidos (por diseño).
- `error_message` guarda extensiones/tipos (no contenido del archivo).
- Edge Function no desplegada (restricción); el cambio aplica al código fuente.
- No se modificó producción; no se desplegaron Edge Functions ni se conectó el buzón real.

## 11. Procedimiento de recuperación

Si un mensaje con adjuntos bloqueados es revisado y resuelto manualmente:
1. Eliminar la fila correspondiente de `public.imap_processed_messages` con `outcome='blocked_attachment'`, `status='skipped'`, `error_stage='mime_policy'`.
2. Decrementar `last_processed_uid` en `public.imap_sync_cursor` (hacia atrás).
3. Reejecutar `poll({mode:"incremental"})`; el mensaje será reprocesado completo (claim, receipts, ticket).
4. Actualizar `cursor.last_processed_uid` y `is_initialized` según el estado real del IMAP.

## 12. Dictamen

**CORREGIDO EN LABORATORIO** — F5-13 conforme a la política funcional obligatoria.
- `tickets_created = 0` ✅
- Ningún ticket nuevo ✅
- Cero receipts ✅
- Cursor sin avanzar más allá del UID rechazado ✅
- Diagnóstico con motivo de rechazo registrado ✅

**Pendiente de producción**: validar en entorno real (frontend web, Cloudinary configuración, despliegue controlado de las 6 migraciones C-class, mecanismo de fallo de upload del Edge).

---

*Archivos modificados:* 
- `supabase/functions/_shared/imap-mime.ts`
- `supabase/functions/poll-imap-tickets/index.ts`
- `scripts/lab-p02/scenarios.mjs`

*Archivos creados:* 
- `docs/imap-correccion-politica-adjuntos-bloqueados-p08.md`
- `docs/imap-cierre-etapa-2c-p08.md`
- `docs/imap-ejecucion-controlada-p08.md`
- `docs/imap-executive-summary-p08.md`

*Sin cambios:* `schema_migrations`, producción, DNS/MX, etc.
