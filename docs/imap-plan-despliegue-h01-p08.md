# Plan de Despliegue H-01 — Autenticación Svix del webhook Resend

## P0.8 ETAPA 3.6.3 — Preparación final de despliegue (2026-12-28)

> **Rama de ejecución de referencia:** P0.8 ETAPA 3.6.3.  
> **Documento relacionado:** `docs/imap-expediente-aprobacion-go-live-p08.md`, `docs/imap-ejecucion-controlada-p08.md`, `docs/imap-validacion-integracion-h01-p08.md`, `docs/imap-cierre-h01-webhook-resend-p08.md`, `docs/imap-revision-final-adjuntos-p08.md`.

---

## 0. Objetivo

Preparar el despliegue productivo **controlado** de la autenticación Svix del webhook Resend en la función `receive-ticket-email`, tomando como base la implementación y las pruebas aprobadas en la **ETAPA 3.6.2** (laboratorio aislado, 10/10 escenarios PASS).

### Restricciones de esta etapa (obligatorio respetar)

- **No** desplegar Edge Functions.
- **No** configurar ni modificar secrets (`RESEND_WEBHOOK_SECRET` ausente en producción).
- **No** ejecutar migraciones productivas.
- **No** enviar ni procesar correos reales.
- **No** activar Cron / `poll-imap-tickets`.
- **No** importar históricos.
- **No** modificar DNS/MX.
- **No** realizar commits ni push.

---

## 1. Código validado en laboratorio (ETAPA 3.6.2)

### 1.1 Archivos implicados y versiones/hashes

| Archivo | Estado | SHA-256 (working tree) | SHA-256 (HEAD) |
|---|---|---|---|
| `supabase/functions/receive-ticket-email/index.ts` | Modificado (working tree, sin commitear) | `96da4068a380b9549460f040e29185fc6c7fce1f3e14a90b7339f13afd0a5329` | `77499e376bd274016ad2c005a1372c7a914266587d721373d831b6eb530b52ab` |
| `supabase/functions/_shared/resend-webhook.ts` | Nuevo (untracked) | `bda07804f11138a72dea3b2af1da09744e259000413906feab8f37fec2c812ea` | — (nuevo) |

**Commit base del repositorio:** `36c3c06 fix: enviar correo de asignación al usuario en todos los flujos` (HEAD).  
**Línea base del laboratorio:** el mismo working tree que figura arriba (sin commits ni push).

### 1.2 Diff completo de `receive-ticket-email/index.ts` vs HEAD (+102 / -3 líneas)

| Lugar | Cambio | Alcance autorizado |
|---|---|---|
| Importes (Líneas 9–13, 21) | Se añaden `../_shared/attachment-policy.ts` y `../_shared/resend-webhook.ts` (con extensión `.ts`) | Sí (necesarios para verificación Svix y política de adjuntos) |
| Cuerpo crudo (Línea 628–629) | `const rawBody = await req.text();` **antes** de cualquier `JSON.parse` | Sí |
| Validación de secret (Líneas 631–639) | Si falta `RESEND_WEBHOOK_SECRET`: **401** con cuerpo JSON (`no RESEND_WEBHOOK_SECRET configured`) | Sí (fail-closed) |
| Validación de firma Svix (Líneas 641–648) | `verifyResendWebhookSignature(rawBody, headers, webhookSecret)`; si `false` → **401** `Invalid webhook signature` | Sí |
| Primer parse de payload (Línea 651–652) | `JSON.parse(rawBody)` **después** de verificar firma | Sí |
| Reclamación F6 (Líneas 710–745) | `claim_inbound_message(channel='resend')` con `message-id` o `resend:<email_id>`; `200 duplicate` si ya reclamado | Sí |
| Completar reclamación (Líneas 1209–1217) | `complete_inbound_message` con `p_ticket_id` al finalizar | Sí |
| Política de adjuntos (Líneas 1323–1346) | `validateAttachmentBytes` + `INBOUND_MAIL_ATTACHMENT_POLICY`; ruta de Storage con `crypto.randomUUID()` vía `buildAttachmentStoragePath` | Sí |

**No hay cambios** en: creación de tickets, parseo de MIME, threading de respuestas (`TCK-` en asunto), inserción de comentarios e historial, envío de correos, lista de extensiones bloqueadas de la ruta web ni comportamiento del `Date.now()` para filenames salvo que la ruta de Storage pasa a ser construida por el servidor (UUID). Todo queda dentro del alcance autorizado de ETAPA 3.6.2.

