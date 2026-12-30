# Descubrimiento y preparación de staging — Fase 3.0

**Proyecto:** Komanda Intelligence Dashboard — auditoría técnica de preparación de staging
**Rama:** `feature/komanda-intelligence-dashboard`
**Commit consolidado:** `d90f011cce382a563be679e0263f504368a2ea54` (`d90f011`)
**Fecha:** 2026-12-29 / 2026-12-30 (UTC)
**Carácter:** fase exclusivamente de **lectura, análisis y documentación**. No se desplegó, no se ejecutaron migraciones, no se modificó ningún recurso remoto, no se crearon ni modificaron proyectos Supabase, no se modificaron secretos, no se hicieron llamadas HTTP/IA/Auth remotas y no se iniciaron pruebas que requieran conexiones remotas.

> **Alcance y límites:** este informe documenta el estado **local** observado y las condiciones que faltan para ejecutar un despliegue controlado en staging. Producción `rpcivoqkuwwkyfmqprcz` está estrictamente excluida y no fue contactada. El worktree IMAP `feat/imap-recepcion-produccion` (`e7dad3acc01483036b7ed3e579d2de7e91201a94`) no fue modificado ni utilizado.

---

## 1. Resumen ejecutivo

1. **Repositorio íntegro.** La rama es `feature/komanda-intelligence-dashboard`, HEAD `d90f011cce382a563be679e0263f504368a2ea54`, padre `304dff1`, 34 archivos en el commit; working tree limpio, 0 staged, 0 untracked y `git diff --check` sin errores. El worktree IMAP conserva su rama, HEAD y 19 entradas de estado sin cambios.
2. **No hay evidencia local de un entorno staging constituido.** No existe `STAGING_PROJECT_REF`/`STAGING_SUPABASE_URL` configurado, ni `.env`/`.env.staging` real, ni `.vercel`, ni `supabase/.temp/linked-project.json`, ni variables de entorno de staging/credenciales en la sesión. `supabase/config.toml` conserva el placeholder `project_id = "tu-proyecto"`. La documentación de requisitos declara todos los requisitos remotos como **PENDIENTE**. No se consultó ninguna API remota para no usar credenciales de producción ni realizar operaciones no autorizadas.
3. **Preparación técnica local sí verificable.** Los controles locales de seguridad para staging están implementados y probados estáticamente: CORS compartido `_shared/cors.ts` con modo estricto por `APP_ENV=staging`/`ENVIRONMENT=staging` y `ALLOWED_ORIGIN` explícito; generador local de CSP staging `scripts/vercel-csp-staging.mjs` sin mutar `vercel.json`; migraciones CE ordenadas y con dependencias identificadas; Edge Functions con `verify_jwt = true`, autorización por rol, sanitización fail-closed, límites de entrada y reintentos; IA deshabilitada por defecto (`ia_experiencia_habilitado=false`) y proveedor/modelo configurables; matriz de roles/RLS y datos sintéticos documentados.
4. **Condiciones abiertas antes de Fase 3.1.** Faltan project-ref/URL de staging confirmados y distintos de producción, credenciales dedicadas, respaldo/restauración probados, `pg_cron`/`pg_net`/Vault de staging, proveedor/modelo/clave IA de pruebas con cuota, dominio frontend staging con CSP y `ALLOWED_ORIGIN` reales, Auth/OTP/sink de correo, usuarios y datos sintéticos, aislamiento de cron/integraciones heredadas de las migraciones base y actualización de referencias documentales al commit `d90f011`.
5. **Riesgos no bloqueantes detectados en revisión local.** `index.html` mantiene un `<link rel="preconnect">` al host Supabase de producción (no es conexión de datos, pero aparecería en el build staging); `scripts/imap-corte-activar.sh` y `.mjs` fijan o usan por defecto el project-ref de producción (fuera del perímetro CE, riesgo operativo si se ejecutan por error); la documentación de entrada sigue citando `304dff1` y cambios locales pendientes de commit; `.env.example` contiene valores no secretos orientados a producción (`itsm.komanda.mx`, remitentes `komanda.mx`) que staging no debe heredar; la captura por triggers es síncrona en tickets/comentarios y la migración de versionado toma bloqueo fuerte (`DROP/ADD CONSTRAINT`).
6. **Validaciones locales de esta fase:** `git diff --check` OK; pruebas focalizadas 100/100 PASS; `npm run build` exit 0; prueba local del generador CSP con URL sintética exit 0 y `vercel.json` con hash sin cambios. No se re-ejecutaron en esta fase suite completa/tsc/lint/Deno; se conserva como antecedente Fase 2.9 (645 PASS / 2 fallos preexistentes; 128 errores TS preexistentes; 2 errores lint preexistentes; Deno check exit 0 en 8 módulos).

---

## 2. Dictamen

# **B. APTO CON OBSERVACIONES**

**Fundamento:** la información técnica local es suficiente para preparar y ejecutar un plan de validación controlado en un staging independiente, y no se hallaron defectos bloqueantes de código, migraciones o controles de seguridad dentro del perímetro auditado. Sin embargo, **no existe un entorno staging confirmado ni aislado demostrable** y las condiciones de identidad, credenciales, respaldo/restauración, dominio/CSP/CORS, Auth, IA de pruebas, datos sintéticos y aislamiento de cron/integraciones deben resolverse y evidenciarse **antes de ejecutar Fase 3.1**. Mientras esas condiciones sigan pendientes no se autoriza ninguna operación remota.

No se declara staging funcional, no se usa el término «APTO PARA PRODUCCIÓN» y no se ha desplegado nada.

---

## 3. Estado del repositorio

| Dato | Valor verificado |
| --- | --- |
| Rama | `feature/komanda-intelligence-dashboard` |
| HEAD | `d90f011cce382a563be679e0263f504368a2ea54` |
| Padre | `304dff12c8bdd43615f53929976678d714fbf5a9` |
| Commits nuevos en Fase 3.0 | Ninguno |
| Archivos en el commit consolidado | 34 |
| Working tree inicial | Limpio (`git status --short` vacío) |
| Archivos staged / untracked iniciales | 0 / 0 |
| `git diff --check` | exit 0 |
| Archivo nuevo permitido en esta fase | Solo `docs/intelligence-dashboard/staging-discovery-phase-3-0.md` |
| Worktree IMAP | `feat/imap-recepcion-produccion`, HEAD `e7dad3acc01483036b7ed3e579d2de7e91201a94`, 19 entradas de estado; sin cambios |
| `vercel.json` | SHA-256 `cd8bcaf5a1e5fabffc3851fd42673405ca41eb3b07ebb6aada86643259d5fd20`, sin cambios |

**Validaciones locales ejecutadas en Fase 3.0:**

- `npx vitest run tests/sanitizacionIA.test.ts tests/customerExperience.test.ts tests/customerExperiencePrivacyVersioning.test.ts tests/cors.test.ts tests/vercelCspStaging.test.ts` → **5 archivos, 100/100 PASS** (incluye 6 CORS + 4 CSP).
- `npm run build` → **exit 0**.
- Generador CSP local con valor sintético `STAGING_SUPABASE_URL=https://staging-demo.example.com` hacia `/tmp/opencode/phase-3-0/vercel.staging.json` → **exit 0**; `connect-src` resultante contiene solo `https://staging-demo.example.com` y `wss://staging-demo.example.com` (más orígenes existentes no productivos), 0 coincidencias de `rpcivoqkuwwkyfmqprcz`; `vercel.json` con SHA-256 idéntico antes/después.
- `git diff --check` → **exit 0**.
- **No se re-ejecutaron** suite completa, `tsc`, `lint` ni Deno check en esta fase (no hubo cambios de código). Antecedente Fase 2.9: 645 PASS / 2 fallos preexistentes (`ticketEmailTemplates.test.ts`, `transferService.test.ts`), 128 errores TS preexistentes, 2 errores lint preexistentes en `AuditDashboard.tsx`, Deno check exit 0 en 8 módulos con `--no-config --no-lock`.

---

## 4. Identificación de staging y matriz de identificación del entorno

### 4.1 Evidencia local revisada

| Fuente | Resultado |
| --- | --- |
| Variables de entorno de la sesión (solo presencia, sin valores) | `SUPABASE_URL`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_PASSWORD`, `STAGING_SUPABASE_URL`, `STAGING_SUPABASE_PROJECT_REF`, `STAGING_PROJECT_REF`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_ANON_KEY`, `APP_ENV`, `ENVIRONMENT`, `ALLOWED_ORIGIN`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, `RESEND_API_KEY`: **todas UNSET** |
| `.env` / `.env.staging` | No existen; solo `.env.example` (plantilla, sin secretos reales; contiene valores no secretos orientados a producción, ver H-30-10) |
| `.vercel` | No existe; sin proyecto Vercel vinculado localmente |
| `supabase/.temp/` | Solo `cli-latest` (`v3.8.0`); **no** existe `linked-project.json` |
| `supabase/config.toml` | `project_id = "tu-proyecto"` (placeholder); sin `site_url`/redirects de Auth; `verify_jwt = true` para `process-customer-interaction` e `intelligence-copilot`; 29 funciones con `verify_jwt = false` (perímetro excluido) |
| Documentación | `staging-requirements.md`: todos los requisitos remotos **PENDIENTE**; «ningún proyecto staging confirmado»; `staging-readiness-audit-phase-2-7.md` y `consolidation-audit-phase-2-8.md` confirman ausencia de staging/credenciales; `staging-deployment-runbook.md` y `staging-validation-matrix.md` no ejecutados |
| Referencias a producción | `rpcivoqkuwwkyfmqprcz` aparece en `AGENTS.md`, `vercel.json`, `index.html`, documentación, tests/script CSP (como ref prohibido) y scripts auxiliares fuera del perímetro (`scripts/imap-corte-activar.sh/.mjs`, `scripts/estado-previo-r4-r5.sql`) |
| CLI instalada | `supabase` y `vercel` presentes en `~/.local/bin`; no se ejecutaron comandos remotos ni de vinculación |

### 4.2 Matriz de identificación del entorno staging

| Dato buscado | Propósito | Documentado | Valor local | Entorno al que corresponde | Confirmación requerida |
| --- | --- | --- | --- | --- | --- |
| `STAGING_PROJECT_REF` / `STAGING_SUPABASE_URL` | Identidad y URL del backend staging | Sí (requirements/runbook/matrix) | **Ausente** | Ninguno (staging no constituido) | **SÍ** — responsable debe crear/confirmar proyecto staging |
| URL frontend staging / dominio | CSP, CORS, redirects Auth | Sí (requirements/runbook) | **Ausente** | Ninguno | **SÍ** |
| Organización/región/responsable de staging | Registro de entorno y aislamiento | Sí (requirements §1) | **Ausente** | Ninguno | **SÍ** |
| Credenciales staging (token CLI, BD, `anon`, `service_role`) | Migraciones, despliegues, pruebas | Sí (requirements §2) | **Ausentes** (variables UNSET; sin `.env`) | Ninguno | **SÍ** — entregar por gestor seguro, nunca en chat/repo |
| `supabase link` / proyecto activo | Evitar operar contra producción | Regla en AGENTS/runbook | Sin `linked-project.json`; CLI sin proyecto vinculado | No aplica / sin vínculo | **SÍ** — usar siempre `--project-ref` explícito |
| `APP_ENV=staging` + `ALLOWED_ORIGIN` | CORS estricto de Edge Functions | Sí (runbook/security) | **Ausentes** | Ninguno | **SÍ** |
| Proveedor/modelo/clave IA de pruebas | Pruebas de experiencia aisladas | Sí (deployment/runbook) | **Ausentes**; `ia_experiencia_habilitado=false` en migración base | Staging futuro | **SÍ** |
| Vault staging (`resumen_itsm_base_url`, `intelligence_cron_service_key`) | Cron de experiencia y otros crons | Sí (requirements/runbook) | No verificable localmente (sin proyecto) | Staging futuro | **SÍ** |
| `pg_cron`/`pg_net`/`vault` | Programación y HTTP desde BD | Sí (requirements §6) | No verificable sin conexión | Staging futuro | **SÍ** |
| Datos/usuarios sintéticos | Matriz JWT/RLS y privacidad | Sí (requirements §7, matrix) | No existen fixtures remotos; SQL de escenarios locales en repo | Staging futuro | **SÍ** |
| Respaldo de staging | Rollback antes de migrar | Sí (requirements §4) | **No existe evidencia; BACKUP NO CONFIRMADO** | Ninguno | **SÍ** |

**Conclusión de Fase B:** no se identificó ningún proyecto staging existente; solo se identificó producción (`rpcivoqkuwwkyfmqprcz`), expresamente prohibida. No se asumió que un project-ref encontrado en documentación o scripts sea staging.

---

## 5. Matriz de variables

> No se imprimieron valores de credenciales ni contenidos de `.env`. «Valor local» indica solo presencia/ausencia o placeholder documentado.

