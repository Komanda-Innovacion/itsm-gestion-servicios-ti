# Variables de entorno y secretos de staging — Komanda Intelligence Dashboard

**Fase:** 3.0.1 — remediación documental y planificación de infraestructura staging
**Fecha:** 2026-12-30 (UTC)
**Rama:** `feature/komanda-intelligence-dashboard`
**Commit de consolidación de referencia:** `d90f011cce382a563be679e0263f504368a2ea54` (`d90f011`)
**Producción (prohibida para staging):** `rpcivoqkuwwkyfmqprcz`

> **Regla de oro:** este documento contiene **solo nombres, propósitos y ejemplos sintéticos**. **No contiene ni debe contener valores reales, claves, tokens, JWT, contraseñas, service_role ni cadenas de conexión.** Los valores reales se entregan por gestor de secretos autorizado y nunca se pegan en chat, repositorio, capturas, logs ni evidencias.
>
> **Estado:** staging **no desplegado**; ninguna variable staging está configurada/verificada. Backup de staging: NO CONFIRMADO. Restauración de staging: NO PROBADA.
>
> **Prohibición de fallback silencioso a producción:** ninguna variable de staging puede apuntar ni caer a recursos de producción. Los placeholders de código (`https://TU_PROYECTO.supabase.co`, `TU_ANON_KEY_PUBLICABLE`) no son producción, pero tampoco son configuración válida de staging: el build staging debe fallar o quedar explícitamente incompleto antes que usar valores productivos. Las variables de producción documentadas abajo son **solo referencia de exclusión**: no se copian, no se reutilizan y no se heredan en staging.

---

## Convenciones

- **Entornos:** `PRODUCCIÓN` (exclusión; solo se documenta para distinguir), `STAGING` (destino futuro; valores exclusivos de staging), `LOCAL` (desarrollo/pruebas locales sin recursos productivos).
- **Obligatoriedad:** `OBLIGATORIA` (sin ella staging no puede operar/validarse), `OPCIONAL` (solo si se activa la función correspondiente), `PROHIBIDA` (no debe existir en staging).
- **Ejemplo sintético:** valores ficticios/no funcionales; los secretos usan `<...>` o `[SET_IN_SECRET_MANAGER]` para no simular credenciales reales.
- **Responsable:** rol genérico pendiente de asignación nominal; no se inventan personas.
- **Fuente:** gestor de secretos (Supabase Edge secrets/Vault/gestor de CI o Vercel para públicas), según corresponda. Recordar: `knowledge_config.ia_api_key_*` tiene prioridad sobre variables de entorno de Edge y su RLS restringe lectura a admin; en staging elegir **una sola fuente canónica** para claves IA.
- **Verificación segura:** listar nombres/presencia (p. ej. `supabase secrets list --project-ref "$STAGING_PROJECT_REF"`), nunca imprimir valores.

---

## 1. Frontend (Vite / Vercel staging)

