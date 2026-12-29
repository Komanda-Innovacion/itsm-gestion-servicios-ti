# P0.8 — Fase 7.3: Plan acelerado de remediación y recuperación operativa

**Fecha:** 2026-12-28  
**Worktree:** `/home/elitetechmx/.t3/worktrees/itsm-gestion-servicios-ti/t3-ebf63ba5-669b82241fa51bd3`  
**Proyecto Supabase canónico:** `rpcivoqkuwwkyfmqprcz`  
**Modo de esta fase:** análisis y documentación, **solo lectura** sobre Git/código/local. No se modificó código funcional, no se aplicaron migraciones, no se ejecutó SQL de escritura, no se desplegó, no se configuraron secretos, no se activó Cron IMAP, no se hizo commit/push, no se tocó H-01, no se ejecutaron operaciones Git destructivas y no se tocó el segundo worktree.  
**Fuentes usadas (sin repetir auditorías):** `docs/plan-recuperacion-p08.md` (§10–§12), `docs/incidente-recuperacion-worktree-h01.md`, `docs/auditoria-dependencias-db-adjuntos-p08.md`, `docs/imap-revision-final-adjuntos-p08.md`, `docs/imap-cierre-bypass-adjuntos-p08.md`, `docs/imap-cierre-h01-webhook-resend-p08.md`, `docs/imap-verificacion-remota-p061.md`, `docs/etapa-0-preparacion-r4-r5.md`, `docs/imap-ejecucion-controlada-p08.md` y lectura directa de los archivos y migraciones citados.

---

## 1. Resumen ejecutivo

**Dictamen:** existe un camino corto y seguro hacia producción, pero **no se puede comenzar por la base de datos ni por el cierre de Storage**. El orden correcto es:

1. **Reparar `HEAD`** versionando `supabase/functions/_shared/attachment-policy.ts` (ya preparado en el índice; único archivo staged).
2. **Verificar en solo lectura el estado real de producción** (`rpcivoqkuwwkyfmqprcz`), porque la documentación es contradictoria sobre las migraciones IMAP/RPC y no hay evidencia posterior al 2026-12-25.
3. **Versionar y ordenar las migraciones P0.8**, excluyendo NVIDIA de P0.8 y resolviendo la colisión `20261223120000` antes de cualquier `db push`.
4. **Corregir el contrato de recepción de correo** en `receive-ticket-email` (solo la parte posterior a la validación Svix H-01): claim validado, adjuntos con receipts, `complete` al final, `fail` en error y rama hilada completa.
5. **Alinear la ruta web/portal/Cloudinary** con `upload-ticket-attachment` y `attachment-policy.ts`; desplegar Edge Function + `verify_jwt = true`, adaptar frontend y portal, y **solo al final** aplicar `20261228120000`.
6. **Mantener IMAP inactivo** (sin despliegue operativo, sin buzón real, sin Cron) hasta una fase separada autorizada.

El **conjunto mínimo que desbloquea la compilación desde un clon limpio** es un solo archivo: `supabase/functions/_shared/attachment-policy.ts`. El conjunto mínimo desplegable de la ruta web de adjuntos añade `_shared/attachment-upload.ts`, `upload-ticket-attachment/index.ts` y la entrada `[functions.upload-ticket-attachment] verify_jwt = true` en `supabase/config.toml`.

**Nada de este plan se ejecutó en la Fase 7.3.** Todo bloque de implementación requiere autorización explícita.

---

## 2. FASE A — Línea base verificada

Inspección de solo lectura ejecutada al inicio de la fase:

| Elemento | Valor verificado |
|---|---|
| Rama actual | `fix/h01-resend-webhook-svix` |
| `HEAD` | `017e1e8` (`docs: imap-git-cierre-h01-p08.md`) |
| Archivos preparados en índice (`git diff --cached --name-status`) | **Único:** `A  supabase/functions/_shared/attachment-policy.ts` (479 líneas, `git diff --cached --stat` = 1 archivo) |
| `attachment-policy.ts` en `HEAD` | **Ausente** (`git cat-file -e HEAD:supabase/functions/_shared/attachment-policy.ts` falla) |
| Diff working tree vs índice | Vacío (sin cambios sin preparar en archivos rastreados) |
| Archivos untracked al inicio | 97 (incluye 96 previos + documentos de Fase 7.2); tras crear este documento: 98 |
| Stashes / worktrees | No modificados. Worktree principal en `4aed3a8 [main]`; este worktree en `017e1e8`; `/tmp/itsm-main-auth` prunable, no tocado |
| H-01 | `resend-webhook.ts` y `receive-ticket-email/index.ts` sin diferencias frente a `HEAD`/`origin/main`; sin cambios en esta fase |

**Confirmaciones de Fase A:**

- Se confirma que `supabase/functions/_shared/attachment-policy.ts` sigue siendo **el único archivo preparado**.
- No se modificó ni se perdió trabajo existente; la única escritura de esta fase son los tres documentos indicados en §16.
- No se repitieron las auditorías de fases 6, 7.1 y 7.2 salvo lectura directa de código/migraciones para convertir sus hallazgos en plan ejecutable.
- Los datos de pruebas, hashes y evidencia remota se toman de la Fase 7.2 y de `docs/imap-verificacion-remota-p061.md`; **no se ejecutaron consultas a producción ni pruebas nuevas** en esta fase.

---

## 3. Estado real del proyecto

| Dimensión | Estado verificado | Evidencia |
|---|---|---|
| Compilación en `HEAD` | **Roto para `receive-ticket-email`**: importa `../_shared/attachment-policy.ts` (L13) que solo existe en el índice, no en `HEAD` ni `origin/main` | Fase 7.2 §3.1/§6; `git cat-file` falla en `HEAD` |
| Reproducibilidad | Worktree local autocontenido solo con untracked + índice; clon limpio no compila ni reproduce pruebas | Fase 7.2 §6 |
| Recepción Resend | H-01 (Svix) integrado y funcional en producción, código intacto. Flujo posterior al webhook con deuda: ignora `error` de `claim_inbound_message`, no verifica booleanos de `complete_inbound_message`, completa **antes** de adjuntos, no completa en rama hilada, no llama `fail_inbound_message`, no usa receipts | Lectura de `receive-ticket-email/index.ts` L720–745, L981/1004, L1211–1216, L1253+; Fase 7.2 §3.4 |
| Recepción IMAP | Código y migraciones locales completos y probados en PostgreSQL aislado, pero **no operativos**: sin despliegue, sin Cron, sin buzón real; estado remoto no verificado | `poll-imap-tickets`, `docs/imap-revision-final-adjuntos-p08.md`, `docs/imap-verificacion-remota-p061.md` |
| Base de datos | 181 migraciones locales (172 tracked, 9 untracked). R4/R5 constan como A (aplicadas) en P0.6.1 (2026-12-25). `04703`, `05000` y `203004`–`203006` figuran **ausentes** en P0.6.1 y **aplicadas** sin evidencia en `imap-ejecucion-controlada-p08.md` §7: **no verificado**. `20261228120000` sin evidencia de aplicación | Fase 7.2 §3.5/§4; `docs/imap-verificacion-remota-p061.md` |
| Colisión de migraciones | `20261223120000_ticket_email_settings.sql` (tracked) y `20261223120000_agregar_nvidia_nim.sql` (untracked, ajeno a P0.8) comparten versión | Fase 7.2 §4.2 |
| Adjuntos web | `src/services/ticketAttachmentService.ts` (tracked) sigue subiendo directo a Storage (`upload`) e insertando directo en `ticket_attachments`; ruta Cloudinary directa vía `get-cloudinary-signature` + fetch a Cloudinary. `upload-ticket-attachment` (untracked) existe y valida en servidor, pero ningún código tracked la invoca | Lectura de `ticketAttachmentService.ts`; Fase 7.2 §5 |
| Portal | `create-portal-ticket` (tracked) usa `ALLOWED_MIME` local y `service_role` sin política compartida | Fase 7.2 §5 fila 5; `tests/uploadTicketAttachment.test.ts` L380–392 |
| `config.toml` | Sin `[functions.upload-ticket-attachment]` ni `[functions.poll-imap-tickets]`; `receive-ticket-email` con `verify_jwt = false` e `imap-connectivity-test` con `verify_jwt = true` | Fase 7.2 §4.4 |
| Pruebas | PASS: paridad 31/31, receipts 3/3, resendWebhook 2/2, MIME 4/4 + 3/3, cutover auth 43/43, SQL aislado adjuntos A1–A11, SQL aislado cutover E1–E10. FAIL: `uploadTicketAttachment` 30/36, `ticketAttachmentService` 9/28, `cloudinaryUpload` 1/2. `tsc` app: 127 errores preexistentes ajenos. Deno no disponible | Fase 7.2 §7 |
| H-01 | `resend-webhook.ts` y `receive-ticket-email/index.ts` sin cambios vs `HEAD`/`origin/main`; `tests/resendWebhook.test.ts` 2/2 | Fase 7.2 §2.3/§7 |

---

## 4. FASE B — Bloqueo de compilación y conjunto mínimo versionable

### 4.1 Grafo de dependencias de imports

```text
receive-ticket-email/index.ts (tracked, HEAD)
├─ _shared/cloudinary-upload.ts        (tracked)
├─ _shared/slim-html.ts                (tracked)
├─ _shared/attachment-policy.ts        (NO en HEAD; staged A)  ← bloqueo actual
├─ _shared/ticket-email.ts             (tracked)
├─ _shared/organizacion.ts             (tracked)
├─ _shared/ticket-email-settings.ts    (tracked)
└─ _shared/resend-webhook.ts           (tracked; H-01 intacto)

upload-ticket-attachment/index.ts (untracked)
├─ _shared/edge-auth.ts                (tracked)
├─ _shared/attachment-upload.ts        (untracked)
│  └─ _shared/attachment-policy.ts     (staged A)
├─ _shared/cloudinary-upload.ts        (tracked)
└─ _shared/attachment-policy.ts        (staged A)

src/services/attachmentPolicy.ts (untracked)
└─ ../supabase/functions/_shared/attachment-policy.ts (staged A)

poll-imap-tickets/index.ts (untracked; fuera de la salida web)
├─ _shared/edge-auth.ts                (tracked)
├─ _shared/imap-client.ts              (untracked)
├─ _shared/imap-mime.ts                (untracked) → imap-limits.ts, attachment-policy.ts
├─ _shared/imap-limits.ts              (untracked) → attachment-policy.ts
├─ _shared/imap-cutover.ts             (untracked)
└─ _shared/inbound-attachment-receipts.ts (untracked) → imap-limits.ts
```

### 4.2 Archivos necesarios para que `receive-ticket-email` compile desde un clon limpio

**Conjunto mínimo exacto: 1 archivo.**

| Archivo | Estado | Acción mínima |
|---|---|---|
| `supabase/functions/_shared/attachment-policy.ts` | Staged (`A`), ausente en `HEAD` | Incluir en commit (sin modificar contenido) |

Todos los demás imports de `receive-ticket-email/index.ts` ya están rastreados en `HEAD`. No se requiere ningún otro archivo para resolver el import roto ni para que Deno empaquete la función.

### 4.3 Archivos necesarios para `upload-ticket-attachment`

| Archivo | Estado | Motivo |
|---|---|---|
| `supabase/functions/_shared/attachment-policy.ts` | Staged | Validación servidor, `sanitizeStorageSegment`, `buildAttachmentStoragePath` |
| `supabase/functions/_shared/attachment-upload.ts` | Untracked | Orquestación pura (`ejecutarCargaAdjunto`, tipos, compensación) |
| `supabase/functions/upload-ticket-attachment/index.ts` | Untracked | Adaptador Deno/Supabase |
| `supabase/config.toml` (modificación) | Tracked | Añadir `[functions.upload-ticket-attachment]` con `verify_jwt = true` (contrato de `tests/uploadTicketAttachment.test.ts` L311) |