| Variable | Propósito | Documentada | Valor local | Entorno al que corresponde | Confirmación del usuario |
| --- | --- | --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | URL backend para cliente frontend | Sí (`.env.example`, Vite config, runbook) | Ausente en sesión; placeholder `https://TU_PROYECTO.supabase.co` en `.env.example` | Frontend staging | **SÍ** |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Clave pública/anon del frontend | Sí (`.env.example`) | Ausente; placeholder `TU_ANON_KEY_PUBLICABLE` | Frontend staging | **SÍ** |
| `VITE_SUPABASE_ANON_KEY` | Usada por `FacturaDetail.tsx` y `NewsletterFeedback.tsx` | Parcial (no está en `.env.example` ni en `vite-env.d.ts`) | Ausente | Frontend staging (inconsistencia documental) | **SÍ** — unificar con `VITE_SUPABASE_PUBLISHABLE_KEY` o documentar (fuera de esta fase) |
| `VITE_ADMIN_EMAILS` | Correos con permisos UI de administración local | Sí (`.env.example`) | Ausente; placeholder `admin@ejemplo.com` en `.env.example`; fallback `admin@ejemplo.com,supervisor@ejemplo.com` en código | Frontend staging (usar correos sintéticos) | **SÍ** |
| `VITE_CLOUDINARY_ENABLED`, `VITE_CLOUDINARY_CLOUD_NAME` | Adjuntos opcionales Cloudinary | Sí (`.env.example`) | Ausentes; plantilla `false`/vacío | Frontend staging (desactivar salvo prueba aislada) | **SÍ** (decisión de alcance) |
| `VITE_USERBACK_TOKEN`, `VITE_OTEL_*` | Widget de feedback y telemetría del navegador | Sí (`.env.example`) | Ausentes; plantilla deshabilitada/valores de ejemplo | Frontend staging | **SÍ** |
| `SUPABASE_URL` | Backend Supabase para Edge Functions | Sí (`.env.example`, runbook) | Ausente en sesión | Runtime Edge staging | **SÍ** |
| `SUPABASE_ANON_KEY` | Cliente Auth/RLS en `intelligence-copilot` y `edge-auth` | Sí (runbook/security) | Ausente | Runtime Edge staging | **SÍ** |
| `SUPABASE_SERVICE_ROLE_KEY` | Cliente admin backend en ambas Edge Functions y telemetría | Sí (`.env.example`, runbook) | Ausente | Runtime Edge staging (secreto) | **SÍ** |
| `SUPABASE_ACCESS_TOKEN` | Token CLI para migraciones/despliegues | Sí (requirements §2) | Ausente | Ejecución CLI staging (secreto) | **SÍ** |
| `STAGING_SUPABASE_URL` | Entrada del generador CSP staging | Sí (script/runbook) | Ausente; script la exige | Configuración local de build staging | **SÍ** |
| `STAGING_PROJECT_REF` / `STAGING_SUPABASE_PROJECT_REF` | Guarda anti-producción y `--project-ref` | Sí (requirements/runbook) | Ausente | Ejecución staging | **SÍ** |
| `APP_ENV` / `ENVIRONMENT` / `SUPABASE_ENV` | Activa CORS estricto en `staging`/`stage` | Sí (cors.ts/runbook) | Ausentes | Runtime Edge staging (se requiere `APP_ENV=staging` o `ENVIRONMENT=staging`) | **SÍ** |
| `ALLOWED_ORIGIN` | Origen(es) exactos permitidos por CORS | Sí (cors.ts/runbook/matrix) | Ausente | Runtime Edge staging (obligatorio en staging) | **SÍ** |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY` | Claves IA de respaldo en servidor | Sí (`.env.example`, ai-proveedores) | Ausentes | Edge staging / proveedor de pruebas (secretos) | **SÍ** |
| `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `FROM_EMAIL`, `REPLY_TO_EMAIL`, `SYSTEM_EMAILS` | Correo saliente/entrante y anti-bucle | Sí (`.env.example`) | Ausentes; `.env.example` contiene valores orientados a `komanda.mx` (no secretos) | Staging: sink/desactivado; no reutilizar producción | **SÍ** |
| `PUBLIC_SITE_URL`, `APP_URL` | URLs públicas para enlaces/correos | Sí (`.env.example`) | Ausentes; `.env.example` con `https://itsm.komanda.mx` | Staging debe usar dominio staging | **SÍ** |
| `SLACK_WEBHOOK_URL`, `TELEGRAM_BOT_TOKEN`, `REGISTER_RUSTDESK_API_KEY`, `CLOUDINARY_*`, `VAPID_*` | Integraciones externas fuera de CE | Sí (`.env.example`) | Ausentes | Staging: no configurar/desactivar | **SÍ** (confirmar no uso) |
| `ia_experiencia_*` en `knowledge_config` | Proveedor/modelo/fallback/límites/estado IA | Sí (migration M1/M2, deployment) | No verificable sin BD; migración siembra `habilitado=false`, proveedor/modelo vacíos | Staging (BD) | **SÍ** — configurar explícitamente en Fase 3.1 |
| `ia_api_key_*` en `knowledge_config` | Claves IA almacenadas en BD (tipo `secreto`) | Sí (migration 20261212, ai-proveedores) | No verificable; RLS restringe lectura a admin; RPC admin enmascara últimos 4 | Staging: elegir una única fuente (BD vs Edge secrets) | **SÍ** |
| Vault `resumen_itsm_base_url`, `intelligence_cron_service_key`, `resumen_itsm_anon_key` | URL/service key/anon key para crons | Sí (migrations, runbook) | No verificable localmente | Staging: valores exclusivos de staging | **SÍ** |
| `vercel.json` CSP producción vs `scripts/vercel-csp-staging.mjs` | Encabezado CSP del frontend | Sí (security/runbook) | `vercel.json` presente (CSP producción); script local presente | Producción sin tocar; staging se genera aparte | **SÍ** — definir URL staging y configuración Vercel |

---

## 6. Arquitectura y aislamiento

| # | Control | Implementado en repo | Requiere configuración | Requiere validación posterior | Riesgo de conexión accidental a producción |
| --- | --- | --- | --- | --- | --- |
| 1 | Base de datos independiente | No es un control de código; runbook exige proyecto staging distinto de `rpcivoqkuwwkyfmqprcz` | **SÍ**: crear/confirmar proyecto staging y baseline | **SÍ**: `migration list`/dry-run y catálogo | **ALTO** mientras no exista `STAGING_PROJECT_REF`; guardas manuales `--project-ref`; no hay proyecto vinculado local |
| 2 | Auth independiente | No hay usuarios staging; UI usa Supabase Auth; `ProtectedRoute` | **SÍ**: usuarios sintéticos, `site_url`/redirects/OTP, sink | **SÍ**: JWT reales, revocación, `verify_jwt` | **ALTO**: usar Auth de producción enviaría OTP/correos reales; `supabase/config.toml` sin `site_url` y `project_id` placeholder |
| 3 | Storage independiente | CE no usa Storage; app base usa Cloudinary y buckets | **SÍ**: no configurar Cloudinary/buckets de producción | **SÍ** (solo si regresión base lo requiere) | **MEDIO**: `VITE_CLOUDINARY_*` y `CLOUDINARY_*` de producción no deben copiarse |
| 4 | Edge Functions independientes | `verify_jwt = true` para las 2 funciones CE; 49 funciones en repo (29 con `verify_jwt=false` fuera de CE) | **SÍ**: desplegar solo `process-customer-interaction` e `intelligence-copilot` en staging | **SÍ**: verificar opciones desplegadas y ausencia de excluidas | **MEDIO/ALTO**: no ejecutar `supabase functions deploy --all` ni `config push` sin revisar; no desplegar funciones excluidas |
| 5 | Variables de entorno independientes | Cliente Vite lee `import.meta.env.VITE_*`; no hay fallback a host producción en `src/` (solo placeholder `TU_PROYECTO`) | **SÍ**: build staging con variables staging | **SÍ**: inspeccionar bundle/config | **BAJO/MEDIO**: si faltan variables, el cliente apunta a placeholder, no a producción; riesgo si se copia `.env.example` (valores `itsm.komanda.mx`) |
| 6 | Secretos exclusivos de staging | `ai-proveedores` prioriza `ia_api_key_*` en BD sobre variables de entorno; `cors` sin credenciales; `telemetria` usa service_role | **SÍ**: claves/secretos staging, Vault staging, 1 fuente canónica | **SÍ**: `secrets list`/Vault por nombre y revisión de logs | **ALTO** si se importa dump de producción o se reutilizan claves; `service_role` staging no debe salir del backend |
| 7 | Dominio frontend independiente | Vite + `vercel.json`; sin `.vercel`/proyecto Vercel en repo | **SÍ**: proyecto/dominio staging (preview o host separado) | **SÍ**: URL final, Auth redirects, PWA scope | **MEDIO**: `index.html` preconnect a producción (ver H-30-05) |
| 8 | CORS restringido | `supabase/functions/_shared/cors.ts` + 6 pruebas; integrado en ambas CE | **SÍ**: `APP_ENV=staging` (o `ENVIRONMENT=staging` sin `APP_ENV`) + `ALLOWED_ORIGIN` exacto | **SÍ**: INF-11 con `OPTIONS`/`POST` desde origen permitido/ajeno; backend sin Origin | **MEDIO**: sin `APP_ENV=staging` conserva fallback histórico `*`; precedencia `APP_ENV ?? ENVIRONMENT ?? SUPABASE_ENV` (si `APP_ENV` existe con otro valor, `ENVIRONMENT=staging` no activa estricto) |
| 9 | CSP específica de staging | `scripts/vercel-csp-staging.mjs` + 4 pruebas; `vercel.json` producción intacto | **SÍ**: `STAGING_SUPABASE_URL` real y flujo de build/deploy staging | **SÍ**: encabezado CSP servido, sin host producción ni comodines | **MEDIO**: usar `vercel.json` sin generar la variante permitiría `connect-src` a producción y bloquearía staging; `index.html` preconnect queda como referencia de producción |
| 10 | Ausencia de conexión accidental a producción | Guardas en runbook (comprobación `!= rpcivo...`); `vercel-csp-staging.mjs` rechaza producción/placeholder/http; `.temp` sin proyecto vinculado; `supabase/config.toml` placeholder | **SÍ**: variables/secretos staging, separación de cuentas/proyecto | **SÍ**: revisar CLI/entorno, `migration list`/dry-run, logs, `cron.job` | **ALTO**: scripts auxiliares fuera de CE (`scripts/imap-corte-activar.sh` fija `PROJECT_REF="rpcivoqkuwwkyfmqprcz"`, `.mjs` usa URL producción por defecto), `AGENTS.md` contiene comandos de producción, y migraciones base programan crons ajenos; no ejecutar esos scripts ni comandos sin revisión |

**Controles locales verificados estáticamente:** `cors.ts` nunca envía `Access-Control-Allow-Credentials`, no refleja orígenes ajenos, normaliza orígenes (HTTPS; HTTP solo loopback para desarrollo local), rechaza `*`/listas inválidas/credenciales/rutas/query/hash y en staging falla cerrado con `503` ante configuración ausente/inválida y `403` ante origen ajeno. `vercel-csp-staging.mjs` solo sustituye `connect-src` (añade `https://<host>` y `wss://<host>`), elimina el host de producción y rechaza `*`/placeholders/producción, sin mutar `vercel.json`.

---

## 7. Migraciones y base de datos

### 7.1 Estado general

- `supabase/migrations/` contiene **195 migraciones**; no hay timestamps duplicados.
- Las dos migraciones de Customer Experience son las **últimas** en orden: `20261229180000_customer_experience_intelligence.sql` y `20261229210000_customer_experience_privacy_versioning.sql`. Ninguna migración posterior a `20261229180000` modifica objetos CE.
- Existe un archivo en cuarentena fuera del directorio estándar: `supabase/migrations-extra/20261223120000_agregar_nvidia_nim.sql` (movido fuera de `supabase/migrations/` para evitar colisión de timestamp con `ticket_email_settings.sql`; añade config/keys NVIDIA y redefine `obtener_config_proveedores_ia`). **No forma parte** de las migraciones estándar ni del perímetro CE; debe permanecer excluido salvo decisión expresa. No se modificó.
- Dependencias base observadas en el historial: `tickets`, `ticket_comments`, `profiles`, `helpdesk_clients`, `contacts`, `accounts`, `branches`, `ticket_categories`, `knowledge_config`, `slow_requests`; helpers `is_admin()`, `is_technician_or_admin()`, `portal_is_support_staff()`, `portal_can_view_ticket()`; Auth (`auth.uid()`, `auth.jwt()`); `gen_random_uuid()`/`sha256()`; extensiones `pg_cron`, `pg_net`, `vector`, `pg_trgm`, `uuid-ossp`, `pgcrypto`, `btree_gist` (creadas en migraciones base) y esquema `vault` de Supabase. Las migraciones CE **no crean extensiones**; asumen el entorno Supabase/base.
- Las columnas base referenciadas (`tickets.sender_email`, `tickets.source_ref`, `tickets.contact_id`, `tickets.branch_id`, `tickets.client_id`, `tickets.created_by`, etc.) existen en el historial de migraciones base; la compatibilidad real con el esquema de staging debe confirmarse con `migration list`/dry-run y catálogo en Fase 3.1.
- Conflicto histórico relevante: las migraciones base programan varios cron jobs con `cron.schedule` (ver sección 14) y contienen múltiples integraciones (Resend/Slack/IMAP/etc.). Un staging que reproduzca todo el historial puede activar jobs y configuración no deseados si no se audita/desprograma; no hay conflicto de objetos CE con esas migraciones, pero sí riesgo operativo.