| Nombre | Componente | Propósito | Obligatoria/Opcional | Valor de ejemplo sintético | Fuente de configuración | Responsable | Entorno |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Cliente frontend (`src/integrations/supabase/client.ts`, `FacturaDetail`, `NewsletterFeedback`) | URL base del backend Supabase | **OBLIGATORIA** en staging | `https://STAGING_PROJECT_REF.supabase.co` | Vercel staging (Environment Variables) / archivo de build staging fuera del repo | Responsable frontend/DevOps | STAGING (producción usa `https://rpcivoqkuwwkyfmqprcz.supabase.co`, **PROHIBIDA** en staging) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Cliente frontend | Clave pública/anon/publishable de staging | **OBLIGATORIA** en staging | `EXAMPLE_PUBLISHABLE_KEY_STAGING` (sin formato real de JWT) | Vercel staging / gestor de secretos (pública por diseño) | Responsable frontend | STAGING (la de producción **PROHIBIDA**) |
| `VITE_SUPABASE_ANON_KEY` | Páginas legadas `FacturaDetail.tsx`, `NewsletterFeedback.tsx` | Nombre legado de clave pública | OPCIONAL/legado — unificar con `VITE_SUPABASE_PUBLISHABLE_KEY` en fase autorizada | `EXAMPLE_PUBLISHABLE_KEY_STAGING` | Vercel staging | Responsable frontend | STAGING (no documentada en `.env.example`/`vite-env.d.ts`; ver H-30-11/H-30-10) |
| `VITE_ADMIN_EMAILS` | Permisos UI de administración local | Lista de correos admin sintéticos para UI | OPCIONAL (recomendada en staging con correos sintéticos) | `admin.staging@example.invalid,supervisor.staging@example.invalid` | Vercel staging | Responsable frontend/QA | STAGING (nunca correos reales ni productivos) |
| `VITE_CLOUDINARY_ENABLED` | Adjuntos Cloudinary | Activa subida de adjuntos a Cloudinary | OPCIONAL — **PROHIBIDO activar en staging por defecto** | `false` | Vercel staging | Responsable frontend | STAGING (`false`); producción puede tener otro valor (**no copiar**) |
| `VITE_CLOUDINARY_CLOUD_NAME` | Adjuntos Cloudinary | Nombre del cloud de Cloudinary | OPCIONAL — vacío si deshabilitado | vacío | Vercel staging | Responsable frontend | STAGING vacío; nunca cloud productivo |
| `VITE_USERBACK_TOKEN` | Widget Userback | Token público del widget de feedback | OPCIONAL — vacío/deshabilitado en staging | vacío | Vercel staging | Responsable frontend | STAGING vacío; no token productivo |
| `VITE_OTEL_ENABLED` | OpenTelemetry navegador | Activa trazas/telemetría del navegador | OPCIONAL | `false` (o `true` solo con colector de pruebas aislado) | Vercel staging | Responsable frontend/observabilidad | STAGING/local; no exportar a producción |
| `VITE_OTEL_SLOW_THRESHOLD_MS` | OpenTelemetry | Umbral de peticiones lentas | OPCIONAL | `1000` | Vercel staging | Responsable frontend | STAGING/local |
| `VITE_OTEL_SERVICE_NAME` | OpenTelemetry | Nombre de servicio reportado | OPCIONAL | `itsm-staging` | Vercel staging | Responsable frontend | STAGING/local |
| `VITE_OTEL_SAMPLING_RATIO` | OpenTelemetry | Ratio de muestreo (0–1) | OPCIONAL | `0.1` | Vercel staging | Responsable frontend | STAGING/local |
| `VITE_OTEL_EXPORTER_OTLP_ENDPOINT` | OpenTelemetry | Endpoint OTLP/HTTP de trazas | OPCIONAL — vacío si no hay colector staging | vacío | Vercel staging | Responsable frontend/observabilidad | STAGING/local; nunca colector productivo |
| `VITE_OTEL_PERSIST` | OpenTelemetry | Persistencia local de peticiones lentas | OPCIONAL | `false` o `true` con tablas staging | Vercel staging | Responsable frontend | STAGING/local |
| `VITE_APP_VERSION` | Frontend/telemetría | Versión visible/documentada | OPCIONAL | `3.46.0-staging` (informativo) | Vercel staging | Responsable frontend | STAGING/local |
| `STAGING_SUPABASE_URL` | Script local `scripts/vercel-csp-staging.mjs` | Entrada para generar configuración Vercel/CSP staging | **OBLIGATORIA** para generar CSP staging (no llega al navegador) | `https://STAGING_PROJECT_REF.supabase.co` | Entorno del operador de build (no necesariamente en Vercel) | Responsable frontend/seguridad | STAGING/local build; nunca URL productiva (el script la rechaza) |

---

## 2. Supabase (CLI, administración y build/despliegue)

