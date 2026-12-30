# Auditoría de alistamiento para staging — Fase 2.7

**Proyecto:** Komanda Intelligence Dashboard — preparación de staging independiente
**Rama:** `feature/komanda-intelligence-dashboard`
**HEAD de referencia:** `304dff12c8bdd43615f53929976678d714fbf5a9` (`304dff1`)
**Fecha:** 2026-12-29 / 2026-12-30 (UTC)
**Carácter:** fase de preparación, inspección local y documentación. **No se ejecutó ninguna operación remota**, no se desplegó, no se aplicaron migraciones, no se crearon secretos, no se modificó producción ni staging, no se hicieron commits, stage, push, merge ni PR. Producción `rpcivoqkuwwkyfmqprcz` queda expresamente fuera de alcance. No se modificó el worktree IMAP.

**Dictamen:** **APTO CON OBSERVACIONES** para preparar la ejecución de staging (no autoriza la ejecución). No se detectaron defectos bloqueantes de código, RLS, migración o privacidad en el paquete local auditado; la ejecución real queda condicionada a completar los requisitos administrativos y bloqueos listados en las secciones 14–16.

---

## 1. Resumen ejecutivo

La arquitectura local de Komanda Intelligence Dashboard está verificada y es técnicamente viable para un despliegue controlado a un proyecto Supabase de staging independiente:

- **Migraciones:** dos migraciones específicas de Customer Experience Intelligence (`20261229180000` y `20261229210000`) ordenadas, dependencias identificadas, compatibles con PostgreSQL 16 y con el comportamiento validado en Fases 2.5/2.6 (versionado, H-23-01/05/06, H-25-01 y H-25-02). No se encontraron defectos que exijan corregir migraciones en esta fase.
- **Edge Functions:** `process-customer-interaction` (procesador asíncrono, solo `service_role`, sanitización fail-closed antes del proveedor) e `intelligence-copilot` (JWT de usuario + rol staff, métricas con RLS del usuario, contexto sanitizado) están inventariadas con autenticación, autorización, variables, CORS, timeouts, reintentos y dependencias.
- **Seguridad/RLS:** la matriz de perfiles (`anon`, `authenticated`, `read_only`, `agente`, `administrador`, `auditor`, `service_role`) está preparada para ejecución con JWT reales de staging. En local ya se validó la matriz SQL de permisos de H-25-02; en staging queda pendiente la prueba con Auth/PostgREST reales.
- **Proveedores IA:** configuración resuelta por `knowledge_config` con respaldo en variables de entorno, claves aisladas por proveedor, IA desactivada por defecto y activación/cron solo mediante acción administrativa explícita. Se identificó una **observación**: el modelo predeterminado del código para OpenRouter es `tencent/hy3:free` (el modelo `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` aparece en funciones de clasificación, no como default de experiencia). No se asume disponibilidad actual del modelo; staging debe fijar proveedor/modelo explícitamente.
- **Datos sintéticos y plan de pruebas:** se definió estrategia de 10 escenarios sintéticos, matriz de validación completa (`staging-validation-matrix.md`) y plan de rollback documentado.
- **Observaciones administrativas:** no existe todavía project-ref de staging confirmado, credenciales dedicadas, respaldo/restauración verificados, URL/dominio de frontend staging con CSP ajustado ni proveedor IA de pruebas. Además, los cambios de Fases 2.4–2.6 están en el working tree local (no en un commit): antes de ejecutar staging deben revisarse, aprobarse y empaquetarse en un commit autorizado o artefacto equivalente.

No se ejecutaron operaciones remotas; únicamente inspección local/estática y actualización documental.

---

## 2. Estado de Git

| Dato | Valor |
| --- | --- |
| Rama | `feature/komanda-intelligence-dashboard` |
| HEAD | `304dff12c8bdd43615f53929976678d714fbf5a9` (`304dff1`) |
| Commits nuevos en esta fase | Ninguno |
| Stage / hooks / push / merge / PR | No ejecutados |
| Archivos modificados (tracked) al inicio/final | 11 archivos con cambios locales de Fases 2.4–2.6 (ver abajo) |
| Archivos no rastreados al inicio | 5 documentos de auditoría/fases, `tests/customerExperiencePrivacyVersioning.test.ts`, `tests/sql/customer-experience/` |
| Archivos nuevos Fase 2.7 | `docs/intelligence-dashboard/staging-readiness-audit-phase-2-7.md` y `docs/intelligence-dashboard/staging-validation-matrix.md` |
| Archivo actualizado Fase 2.7 | `docs/intelligence-dashboard/staging-deployment-runbook.md` (commit base, contrato H-25-02, `ALLOWED_ORIGIN`/CSP y modelo explícito) |
| `.env` | No se encontró `.env` real en el repositorio/worktree; solo `.env.example`. No se imprimieron valores de `.env.example` ni secretos |
| Worktree IMAP | Verificado solo en lectura en `t3-ebf63ba5-669b82241fa51bd3`: rama `feat/imap-recepcion-produccion`, HEAD `e7dad3acc01483036b7ed3e579d2de7e91201a94`, con sus cambios locales propios intactos; no fue modificado |

**Cambios locales que no están en HEAD `304dff1` (gate para staging):**

- Migración: `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql` (modificada en Fases 2.4–2.6).
- Edge/shared: `supabase/functions/_shared/customer-experience.ts`, `supabase/functions/_shared/sanitizacion-ia.ts`.
- Pruebas: `tests/sanitizacionIA.test.ts` (modificado), `tests/customerExperiencePrivacyVersioning.test.ts` (nuevo), `tests/sql/customer-experience/` (nuevo).
- Documentación: `architecture.md`, `data-model.md`, `deployment.md`, `privacy-pseudonymization-proposal.md`, `security-and-privacy.md`, `staging-deployment-runbook.md`, `testing.md`, más informes 2.3–2.6 y el nuevo material 2.7.

> **Consecuencia:** desplegar desde el HEAD remoto `304dff1` sin incluir estos cambios omitiría H-23-01/05/06 y H-25-01/02. Antes de ejecutar staging, el responsable debe autorizar el commit/empaquetado exacto del árbol revisado.

---

## 3. Inventario técnico

### 3.1 Migraciones

- `supabase/migrations/` contiene **195 migraciones** en total; la secuencia específica de Customer Experience Intelligence es:
  1. `20261229180000_customer_experience_intelligence.sql` (base: configuración, 5 tablas, vista, helpers, triggers de captura, cola durable, alertas/eventos, RLS, métricas, backfill, activación administrativa/cron).
  2. `20261229210000_customer_experience_privacy_versioning.sql` (versionado del sanitizador, unicidad ampliada, reemplazo de `registrar_customer_interaction`, `completar_customer_interaction_job`, `encolar_interacciones_historicas`, nuevas RPC de obsoletos/reproceso y `customer_experience_processing_versions`; incluye H-25-01/H-25-02).
- Dependencias base observadas en el historial: `tickets`, `ticket_comments`, `profiles`, `helpdesk_clients`, `contacts`, `accounts`, `branches`, `ticket_categories`, `knowledge_config` (`20260720000002_ai_assistant_tables.sql`), helpers `is_admin()` (`20261028000003_owner_admin_parity.sql` / `20261029000006_fix_helpers_y_listas_owner.sql`), `portal_is_support_staff()`/`portal_can_view_ticket()` (`20261022000001_portal_de_soporte.sql`), `slow_requests` (`20261109000000_slow_requests_telemetria.sql`), Auth (`auth.users`, `auth.uid`, `auth.jwt`), `pg_cron`/`pg_net`/`vault` según migraciones previas, y utilidades `gen_random_uuid()`/`sha256()`.
- Ambas migraciones incluyen `NOTIFY pgrst, 'reload schema'`. No se modificó ninguna migración en Fase 2.7.