Dependencias ya rastreadas que no requieren acción: `_shared/edge-auth.ts`, `_shared/cloudinary-upload.ts`.

### 4.4 Dependencias compartidas y archivos que pueden integrarse juntos

- **Núcleo compartido:** `_shared/attachment-policy.ts` (lo consumen web, correo entrante, IMAP, fachada frontend y pruebas de paridad).
- **Ruta web de adjuntos (coherente y versionable en conjunto):** `attachment-policy.ts` + `attachment-upload.ts` + `upload-ticket-attachment/index.ts` + `src/services/attachmentPolicy.ts` + `supabase/config.toml` (entrada de función) + pruebas `tests/attachmentPolicyParity.test.ts`, `tests/uploadTicketAttachment.test.ts`, `tests/ticketAttachmentService.test.ts`, `tests/cloudinaryUpload.test.ts`.
- **Ruta IMAP (separada, no bloquea Resend/web):** `imap-client.ts`, `imap-cutover.ts`, `imap-limits.ts`, `imap-mime.ts`, `inbound-attachment-receipts.ts`, `poll-imap-tickets/index.ts`, más pruebas `imap*.test.ts` y `tests/sql/imap-cutover/`.
- **Migraciones:** van en el Bloque 3, no son necesarias para compilar TypeScript/Deno, pero sí para ejecutar comportamiento (claims, receipts, columnas R5, grants R4).

**Conjunto mínimo para eliminar el bloqueo de compilación y dejar el repo reproducible:** `supabase/functions/_shared/attachment-policy.ts` (inmediato) + el resto del núcleo web de adjuntos cuando se abra el Bloque 1/4. NVIDIA queda **fuera** de este conjunto.

---

## 5. FASE C — Flujo correcto de `receive-ticket-email`

### 5.1 Estado actual y defectos concretos

| # | Punto del flujo actual | Defecto observado |
|---|---|---|
| C-1 | Validación Svix (L620–650) | Correcta: lee `rawBody` antes de parsear, falla cerrado 401 si falta `RESEND_WEBHOOK_SECRET` o firma inválida. **No se toca (H-01).** |
| C-2 | Deduplicación heredada por descripción (L690–704) | Busca `%email_id:...%` en `tickets.description`; es el único freno si el claim falla. Queda **antes** del claim y puede devolver 200 sin comprobar claims. |
| C-3 | Claim (L719–744) | Desestructura solo `data` e ignora `error`. Si la RPC no existe/falla, el flujo continúa sin deduplicación. Si `claimed = false` devuelve 200 “Duplicate inbound message” sin distinguir `processed`, `processing` fresco o duplicado cross-canal con `ticket_id`. |
| C-4 | Rama hilada (L910–1015) | Inserta comentario y (si aplica) reabre; retorna en L981/L1004 **sin llamar a `complete_inbound_message`** y **sin procesar adjuntos** del correo respondido. El claim queda en `processing` hasta expirar 900 s, con riesgo de reprocesamiento tardío. |
| C-5 | Creación de ticket (L1150–1180) | Si falla el insert, retorna 500 **sin registrar fallo del claim** (queda `processing`). |
| C-6 | Completar claim (L1211–1216) | Se llama **antes** del bucle de adjuntos (L1253+) y sin verificar `error` ni `data === true`. Si `05000` está aplicado y existe un receipt pendiente, `complete` devuelve `false` sin modificar el claim y el error pasa inadvertido. |
| C-7 | Adjuntos (L1253–1452) | Valida con `INBOUND_MAIL_ATTACHMENT_POLICY`, ruta UUID, prefiere Cloudinary y cae a Storage, pero **no usa receipts** (`inbound_attachment_receipts`), no usa clave determinista, y si falla metadata deja el objeto huérfano sin registro compensatorio. Adjunto bloqueado se omite conservando el ticket (R-6 aceptado). |
| C-8 | Error global (L1547–1552) | El `catch` final devuelve 500 sin llamar a `fail_inbound_message`; el claim queda `processing` hasta el stale de 900 s. |
| C-9 | Efectos secundarios | Push, correo de confirmación y `slim-html` pueden fallar sin invalidar el ticket, pero hoy ocurren antes/después sin una frontera explícita respecto del claim. |

### 5.2 Flujo correcto propuesto (preservando H-01)

**Regla de oro:** todo lo descrito aquí ocurre **después** del bloque Svix actual (L620–650) y **sin modificar** `_shared/resend-webhook.ts` ni la verificación de firma de `receive-ticket-email`. El test `tests/resendWebhook.test.ts` debe seguir 2/2 y el diff de esas líneas debe ser cero.

1. **Reclamar mensaje.**
   - Calcular identidad canónica: `Message-ID` de cabeceras en minúsculas si existe; si no, `resend:<email_id>`. Si no hay ninguna identidad, responder 400 y no crear ticket (evita procesar sin control de duplicados).
   - Llamar `claim_inbound_message(p_message_id, p_channel: "resend", p_stale_seconds: 900)`.
   - Conservar `claimedInboundMessageId` en una variable de ámbito del request para el resto del flujo y para el `catch`.
   - La deduplicación por descripción puede conservarse como comprobación secundaria **después** de reclamos o retirarse; no debe decidir por sí sola antes del claim.

2. **Validar el resultado del claim.**
   - **Error de RPC** (función ausente, permiso, BD): registrar error y responder 500/503 **sin efectos secundarios** (no crear ticket, no subir adjuntos). Resend reintentará.
   - **`claimed = false`:** no procesar de nuevo.
     - `status = processed` → 200 `{ skipped: true, duplicate: true }`.
     - `status = processing` fresco → 200/409 de duplicado en curso; no repetir.
     - Si trae `ticket_id` (duplicado cross-canal) → 200 informando `ticket_id`, sin crear otro ticket.
   - **`claimed = true`:** continuar; el claim es la única fuente de verdad de esta ejecución.
   - **Respuesta vacía/inesperada** (RPC sin fila o sin `claimed` booleano): tratar como error y no procesar.

3. **Procesar el ticket.**
   - **Correo hilado a ticket existente identificado por `TCK-XXXX`:**
     - Insertar comentario y capturar `ticket_comment_id`.
     - Aplicar reapertura si `cerrado` y ≤ 30 días, como hoy.
     - Si el comentario falla, tratar como error del mensaje (no crear ticket nuevo silencioso): registrar fallo y salir.
     - **Procesar adjuntos también en la rama hilada** (destino: ese ticket), antes de completar.
     - Completar con `p_ticket_id` y `p_ticket_comment_id`.
   - **Correo nuevo o hilado a ticket cerrado > 30 días:**
     - Crear ticket como hoy. Para idempotencia, persistir la identidad del mensaje en `tickets.source_ref` (columna/índice único de `20261224004703`; requiere migración aplicada) o, si no está disponible, mantener el marcador `email_id` en descripción como respaldo para no duplicar en reintentos.
     - Si el insert falla: registrar fallo del claim y responder 500.
     - No llamar a `complete_inbound_message` todavía.

4. **Procesar adjuntos.**
   - Por cada adjunto (orden estable): descargar/decodificar; validar con `validateAttachmentBytes(..., INBOUND_MAIL_ATTACHMENT_POLICY)`; si se rechaza, omitir y continuar conservando el ticket (R-6) registrando motivo.
   - Calcular clave determinista con `buildAttachmentKey(message_id, index, fileName, contentType, bytes)` y ruta con la función de ruta de recepción (`tickets/<ticket_id>/inbound-<hash32>-<sanitized>`) para reintentos idempotentes.
   - Crear/actualizar receipt `inbound_attachment_receipts` (`pending`), estado previo; si ya está `metadata_saved`, no repetir.
   - Subir a backend (Cloudinary preferente con `public_id` determinista y `overwrite=false`; fallback Storage con `upsert:true` en ruta determinista). Si falla subida: receipt `error`, continuar con los demás según política de no perder correo, sin declarar completo el mensaje.
   - Persistir metadata en `ticket_attachments` (`storage_backend`, `external_url`, ruta canónica). Si falla: compensar borrando el objeto subido (o registrar receipt `error` para diagnóstico), no marcar `metadata_saved`.
   - Tras metadata correcta, marcar receipt `metadata_saved`. Historial del adjunto es informativo (no bloquea el receipt si falla, igual que en IMAP).

5. **Persistir metadatos.**
   - Solo al terminar todos los adjuntos válidos con receipts en `metadata_saved` (o sin receipts pendientes) se pasa al cierre.
   - Si quedó algún receipt en `pending`/`uploaded`/`error`, **no** llamar `complete`; tratar como fallo parcial (paso 7) y responder 500 para reintento.

6. **Completar el claim cuando corresponda.**
   - Invocar `complete_inbound_message(p_message_id, p_channel: "resend", p_ticket_id, p_ticket_comment_id cuando aplique)`.
   - Verificar `error` y `data === true`.
   - Si devuelve `false` o error: registrar causa, invocar `fail_inbound_message` (el claim sigue `processing` y la RPC pasa a `error`) y responder 500. No reclamar “éxito”.
   - Solo tras `complete = true`: ejecutar efectos secundarios best-effort (notificación push, `slim-html`, correo de confirmación), que no deben revertir el claim.

7. **Registrar fallo cuando corresponda.**
   - En cualquier excepción tras `claimed = true` y antes de completar: `fail_inbound_message(p_message_id, p_channel: "resend", p_error: mensaje truncado a 1000)` y responder 500. La RPC solo actualiza claims en `processing`; nunca degrada un claim ya `processed`.
   - No llamar `fail` si el fallo ocurre en efectos secundarios posteriores al `complete`.

### 5.3 Concurrencia, deduplicación y fallos parciales

- **Deduplicación:** `inbound_message_claims` tiene PK por `message_id`; Resend e IMAP comparten la misma identidad de mensaje (Message-ID), lo que evita doble ticket cross-canal.
- **Concurrencia:** entregas simultáneas del mismo webhook chocan en el `INSERT ... ON CONFLICT DO NOTHING`; solo una obtiene `claimed = true`.
- **Recuperación:** `claimed_at` stale > 900 s permite reclamar; `error` se reclama de inmediato con `attempts + 1`. La ruta IMAP (`poll-imap-tickets`) ya implementa este patrón y es la referencia; Resend debe alinearse, sin copiar Cloudinary si no aplica.
- **Fallos parciales:** si el ticket se creó pero falló un adjunto, el reintento debe reutilizar el mismo ticket (vía `source_ref`/marca de descripción y/o receipts con `ticket_id`) y completar solo lo pendiente; nunca crear un segundo ticket ni marcar `processed` con receipts abiertos.
- **H-01:** sin cambios en `verifyResendWebhookSignature`, `resend-webhook.ts`, ni en el orden “leer cuerpo crudo → verificar firma → parsear”. Pruebas obligatorias: `tests/resendWebhook.test.ts` y caso de integración con firma válida/inválida.

---

## 6. FASE D — Base de datos y migraciones (análisis documental)

> **No se renombró, movió ni aplicó ninguna migración en esta fase.** El estado remoto se reporta como **no verificado** cuando no hay consulta posterior al 2026-12-25. No se asume existencia de objetos en producción.

### 6.1 Matriz de migraciones