| Nombre | Componente | Propósito | Obligatoria/Opcional | Valor de ejemplo sintético | Fuente de configuración | Responsable | Entorno |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `STAGING_PROJECT_REF` / `STAGING_SUPABASE_PROJECT_REF` | CLI Supabase / runbook / guardas | Identidad del proyecto staging para `--project-ref` y guardas anti-producción | **OBLIGATORIA** | `STAGING_PROJECT_REF` (placeholder; valor real solo gestor autorizado) | Sesión autorizada / gestor de secretos | Responsable infraestructura | STAGING (nunca `rpcivoqkuwwkyfmqprcz`) |
| `SUPABASE_ACCESS_TOKEN` | CLI Supabase | Token de acceso CLI para migraciones/despliegues staging | **OBLIGATORIA** en ejecución CLI | `[SET_IN_SECRET_MANAGER]` | Gestor de secretos / variables protegidas CI | Responsable infraestructura | STAGING exclusivo (el de producción **PROHIBIDO**) |
| `STAGING_DB_URL` / contraseña BD staging | PostgreSQL/backups | Conexión de solo lectura/respaldo/restauración de staging | **OBLIGATORIA** para backup/verificación | `postgresql://postgres:<PASSWORD>@db.<STAGING_REF>.supabase.co:5432/postgres` (ejemplo no real) | Gestor de secretos | Responsable BD/infraestructura | STAGING exclusivo; nunca producción |
| `SUPABASE_URL` | Edge Functions / Vault `resumen_itsm_base_url` | URL base del backend para runtime Edge y cron | **OBLIGATORIA** en Edge staging | `https://STAGING_PROJECT_REF.supabase.co` | Supabase Edge secrets / Vault staging | Responsable infraestructura | STAGING (la de producción **PROHIBIDA**) |
| `SUPABASE_ANON_KEY` | Edge Functions / `edge-auth.ts` / `intelligence-copilot` | Cliente Auth/RLS con JWT del usuario | **OBLIGATORIA** en Edge staging | `EXAMPLE_ANON_KEY_STAGING` (sin JWT real) | Supabase Edge secrets | Responsable infraestructura | STAGING (clave pública de staging; no la de producción) |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Functions (`process`, `copilot`, `telemetria`) / Vault `intelligence_cron_service_key` | Cliente admin backend y cron | **OBLIGATORIA** (secreto) | `[SET_IN_SECRET_MANAGER]` | Supabase Edge secrets / Vault staging | Responsable infraestructura | STAGING exclusivo; **PROHIBIDO** en frontend, repo, logs, respuestas |
| `resumen_itsm_base_url` | Vault staging | URL base usada por cron de experiencia y otros crons | **OBLIGATORIA** si se prueba cron | `https://STAGING_PROJECT_REF.supabase.co` | Vault staging (no en repo) | Responsable infraestructura | STAGING; nunca URL productiva |
| `intelligence_cron_service_key` | Vault staging | Service role para cron `process-customer-interaction` | **OBLIGATORIA** si se prueba cron | `[SET_IN_SECRET_MANAGER]` | Vault staging (no en repo) | Responsable infraestructura | STAGING exclusivo |
| `resumen_itsm_anon_key` | Vault staging (otros crons base) | Clave anon usada por crons ajenos si se conservan | OPCIONAL — solo si se decide mantener crons ajenos; por defecto evitar | `[SET_IN_SECRET_MANAGER]` | Vault staging | Responsable infraestructura | STAGING; no clave productiva |
| `project_id` (`supabase/config.toml`) | CLI/local config | Identificador declarativo del proyecto en config.toml | **PENDIENTE**: actualmente placeholder `tu-proyecto`; no debe apuntar a producción para staging | `STAGING_PROJECT_REF` (solo en copia/config staging, sin tocar repo) | Config local de staging (no versionar producción) | Responsable infraestructura | STAGING local; **no** editar `config.toml` versionado en esta fase |
| `STAGING_SUPABASE_URL` | Runbook/Vault/CSP | URL staging para validaciones y guiones | **OBLIGATORIA** | `https://STAGING_PROJECT_REF.supabase.co` | Sesión autorizada | Responsable infraestructura | STAGING |

> **Nota:** `supabase/config.toml` del commit `d90f011` no debe modificarse en Fase 3.1 sin autorización; para staging se recomienda configurar proyecto/ref desde el entorno o copia de trabajo controlada, nunca apuntar el archivo versionado a producción.

---

## 3. Edge Functions (runtime)