### 1.3 Import con extensión `.ts` y compatibilidad con Deno

- El import de `resend-webhook` corrigió de `../_shared/resend-webhook` a `../_shared/resend-webhook.ts`. Sin esta corrección, **Deno 2.9 no arranca** la función (`Module not found`).
- El laboratorio de ETAPA 3.6.2 arrancó exactamente el archivo del working tree: `denoland/deno:latest run -A supabase/functions/receive-ticket-email/index.ts` → arranque correcto.

### 1.4 `verify_jwt = false` y autenticidad Svix

- `supabase/config.toml` §`[functions.receive-ticket-email]` → `verify_jwt = false`.
- Es correcto: Resend no envía JWT. La autenticidad del webhook es la **firma criptográfica Svix (HMAC-SHA-256)**, validada con ventana de ±300 s sobre `svix-id` / `svix-timestamp` / `svix-signature`. No existe verificación de JWT ni de usuario en este webhook.

---

## 2. Evidencia de laboratorio (ETAPA 3.6.2)

Comandos ejecutados:

```bash
bash scripts/lab-p02/down.sh
rm -rf /tmp/opencode/lab-p02/maildir/*
bash scripts/lab-p02/up.sh
node scripts/lab-p02/svix-scenarios.mjs
npx vitest run tests/resendWebhook.test.ts --reporter=verbose
```

### 2.1 Resultados por escenario (línea base de conteos en 0)

| Escenario | HTTP / respuesta | Δ tickets | Δ claims | Δ attachments | Δ history | Δ Storage |
|---|---|---|---|---|---|---|
| Firma válida (PDF permitido) | `200` `TCK-000001` | +1 | +1 | +1 | +2 | +1 |
| Firma inválida | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 |
| Headers ausentes | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 |
| Headers incompletos (falta `svix-signature`) | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 |
| Timestamp vencido (3600 s) | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 |
| Payload alterado tras firmar | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 |
| Secret ausente (contenedor sin secret) | `401` `no RESEND_WEBHOOK_SECRET configured` | 0 | 0 | 0 | 0 | 0 |
| Repetición de `email_id` | `200` `Duplicate email, already processed` | 0 | 0 | 0 | 0 | 0 |
| Repetición de `svix-id` (reenvío idéntico) | `200` `Duplicate email, already processed` | 0 | 0 | 0 | 0 | 0 |
| Dos solicitudes concurrentes del mismo evento | `200` `Duplicate inbound message` + `200` `TCK-000002` | +1 | +1 | +1 | +2 | +1 |

**Total: 10/10 escenarios PASS.**

### 2.2 Validaciones adicionales (sin secretos)

- Orden de verificación del código: `req.text()` → `RESEND_WEBHOOK_SECRET` → `verifyResendWebhookSignature` → primer `JSON.parse` → primer log del payload → primer acceso a Supabase. En los 6 rechazos: **0 líneas nuevas de log** y ninguna mención al marcador del payload.
- Concurrencia: exactamente **1** solicitud procesando y **1** ticket/claim/adjunto/objeto; `solicitudes_que_procesaron = 1`.
- Secret fuera de logs: `secret_en_logs = false` en logs de `labp02-webhook` y `gateway.log` (ni valor completo ni parte codificada).
- Pruebas unitarias: `tests/resendWebhook.test.ts` **2/2 PASS**.
- Aislamiento: laboratorio en red `labp02-net`, `SUPABASE_URL=http://172.29.0.1:13001`, sin referencia a `supabase.co` ni a `rpcivoqkuwwkyfmqprcz`, sin despliegues, sin secretos de producción, sin commits ni push.

---

## 3. Estado actual en producción (solo lectura)

| Ítem | Estado |
|---|---|
| `receive-ticket-email` | Desplegada (versión previa, **sin** verificación Svix y **sin** el import corregido); `verify_jwt = false` |
| `poll-imap-tickets` | **404** en producción (no desplegada) |
| Cron / schedules IMAP | **No activados** (`config.toml` sin schedules; `scripts/activar-cron-imap.sql` existe pero no se ejecutó) |
| `RESEND_WEBHOOK_SECRET` | **AUSENTE** en producción (`supabase secrets list` → solo `RESEND_API_KEY`) |
| Función corregida | **No desplegada** (está en el working tree local, sin commit) |