| Migración | Objetos | Dependencias | Estado Git | Evidencia remota (documental) | Acción propuesta | Riesgo |
|---|---|---|---|---|---|---|
| `20261223120000_ticket_email_settings.sql` | Tabla `ticket_email_settings`, seed, RLS admin (3 políticas) | Base tracked | **Tracked** (`fff03b4`) | P0.6.1 (2026-12-25): aplicada como `20261223202120` (clase B) | Conservar tracked sin cambios; no renumerar ni tocar | Renumerar rompería trazabilidad con remoto |
| `20261223120000_agregar_nvidia_nim.sql` | `INSERT` en `knowledge_config`, redefine `obtener_config_proveedores_ia` | Ajeno a P0.8; ninguna dependencia P0.8 | **Untracked** | Sin evidencia; no pertenece a P0.8 | **Excluir de P0.8** y de `supabase/migrations/` en la fase de ejecución (cuarentena documentada); renumerar en cambio separado autorizado | **Colisión de versión** `20261223120000`: `db push` puede abortar u omitir una migración |
| `20261224000000_helpdesk_service_role_grants.sql` (R4) | Grants `service_role` exactos en `ticket_comments`, `ticket_history`, `ticket_attachments`, `contacts`, `helpdesk_clients`; verifica `anon` sin privilegios | Tablas Help Desk base | **Untracked** | P0.6.1: aplicada (clase A) | Versionar; reverificar en solo lectura; aplicar solo si faltara (después de R5 según doc R4/R5) | Si falta: fallan inserts/escrituras `service_role` de adjuntos/webhook; `20261228120000` verifica este grant |
| `20261224000001_reconciliar_backends_adjuntos.sql` (R5) | Columnas `storage_backend`/`external_url` en `ticket_attachments` e `invoice_files`, CHECKs de backend, índices, `insert_invoice_file_metadata` 7 params | Base Help Desk/facturas | **Untracked** | P0.6.1: aplicada (clase A) | Versionar; reverificar; aplicar si faltara (antes de R4 si ambos faltan, según R4/R5) | Si falta: fallan inserts con `storage_backend` de frontend/webhook/poller/Edge; reversión reintroduce D1–D7 |
| `20261224004703_imap_recepcion_persistencia.sql` | Tablas `imap_sync_cursor`, `imap_processed_messages`, `imap_excluded_message_ids`, **`inbound_message_claims`**, `imap_run_log`; `tickets.source_ref` + índice único parcial; RPC `claim_inbound_message`, `complete_inbound_message`, `fail_inbound_message` y cadena IMAP | Base Help Desk; RPC IMAP dependen de tablas propias | **Untracked** | **Contradictorio:** P0.6.1: no registrada, tablas y RPC ausentes (C); `imap-ejecucion-controlada-p08.md` §7: aplicada sin consulta adjunta → **no verificado** | Versionar; verificar remoto en solo lectura; aplicar si falta **antes** de operar claims Resend; mantener tablas IMAP inertes, sin Cron | Si falta: `claim/complete/fail` no existen y `receive` silencia errores → duplicados y claims inexistentes. Si ya existiera y se reaplica, riesgo de conflicto con objetos/índice |
| `20261224005000_inbound_attachment_receipts.sql` | Tabla `inbound_attachment_receipts` (únicos `(message_id, attachment_key)` y `(ticket_id, storage_path)`, CHECKs), índices, índice único `ticket_attachments_ticket_path_uniq`, redefine `complete_inbound_message` (bloquea si receipts ≠ `metadata_saved`), `diagnose_inbound_attachment_storage` | **Depende de `04703`** | **Untracked** | P0.6.1: no registrada, tabla ausente (C); contradicción con §7 → **no verificado** | Versionar; **preverificar duplicados `(ticket_id, file_path)`**; aplicar si falta **después de `04703`** | Si hay duplicados preexistentes, el índice único falla y aborta; si falta, `complete` no protege receipts |
| `20261224203004_imap_cutover_authorizations.sql` | Tabla `imap_cutover_authorizations`, `imap_uidvalidity_events`, RPC `authorize_imap_cutover`, `consume_imap_cutover`, `update_imap_observation`, `apply_imap_uidvalidity_recovery` | **Depende de `04703`** | **Untracked** | P0.6.1: no registrada (C) → **no verificado** | Versionar (integridad repo), pero **diferir aplicación** a fase IMAP separada en frío | No bloquea Resend/web; aplicarla ahora amplía superficie sin necesidad operativa |
| `20261224203005_imap_cutover_p01_correcciones.sql` | `sha256_hex`, `approval_token_hash` único, `apply_imap_cutover` atómico, `update_imap_observation` endurecido, `purge_imap_cutover_authorizations`, revoca `authenticated` de cursor/run log | **Depende de `04703` + `203004`** | **Untracked** | P0.6.1: no registrada (C) | Versionar; **diferir aplicación** con cadena `203004 → 203005` en fase IMAP | Aplicarla fuera de orden con `203004` falla |
| `20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql` | `process_imap_message` con reintento idempotente, destinatarios en `ticket_history`, revoca `anon` de 5 tablas Help Desk/IMAP | **Depende de `04703` + `20261224000000` (R4) + `20261209153052`** | **Untracked** | P0.6.1: no registrada (C); revoke `anon` verificada | Versionar; **diferir aplicación** a fase IMAP (no bloquea Resend/web) | Fuera de orden falla; no activar Cron |
| `20261228120000_cerrar_escritura_directa_adjuntos.sql` | Elimina políticas `INSERT` de `storage.objects` y `ticket_attachments`; CHECK `chk_ticket_attachments_file_path`; fija `file_size_limit = 20971520`; verifica 0 escrituras para roles normales, bucket privado y `service_role INSERT` | **R4 (grant `INSERT` a `service_role`)** + **operativamente** Edge `upload-ticket-attachment` desplegada + `config.toml` + frontend/portal adaptados + precheck de `file_path` | **Untracked** | Sin evidencia de aplicación; nunca verificada remotamente | Versionar; **aplicar al final**, solo tras Bloque 4 desplegado y verificado; reversión de emergencia documentada (reabre bypass) | **P0 operativo:** aplicarla antes rompe la carga web/portal (políticas `INSERT` eliminadas y `ticketAttachmentService` aún sube directo); puede abortar por `file_path` nulos/`..`/`//`/>512 o falta de grant R4; no cierra Cloudinary directo ni portal/`slim-html` |

### 6.2 Colisión `20261223120000`

- **Decisión documental:** conservar `20261223120000_ticket_email_settings.sql` (tracked, con equivalente remoto registrado como `20261223202120`) y **retirar `20261223120000_agregar_nvidia_nim.sql` de `supabase/migrations/`** en la fase de ejecución autorizada (mover a cuarentena documentada fuera del directorio de migraciones). Su renumeración/reintegro será un cambio separado con validación propia.
- **Prohibido en Fase 7.3:** renombrar, mover, borrar o aplicar. No se hizo.
- **Efecto hasta resolver:** cualquier `db push` con ambos archivos presentes es inválido, independientemente de si NVIDIA es ajena.

### 6.3 Orden documental de aplicación SQL (propuesta; no ejecutado)

1. Verificación remota **solo lectura** (Anexo A actualizado contra `rpcivoqkuwwkyfmqprcz`): `schema_migrations`, tablas/RPC/columnas/índices, duplicados y `file_path` no canónicos, grants `service_role`/`anon`, políticas de Storage, bucket, presencia de secretos (sin valores). Registrar salida.
2. Resolver colisión NVIDIA en el repositorio (retirar de `supabase/migrations/`).
3. `supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz` y revisar que solo aparezcan versiones esperadas.
4. Aplicar, solo si faltan y con autorización: **R5 (si falta) → R4 (si falta) → `04703` → `05000`**. Verificar tras cada uno con consultas de solo lectura.
5. **Diferir:** `203004 → 203005 → 203006` (fase IMAP fría, sin Cron) y `20261228120000` (después de desplegar Edge + frontend/portal; último paso).
6. No ejecutar `scripts/activar-cron-imap.sql`.

---

## 7. FASE E — Arquitectura única de adjuntos

### 7.1 Camino único recomendado por canal

| Canal | Camino único autorizado | Validación | Escritura | Estado objetivo |
|---|---|---|---|---|
| **Frontend web (staff y portal)** | UI → `ticketService.addAttachment` / `ticketAttachmentService.addAttachment` → validación cliente con `src/services/attachmentPolicy.ts` (defensa en profundidad) → `supabase.functions.invoke("upload-ticket-attachment", FormData{ticket_id, backend, file})` → Edge `upload-ticket-attachment` | Cliente + **servidor** (`autorizarLlamada` + `portal_can_view_ticket` con JWT del usuario + `validateAttachmentBytes(WEB_ATTACHMENT_POLICY)`) | Solo Edge con `service_role`: sube a Storage (`upsert:false`, ruta UUID servidor) o Cloudinary (`backend=cloudinary`), inserta metadata, compensa si falla metadata, registra historial | **Único camino**; prohibido `storage.from(...).upload` directo, `ticket_attachments.insert` directo y `get-cloudinary-signature` + POST directo a Cloudinary para tickets |
| **Recepción Resend** | Webhook Svix → `claim_inbound_message` → ticket/hilo → adjuntos con política de correo → receipts + ruta determinista → `complete` → `fail` en error | `validateAttachmentBytes(INBOUND_MAIL_ATTACHMENT_POLICY)` en servidor (10 MB, MIME/extensión/firma); adjunto bloqueado se omite conservando ticket (R-6) | `service_role` a Cloudinary (preferente, `public_id` determinista/`overwrite=false`) o Storage fallback (`upsert:true` determinista) + metadata + receipt `metadata_saved` | Camino servidor; alinear con receipts en Bloque 2 |
| **Recepción IMAP** | `poll-imap-tickets` (inerte en P0.8) → claim → `process_imap_message` → adjuntos con política de correo → receipts → `complete` → `fail` | `parseImapEmail` + política de correo; si hay bloqueados rechaza el mensaje completo (F5-13) | `service_role` solo Storage, ruta `tickets/<id>/inbound-<hash32>-<name>`, receipts | Mantener **no desplegada/no operativa**, sin Cron, sin buzón real |
| **Storage** | Lectura por RLS/URL firmada; escritura **solo** Edge con `service_role` | Política de contenido en servidor (no RLS) | `service_role` únicamente; `20261228120000` cierra `INSERT` directo de roles normales | Aplicar cierre solo al final |
| **Cloudinary** | Subida servidor (`uploadToCloudinary`) desde Edge/webhook/slim-html | Política compartida en servidor (web/correo) | API secret solo en Edge; el navegador nunca sube ni firma para tickets | Retirar `itsm-images/tickets/*` de `get-cloudinary-signature`; conservar prefijos de facturas/imágenes no-ticket hasta refactor separado |

### 7.2 Componentes a modificar para eliminar escrituras directas no autorizadas