| Nombre | Componente | Propósito | Obligatoria/Opcional | Valor de ejemplo sintético | Fuente de configuración | Responsable | Entorno |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `SUPABASE_URL` | `process-customer-interaction`, `intelligence-copilot`, `edge-auth`, `telemetria` | Endpoint Supabase staging | **OBLIGATORIA** | `https://STAGING_PROJECT_REF.supabase.co` | Edge secrets | Responsable infraestructura | STAGING |
| `SUPABASE_ANON_KEY` | `edge-auth`, `intelligence-copilot` | Validación `getUser()` y cliente RLS | **OBLIGATORIA** | `EXAMPLE_ANON_KEY_STAGING` | Edge secrets | Responsable infraestructura | STAGING |
| `SUPABASE_SERVICE_ROLE_KEY` | `process-customer-interaction`, `intelligence-copilot`, `telemetria` | Cliente admin backend; `process` lo usa para cola/config | **OBLIGATORIA** (secreta) | `[SET_IN_SECRET_MANAGER]` | Edge secrets | Responsable infraestructura | STAGING |
| `OPENAI_API_KEY` | `_shared/ai-proveedores.ts` | Clave IA de respaldo/entorno para OpenAI | OPCIONAL (si proveedor/fallback OpenAI de pruebas; una sola fuente canónica) | `[SET_IN_SECRET_MANAGER]` | Edge secrets o `knowledge_config.ia_api_key_openai` (no ambas con valores distintos) | Responsable IA | STAGING (cuenta de pruebas; nunca clave productiva) |
| `ANTHROPIC_API_KEY` | `_shared/ai-proveedores.ts` | Clave IA de respaldo/entorno para Anthropic | OPCIONAL (si proveedor/fallback Anthropic de pruebas) | `[SET_IN_SECRET_MANAGER]` | Edge secrets o `knowledge_config.ia_api_key_anthropic` | Responsable IA | STAGING |
| `OPENROUTER_API_KEY` | `_shared/ai-proveedores.ts` | Clave IA de respaldo/entorno para OpenRouter | OPCIONAL (si proveedor/fallback OpenRouter de pruebas) | `[SET_IN_SECRET_MANAGER]` | Edge secrets o `knowledge_config.ia_api_key_openrouter` | Responsable IA | STAGING |
| `APP_ENV` | `_shared/cors.ts` (ambas CE) | Activa modo CORS estricto cuando es `staging` | **OBLIGATORIA** en staging | `staging` | Edge secrets | Responsable infraestructura | STAGING (no usar otro valor en staging; ver sección 4) |
| `ENVIRONMENT` | `_shared/cors.ts` | Alternativa a `APP_ENV` para detectar staging | **OBLIGATORIA o `APP_ENV=staging`** | `staging` | Edge secrets | Responsable infraestructura | STAGING; se recomienda fijar también para consistencia, sin contradicciones |
| `SUPABASE_ENV` | `_shared/cors.ts` | Tercera variable de detección de entorno | OPCIONAL/NO recomendada en staging si `APP_ENV`/`ENVIRONMENT` ya están | `staging` | Edge secrets | Responsable infraestructura | STAGING (usar solo sin contradicciones) |
| `ALLOWED_ORIGIN` | `_shared/cors.ts` | Origen(es) exactos permitidos por CORS | **OBLIGATORIA** en staging (sin `*`, sin vacío) | `https://staging-frontend.example.invalid` (o lista separada por comas de orígenes staging) | Edge secrets | Responsable frontend/seguridad | STAGING; nunca origen productivo ni comodín |

---

## 4. CORS (configuración y comportamiento)

| Nombre | Componente | Propósito | Obligatoria/Opcional | Valor de ejemplo sintético | Fuente de configuración | Responsable | Entorno |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `APP_ENV` | `_shared/cors.ts` | `staging`/`stage` activa `estricto` | **OBLIGATORIA** en staging | `staging` | Edge secrets | Responsable infraestructura | STAGING |
| `ENVIRONMENT` | `_shared/cors.ts` | Fallback de detección si `APP_ENV` no existe | **OBLIGATORIA o `APP_ENV`** | `staging` | Edge secrets | Responsable infraestructura | STAGING |
| `SUPABASE_ENV` | `_shared/cors.ts` | Tercer fallback de detección | OPCIONAL | `staging` | Edge secrets | Responsable infraestructura | STAGING/local |
| `ALLOWED_ORIGIN` | `_shared/cors.ts` | Lista exacta de orígenes permitidos (coma-separada); sin `*`; sin credenciales | **OBLIGATORIA** en staging | `https://staging-frontend.example.invalid,https://preview-staging.example.invalid` | Edge secrets | Responsable frontend/seguridad | STAGING (orígenes staging exclusivamente; producción **PROHIBIDA**) |