---

## 4. Checklist de despliegue (documentado)

| # | Ítem | Valor / procedimiento | Estado |
|---|---|---|---|
| 1 | Versión del código validado | `36c3c06` (HEAD) + working tree del laboratorio (10/10 PASS ETAPA 3.6.2) | Listo |
| 2 | Hash del código validado | `index.ts`: `96da4068…` / `resend-webhook.ts`: `bda07804…` (SHA-256 working tree) | Listo |
| 3 | Función exacta que se desplegará | `receive-ticket-email` (`supabase/functions/receive-ticket-email/index.ts`) | Listo |
| 4 | Secret requerido | `RESEND_WEBHOOK_SECRET` — valor oficial de Resend (prefijo `whsec_`) | Pendiente (requiere autorización) |
| 5 | Procedencia del secret | Configuración del webhook Resend (Settings → Webhooks). **No se imprime ni almacena en documentación** | Pendiente |
| 6 | Orden de configuración y despliegue | Ver §5 | Listo (documentado) |
| 7 | Endpoint rechaza solicitudes sin firma | **401** `Invalid webhook signature` (ver §5, paso 2) | A probar post-despliegue |
| 8 | Resend entrega notificación legítima | Con `RESEND_WEBHOOK_SECRET` configurado y firma Svix válida → `200` y procesamiento | A probar post-despliegue |
| 9 | Logs sin secretos | `secret_en_logs = false` (laboratorio); verificar post-despliegue en producción | A verificar post-despliegue |
| 10 | Procedimiento de rollback | Ver §7 | Listo |
| 11 | Riesgos y ventana de exposición | Ver §8 | Documentado |
| 12 | Criterios de éxito | Ver §9 | Documentado |

---

## 5. Procedimiento de configuración y despliegue (preparado, no ejecutado)

Este documento **solo prepara** el procedimiento. Ningún paso se ejecuta en esta etapa.

### 5.1 Orden obligatorio

1. **Autorización** para crear/modificar secretos y desplegar Edge Functions (solicitar al comité).
2. **Configurar el secreto** `RESEND_WEBHOOK_SECRET` con el valor oficial de Resend:
   - Obtener el valor en Resend (Settings → Webhooks → secret del webhook entrante). Formato: `whsec_` + base64.
   - Establecerlo como secreto de la Edge Function: `supabase secrets set RESEND_WEBHOOK_SECRET=<valor> --project-ref rpcivoqkuwwkyfmqprcz` (el valor se pega una sola vez; no se guarda en el repo, no se imprime en logs ni documentación).
   - El código acepta el secret con o sin el prefijo `whsec_`.
3. **Desplegar la función** (único deploy de esta etapa):
   ```bash
   supabase functions deploy receive-ticket-email --project-ref rpcivoqkuwwkyfmqprcz
   ```
   Usar `--yes` solo si el usuario ha aprobado el despliegue. El comando genera un nuevo despliegue de la versión actual del working tree (con verificación Svix).
4. **Verificar estado de la función** (`verify_jwt = false` permanece; endpoint activo y respondiendo).
5. **Confirmar que `poll-imap-tickets` y Cron no se activan** (se mantienen inactivos en esta etapa).

### 5.2 Comprobaciones post-despliegue (sin secretos en salida)

- `curl` al endpoint sin cabecera `svix-*` → **401**.
- `curl` con firma inválida → **401** `Invalid webhook signature`.
- En laboratorio (fuera de producción): notificación legítima de Resend con firma Svix válida → **200** y creación de ticket/claim/adjunto/historial (+1, +1, +1, +2, +1).
- Escaneo de logs de la función: `RESEND_WEBHOOK_SECRET` no aparece (ni completo, ni parte codificada) → `secret_en_logs = false`.

---

## 6. `poll-imap-tickets` y Cron (confirmados fuera de alcance)

- `poll-imap-tickets` es **404 en producción** y no se toca en esta etapa.
- No hay schedules/Cron activos en `supabase/config.toml` para IMAP; `scripts/activar-cron-imap.sql` existe pero **no se ejecutó**.
- Esta etapa **no activa Cron** ni inicia polling de IMAP. Queda fuera de alcance de H-01.