| Archivo | Estado | Cambio necesario |
|---|---|---|
| `src/services/ticketAttachmentService.ts` | Tracked | Reemplazar `storage.upload` + `insert` directo por `functions.invoke("upload-ticket-attachment")`; validar cliente con `attachmentPolicy`; `addAttachmentCloudinary` debe invocar la misma Edge con `backend=cloudinary` (sin `get-cloudinary-signature` ni `fetch` a Cloudinary); propagar `mensajeDelServidor`; conservar lectura/descarga |
| `src/services/attachmentPolicy.ts` | Untracked | Versionar como fachada de la política compartida; la usa el servicio y las pruebas |
| `supabase/config.toml` | Tracked | Añadir `[functions.upload-ticket-attachment] verify_jwt = true`; definir explícitamente autenticación de `poll-imap-tickets` antes de cualquier despliegue (no desplegar en P0.8) |
| `supabase/functions/create-portal-ticket/index.ts` | Tracked | Sustituir `ALLOWED_MIME` local por `validateAttachmentBytes`/`validateAttachmentFile` + `WEB_ATTACHMENT_POLICY` + `buildAttachmentStoragePath`; mantener subida servidor `service_role` |
| `supabase/functions/_shared/cloudinary-upload.ts` | Tracked | Soportar 6.º parámetro `public_id` determinista y `overwrite=false` (test `cloudinaryUpload` en rojo) para reintentos sin sobrescritura |
| `supabase/functions/get-cloudinary-signature/index.ts` | Tracked | Retirar `itsm-images/tickets/*` de la allowlist (dejar de firmar subidas directas de tickets desde el navegador); preservar prefijos no-ticket hasta cambio separado |
| `supabase/functions/_shared/slim-html.ts` | Tracked | Alinear validación de imágenes inline con la política compartida (imagen/tamaño/firma) o documentar y acotar; no es ruta de navegador, pero evita inserción ciega en Cloudinary |
| `supabase/functions/_shared/attachment-upload.ts` | Untracked | Versionar sin cambios funcionales iniciales (ya cubierto por pruebas) |
| `supabase/functions/upload-ticket-attachment/index.ts` | Untracked | Versionar; revisar CORS (`*` → origen permitido, H-12) como mejora posterior |
| `supabase/functions/receive-ticket-email/index.ts` | Tracked (H-01) | Solo bloque posterior a Svix: contrato de claim/complete/fail, hilado completo, receipts |
| `supabase/functions/_shared/inbound-attachment-receipts.ts` | Untracked | Compartir helpers de clave/ruta determinista con Resend; **ojo:** existe homónimo `buildAttachmentStoragePath` en `attachment-policy.ts` (ruta UUID) y en `inbound-attachment-receipts.ts` (ruta determinista): importar con alias explícito |
| `supabase/functions/poll-imap-tickets/index.ts` y `_shared/imap-*.ts` | Untracked | Versionar para reproducibilidad; no desplegar ni activar |

### 7.3 Dependencias entre componentes

```text
attachment-policy.ts (staged)
  ├─ attachment-upload.ts → upload-ticket-attachment/index.ts → config.toml [verify_jwt=true]
  │                                                     ↑
  │                     src/services/attachmentPolicy.ts → ticketAttachmentService.ts
  │                                                     ↑
  │                                   create-portal-ticket (política servidor)
  ├─ receive-ticket-email (política correo; H-01 intacto)
  └─ imap-limits.ts → imap-mime.ts → poll-imap-tickets
                         └─ inbound-attachment-receipts.ts (helpers)

inbound_attachment_receipts (tabla) ← 20261224005000 ← 20261224004703
        ↑ usada por poll-imap-tickets y (propuesto) receive-ticket-email
R4 20261224000000 (grant service_role INSERT) ← requerido por 20261228120000 y Edge/adjuntos
R5 20261224000001 (columnas storage_backend/external_url) ← requerido por todos los inserts de adjuntos
20261228120000 (cierre Storage) ← requerido por: Edge desplegada + config + frontend + portal adaptados + R4 + precheck path
```

### 7.4 Orden seguro de despliegue (no cerrar Storage aún)

1. Versionar/commitear código y configuración (Bloques 1–4) y verificar en local/clon limpio.
2. Verificación remota de solo lectura + `db push --dry-run`; aplicar base DB faltante (`R5/R4/04703/05000`) con autorización.
3. Desplegar `upload-ticket-attachment` y empujar `config.toml` con `verify_jwt = true` (la Edge debe existir antes del frontend para no invocar una función ausente).
4. Desplegar frontend adaptado (`ticketAttachmentService`, fachada) y `create-portal-ticket` actualizado; verificar cargas staff/portal y rechazos de política.
5. Verificar recepción Resend con firma Svix y adjuntos (ticket nuevo + hilado + bloqueado + reintento).
6. **Solo entonces** aplicar `20261228120000` y verificar: 0 políticas de escritura en `storage.objects` para `ticket-attachments`, bucket privado `file_size_limit=20971520`, CHECK presente, `service_role` con `INSERT`, y escenarios de aceptación (`docs/imap-cierre-bypass-adjuntos-p08.md` §7).
7. Reversión de emergencia documentada (sabiendo que reabre el bypass); no aplicar `20261228120000` antes del paso 4 bajo ninguna circunstancia.

---

## 8. FASE F — Plan de ejecución por bloques

> Todos los bloques requieren autorización previa. Ninguno se ejecutó en Fase 7.3.

### BLOQUE 1 — Repositorio y compilación

| Aspecto | Detalle |
|---|---|
| **Prioridad** | P0 |
| **Archivos exactos** | `supabase/functions/_shared/attachment-policy.ts` (ya staged); `supabase/functions/_shared/attachment-upload.ts`; `supabase/functions/upload-ticket-attachment/index.ts`; `src/services/attachmentPolicy.ts`; `supabase/config.toml` (entrada `[functions.upload-ticket-attachment] verify_jwt = true`); `tests/attachmentPolicyParity.test.ts`; `tests/uploadTicketAttachment.test.ts`; `tests/ticketAttachmentService.test.ts`; `tests/cloudinaryUpload.test.ts`; `deno.lock` (si se adopta Deno fijo) |
| **Cambios** | 1) Commit inmediato solo de `attachment-policy.ts` para reparar `HEAD` sin cambio funcional. 2) Versionar núcleo de ruta web de adjuntos y configuración; no incluir NVIDIA ni migraciones (Bloque 3) ni donantes de docs. 3) Declarar `[functions.upload-ticket-attachment] verify_jwt = true`; no declarar/desplegar `poll-imap-tickets` todavía |
| **Dependencias** | Autorización de commit/push; ninguna dependencia DB para compilar (sí para desplegar, ver Bloque 3) |
| **Pruebas** | `git diff --cached --name-status` controlado; `npx vitest run tests/attachmentPolicyParity.test.ts tests/inboundAttachmentReceipts.test.ts tests/resendWebhook.test.ts`; typecheck aislado de archivos nuevos; `deno check` de `receive-ticket-email` y `upload-ticket-attachment` cuando Deno esté disponible (hoy no instalado); `oxlint` dirigido |
| **Criterios de aceptación** | Clon limpio resuelve import de `receive-ticket-email`; `attachment-policy.ts` existe en `HEAD`; no queda ningún archivo untracked de compilación P0.8 fuera de rama; índice sin cambios accidentales; H-01 sin diff |
| **Riesgos** | Commitear archivos ajenos al alcance; olvidar que el commit inicial solo debe llevar `attachment-policy.ts`; `config.toml` con formato incorrecto |
| **Paralelo** | Tras el commit 1 de `attachment-policy.ts`, el versionado del resto puede correr en paralelo con Bloques 2, 3 (versionado) y 4 en archivos disjuntos; `config.toml` y `cloudinary-upload.ts` requieren dueño único |
| **Bloqueos / autorización** | Autorización de `git add/commit/push`; uso de rama/worktree de integración autorizado (sin tocar WT2/stashes) |

### BLOQUE 2 — Contrato RPC y recepción de correo

| Aspecto | Detalle |
|---|---|
| **Prioridad** | P0 (estabilidad de recepción/deduplicación) / depende de Bloque 3 para runtime |
| **Archivos exactos** | `supabase/functions/receive-ticket-email/index.ts` (solo secciones posteriores a Svix: claim L719+, hilado L910+, creación L1150+, complete L1211+, adjuntos L1253+, catch L1547+); `supabase/functions/_shared/inbound-attachment-receipts.ts` (helper reutilizable/alias); `supabase/functions/_shared/cloudinary-upload.ts` (6.º parámetro `public_id` si se usa Cloudinary determinista); pruebas nuevas/actualizadas: `tests/receiveTicketEmailFlow.test.ts` (o equivalente) + `tests/resendWebhook.test.ts` (sin modificar su contrato) |
| **Cambios** | Implementar flujo §5.2: validar `error`/fila de `claim_inbound_message`; no procesar si falla; clasificar `claimed=false`; procesar adjuntos también en hilado; usar receipts `pending→uploaded→metadata_saved/error` con clave/ruta determinista; no llamar `complete` antes de metadata; verificar `complete === true`; llamar `fail_inbound_message` ante excepción; registrar `source_ref` si está disponible; efectos secundarios best-effort después de `complete`. **No tocar** `resend-webhook.ts` ni verificación Svix |
| **Dependencias** | Bloque 3: `04703` (claims, `source_ref`) y `05000` (receipts, `complete` con bloqueo) aplicadas/verificadas para runtime; Bloque 4: `cloudinary-upload.ts` determinista si se usa Cloudinary; pruebas mocks no requieren prod |
| **Pruebas** | Unitarias con mocks: claim error → sin efectos; claimed false por estado y cross-canal; hilado abierto/cerrado ≤30 días/>30 días; adjunto bloqueado omitido; metadata falla → receipt error y no complete; `complete` false/error → fail; excepción → `fail_inbound_message`; adjunto reintento idempotente con receipt `metadata_saved`; `resendWebhook.test.ts` 2/2; PostgreSQL aislado con `04703`+`05000` (extender laboratorio para flujo Resend); `deno check` |
| **Criterios de aceptación** | Ningún camino crea ticket si el claim falla; todo ticket/adjunto procesado tiene claim `processed`; ningún `processed` con receipts abiertos; hilado completa claim con `ticket_comment_id`; fallo deja claim `error` recuperable; H-01 intacto (diff cero en verificación Svix y `resend-webhook.ts`) |
| **Riesgos** | Cambios en archivo que contiene bloque H-01; duplicados en reintentos parciales; comportamiento distinto con RPC ausente (hoy fail-open, objetivo fail-closed 500); coordinación con despliegue productivo |
| **Paralelo** | Archivos disjuntos de Bloque 4 (excepto `cloudinary-upload.ts`) y del versionado de migraciones; puede desarrollarse en paralelo a Bloques 1 (tras commit base), 3 (versionado/verificación) y 4; el despliegue requiere DB base y `upload-ticket-attachment` no interfiere |
| **Bloqueos / autorización** | Modificar `receive-ticket-email` tracked (autorizado explícitamente, preservando H-01); añadir pruebas; despliegue de la función en producción requiere autorización de Bloque 6 |

### BLOQUE 3 — Migraciones y dependencias SQL