### 7.2 Matriz de migraciones CE

| Migración | Dependencias | Riesgo | Estado |
| --- | --- | --- | --- |
| `20261229180000_customer_experience_intelligence.sql` | Esquema base (`tickets`, `ticket_comments`, `profiles`, `helpdesk_clients`, `contacts`, `accounts`, `branches`, `ticket_categories`, `knowledge_config`, `slow_requests`), helpers RLS (`is_admin`, `is_technician_or_admin`, `portal_is_support_staff`, `portal_can_view_ticket`), `auth.uid()/jwt()`, `gen_random_uuid()`, `sha256()`; `pg_cron`/`pg_net`/`vault` solo en ejecución del cron (rama condicional); no instala extensiones | **MEDIO-ALTO**: crea 5 tablas, vista `security_invoker`, 13 funciones (varias `SECURITY DEFINER` con `search_path = pg_catalog, public`), 5 triggers de captura síncronos en tickets/comentarios, RLS/grants, políticas y RPCs; cualquier error de compatibilidad/base o de triggers puede afectar alta/edición de tickets/comentarios; el backfill/cron depende de Vault/extensiones | **VERIFICADO LOCALMENTE (estático y antecedentes PG16 Fases 2.5/2.6); NO VERIFICADO EN STAGING; no aplicada** |
| `20261229210000_customer_experience_privacy_versioning.sql` | Requiere la migración `20261229180000` aplicada y sus funciones/objetos; `knowledge_config` existente; `NOTIFY pgrst`; helpers `is_admin()`/`auth.uid()` | **MEDIO**: añade columnas `sanitizer_version` con default `'1.0'`, elimina y recrea la restricción única de `customer_sentiment_analyses` (`DROP/ADD CONSTRAINT` con bloqueo fuerte y validación de índice), reemplaza `registrar_customer_interaction`, `completar_customer_interaction_job` y `encolar_interacciones_historicas`, crea `obsoletas` y `reprocesar_customer_experience`; requiere orden de despliegue de Edge Functions/pausa de IA (H-23-01) y ventana controlada (H-23-07). Conserva H-25-01/H-25-02 (idempotencia de alertas y `registrar_customer_interaction` solo owner `postgres`, sin `EXECUTE` para `PUBLIC`/`anon`/`authenticated`/`service_role`) | **VERIFICADO LOCALMENTE (estático + PostgreSQL 16 local efímero en Fases 2.5/2.6); NO VERIFICADO EN STAGING; no aplicada** |

### 7.3 Resumen de objetos y seguridad SQL (verificación estática)

- **Tablas nuevas:** `customer_interactions`, `customer_sentiment_analyses`, `customer_interaction_jobs`, `customer_experience_alerts`, `customer_experience_alert_events`; vista `v_customer_experience_interactions` con `WITH (security_invoker = true)`.
- **RLS:** habilitada en las 5 tablas; `SELECT` solo para `authenticated` con `portal_is_support_staff()`; `UPDATE` de alertas solo para `admin/owner/tecnico` (`is_technician_or_admin()`) y solo columnas de seguimiento (`status`, `assigned_to`, `acknowledged_by`, `acknowledged_at`, `resolved_at`); `INSERT/DELETE` no concedidos a `authenticated`; `service_role` con DML backend; `anon` revocado.
- **Funciones `SECURITY DEFINER`:** todas las revisadas en M1/M2 declaran `SET search_path = pg_catalog, public`; las internas (`normalizar_texto_interaccion`, `hash_contenido_interaccion`, `extraer_email_*`, `clasificar_*`, `registrar_customer_interaction`, `trg_*`, `reclamar/liberar/fallar/completar`, etc.) tienen `EXECUTE` revocado de `PUBLIC`, `anon`, `authenticated` (y `registrar_customer_interaction` también de `service_role` por ausencia de grant y reafirmación H-25-02). RPCs de métricas/timeline/backfill/activación tienen checks internos `is_admin()`/`portal_is_support_staff()` y grants acotados.
- **Triggers:** captura AFTER INSERT/UPDATE/DELETE en `ticket_comments` y AFTER INSERT/UPDATE(description) en `tickets`; auditoría de alertas en `customer_experience_alerts`; `updated_at` en tablas CE. La captura ocurre en la transacción de negocio (síncrona) aunque no debe bloquear en condiciones normales; validar regresión y locks en staging.
- **PostgREST:** ambas migraciones terminan con `NOTIFY pgrst, 'reload schema'` (debe verificarse recarga real tras aplicar).
- **Cron/Vault/extensiones:** `configurar_procesamiento_experiencia` usa `pg_extension` (pg_cron/pg_net), `cron.schedule`/`unschedule`, `net.http_post` y `vault.decrypted_secrets` (`resumen_itsm_base_url`, `intelligence_cron_service_key`); no crea cron al migrar (`ia_experiencia_habilitado=false`); si faltan secretos/extensiones devuelve motivo o el job hace `RAISE NOTICE`. `pg_cron`/`pg_net`/`vault` deben verificarse en staging (INF-02) o documentar bloqueo y plan B manual.
- **Compatibilidad con tablas existentes:** M1/M2 no modifican las tablas operativas; M2 amplía columna `sanitizer_version` y restricción única en tabla CE. El contenido original no se duplica en `customer_interactions` (solo referencia/hash/metadatos).

---

## 8. Backup y restauración

**Estado explícito:**

> **BACKUP NO CONFIRMADO. RESTAURACIÓN NO PROBADA.**

No existe un proyecto staging confirmado ni evidencia local de respaldo/restauración; no se generó ni descargó ningún respaldo remoto y no se importaron datos de producción. No se puede comprobar localmente la existencia de un backup de staging; solo se puede preparar y verificar el procedimiento cuando exista el entorno.

**Tipo de respaldo recomendado:**

1. Snapshot administrado de staging y/o PITR si el plan lo ofrece, tomado inmediatamente antes de cualquier cambio.
2. Respaldo lógico adicional con `pg_dump` (formato custom/directorio) de staging (esquema + datos + objetos/grants), excluyendo datos personales reales (staging debe tener solo sintéticos).
3. Respaldo de componentes no cubiertos solo por `pg_dump`: configuración de Auth/redirects/plantillas, usuarios Auth y perfiles sintéticos, metadatos/objetos Storage si aplica, definiciones de Edge Functions y nombres de secretos (valores en gestor seguro, nunca en el repositorio), configuración de Vercel/dominio staging y configuración de `knowledge_config`/Vault de staging (valores secretos fuera de git).

**Componentes a respaldar:** base de datos de staging (tablas base + CE, funciones, triggers, políticas RLS, privilegios, extensiones, `supabase_migrations.schema_migrations`), Auth/usuarios y perfiles sintéticos, Storage si se usa en regresión, configuración de Edge Functions/secretos (por nombre/gestor), Vault de staging (valores en almacén seguro), configuración de correo/sink y frontend/Vercel staging.

**Procedimiento de restauración (a ejecutar solo con autorización en Fase 3.1):** verificar checksum/tamaño; restaurar en una instancia PostgreSQL/Supabase desechable (contenedor local o proyecto staging temporal) **nunca** con `supabase db reset` sobre staging/producción; verificar arranque sin errores, `schema_migrations`, catálogo de tablas/funciones/triggers/RLS/extensiones, conteos de referencia y `pg_cron`/`vault` si aplica; documentar diferencias. **Validación posterior:** comparar esquema y versiones aplicadas, probar al menos una consulta/RPC representativa y confirmar que `IA=false` y cron no deseado ausente tras la restauración. Conservar respaldo hasta el cierre de staging.

**Estrategia de datos sintéticos:** usar exclusivamente fixtures ficticios generados para staging (ver sección 13 y `staging-requirements.md` §7), con dominios `example.invalid`/buzones controlados; prohibido copiar clientes, contactos, correos, teléfonos, contenidos, usuarios o backups de producción sin un proceso de anonimización aprobado; limpiar o restaurar el respaldo al terminar.

---

## 9. Configuración IA (Customer Experience Intelligence)

**Hallazgos de configuración verificados:**

- La migración base siembra `ia_experiencia_habilitado = 'false'`; sin activación explícita no se programa cron ni se llama al proveedor.
- `ia_experiencia_proveedor` y `ia_experiencia_modelo_*` nacen vacíos; si el proveedor está vacío o inválido se hereda el proveedor/modelo del asistente. El default OpenRouter del adaptador es `tencent/hy3:free`; `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` aparece en clasificación operativa (`classify-ticket`/`receive-ticket-email`), **no** es el default de experiencia.
- Límites y parámetros de experiencia: default de temperatura 0.1 (rango 0–2), max_tokens 1200 (rango 256–8000), timeout 30 s (rango 5–120 s en configuración de experiencia; 45 s en copiloto); fallback solo si `ia_experiencia_fallback_proveedor` es válido y no hereda fallback del asistente.
- Claves: `ia_api_key_<proveedor>` en `knowledge_config` (tipo `secreto`, RLS restringe lectura a admin; RPC devuelve solo configurada/últimos 4) tiene prioridad sobre `OPENAI_API_KEY`/`ANTHROPIC_API_KEY`/`OPENROUTER_API_KEY` del entorno. El adaptador soporta OpenAI, Anthropic y OpenRouter (URL base validada HTTPS o loopback local).
- Sanitización antes de enviar: `sanitizarTextoParaIA` (fail-closed, versión `2.0`, marcadores `[NOMBRE]`, `[CORREO]`, `[TELEFONO]`, `[DIRECCION]`, `[IDENTIFICADOR]`, `[DATO_SENSIBLE]`; límite 12 000 chars en análisis, 2 000 en pregunta del copiloto); salida validada con Zod/reglas semánticas y re-sanitizada antes de persistir; errores redactados con `sanitizarErrorParaRegistro` (nunca claves ni contenido original); `llamadaChatIA` reintenta una vez ante 429/5xx/red con espera (3 s para 429, 1 s otros), timeout por intento, y no registra payloads; el procesador aplica fallback explícito y el job persiste error/backoff/dead-letter vía SQL. No se hicieron llamadas a proveedores ni se usaron claves.
- No se asume disponibilidad actual de `tencent/hy3:free` ni de `nvidia/...`; debe elegirse y verificarse un modelo de pruebas con cuenta aislada y cuota.

### Matriz de configuración pendiente

| Elemento | Estado | Acción requerida |
| --- | --- | --- |
| `ia_experiencia_habilitado` | **PENDIENTE DE CONFIRMACIÓN** — default `false` en migración; no existe BD staging | Mantener `false` durante migración/despliegue; activar solo con autorización y tras validar secretos/config (Fase 3.1 paso 13) |
| `ia_experiencia_proveedor` / `ia_experiencia_modelo_<proveedor>` | **PENDIENTE DE CONFIRMACIÓN** — vacíos por defecto; herencia del asistente/default OpenRouter `tencent/hy3:free` | Fijar explícitamente proveedor y modelo de pruebas en `knowledge_config` de staging (no confundir con `nvidia/nemotron...` de clasificación) |
| Fallback (`ia_experiencia_fallback_proveedor` y modelos) | **PENDIENTE** — vacío = sin fallback | Decidir si se prueba fallback; si aplica, proveedor/modelo/clave de pruebas y validar fallo controlado |
| Límites (`temperatura`, `max_tokens`, `timeout_ms`) | **DOCUMENTADO / default** | Confirmar valores de staging dentro de rangos y presupuesto |
| Clave IA (`ia_api_key_*` vs Edge secrets `OPENAI/ANTHROPIC/OPENROUTER_API_KEY`) | **PENDIENTE** — sin claves locales; RLS de `knowledge_config` restringe `ia_api_key_*` a admin | Elegir una sola fuente canónica en staging, con clave de cuenta de pruebas, cuota/límite de gasto y retención/DPA revisados; nunca claves de producción |
| Compatibilidad OpenAI / Anthropic / OpenRouter | **VERIFICADO LOCALMENTE (estático/adaptador)**; no probado en red | Probar solo contra proveedor simulado o cuenta de pruebas autorizada en Fase 3.1 |
| Sanitización y redacción de errores | **VERIFICADO LOCALMENTE** (pruebas unitarias y 100/100 focalizadas) | Revalidar payload real en staging con proveedor simulado/pruebas (PRIV-01..12) |
| Reintentos / fallback / dead-letter | **VERIFICADO LOCALMENTE (código/SQL) / NO VERIFICADO EN STAGING** | Probar error, timeout, cuota y respuesta inválida en staging (FUN-07) |
| Desactivación por defecto y sin cron automático | **VERIFICADO LOCALMENTE (migración)** | Verificar tras migración que `ia_experiencia_habilitado=false` y que no existe job `process-customer-interaction` en `cron.job` |
| Clasificación operativa vs experiencia | **VERIFICADO LOCALMENTE (código)** — `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` es de `classify-ticket`/`receive-ticket-email`; no se tocó | No desplegar ni modificar servicios de clasificación por esta iniciativa |

---

## 10. Edge Functions y seguridad (validación estática)

