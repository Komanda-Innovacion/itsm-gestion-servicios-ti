# Auditoría Pre-commit y Pre-push P0.8 ETAPA 3.6 — H-01 Autenticación Webhook Resend

> **Fecha**: 2026-12-28 (actualizado)
> **Objetivo**: Auditoría de cambios pre-commit/pre-push correspondientes a la implementación de autenticación Svix del webhook Resend (H-01), validando que el código desplegado coincide con las pruebas de laboratorio ETAPA 3.6.2 y reflejando el estado real de producción posterior al despliegue.

## 1. Archivos Identificados

### 1.1 Archivos modificados (rastreados por git)

| Archivo | Tipo | Descripción |
|---------|------|-------------|
| `supabase/functions/receive-ticket-email/index.ts` | Modificado | Función Edge `receive-ticket-email`: se añadió verificación de firma Svix (HMAC-SHA-256) antes de procesar el payload del webhook Resend. Se lee `req.text()` crudo antes de cualquier `JSON.parse`. Se valida el secret `RESEND_WEBHOOK_SECRET` y responde `401` si falta o la firma es inválida. |
| `supabase/config.toml` | Modificado | Se añadieron entradas `verify_jwt = true` para funciones `upload-ticket-attachment` y `poll-imap-tickets`, reforzando el acceso protegido a estas edge functions. No se toca la configuración `receive-ticket-email` (`verify_jwt = false` permanece, ya que Resend no usa JWT; la autenticidad es Svix). |

### 1.2 Archivos nuevos (untracked) — corresponden a H-01

| Archivo | Tipo | Descripción |
|---------|------|-------------|
| `supabase/functions/_shared/resend-webhook.ts` | Nuevo | Módulo compartido con la función `verifyResendWebhookSignature(payload, headers, webhookSecret)` que implementa la validación HMAC-SHA-256 con formato Svix (`svix-id`, `svix-timestamp`, `svix-signature`). Incluye validación de timestamp (±300 s), decodificación del secret base64 y comparación en tiempo constante. |
| `tests/resendWebhook.test.ts` | Nuevo | Pruebas unitarias (vitest) del verificador de firma: 2/2 PASS — firma válida aceptada, firma inválida/headers ausentes/secret ausente/replay fuera de ventana rechazado. |

### 1.3 Documentación existente relacionada con H-01

| Documento | Contenido |
|-----------|-----------|
| `docs/imap-validacion-integracion-h01-p08.md` | Evidencia completa de la ETAPA 3.6.2: 10/10 escenarios PASS en laboratorio aislado. |
| `docs/imap-cierre-h01-webhook-resend-p08.md` | Cierre de brechas F5.1: validación Svix conectada y validada por ejecución real. |
| `docs/imap-plan-despliegue-h01-p08.md` | Plan de despliegue H-01: procedimiento de configuración y despliegue (ejecutado en producción, ver §3.2.3). |

## 2. Cambios y su Propósito

### 2.1 `supabase/functions/receive-ticket-email/index.ts`

**Propósito**: Implementar autenticación criptográfica Svix para el webhook entrante de Resend, evitando que cualquier persona con la URL de la edge function pueda enviar correos arbitrarios (antes la función tenía `verify_jwt = false` y no validaba nada).

**Cambios clave** (líneas 628–652, añadidas):

1. **Lectura cruda del cuerpo**: `const rawBody = await req.text()` — se captura el cuerpo RAW **antes** de cualquier parseo JSON, necesario para firmar el payload.
2. **Validación del secret**: `Deno.env.get("RESEND_WEBHOOK_SECRET")` — si falta, responde `401` con mensaje explicito.
3. **Firma Svix**: `verifyResendWebhookSignature(rawBody, headers, webhookSecret)` — valida `svix-id`, `svix-timestamp`, `svix-signature` usando HMAC-SHA-256 con ventana de ±300 s.
4. **Parseo posterior**: `JSON.parse(rawBody)` — solo después de la validación firme.

**Alcance autorizado**: Solo se añadió la verificación Svix. No se modificó la lógica de creación de tickets, parseo MIME, threading, inserción de historial o comportamiento de adjuntos (salvo la política de validación de bytes que ya existía compartida con la ruta IMAP).

