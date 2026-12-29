# Ejecución Controlada P0.8 — Validación de Integración H01: Webhook Resend (Svix)

> **P0.8 ETAPA 3.6.2 — EJECUTADO EN LABORATORIO AISLADO** (2026-12-28)
> Entorno: laboratorio P0.2 (Docker `labp02-*`, red `labp02-net`, puertos locales 13001/18001/18002). Sin conexión a producción. Buzón real NO tocado.

## 1. Objetivo y alcance

Validar por ejecución real que `receive-ticket-email` autentica el webhook Resend/Svix antes de procesar el cuerpo del evento, que los rechazos no generan efectos secundarios y que las repeticiones/concurrencia no duplican tickets, claims, adjuntos, historial ni objetos de Storage.

- Implementación validada: `supabase/functions/receive-ticket-email/index.ts`, `supabase/functions/_shared/resend-webhook.ts`.
- Base de datos del laboratorio: `labp02-pg` (PostgreSQL 16 aislado con cadena real de migraciones), PostgREST `labp02-pgrst`, gateway/double `lab-gateway.ts` y double de Storage en `127.0.0.1:13001`.
- Pruebas unitarias: `tests/resendWebhook.test.ts`.
- Script reproducible de la corrida: `scripts/lab-p02/svix-scenarios.mjs` (resultado JSON en `/tmp/opencode/lab-p02/runtime/svix-evidence.json`).

**Fuera de alcance / restricciones respetadas**: no se desplegaron funciones, no se modificaron secrets de producción, no se aplicaron migraciones productivas, no se procesaron correos reales, no se activó Cron, no se importaron históricos y no se hicieron commits ni push.

## 2. Comandos ejecutados

```bash
# Procedimiento existente del laboratorio (limpieza entre down y up, hallazgo 2C.2)
bash scripts/lab-p02/down.sh
rm -rf /tmp/opencode/lab-p02/maildir/*
bash scripts/lab-p02/up.sh

# Suite de integración Svix contra labp02-webhook (:18001) y contenedor gemelo sin secret (:18002)
node scripts/lab-p02/svix-scenarios.mjs

# Pruebas unitarias del verificador
npx vitest run tests/resendWebhook.test.ts --reporter=verbose
```

## 3. Correcciones aplicadas durante la ejecución (hallazgos de laboratorio)

1. **Arranque fallido de la Edge Function en Deno** — En la primera corrida `labp02-webhook` salió con código 1:
   `error: Module not found "file:///app/supabase/functions/_shared/resend-webhook". Maybe add a '.ts' extension...`.
   Se corrigió el import en `receive-ticket-email/index.ts` a `../_shared/resend-webhook.ts` (coherente con el resto de imports del archivo). Sin esta corrección la función no iniciaba en el laboratorio.
2. **El gateway del laboratorio perdía la query string de PostgREST** — `scripts/lab-p02/lab-gateway.ts` reenviaba solo `url.pathname` a PostgREST, de modo que filtros `.ilike()`/`.eq()` y `select` de supabase-js se descartaban y todo query devolvía la tabla completa. En la primera corrida esto hizo que la solicitud concurrente se marcara como duplicada por el ticket existente. Se corrigió el proxy para conservar `url.search`; se reinició el laboratorio limpio (`down.sh` → limpiar maildir → `up.sh`) y se repitió la corrida completa desde cero. Es un defecto del **laboratorio**, no del producto.

## 4. Verificación de orden: sin procesamiento del payload antes de validar la firma

Inspección del código actual de `supabase/functions/receive-ticket-email/index.ts`:

| Orden | Operación | Línea |
|---|---|---|
| 1 | `createClient(...)` (instanciación; sin petición de red) | 623 |
| 2 | `const rawBody = await req.text()` (lectura cruda) | 629 |
| 3 | `Deno.env.get("RESEND_WEBHOOK_SECRET")`; si falta → **401** | 632–639 |
| 4 | `verifyResendWebhookSignature(rawBody, headers, webhookSecret)`; si inválida → **401** | 641–649 |
| 5 | Primer `JSON.parse(rawBody)` | 652 |
| 6 | Primer `console.log` del payload (`Received inbound email`) | 653 |
| 7 | Primer acceso a Supabase (dedup por `email_id`) | 690–708 |