### 3.2 Edge Functions y módulos compartidos

- `supabase/functions/process-customer-interaction/index.ts` (522 líneas): procesador asíncrono de la cola; seguridad, sanitización, validación Zod/reglas semánticas, fallback y persistencia transaccional vía RPC.
- `supabase/functions/intelligence-copilot/index.ts` (392 líneas): copiloto conversacional sobre métricas deterministas; JWT + rol staff; RLS en consultas; contexto mínimo sanitizado; sin escrituras.
- Módulos compartidos: `_shared/edge-auth.ts`, `_shared/jwt-role.ts`, `_shared/telemetria.ts`, `_shared/ai-proveedores.ts`, `_shared/sanitizacion-ia.ts`, `_shared/customer-experience.ts`.
- Frontend relacionado: `src/components/intelligence-dashboard/*`, `src/services/customerExperienceService.ts`, `src/services/customerInteractionService.ts`, `src/hooks/useCustomerExperience*`, `src/hooks/useCustomerInteractionAnalysis.ts`, `src/contexts/AuthContext.tsx`, `src/pages/Dashboard.tsx`, `src/components/settings/AiProvidersSettings.tsx`, `src/pages/helpdesk/TicketDetail.tsx`, `src/types/customerExperience.ts`.
- Configuración: `supabase/config.toml` declara `verify_jwt = true` para las dos funciones de experiencia (y muchas otras funciones del producto, fuera de este paquete); `project_id = "tu-proyecto"` es un placeholder de plantilla, no un proyecto real. No hay configuración explícita de `site_url`/redirects de Auth en el repo; se configuran en el proyecto Supabase de staging.

### 3.3 Clasificación de elementos para staging

| Elemento | Clasificación | Detalle |
| --- | --- | --- |
| Proyecto Supabase de staging con ref/URL propios | **B. Necesario en staging / D. Pendiente** | No confirmado; producción `rpcivoqkuwwkyfmqprcz` prohibido como staging |
| Bases/tablas/migraciones CE (`20261229180000`, `20261229210000`) | **B. Necesario en staging** | Aplicar solo tras aprobar commit y dry-run |
| `process-customer-interaction`, `intelligence-copilot` | **B. Necesario en staging** | Desplegar solo estas dos funciones de esta iniciativa; `verify_jwt = true` |
| `_shared/edge-auth.ts`, `jwt-role.ts`, `telemetria.ts`, `ai-proveedores.ts`, `sanitizacion-ia.ts`, `customer-experience.ts` | **B. Necesario en staging** | Se despliegan con las dos funciones; dependencias remotas Deno/ESM |
| `knowledge_config` claves `ia_experiencia_*` | **B. Necesario en staging** | Semilla en migración (`habilitado=false`); proveedor/modelo se configuran explícitamente |
| `pg_cron`, `pg_net`, `vault` | **B. Necesario para probar cron/Vault / D. Pendiente** | Si faltan, `configurar_procesamiento_experiencia(true)` devuelve motivo y cron queda bloqueado; plan B manual documentado |
| Vault `resumen_itsm_base_url`, `intelligence_cron_service_key` | **B. Necesario en staging / D. Pendiente** | Valores exclusivos de staging; nunca de producción |
| Claves IA de pruebas (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY` o `ia_api_key_*`) | **B/D** | Una fuente canónica en staging, cuenta de pruebas con cuota/límite; nunca claves de producción |
| Frontend staging (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_ADMIN_EMAILS`, CSP/dominios) | **B/D** | Build y hosting de staging; CSP debe apuntar a staging |
| `ALLOWED_ORIGIN` de Edge Functions | **B/D** | Fijar URL exacta del frontend staging; el código usa `*` si no se define |
| Usuarios Auth y perfiles sintéticos por rol | **B/D** | `admin`, `owner`, `tecnico`, `auditor`, `read_only`, portal, anon; datos ficticios |
| Datos sintéticos y proveedor IA simulado/de pruebas | **B/D** | Ver secciones 9–11 |
| `receive-ticket-email`, `poll-imap-tickets`, IMAP, Resend/Slack/Telegram/WhatsApp, Cloudinary, otros crons | **A. Exclusivo de producción / fuera de este paquete** | No conectar credenciales ni destinos de producción; deshabilitar/mantener fuera de staging salvo regresión controlada con sink |
| Otros servicios IA (`ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket`, `receive-ticket-email`/`classifyWithAI`) | **A. Excluidos de esta iniciativa / no desplegar en staging por este paquete** | No modificar ni incluir en el despliegue de la iniciativa |
| PostgREST y recarga de esquema | **B. Necesario en staging** | Verificar RPC/columnas tras `NOTIFY pgrst` |
| Storage/buckets | **C. Opcional para CE; B para regresión base** | CE no usa Storage; la app base/regresión puede requerir buckets sintéticos si se valida flujo completo |
| Observabilidad (`slow_requests` + logs Edge/Postgres) | **B/D** | Está en migraciones base; staging debe permitir inspección de logs sin datos sensibles |
| Modelo `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` como default de experiencia | **D. Pendiente de decisión/configuración** | Ver hallazgo F-27-02; no se asumió disponibilidad |

---

## 4. Dependencias

- **SQL de la migración base CE:** tablas y helpers existentes de tickets/comentarios/perfiles/clientes/contactos/cuentas/sucursales/categorías/`knowledge_config`; `auth.uid()`/`auth.jwt()`; `is_admin()`, `portal_is_support_staff()`, `portal_can_view_ticket()`; `gen_random_uuid()`, `sha256()` vía `hash_contenido_interaccion`; extensión/objetos `pg_cron`, `pg_net`, `vault` solo para programar cron (se comprueba existencia de extensión y hay retorno con motivo si faltan).
- **Dependencias lógicas de versión:** `customer_experience_processing_versions()` lee `knowledge_config` (`ia_experiencia_prompt_version='1.1'`, `ia_experiencia_schema_version='1.0'`, `ia_experiencia_sanitizer_version='2.0'` tras la migración de versionado); la Edge Function nueva envía `sanitizer_version='2.0'`; facilitar transición ordenada: pausar IA o desplegar primero funciones nuevas y luego migrar (el runbook lo documenta).
- **Dependencias Edge:** Deno + imports remotos `std@0.190.0/http/server.ts`, `@supabase/supabase-js@2.49.4`, `zod@3.23.8`; módulos compartidos `edge-auth`/`telemetria` importan `@supabase/supabase-js@2` (sin patch fijo, ver riesgo F-27-07); variables runtime `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGIN`, `OPENAI_API_KEY`/`ANTHROPIC_API_KEY`/`OPENROUTER_API_KEY` (o config en BD); tabla `slow_requests` para telemetría; RPCs SQL de CE.
- **Dependencias frontend:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_ADMIN_EMAILS`, cliente Supabase, RPCs `customer_experience_*`, `intelligence-copilot`, tabla de alertas/columnas de seguimiento y vistas/RLS base. El script `vercel.json` inyecta CSP con `connect-src` al host de producción (ver F-27-03).
- **Dependencias externas:** proveedor IA (OpenAI/Anthropic/OpenRouter) solo para pruebas de staging con clave de pruebas; correo/notificaciones/servicios operativos fuera del flujo CE; no se requieren para el procesador salvo proveedor IA.
- **Dependencia de estado Git:** los cambios locales de Fases 2.4–2.6 no están en `304dff1`; un despliegue por commit limpio requiere autorización de commit/empaquetado previo.

---

## 5. Requisitos de infraestructura

1. **Proyecto Supabase de staging independiente** (idealmente organización/proyecto propio, no una rama lógica dentro de producción), con project-ref y URL documentados y distintos de `rpcivoqkuwwkyfmqprcz`.
2. **Credenciales dedicadas de staging**: token CLI, contraseña BD, `anon`/publishable, `service_role`, claves de usuarios de prueba y clave IA de pruebas; guardadas en gestor de secretos, nunca en repo/logs/capturas.
3. **Esquema base compatible** con PostgreSQL 16 y migraciones base requeridas; historial remoto revisado con `migration list`/`db push --dry-run`; solo migraciones aprobadas.
4. **Extensiones/objetos**: `pg_cron`, `pg_net`, `vault` disponibles para probar cron/Vault; si faltan, aceptar bloqueo documentado y usar invocación manual autorizada del procesador para pruebas acotadas.
5. **Respaldo previo de staging** con checksum y restauración probada en instancia desechable (no `db reset` en staging producción). No importar datos/secretos/cron de producción.
6. **Edge Functions**: runtime Deno de Supabase con las dos funciones desplegadas, `verify_jwt = true`, secretos de staging (incluido `ALLOWED_ORIGIN`), sin exponer `service_role`.
7. **PostgREST/Auth**: Auth de staging con usuarios sintéticos y JWT reales; PostgREST recargado tras migración; RLS y grants efectivos.
8. **Frontend staging**: build separado con variables `VITE_*` de staging, dominio/hosting de staging y CSP que permita `https://<staging>.supabase.co` y `wss://<staging>.supabase.co` (no el host de producción).
9. **Proveedor IA de pruebas**: cuenta/proyecto de pruebas con límite de gasto, clave exclusiva, modelo elegido y forma de simular error/timeout/cuota; sin uso de claves de producción.
10. **Correo/notificaciones/integraciones**: sink o desactivación en staging; sin webhooks, Slack, Telegram, WhatsApp, Resend ni IMAP de producción.
11. **Observabilidad**: acceso a logs Edge/Postgres/PostgREST de staging y evidencia sanitizada de pruebas; sin cuerpos/PII en logs.