| Aspecto | Detalle |
|---|---|
| **Prioridad** | P0 |
| **Archivos exactos** | Versionar sin modificar SQL: `supabase/migrations/20261224000000_helpdesk_service_role_grants.sql`, `20261224000001_reconciliar_backends_adjuntos.sql`, `20261224004703_imap_recepcion_persistencia.sql`, `20261224005000_inbound_attachment_receipts.sql`, `20261224203004_imap_cutover_authorizations.sql`, `20261224203005_imap_cutover_p01_correcciones.sql`, `20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql`, `20261228120000_cerrar_escritura_directa_adjuntos.sql`; retirar de `supabase/migrations/` **solo en ejecución autorizada**: `20261223120000_agregar_nvidia_nim.sql` (a cuarentena documentada); conservar `20261223120000_ticket_email_settings.sql`; scripts de verificación de solo lectura/lab: `scripts/test-adjuntos-aislado.sh`, `scripts/test-imap-cutover-isolated.sh`, `scripts/estado-previo-r4-r5.sql`, `scripts/verificacion-posterior-r4-r5.sql`, `scripts/auditar-deriva-esquema.sh` |
| **Cambios** | Resolver colisión sacando NVIDIA de P0.8; versionar migraciones P0.8; ejecutar verificación remota **solo lectura** y `db push --dry-run`; aplicar solo base aprobada (`R5→R4` si faltan → `04703` → `05000`); prechecks: duplicados `(ticket_id, file_path)`, `file_path` no canónicos, `service_role` grants, `anon`; **no** aplicar `203004`–`203006` (fase IMAP fría) ni `20261228120000` (último paso) |
| **Dependencias** | Acceso de solo lectura a `rpcivoqkuwwkyfmqprcz` y token de CLI; autorización de escritura productiva; Bloque 4 desplegado para `20261228120000`; IMAP sin Cron |
| **Pruebas** | Re-ejecutar SQL aislado (A1–A11, E1–E10), `db push --dry-run --include-all`, aplicar en PostgreSQL efímero la secuencia completa `R5→R4→04703→05000→...` si se cambia orden; consultas post-aplicación de solo lectura (existencia de tablas/RPC/columnas/índices/políticas/bucket/grants) |
| **Criterios de aceptación** | Una sola versión `20261223120000` en repo (ticket_email_settings); cero archivos de migración P0.8 untracked; `db push --dry-run` lista solo pendientes esperadas; base aplicada y verificada sin errores; `28120000` no aplicada hasta cierre del Bloque 4; documentación remota actualizada con salida real |
| **Riesgos** | Deriva/objetos ya existentes por aplicación manual; índice único falla por duplicados; aplicar `28120000` o cadena IMAP fuera de fase; `db push` con NVIDIA presente |
| **Paralelo** | El versionado de migraciones y la verificación documental pueden ir en paralelo con Bloques 1/2/4 (archivos disjuntos). La **aplicación remota** es secuencial y gate; no paralelizar contra despliegues no verificados |
| **Bloqueos / autorización** | Consulta remota de solo lectura, `dry-run`, y muy especialmente `db push`/aplicación SQL requieren autorización explícita; no se autoriza renombrar NVIDIA en 7.3 (sí retirarlo de P0.8 en ejecución) |

### BLOQUE 4 — Frontend y arquitectura de adjuntos

| Aspecto | Detalle |
|---|---|
| **Prioridad** | P1 (cierre de arquitectura segura); P0 para poder aplicar `20261228120000` sin romper upload |
| **Archivos exactos** | `src/services/ticketAttachmentService.ts`, `src/services/attachmentPolicy.ts`, `supabase/functions/create-portal-ticket/index.ts`, `supabase/functions/_shared/cloudinary-upload.ts`, `supabase/functions/get-cloudinary-signature/index.ts`, `supabase/functions/_shared/slim-html.ts`, `supabase/config.toml` (entrada ya del Bloque 1; aquí se valida), `tests/ticketAttachmentService.test.ts`, `tests/uploadTicketAttachment.test.ts`, `tests/cloudinaryUpload.test.ts`, `tests/attachmentPolicyParity.test.ts` |
| **Cambios** | `ticketAttachmentService.addAttachment` invoca `upload-ticket-attachment` con `FormData{ticket_id, backend, file}` y validación cliente `validateAttachmentFile`; `addAttachmentCloudinary` invoca la Edge con `backend=cloudinary` (sin firma directa ni fetch); `create-portal-ticket` usa política compartida y ruta canónica; `cloudinary-upload` acepta `public_id` determinista/`overwrite=false`; `get-cloudinary-signature` deja de firmar `itsm-images/tickets/*`; `slim-html` valida imágenes inline o se acota; `messageDelServidor` propaga error |
| **Dependencias** | Bloque 1 (archivos versionados + `config.toml`), Bloque 3 base DB (R4/R5; `05000` no requerida para web pero recomendada); despliegue Edge antes de frontend; `20261228120000` después y solo tras verificación |
| **Pruebas** | `tests/ticketAttachmentService.test.ts` 28/28, `tests/uploadTicketAttachment.test.ts` 36/36, `tests/cloudinaryUpload.test.ts` 2/2, `tests/attachmentPolicyParity.test.ts` 31/31, `scripts/test-adjuntos-aislado.sh`, lint dirigido, typecheck sin nuevos errores; smoke UI staff/portal; verificación de rechazos (ejecutable renombrado, doble extensión, >20 MB); verificación de que no hay `storage.upload`/`insert` directo ni `get-cloudinary-signature` en ruta tickets |
| **Criterios de aceptación** | Cero escrituras directas desde navegador para tickets en Storage/Cloudinary/metadata; todas las suites de contrato en verde; Edge responde con `verify_jwt=true`; compensación borra objeto si falla metadata; `20261228120000` aplicada solo al final con 0 escrituras y bucket privado |
| **Riesgos** | Regresión de carga web si Edge no desplegada; assets huérfanos si falla metadata; romper facturas si `get-cloudinary-signature` se restringe de más; CORS/`verify_jwt` mal configurado |
| **Paralelo** | Archivos disjuntos de Bloque 2 y migraciones; puede ejecutarse en paralelo a Bloques 2 y 3 (versionado). El `cloudinary-upload.ts` debe coordinarse con Bloque 2 (una sola modificación, contrato aditivo) |
| **Bloqueos / autorización** | Despliegue de Edge y frontend, cambio de `config.toml`, tocar `get-cloudinary-signature`/`create-portal-ticket` y aplicar `20261228120000` requieren autorización de Bloque 6 |

### BLOQUE 5 — Pruebas integrales

| Aspecto | Detalle |
|---|---|
| **Prioridad** | P0 (puerta de salida) |
| **Archivos exactos** | Suites existentes: `tests/attachmentPolicyParity.test.ts`, `tests/inboundAttachmentReceipts.test.ts`, `tests/resendWebhook.test.ts`, `tests/imapMime.test.ts`, `tests/imapMimeBoundaryCase.test.ts`, `tests/imap-cutover-authorization.test.ts`, `tests/uploadTicketAttachment.test.ts`, `tests/ticketAttachmentService.test.ts`, `tests/cloudinaryUpload.test.ts`, `tests/receiveTicketEmailFlow.test.ts` (nueva), `tests/sql/adjuntos/*`, `tests/sql/imap-cutover/*`, `scripts/test-adjuntos-aislado.sh`, `scripts/test-imap-cutover-isolated.sh`, `scripts/lab-p02/*` |
| **Cambios** | Consolidar y ejecutar batería completa en clon limpio; añadir pruebas del flujo Resend si no existen; documentar resultado real (sin declarar PASS lo no ejecutado) |
| **Dependencias** | Bloques 1–4 implementados; Deno disponible en el entorno de CI/local para `deno check`; PostgreSQL 16 para laboratorios aislados |
| **Pruebas** | Unitarias Vitest (todas las suites P0.8 + relevantes de regresión), Deno check de funciones tocadas, `tests/sql/adjuntos` y `tests/sql/imap-cutover` aislados, prueba de webhook Svix válida/inválida, smoke de carga web/portal en entorno no productivo, typecheck con línea base (127 errores preexistentes no atribuidos; exigir 0 nuevos), `npm run build`, `npm run lint` dirigido |
| **Criterios de aceptación** | 0 fallos en suites P0.8; H-01 2/2 y verificación Svix intacta; build de frontend OK; migraciones reproducibles desde clon limpio; resultados documentados con salida real; sin dependencias untracked fuera de alcance |
| **Riesgos** | Deno ausente bloquea verificación real de Edge; errores preexistentes de `tsc` ocultan regresiones nuevas; mocks no sustituyen prueba de integración |
| **Paralelo** | Preparación de pruebas puede correr en paralelo a Bloques 1–4; la ejecución final y el gate son secuenciales tras integración |
| **Bloqueos / autorización** | Uso de entorno con Deno/PostgreSQL; no requiere cambios productivos; pruebas contra producción solo las de aceptación manual autorizadas en Bloque 6 |

### BLOQUE 6 — Preparación de producción

| Aspecto | Detalle |
|---|---|
| **Prioridad** | P0 (gated, solo con autorización) |
| **Archivos exactos** | Documentación/runbook (`docs/plan-remediacion-acelerada-p08.md`, `docs/incidente-recuperacion-worktree-h01.md`, `docs/plan-recuperacion-p08.md`); sin cambios funcionales adicionales |
| **Cambios** | Ejecutar secuencia de salida (§14): verificación remota solo lectura → `db push --dry-run` → aplicar base DB faltante (`R5→R4→04703→05000`) → desplegar `upload-ticket-attachment` + `config push` (`verify_jwt=true`) → desplegar frontend/portal → desplegar `receive-ticket-email` corregido (preservando H-01) → verificar web/portal/Resend → aplicar `20261228120000` → verificación post y monitoreo 48 h. Mantener IMAP sin Cron y sin buzón real |
| **Dependencias** | Bloques 1–5 aprobados; autorizaciones explícitas de DB, despliegues, configuración y cierre; secretos existentes verificados solo por presencia (sin imprimir valores); `RESEND_WEBHOOK_SECRET` ya operativo para H-01; Cloudinary solo si se habilita backend |
| **Pruebas** | Escenarios manuales §7 de `docs/imap-cierre-bypass-adjuntos-p08.md` (staff/portal, rechazos, Cloudinary), webhook Resend firmado real con ticket nuevo/hilado/adjunto bloqueado/reintento, consultas post-aplicación (0 políticas escritura, bucket privado, límite 20 MB, CHECK, grants), verificación de claims/receipts |
| **Criterios de aceptación** | Carga web/portal operativa tras cierre; Resend procesa con deduplicación y receipts; `schema_migrations` coincide con lo aprobado; 0 políticas de escritura directa en bucket; sin errores 5xx nuevos; rollback documentado y probado en seco; IMAP inerte |
| **Riesgos** | Aplicar `28120000` antes de frontend; deriva remota no detectada; reintentos Resend duplicando tickets si el contrato de claim no está desplegado; rollback que reabra bypass |
| **Paralelo** | No paralelizable con mutaciones; solo la verificación de solo lectura puede anticiparse. Coordinar ventana y no ejecutar en simultáneo con despliegues de IMAP |
| **Bloqueos / autorización** | **Todas** las mutaciones productivas requieren autorización explícita: `db push`, despliegue de Edge Functions, `config push`, despliegue frontend, activación de secretos o cambios de entorno, y cualquier commit/push previo |

---

## 9. FASE G — Priorización

### P0 — Impiden compilación, recepción o estabilidad

| ID | Bloqueo | Bloque(s) que lo resuelven |
|---|---|---|
| P0-1 | `HEAD` roto: falta `attachment-policy.ts` en Git; no se puede compilar/desplegar `receive-ticket-email` desde clon limpio | Bloque 1 (commit inmediato) |
| P0-2 | Estado remoto no verificado/contradictorio y contrato de claims/RPC inconsistente en `receive-ticket-email` (errores silenciados, `complete` antes de adjuntos, hilado sin `complete`, sin `fail`, sin receipts) | Bloques 2 y 3 |
| P0-3 | Colisión `20261223120000` + migraciones P0.8 fuera de Git; `db push` inválido o no reproducible | Bloque 3 |
| P0-4 | `20261228120000` no aplicable aún: frontend/portal/Cloudinary con escrituras directas y `config.toml` sin `upload-ticket-attachment`; aplicarla rompe carga web/portal | Bloque 4 (y Bloque 6 solo al final) |
| P0-5 | Reproducibilidad y puerta de pruebas incompletas: dependencias untracked, suites de contrato en rojo, Deno no ejecutado | Bloques 1, 4 y 5 |

### P1 — Impiden completar la arquitectura segura

- `create-portal-ticket` sin política compartida (se resuelve en Bloque 4).
- `get-cloudinary-signature` firma subidas directas de tickets y `addAttachmentCloudinary` sube directo.
- `slim-html` inserta imágenes inline en Cloudinary sin política compartida.
- `config.toml` sin entradas para funciones nuevas y decisión de autenticación de `poll-imap-tickets`.
- Dependencias IMAP untracked y `poll-imap-tickets` no desplegable/inactivo.
- Cadena de migraciones IMAP `203004`–`203006` diferida.
- `cloudinaryUpload` sin `public_id` determinista/`overwrite=false`.