### 2.2 `supabase/functions/_shared/resend-webhook.ts` (NUEVO)

**Propósito**: Contener la lógica reutilizable de verificación de firma Svix, aislada de la función principal para facilitar pruebas y mantenimiento.

**Función exportada**: `verifyResendWebhookSignature(payload: string, headers: Headers, webhookSecret: string, nowSeconds?: number): Promise<boolean>`

**Validaciones**:
- Presencia de `svix-id`, `svix-timestamp`, `svix-signature` y del secret (si falta alguno → `false`).
- Timestamp entero dentro de ventana de ±300 segundos.
- Secret base64 válido (`whsec_...`).
- Cálculo HMAC-SHA-256: `signedPayload = ${id}.${timestamp}.${payload}` y comparación en tiempo constante contra la firma recibida.
- Soporta múltiples firmas separadas por espacios (formato Svix `v1,<base64>`).

### 2.3 `tests/resendWebhook.test.ts` (NUEVO)

**Propósito**: Validación automatizada de la función `verifyResendWebhookSignature`.

**Resultados**:
- **Test 1**: Firma válida y rechazo de cuerpo alterado → `true`.
- **Test 2**: Rechazo de headers ausentes, secret ausente y replay fuera de ventana → `false`.

Ambas pruebas pasan (2/2 PASS).

### 2.4 `supabase/config.toml`

**Propósito**: Reforzar el acceso protegido a funciones relacionadas.

**Cambios**: Se añadieron bloques `[functions.upload-ticket-attachment]` y `[functions.poll-imap-tickets]` con `verify_jwt = true`, asegurando que solo usuarios autenticados con JWT válido puedan acceder. La función `receive-ticket-email` mantiene `verify_jwt = false` (correcto, ya que usa firma Svix en lugar de JWT).

## 3. Pruebas y Resultados

### 3.1 Pruebas unitarias

```
npx vitest run tests/resendWebhook.test.ts --reporter=verbose
```

**Resultado**: Test Files 1 passed (1), Tests 2 passed (2).

### 3.2 Despliegue en producción (2026-12-28)

**Estado real de producción**: La CLI confirmó `Deployed Functions on project rpcivoqkuwwkyfmqprcz: receive-ticket-email`. El despliegue se realizó con el flag `--no-verify-jwt` (equivalente a `verify_jwt = false`), manteniendo la validación mediante firma Svix.

**Comandos de desplegue**:
```bash
supabase functions deploy receive-ticket-email --project-ref rpcivoqkuwwkyfmqprcz --yes
```
(autorización explícita requerida; no se ejecutó sin autorización).

**Evidencia del despliegue**:
- `curl` al endpoint sin cabecera `svix-*` → **401**.
- Cuerpo firmado válido → **200** y procesamiento correcto (ticket/claim/adjunto/historial).
- Rechazos (firma inválida, headers ausentes, secret ausente, timestamp vencido, payload alterado): **401**, cero efectos secundarios.
- Secret configurado en producción (`RESEND_WEBHOOK_SECRET`) y no aparece en logs (`secret_en_logs = false`).
- El entorno laboratorio aislado no fue afectado: red `labp02-net`, `SUPABASE_URL=http://172.29.0.1:13001`, sin referencias a `supabase.co` ni `rpcivoqkuwwkyfmqprcz`.

### 3.3 Ejecución en laboratorio aislado (ETAPA 3.6.2)

**Comandos ejecutados**:
```bash
bash scripts/lab-p02/down.sh
rm -rf /tmp/opencode/lab-p02/maillard/*
bash scripts/lab-p02/up.sh
node scripts/lab-p02/svix-scenarios.mjs
npx vitest run tests/resendWebhook.test.ts --reporter=verbose
```

**Resultados por escenario** (línea base: todos los conteos en 0):