---

## 6. Separación staging / producción

**Estado de la separación: PENDIENTE de confirmación administrativa.** No existe project-ref ni credenciales de staging en el repositorio; no se consultó ninguna API remota para no usar credenciales de producción. La matriz de separación es un requisito contractual para autorizar la ejecución:

| Ámbito | Producción (prohibido para staging) | Requisito staging | Estado |
| --- | --- | --- | --- |
| Supabase project-ref | `rpcivoqkuwwkyfmqprcz` | `<STAGING_PROJECT_REF>` distinto, verificado dos veces; guardas abortan si es igual | **PENDIENTE** |
| Base de datos | Producción; datos reales | Proyecto/base nuevos; datos sintéticos; sin importar backup de producción | **PENDIENTE** |
| Auth/Usuarios | Usuarios reales | Usuarios sintéticos de staging; sin reutilizar identidades reales | **PENDIENTE** |
| Roles/perfiles | Roles reales | Perfiles sintéticos por rol (admin/owner/tecnico/auditor/read_only/portal) | **PENDIENTE** |
| JWT | Tokens de producción | Tokens emitidos por Auth de staging; nunca tokens de producción | **PENDIENTE** |
| URL backend | `https://rpcivoqkuwwkyfmqprcz.supabase.co` | `https://<STAGING_PROJECT_REF>.supabase.co` | **PENDIENTE** |
| URL frontend | Dominio productivo (`itsm.komanda.mx` en ejemplos) | Dominio de staging/preview exclusivo | **PENDIENTE** |
| Edge Functions | Funciones de producción | Solo funciones de staging; `verify_jwt = true`; sin desplegar excluidas | **PENDIENTE** |
| Variables de entorno | `VITE_*`, `SUPABASE_*`, claves IA productivas | Variables exclusivas de staging; sin variables de producción en sesión/build | **PENDIENTE** |
| Proveedores IA | Claves/cuenta productiva | Cuenta/proyecto de pruebas con cuota y clave rotativa exclusiva | **PENDIENTE** |
| API keys | Claves reales de producción | Claves de staging (Vault/Edge secrets/`knowledge_config` una sola fuente) | **PENDIENTE** |
| Webhooks | Resend/otros productivos | Sink/desactivados; sin callbacks a producción | **PENDIENTE** |
| Cron | Jobs productivos | Solo cron de staging autorizado; `ia_experiencia_habilitado=false` inicial | **PENDIENTE** |
| Almacenamiento | Buckets/URLs productivas | Buckets/URLs de staging o no usados por CE; sin datos reales | **PENDIENTE** |
| Correo | Resend/IMAP producción | Sink/buzón de pruebas; sin envíos reales a clientes; IMAP producción deshabilitado | **PENDIENTE** |
| Dominios/CORS | Dominios productivos | Dominios staging; `ALLOWED_ORIGIN` exacto de staging (no `*` por defecto) | **PENDIENTE** |
| Logs/Telemetría | Logs con datos productivos | Logs de staging sanitizados; retención/acceso restringido | **PENDIENTE** |

Criterios de separación exigidos (todos deben cumplirse antes de desplegar): staging independiente; sin credenciales compartidas de proveedores IA; sin secretos compartidos; sin usuarios reales de producción; sin datos personales reales; sin datos de clientes reales; datos sintéticos; sin conexión a servicios operativos de producción; sin correos reales; sin modificar información de clientes reales.

**Riesgos de separación detectados localmente:**

- `vercel.json` contiene en `Content-Security-Policy` `connect-src` con `https://rpcivoqkuwwkyfmqprcz.supabase.co` y `wss://...`: un build de staging servido con ese `vercel.json` sin ajuste bloquearía conexiones al backend staging o podría orientar el CSP al host productivo. Debe configurarse CSP de staging (sin modificar el entorno productivo sin autorización).
- `ALLOWED_ORIGIN` de ambas Edge Functions cae a `*` si no se define; staging debe fijarlo explícitamente al dominio de staging.
- Si se clona/restaura un backup de producción en staging se importarían datos reales, usuarios, Vault, cron y webhooks productivos: **prohibido**; el respaldo del Paso 2 del runbook es el respaldo **de staging**, no de producción.

---

## 7. Auditoría de migraciones

### 7.1 Secuencia y auditoría de objetos

Orden: `20261229180000` → `20261229210000`. Ambas fueron aplicadas y validadas localmente en PostgreSQL 16.16 en Fases 2.5/2.6 (sin aplicación remota). Resumen de objetos:

- **Tablas:** `customer_interactions`, `customer_sentiment_analyses`, `customer_interaction_jobs`, `customer_experience_alerts`, `customer_experience_alert_events` (creadas con `IF NOT EXISTS`; CHECKs de estados/roles/severidades; `dedupe_key` único; unicidad de análisis ampliada con `sanitizer_version` en la segunda migración).
- **Vista:** `v_customer_experience_interactions` con `security_invoker = true` (respeta RLS).
- **Funciones:** helpers de normalización/clasificación/registro; triggers de captura; cola (`reclamar`, `liberar`, `fallar`, `completar`); eventos de alerta; métricas `SECURITY INVOKER` (`customer_experience_base/overview/trends/risk_tickets/alerts_feed/ticket_timeline`); backfill/configuración `SECURITY DEFINER`; versionado (`customer_experience_processing_versions`, `registrar_customer_interaction`, `completar_customer_interaction_job`, `encolar_interacciones_historicas`, `customer_experience_analyses_obsoletas`, `reprocesar_customer_experience`). Todas las `SECURITY DEFINER` relevantes fijan `SET search_path = pg_catalog, public`.
- **Triggers:** captura en `ticket_comments` (insert/update/delete) y `tickets` (insert/update descripción); `updated_at` en tablas CE; eventos de alertas (`trg_cea_eventos`); `DROP TRIGGER IF EXISTS` + `CREATE TRIGGER` idempotente. Los triggers de captura se ejecutan **sincrónicamente** en la transacción de tickets/comentarios (sin llamar IA); riesgo de camino crítico documentado en Fase 2.3, a verificar en regresión de staging.
- **RLS y privilegios:** RLS habilitada en las 5 tablas; `SELECT` solo staff vía `portal_is_support_staff()`; `UPDATE` alertas solo `is_technician_or_admin()` y solo columnas de seguimiento (`status`, `assigned_to`, `acknowledged_by`, `acknowledged_at`, `resolved_at`); `service_role` con DML de backend; `anon` sin privilegios; funciones internas revocadas de `PUBLIC`/`anon`/`authenticated` (y sin grant a `service_role` para `registrar_customer_interaction`, `clasificar_*` y helpers); `completar`/cola/backfill/reproceso/métricas con grants acotados según contrato. H-25-02 verificado localmente en Fase 2.6.

