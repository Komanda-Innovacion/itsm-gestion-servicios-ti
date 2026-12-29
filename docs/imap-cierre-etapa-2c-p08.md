# P0.8 — Cierre Etapa 2C: Política de adjuntos bloqueados IMAP

> **Fecha**: 2026-12-27 · **Alcance**: laboratorio P0.2 · **Producción**: NO tocada.

## 1. Alcance de la etapa

Corrección del incumplimiento **F5-13** identificado en la Etapa 2B: un mensaje con
cualquier adjunto bloqueado (extensión prohibida, tamaño > 10 MB, MIME bloqueado o firma
no coincidente) generaba un ticket igualmente. La política funcional obligatoria exige
rechazo completo del mensaje ANTES de crear ticket.

## 2. Causa raíz

El parser MIME (`supabase/functions/_shared/imap-mime.ts`) filtraba silenciosamente los
adjuntos bloqueados en `walkPart` (return temprano), de modo que
`poll-imap-tickets/index.ts` solo veía `email.attachments` con los adjuntos permitidos y
continuaba el flujo normal: claim → `process_imap_message` → ticket → receipts → cursor.
No existía ninguna señal de que el mensaje original contenía adjuntos incumplidos.

## 3. Cambios

### 3.1 `supabase/functions/_shared/imap-mime.ts`

- `MimeState` ahora acumula `blockedAttachmentCount` y `blockedAttachmentReasons`
  (extensión, contentType, motivo — sin contenido sensible del mensaje).
- `walkPart` registra cada adjunto bloqueado por: tamaño > `maxAttachmentBytes`,
  extensión en `IMAP_BLOCKED_EXTENSIONS` / MIME fuera de `IMAP_ALLOWED_ATTACHMENT_TYPES`,
  o firma (`hasExpectedSignature`) no coincidente.
- `ParsedImapEmail` expone `hadAttachments` (`allowedAttachmentCount > 0`), `hadBlockedAttachments`,
  `allowedAttachmentCount`, `blockedAttachmentCount` y `blockedAttachmentReasons`.
- La detección funciona con mezclas de adjuntos permitidos y bloqueados en el mismo mensaje.

### 3.2 `supabase/functions/poll-imap-tickets/index.ts`

- Tras `parseImapEmail` y ANTES de `claim_inbound_message` / `process_imap_message` /
  `storeAttachments`: si `email.hadBlockedAttachments` es verdadero, se rechaza el mensaje:
  - No se invoca `process_imap_message` (no ticket, no comentario, no reapertura).
  - No se generan receipts ni metadata de adjuntos.
  - No se hace claim del mensaje (`inbound_message_claims` intacto).
  - Se registra el rechazo en `imap_processed_messages` (mecanismo existente):
    `status='skipped'`, `outcome='blocked_attachment'`, `error_stage='mime_policy'`,
    `error_message` con los motivos JSON truncado a 1000 chars.
  - Se avanza el cursor SOLO tras dejar evidencia del rechazo (patrón idéntico al
    manejo existente de `sin_remitente`), evitando reprocesamiento infinito.
  - `continue` al siguiente UID: los mensajes posteriores no se saltan.

### 3.3 `scripts/lab-p02/scenarios.mjs`

- F5-13 ahora exige `tickets_created === 0` (antes: `=== 1`), además de `receipts = 0`.

## 4. Decisión sobre el cursor

Se mantuvo el patrón existente de `sin_remitente`: registrar en `imap_processed_messages`
y luego avanzar. Razones:
- Sin avance, cada poll reprocesaría el UID bloqueado para siempre (violación de
  "reprocesamiento infinito sin diagnóstico").
- El registro `skipped/blocked_attachment` es la evidencia del motivo; el cursor no
  "salta" el UID silenciosamente.
- Recuperación manual: si un mensaje fue bloqueado por error, el operador elimina la
  fila de `imap_processed_messages` y decrementa el cursor (procedimiento documentado);
  el siguiente poll lo reprocesa completo.

## 5. Pruebas (Fase D)

Casos F5-13: (1) EXE, (2) PDF permitido, (3) PDF+EXE, (4) >10 MB, (5) extensión
bloqueada con MIME engañoso, (6) múltiples adjuntos con uno bloqueado. Para los
bloqueados se comprueba `tickets_created=0`, sin ticket nuevo, cero receipts, cursor
no más allá del UID rechazado y diagnóstico con motivo. Para el PDF permitido: ticket
creado, receipt `metadata_saved`, cursor avanza normal.

T6–T9 requieren el laboratorio levantado (restricción: no se ejecutó la corrida completa
en esta iteración); su estado previo BLOCKED se conserva documentado.

## 6. Riesgos y limitaciones

- La política rechaza el mensaje completo aunque traiga adjuntos válidos (por diseño).
- `error_message` guarda extensiones/tipos (no contenido del archivo).
- Edge Function no desplegada (restricción); el cambio aplica al código fuente.

## 7. Dictamen

**CORREGIDO EN LABORATORIO** — F5-13 conforme a la política funcional obligatoria.
Pendiente re-ejecutar corrida completa F5 (T6–T9) con laboratorio limpio.