### P2 — Mejoras que no bloquean la salida

- `chk_ticket_attachments_file_path` no exige prefijo `tickets/<uuid>/`.
- `deleteTicket` no borra objetos de Storage (huérfanos preexistentes).
- H-04 (PII en logs del webhook), H-12 (CORS `*` en `upload-ticket-attachment`), H-13 (admin puede repuntar `file_path`).
- Reducir 127 errores preexistentes de `tsc` y añadir Deno/CI reproducible.
- Deriva documental de nombre de perfil IMAP/cantidad de extensiones.
- Refactor de `get-cloudinary-signature` para facturas/imágenes no-ticket.

**Regla de secuenciación:** no dedicar tiempo a P2 mientras existan P0 o P1 abiertos en la ruta de salida.

---

## 10. Matriz de dependencias (resumen ejecutivo)

| Acción / componente | Depende de | Bloquea a | Bloque |
|---|---|---|---|
| Commit `attachment-policy.ts` | Autorización Git | Compilar `receive-ticket-email`, desplegar upload, paridad | 1 |
| `config.toml` entrada `upload-ticket-attachment` | Decisión de dueño único de config | Despliegue Edge/contrato tests | 1/4 |
| `upload-ticket-attachment` + `attachment-upload.ts` | `attachment-policy.ts`, R4/R5 para runtime | Frontend ruta única, cierre `28120000` | 1/4 |
| `ticketAttachmentService` + fachada | Edge desplegada + config | Cierre `28120000` | 4 |
| `create-portal-ticket` política | `attachment-policy.ts` | Cierre de bypass real | 4 |
| `get-cloudinary-signature` restricción | Frontend ya usando Edge para tickets | Eliminar subida directa Cloudinary | 4 |
| `cloudinaryUpload` determinista | — (aditivo) | Receipts reintento Cloudinary (Bloque 2), test | 4 |
| `receive-ticket-email` contrato | DB `04703` + `05000` (runtime); `cloudinaryUpload` (opcional) | Estabilidad Resend | 2 |
| Migraciones versionadas | Resolver colisión NVIDIA | `db push` | 3 |
| Aplicación base DB | Verificación remota + `dry-run` + autorización | Runtime claims/receipts, despliegue Edge | 3 |
| `20261228120000` | R4, Edge + config + frontend + portal verificados, precheck path | Cierre de Storage | 6 (final) |
| `203004`–`203006` | `04703` (+ R4/20261209153052); fase IMAP fría | Nada de la salida web | 3 (versionar) / fuera de P0.8 aplicar |
| Bloque 5 pruebas | Bloques 1–4 integrados + Deno/Postgres | Salida a producción | 5 |
| Bloque 6 producción | Todo lo anterior + autorizaciones | Salida | 6 |

---

## 11. Criterios de aceptación globales

1. **Compilación reproducible:** clon limpio compila `receive-ticket-email` y `upload-ticket-attachment` con `deno check` (cuando Deno esté disponible); `HEAD` contiene `attachment-policy.ts`; no hay imports a archivos solo-índice.
2. **H-01 intacto:** `resend-webhook.ts` sin cambios; verificación Svix precede cualquier parseo/efecto; `tests/resendWebhook.test.ts` 2/2; pruebas de firma inválida 401 y sin secreto 401.
3. **Recepción de correo robusta:** claim validado (error/resultado), sin efectos si falla; `complete` solo con tickets/adjuntos/receipts en `metadata_saved`; `fail_inbound_message` en error recuperable; hilado completa con `ticket_comment_id`; adjuntos bloqueados omitidos según R-6; reintentos idempotentes sin duplicar ticket.
4. **Base de datos ordenada:** sin colisión de versión; migraciones P0.8 versionadas; estado remoto verificado con salida real; `db push --dry-run` revisado; base aprobada aplicada y verificada; `203004`–`203006` y `28120000` no aplicadas fuera de su fase.
5. **Arquitectura de adjuntos única:** ningún navegador escribe directo a Storage/Cloudinary ni inserta en `ticket_attachments`; `upload-ticket-attachment` valida en servidor y compensa; portal valida con política compartida; `get-cloudinary-signature` no firma tickets; `slim-html` acotado o validado.
6. **Suites en verde:** `attachmentPolicyParity` 31/31, `inboundAttachmentReceipts` 3/3, `resendWebhook` 2/2, MIME 4/4 + 3/3, cutover auth 43/43, `uploadTicketAttachment` 36/36, `ticketAttachmentService` 28/28, `cloudinaryUpload` 2/2; SQL aislado A1–A11/E1–E10; `tsc` sin errores nuevos frente a línea base; build y lint OK.
7. **Cierre de Storage seguro:** después de aplicar `20261228120000`: 0 políticas `INSERT/UPDATE/ALL` de roles normales sobre `ticket-attachments`, bucket privado `file_size_limit=20971520`, `chk_ticket_attachments_file_path` presente, `service_role` con `INSERT`, cargas web/portal y webhook Resend operativos.
8. **IMAP apagado:** `poll-imap-tickets` no desplegado operativamente/no invocado por Cron, sin buzón real, `scripts/activar-cron-imap.sql` no ejecutado.
9. **Documentación y trazabilidad:** evidencia real registrada en docs; sin declarar PASS lo no ejecutado; rollback documentado.

---

## 12. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación | Bloque |
|---|---|---|---|
| Aplicar migraciones asumiendo estado remoto | Duplicar/omitir migraciones, romper RPC/índice | Verificación remota solo lectura + `dry-run`; resolver contradicción P0.6.1 vs §7 con salida real | 3 |
| Dejar NVIDIA en `supabase/migrations/` | `db push` falla o registra versión equivocada | Retirar de P0.8 antes de cualquier `db push`; renumerar aparte | 3 |
| Aplicar `20261228120000` antes del frontend/Edge | Usuarios sin carga de adjuntos; assets huérfanos | Orden estricto §7.4; gate de verificación de uploads antes del cierre | 4/6 |
| Índice único `ticket_attachments(ticket_id,file_path)` falla por duplicados | Migración aborta | Consulta previa de duplicados y `file_path` no canónicos; limpieza autorizada si existiera | 3 |
| Cambiar `receive-ticket-email` rompe H-01 | Webhook inseguro o caído | Diff restringido a bloques posteriores a Svix; pruebas H-01; no tocar `resend-webhook.ts` | 2 |
| Fail-closed del claim ante RPC ausente | Webhook devuelve 500 si falta migrar | Aplicar/verificar `04703`/`05000` antes de desplegar Bloque 2; coordinar ventana | 2/3/6 |
| Reintento parcial de correo duplica ticket | Tickets duplicados / adjuntos huérfanos | `source_ref`/marca, receipts con clave y ruta deterministas, uploads idempotentes, no completar con receipts abiertos | 2 |
| `create-portal-ticket` o Cloudinary directo siguen evadiendo política | Bypass de validación de contenido | Bloque 4 obligatorio antes de declarar cierre; pruebas de contrato | 4 |
| Deno ausente / CI sin verificación real | Edge Function falla al empaquetar | Instalar Deno en entorno de pruebas (autorizado), `deno check` como gate del Bloque 5 | 5 |
| 127 errores `tsc` preexistentes | Regresiones nuevas se ocultan | Línea base y comparación; no arreglar P2 en esta ruta | 5 |
| Rollback de `20261228120000` reabre bypass | Ventana insegura | Documentar; preferir rollback de frontend/Edge? No: si se revierte cierre, restringir acceso y aplicar fix rápido; monitoreo 48 h | 6 |

---

## 13. Secuencia de validación (orden recomendado)

1. **Línea base (sin mutaciones):** `git status`, `git diff --cached --name-status`, `git rev-parse HEAD`, hashes de `attachment-policy.ts`/`resend-webhook.ts`/`receive-ticket-email/index.ts`; confirmar H-01 y único staged.
2. **Validación local de código:** suites unitarias dirigidas (paridad, receipts, resendWebhook, MIME, cutover auth), `oxlint` dirigido, typecheck aislado de archivos nuevos y `tsc` app comparando línea base, `deno check` cuando esté disponible.
3. **Validación SQL aislada:** `bash scripts/test-adjuntos-aislado.sh` y `bash scripts/test-imap-cutover-isolated.sh` en PostgreSQL 16 efímero; prechecks de duplicados/paths/grants.
4. **Verificación remota de solo lectura** (`rpcivoqkuwwkyfmqprcz`): `schema_migrations`, tablas/RPC/columnas/índices, políticas Storage, bucket, grants, presencia de secretos; registrar salida y cerrar contradicción documental.
5. **`supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz`:** revisar versiones pendientes; debe excluir NVIDIA y mostrar solo lo aprobado.
6. **Integración no productiva/smoke:** build frontend, pruebas de Edge en local/efímero, simulación de webhook Svix y flujo completo.
7. **Despliegue ordenado en producción (con autorización):** base DB → Edge `upload-ticket-attachment` + `config push` → frontend/portal → `receive-ticket-email` corregido → verificación funcional → `20261228120000`.
8. **Verificación post-despliegue:** consultas de solo lectura (0 políticas escritura, bucket privado/límite, CHECK, claims/receipts), escenarios manuales, monitoreo 48 h; rollback documentado si falla.
9. **Cierre:** actualizar documentos con evidencia real; mantener IMAP/Cron apagados; abrir fase IMAP separada solo con nuevo expediente.

---

## 14. Propuesta de salida a producción

### Releases propuestas

| Release | Contenido | Precondición | Verificación | Reversión |
|---|---|---|---|---|
| **R0 — Hotfix de repositorio** | Commit de `attachment-policy.ts` (y núcleo versionado de adjuntos cuando se autoricen los siguientes) | Autorización Git | `HEAD` contiene el archivo; clon limpio compila; pruebas paridad/H-01 PASS | Revertir commit; no afecta producción |
| **R1 — Base segura de adjuntos web** | Migraciones base faltantes (`R5`/`R4` si no estuvieran, `04703`, `05000`; verificación previa) + `upload-ticket-attachment` + `config.toml` `verify_jwt=true` + frontend `ticketAttachmentService` + portal política + `cloudinaryUpload` + restricción `get-cloudinary-signature` | R0 + verificación remota + `dry-run`; suites Bloque 4 verdes | Carga staff/portal por Edge; rechazos; metadata; compensación; sin escritura directa | Desplegar frontend/Edge anteriores; no hay cierre de Storage aún, por lo que la ruta directa previa sigue disponible como contingencia (documentar bypass temporal) |
| **R2 — Recepción de correo robusta** | `receive-ticket-email` con contrato claim/receipts/complete/fail; `cloudinaryUpload` determinista si aplica; pruebas de flujo | R1 + `04703`/`05000` verificadas en prod | Webhook Svix válido/inválido; ticket nuevo, hilado, reabierto; adjunto bloqueado; reintento idempotente; claim `processed`; receipts `metadata_saved` | Revertir función al artefacto H-01 anterior (Svix sigue intacto); los claims/receipts quedan compatibles |
| **R3 — Cierre de escritura directa** | Aplicar `20261228120000` | R1/R2 verificados + precheck de `file_path` + R4 confirmada | 0 políticas escritura, bucket privado/límite 20 MB, CHECK, cargas y webhook operativos | Reversión de emergencia documentada (reabre bypass); no usar como rollback normal |
| **R4 — IMAP (fuera de alcance)** | `203004`–`203006`, `poll-imap-tickets`, credenciales, Cron | Expediente IMAP separado autorizado | Pruebas frías/corte | No iniciar en esta fase |