---

## 7. Procedimiento de rollback

- **Rollback de Edge Function:** redeploy de la versión previa de `receive-ticket-email` (la desplegada en producción antes de este parche, sin verificación Svix). Comando equivalente:
  ```bash
  supabase functions deploy receive-ticket-email --project-ref rpcivoqkuwwkyfmqprcz
  ```
  con el código previo.
- **Rollback del secreto:** `supabase secrets unset RESEND_WEBHOOK_SECRET --project-ref rpcivoqkuwwkyfmqprcz` → la función falla cerrado (401) si falta el secret; no expone el endpoint público sin autenticidad.
- **Reversión que NO reabre la vulnerabilidad:** no se recrea ninguna política permisiva de Storage ni se deshace el cierre de `file_size_limit` ni el `REVOKE` de `anon`. La función desplegada es nueva; la versión previa no tenía verificación Svix (estado H-01). Si se revierte, el endpoint vuelve al estado público pre-parche hasta que se reautorice.

---

## 8. Riesgos y ventana de exposición

| Riesgo | Descripción | Mitigación |
|---|---|---|
| **Exposición antes del deploy** | El endpoint `receive-ticket-email` es público (`verify_jwt = false`) y su URL es derivable del bundle del frontend (`VITE_SUPABASE_URL`). Sin verificación Svix, un atacante podría forzar procesamiento de correos falsos (spoofing, H-01). | Se cierra al desplegar la función corregida **y** configurar `RESEND_WEBHOOK_SECRET`. Ventana de exposición: hasta que ambos pasos estén hechos. |
| **Secret ausente tras deploy** | Si se desplega sin configurar el secret, la función falla cerrado (401) para toda solicitud legítima; no crea tickets pero el endpoint sigue siendo accesible públicamente sin autenticidad. | Orden estricto: primero secret, luego deploy; verificar sin firma → 401. |
| **Fuga de secret en logs** | El código no imprime el secret ni el cuerpo del payload con el secret; el laboratorio verificó `secret_en_logs = false`. | Verificar post-despliegue en producción. |

---

## 9. Criterios para declarar el despliegue exitoso

1. `RESEND_WEBHOOK_SECRET` configurado en producción **sin imprimir el valor** (solo `supabase secrets list` muestra la clave, sin valor).
2. Función `receive-ticket-email` desplegada con `verify_jwt = false` y versión del working tree validado (hashes de §1.1).
3. Endpoint rechaza solicitudes sin firma: **401**.
4. Endpoint rechaza firma inválida, headers incompletos, timestamp vencido y payload alterado: **401**, Δ=0 en tickets/claims/attachments/history/Storage.
5. Notificación legítima de Resend (firma Svix válida) entrega y procesa correctamente: **200**.
6. Logs de la función sin el valor del secret (`secret_en_logs = false`).
7. `poll-imap-tickets` y Cron permanecen inactivos (404 / sin schedules).

---

## 10. Dictamen

**APTO PARA SOLICITAR AUTORIZACIÓN DE DESPLIEGUE.**

**Evidencias:**
- El código desplegado es exactamente el probado en laboratorio (ETAPA 3.6.2): `supabase/functions/receive-ticket-email/index.ts` y `supabase/functions/_shared/resend-webhook.ts`, 10/10 escenarios PASS.
- Import con extensión `.ts` corregido (`../_shared/resend-webhook.ts`); arranque verificado en Deno 2.9.
- Sin modificaciones fuera de alcance: lógica de tickets, adjuntos, claims e historial intacta salvo los bloques autorizados (verificación Svix, reclamación cross-canal F6, política de adjuntos).
- `verify_jwt = false` confirmado en `supabase/config.toml`; la autenticidad depende exclusivamente de la validación criptográfica Svix.
- `poll-imap-tickets` y Cron no se activan en esta etapa.
- No se configuran ni modifican secrets en esta etapa; no se despliega nada; no hay commits ni push.

**Condición previa para el go-live real:** configurar `RESEND_WEBHOOK_SECRET` en producción y desplegar la función corregida (ambas acciones requieren autorización explícita y quedan fuera de esta etapa de preparación).

---

*Documento elaborado en el marco de P0.8 ETAPA 3.6.3 del ITSM — Gestión de Servicios de TI. Sin commits ni push. Todo el texto en español.*
