# Ejecución Controlada P0.8 — Cierre de Brechas F5.1: Validación de Webhook Resend (Svix)

> **Estado ETAPA 3.6.2 (2026-12-28)**: verificación Svix **conectada** en `receive-ticket-email` y **validada por ejecución real en laboratorio aislado** (10/10 escenarios PASS). El bloqueante de producción persiste únicamente por `RESEND_WEBHOOK_SECRET` ausente en producción (P-01/H-01). No se desplegó ni se modificó producción.

## 1. Arquitectura de Validación de Webhook

La validación de webhook de Resend se basa en la firma **Svix** (HMAC-SHA-256) que incluye:
- `svix-id`: identificador único del evento
- `svix-timestamp`: timestamp Unix del evento
- `svix-signature`: firma HMAC-SHA-256 del cuerpo crudo en formato `v1,<base64>`

El cuerpo crudo se firma como `signedPayload = ${id}.${timestamp}.${payload}`.

`verifyResendWebhookSignature` (`supabase/functions/_shared/resend-webhook.ts`) valida:
1. Presencia de `svix-id`, `svix-timestamp`, `svix-signature` y del secret (si falta alguno → `false`).
2. Timestamp entero dentro de una ventana de ±300 segundos.
3. Secret base64 válido (`whsec_...`).
4. HMAC-SHA-256 del cuerpo crudo y comparación en tiempo constante contra las entradas `v1,<base64>` (soporta múltiples firmas separadas por espacios).

## 2. Estado actual (H-01 / P-01)

| Aspecto | Estado tras ETAPA 3.6.2 |
|---------|-------------------------|
| **Verificador** | `supabase/functions/_shared/resend-webhook.ts`; unit-tested (`tests/resendWebhook.test.ts`, 2/2 PASS) |
| **Conexión a `receive-ticket-email`** | ✅ **CONECTADA** y verificada en laboratorio: lee cuerpo crudo, valida antes de `JSON.parse`/Supabase, responde `401` ante fallo y falla cerrado sin secret |
| **Import en Deno** | Corregido a `../_shared/resend-webhook.ts` (sin extensión, Deno 2.9 abortaba el arranque con `Module not found`) |
| **Validación ejecutada** | ✅ **10/10 escenarios PASS** en laboratorio P0.2 (detalle en §4 y en `docs/imap-validacion-integracion-h01-p08.md`) |
| **Secret en producción** | ❌ **AUSENTE** (`supabase secrets list` solo muestra `RESEND_API_KEY`). Sin él la función responde `401` a todo (fail-closed) |
| **Riesgo** | 🔴 **BLOQUEANTE (H-01 / P-01)** solo por el secret en producción; con el código actual y sin secret el endpoint no procesa nada |

## 3. Corrección implementada en el código

`supabase/functions/receive-ticket-email/index.ts`:

1. `const rawBody = await req.text()` antes de cualquier parseo.
2. `Deno.env.get("RESEND_WEBHOOK_SECRET")`; si falta → `401 {"error":"Webhook signature verification disabled: no RESEND_WEBHOOK_SECRET configured"}`.
3. `verifyResendWebhookSignature(rawBody, headers, webhookSecret)`; si devuelve `false` → `401 {"error":"Invalid webhook signature"}`.
4. Recién después `JSON.parse(rawBody)` y acceso a Supabase (dedup `email_id`, `claim_inbound_message`, ticket, historial, adjuntos).
5. El secret no se registra ni se imprime en logs.

Orden verificado en código: líneas 623 (`createClient` sin red), 629 (`req.text()`), 632–639 (secret ausente), 641–649 (validación), 652 (`JSON.parse`), 653 (log del payload), 690–708 (primer acceso a BD).

## 4. Evidencia de ejecución real (laboratorio aislado, 2026-12-28)

### 4.1 Pruebas unitarias

```bash
npx vitest run tests/resendWebhook.test.ts --reporter=verbose
# Test Files 1 passed (1) · Tests 2 passed (2)
```

### 4.2 Pruebas de integración

Comandos ejecutados:

```bash
bash scripts/lab-p02/down.sh
rm -rf /tmp/opencode/lab-p02/maildir/*
bash scripts/lab-p02/up.sh
node scripts/lab-p02/svix-scenarios.mjs
```

Evidencia cruda: `/tmp/opencode/lab-p02/runtime/svix-evidence.json` (sin secretos). Resultados (línea base: todos los conteos en 0):