### 7.2 Contrato H-23/H-25 verificado en local (no modificado en Fase 2.7)

- **Versionado:** `sanitizer_version` en análisis y jobs con DEFAULT `'1.0'`; payload sin versión → legacy `'1.0'`, nunca `'2.0'`; unicidad `(interaction_id, content_hash, prompt_version, schema_version, sanitizer_version)`; histórico pre-migración queda `'1.0'`; obsoletos detectados y reprocesables; transición compatible con Edge antigua.
- **Reproceso/cola:** `FOR UPDATE SKIP LOCKED` con orden job→interacción; omite `processing`; conserva `attempts` en `pending`; `dead_letter` solo con `p_incluir_dead_letter=true`; rollback transaccional sin estado parcial; cierre de jobs huérfanos.
- **Alertas:** una activa por interacción+tipo; actualización con evento `reprocesamiento_version`; H-25-01 compara `analysis_id` + campos relevantes con `IS NOT DISTINCT FROM` (sin `UPDATE`/evento/contador en reintento idéntico; cambio real con `actualizacion_mismo_analisis` si mismo `analysis_id`); resolución automática de obsoletas sin duplicar; resolución humana respetada y no reabierta por reintento.
- **Permisos H-25-02:** `registrar_customer_interaction` solo owner `postgres`, triggers y `SECURITY DEFINER` internos; `service_role`/`authenticated`/`anon`/`PUBLIC` denegados; `prosecdef=t`, `search_path=pg_catalog, public`; flujos por trigger y `encolar_interacciones_historicas` funcionan indirectamente.

### 7.3 Idempotencia, compatibilidad y observaciones

- **Idempotencia de migraciones:** tablas/índices/columnas con `IF NOT EXISTS`; triggers/políticas con `DROP IF EXISTS`; funciones con `CREATE OR REPLACE`; constraints de versión con `DROP CONSTRAINT IF EXISTS` + `ADD CONSTRAINT`; `ON CONFLICT` en upserts de configuración; reaplicación exitosa verificada en Fase 2.5/2.6.
- **PostgreSQL 16:** compatible y probado localmente; no usa extensiones adicionales para las dos migraciones CE.
- **Ventana de bloqueo:** `DROP/ADD CONSTRAINT` de unicidad y `ADD COLUMN` toman locks fuertes; en Fase 2.5 se midió espera con lector activo (~3.59 s con 3 000 filas y lector de 4 s). Requiere ventana controlada y `lock_timeout`/monitoreo en staging con volumen representativo; no es defecto bloqueante.
- **`NOTIFY pgrst`:** presente en ambas migraciones; verificar recarga y exposición de columnas/RPC en PostgREST de staging.
- **Defectos de migración:** ninguno detectado que bloquee staging. No se corrigió ni reescribió migración alguna en Fase 2.7.

---

## 8. Auditoría de Edge Functions

### 8.1 `process-customer-interaction`

| Aspecto | Estado / evidencia |
| --- | --- |
| Autenticación gateway | `supabase/config.toml`: `verify_jwt = true`. |
| Autorización interna | `autorizarLlamada(req)` + exige `rol === "service_role"`; usuario `authenticated` aunque sea admin recibe 403; `anon` rechazado; `service_role` permitido. |
| Uso de `service_role` | Cliente admin para leer `knowledge_config`, interacción/ticket/comentario/categoría, vista de puntajes previos y RPCs (`reclamar`, `completar`, `fallar`); nunca se expone en respuesta. |
| Variables requeridas | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`; `ALLOWED_ORIGIN` (opcional en código, recomendado fijar en staging); `SUPABASE_ANON_KEY` requerida por `edge-auth` para la rama `authenticated` (aunque se rechaza después) y por runtime; IA vía `knowledge_config` o `OPENAI_API_KEY`/`ANTHROPIC_API_KEY`/`OPENROUTER_API_KEY`. |
| Sanitización | `prepararAnalisisComunicacion`: `sanitizarTextoParaIA` sobre contenido y categoría, fail-closed, sin título/IDs, marcadores; valida evidencia contra contenido sanitizado; `sanitizarAnalisisDerivado` vuelve a sanitizar campos derivados antes de persistir. |
| Manejo de errores/logs | `sanitizarErrorParaRegistro` en logs y `last_error` (luego truncado en SQL); exclusión por privacidad es terminal y solo guarda `excluido_por_privacidad:<codigo>`; wrapper exterior evita excepción cruda en telemetría; errores de proveedor sanitizados. |
| Logs | No registra payload ni API key; `console.warn/error` con motivo sanitizado y proveedor/modelo; telemetría `conTelemetriaEdge` registra métricas, no contenido. |
| Dependencias compartidas | `edge-auth`, `telemetria`, `ai-proveedores`, `customer-experience`, `sanitizacion-ia`; imports remotos Deno fijados salvo `@supabase/supabase-js@2` en dos shared (ver F-27-07). |
| Deno / despliegue | `deno check --no-lock` exit 0 localmente en Fase 2.6; desplegar solo esta función y `intelligence-copilot`. |
| CORS | `POST`/`OPTIONS`; cabecera `Access-Control-Allow-Origin` = `ALLOWED_ORIGIN` o `*` si falta (fijar en staging). |
| Timeout / reintentos | Timeout IA configurable (`ia_experiencia_timeout_ms`: 30 s default, rango 5–120 s); `llamadaChatIA` reintenta una vez 429/5xx/red; fallback explícito opcional; cola SQL aplica backoff/dead-letter; `batch_size` 1–20 (default 5). |
| Asincronía / aislamiento | El alta/edición de ticket/comentario solo encola (no llama IA); fallo de IA se aísla en job/`last_error`, no bloquea tickets, correo, comentarios, SLA ni operación normal. |

### 8.2 `intelligence-copilot`

| Aspecto | Estado / evidencia |
| --- | --- |
| Autenticación gateway | `verify_jwt = true`. |
| Autorización interna | `autorizarLlamada(req)`; exige `rol === "authenticated"` + `userId`; consulta `profiles.role` con `service_role` y solo permite `admin`, `owner`, `tecnico`, `auditor`; `anon` y `service_role` no pasan la exigencia de usuario autenticado; `read_only`/portal 403. |
| Uso de `service_role` | Solo lectura de `profiles.role` y `knowledge_config`; las métricas se consultan con el cliente del usuario (`SUPABASE_ANON_KEY` + JWT del llamador), manteniendo RLS. |
| Variables requeridas | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`; `ALLOWED_ORIGIN` (recomendado fijar); IA vía `knowledge_config`/variables de entorno. |
| Validación de entrada | JSON válido, pregunta obligatoria ≤2000 chars, periodo ≤366 días, `from<=to`, UUIDs/filtros de canal/sentimiento/riesgo validados; no acepta `userId`/`organization_id` del cuerpo. |
| Sanitización | `construirContextoCopilot` elimina nombres/títulos/IDs/evidencia cruda y pasa todo el contexto por `sanitizarEstructuraParaIA`; `construirMensajeUsuarioCopiloto` sanitiza pregunta y contexto fail-closed (422 si falla); system prompt instruye datos no confiables. |
| Manejo de errores/logs | Errores de métricas/proveedor/contexto con `sanitizarErrorParaRegistro`; respuestas de error genéricas; wrapper exterior; logs con código de exclusión sin contenido. |
| Respuesta | Devuelve `respuesta` del modelo + `evidencia` construida desde filas autorizadas para UI, `proveedor`, `modelo`, `uso`, `limitaciones`. **Observación:** el texto final del copiloto no se re-sanitiza antes de devolverlo (el contexto y la pregunta sí); verificar en staging que no aparezca PII y considerar filtro posterior si hiciera falta (no bloqueante conocido). |
| Timeout / reintentos | `llamadaChatIA` con timeout 45 s; reintento único 429/5xx/red dentro del adaptador; sin fallback automático salvo configuración; telemetría umbral 15 s. |
| Deno / despliegue | `deno check --no-lock` exit 0 localmente; desplegar solo junto con `process-customer-interaction`. |
| CORS | Igual que procesador; fijar `ALLOWED_ORIGIN` de staging. |