**Alcance:** `process-customer-interaction`, `intelligence-copilot` y módulos `_shared/{edge-auth,cors,sanitizacion-ia,customer-experience,telemetria,ai-proveedores}.ts`.

| Aspecto | `process-customer-interaction` | `intelligence-copilot` |
| --- | --- | --- |
| Autenticación JWT | `verify_jwt = true` en `supabase/config.toml`; `autorizarLlamada`; solo `service_role`; usuario autenticado recibe 403; anon 401 | `verify_jwt = true`; `autorizarLlamada` valida `getUser()` para `authenticated`; anon/service_role rechazados |
| Roles/permisos | Solo backend/cron (`service_role`); no hay rol de usuario permitido | Staff `admin/owner/tecnico/auditor` verificado en `profiles`; `read_only`/portal 403; `service_role` 403 |
| RLS/aislamiento de datos | Usa cliente admin (`service_role`) solo para cola/contenido/config; escribe por RPC `completar_customer_interaction_job` | Consultas de métricas/alertas con JWT del usuario (RLS activa) mediante RPCs `customer_experience_*`; perfil/config con admin solo para autorización/config |
| CORS / `ALLOWED_ORIGIN` | `evaluarCors(req)` antes de OPTIONS/método/handler; cabeceras en todas las respuestas | Igual |
| Manejo de errores | 400/401/403/405/500/503 controlados; mensaje genérico; errores registrados con `sanitizarErrorParaRegistro`; wrapper `manejarProcesadorSeguro` evita mensaje crudo al wrapper de telemetría | 400/401/403/422/500/502 controlados; igual sanitización y wrapper seguro |
| Sanitización | `prepararAnalisisComunicacion` antes de cualquier llamada; fallo → `ErrorExclusionPrivacidad`, no llama proveedor; salida validada/re-sanitizada; `last_error` solo código técnico | `construirContextoCopilot` + `construirMensajeUsuarioCopiloto` fail-closed → 422; evidencia para UI separada y no enviada al LLM; **observación residual:** la respuesta final del modelo no se re-sanitiza antes de devolverla (contexto/pregunta sí) |
| Credenciales en código | Sin claves; lee `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` del entorno; API keys desde config/entorno; nunca las devuelve ni registra | Sin claves; `SUPABASE_URL`/`SUPABASE_ANON_KEY`/`SUPABASE_SERVICE_ROLE_KEY` del entorno; nunca las devuelve |
| Límites de entrada | `batch_size` acotado 1–20; contenido máx. 12 000 chars; timeout 30 s configurable; Zod + reglas semánticas; `evidence` ≤5 extractos ≤400 chars; `topics` ≤8 | Pregunta máx. 2 000 chars; rango de fechas máx. 366 días; `from <= to`; filtros validados por whitelist; límites 15/45 elementos; timeout 45 s; `max_tokens` 1200 |
| Reintentos | `llamadaChatIA`: 2 intentos ante 429/5xx/red; fallback explícito si configurado; cola SQL con backoff/max_attempts 4/dead-letter/lock 15 min | Reintento único del adaptador ante 429/5xx/red; error → 502 controlado |
| Procesamiento asíncrono | Cola `customer_interaction_jobs`, claim atómico `SKIP LOCKED`, `reclamar/liberar/fallar/completar`; triggers solo encolan; IA off → interacción `skipped` sin job | Sin escrituras; consulta determinista síncrona |

### Comportamiento CORS de ambas funciones según configuración

| Configuración | Resultado esperado (verificado en `cors.ts` y pruebas) |
| --- | --- |
| `APP_ENV=staging` + `ALLOWED_ORIGIN` exacto único | Preflight `204`, `Access-Control-Allow-Origin` exacto + `Vary: Origin`; `POST` permitido; sin `Allow-Credentials` |
| `APP_ENV=staging` + `ALLOWED_ORIGIN` lista separada por comas | Cada origen exacto permitido; origen ajeno `403` sin `Access-Control-Allow-Origin`; sin comodines |
| `ENVIRONMENT=staging` (sin `APP_ENV`) | Activa modo estricto igual que `APP_ENV=staging` (resolución `APP_ENV ?? ENVIRONMENT ?? SUPABASE_ENV`) |
| `APP_ENV=staging` y `ALLOWED_ORIGIN` ausente/vacío | **Fail-closed `503`** sin `Access-Control-Allow-Origin`; se registra motivo de configuración (sin secretos) |
| `APP_ENV=staging` y `ALLOWED_ORIGIN=*` (o lista con `*`) | **Fail-closed `503`** sin `Access-Control-Allow-Origin` |
| `APP_ENV=staging` y origen inválido (http remoto, ruta, query, credenciales) | **Fail-closed `503`** por configuración inválida |
| `APP_ENV=staging` + origen permitido, `POST` con `Origin` ajeno | `403` sin `Access-Control-Allow-Origin` |
| `APP_ENV=staging` + origen permitido, petición backend sin `Origin` | No bloqueada por CORS; si el origen configurado es único, devuelve ese origen; sin `Allow-Credentials` |
| `APP_ENV` ausente (producción/local) + `ALLOWED_ORIGIN` ausente | Comportamiento histórico: `Access-Control-Allow-Origin: *` (sin `Allow-Credentials`) |
| `APP_ENV` ausente + `ALLOWED_ORIGIN` con origen único/múltiple válido | Solo orígenes configurados reciben ACAO; orígenes ajenos sin ACAO; sin `Allow-Credentials` |
| `APP_ENV=staging` y `ALLOWED_ORIGIN` con una parte inválida | `503` (configuración inválida) |
| **Observación de implementación** | Si `APP_ENV` está definido con un valor distinto de `staging`/`stage` y `ENVIRONMENT=staging`, la precedencia `APP_ENV ?? ENVIRONMENT ?? SUPABASE_ENV` no activa el modo estricto; en staging definir `APP_ENV=staging` explícitamente y no otro `APP_ENV` (ver H-30-04) |

**Nota:** CORS no es autenticación; las funciones siguen exigiendo JWT/rol. No se realizaron llamadas HTTP remotas ni despliegues; validación estática local y pruebas unitarias.

---

## 11. Frontend y Vercel

- **Build independiente:** Vite (`vp build`), configuración en `vite.config.ts`; no hay `.env`/`.env.staging`; no hay `.vercel` ni proyecto Vercel vinculado en el repo. `vercel.json` contiene rewrites y cabeceras de producción. Se requiere un build staging con variables `VITE_*` de staging y un proyecto/dominio Vercel de staging separado (o preview autorizado) sin modificar el proyecto productivo.
- **Variables Vite:** `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` son las claves de conexión del cliente `src/integrations/supabase/client.ts`; si faltan, el cliente usa placeholders `https://TU_PROYECTO.supabase.co`/`TU_ANON_KEY_PUBLICABLE` (no apunta a producción, pero el build no funcionaría). `VITE_ADMIN_EMAILS` tiene fallback local; `VITE_SUPABASE_ANON_KEY` se usa en dos páginas legadas (`FacturaDetail.tsx`, `NewsletterFeedback.tsx`) pero no está documentada en `.env.example` ni en `vite-env.d.ts` (inconsistencia a corregir/documentar en fase autorizada).
- **CSP / `connect-src` / WebSocket:** `vercel.json` fija `connect-src`/`wss://` al host de producción `rpcivoqkuwwkyfmqprcz.supabase.co` (más otros orígenes). `scripts/vercel-csp-staging.mjs` valida `STAGING_SUPABASE_URL` HTTPS sin producción/placeholders y genera una copia con `https://<staging>` y `wss://<staging>` en `connect-src`; no muta `vercel.json`. Prueba local con URL sintética OK (0 referencias a producción en el archivo generado). `vercel.json` no se modificó. **Pendiente:** URL/dominio real de staging, generación en el flujo de build/deploy staging y verificación del encabezado CSP realmente servido.
- **CORS:** el origen exacto del frontend staging debe coincidir con `ALLOWED_ORIGIN` de las Edge Functions; `ALLOWED_ORIGIN` no se deduce del dominio automáticamente.
- **Cookies/sesiones:** el cliente Supabase usa `localStorage` con `persistSession: true` y `autoRefreshToken: true`; no usa cookies para la sesión y CORS no envía `Allow-Credentials`. El origen distinto de staging aísla `localStorage` del de producción; aun así, pruebas manuales deben usar perfil/navegador separado y no reutilizar sesión/tokens de producción.
- **Protección de rutas:** `/` está bajo `ProtectedRoute` (autenticación); `IntelligenceDashboardHome` se muestra solo si `canViewIntelligence` (`admin`/`owner`/`tecnico`/`auditor`) y el módulo helpdesk está habilitado; `TicketDetail` condiciona el timeline por `canViewIntelligence`. Es control de UI; la autorización real es RLS/grants y el rol verificado en el servidor (probar por rol en staging).
- **Ausencia de fallback a producción:** en `src/` no hay host de producción hardcodeado (solo placeholders); el riesgo está en `vercel.json` (CSP producción), `index.html` (`<link rel="preconnect" href="https://rpcivoqkuwwkyfmqprcz.supabase.co" />` que se incluiría en el build staging; ver H-30-05), `.env.example` (valores `itsm.komanda.mx`/`komanda.mx` no secretos) y `AGENTS.md`/scripts auxiliares.

---

## 12. Auth, roles y datos sintéticos

### 12.1 Matriz de usuarios de prueba (diseño; no crear usuarios remotos)

| Perfil / rol | Acceso esperado | Operaciones permitidas | Operaciones denegadas | Datos visibles | Pruebas necesarias |
| --- | --- | --- | --- | --- | --- |
| `anon` (sin sesión, anon key) | Sin acceso a inteligencia | Ninguna sobre tablas/vistas/RPCs; Edge Functions rechazan | `SELECT` 5 tablas CE, RPCs métricas/timeline, `intelligence-copilot` 401/403, `process-customer-interaction` 401 | Ninguno | SEC-01/02/17, INF-11 |
| `authenticated` (sin rol staff, p. ej. usuario sin perfil/rol no staff) | Sin acceso a inteligencia | Solo operaciones base de su rol; RLS CE filtra 0 filas | Tablas/vista/RPCs CE devuelven 0 filas/agregados vacíos; timeline 0; UPDATE alertas denegado; copiloto 403 | Ninguno de inteligencia | SEC-03/17/18 |
| `read_only` interno | Sin acceso a inteligencia | Operaciones de solo lectura base (`read_only`); `canViewIntelligence=false` en UI | Tablas/vistas/RPCs CE 0 filas; timeline 0; alertas UPDATE denegado; copiloto 403 | Ninguno de inteligencia | SEC-03/04, UI FUN-16 |
| `read_only` portal (correo coincidente con cliente del ticket) | Cliente portal; sin inteligencia | Acceso a sus propios tickets del Portal según `portal_can_view_ticket`; clasificación CE de su comentario solo si identidad coincide | Tablas/vistas/RPCs CE 0 filas; timeline 0; sin evidencia; sin copiloto | Solo sus tickets del Portal (no inteligencia) | SEC-05/06, portal isolation |
| `portal` (cliente autenticado con/sin coincidencia) | Cliente del Portal | Sus propios tickets/portal únicamente; trigger CE puede clasificar su interacción como customer si coincide | No ve inteligencia ni evidencia; no actualiza alertas; copiloto 403 | Solo datos de sus tickets permitidos por Portal | SEC-05/06, REG-02/03 |
| `agente` (`tecnico`) | Staff con acceso al dashboard y timeline | `SELECT` CE (RLS staff); RPCs métricas/timeline; `UPDATE` solo columnas de seguimiento de alertas; copiloto 200; procesador 403 | No `INSERT/DELETE`; no modificar columnas sensibles de alertas; RPCs administrativas/backfill `42501`; `service_role` no usado en frontend | Datos CE de la organización (staff) | SEC-07/08/09/18, FUN-11/12/16 |
| `admin` / `owner` (administrador) | Staff con acceso completo de lectura y seguimiento | Todo lo de staff; `UPDATE` columnas de seguimiento; activar/desactivar `configurar_procesamiento_experiencia`; `reprocesar_customer_experience`; `encolar_interacciones_historicas`; `knowledge_config` admin; copiloto 200 | No puede ejecutar `registrar_customer_interaction` directamente; no omitir RLS/grants; procesador sigue 403 | Datos CE de la organización; configuración de IA (secretos enmascarados) | SEC-10/11/12, FUN-02/14, cierre |
| `auditor` | Staff de solo lectura | `SELECT` CE, métricas, timeline, copiloto 200; sin edición | `UPDATE` alertas denegado; RPCs administrativas/backfill `42501`; procesador 403 | Datos CE de lectura | SEC-10, FUN-16 |
| `service_role` (backend/cron; nunca frontend) | Backend confiable | DML backend según grants; RPCs cola/métricas/backfill/reproceso/completar; `process-customer-interaction` permitido | `registrar_customer_interaction`/`clasificar_*`/helpers internos denegados (H-25-02); `intelligence-copilot` 403; no exponer en bundle/logs/respuestas | Acceso backend de staging según necesidad | SEC-13/14/19, `has_function_privilege`, revisión bundle/logs |