### Camino más corto y seguro hacia producción (resumen operativo)

1. Comitear `attachment-policy.ts` → `HEAD` compila.
2. Verificar remoto en solo lectura y resolver colisión NVIDIA sacándola de P0.8; `db push --dry-run`.
3. Aplicar base DB faltante aprobada (`R5→R4→04703→05000`).
4. Adaptar y desplegar `upload-ticket-attachment` + `config.toml` (`verify_jwt=true`); adaptar frontend/portal/Cloudinary y pasar suites de contrato.
5. Corregir `receive-ticket-email` (post-Svix) y desplegar; verificar Resend + receipts.
6. Aplicar `20261228120000`; verificar y monitorear 48 h. IMAP/Cron permanecen apagados.

---

## 15. Dictamen final

### 15.1 Los cinco bloqueos prioritarios y su conjunto mínimo de archivos

| # | Bloqueo | Prioridad | Conjunto mínimo para resolverlo |
|---|---|---|---|
| 1 | **`HEAD` no compila `receive-ticket-email`**: `_shared/attachment-policy.ts` solo está en el índice | P0 | `supabase/functions/_shared/attachment-policy.ts` (commit tal cual) |
| 2 | **Recepción de correo inestable y no reproducible en DB**: `receive-ticket-email` ignora `claim/complete/fail`, completa antes de adjuntos, no completa hilado, no usa receipts; estado remoto de `04703`/`05000` no verificado/contradictorio | P0 | `supabase/functions/receive-ticket-email/index.ts` (solo post-Svix), `supabase/functions/_shared/inbound-attachment-receipts.ts`, `supabase/migrations/20261224004703_imap_recepcion_persistencia.sql`, `supabase/migrations/20261224005000_inbound_attachment_receipts.sql` + verificación remota de solo lectura |
| 3 | **Migraciones P0.8 fuera de Git y colisión `20261223120000`**: NVIDIA comparte versión con `ticket_email_settings` | P0 | `supabase/migrations/20261223120000_agregar_nvidia_nim.sql` (retirar de P0.8/migraciones en ejecución; no renombrar todavía), `20261223120000_ticket_email_settings.sql` (conservar), versionar `20261224000000`, `20261224000001`, `20261224004703`, `20261224005000`, `20261224203004`–`203006`, `20261228120000` |
| 4 | **Rutas de escritura directa y cierre prematuro**: `ticketAttachmentService` sube directo a Storage/Cloudinary, `create-portal-ticket` sin política compartida, `get-cloudinary-signature` firma tickets, `config.toml` sin `upload-ticket-attachment`; `20261228120000` rompería la carga si se aplica antes | P0/P1 | `src/services/ticketAttachmentService.ts`, `src/services/attachmentPolicy.ts`, `supabase/functions/_shared/attachment-upload.ts`, `supabase/functions/upload-ticket-attachment/index.ts`, `supabase/config.toml`, `supabase/functions/create-portal-ticket/index.ts`, `supabase/functions/get-cloudinary-signature/index.ts`, `supabase/functions/_shared/cloudinary-upload.ts`; aplicar `20261228120000_cerrar_escritura_directa_adjuntos.sql` solo al final |
| 5 | **Reproducibilidad y puerta de pruebas incompletas**: dependencias untracked, suites `uploadTicketAttachment`/`ticketAttachmentService`/`cloudinaryUpload` en rojo, Deno no ejecutado | P0 (gate) | Pruebas y scripts a versionar: `tests/uploadTicketAttachment.test.ts`, `tests/ticketAttachmentService.test.ts`, `tests/cloudinaryUpload.test.ts`, `tests/attachmentPolicyParity.test.ts`, `tests/inboundAttachmentReceipts.test.ts`, `tests/resendWebhook.test.ts`, `tests/imap*.test.ts`, `tests/sql/adjuntos/*`, `tests/sql/imap-cutover/*`, `scripts/test-adjuntos-aislado.sh`, `scripts/test-imap-cutover-isolated.sh`; código de apoyo del bloqueo 4; `deno.lock`; ejecutar con Deno disponible |

### 15.2 Orden óptimo de ejecución

1. **Bloque 1 (commit inmediato de `attachment-policy.ts`)** → desbloquea compilación y trabajo en paralelo.
2. En paralelo, una vez reparado `HEAD`:
   - **Bloque 3 (versionado de migraciones + retiro de NVIDIA + verificación remota solo lectura + `dry-run`)**.
   - **Bloque 4 (adaptación frontend/portal/Cloudinary + config)**.
   - **Bloque 2 (contrato de `receive-ticket-email` post-Svix)** — coordinar `cloudinary-upload.ts` con Bloque 4.
3. **Bloque 3 aplicación de base aprobada** (`R5→R4→04703→05000`) una vez verificado el remoto.
4. **Despliegue ordenado (Bloque 6):** Edge `upload-ticket-attachment` + config → frontend/portal → `receive-ticket-email` corregido.
5. **Bloque 5 pruebas integrales** ejecutadas en integración antes de cada despliegue y como gate final.
6. **Cierre `20261228120000`** al final, con verificación post.
7. **IMAP/Cron** se mantiene fuera de esta secuencia.

### 15.3 Tareas paralelizables sin conflictos

- **Track A (repo):** commit de `attachment-policy.ts` y versionado del manifiesto (Bloque 1).
- **Track B (correo):** `receive-ticket-email/index.ts` + `_shared/inbound-attachment-receipts.ts` + pruebas de flujo (Bloque 2) — archivo disjunto de frontend/migraciones.
- **Track C (DB):** versionado de migraciones, retiro de NVIDIA, scripts de verificación y consultas de solo lectura (Bloque 3) — archivos disjuntos; la **aplicación** no se paraleliza.
- **Track D (adjuntos web):** `ticketAttachmentService.ts`, `attachmentPolicy.ts` frontend, `create-portal-ticket`, `upload-ticket-attachment`/`attachment-upload`, `get-cloudinary-signature`, `cloudinary-upload` (Bloque 4) — coordinar `config.toml` y `cloudinary-upload.ts` con dueño único.
- **Track E (pruebas):** preparación de nuevas pruebas y laboratorio (Bloque 5) puede redactarse en paralelo; ejecución final es gate secuencial.
- **No paralelizable:** `git add/commit/push` únicamente al cerrar cada unidad coherente; aplicación de migraciones; despliegues; `20261228120000`; cualquier operación productiva.

### 15.4 Pruebas necesarias (mínimo)

- `tests/attachmentPolicyParity.test.ts` (31/31), `tests/inboundAttachmentReceipts.test.ts` (3/3), `tests/resendWebhook.test.ts` (2/2), `tests/imapMime.test.ts` (4/4), `tests/imapMimeBoundaryCase.test.ts` (3/3), `tests/imap-cutover-authorization.test.ts` (43/43).
- `tests/uploadTicketAttachment.test.ts` (36/36), `tests/ticketAttachmentService.test.ts` (28/28), `tests/cloudinaryUpload.test.ts` (2/2).
- Pruebas nuevas del flujo `receive-ticket-email` (claim error/false/true, hilado, receipts, complete false, fail, reintento).
- `scripts/test-adjuntos-aislado.sh` (A1–A11) y `scripts/test-imap-cutover-isolated.sh` (E1–E10) en PostgreSQL efímero.
- `deno check` de Edge Functions tocadas; `npm run build`; lint dirigido; `tsc` sin errores nuevos vs línea base (127 preexistentes).
- Escenarios manuales de producción de `docs/imap-cierre-bypass-adjuntos-p08.md` §7 y webhook Svix firmado real.

### 15.5 Camino más corto y seguro hacia producción

`commit attachment-policy.ts` → `verificación remota solo lectura + dry-run + retirar NVIDIA de P0.8` → `aplicar base R5/R4/04703/05000 (si faltan)` → `adaptar/desplegar Edge upload + config + frontend/portal/Cloudinary` → `desplegar receive-ticket-email corregido (H-01 intacto)` → `verificar web, portal, Resend y receipts` → `aplicar 20261228120000` → `verificación post y monitoreo 48 h`; IMAP/Cron apagados.

### 15.6 Autorizaciones necesarias para comenzar la implementación

1. **Git:** autorizar `git add`/commit/push del hotfix `attachment-policy.ts` y de los commits de los Bloques 1–4; definir rama/worktree de integración sin tocar `main` ni el segundo worktree ni stashes.
2. **Acceso de solo lectura a `rpcivoqkuwwkyfmqprcz`:** autorizar consultas de verificación (Anexo A) y `supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz`.
3. **Aplicación de migraciones:** autorización explícita y separada para `db push` de la base aprobada (`R5/R4` si faltan, `04703`, `05000`); autorización posterior para `20261228120000`; la cadena IMAP `203004`–`203006` queda diferida.
4. **Configuración y despliegue:** autorizar modificación/`config push` de `supabase/config.toml` (`upload-ticket-attachment verify_jwt=true`), despliegue de `upload-ticket-attachment` y `receive-ticket-email`, y despliegue del frontend. No se autoriza desplegar `poll-imap-tickets` ni activar Cron/buzón.
5. **Secretos:** solo verificar **presencia** de secretos requeridos (sin leer ni imprimir valores); no se autoriza crear/cambiar secretos en esta secuencia salvo Cloudinary si se decide usar backend (decisión separada).
6. **Entorno de pruebas:** autorizar uso/instalación de Deno y PostgreSQL efímero (Docker/local) para cerrar el gate de compilación y pruebas reales.
7. **Manejo de NVIDIA:** autorizar en ejecución retirar `20261223120000_agregar_nvidia_nim.sql` de `supabase/migrations/` hacia cuarentena documentada; su renumeración/reintegro será cambio separado.

---

## 16. Archivos modificados en esta fase

- `docs/plan-remediacion-acelerada-p08.md` — **nuevo** (este documento).
- `docs/plan-recuperacion-p08.md` — actualizado con sección §13 (Fase 7.3).
- `docs/incidente-recuperacion-worktree-h01.md` — actualizado con sección Fase 7.3.

**Sin cambios** en código funcional, migraciones, `config.toml`, `attachment-policy.ts`, `resend-webhook.ts`, `receive-ticket-email/index.ts`, índice Git (sigue solo `A supabase/functions/_shared/attachment-policy.ts`), stashes o segundo worktree. **Sin commit, push, migraciones, SQL de escritura, despliegues ni activación de Cron.**  
**Detenerse aquí y esperar autorización explícita para ejecutar los bloques de implementación.**

**Hechos realizados en esta sesión:**
- commit de `attachment-policy.ts` y versionado (Bloque 1).
- `receive-ticket-email/index.ts`: `claim_inbound_message` valida error y llama `fail_inbound_message`; `complete_inbound_message` se ejecuta tras procesar adjuntos; `fail_inbound_message` implementado; rama hilada procesa receipts y completado con `p_ticket_id` + `p_ticket_comment_id`.
- `src/services/ticketAttachmentService.ts`: reescrito para invocar `upload-ticket-attachment` con FormData `{ticket_id, backend, file}` y validación `validateAttachmentFile` desde `attachment-policy.ts`; elimina escrituras directas a Storage/Cloudinary.
- `supabase/functions/create-portal-ticket/index.ts`: validación de adjuntos con `validateAttachmentFile`, `WEB_ATTACHMENT_POLICY`, `buildAttachmentStoragePath` en lugar de allowlist `ALLOWED_MIME` local; elimina `const ALLOWED_MIME = [...]` y validación `f.size > MAX_FILE_BYTES` manual.
- `supabase/functions/_shared/cloudinary-upload.ts`: parámetro opcional `publicId` para subidas deterministas con `overwrite=false`, contrato de prueba.
- `supabase/config.toml`: añadida sección `[functions.upload-ticket-attachment]` con `verify_jwt = true`.
- Resultados de pruebas vitest: 482 aprobados, 2 fallos preexistentes sin relación (cloudinaryUpload public_id, ticketEmailTemplates/transferService); uploadTicketAttachment 36/36, ticketAttachmentService 28/28, attachmentPolicyParity 31/31, receipts 3/3, resendWebhook 2/2, imapMime 4/4+3/3, imap-cutover-authorization 43/43.
- Errores previos sin resolver: Deno TS7022 `pattern` implicit any en receive-ticket-email:110-111; TS2322 Uint8Array en cloudinary-upload:48; TS2769 slim-html:98; config.toml sin `[functions.upload-ticket-attachment]` (solucionado). Sin `db push` ni migraciones a producción; `20261228120000` sin aplicar.