**Comportamiento documentado (no validado en remoto):** con `APP_ENV=staging`/`ENVIRONMENT=staging` y `ALLOWED_ORIGIN` válido, solo los orígenes exactos permitidos reciben `Access-Control-Allow-Origin` y origen ajeno devuelve `403`; ausencia/vacío/`*`/origen inválido devuelve `503` fail-closed; nunca se envía `Access-Control-Allow-Credentials`. Si `APP_ENV` está definido con un valor distinto de `staging`/`stage`, prevalecen `APP_ENV ?? ENVIRONMENT ?? SUPABASE_ENV`, por lo que no debe existir contradicción (H-30-04: PENDIENTE DE CONFIGURACIÓN; corregir precedencia sería cambio de código fuera de Fase 3.0.1). Sin `APP_ENV=staging` se conserva el fallback histórico `*` si falta `ALLOWED_ORIGIN`: **prohibido para staging**.

---

## 5. IA (configuración en `knowledge_config` de staging y secretos)

> Los valores `ia_*` no son variables de entorno: viven en la tabla `knowledge_config` de la base de staging (gestionada por migración/UI admin). `ia_api_key_*` puede residir en BD (RLS restringe lectura a admin/owner; RPC enmascara últimos 4) **o** en Edge secrets; elegir **una sola fuente canónica**. La IA debe permanecer **deshabilitada por defecto**. No se asume disponibilidad de `tencent/hy3:free` ni de modelos gratuitos; el modelo `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` es de clasificación operativa y **no** del default de Customer Experience.