Notas: el sistema es mono-organización (no hay `organization_id` ni tabla de organizaciones); la RLS separa staff vs portal/read_only y rol; no debe afirmarse aislamiento multi-tenant. `portal_is_support_staff()` cubre `admin/owner/tecnico/auditor`; `is_admin()` cubre `admin/owner`; `is_technician_or_admin()` cubre `admin/owner/tecnico`. Las pruebas con JWT reales/PostgREST/Auth solo pueden ejecutarse en Fase 3.1 con staging autorizado.

### 12.2 Escenarios sintéticos (todos ficticios; no insertar en Supabase en esta fase)

| # | Escenario | Fixture sintético propuesto | Resultado esperado | Evidencia a capturar en Fase 3.1 |
| --- | --- | --- | --- | --- |
| 1 | Ticket resuelto correctamente | Ticket/descripción o comentario de cliente satisfecho con correo `@example.invalid` | Sentimiento positivo/neutral resuelto; sin alerta de frustración; cobertura actualizada | Fila de interacción/análisis, alertas (ninguna fuerte), payload simulado |
| 2 | Cliente frustrado | Mensaje de reclamo por demora con nombre/teléfono ficticios | Sentimiento negativo, frustración alta, posible alerta `high_frustration`/`negative_sentiment` con evidencia sanitizada | Análisis, alerta/evento, payload con marcadores |
| 3 | Cliente solicita seguimiento | «Por favor den seguimiento a mi solicitud; sigo esperando» | Clasificación de seguimiento/riesgo según reglas; sin inventar solución confirmada | Análisis y alerta si aplica |
| 4 | Conversación con información personal | Nombre, correo, teléfono, dirección y CURP ficticios | Marcadores `[NOMBRE]`/`[CORREO]`/`[TELEFONO]`/`[DIRECCION]`/`[IDENTIFICADOR]`; sin PII original en payload/logs | Payload del proveedor simulado y log sanitizado |
| 5 | Conversación con datos financieros | Tarjeta/CLABE/RFC ficticios de prueba | Marcadores `[IDENTIFICADOR]`/`[DATO_SENSIBLE]`; sin datos originales | Payload/salida sanitizada |
| 6 | Información sensible ofuscada | Token/credencial escrita con separaciones o caracteres invisibles (`sk-ejemplo...` ficticio) | Detección/marcador o exclusión fail-closed con código técnico; nunca envío crudo | Payload o `last_error` técnico `excluido_por_privacidad:<codigo>` |
| 7 | Comentario interno | `ticket_comments.is_internal=true` con texto sintético | `speaker_role='internal'`, `processing_status='skipped'`, sin job, sin llamada IA | Filas de interacción/job |
| 8 | Interacción sin información suficiente | Texto corto/ambiguo («ok», «gracias») | `undetermined`/`insufficient_evidence`, sin alertas fuertes; o exclusión controlada por preparación | Análisis/estado |
| 9 | Error de proveedor IA | Proveedor simulado con 500/timeout/cuota/respuesta inválida/clave ausente | Reintento único; fallback solo si configurado; job `error`→backoff→`dead_letter`; tickets/comentarios/SLA no afectados | Logs sanitizados, estados de job, tiempos |
| 10 | Reintento de procesamiento | Reinvocar/reintentar mismo job/análisis | Sin análisis duplicado; alertas idempotentes (H-25-01); sin eventos `updated` de más; `attempts` correcto | Filas/RPC y conteo de eventos |
| 11 | Alerta actualizada | Cambio real de campos de alerta en nuevo análisis/versión | Un solo evento `updated`/`reprocesamiento_version` con trazabilidad; sin duplicados | Filas de alerta y `customer_experience_alert_events` |
| 12 | Alerta resuelta manualmente | `UPDATE` de estado a `resolved` por admin/tecnico + reproceso | Resolución humana respetada; no reabierta automáticamente; historial/eventos conservados | Filas de alerta/eventos |

---

## 13. Correo, cron e integraciones

| Integración / mecanismo | Evidencia en repo | Riesgo si no se aísla | Estrategia staging (Fase 3.1) |
| --- | --- | --- | --- |
| Correo saliente Resend | Funciones `auth-request-code`, `send-ticket-email`, `send-newsletter`, `subscription-notifications`, `send-factura-notification`, `send-audit-alert`, `send-meeting-email`, `send-quiz-invitation`, `send-weekly-summary`, `send-monthly-report`, `recovery-request`, `receive-ticket-email` usan `RESEND_API_KEY`/`FROM_EMAIL`/`REPLY_TO_EMAIL` | Envío real a clientes/usuarios reales si se configura clave/dominio productivo | No configurar `RESEND_API_KEY`/remitentes de producción; usar sink o deshabilitar; para Auth OTP usar captura/buzón controlado; no desplegar funciones de correo excluidas por este paquete (salvo lógica base necesaria aprobada) |
| Webhook Resend entrante | `receive-ticket-email` valida firma `RESEND_WEBHOOK_SECRET`; `receive-ticket-email` fuera de alcance CE | Crear tickets en staging por correos reales; o en producción si el webhook de producción apunta a staging (no hacerlo) | No conectar webhook de Resend de producción a staging; no configurar `RESEND_WEBHOOK_SECRET`/endpoint; simular entrada con payload sintético/sink solo si se autoriza |
| SMTP / plantillas Auth OTP | `supabase/config.toml` declara `[auth.email]` y `template.magic_link`; no hay SMTP configurado en repo | Envío de OTP/correos reales desde proyecto staging si se configura proveedor productivo; falta `site_url`/redirects | Configurar Auth staging con sink/SMTP de pruebas y dominios de staging; usuarios sintéticos; verificar remitentes |
| Slack (`SLACK_WEBHOOK_URL`) | `notify-ticket-slack`, `subscription-notifications`, `send-audit-alert` | Mensajes a canal productivo | No configurar webhook; no desplegar/usar funciones excluidas en staging |
| Telegram (`TELEGRAM_BOT_TOKEN`) | `telegram-asset-bot` y configuración asociada | Envío a bot/cuenta productiva | No configurar token; no desplegar función |
| Cloudinary | `_shared/cloudinary-upload.ts`, `get-cloudinary-signature`, `delete-cloudinary-asset`, `upload-ticket-attachment` (según flujo) | Subida/borrado en cuenta productiva | `VITE_CLOUDINARY_ENABLED=false`; no configurar credenciales Cloudinary |
| RustDesk (`REGISTER_RUSTDESK_API_KEY`) | `register-rustdesk` | Registro en servicio productivo | No configurar clave ni desplegar |
| Push/WebPush (`VAPID_*`) | `send-push-notification` | Notificaciones a dispositivos reales | No configurar claves VAPID en staging; no desplegar/usable |
| IMAP (`poll-imap-tickets`, `imap-connectivity-test`) | Migraciones IMAP y cron `poll-imap-tickets-every-minute`; worktree IMAP independiente | Poller contra buzón productivo y creación de tickets reales | No configurar credenciales IMAP en staging; no desplegar `poll-imap-tickets`; no ejecutar scripts IMAP; no tocar worktree IMAP |
| `pg_cron` / `pg_net` / Vault | Migraciones base programan jobs (`send-weekly-summary-monday`, `send-monthly-report-day1`, `process-scheduled-newsletters`, `process-scheduled-tickets`, `weekly-retention-cleanup`, `subscription-notifications-daily`, `daily-subscription-notifications`, `eos-sync-metricas`, `eos-send-alertas`, `evaluate-endpoint-rules-hourly`, `imap-health-alert-check`, `purge-imap-operational-logs-daily`, además de `process-customer-interaction` solo al activar IA). Secretos Vault: `resumen_itsm_base_url`, `resumen_itsm_anon_key`, `intelligence_cron_service_key`, etc. | Jobs ajenos ejecutándose en staging, intentos de red a destinos productivos si Vault contiene valores productivos, consumo de cuota | Baseline/limpieza de staging; auditar `cron.job`; desprogramar jobs no-CE; no copiar secretos Vault de producción; **no** crear `process-customer-interaction` hasta paso autorizado; vigilar que `resumen_itsm_base_url` no apunte a producción |
| GoTo | No se encontró integración GoTo en código (`grep` sin coincidencias funcionales) | No aplica en staging; se menciona como posible canal futuro de llamadas según documentación | **NO APLICA / PENDIENTE** si se decide habilitar llamadas en el futuro |
| Notificaciones / procesamiento de tickets | Triggers CE en `tickets`/`ticket_comments`; flujos base de notificaciones/push/Slack | Regresión del camino crítico o envío real de notificaciones | Mantener integraciones sin credenciales de producción; probar triggers con fixtures sintéticos y sink; regresión REG-01..08 |
| Otros crons | `cron.schedule` en migraciones base y `scripts/activar-cron-imap.sql` | Ejecución no deseada en staging | No ejecutar scripts de activación; auditar `cron.job` después de migrar; desprogramar/limitar; documentar en evidencia |

**Conclusión Fase J:** no hay integraciones activas en staging porque no existe staging; todas las credenciales/integraciones de producción deben quedar ausentes de staging. La estrategia es: proyecto limpio, sin secretos de producción, sin importar datos/backups, desplegar solo las 2 Edge Functions CE, auditar/desprogramar cron ajeno y usar sink/simulación para correo/IA.

---

## 14. Riesgos y hallazgos

**Clasificación:** CRÍTICO / ALTO / MEDIO / BAJO / INFORMATIVO.
**Estado:** VERIFICADO LOCALMENTE / DOCUMENTADO / PENDIENTE DE CONFIRMACIÓN / NO VERIFICADO / NO APLICA.