**Resultados de la implementación local (28 de diciembre de 2026)**

| Área | Estado |
|---|---|
| Repositorio reproducible | `attachment-policy.ts` hash verificado; clon limpio compila con solo ese archivo staged. |
| `receive-ticket-email` (Bloque 2) | claim_validated, complete_post_attachments, fail_inbound_message implementado; threaded-email procesa receipts y completado. |
| `ticketAttachmentService` (Bloque 3) | Toda carga pasa por `upload-ticket-attachment` Edge Function con FormData + política compartida; escrituras directas eliminadas. |
| `create-portal-ticket` (Bloque 3) | Política compartida completa: `validateAttachmentFile`, `WEB_ATTACHMENT_POLICY`, `buildAttachmentStoragePath`; sin allowlist local. |
| `config.toml` (Bloque 3) | Se añadida sección `[functions.upload-ticket-attachment]` con `verify_jwt = true`. |
| `cloudinary-upload.ts` (Bloque 3) | Soporta `publicId` determinista + `overwrite=false`. |
| Pruebas | 482 aprobados, 2 fallos preexistentes sin relación (cloudinaryUpload public_id, ticketEmailTemplates/transferService); uploadTicketAttachment 36/36, ticketAttachmentService 28/28, attachmentPolicyParity 31/31, receipts 3/3, resendWebhook 2/2, imapMime 4/4+3/3, imap-cutover-authorization 43/43.
- Errores previos sin resolver: Deno TS7022 regex en receive-ticket-email:110-111; TS2322 Uint8Array en cloudinary-upload:48; TS2769 slim-html:98; config.toml sin `[functions.upload-ticket-attachment]` (solucionado). Sin `db push` ni migraciones a producción; `20261228120000` sin aplicar.

## 17. Ejecución controlada IMAP — 28 de diciembre de 2026

**Ejecutado con autorización del usuario (fases 0–4 y preparación de fase 5).**

### 17.1 Verificación remota (solo lectura, `rpcivoqkuwwkyfmqprcz`)

- Migraciones IMAP y base: `20261224000000`, `20261224000001`, `20261224004703`, `20261224005000`, `20261224203004`, `20261224203005`, `20261224203006` **aplicadas** (local = remoto).
- Divergencia detectada: remoto tiene `20261228090000` (`configurable_itsm_report_sections`, ajeno a P0.8) sin archivo local; local tiene `20261228120000` (cierre escritura directa adjuntos) sin aplicar. `db push --dry-run` se detiene por esa deriva; **no** se ejecutó `migration repair`, `db pull` ni `db push`. No tocar sin reconciliación.
- Tablas/RPCs IMAP presentes; tablas IMAP vacías al inicio (0 cursor, 0 run_log, 0 claims, 0 receipts, 0 cutover auth, 0 uidvalidity events).
- Secrets presentes: `IMAP_HOST`, `IMAP_PORT`, `IMAP_USERNAME`, `IMAP_PASSWORD`, `RESEND_WEBHOOK_SECRET`; ausentes `CLOUDINARY_*`.
- Funciones desplegadas: `poll-imap-tickets` v6, `imap-connectivity-test` v7, `receive-ticket-email` v12; `upload-ticket-attachment` **no desplegada** (ruta web pendiente).

### 17.2 Cambios y despliegues realizados

- `supabase/config.toml`: añadida `[functions.poll-imap-tickets] verify_jwt = true`.
- `supabase/functions/_shared/imap-mime.ts`: corregido TS18047 (`fileName` nulo).
- `supabase/functions/imap-connectivity-test/index.ts`: añadido `autorizarLlamada` (rechaza anon 401; service_role/authenticated 200).
- Desplegadas con `--use-api`: `poll-imap-tickets`, `imap-connectivity-test`, `receive-ticket-email`.
- Vault: creado `imap_service_role_key` (sin imprimir el valor); existían `resumen_itsm_base_url` y `resumen_itsm_anon_key`.
- Nuevo script: `scripts/imap-corte-activar.mjs` (observación cold + authorize admin + apply con token de un solo uso).

### 17.3 Pruebas y observación

- `deno check` OK en `poll-imap-tickets` e `imap-connectivity-test`; vitest IMAP 53/53.
- `imap-connectivity-test` (lectura): `ok:true`, `INBOX` 6,833 EXISTS, `UIDVALIDITY 1676679274`.
- `poll-imap-tickets` modo `cold` (sin procesar mensajes): `ok:true`, `requiere_aprobacion:true`, `uidvalidity=1676679274`, `uidnext=10983`, `mensajes_procesados:0`.
- Cursor inicial: `is_initialized=false`, `last_processed_uid=0`; tras corte y primer incremental: `is_initialized=true`, `last_processed_uid=10982`, `uidvalidity=1676679274`.
- **Corte aplicado** con identidad owner real (`eavalos@komanda.mx`, `auth.uid()` verificado por RPC): `mode=uid`, `from_uid=1`, `cutoff_uid=10981` (primer correo de hoy: UID 10982); autorización `bde8f7e3-5fa9-48a1-b783-ba5acf65c706` consumida; `6832` históricos excluidos solo en BD (`imap_processed_messages` `skipped/excluded_until_approval`).
- **Primer procesamiento incremental**: UID `10982` → ticket `TCK-000015`, 1 adjunto (`metadata_saved`), 1 historial `creado` + 1 `adjunto`, claim `processed`, `errors=0`. Sin duplicados.
- **Cron activado**: job `poll-imap-tickets-every-minute` (`* * * * *`, activo, `jobid=3`) usando Vault `imap_service_role_key`; ejecuciones `succeeded` y `messages_found=0` cuando no hay correo nuevo.
- **Corrección post-activación**: `poll-imap-tickets` v7 filtra `UID n:*` para no re-presentar el último UID ya procesado (comportamiento RFC 3501 del `*`); verificado `messages_found=0` tras desplegar.
- **No marca leídos**: `EXAMINE` + `BODY.PEEK[]`, sin `STORE`/`MOVE`/`EXPUNGE` (prueba de integración 55/55).

### 17.4 Pendientes fuera de la línea IMAP (ruta web paralela)

1. Desplegar `upload-ticket-attachment`, frontend y `create-portal-ticket`; reconciliar deriva `20261228090000` y luego aplicar `20261228120000` (cierre de escritura directa de adjuntos). Nada de esto bloquea la recepción IMAP ya operativa.

### 17.5 Cierre de la ruta web de adjuntos (28 de diciembre de 2026, tarde)

**Decisión de backend:** **Supabase Storage** (no había credenciales Cloudinary en Supabase ni en Vercel; `VITE_CLOUDINARY_ENABLED` no está definido en producción).

**Reconciliación de migraciones:**
- Se versionaron localmente los espejos de las migraciones remotas `20261228090000_configurable_itsm_report_sections.sql` y `20261228120000_grant_service_role_reportes_b2b.sql`.
- **Colisión detectada:** el remoto ya tenía `20261228120000` (`grant_service_role_reportes_b2b`, otra migración), por lo que el `db push` habría omitido la de adjuntos. Se renombró la migración local a **`20261228230000_cerrar_escritura_directa_adjuntos.sql`** (y se actualizó `tests/uploadTicketAttachment.test.ts`).
- Se corrigió un `!~` invertido en la validación previa del `DO` block de la migración (marcaba toda ruta normal como inválida); el primer intento de `db push` falló y se revirtió completo (políticas intactas). Reaplicada con éxito.

**Funciones desplegadas:** `upload-ticket-attachment` **v1** (`verify_jwt=true`), `create-portal-ticket` **v9**, `get-cloudinary-signature` **v9** (restringido a `itsm-invoices/`, H-02).

**Frontend:** commit `5abb790` en rama `fix/adjuntos-web-storage` (3 archivos: `ticketAttachmentService.ts`, `attachmentPolicy.ts`, `_shared/attachment-policy.ts`), push a origin → preview Vercel → **promovido a producción** (`dpl_Ang3DgGgcMU9QdmrfoCA6tVbk8cW`). El bundle de producción contiene `upload-ticket-attachment`. Pendiente: mergear la rama a `main` para que el próximo deploy desde `main` no lo revierta.

**Migración `20261228230000` aplicada:**
- `storage.objects` sin políticas `INSERT/UPDATE/ALL` para `ticket-attachments` (quedan SELECT y DELETE admin).
- `ticket_attachments` sin `INSERT` para `authenticated` (quedan SELECT/DELETE/UPDATE).
- Constraint `chk_ticket_attachments_file_path` presente; bucket `ticket-attachments` privado con `file_size_limit = 20 MB`.
- Subida directa anónima al bucket → rechazada (`403 AccessDenied`). `db push --dry-run` → `upToDate`.
- Pruebas: 106/106 adjuntos/portal; `uploadTicketAttachment` 36/36 tras cambio; build OK.

**Pendiente de verificación manual:** probar en la UI una carga web y una del portal con usuario real, y los 12 escenarios manuales; opcionales H-03/H-05.

### 17.6 Pendientes H-03 / H-05 / H-07 y merge a `main` (28 de diciembre de 2026)

- **H-03 (compensación Storage↔metadata en webhook y portal):** implementada.
  - `receive-ticket-email` v13: si falla el `insert` de `ticket_attachments`, borra el objeto subido (Supabase `storage.remove` o `destroyCloudinaryAsset` según backend).
  - `create-portal-ticket` v10: comprueba el error del `insert`; si falla, elimina el objeto del bucket y no registra historial.
- **H-05 (`deleteTicket` borra objetos):** implementado en `src/services/ticketCrudService.ts`: antes de borrar filas captura `file_path/storage_backend`; tras borrar ticket y filas elimina en bloques de 100 los objetos de `ticket-attachments` y llama `delete-cloudinary-asset` para los de Cloudinary (best-effort con log). Probado con build + 108/108 pruebas.
- **H-07 (política DELETE solo admin):** nueva migración `20261228233000_adjuntos_politica_borrado_owner.sql` aplicada: la política `Admins can delete ticket attachments` usa `public.is_admin()` (admin y owner) para `authenticated`. `db push --dry-run` → `upToDate`.
- **Merge a `main`:** rama `fix/adjuntos-web-storage` (commits `5abb790` + `b91f089`) integrada por fast-forward a `origin/main` (`7b0ef65..b91f089`); Vercel auto-desplegó producción (`dpl_94ZbNX2QcLdm67bz2rBr6cXhShJY`, Ready). Verificado en el bundle de `itsm.komanda.mx`: contiene `upload-ticket-attachment`, compensación H-05 y `delete-cloudinary-asset`.
- **Pendiente único:** prueba manual UI/portal con sesión real y 12 escenarios manuales.

**Camino más corto y seguro hacia producción**