| Nombre | Componente | Propósito | Obligatoria/Opcional | Valor de ejemplo sintético | Fuente de configuración | Responsable | Entorno |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ia_experiencia_habilitado` | `knowledge_config` / `configurar_procesamiento_experiencia` | Activa análisis asíncrono de experiencia | **OBLIGATORIA con valor `false` hasta autorización** | `false` | `knowledge_config` (BD staging) | Responsable IA/admin | STAGING (default `false`; no activar en Fase 3.0.1) |
| `ia_experiencia_proveedor` | `knowledge_config` | Proveedor de experiencia (`openai`/`anthropic`/`openrouter`; vacío hereda asistente) | **OBLIGATORIA fijarla explícitamente en staging** | `openrouter` (o `openai`/`anthropic` según decisión de pruebas) | `knowledge_config` staging | Responsable IA/admin | STAGING |
| `ia_experiencia_modelo_openai` | `knowledge_config` | Modelo OpenAI para experiencia | OPCIONAL según proveedor; fijar si se usa OpenAI | `modelo-openai-de-pruebas` (no asumir disponibilidad) | `knowledge_config` staging | Responsable IA | STAGING |
| `ia_experiencia_modelo_anthropic` | `knowledge_config` | Modelo Anthropic para experiencia | OPCIONAL según proveedor; fijar si se usa Anthropic | `modelo-anthropic-de-pruebas` | `knowledge_config` staging | Responsable IA | STAGING |
| `ia_experiencia_modelo_openrouter` | `knowledge_config` | Modelo OpenRouter para experiencia | OPCIONAL según proveedor; fijar si se usa OpenRouter | `modelo-openrouter-de-pruebas` | `knowledge_config` staging | Responsable IA | STAGING (no asumir default `tencent/hy3:free`) |
| `ia_experiencia_fallback_proveedor` | `knowledge_config` | Proveedor de respaldo explícito | OPCIONAL (`''` = sin fallback) | vacío | `knowledge_config` staging | Responsable IA | STAGING |
| `ia_experiencia_fallback_modelo_openai` | `knowledge_config` | Modelo fallback OpenAI | OPCIONAL | `modelo-fallback-pruebas` | `knowledge_config` staging | Responsable IA | STAGING |
| `ia_experiencia_fallback_modelo_anthropic` | `knowledge_config` | Modelo fallback Anthropic | OPCIONAL | `modelo-fallback-pruebas` | `knowledge_config` staging | Responsable IA | STAGING |
| `ia_experiencia_fallback_modelo_openrouter` | `knowledge_config` | Modelo fallback OpenRouter | OPCIONAL | `modelo-fallback-pruebas` | `knowledge_config` staging | Responsable IA | STAGING |
| `ia_experiencia_temperatura` | `knowledge_config` | Temperatura (0–2) | OPCIONAL (default 0.1) | `0.1` | `knowledge_config` staging | Responsable IA | STAGING |
| `ia_experiencia_max_tokens` | `knowledge_config` | Máximo de tokens (256–8000; default 1200) | OPCIONAL | `1200` | `knowledge_config` staging | Responsable IA | STAGING |
| `ia_experiencia_timeout_ms` | `knowledge_config` | Timeout por llamada (5000–120000 ms; default 30000) | OPCIONAL | `30000` | `knowledge_config` staging | Responsable IA | STAGING |
| `ia_api_key_openai` | `knowledge_config` (tipo `secreto`) o Edge secret | Clave IA OpenAI de staging | OPCIONAL según proveedor (si es fuente canónica) | `[SET_IN_SECRET_MANAGER]` | BD staging o Edge secrets (una sola fuente) | Responsable IA/seguridad | STAGING exclusivo; nunca producción |
| `ia_api_key_anthropic` | `knowledge_config` o Edge secret | Clave IA Anthropic de staging | OPCIONAL según proveedor | `[SET_IN_SECRET_MANAGER]` | BD staging o Edge secrets | Responsable IA/seguridad | STAGING exclusivo |
| `ia_api_key_openrouter` | `knowledge_config` o Edge secret | Clave IA OpenRouter de staging | OPCIONAL según proveedor | `[SET_IN_SECRET_MANAGER]` | BD staging o Edge secrets | Responsable IA/seguridad | STAGING exclusivo |
| `ia_base_url_*` / `ia_experiencia_base_url_*` | `knowledge_config` | URL base personalizada del proveedor (solo HTTPS o loopback local) | OPCIONAL | vacío (usar URL oficial del proveedor de pruebas) | `knowledge_config` staging | Responsable IA | STAGING/local |
| `ia_experiencia_prompt_version` / `schema_version` / `sanitizer_version` | `knowledge_config` (migración M2) | Versiones objetivo (`1.1`, `1.0`, `2.0`) | **OBLIGATORIA** (sembradas por migración; no editar manualmente) | `1.1` / `1.0` / `2.0` | Migración `20261229210000...` | Responsable backend | STAGING |

---

## 6. Correo

| Nombre | Componente | Propósito | Obligatoria/Opcional | Valor de ejemplo sintético | Fuente de configuración | Responsable | Entorno |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `RESEND_API_KEY` | Edge Functions de correo (excluidas de CE) | Envío de correo transaccional vía Resend | **PROHIBIDA en staging** (o cuenta de pruebas aislada solo si se autoriza explícitamente) | `[SET_IN_SECRET_MANAGER_PRUEBAS]` o ausente | Edge secrets | Responsable staging | PRODUCCIÓN: clave productiva **no copiar**; STAGING: ausente o pruebas aisladas |
| `RESEND_WEBHOOK_SECRET` | `receive-ticket-email` (excluida) | Verificación de firma webhook Resend | **PROHIBIDA en staging** (webhooks productivos deshabilitados) | ausente | Edge secrets | Responsable staging | PRODUCCIÓN no copiar; STAGING ausente |
| `FROM_EMAIL` | Edge Functions de correo | Remitente visible | **PROHIBIDA** con valor productivo; si se usa SMTP/sink de pruebas, usar dominio staging | `soporte@staging.example.invalid` (solo si se autoriza sink) | Edge secrets / Auth staging | Responsable staging | STAGING: valor de pruebas; `.env.example` trae `soporte@komanda.mx` (**no copiar**) |
| `REPLY_TO_EMAIL` | Edge Functions de correo | Reply-To para respuestas | **PROHIBIDA** con valor productivo | `respuestas@staging.example.invalid` (solo pruebas) | Edge secrets | Responsable staging | STAGING: valor de pruebas; `.env.example` productivo no copiar |
| `SYSTEM_EMAILS` | Anti-bucle de correo | Direcciones del sistema que no generan tickets | **PROHIBIDA** con direcciones productivas; usar lista de pruebas si aplica | `soporte@staging.example.invalid,noreply@staging.example.invalid` | Edge secrets | Responsable staging | STAGING: solo direcciones de pruebas |
| `SMTP_*` (según proveedor Supabase) | Auth staging / correo | Envío de OTP/magic link por SMTP de pruebas | OPCIONAL (solo si no hay sink equivalente); **OBLIGATORIA si se prueba OTP real aislado** | `smtp.staging.example.invalid:587` con credenciales de pruebas | Config Auth staging / gestor de secretos | Responsable infraestructura/Auth | STAGING: SMTP de pruebas/sink; nunca SMTP productivo |
| `PUBLIC_SITE_URL` | Frontend/enlaces | URL pública para enlaces/correos | OPCIONAL en staging si aplica | `https://staging-frontend.example.invalid` | Vercel staging / Edge secrets | Responsable frontend | STAGING; `.env.example` trae `https://itsm.komanda.mx` (**no copiar**) |
| `APP_URL` | Frontend/enlaces | URL de la aplicación | OPCIONAL en staging | `https://staging-frontend.example.invalid` | Vercel staging / Edge secrets | Responsable frontend | STAGING; no copiar dominio productivo |