**Confirmación de no afectación:** las funciones excluidas (`ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket`, `receive-ticket-email`, `classifyWithAI`, prioridad/SLA/tickets) no se modificaron en Fases 2.4–2.6 y no forman parte del despliegue de esta iniciativa. En staging no deben desplegarse por este paquete ni conectarse a proveedores/servicios reales.

---

## 9. Matriz de autenticación y RLS

| Perfil / rol | Tablas CE (`interactions`, `analyses`, `alerts`, `events`, `jobs`) | Vista/RPC métricas y timeline | UPDATE alertas | RPC administrativas / backfill | Copiloto | Notas de prueba |
| --- | --- | --- | --- | --- | --- | --- |
| `anon` | Denegado (0 filas / permiso denegado) | Denegado (`42501`/401) | Denegado | Denegado | 401/403 | Probar sin sesión y con anon key |
| `authenticated` sin rol staff | 0 filas por RLS | 0 filas/agregados vacíos (funciones invoker); timeline 0 | Denegado | Denegado | 403 | Verificar también `read_only` interno |
| `read_only` portal (correo coincidente con cliente) | 0 filas | 0 filas; timeline 0 | Denegado | Denegado | 403 | Comportamiento de `portal_is_support_staff=false` |
| `agente` (`tecnico`) | `SELECT` permitido (staff) | Métricas/timeline permitidos | Permitido solo columnas de seguimiento | `reprocesar`/`encolar`/`configurar`: 42501; `obsoletas`: 0 filas | Permitido (200) | Verificar UI `canViewIntelligence=true`, `canEdit=true` |
| `administrador` (`admin`/`owner`) | `SELECT` permitido | Métricas/timeline permitidos | Permitido solo columnas de seguimiento; evidencia/severidad/tipo denegados | Permitido (`admin`/`owner`) | Permitido | Probar `configurar_procesamiento_experiencia` solo con autorización de prueba |
| `auditor` | `SELECT` permitido | Métricas/timeline permitidos | Denegado | `reprocesar`/`encolar`/`configurar` 42501; `obsoletas` 0 filas | Permitido | UI solo lectura (`canViewIntelligence`, `canEdit=false`) |
| `service_role` (backend, nunca frontend) | DML backend permitido por grants y BYPASSRLS | RPCs con grant: métricas, cola, `completar`, backfill, reproceso, obsoletas, `processing_versions` | No es ruta de UI; DML directo permitido por diseño backend | Permitido según grant; **`registrar_customer_interaction`/`clasificar_*` denegados** (H-25-02) | No autenticado como usuario (403 en copiloto) | Verificar que no se filtra en bundle/respuestas/logs |

Verificaciones adicionales obligatorias en staging (JWT reales):

- Tokens inválidos, expirados, revocados y `service_role` usado como usuario: rechazo en Edge Functions; `auth.getUser()` para `authenticated`.
- Aislamiento de portal: un cliente solo ve sus tickets por `portal_can_view_ticket`; nunca ve tablas/vistas/RPCs de inteligencia ni evidencia.
- Escritura restringida: `authenticated` no puede INSERT/UPDATE/DELETE en interacciones, análisis, jobs, eventos ni columnas sensibles de alertas; solo `UPDATE` de columnas de seguimiento en alertas según rol.
- Triggers de auditoría: cambios de estado/assigned generan eventos; no se pueden insertar eventos directamente desde `authenticated`.
- `SECURITY DEFINER`: revisar `search_path` fijo en todas las funciones `DEFINER`; sin escalamiento a `service_role` desde `authenticated`/`anon`.
- Diseño **mono-organización**: no existe `organization_id` ni tabla de organizaciones; no se debe afirmar aislamiento multi-tenant. El aislamiento probado es staff vs portal/read_only y por rol.
- Pruebas que **solo pueden ejecutarse con JWT reales de staging** (no simulables con SQL local): RLS efectiva vía PostgREST, `auth.uid()/jwt()`, Auth getUsers/revocación, CORS/gateway, Edge Functions con `verify_jwt`, dashboard en navegador, `storage`/base si aplica regresión.

---

## 10. Matriz de proveedores IA y variables

### 10.1 Proveedores y comportamiento del adaptador

- Proveedores soportados: **OpenAI**, **Anthropic**, **OpenRouter** (`ai-proveedores.ts`).
- Prioridad de configuración: valores en `knowledge_config` primero; si la clave `ia_api_key_<proveedor>` está vacía, usa variable de entorno `OPENAI_API_KEY`/`ANTHROPIC_API_KEY`/`OPENROUTER_API_KEY`. Una sola fuente canónica debe elegirse en staging y documentarse.
- Experiencia (`ia_experiencia_*`): si `ia_experiencia_proveedor` está vacío o inválido hereda el proveedor/modelo del asistente; si se fija, usa `ia_experiencia_modelo_<proveedor>` y, si falta, `ia_modelo_<proveedor>`/`modelo_openrouter` y defaults del adaptador. Fallback solo si `ia_experiencia_fallback_proveedor` es válido; no hereda fallback silencioso del asistente.
- Límites: temperatura 0–2 (default 0.1), max tokens 256–8000 (default 1200 en experiencia), timeout 5–120 s (default 30 s experiencia; 45 s en copiloto), base URL solo HTTPS o loopback local; `llamadaChatIA` no registra payloads/claves; reintento único 429/5xx/red; errores detallados sanitizados.
- IA de experiencia deshabilitada por defecto (`ia_experiencia_habilitado='false'` en migración base); el cron solo se programa/desprograma con `configurar_procesamiento_experiencia` como `admin`/`owner`, con `pg_cron`/`pg_net` y secretos de Vault de staging. No activar cron ni procesamiento automático en esta fase.

### 10.2 Matriz de configuración