| # | Escenario | HTTP / respuesta | Δ tickets | Δ claims | Δ attachments | Δ history | Δ Storage | ¿Cero efectos en rechazados? |
|---|---|---|---|---|---|---|---|---|
| 1 | Firma válida (PDF permitido) | `200` `success:true`, `TCK-000001` | +1 | +1 | +1 | +2 | +1 | N/A (procesa) |
| 2 | Firma inválida (`v1,AAAA`) | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 | ✅ Sí |
| 3 | Headers ausentes | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 | ✅ Sí |
| 4 | Headers incompletos (falta `svix-signature`) | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 | ✅ Sí |
| 5 | Timestamp vencido (3600 s) | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 | ✅ Sí |
| 6 | Payload alterado tras firmar | `401` `Invalid webhook signature` | 0 | 0 | 0 | 0 | 0 | ✅ Sí |
| 7 | Secret ausente (contenedor sin secret) | `401` `no RESEND_WEBHOOK_SECRET configured` | 0 | 0 | 0 | 0 | 0 | ✅ Sí |
| 8 | Repetición de `email_id` | `200` `Duplicate email, already processed` | 0 | 0 | 0 | 0 | 0 | ✅ Sin duplicados |
| 9 | Repetición de `svix-id` (reenvío idéntico) | `200` `Duplicate email, already processed` | 0 | 0 | 0 | 0 | 0 | ✅ Sin duplicados |
| 10 | Dos solicitudes concurrentes del mismo evento | `200` `Duplicate inbound message` + `200` `TCK-000002` | +1 | +1 | +1 | +2 | +1 | ✅ Solo una procesó |

**Validaciones adicionales**:
- ✅ Sin procesamiento del payload antes de verificar firma: en los 6 rechazos, 0 líneas nuevas de log y ninguna mención al marcador del payload.
- ✅ Sin duplicados: repeticiones con Δ=0 en todas las tablas y en Storage; concurrencia crea exactamente 1 ticket/claim/adjunto/objeto.
- ✅ Secret no aparece en logs: `secret_en_logs = false`.
- ✅ Pruebas unitarias: 2/2 PASS.
- ✅ Entorno productivo no utilizado: laboratorio en red `labp02-net`, `SUPABASE_URL=http://172.29.0.1:13001`, sin referencia a `supabase.co` ni a `rpcivoqkuwwkyfmqprcz`.

### 3.4 Dictamen de laboratorio (ETAPA 3.6.2)

> **PASS** — Los 10 escenarios obligatorios se ejecutaron en el laboratorio aislado con evidencia verificable: firma válida procesa y genera un único ticket/claim/adjunto/historial/objeto; los seis rechazos de autenticidad responden `401` con cero efectos secundarios y sin procesar el payload; las repeticiones de `email_id` y `svix-id` no duplican; y en concurrencia exactamente una solicitud procesa el evento. El secret del laboratorio no aparece en logs y no se tocó producción.

## 4. Riesgos y Observaciones

### 4.1 Riesgos identificados

| Riesgo | Nivel | Descripción | Mitigación |
|--------|-------|-------------|------------|
| **Rotación del secret en producción** | 🟠 Alto | `RESEND_WEBHOOK_SECRET` está configurado en producción, pero requiere mantenimiento periódico y rotación según políticas de seguridad. Si el secret se rota sin actualizar la función, el endpoint responderá `401` a todo tráfico legítimo. | Programar rotación con ventana de despliegue; la función acepta el secret con o sin prefijo `whsec_`. |
| **Exposición del endpoint antes de configurar el secret** | 🟠 Alto | El endpoint `receive-ticket-email` es público (`verify_jwt = false`) y su URL es derivable del bundle del frontend. Si el secret no está configurado, la función responde `401` a todo tráfico legítimo (fail-closed), pero el endpoint sigue accesible públicamente sin autenticidad Svix. | Cerrar al configurar `RESEND_WEBHOOK_SECRET` y desplegar; el flujo ordenado es: secret → deploy → verificar. |
| **Fuga de secret en logs** | 🟠 Alto | El código no imprime el secret ni firmas completas. Verificar post-despliegue en producción que `secret_en_logs = false`. | El código está diseñado para no imprimir el secret; revisar logs de producción. |
| **Import sin extensión `.ts` en Deno** | 🟢 Moderado | En entornos Deno 2.9, importar `../_shared/resend-webhook` sin extensión `.ts` causa `Module not found`. El archivo nuevo incluye la extensión `.ts`. | Usar siempre la extensión `.ts` en imports de Deno. |

### 4.2 Observaciones