| ID | Severidad | Descripción | Evidencia | Impacto | Acción requerida | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| **H-30-01** | **CRÍTICO** | No existe proyecto/entorno staging confirmado ni evidencia de aislamiento respecto de producción. | Variables `STAGING_*` y credenciales UNSET; sin `.env` real, `.vercel`, `supabase/.temp/linked-project.json`; `config.toml` `project_id="tu-proyecto"`; `staging-requirements.md`/auditoría 2.7 declaran staging no confirmado y 4/4 checklists PENDIENTE. | Imposible ejecutar o validar staging sin riesgo de operar contra producción o un entorno no aislado; bloquea todas las operaciones remotas. | Crear/confirmar proyecto Supabase staging independiente (organización/proyecto propios), documentar ref/URL/región/responsable y entregar credenciales por gestor seguro; validar `!= rpcivoqkuwwkyfmqprcz`. | **PENDIENTE DE CONFIRMACIÓN / NO VERIFICADO** |
| **H-30-02** | **CRÍTICO** | No hay respaldo de staging ni restauración probada. | `staging-requirements.md` §4 filas 4.1–4.7 PENDIENTE; no existe staging; no se generó/descargó backup. | Sin rollback verificable antes de migrar; incumple requisito obligatorio de entrada. | Tomar snapshot/`pg_dump` con checksum/tamaño fuera del repo; restaurar en instancia desechable y verificar esquema/migraciones/conteos; conservar hasta cierre. | **BACKUP NO CONFIRMADO / RESTAURACIÓN NO PROBADA** |
| **H-30-03** | **CRÍTICO** | Faltan credenciales dedicadas de staging y usuarios sintéticos. | Env de credenciales/usuarios UNSET; sin `.env`; `staging-requirements.md` §2/§7 PENDIENTE; no hay usuarios Auth de staging. | No puede ejecutarse CLI/migraciones/despliegues ni validarse JWT/RLS por rol; riesgo de usar credenciales productivas. | Entregar en gestor seguro token CLI, contraseña BD, `anon`/publishable, `service_role`, credenciales IA de pruebas y usuarios Auth sintéticos con perfiles por rol; confirmar ausencia de credenciales productivas en la sesión. | **PENDIENTE DE CONFIRMACIÓN** |
| **H-30-04** | **ALTO** | CORS de staging depende de configuración no presente y tiene una arista de precedencia. | `_shared/cors.ts`: `estricto` solo si `APP_ENV ?? ENVIRONMENT ?? SUPABASE_ENV` es `staging`/`stage`; sin `APP_ENV=staging` y sin `ALLOWED_ORIGIN` conserva fallback `*`; si `APP_ENV` existe con otro valor, `ENVIRONMENT=staging` no se evalúa; `ALLOWED_ORIGIN` y `APP_ENV` ausentes en sesión; pruebas 6/6 PASS. | Si staging omite `APP_ENV=staging`, el backend acepta cualquier origen (`*`); si configura `*`/vacío/inválido en estricto, devuelve 503 y bloquea frontend; confusión operativa. | En staging fijar `APP_ENV=staging` (no otro `APP_ENV`) y `ALLOWED_ORIGIN` exacto del dominio staging; probar INF-11; evaluar en fase autorizada reforzar la precedencia (p. ej. que cualquier variable staging active estricto) sin tocar producción. | **VERIFICADO LOCALMENTE (código/pruebas) / PENDIENTE DE CONFIGURACIÓN** |
| **H-30-05** | **ALTO** | CSP staging no aplicada y `index.html` contiene preconnect al backend de producción. | `vercel.json` CSP producción SHA `cd8bcaf...` intacta; `scripts/vercel-csp-staging.mjs` y pruebas 4/4 OK; prueba local sintética 0 refs producción; `index.html:13` `<link rel="preconnect" href="https://rpcivoqkuwwkyfmqprcz.supabase.co" />`; sin `.vercel`/dominio staging. | Usar `vercel.json` sin variante bloquearía staging y permitiría `connect-src` a producción; `index.html` haría preconnect/DNS al host producción desde staging (fuga de referencia y confusión); falta integración real de Vercel. | Definir URL/dominio staging y flujo de build/deploy staging; generar `vercel.json` staging con URL real fuera del repo versionado; en fase autorizada eliminar/parametrizar el preconnect de producción en `index.html`; verificar CSP servida (INF-10, sin `rpcivo...`, sin `*`). | **PARCIALMENTE MITIGADO / PENDIENTE DE CONFIGURACIÓN** |
| **H-30-06** | **ALTO** | Configuración IA de staging no definida; default de experiencia ambiguo para el operador y sin proveedor/cuota de pruebas. | `ai-proveedores.ts` `MODELO_DEFAULT.openrouter='tencent/hy3:free'`; `ia_experiencia_habilitado='false'` en M1; provider/modelo vacíos; `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` solo en clasificación operativa; sin claves/cuota locales; `deployment.md` documenta F-27-02. | Activar IA sin fijar proveedor/modelo podría usar herencia/default no autorizado o modelo sin disponibilidad; riesgo de costo o uso de clave productiva si se reutiliza configuración. | Elegir proveedor/modelo de pruebas, cuenta con límite de gasto/cuota, DPA/retención y clave exclusiva; fijar `ia_experiencia_proveedor` y `ia_experiencia_modelo_<proveedor>` en `knowledge_config` staging; mantener `habilitado=false` hasta paso 13; una sola fuente de clave (BD vs Edge secrets). | **DOCUMENTADO / PENDIENTE DE CONFIGURACIÓN** |
| **H-30-07** | **ALTO** | Riesgo de activar cron/integraciones ajenas al reproducir las 195 migraciones base, y scripts auxiliares con producción por defecto. | Migraciones base con `cron.schedule`: `weekly-retention-cleanup`, `process-scheduled-newsletters`, `process-scheduled-tickets`, `send-weekly-summary-monday`, `send-monthly-report-day1`, `subscription-notifications-daily`, `daily-subscription-notifications`, `eos-sync-metricas`, `eos-send-alertas`, `evaluate-endpoint-rules-hourly`, `imap-health-alert-check`, `purge-imap-operational-logs-daily`; `scripts/imap-corte-activar.sh:24 PROJECT_REF="rpcivoqkuwwkyfmqprcz"`, `scripts/imap-corte-activar.mjs:41` fallback URL producción; `AGENTS.md` contiene comandos a producción; 49 Edge Functions (29 `verify_jwt=false` fuera de CE). | Staging podría programar jobs ajenos, intentar HTTP a Vault/URL mal configurada o ejecutar scripts contra producción por error; contaminación de datos/notificaciones. | No importar dump de producción; definir baseline de migraciones aprobado; auditar `cron.job`/Vault/secretos tras migrar; desprogramar jobs no-CE; no desplegar funciones excluidas; no ejecutar scripts IMAP/productivos; entregar guardas/checklist al operador. | **RIESGO VERIFICADO LOCALMENTE / PENDIENTE DE VALIDACIÓN EN STAGING** |
| **H-30-08** | **ALTO** | Documentación de entrada desactualizada respecto del commit consolidado `d90f011`. | `staging-requirements.md` línea 6 cita `HEAD base 304dff1` y cambios locales pendientes de commit; `staging-deployment-runbook.md` línea 3 cita `304dff1`; `staging-validation-matrix.md` cita `HEAD 304dff1 + cambios locales`; tras Fase 2.9 el HEAD es `d90f011` con los 34 archivos. | Un operador podría desplegar desde un commit incorrecto (`304dff1` sin correcciones H-23/H-25) o dudar del paquete aprobado; contradice la trazabilidad del commit consolidado. | En Fase 3.1 (con autorización) actualizar referencias de commit en requirements/runbook/matrix a `d90f011` y retirar la condición de «cambios locales pendientes»; usar `d90f011` como base verificada. No modificar en Fase 3.0. | **VERIFICADO LOCALMENTE / PENDIENTE DE ACTUALIZACIÓN DOCUMENTAL** |
| **H-30-09** | **ALTO** | Configuración de Auth/OTP, dominio frontend y variables `VITE_*` de staging ausente. | `supabase/config.toml`: `project_id="tu-proyecto"`, sin `site_url`/redirects, plantilla magic link; sin `.env`/`.env.staging`; `src/integrations/supabase/client.ts` fallback a placeholder; `VITE_SUPABASE_ANON_KEY` usada en 2 páginas no documentada; `staging-requirements.md` §1/§3/§7 PENDIENTE. | Login/OTP/redirects no funcionarán o podrían enviar correos reales si se configura mal; build staging no conecta si faltan variables; pruebas UI/roles bloqueadas. | Configurar Auth staging (site_url/redirects/OTP/email sink), crear usuarios sintéticos, definir build staging con `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY`/`VITE_ADMIN_EMAILS` de staging y dominio staging; validar login sin correos reales. | **PENDIENTE DE CONFIGURACIÓN / NO VERIFICADO** |
| **H-30-10** | **MEDIO** | `.env.example` contiene valores no secretos orientados a producción que staging no debe heredar, e inconsistencia de variable pública. | `.env.example`: `FROM_EMAIL=soporte@komanda.mx`, `REPLY_TO_EMAIL=soporte@inbound.komanda.mx`, `SYSTEM_EMAILS=...komanda.mx`, `PUBLIC_SITE_URL/APP_URL=https://itsm.komanda.mx`; `VITE_SUPABASE_ANON_KEY` en `FacturaDetail.tsx`/`NewsletterFeedback.tsx` ausente de `.env.example`/`vite-env.d.ts`. | Si se copia plantilla a staging, enlaces/remitentes apuntan a producción o correos reales; inconsistencia puede romper funciones legadas; riesgo de envío accidental. | No copiar `.env.example` sin sustituir todos los valores; definir `.env.staging` fuera del repo con valores sintéticos/dominio staging; documentar/unificar variable pública en fase autorizada; deshabilitar Resend/URLs productivas en staging. | **VERIFICADO LOCALMENTE / OBSERVACIÓN** |
| **H-30-11** | **MEDIO** | Prioridad de claves IA en BD sobre entorno y posible arrastre si staging se crea desde dump. | `resolverApiKey`: `ia_api_key_*` en `knowledge_config` tiene prioridad sobre `OPENAI_API_KEY`/etc.; RLS `knowledge_config` (migración 20261212) restringe `ia_api_key_*`/tipo `secreto` a admin; M1/M2 no insertan claves (vacías). | Si staging importara configuración/dump de producción, heredaría claves productivas y las usaría; confusión si se configuran ambas fuentes. | Proyecto staging limpio (no importar dump); elegir una única fuente canónica de claves en staging (Edge secrets o `knowledge_config`), documentarla y verificar por nombre sin imprimir valores; no copiar claves productivas. | **VERIFICADO LOCALMENTE (código/RLS) / PENDIENTE DECISIÓN** |
| **H-30-12** | **MEDIO** | Sanitización heurística no es anonimización completa y la respuesta final del copiloto no se re-sanitiza. | `sanitizacion-ia.ts` v2.0 documenta límites; `security-and-privacy.md` reconoce falsos negativos; `intelligence-copilot` devuelve `resultado.contenido.trim()` sin filtro posterior (pregunta/contexto sí sanitizados); pruebas focales 100/100 PASS. | Posible PII residual en casos desconocidos o en texto de salida del LLM; riesgo de privacidad residual antes de producción. | Ejecutar PRIV-01..12 y PRIV-07 con payload simulado en staging; documentar aceptación de riesgo o capa posterior antes de producción; no habilitar IA en staging sin estas pruebas. | **RIESGO RESIDUAL DOCUMENTADO / PENDIENTE VALIDACIÓN STAGING** |
| **H-30-13** | **MEDIO** | Triggers síncronos de captura y bloqueo de migración `DROP/ADD CONSTRAINT`. | M1 crea triggers AFTER en `tickets`/`ticket_comments`; M2 hace `DROP/ADD CONSTRAINT` sobre `customer_sentiment_analyses`; antecedente Fase 2.7: ~3.59 s con 3 000 filas y lector de 4 s en local; `staging-deployment-runbook.md` paso 4 exige ventana controlada y `lock_timeout`. | La captura puede añadir latencia/errores al alta/edición de tickets/comentarios; la migración puede bloquear la tabla durante la restricción; no validado en staging. | Medir en staging con volumen sintético representativo (PERF-01), fijar `lock_timeout`/ventana, monitorear locks y ejecutar REG-01..04; si hay regresión, detener y aplicar rollback del runbook. | **VERIFICADO LOCALMENTE (estático/antecedente) / PENDIENTE VALIDACIÓN STAGING** |
| **H-30-14** | **MEDIO** | `supabase/config.toml` contiene 29 funciones con `verify_jwt=false` fuera de CE y `project_id` placeholder; riesgo de `config push`/despliegue masivo. | `config.toml`: 49 secciones de funciones aprox.; `verify_jwt=false` en 29 (IA excluida, correos, etc.); `verify_jwt=true` solo verificable para las 2 CE; sin `site_url`. | Un `supabase config push` o despliegue masivo en staging podría dejar endpoints sin JWT o tocar configuración no revisada; confusión de proyecto si se omite `--project-ref`. | En staging usar comandos con `--project-ref "$STAGING_PROJECT_REF"` explícito, desplegar solo las 2 funciones CE, revisar diff de `config` antes de cualquier `config push` y no copiar configuración de funciones excluidas; validar `verify_jwt` tras desplegar. | **VERIFICADO LOCALMENTE / PENDIENTE VALIDACIÓN STAGING** |
| **H-30-15** | **BAJO** | Archivo en cuarentena `supabase/migrations-extra/20261223120000_agregar_nvidia_nim.sql`. | Archivo fuera de `supabase/migrations/` por colisión de timestamp documentada en `docs/incidente-recuperacion-worktree-h01.md`/`docs/plan-recuperacion-p08.md`; añade config NVIDIA y redefine `obtener_config_proveedores_ia`. | Si se aplica por error o se mezcla en baseline de staging, añade claves/valores no previstos fuera del perímetro CE. | Mantener fuera de `supabase/migrations/`; no aplicar en staging salvo decisión expresa y fuera de esta iniciativa; documentar en baseline aprobado. | **VERIFICADO LOCALMENTE / EXCLUIDO** |
| **H-30-16** | **INFORMATIVO** | Evidencia local de validaciones y límites del alcance. | Fase 3.0: focalizadas 100/100 PASS, build exit 0, `git diff --check` OK, prueba CSP sintética OK; no se ejecutaron suite completa/tsc/lint/Deno en 3.0 (antecedente 2.9: 645/2 preexistentes, 128 TS, 2 lint preexistentes, Deno exit 0). | No hay defectos nuevos conocidos de código; la ausencia de validación remota es por diseño read-only. | Mantener como línea base para Fase 3.1 y repetir suite/validaciones cuando cambie código o antes de cerrar staging. | **VERIFICADO LOCALMENTE / DOCUMENTADO** |
| **H-30-17** | **INFORMATIVO** | El generador CSP exige URL HTTPS válida pero no verifica propiedad del dominio más allá de rechazar producción/placeholder. | `scripts/vercel-csp-staging.mjs` y pruebas 4/4; prueba local con `staging-demo.example.com`; `vercel.json` hash sin cambios. | Un operador podría usar un dominio no controlado si no valida el valor real; el script es herramienta local, no autorización. | Usar solo la URL real del frontend staging confirmada por el responsable; verificar dominio/CSP servida en Fase 3.1 (INF-10). | **VERIFICADO LOCALMENTE / PENDIENTE CONFIGURACIÓN** |
| **H-30-18** | **INFORMATIVO** | Sin conexión accidental local demostrada en cliente frontend; solo referencias productivas en `index.html`/`vercel.json`/documentación. | `grep` en `src/` solo encuentra placeholders `TU_PROYECTO`/`TU_ANON_KEY`; `index.html` preconnect producción (H-30-05); `vercel.json` CSP producción (H-30-05); `AGENTS.md` y scripts auxiliares (H-30-07). | Bajo riesgo de conexión directa desde `src/` a producción; el riesgo está en build/config/operación y no en el código cliente por defecto. | Mantener variables staging en build; verificar bundle final sin host producción; resolver H-30-05/H-30-07 en fase autorizada. | **VERIFICADO LOCALMENTE / DOCUMENTADO** |

---

## 15. Bloqueos (gates)

Los siguientes bloqueos deben resolverse y evidenciarse **antes** de cualquier operación remota de Fase 3.1; ninguno se resuelve en esta fase read-only:

1. **Proyecto staging confirmado:** project-ref, URL `https://<ref>.supabase.co`, organización/proyecto independiente, región y responsable; validar dos veces que `STAGING_PROJECT_REF != rpcivoqkuwwkyfmqprcz` (H-30-01).
2. **Credenciales dedicadas de staging:** token CLI, contraseña de BD, `anon`/publishable, `service_role`, credenciales IA de pruebas y credenciales de usuarios sintéticos; entregadas por gestor seguro fuera del repo; confirmar que la sesión no contiene variables de producción (H-30-03).
3. **Respaldo y restauración:** snapshot/`pg_dump` con checksum/tamaño, restauración en instancia desechable verificada y procedimiento de rollback revisado; **BACKUP NO CONFIRMADO / RESTAURACIÓN NO PROBADA** (H-30-02).
4. **Extensiones/Vault:** verificar `pg_cron`, `pg_net` y `vault` en staging; configurar o declarar bloqueo con plan B manual; Vault staging (`resumen_itsm_base_url`, `intelligence_cron_service_key`) con valores exclusivos de staging (H-30-07, requirements §6).
5. **IA de pruebas:** proveedor/modelo/fallback de pruebas definidos explícitamente, cuenta con cuota/límite de gasto, DPA/retención revisados, clave exclusiva y una única fuente canónica; mantener `ia_experiencia_habilitado=false` hasta autorización del paso correspondiente (H-30-06, H-30-11).
6. **Dominio/frontend staging:** URL y proyecto/dominio staging separados; build con `VITE_*` de staging; CSP staging generada y verificada; `ALLOWED_ORIGIN` exacto y `APP_ENV=staging` configurados en Edge Functions (H-30-04, H-30-05, H-30-09).
7. **Auth/OTP/sink:** `site_url`/redirects de Auth staging, plantilla/OTP y sink/buzón de pruebas; sin correos reales a clientes/usuarios; usuarios sintéticos por rol (H-30-09).
8. **Datos sintéticos y limpieza:** fixtures de los 12 escenarios (sección 12.2) preparados/limpiables; prohibido importar datos/backups de producción (H-30-02, requirements §3/§7).
9. **Aislamiento de integraciones y cron:** inventario de `cron.job` de staging tras baseline, desprogramación/ausencia de jobs ajenos a CE, ausencia de secretos/credenciales de Resend/Slack/Telegram/Cloudinary/IMAP/VAPID/GoTo y no despliegue de funciones excluidas (H-30-07, H-30-14).
10. **Documentación actualizada:** corregir referencias de commit a `d90f011` en requirements/runbook/matrix y retirar «cambios locales pendientes» antes de ejecutar; usar el commit consolidado verificado (H-30-08).
11. **Autorización explícita del usuario:** autorización concreta para ejecutar Fase 3.1 con proyecto staging, comandos y alcance definidos; sin push/merge/PR y sin tocar producción ni worktree IMAP.

---

## 16. Plan de Fase 3.1 (validación posterior, no ejecutada)

> Ningún paso de este plan se ejecuta en Fase 3.0. Cada paso requiere autorización explícita y proyecto staging confirmado; si un paso falla o hay duda de identidad/aislamiento, STOP y no continuar.

1. **Confirmar project-ref y entorno staging**
   - *Objetivo:* verificar identidad, independencia y guardas anti-producción.
   - *Precondiciones:* H-30-01/H-30-03 resueltos; autorización explícita.
   - *Procedimiento futuro:* definir `STAGING_PROJECT_REF`/URL; comprobar en gestor que credenciales son staging; `git status --short`/rama/HEAD `d90f011`; `supabase migration list --project-ref "$STAGING_PROJECT_REF"`; validar ref `!= rpcivoqkuwwkyfmqprcz`; no usar `link`/`.temp`.
   - *Evidencia:* salida sanitizada de comandos (sin tokens), fecha/operador, hash del commit, checklist de variables.
   - *PASS/FAIL:* PASS si ref/URL distintos y credenciales/entorno exclusivos; FAIL si cualquier referencia a producción o duda → STOP.
   - *Riesgo:* confusión de proyectos; tratar `rpcivo...` como prohibido.

2. **Confirmar dominio y hosting del frontend staging**
   - *Objetivo:* disponer de URL de dominio staging y configuración Vercel separada.
   - *Precondiciones:* paso 1 aprobado; dominio decidido por responsable.
   - *Procedimiento futuro:* documentar dominio staging (preview o proyecto separado), variables Vite staging, reglas de rewrite/headers, sin modificar producción.
   - *Evidencia:* dominio registrado, captura de configuración Vercel staging sanitizada, confirmación de no cambios en producción.
   - *PASS/FAIL:* PASS si dominio staging exclusivo y build independiente posible; FAIL si comparte dominio/proyecto productivo o no hay forma de desplegar aislado.
   - *Riesgo:* publicar staging en dominio productivo; no autorizar deploy aún.

3. **Confirmar variables y secretos de staging**
   - *Objetivo:* validar matriz de variables/secretos y ausencia de valores productivos.
   - *Precondiciones:* paso 1; acceso autorizado a gestor de secretos/Vercel/Supabase staging.
   - *Procedimiento futuro:* revisar por nombre en Supabase/Vercel/gestor: `SUPABASE_URL/ANON_KEY/SERVICE_ROLE_KEY`, `APP_ENV=staging`, `ALLOWED_ORIGIN`, claves IA de pruebas, `VITE_*` staging, Vault staging; verificar que ninguna variable/ secreto de producción está cargada.
   - *Evidencia:* lista de nombres/origen (sin valores), declaración de ausencia de secretos productivos.
   - *PASS/FAIL:* PASS si todas las variables críticas existen en staging y ninguna es de producción; FAIL si falta una requerida o hay valor productivo.
   - *Riesgo:* fuga/exposición de secretos; no imprimir valores.

4. **Respaldo de staging y prueba de restauración**
   - *Objetivo:* garantizar rollback verificable antes de cambios.
   - *Precondiciones:* paso 1; autorización para respaldo/consulta staging; staging inicial identificado.
   - *Procedimiento futuro:* snapshot/`pg_dump` de staging con timestamp/checksum/tamaño; almacenar fuera del repo con permisos restringidos; restaurar en instancia desechable; comparar `schema_migrations`, tablas/funciones/triggers/RLS/extensiones y conteos; registrar procedimiento de reversión.
   - *Evidencia:* checksum/tamaño, logs de restauración sanitizados, comparación de catálogo/conteos, documento de rollback.
   - *PASS/FAIL:* PASS si respaldo íntegro y restauración sin errores con paridad verificada; FAIL → no continuar.
   - *Riesgo:* respaldo irrecuperable o incompleto; nunca `db reset` en staging/producción.

5. **Validar aislamiento staging vs producción**
   - *Objetivo:* demostrar separación efectiva de datos, credenciales, red y configuración.
   - *Precondiciones:* pasos 1–4; staging inicial sin datos reales.
   - *Procedimiento futuro:* comprobar refs/URLs en cada componente; revisar `cron.job`, Vault (solo nombres), variables, dominios de Auth, Storage/Cloudinary, webhooks/Resend/Slack/Telegram/IMAP, listas de funciones desplegadas; comprobar que no hay datos reales ni conexiones a producción en logs/config.
   - *Evidencia:* inventario sanitizado de proyectos/secretos/cron/funciones, declaración de no uso de producción, revisión de logs sin datos reales.
   - *PASS/FAIL:* PASS si ningún componente apunta a producción y no hay datos/credenciales productivas; FAIL → STOP y corregir aislamiento.
   - *Riesgo:* contaminación/dependencia oculta de producción.

6. **Aplicar migraciones aprobadas de forma controlada**
   - *Objetivo:* aplicar solo las migraciones revisadas y verificar objetos/privilegios/IA apagada.
   - *Precondiciones:* pasos 1–5; respaldo verificado; autorización explícita; ventana acordada; `migration list`/`db push --dry-run --include-all --project-ref "$STAGING_PROJECT_REF"` revisado y firmado; confirmar que baseline coincide y no incluye migraciones ajenas no aprobadas.
   - *Procedimiento futuro:* registrar `dry-run` y estado inicial; pausar IA si aplica; aplicar migraciones aprobadas en orden `20261229180000` → `20261229210000` (o según plan aprobado) con `--project-ref` explícito, sin `db reset`, sin `--yes` no autorizado; medir duración/locks; verificar `NOTIFY pgrst`; comprobar 5 tablas, vista, funciones, triggers, RLS, grants, `ia_experiencia_habilitado=false`, `cron.job` sin cron CE y con jobs ajenos auditados/desprogramados.
   - *Evidencia:* salida dry-run, log de aplicación sanitizado, consultas de catálogo/permisos/RLS, tiempos/locks, estado de cron/Vault por nombre.
   - *PASS/FAIL:* PASS si solo se aplicaron migraciones aprobadas y objetos/permisos esperados existen, IA false y sin cron CE; FAIL ante cualquier deriva/error → STOP y evaluar rollback.
   - *Riesgo:* bloqueo por constraint, migración parcial o deriva; requiere ventana y plan de rollback.

7. **Validar Auth/RLS con JWT reales de staging**
   - *Objetivo:* comprobar autorización real por rol con usuarios sintéticos de staging.
   - *Precondiciones:* paso 6; Auth staging configurado con sink; usuarios/perfiles sintéticos creados; fixtures sintéticos mínimos.
   - *Procedimiento futuro:* obtener JWT reales de cada rol; ejecutar SEC-01..18: `anon` denegado en tablas/RPCs; `authenticated`/`read_only`/portal 0 filas; `tecnico`/`auditor`/`admin`/`owner` según matriz; `auditor` sin UPDATE; `admin/owner/tecnico` solo columnas de seguimiento; `service_role` permitido en RPCs de cola/backfill y denegado en `registrar_customer_interaction`/`clasificar_*`; probar `has_function_privilege`; no guardar JWT/tokens en repo/evidencia.
   - *Evidencia:* matriz de respuestas sanitizadas (rol, endpoint/RPC, código/estado, filas/conteos), `has_function_privilege`.
   - *PASS/FAIL:* PASS si toda la matriz coincide y no hay accesos cruzados; FAIL ante cualquier acceso no autorizado → STOP.
   - *Riesgo:* fuga de datos entre roles; no usar tokens de producción.

8. **Validar PostgREST y recarga de esquema**
   - *Objetivo:* confirmar visibilidad de tablas/vista/RPCs y ausencia de caché obsoleta.
   - *Precondiciones:* pasos 6–7; acceso API staging con JWT de prueba.
   - *Procedimiento futuro:* consultar endpoints/RPCs representativos tras `NOTIFY pgrst, 'reload schema'`; verificar columnas nuevas (`sanitizer_version`), vista, funciones, códigos de error esperados y `pgrst` schema cache; revisar logs PostgREST staging.
   - *Evidencia:* respuestas JSON sanitizadas y logs de recarga staging.
   - *PASS/FAIL:* PASS si todo el contrato es visible y responde con permisos correctos; FAIL si falta objeto/columna o hay error de caché.
   - *Riesgo:* caché obsoleta o privilegios filtrados; validar con rol no staff.

9. **Despliegue controlado de Edge Functions**
   - *Objetivo:* desplegar solo `process-customer-interaction` e `intelligence-copilot` en staging con JWT y secretos correctos.
   - *Precondiciones:* pasos 1–8; autorización explícita; `verify_jwt=true` revisado; secretos staging configurados; no hay funciones excluidas a desplegar.
   - *Procedimiento futuro:* `supabase functions deploy <función> --project-ref "$STAGING_PROJECT_REF"` solo para las dos CE; verificar lista/configuración desplegada; probar sin JWT (401/403), `service_role` en procesador, staff/no staff en copiloto; revisar logs/respuestas sin secretos; confirmar que ninguna función excluida fue desplegada por esta iniciativa.
   - *Evidencia:* salida sanitizada del deploy, lista/config de funciones, respuestas HTTP de rechazo/aceptación, revisión de logs (sin secretos).
   - *PASS/FAIL:* PASS si ambas funciones activas con `verify_jwt` y comportamiento de roles correcto, sin secretos; FAIL si falta JWT, se despliega excluida o se expone secreto → STOP.
   - *Riesgo:* despliegue accidental de funciones excluidas o configuración sin JWT.

10. **Validar CORS de staging**
    - *Objetivo:* verificar `APP_ENV=staging`/`ALLOWED_ORIGIN` y respuestas CORS reales.
    - *Precondiciones:* paso 9; `ALLOWED_ORIGIN` exacto configurado; dominio staging confirmado.
    - *Procedimiento futuro:* ejecutar INF-11: preflight `OPTIONS` y `POST` desde origen permitido → `204`/`200` con ACAO exacto y `Vary: Origin`, sin `Allow-Credentials`; origen ajeno → `403` sin ACAO; sin `Origin` backend permitido; probar configuración vacía/`*`/inválida en entorno aislado si se simula o revisar logs/config; no usar `*`.
    - *Evidencia:* respuestas HTTP sanitizadas (headers/status), configuración por nombre (no valores secretos).
    - *PASS/FAIL:* PASS si solo el origen staging es permitido y falla cerrado ante configuración inválida; FAIL si `*` o fallback abierto en staging.
    - *Riesgo:* apertura CORS o bloqueo de frontend legítimo.