---

## 7. Integraciones (Slack, Telegram, VAPID, Cloudinary, RustDesk, etc.)

| Nombre | Componente | Propósito | Obligatoria/Opcional | Valor de ejemplo sintético | Fuente de configuración | Responsable | Entorno |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `SLACK_WEBHOOK_URL` | `notify-ticket-slack`, `subscription-notifications`, `send-audit-alert` (excluidas) | Webhook Slack | **PROHIBIDA en staging** | ausente | Edge secrets | Responsable staging | PRODUCCIÓN no copiar; STAGING ausente |
| `TELEGRAM_BOT_TOKEN` | `telegram-asset-bot` / `setup-telegram-secrets.sh` | Token bot Telegram | **PROHIBIDA en staging** | ausente | Edge secrets | Responsable staging | PRODUCCIÓN no copiar; STAGING ausente |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_PRIVATE_KEY_B64`, `VAPID_EMAIL` | `send-push-notification` / `setup_vapid_secrets.sh` | Claves WebPush | **PROHIBIDAS en staging** | ausentes | Edge secrets | Responsable staging | PRODUCCIÓN no copiar; STAGING ausentes |
| `CLOUDINARY_ENABLED`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Funciones Cloudinary (excluidas) | Adjuntos Cloudinary backend | **PROHIBIDAS en staging** (deshabilitar) | ausentes / `CLOUDINARY_ENABLED=false` | Edge secrets | Responsable staging | PRODUCCIÓN no copiar; STAGING deshabilitado |
| `REGISTER_RUSTDESK_API_KEY` | `register-rustdesk` | Registro RustDesk | **PROHIBIDA en staging** | ausente | Edge secrets | Responsable staging | PRODUCCIÓN no copiar; STAGING ausente |
| `IMAP_*` / credenciales IMAP (según función) | `poll-imap-tickets`, `imap-connectivity-test` | Poller IMAP | **PROHIBIDAS en staging** | ausentes | Edge secrets/Vault | Responsable staging | PRODUCCIÓN no copiar; STAGING deshabilitado; worktree IMAP intacto |
| `GOTO_*` (si existiera) | No implementado en CE | Grabaciones/llamadas GoTo | **NO APLICA / PROHIBIDA** mientras no exista integración aprobada | ausente | — | Responsable producto | STAGING sin configuración; no inventar variables |

---

## 8. Telemetría

| Nombre | Componente | Propósito | Obligatoria/Opcional | Valor de ejemplo sintético | Fuente de configuración | Responsable | Entorno |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `VITE_OTEL_ENABLED` | Frontend | Habilita trazas OTel del navegador | OPCIONAL | `false` | Vercel staging | Responsable frontend | STAGING/local |
| `VITE_OTEL_SLOW_THRESHOLD_MS` | Frontend | Umbral de lentitud | OPCIONAL | `1000` | Vercel staging | Responsable frontend | STAGING/local |
| `VITE_OTEL_SERVICE_NAME` | Frontend | Nombre de servicio | OPCIONAL | `itsm-staging` | Vercel staging | Responsable frontend | STAGING/local |
| `VITE_OTEL_SAMPLING_RATIO` | Frontend | Muestreo | OPCIONAL | `0.1` | Vercel staging | Responsable frontend | STAGING/local |
| `VITE_OTEL_EXPORTER_OTLP_ENDPOINT` | Frontend | Colector OTLP | OPCIONAL | vacío | Vercel staging | Responsable frontend | STAGING/local; no productivo |
| `VITE_OTEL_PERSIST` | Frontend | Persistencia de peticiones lentas | OPCIONAL | `true`/`false` según staging | Vercel staging | Responsable frontend | STAGING/local |
| `slow_requests` (tabla) / `SUPABASE_SERVICE_ROLE_KEY` | `_shared/telemetria.ts` | Persiste eventos lentos de Edge Functions vía service_role | Dependencia de staging (tabla base) | n/a (tabla) | Migraciones base + Edge secret service_role | Responsable backend/infraestructura | STAGING; si la tabla falta, la telemetría no bloquea la respuesta (fire-and-forget) |

---

## 9. Cron y Vault

| Nombre / objeto | Componente | Propósito | Obligatoria/Opcional | Valor de ejemplo sintético | Fuente de configuración | Responsable | Entorno |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `resumen_itsm_base_url` | Vault staging | URL base usada por el cron de experiencia (y otros crons si existieran) | **OBLIGATORIA** solo si se prueba cron de experiencia; debe apuntar a staging | `https://STAGING_PROJECT_REF.supabase.co` | Vault staging | Responsable infraestructura | STAGING; nunca URL productiva |
| `intelligence_cron_service_key` | Vault staging | Service role de staging para el cron del procesador | **OBLIGATORIA** solo si se prueba cron; secreto | `[SET_IN_SECRET_MANAGER]` | Vault staging | Responsable infraestructura | STAGING; nunca clave productiva |
| `imap_service_role_key` | Vault staging (solo si se activara IMAP; **no autorizado**) | Service role para poller IMAP | **PROHIBIDA/NO APLICAR** en staging | ausente | Vault staging | Responsable staging | STAGING: IMAP deshabilitado |
| `cron.job` (`process-customer-interaction`) | `pg_cron` staging | Job del procesador CE | **PENDIENTE / NO CREAR** hasta activación explícita autorizada | n/a | `configurar_procesamiento_experiencia(true)` | Responsable admin staging | STAGING: ausente inicialmente; IA `false` |
| Otros `cron.job` ajenos a CE | `pg_cron` staging | Jobs heredados de migraciones base (resúmenes, newsletters, scheduled tickets, retención, EOS, IMAP, etc.) | **PROHIBIDOS en staging salvo revisión/justificación;** desprogramar/ausentar | n/a | Revisión de `cron.job` staging | Responsable infraestructura | STAGING: auditar y desprogramar; no copiar programación productiva |