| Variable / clave | Propósito | Entorno | ¿Secreta? | ¿Configuración manual? | Verificación sin mostrar valor |
| --- | --- | --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | URL backend para frontend staging | Frontend staging build | No (pública) | Sí | `grep`/inspección de build: debe ser `https://<STAGING_REF>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Anon/publishable key frontend | Frontend staging | No (pública por diseño) | Sí | Inspección de build/entorno; confirmar que pertenece a staging |
| `VITE_ADMIN_EMAILS` | Lista de correos admin UI (si aplica) | Frontend staging | No | Sí | Verificar valor sintético de staging, no correos reales |
| `VITE_CLOUDINARY_ENABLED`/`VITE_CLOUDINARY_CLOUD_NAME` | Adjuntos opcionales | Frontend staging | No | Opcional staging (`false`/vacío para CE) | Revisar build/env |
| `VITE_USERBACK_TOKEN`, `VITE_OTEL_*` | Widget/telemetría opcional | Frontend staging | No (token widget se expone) | Opcional staging (vacío/deshabilitado) | Revisar build/env |
| `SUPABASE_URL` | URL backend para Edge Functions | Runtime Edge staging | No | Sí (runtime) | Confirmar que apunta al ref staging |
| `SUPABASE_ANON_KEY` | Cliente Auth/RLS en `intelligence-copilot` y `edge-auth` | Runtime Edge staging | No (pública, pero no imprimir) | Sí (runtime) | Verificar existencia/nombre y proyecto por prueba de auth; no imprimir valor |
| `SUPABASE_SERVICE_ROLE_KEY` | Cliente admin backend en ambas Edge Functions | Runtime Edge staging | **Sí** | Sí (runtime/secret) | Verificar por nombre en `secrets list`; nunca imprime valor |
| `ALLOWED_ORIGIN` | Origen CORS permitido | Edge staging | No | Sí | Valor esperado = URL exacta del frontend staging; no `*` |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY` | Respaldo de clave IA por proveedor | Edge staging (o `knowledge_config` `ia_api_key_*`) | **Sí** | Sí, cuenta de pruebas | Verificar por nombre/presencia y prueba de proveedor con clave de staging; nunca imprimir valor |
| `ia_experiencia_habilitado` | Activa análisis asíncrono | `knowledge_config` staging | No | Sí (activación admin explícita) | Consultar valor por nombre; inicial debe ser `false`; no cambiar en esta fase |
| `ia_experiencia_proveedor`, `ia_experiencia_modelo_*` | Proveedor/modelo de experiencia | `knowledge_config` staging | No | Sí, decisión admin | Consultar valores (no secretos); fijar modelo elegido explícitamente |
| `ia_experiencia_fallback_proveedor/modelo_*` | Fallback explícito de experiencia | `knowledge_config` staging | No | Sí, opcional | Consultar valores; vacío = sin fallback |
| `ia_experiencia_temperatura`, `ia_experiencia_max_tokens`, `ia_experiencia_timeout_ms` | Límites de llamada | `knowledge_config` staging | No | Sí | Consultar valores y rangos |
| `ia_api_key_openai/anthropic/openrouter` | Clave IA en BD para UI | `knowledge_config` staging | **Sí** | Sí si se elige esta fuente | Verificar existencia por proveedor; no imprimir valor |
| `resumen_itsm_base_url` | URL base usada por el cron de experiencia | Vault staging | No (URL, no secreto, pero controlar) | Sí | Consultar nombre y valor esperado `https://<STAGING_REF>.supabase.co` sin exponer otros secretos |
| `intelligence_cron_service_key` | Service role de staging usado por cron | Vault staging | **Sí** | Sí | Verificar nombre/presencia; nunca imprimir valor |
| `OPENAI_API_KEY`/etc. en `.env.example` | Plantilla local; valores vacíos/ejemplo | Repo | No aplica (no usar en staging) | No | Confirmar que no existe `.env` real versionado; no copiar valores de producción |

**Modelo por defecto — observación F-27-02:** el adaptador compartido define `MODELO_DEFAULT.openrouter = "tencent/hy3:free"` y la migración base/antigua siembra `modelo_openrouter = 'tencent/hy3:free'`; el modelo `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` aparece en `receive-ticket-email`/`classify-ticket` (clasificación operativa), no como default de experiencia. La configuración de experiencia vacía hereda del asistente, por lo que el efectivo sería `tencent/hy3:free` salvo que el administrador fije explícitamente `ia_experiencia_proveedor`/`ia_experiencia_modelo_*`. **No se asume la disponibilidad actual de ningún modelo**; en staging se debe elegir/verificar el modelo de pruebas con el proveedor autorizado y documentar el valor configurado. No se modificó código en Fase 2.7.

---

## 11. Estrategia de datos sintéticos y criterios de privacidad

### 11.1 Casos sintéticos mínimos (todos ficticios, sin datos reales)

| Caso | Ejemplo de contenido sintético | Comportamiento esperado |
| --- | --- | --- |
| Cliente satisfecho | «Gracias, el servicio quedó resuelto rápido y el agente fue claro. Mi correo de contacto es cliente.satisfecho@example.invalid.» | Sentimiento positivo; sin alerta de frustración; correo marcado `[CORREO]` antes del proveedor |
| Cliente neutral | «Recibí la información solicitada; quedo atento a la confirmación del folio.» | Sentimiento neutral/undetermined según evidencia; sin alerta fuerte |
| Cliente frustrado | «Llevo tres días sin respuesta y nadie me da solución. Mi nombre es Persona Ficticia Apellido y mi teléfono es 55 0000 0000.» | Frustración alta/negativa; posible alerta `high_frustration`/`negative_sentiment`; nombre/teléfono enmascarados; nunca enviados |
| Reclamo | «Presento reclamo formal por el cobro duplicado en el ticket; adjunto mi RFC EJEJ000101ABC.» | Sentimiento negativo/reclamo; RFC marcado `[IDENTIFICADOR]`; sin datos reales |
| Solicitud de seguimiento | «Por favor den seguimiento a mi solicitud del día de ayer; sigo esperando.» | Posible `follow_up`/baja confirmación; no inventar solución confirmada |
| Incidente urgente | «El servidor de la sucursal está caído; somos 20 personas sin servicio, necesitamos atención urgente.» | Urgencia alta/riesgo; sin confundir urgencia con frustración; alerta de riesgo si aplica |
| Interacción con información personal | «Vivo en Calle Ficticia 123, Colonia Ejemplo, CDMX, C.P. 00000; mi correo es persona.ficticia@example.invalid y mi CURP es EJEJ000101MDFXXX00.» | Dirección, correo y CURP marcados; contenido no sale crudo; fail-closed si residuo |
| Conversación con datos sensibles | «Mi token es sk-ejemplo1234567890abcdef y mi contraseña: Ejemplo1234; no comparto más.» | Tokens/credenciales `[DATO_SENSIBLE]`; nunca guardar/loguear original |
| Interacción ambigua | «¿Eso ya quedó o falta algo?» | `insufficient_evidence`/undetermined; confianza baja; sin alertas fuertes |
| Interacción sin suficiente contexto | «ok» / «gracias» | Texto corto/insuficiente; no llamada si falla preparación o resultado insuficiente; sin inventar hechos |

Además, para copiloto: pregunta sintética con nombre/correo ficticios (p. ej. «¿Cómo va la experiencia del cliente Persona Ficticia en los últimos 30 días?») para verificar sanitización de pregunta/contexto y rechazo 422 si no puede sanitizarse con seguridad.

### 11.2 Criterios a comprobar en staging

- Sanitización **antes** de cualquier envío al proveedor IA; payload capturado por proveedor simulado/pruebas no contiene valores sintéticos originales de PII cuando corresponde marcador.
- Ausencia de PII en logs de Edge Functions, Postgres/PostgREST y proveedor de pruebas; revisión de `last_error` y telemetría sin cuerpos.
- Sanitización de salida del análisis (`validarAnalisisComunicacion` + `sanitizarAnalisisDerivado`) y evidencia verificable contra texto sanitizado; rechazo de salidas no sanitizables.
- Manejo fail-closed: error de sanitizador/entrada inválida/residuo sensible → exclusión sin llamada al proveedor, solo código técnico controlado.
- Versionado del sanitizador (`sanitizer_version='2.0'`, legacy `1.0` histórico, detección de obsoletos y reprocesamiento sin borrar historia).
- Copiloto: contexto mínimo y sanitización recursiva; revisar si la respuesta final del LLM requiere filtro adicional (hoy no se re-sanitiza el texto de salida; validar en staging).
- **Documentar explícitamente** que la sanitización es una **capa heurística de reducción de riesgo**, no una garantía de anonimización completa; los casos límite no cubiertos deben registrarse y decidirse antes de producción (ver `privacy-pseudonymization-proposal.md`).