11. **Validar CSP de staging**
    - *Objetivo:* comprobar que el frontend staging sirve CSP restringida a staging.
    - *Precondiciones:* paso 2 y 10; `vercel.json` staging generado localmente con `STAGING_SUPABASE_URL` real; build staging desplegado en dominio staging.
    - *Procedimiento futuro:* ejecutar `STAGING_SUPABASE_URL=https://<staging> node scripts/vercel-csp-staging.mjs --out <ruta-fuera-repo>/vercel.json` y verificar sin producción/`*`; desplegar en proyecto staging; inspeccionar encabezado `Content-Security-Policy` servido y que `connect-src`/`wss` apunten a staging; verificar que `vercel.json` versionado sigue intacto.
    - *Evidencia:* config generada, hash de `vercel.json`, encabezado CSP capturado, sin `rpcivoqkuwwkyfmqprcz`.
    - *PASS/FAIL:* PASS si CSP servida solo permite staging y no producción/`*`; FAIL si aparece host producción o falta staging.
    - *Riesgo:* bloqueo de conexiones legítimas o permiso a producción; revisar H-30-05 (preconnect `index.html`).

12. **Pruebas de frontend y navegación por rol**
    - *Objetivo:* validar build staging, login, dashboard inteligente, timeline y restricciones UI para cada rol.
    - *Precondiciones:* pasos 2–11; usuarios/fixtures sintéticos; sink de correo/OTP; sin datos reales.
    - *Procedimiento futuro:* abrir dominio staging en perfil/navegador aislado; login con `admin/owner/tecnico/auditor/read_only/portal/anon`; verificar `IntelligenceDashboardHome`, filtros, widgets, alertas, timeline y `canViewIntelligence`; revisar Network/bundle sin `service_role` ni secretos; comprobar ausencia de llamadas a producción; capturas sanitizadas.
    - *Evidencia:* resultados por rol, capturas sin PII/secretos, Network/logs sanitizados, hashes de bundle revisados.
    - *PASS/FAIL:* PASS si UI/roles coinciden con la matriz y no hay PII/secretos ni conexión a producción; FAIL ante acceso indebido o error bloqueante.
    - *Riesgo:* sesión/rol mal probado o fuga de datos en UI; no usar sesión productiva.

13. **Pruebas de IA con proveedor de pruebas aislado**
    - *Objetivo:* validar resolución de proveedor/modelo, activación/desactivación, payload y cuota sin afectar producción.
    - *Precondiciones:* pasos 6–9; proveedor/modelo de pruebas, clave staging con cuota/límite y DPA/retención revisados; `ia_experiencia_habilitado=false` verificado; `pg_cron`/`pg_net`/Vault staging verificados o bloqueo aceptado.
    - *Procedimiento futuro:* confirmar `ia_experiencia_proveedor`/`modelo` fijados; con IA off, crear interacción sintética → `skipped` sin job/llamada; como admin/owner activar `configurar_procesamiento_experiencia(true)` y verificar habilitado/cron (o motivo si faltan extensiones); procesar manualmente lote pequeño con `service_role`; capturar payload del proveedor simulado/pruebas; verificar sin PII original; probar error/timeout/cuota/respuesta inválida/fallback; desactivar `configurar_procesamiento_experiencia(false)` y verificar cron eliminado; no dejar IA activa al cerrar.
    - *Evidencia:* valores de configuración (sin claves), respuestas JSON sanitizadas, payload capturado sin PII, estado `cron.job`/`knowledge_config`, logs sanitizados.
    - *PASS/FAIL:* PASS si flujo completo correcto, payload sanitizado, errores controlados y cierre con IA off/cron ausente; FAIL si llama con datos crudos, usa producción o queda activa.
    - *Riesgo:* costo/cuota, fuga de datos a proveedor; proveedor solo de pruebas y cuota limitada.

14. **Pruebas de sanitización y privacidad**
    - *Objetivo:* verificar PRIV-01..12 con casos sintéticos y fail-closed.
    - *Precondiciones:* pasos 6, 9, 13; datos sintéticos; proveedor simulado/pruebas con captura de payload.
    - *Procedimiento futuro:* ejecutar los 12 escenarios de sección 12.2 (personal, financiero, ofuscado, ambiguo, comentario interno, sin contexto, error IA, reintento, alerta actualizada/resuelta); inspeccionar payload capturado y logs/Postgres sin contenido original; verificar exclusiones `excluido_por_privacidad:<codigo>`, versionado `2.0`/legacy `1.0`, `obsoletas`/reproceso, idempotencia H-25-01.
    - *Evidencia:* payloads simulados, filas de análisis/evidencia sanitizada, logs sin PII, resultados PRIV-01..12.
    - *PASS/FAIL:* PASS si no hay PII original en payload/logs/BD y fail-closed funciona; FAIL ante fuga o envío crudo → STOP.
    - *Riesgo:* PII residual; documentar aceptación de límites heurísticos y posible capa NER antes de producción.

15. **Pruebas de concurrencia y cola**
    - *Objetivo:* validar CONC-01..08 y tolerancia a fallos del procesamiento asíncrono.
    - *Precondiciones:* pasos 6–9; jobs/fixtures sintéticos; acceso controlado a staging.
    - *Procedimiento futuro:* dos workers reclaman el mismo job; worker vs reproceso; dos reprocesos; dos sesiones mismo análisis/alerta; rollback transaccional; fallo en `completar` y reintento; solapamiento cron; verificar `SKIP LOCKED`, `attempts`, locks 15 min, dead-letter, sin duplicados.
    - *Evidencia:* respuestas RPC, estados de cola/eventos antes/después, logs sanitizados.
    - *PASS/FAIL:* PASS si no hay doble procesamiento/eventos duplicados y rollback es consistente; FAIL ante duplicado/estado parcial → STOP.
    - *Riesgo:* corrupción de estado o duplicidad de alertas; usar fixtures limpiables y respaldo del paso 4.

16. **Pruebas de alertas y cycle funcional**
    - *Objetivo:* validar FUN-01..16 y alertas (creación, actualización, resolución manual/automática, filtros, timeline).
    - *Precondiciones:* pasos 6–9, 13–15; fixtures de tickets/comentarios sintéticos.
    - *Procedimiento futuro:* ejecutar escenarios de alerta (nueva/alerta actualizada/resuelta manual/alerta obsoleta por reproceso), reglas de frustración/riesgo, dedupe, eventos de auditoría, backfill controlado, dashboard/copiloto con vacío y con datos; verificar permisos de acciones por rol.
    - *Evidencia:* filas de alertas/eventos, respuestas RPC, capturas sanitizadas, comparación antes/después.
    - *PASS/FAIL:* PASS si reglas y auditoría son coherentes, sin duplicados ni reapertura de resueltas manuales; FAIL si alerta/evento incorrecto.
    - *Riesgo:* datos erróneos en dashboard; validar contra escenarios sintéticos y no usar datos reales.

17. **Pruebas de privacidad en logs y datos persistidos**
    - *Objetivo:* confirmar PRIV-06/PRIV-08 y ausencia de secretos/PII en logs/BD/artefactos.
    - *Precondiciones:* pasos 7–16 ejecutados; acceso a logs staging autorizado.
    - *Procedimiento futuro:* revisar logs Edge/Postgres/PostgREST/proveedor simulado; buscar PATs/JWT/claves/correos/nombres/teléfonos sintéticos; revisar `last_error`, `customer_interactions`, `customer_sentiment_analyses`, `slow_requests`, bundle frontend; confirmar que no hay `service_role` ni claves IA en assets/respuestas.
    - *Evidencia:* extractos sanitizados/consultas de conteo, declaración de 0 coincidencias sensibles.
    - *PASS/FAIL:* PASS si no hay contenido original/secretos en logs/BD/bundle; FAIL ante cualquier hallazgo → STOP y corrección.
    - *Riesgo:* exposición de PII/credenciales; no pegar valores reales en el informe.

18. **Pruebas de correo aislado y regresión ITSM**
    - *Objetivo:* validar REG-01..08 sin envíos reales ni efectos productivos.
    - *Precondiciones:* pasos 2–9; sink/buzón de pruebas; Auth OTP configurado aislado; integraciones productivas desactivadas; línea base funcional de staging registrada.
    - *Procedimiento futuro:* crear ticket/comentario/portal con datos sintéticos; simular entrada de correo solo vía sink/webhook staging autorizado; editar/reabrir/cerrar ticket y cambiar prioridad/estado; verificar SLA/prioridad/estados sin regresión por triggers CE; comprobar que no se envían correos/push/Slack/Telegram reales; revisar cron ajeno desprogramado.
    - *Evidencia:* filas de tickets/comentarios, captura de sink (sin envíos externos), comparación con línea base, estado de `cron.job`/integraciones.
    - *PASS/FAIL:* PASS si regresión sin cambios no aprobados y cero envíos reales; FAIL si hay correo/notificación real o regresión de SLA/tickets → STOP.
    - *Riesgo:* contacto real con clientes o afectación operativa; usar solo sink/dominios de prueba y mantener IMAP/productivas apagadas.

19. **Validación de observabilidad y logs**
    - *Objetivo:* confirmar que la evidencia de staging es verificable y sanitizada.
    - *Precondiciones:* pasos 9–18; acceso a observabilidad staging (logs Edge/PostgREST/Postgres, `slow_requests`).
    - *Procedimiento futuro:* revisar `slow_requests` (si existe), errores/latencia de Edge Functions, logs de cron/proveedor; confirmar que no contienen cuerpos, correos, tokens, JWT ni claves; comprobar alertas operativas y evidencia de cada prueba con fecha/operador/rol/resultado.
    - *Evidencia:* extractos/entregables sanitizados, carpeta de evidencia fuera del repo si contiene datos sintéticos sensibles.
    - *PASS/FAIL:* PASS si toda la matriz tiene evidencia sanitizada y logs limpios; FAIL si falta evidencia o hay contenido sensible.
    - *Riesgo:* fuga en logs/reportes; nunca incluir secretos/JWT en capturas.

20. **Documentar y validar rollback**
    - *Objetivo:* probar el procedimiento de reversión documentado antes de cerrar staging.
    - *Precondiciones:* pasos 4–19; respaldo verificado del paso 4; autorización para pruebas de rollback en staging; equipo de staging disponible.
    - *Procedimiento futuro:* documentar y, si se autoriza, probar reversión de frontend/Edge Functions/secretos y restauración del respaldo en instancia desechable o staging (nunca producción, nunca `db reset`); verificar `configurar_procesamiento_experiencia(false)`, cron ausente, funciones retiradas/versión previa, frontend revertido, secretos staging rotados/eliminados sin usar producción; registrar diferencias y validación posterior (repetición de INF/SEC/REG aplicables).
    - *Evidencia:* runbook de rollback revisado, log sanitizado de la prueba, verificación posterior (IA off, cron ausente, datos/objetos restaurados, sin contacto productivo).
    - *PASS/FAIL:* PASS si el rollback restaura el estado acordado y la validación posterior pasa; FAIL si no se puede restaurar o queda contacto/estado residual → STOP y revisar antes de producción.
    - *Riesgo:* pérdida de datos/estado inconsistente; no ejecutar sin respaldo verificado ni sin autorización.

---

## 17. Criterios para autorizar el despliegue (entrada de Fase 3.1)

No se autoriza ninguna operación remota hasta que se cumpliesen **todos** los criterios siguientes y el usuario otorgue autorización explícita, concreta y separada para Fase 3.1:

1. Proyecto Supabase staging independiente confirmado y documentado (`STAGING_PROJECT_REF`, URL, organización/región/responsable) y guardas anti-producción activas.
2. Credenciales dedicadas de staging disponibles en gestor seguro y ausencia demostrada de credenciales/variables de producción en la sesión/build staging.
3. Respaldo de staging con checksum y restauración probada en instancia desechable (o bloqueo documentado que impida avanzar).
4. `pg_cron`/`pg_net`/`vault` verificados en staging (o bloqueo formal con plan B manual) y Vault staging configurado con valores exclusivos de staging.
5. Proveedor/modelo/fallback IA de pruebas elegidos y documentados, con clave staging, cuota/límite y retención/DPA revisados; `ia_experiencia_habilitado=false` hasta el paso autorizado.
6. Dominio/frontend staging separado definido, variables `VITE_*` de staging y CSP staging generada/verificada sin host producción ni comodines; `APP_ENV=staging` y `ALLOWED_ORIGIN` exacto configurados.
7. Auth/OTP staging con `site_url`/redirects/sink de correo de pruebas; usuarios sintéticos por rol; datos sintéticos listos y aislamiento de integraciones/cron confirmado (sin Resend/Slack/Telegram/Cloudinary/IMAP/VAPID/GoTo productivos ni jobs ajenos).
8. Documentación de entrada actualizada al commit `d90f011` (sin referencias obsoletas a `304dff1`/cambios locales pendientes).
9. Plan de rollback revisado y evidencia de que ningún paso de Fase 3.1 tocará producción, push/merge/PR ni worktree IMAP.
10. Autorización explícita del usuario para el alcance concreto de Fase 3.1; una autorización genérica no habilita pasos adicionales ni producción.

**Estado de Fase 3.0:** solo se creó este informe local; HEAD continúa en `d90f011`, no se creó commit ni stage, no se modificó código/migraciones/configuración/pruebas, no se ejecutaron operaciones remotas y producción `rpcivoqkuwwkyfmqprcz` permanece intacta. El worktree IMAP sigue intacto.