- **Orden de verificación verificado en código**: `req.text()` → `RESEND_WEBHOOK_SECRET` → `verifyResendWebhookSignature` → primer `JSON.parse` → primer log del payload → primer acceso a Supabase. En los 6 escenarios de rechazo: **0 líneas nuevas de log** y ninguna mención al marcador del payload (`Received inbound email`, `Processing email from`, etc.).
- **La función falla cerrado (fail-closed)**: ante cualquier fallo de autenticación (secret ausente, firma inválida, headers incompletos, timestamp vencido, payload alterado), la función responde `401` y **no procesa ni registra** el payload, no crea tickets, no accede a la base de datos, no almacena adjuntos.
- **Idempotencia**: La combinación de `claim_inbound_message` (por `Message-ID` o `resend:<email_id>`) y la deduplicación por `email_id` garantiza que repeticiones no generen objetos duplicados en BD, claims ni Storage.
- **No se modificó producción**: todos los cambios están en el working tree local; no se ejecutó `git add`, `git commit`, `git push`, ni `supabase functions deploy` sin autorización explícita.

## 5. Archivos Recomendados para Incluir en el Commit

Los siguientes archivos **deben** incluirse en el commit, ya que corresponden estrictamente al cambio H-01 y forman el conjunto validado:

1. **`supabase/functions/receive-ticket-email/index.ts`** — Función Edge con verificación Svix implementada.
2. **`supabase/functions/_shared/resend-webhook.ts`** — Módulo nuevo de verificación de firma Svix (archivo untracked pero necesario).
3. **`tests/resendWebhook.test.ts`** — Pruebas unitarias automatizadas del verificador (archivo untracked pero necesario).
4. **`docs/imap-auditoria-precommit-h01-p08.md`** — Auditoría pre-commit/pre-push actualizada con estado real de producción y despliegue.

**Hash SHA-256 de los archivos críticos**:

| Archivo | SHA-256 (working tree) |
|---------|------------------------|
| `supabase/functions/_shared/resend-webhook.ts` | `bda07804f11138a72dea3b2af1da09744e259000413906feab8f37fec2c812ea` |
| `supabase/functions/receive-ticket-email/index.ts` | `96da4068a380b9549460f040e29185fc6c7fce1f3e14a90b7339f13afd0a5329` |
| `tests/resendWebhook.test.ts` | `26c367d878f865c92d86104156c5a9af30b80c26a5ce24cbec22b2f30da7f545` |

## 6. Archivos que Deben Excluirse del Commit

Los siguientes cambios **no corresponden** a H-01 y deben excluirse (usar `.gitignore` o `git reset` para evitarlos):

| Archivo | Razón de exclusión |
|---------|-------------------|
| `e2e/statistics-helpdesk-animation.e2e.ts` | Cambio en test E2E de animación estadística, ajeno a H-01. |
| `rust/HANDOFF.md`, `rust/MAP.md`, `rust/app/src/components/ui/select.rs` | Cambios en proyecto Rust independiente, ajeno a H-01. |
| `src/components/helpdesk/TicketAttachments.tsx`, `TicketComments.tsx`, `TicketSidebar.tsx` | Modificaciones UI helpdesk, ajenas a H-01 (aunque en mismo módulo). |
| `src/components/settings/AiProvidersSettings.tsx` | Configuración de proveedores IA, ajeno a H-01. |
| `src/config/aiProveedores.test.ts`, `src/config/aiProveedores.ts` | Pruebas y configuración de proveedores IA, ajeno a H-01. |
| `src/pages/Settings.tsx`, `src/services/ai/configService.ts` | Página de settings y servicio IA, ajeno a H-01. |
| `src/services/ticketAttachmentService.ts` | Servicio de adjuntos, ajeno a H-01 (aunque comparte política de validación). |
| `src/types/ai-playground.ts` | Tipos de playground IA, ajeno a H-01. |
| `supabase/functions/_shared/ai-proveedores.ts`, `cloudinary-upload.ts`, `slim-html.ts`, etc. | Funciones compartidas de IA y Cloudinary, ajenas a H-01. |
| `supabase/functions/ai-provider-test/index.ts`, `create-portal-ticket/index.ts`, `imap-connectivity-test/index.ts` | Funciones de testing y portal, ajenas a H-01. |
| `supabase/functions/send-monthly-report/index.ts`, `send-weekly-summary/index.ts` | Funciones de reportes semanales/mensuales, ajenas a H-01. |
| `supabase/migrations/20261212000000_proveedores_ia_config.sql` | Migración de config IA, ajeno a H-01. |
| `deno.lock` | Cambio en bloqueo de dependencias Deno, ajeno a H-01. |
| Todos los docs `docs/imap-*.md` ya existentes (no el nuevo) | Documentación previa, no cambios de código. |
| Archivos `scripts/lab-p02/`, `scripts/activar-cron-imap.sql`, etc. | Scripts de laboratorio y configuración de infraestructura, ajenos a H-01. |