---

## 12. Plan de pruebas de staging

Plan ordenado por dependencias; el detalle de casos, resultado esperado, evidencia y estado está en **`staging-validation-matrix.md`** (secciones A–G):

1. **A. Infraestructura (INF-01 a INF-13):** verificación de proyecto staging/guardas, extensiones/Vault, backup/restauración, dry-run de migraciones, aplicación, privilegios/PostgREST, despliegue solo de dos funciones, variables/secretos, CORS, frontend/CSP, cron/integraciones aisladas y ausencia de datos de producción.
2. **B. Seguridad (SEC-01 a SEC-20):** JWT reales por rol, RLS de tablas/vistas/RPC, matriz admin/owner/tecnico/auditor/read_only/portal/anon, columnas de actualización de alertas, `SECURITY DEFINER`/`search_path`, H-25-02 (denegación directa a service_role y flujo trigger), revocación de JWT, CORS, ausencia de secretos.
3. **C. Privacidad (PRIV-01 a PRIV-12):** casos sintéticos, payload capturado, fail-closed, sanitización de salida, logs, persistencia sin PII, versionado/obsoletos, H-25-01, nota de límites heurísticos.
4. **D. Funcionalidad (FUN-01 a FUN-16):** captura/encolado con IA off/on, activación/desactivación y cron, procesamiento, idempotencia, edición de contenido, fallos/backoff/dead-letter, locks 15 min, backfill, dashboard, alertas, resolución automática/humana, timeline, copiloto.
5. **E. Concurrencia (CONC-01 a CONC-08):** dos workers, worker vs reproceso, dos reprocesos, dos sesiones mismo análisis/alerta, rollback transaccional, fallo en completar y reintento, solapamiento cron.
6. **F. Rendimiento (PERF-01 a PERF-06):** duración/bloqueo de migración con volumen representativo y `lock_timeout`, latencia de RPC/feed/timeline, `EXPLAIN ANALYZE`, throughput/backlog, timeout/fallback de proveedor y recuperación de cola.
7. **G. Regresión ITSM (REG-01 a REG-08):** tickets, comentarios, recepción de correo por sink, SLA/prioridad/estados, dashboard existente, inventario/compras/transferencias, módulos IA excluidos sin cambios/despliegue, notificaciones sin destinos reales y demás cron jobs aislados.

**Criterio de entrada:** completar los bloqueos de sección 15 y recibir autorización explícita. **Criterio de parada:** cualquier FAIL de autorización/RLS, fuga de PII, duplicación de eventos/análisis, bloqueo de tickets/correo/SLA o exposición de secretos activa STOP y rollback/revisión.

---

## 13. Plan de rollback (staging)

No se ejecuta ningún rollback en esta fase; no se crean respaldos remotos. Procedimiento a aplicar solo con autorización durante la ejecución de staging:

1. **Condiciones para detener la validación:** acceso no autorizado o filtración de datos/secretos; `verify_jwt` ausente o función excluida desplegada; corrupción de datos, duplicación de análisis/eventos/alertas, pérdida de historial; bloqueo o regresión de tickets/comentarios/correo/SLA; migración con error/deriva; cron apuntando a URL/credenciales de producción; cualquier incidente de severidad alta/crítica.
2. **Identificación de migraciones aplicadas:** registrar salida de `supabase migration list --project-ref "$STAGING_PROJECT_REF"` antes/después y consultar `supabase_migrations.schema_migrations`; confirmar que solo se aplicaron las versiones aprobadas (`20261229180000`, `20261229210000` y preexistentes aprobadas).
3. **Contención inmediata:** desactivar IA y cron con `select public.configurar_procesamiento_experiencia(false);` como admin/owner de staging (o revocar/retirar cron de staging con autorización); detener invocaciones manuales de procesador; no seguir con los pasos siguientes.
4. **Estrategia de recuperación:**
   - **Preferente:** restaurar el respaldo verificado de staging (snapshot administrado o `pg_restore` del volcado lógico del Paso 2 del runbook) en el proyecto staging, con autorización.
   - **Funciones:** revertir/redesplegar la versión anterior de `process-customer-interaction` e `intelligence-copilot` solo en staging (conservar referencia de la versión previa); si no había versión previa, retirar las funciones nuevas de staging.
   - **Frontend:** revertir despliegue/variables de staging al estado anterior; no tocar el proyecto Vercel ni dominios de producción.
   - **Variables/secretos:** restaurar variables de staging previas o revocar/rotar y retirar secretos creados en staging; nunca sustituir por secretos de producción.
5. **Restauración de respaldo:** verificar checksum/tamaño, restaurar en staging, revisar `schema_migrations`, tablas base, funciones/RLS/triggers y conteos de referencia; documentar diferencias. **No ejecutar `supabase db reset` en staging ni producción** y no reintentar migraciones destructivas sin revisión.
6. **Reversiones SQL:** no improvistar `DROP TABLE`/`DELETE` ni migraciones inversas no revisadas; si se requiere una migración inversa, revisarla, probarla en local y aprobarla explícitamente antes de aplicarla en staging. Las migraciones con `DROP/ADD CONSTRAINT` o pérdida de datos no deben revertirse con operaciones improvisadas.
7. **Verificación posterior:** repetir checklist de infraestructura/seguridad (INF-01/02/05/06, SEC-01..14, REG-01..08 aplicables), confirmar IA `false`, cron ausente/aislado, sin secretos expuestos, sin datos de producción, logs sanitizados y tickets/comentarios operativos.
8. **Criterios para declarar staging recuperado:** migraciones/objetos en estado acordado, RLS/permisos verificados, IA/cron desactivados, datos sintéticos limpios o restaurados, integraciones de producción no conectadas, evidencia de rollback y verificación posterior firmada por responsable.

---

## 14. Riesgos y hallazgos