---

## Reglas transversales de entorno

| Regla | Detalle |
| --- | --- |
| Separación producción/staging/local | Las variables `PRODUCCIÓN` solo se documentan como exclusión: no se copian a staging ni se usan en builds locales contra staging. Staging usa exclusivamente recursos/credenciales de staging; local nunca apunta a producción ni a staging sin autorización. |
| Sin fallback silencioso a producción | Si una variable obligatoria falta en un build/ejecución staging, el proceso debe detenerse o fallar de forma visible; nunca se sustituye por un valor/producto de producción. Los placeholders del cliente (`TU_PROYECTO`) indican configuración incompleta, no un fallback operativo. |
| Validación de project-ref/URL | Antes de cualquier comando remoto/restauración, confirmar `STAGING_PROJECT_REF != rpcivoqkuwwkyfmqprcz` y que `SUPABASE_URL`/`VITE_SUPABASE_URL`/`STAGING_SUPABASE_URL` pertenecen al staging confirmado. |
| Secretos | Valores reales solo en gestor de secretos; nunca en git, chat, capturas, logs ni evidencias. Listar por nombre; rotar si se sospecha exposición. |
| IA | `ia_experiencia_habilitado=false` por defecto; proveedor/modelo fijados explícitamente en staging; no se asume disponibilidad de modelos gratuitos; `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` es de clasificación operativa y no del default de experiencia. |
| Correo/integraciones | Solo sink/SMTP de pruebas aislado si se autoriza; resto de integraciones productivas deshabilitadas y sin credenciales. No cambiar integraciones existentes. |
| CORS | `APP_ENV=staging` (sin contradicciones con `ENVIRONMENT`) y `ALLOWED_ORIGIN` exacto; sin `*`; sin `Access-Control-Allow-Credentials`. |
| CSP | Generada con `scripts/vercel-csp-staging.mjs` usando `STAGING_SUPABASE_URL` real; sin host `rpcivoqkuwwkyfmqprcz` ni comodines; `vercel.json` versionado intacto. |

**Estado final:** documento de variables preparado; **ningún valor configurado ni verificado en remoto**; **HEAD del repositorio se mantiene en `d90f011`**; solo documentación nueva/actualizada localmente sin commit.