Además, en los seis escenarios rechazados (firma inválida, headers ausentes, headers incompletos, timestamp vencido, payload alterado y secret ausente) el `log_check` registró **0 líneas nuevas** en el contenedor y **ninguna** coincidencia con `Received inbound email`, `Processing email from`, `Ticket created` ni con el marcador del payload enviado. Esto confirma por ejecución que el payload no se parseó ni se registró ni tocó la base de datos.

## 5. Resultados reales por escenario (corrida limpia 2026-12-28)

Línea base antes de la corrida: `tickets=0`, `inbound_message_claims=0`, `ticket_attachments=0`, `ticket_history=0`, `storage_objects=0`.

| # | Escenario | HTTP y respuesta | tickets antes→después | claims antes→después | attachments antes→después | history antes→después | Storage antes→después | ¿Cero efectos en rechazados? |
|---|---|---|---|---|---|---|---|---|
| 1 | **Firma válida** (con PDF `reporte-svix.pdf` permitido) | `200` `{"success":true,"ticket_number":"TCK-000001","ticket_id":"2ff103d1-9d7b-4dad-b375-29f57d6d9977"}` | 0→1 | 0→1 | 0→1 | 0→2 | 0→1 | N/A (procesa) |
| 2 | **Firma inválida** (`v1,AAAA`) | `401` `{"error":"Invalid webhook signature"}` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ Sí (Δ=0 en todo) |
| 3 | **Headers ausentes** (sin `svix-*`) | `401` `{"error":"Invalid webhook signature"}` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ Sí (Δ=0 en todo) |
| 4 | **Headers incompletos** (falta `svix-signature`) | `401` `{"error":"Invalid webhook signature"}` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ Sí (Δ=0 en todo) |
| 5 | **Timestamp vencido** (edad 3600 s > 300 s) | `401` `{"error":"Invalid webhook signature"}` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ Sí (Δ=0 en todo) |
| 6 | **Payload alterado** tras firmar | `401` `{"error":"Invalid webhook signature"}` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ Sí (Δ=0 en todo) |
| 7 | **Secret ausente** (contenedor gemelo de laboratorio sin `RESEND_WEBHOOK_SECRET`) | `401` `{"error":"Webhook signature verification disabled: no RESEND_WEBHOOK_SECRET configured"}` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ Sí (Δ=0 en todo) |
| 8 | **Repetición de `email_id`** (`eml-svix-valid-001`, firma válida nueva) | `200` `{"success":true,"message":"Duplicate email, already processed"}` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ Sin duplicados |
| 9 | **Repetición de `svix-id`** (reenvío idéntico de `msg_svix_valid_001` con misma firma/carga) | `200` `{"success":true,"message":"Duplicate email, already processed"}` | 1→1 | 1→1 | 1→1 | 2→2 | 1→1 | ✅ Sin duplicados |
| 10 | **Dos solicitudes concurrentes del mismo evento** (`eml-svix-concurrent-001`) | `200` `{"success":true,"message":"Duplicate inbound message"}` + `200` `{"success":true,"ticket_number":"TCK-000002",...}` | 1→2 | 1→2 | 1→2 | 2→4 | 1→2 | ✅ Solo una procesó |

### 5.1 Detalle de firma válida (escenario 1)

- Claim canónico: `inbound_message_claims.message_id = "<svix-valid-001@lab-p02.test>"`, `channel = "resend"`, `status = "processed"`, `ticket_id = 2ff103d1-9d7b-4dad-b375-29f57d6d9977`.
- Ticket creado: `TCK-000001` (`Svix valida: ticket de laboratorio`, remitente `cliente.svix@lab-p02.test`).
- Adjunto: `reporte-svix.pdf`, `application/pdf`, 77 bytes, `storage_backend = "supabase"`; objeto en el double de Storage: `ticket-attachments/tickets/2ff103d1-9d7b-4dad-b375-29f57d6d9977/9f7c1c58-ba17-4675-bbd3-33ff2d89f97f-reporte-svix.pdf` (SHA-256 `68d3dbe223d4659eb030429ecc280a437eb6e9b042a59797cbbd9e16f56c1d56`).
- Historial: 2 filas (`creado` + `adjunto`).

### 5.2 Detalle de concurrencia (escenario 10)

Se enviaron dos `POST` simultáneos con el mismo cuerpo firmado (`Promise.all`), mismo `svix-id` (`msg_svix_concurrent_001`), mismo `email_id` y mismo `Message-ID`. Resultado:

- Respuesta A: `200 {"success":true,"message":"Duplicate inbound message"}` (perdió el claim atómico).
- Respuesta B: `200 {"success":true,"ticket_number":"TCK-000002",...}` (única que procesó).
- `solicitudes_que_procesaron = 1`, `solo_una_proceso = true`.
- Consultas SQL posteriores: `tickets` del evento = 1, `inbound_message_claims` = 1 (`processed`), `ticket_attachments` = 1, objeto de Storage = 1. La fila del claim se resuelve con `claim_inbound_message` (atómico en BD); el segundo request recibe `claimed=false` y no ejecuta ninguna escritura.

### 5.3 Estado final del laboratorio tras la corrida

- `tickets = 2` (`TCK-000001`, `TCK-000002`), `inbound_message_claims = 2` (ambos `processed`), `ticket_attachments = 2` (`reporte-svix.pdf` × 2, uno por ticket), `ticket_history = 4` (2 `creado` + 2 `adjunto`), `storage_objects = 2`.
- Ningún escenario rechazado ni repetición incrementó conteos.

## 6. Validaciones adicionales

| Validación | Resultado | Evidencia |
|---|---|---|
| Sin procesamiento del payload antes de verificar firma | ✅ Confirmado | Código líneas 629–652; 0 líneas de log nuevas en los 6 rechazos; sin marcador de payload en logs |
| La repetición no genera duplicados | ✅ Confirmado | Escenarios 8, 9 y 10: Δ=0 en repeticiones; concurrencia crea exactamente 1 ticket/claim/adjunto/objeto |
| El secret del laboratorio no aparece en logs | ✅ Confirmado (`secret_en_logs = false`) | Escaneo completo de logs de `labp02-webhook` y `gateway.log` sin coincidencias del secret completo ni de su parte codificada; el script nunca imprimió el secret |
| Entorno productivo no utilizado | ✅ Confirmado | `labp02-webhook` corre en `labp02-net`; `SUPABASE_URL=http://172.29.0.1:13001` (gateway del laboratorio); sin referencia a `supabase.co` ni `rpcivoqkuwwkyfmqprcz`; sin comandos de despliegue/secrets/migraciones |
| Pruebas unitarias del verificador | ✅ 2/2 PASS | `npx vitest run tests/resendWebhook.test.ts --reporter=verbose` |

## 7. Limitaciones

1. **Validación productiva pendiente**: `RESEND_WEBHOOK_SECRET` sigue **ausente en producción** (P-01/H-01); este dictamen es de laboratorio y no autoriza por sí solo el go-live de recepción de correo.
2. **Storage simulado**: el laboratorio usa el double documentado de Storage (objetos en memoria), no el bucket real de Supabase.
3. **Idempotencia por `email_id`/`Message-ID`**: el webhook no persiste `svix-id` como clave de deduplicación independiente. El reenvío idéntico de `svix-id` se deduplica por `email_id` y por el claim del `Message-ID`. Un `svix-id` reutilizado con un payload distinto válidamente firmado con el secret sería tratado como un evento nuevo legítimo (requiere conocer el secret).
4. **Clasificación IA**: `OPENROUTER_API_KEY` está vacío en el laboratorio; la clasificación cae al fallback por keywords, sin afectar la autenticidad ni la idempotencia.
5. **Cambios sin desplegar**: el ajuste de extensión `.ts` en el import de `receive-ticket-email` queda en el working tree local; no se desplegó.

## 8. Dictamen final de la ETAPA 3.6.2

**PASS** — Los 10 escenarios obligatorios se ejecutaron en el laboratorio aislado con evidencia verificable: firma válida procesa y genera un único ticket/claim/adjunto/historial/objeto; los seis rechazos de autenticidad responden `401` con cero efectos secundarios y sin procesar el payload; las repeticiones de `email_id` y `svix-id` no duplican; y en concurrencia exactamente una solicitud procesa el evento. El secret del laboratorio no aparece en logs y no se tocó producción.

**Alcance del dictamen**: válido para la lógica de autenticidad Svix y la idempotencia en laboratorio. El go-live de recepción de correo sigue condicionado a configurar `RESEND_WEBHOOK_SECRET` en producción con autorización y desplegar la función corregida.