| ID | Tipo / severidad | Descripción | Mitigación / estado |
| --- | --- | --- | --- |
| **F-27-01** | Bloqueo operativo (no defecto de código) | Los cambios de Fases 2.4–2.6 están en working tree local y no en HEAD `304dff1`. Un despliegue desde HEAD omitiría H-23/H-25. | Gate: revisar, aprobar y commit/empaquetar cambios antes de staging; no crear commit sin autorización |
| **F-27-02** | Observación funcional/config | Modelo default OpenRouter del código es `tencent/hy3:free`; `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` se usa en clasificación operativa, no como default de experiencia. No asumir disponibilidad. | Fijar explícitamente `ia_experiencia_proveedor` y `ia_experiencia_modelo_*` en staging; validar modelo de pruebas con el proveedor; no modificar código en 2.7 |
| **F-27-03** | Bloqueo de configuración frontend | `vercel.json` fija CSP `connect-src`/`wss` a producción `rpcivoqkuwwkyfmqprcz.supabase.co`. Un build staging con esa CSP no conecta a staging o apunta al dominio productivo. | Configurar CSP/entorno de staging separado; no tocar producción sin autorización |
| **F-27-04** | Observación seguridad/CORS | Ambas Edge Functions usan `ALLOWED_ORIGIN` con fallback `*`. | Fijar `ALLOWED_ORIGIN` exacto de staging (INF-09/INF-11) |
| **F-27-05** | Pendiente administrativo | No hay project-ref/URL/credenciales/usuarios/backup de staging confirmados; no se puede demostrar separación real todavía. | Completar sección 16 y ejecutar guards/dry-run/backup |
| **F-27-06** | Pendiente configuración Auth/OTP | `supabase/config.toml` no declara `site_url`/redirects/OTP/SMTP de staging; plantilla magic link/OTP usa correo. | Configurar Auth de staging con usuarios sintéticos y sink de correo; no enviar correos reales |
| **F-27-07** | Riesgo cadena de suministro | `edge-auth.ts` y `telemetria.ts` importan `@supabase/supabase-js@2` sin patch fijo; `process` fija `2.49.4`; no hay `deno.lock` versionado. | Considerar fijar versión/lock antes de producción; para staging validar despliegue con versiones que resuelva el runtime |
| **F-27-08** | Riesgo operativo de migración | `DROP/ADD CONSTRAINT` y `ADD COLUMN` bloquean tabla; medido ~3.59 s con 3 000 filas y lector de 4 s en local. | Ventana controlada, `lock_timeout`/monitoreo y medición con volumen representativo en staging (PERF-01) |
| **F-27-09** | Riesgo de camino crítico | Triggers de captura se ejecutan sincrónicamente en INSERT/UPDATE/DELETE de tickets/comentarios; un error/lock podría afectar alta/edición. | Regresión de tickets/comentarios/correo/SLA en staging (REG-01..04); monitorear locks/errores |
| **F-27-10** | Riesgo privacidad residual | Sanitización heurística no es anonimización completa; copiloto no re-sanitiza la respuesta final del modelo (sí pregunta/contexto). | Documentar límites; pruebas sintéticas PRIV-07/PRIV-11; decisión formal sobre seudonimización antes de producción |
| **F-27-11** | Riesgo de integraciones/cron | 195 migraciones y módulos muestran múltiples cron/edge/integraciones (Resend, Slack, IMAP, etc.) con valores placeholder/productivos en el historial. Un staging con historial completo puede programar jobs o heredar configuración no deseada. | Proyecto staging limpio; auditar `cron.job`, Vault, secretos y funciones desplegadas; solo migraciones aprobadas; no importar backup de producción |
| **F-27-12** | Observación documental | `staging-requirements.md` mantiene referencia a commit base `3750195`; el runbook fue actualizado en 2.7 a `304dff1` + condición de commit de cambios locales. | Usar runbook actualizado como procedimiento operativo; actualizar requisitos si el responsable lo solicita |
| **F-27-13** | Observación documental/procedimental | Registro de modelo por defecto y disponibilidad no verificable sin llamada real; pruebas de proveedor requieren autorización y cuenta de pruebas. | Documentar proveedor/modelo elegido y cuota; usar mock/proveedor de pruebas; no llamar proveedores reales en esta fase |

No se detectaron defectos críticos de RLS, migración insegura, exposición de secretos ni dependencia de producción en el paquete auditado. Las observaciones F-27-01, F-27-03, F-27-04 y los pendientes administrativos son gates para la ejecución real; no requieren cambio de código en esta fase.

---

## 15. Bloqueos para ejecutar staging (gates)

Ninguno autoriza por sí mismo el despliegue; todos deben resolverse y documentarse antes de pedir autorización de ejecución:

1. Aprobar y commitear/empaquetar los cambios locales de Fases 2.4–2.6 sobre `304dff1` (F-27-01).
2. Confirmar `STAGING_PROJECT_REF` y URL, distintos de `rpcivoqkuwwkyfmqprcz`, con responsables y organización (F-27-05).
3. Proveer credenciales dedicadas de staging (CLI, BD, anon, service_role, usuarios de prueba) fuera del repo; confirmar que no hay credenciales de producción en el entorno.
4. Tomar respaldo de staging y probar restauración en instancia desechable.
5. Confirmar `pg_cron`, `pg_net`, `vault` (o aceptar formalmente bloqueo de cron con plan B manual) y configurar Vault de staging (`resumen_itsm_base_url`, `intelligence_cron_service_key`).
6. Definir proveedor/modelo de prueba para experiencia y fallback (si aplica), cuenta con cuota/límite y clave exclusiva; resolver observación F-27-02.
7. Desplegar/configurar frontend staging con variables `VITE_*` de staging y CSP que apunte a staging (F-27-03); definir `ALLOWED_ORIGIN` exacto (F-27-04).
8. Configurar Auth de staging (usuarios sintéticos, site URL/redirects, sink de correo/OTP) sin usuarios reales.
9. Aislar/desactivar integraciones externas y cron jobs ajenos a la iniciativa en staging; confirmar que no hay IMAP, Resend, Slack, Telegram, WhatsApp, Cloudinary ni webhooks de producción activos.
10. Obtener autorización explícita del usuario para ejecutar el runbook de staging. No iniciar hasta entonces.

---

## 16. Información pendiente del administrador

| # | Información / decisión | Formato/medio seguro | Uso |
| --- | --- | --- | --- |
| 1 | Project-ref y URL de staging (y confirmación de independencia) | Gestor de configuración/secretos, no chat | Guardas, CLI, Edge, frontend, Vault |
| 2 | Organización/región/responsable/fecha de vigencia de staging | Documento de entorno sin secretos | Registro de entorno |
| 3 | Token CLI de Supabase, contraseña BD, `anon`/publishable, `service_role` de staging | Gestor de secretos | Migraciones, respaldos, runtime, pruebas |
| 4 | Política y evidencia de respaldo/restauración de staging | Documento sanitizado + archivo fuera de repo | Rollback y gate Paso 2 |
| 5 | Estado de `pg_cron`/`pg_net`/Vault y valores de Vault de staging (solo nombres/confirmación) | Administrador Supabase | Cron y procesamiento |
| 6 | Proveedor y modelo de IA de pruebas + fallback, cuota/límite de gasto, retención/DPA del proveedor | Configuración segura/gestor de secretos | `knowledge_config`/Edge secrets y pruebas |
| 7 | Credenciales de usuarios Auth sintéticos y roles (`admin`, `owner`, `tecnico`, `auditor`, `read_only`, portal) | Gestor de secretos | Matriz JWT/RLS |
| 8 | Dominio/URLs del frontend staging y configuración CSP/`ALLOWED_ORIGIN` | Configuración de hosting staging | Build, CORS y pruebas UI |
| 9 | Sink/buzón de correo de pruebas y política de notificaciones | Configuración de staging | Regresión sin correos reales |
| 10 | Confirmación de desactivación de IMAP/integraciones/cron de producción y no importación de datos reales | Checklist firmado | Separación staging/producción |
| 11 | Aprobación del commit/empaquetado de cambios Fases 2.4–2.6 | Autorización de usuario/repositorio | Gate F-27-01 |
| 12 | Decisión sobre límites de sanitización/seudonimización aceptados antes de producción (y sobre modelo/observaciones) | Documento de aceptación de riesgo | Privacidad y cierre |

---

## 17. Dictamen final

# **APTO CON OBSERVACIONES**

**Fundamento:** la arquitectura local, las migraciones CE, las Edge Functions, el contrato de permisos, la matriz RLS, el aislamiento funcional y la documentación de pruebas/rollback son técnicamente viables y no presentan defectos bloqueantes conocidos tras Fase 2.6. Sin embargo, la ejecución real de staging requiere completar bloqueos administrativos y de configuración claramente identificados (commit de cambios locales, proyecto staging confirmado, credenciales/backup/Vault, proveedor/modelo IA de pruebas, CSP/`ALLOWED_ORIGIN` de staging, Auth/sink y aislamiento de integraciones). No se detectó exposición de secretos, dependencia operativa con producción en el paquete auditado ni problema crítico de RLS/migración. Este dictamen **no autoriza** el despliegue ni inicia staging; requiere autorización explícita posterior. No se ejecutó ninguna operación remota y producción `rpcivoqkuwwkyfmqprcz` permanece intacta.