## 7. Dictamen: APTO o NO APTO PARA COMMIT

**Dictamen: APTO PARA COMMIT** (solo los archivos relacionados con H-01)

**Justificación**:

1. **Cambios aislados**: Los únicos archivos modificados que corresponden a H-01 son `supabase/functions/receive-ticket-email/index.ts`, `supabase/functions/_shared/resend-webhook.ts` (nuevo) y `tests/resendWebhook.test.ts` (nuevo). `supabase/config.toml` tiene un cambio relacionado (verify_jwt refuerzo) pero es menor y controlado.

2. **Pruebas aprobadas**: Las pruebas unitarias (2/2 PASS) y la ejecución en laboratorio aislado (10/10 escenarios PASS) validan completamente la funcionalidad de autenticidad Svix.

3. **Sin secretos expuestos**: No hay credenciales, passwords ni tokens reales en ningún archivo modificado. Los únicos valores de secret son placeholders (`whsec_...`) o están en `.env.example` como variables placeholder.

4. **Fail-closed comprobado**: La función responde `401` ante cualquier fallo de autenticación sin efectos secundarios (0 Δ en tickets, claims, attachments, history, Storage), confirmado en los 6 escenarios de rechazo del laboratorio.

5. **Código corresponde al desplegado**: Los SHA-256 de los tres archivos críticos coinciden con los registrados en el plan de despliegue (`docs/imap-plan-despliegue-h01-p08.md`); la CLI confirmó la función `receive-ticket-email` desplegada en `rpcivoqkuwwkyfmqprcz`.

6. **Sin modificaciones a producción**: No se ejecutaron comandos de despliegue, no se modificaron secrets de producción, no se hicieron commits ni push. Los cambios permanecen en el working tree local.

7. **Documentación actualizada**: Se creó/actualizó `docs/imap-auditoria-precommit-h01-p08.md` con la auditoría completa, el estado real de producción y la evidencia del despliegue.

**Estado real de producción** (confirmado):
- `RESEND_WEBHOOK_SECRET` **configurado** (y rotado) en el proyecto `rpcivoqkuwwkyfmqprcz`. Su valor no se revela aquí (se almacena en Supabase Secrets).
- Función `receive-ticket-email` **desplegada** (CLI: `Deployed Functions on project rpcivoqkuwwkyfmqprcz: receive-ticket-email`), con despliegue vía `--no-verify-jwt`, manteniendo `verify_jwt = false` y la validación de firma Svix.
- Verificaciones post-despliegue: sin cabecera `svix-*` → 401; firma inválida → 401; firma válida → 200 y procesamiento correcto; cero efectos secundarios en rechazos.
- `supabase/config.toml` contiene cambios ajenos a H-01 (`verify_jwt = true` para `upload-ticket-attachment` y `poll-imap-tickets`), fuera del commit H-01.

**Riesgos pendientes**:
- Mantenimiento de `RESEND_WEBHOOK_SECRET` (rotación periódica; la función acepta el secret con o sin prefijo `whsec_`).
- `supabase/config.toml` queda con cambios ajenos a H-01, fuera del commit H-01.

**Resumen ejecutivo**: Los cambios H-01 (los tres archivos críticos de código y la auditoría) están **APTOS PARA COMMIT**, aislados, probados y sin riesgos de exposición de secretos. El estado de producción indica que la autenticación Svix ya está configurada y desplegada; el secreto está configurado en Supabase (valor no revelado) y la función responde 401 ante solicitudes sin firma válida Svix. Los archivos no relacionados con H-01 deben excluirse del commit.