| Escenario | HTTP / respuesta | Δ tickets | Δ claims | Δ attachments | Δ history | Δ Storage | Resultado |
|---|---|---|---|---|---|---|---|
| Firma válida (con PDF permitido) | `200` `success:true`, `TCK-000001` | +1 | +1 | +1 | +2 | +1 | ✅ PASS |
| Firma inválida (`v1,AAAA`) | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 | ✅ PASS |
| Headers ausentes | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 | ✅ PASS |
| Headers incompletos (falta `svix-signature`) | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 | ✅ PASS |
| Timestamp vencido (3600 s) | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 | ✅ PASS |
| Payload alterado tras firmar | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 | ✅ PASS |
| Secret ausente (contenedor gemelo de laboratorio sin secret) | `401` `Webhook signature verification disabled...` | 0 | 0 | 0 | 0 | 0 | ✅ PASS |
| Repetición de `email_id` | `200` `Duplicate email, already processed` | 0 | 0 | 0 | 0 | 0 | ✅ PASS |
| Repetición de `svix-id` (reenvío idéntico) | `200` `Duplicate email, already processed` | 0 | 0 | 0 | 0 | 0 | ✅ PASS |
| Dos solicitudes concurrentes del mismo evento | `200` `Duplicate inbound message` + `200` `TCK-000002` | +1 | +1 | +1 | +2 | +1 | ✅ PASS (solo una procesó) |

Verificaciones adicionales:

- **Sin procesamiento previo a la firma**: en los 6 rechazos se registraron 0 líneas nuevas de log y ninguna mención al payload/marcador (`Received inbound email`, `Processing email from`, etc.).
- **Sin duplicados**: repeticiones con Δ=0 en todas las tablas y en Storage; concurrencia con exactamente 1 ticket, 1 claim `processed`, 1 adjunto y 1 objeto.
- **Secret no aparece en logs**: escaneo de logs de `labp02-webhook` y `gateway.log` → `secret_en_logs = false` (ni valor completo ni parte codificada).
- **Producción no utilizada**: `labp02-webhook` en red `labp02-net` con `SUPABASE_URL=http://172.29.0.1:13001` (gateway del laboratorio); sin referencias a `supabase.co`/`rpcivoqkuwwkyfmqprcz`; sin despliegues, migraciones, Cron, correos reales ni cambios de secrets.

### 4.3 Hallazgos de laboratorio corregidos durante la etapa

- `receive-ticket-email/index.ts`: import sin extensión `.ts` impedía el arranque en Deno 2.9 → corregido.
- `scripts/lab-p02/lab-gateway.ts`: el proxy descartaba `url.search` hacia PostgREST (filtros `ilike`/`eq` ignorados) → corregido para conservar la query string; laboratorio reiniciado limpio y corrida repetida.

## 5. Requisitos de Autorización para Producción

### 5.1 Secretos Requeridos

| Secret | Valor | Ubicación | Estado |
|--------|-------|-----------|--------|
| `RESEND_WEBHOOK_SECRET` | `whsec_<24-byte-base64>` | `supabase secrets list` | ❌ **AUSENTE en producción** |

### 5.2 Proceso de Autorización

1. El equipo de seguridad autoriza la creación del secret en producción.
2. Generarlo con `openssl rand -base64 24 | tr -d '/+='` y prefijo `whsec_`.
3. `supabase secrets set RESEND_WEBHOOK_SECRET "whsec_..."` (solo con autorización explícita).
4. Verificar con `supabase secrets list`.
5. Desplegar `receive-ticket-email` con el import `.ts` corregido (requiere aprobación de despliegue).

## 6. Checklist de Implementación

- [x] Importar `verifyResendWebhookSignature` en `receive-ticket-email/index.ts` (con extensión `.ts`)
- [x] Leer el cuerpo crudo con `await req.text()` antes de `req.json()`/`JSON.parse`
- [x] Obtener `RESEND_WEBHOOK_SECRET` de `Deno.env.get(...)`
- [x] Validar firma **antes** de cualquier procesamiento (parseo, logs del payload, acceso a Supabase)
- [x] Rechazar con 401 si falta el secret, la firma es inválida o las cabeceras están incompletas
- [x] No registrar ni imprimir el secret ni firmas completas
- [x] Probar escenarios Svix en laboratorio P0.2 (10/10 PASS; ver §4)
- [x] Documentar en `docs/imap-cierre-h01-webhook-resend-p08.md`
- [ ] Configurar `RESEND_WEBHOOK_SECRET` en producción y desplegar la función (requiere autorización; fuera de esta etapa)

## 7. Limitaciones y dictamen

**Limitaciones**:
- La validación es de laboratorio; producción no se tocó y sigue sin el secret.
- El laboratorio usa el double de Storage y `OPENROUTER_API_KEY` vacío (clasificación por fallback), sin impacto en autenticidad/idempotencia.
- La idempotencia de reenvíos se apoya en `email_id` y en el claim de `Message-ID`/`resend:<email_id>`; `svix-id` no se persiste como clave independiente.

**Dictamen ETAPA 3.6.2**: **PASS** en laboratorio para autenticidad Svix, rechazo sin efectos secundarios, no duplicación e idempotencia concurrente. El bloqueante de go-live sigue siendo exclusivamente la configuración de `RESEND_WEBHOOK_SECRET` en producción con autorización y el despliegue de la función corregida. Detalle completo: `docs/imap-validacion-integracion-h01-p08.md`.
