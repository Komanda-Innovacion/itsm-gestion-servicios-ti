# Auditoría de consolidación y empaquetado local — Fase 2.8

**Proyecto:** Komanda Intelligence Dashboard — consolidación de Fases 2.4–2.8
**Rama:** `feature/komanda-intelligence-dashboard`
**HEAD base:** `304dff12c8bdd43615f53929976678d714fbf5a9` (`304dff1`)
**Fecha:** 2026-12-29 / 2026-12-30 (UTC)
**Carácter:** consolidación, auditoría y empaquetado local exclusivamente. No se creó commit, no se hizo stage, no se ejecutaron hooks de commit, no se hizo push/merge/PR y no se ejecutó ninguna operación remota. Producción `rpcivoqkuwwkyfmqprcz` permanece intacta. No se modificó el worktree IMAP.

**Dictamen:** **APTO PARA APROBACIÓN DE EMPAQUETADO**. El conjunto acumulado es coherente, reconstruible y no presenta regresiones ni pérdida de correcciones; los pendientes de entorno/administración quedan documentados para la futura ejecución de staging (no autorizada en esta fase).

---

## 1. Resumen ejecutivo

Se revisaron y consolidaron los cambios locales acumulados de Fases 2.4–2.7 y se resolvieron las observaciones de Fase 2.7 dentro del alcance permitido:

- **F-27-01 (working tree vs HEAD):** inventariados 32 archivos del perímetro Intelligence Dashboard y generado un parche local reproducible fuera del repositorio, con manifiesto de hashes SHA-256 (`consolidation-manifest-phase-2-8.md`). El parche se verificó en una copia temporal de `HEAD` (aplicación y comparación de hashes de los 32 archivos: OK) sin aplicarlo al working tree ni crear commit. El commit futuro sigue pendiente de aprobación.
- **F-27-02 (modelo IA):** investigado el flujo real de resolución de proveedor/modelo. Se confirmó que el default OpenRouter del adaptador es `tencent/hy3:free`; `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` pertenece a clasificación operativa (`classify-ticket`/`receive-ticket-email`). No se cambió código; se documentó el comportamiento y se mantiene la decisión/configuración explícita de modelo para staging.
- **F-27-03 (CSP staging):** `vercel.json` de producción permanece intacto (hash verificado antes/después). Se añadió `scripts/vercel-csp-staging.mjs` para generar localmente una configuración Vercel de staging con CSP restringida al backend staging, validando `STAGING_SUPABASE_URL` y rechazando producción/placeholders/HTTP; incluye pruebas unitarias. No se inventó project-ref de staging.
- **F-27-04 (CORS):** se añadió `_shared/cors.ts` y se integró en `process-customer-interaction` e `intelligence-copilot`. `ALLOWED_ORIGIN` admite origen único o lista separada por comas; en staging (`APP_ENV=staging`/`ENVIRONMENT=staging`) el origen explícito es obligatorio, `*`/vacío/config inválida falla cerrado (`503`) y un origen ajeno se rechaza (`403`). Sin `APP_ENV=staging` se conserva el comportamiento histórico para no afectar producción/local; no se envía `Access-Control-Allow-Credentials`. Pruebas unitarias añadidas.
- **F-27-07 (dependencias):** `_shared/edge-auth.ts` y `_shared/telemetria.ts` fijados a `@supabase/supabase-js@2.49.4` (misma versión que `package.json`, `package-lock.json` y las funciones de experiencia). `deno.lock` ya incluye la integridad de 2.49.4 y el redirect `@2` de funciones excluidas fuera de alcance; no se modificó. Deno check pasó en los módulos modificados y dependencias.
- **Documentación:** `staging-requirements.md` actualizó la referencia antigua `3750195` por `304dff1`, aclarando explícitamente que `304dff1` **no** contiene los cambios locales de Fases 2.4–2.6. Se documentó el modelo IA en `deployment.md`, CORS/CSP en `security-and-privacy.md`, y se actualizaron runbook/matriz/testing. No se alteraron resultados históricos de informes 2.3–2.7.

**Validación final:** focalizadas 5 archivos **100/100 PASS**; suite completa **645 PASS / 2 fallos preexistentes** (647 total); build **exit 0**; TypeScript **128 errores preexistentes, 0 nuevos**; lint **2 errores preexistentes** en `AuditDashboard.tsx`, 0 nuevos; Deno check `--no-lock` **exit 0** en los 8 módulos verificados. Sin secretos añadidos, sin operaciones remotas.

---

## 2. Rama y HEAD

| Dato | Valor |
| --- | --- |
| Rama | `feature/komanda-intelligence-dashboard` |
| HEAD base (sin cambios) | `304dff12c8bdd43615f53929976678d714fbf5a9` (`304dff1`) |
| Commits nuevos | Ninguno |
| Stage / hooks / push / merge / PR | No ejecutados |
| Relación con Fases 2.4–2.6 | Los cambios locales **no** están en `304dff1`; se conservaron y se empaquetaron como parche/manifiesto local |
| Worktree IMAP | Observado solo en lectura en `t3-ebf63ba5-669b82241fa51bd3`: rama `feat/imap-recepcion-produccion`, HEAD `e7dad3acc01483036b7ed3e579d2de7e91201a94`, con sus cambios locales propios intactos; no se modificó |

---

## 3. Estado inicial Git (Fase 0)

Al iniciar Fase 2.8:

- Rama y HEAD coincidían con lo esperado (`feature/komanda-intelligence-dashboard`, `304dff1`).
- `git diff --cached --name-status`: vacío (no había archivos staged).
- **11 archivos trackeados modificados** (sin stage):
  - Docs: `architecture.md`, `data-model.md`, `deployment.md`, `privacy-pseudonymization-proposal.md`, `security-and-privacy.md`, `staging-deployment-runbook.md`, `testing.md`.
  - Código: `supabase/functions/_shared/customer-experience.ts`, `supabase/functions/_shared/sanitizacion-ia.ts`.
  - Migración: `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`.
  - Pruebas: `tests/sanitizacionIA.test.ts`.
- **Archivos no rastreados (12 archivos en 8 entradas de status):**
  - Informes: `privacy-security-audit-phase-2-3.md`, `phase-2-4.md`, `phase-2-5.md`, `phase-2-6.md`, `staging-readiness-audit-phase-2-7.md`, `staging-validation-matrix.md`.
  - Pruebas: `tests/customerExperiencePrivacyVersioning.test.ts`, `tests/sql/customer-experience/` (README + 4 escenarios SQL).
- No se encontró `.env` real; solo `.env.example` no rastreado/modificado en el conjunto. No se imprimieron secretos.
- Cambios de Fases 2.4–2.7 presentes y verificados; servicios IA excluidos y módulos fuera del perímetro sin cambios (`git diff --name-only HEAD -- ...` vacío).

---

## 4. Archivos revisados

| Perímetro | Archivos revisados |
| --- | --- |
| Fase 2.4 privacidad/versionado | `supabase/functions/_shared/sanitizacion-ia.ts`, `customer-experience.ts`, migración de versionado, `tests/sanitizacionIA.test.ts`, `tests/customerExperiencePrivacyVersioning.test.ts`, `tests/sql/customer-experience/*`, `docs/intelligence-dashboard/{architecture,data-model,deployment,privacy-pseudonymization-proposal,security-and-privacy,testing}.md` |
| Fase 2.5 evidencia SQL | `privacy-security-audit-phase-2-5.md`, `tests/sql/customer-experience/*`, migración de versionado |
| Fase 2.6 correcciones | `completar_customer_interaction_job` y `registrar_customer_interaction` dentro de la migración, `escenarios_alertas_h25_01.sql`, `escenarios_permisos_h25_02.sql`, `privacy-security-audit-phase-2-6.md`, `tests/customerExperiencePrivacyVersioning.test.ts` |
| Fase 2.7 alistamiento | `staging-readiness-audit-phase-2-7.md`, `staging-validation-matrix.md`, `staging-deployment-runbook.md`, `staging-requirements.md` |
| Fase 2.8 cambios nuevos | `supabase/functions/_shared/cors.ts`, `_shared/edge-auth.ts`, `_shared/telemetria.ts`, `process-customer-interaction/index.ts`, `intelligence-copilot/index.ts`, `scripts/vercel-csp-staging.mjs`, `tests/cors.test.ts`, `tests/vercelCspStaging.test.ts`, `deployment.md` (modelo), `security-and-privacy.md`, `staging-deployment-runbook.md`, `staging-validation-matrix.md`, `testing.md`, `staging-requirements.md` |
| Referencia de exclusiones | `vercel.json` (sin modificar), `deno.lock` (sin modificar), funciones `ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket`, `receive-ticket-email`, `ai-provider-test`, `ai-embedding`, `ai-index-existing`, `src/**`, recepción de correo/IMAP, prioridad/SLA/categorías/estados/asignaciones |

No se perdió ninguna corrección de Fases 2.4–2.6: la migración conserva el versionado `1.0` legacy/`2.0`, la comparación NULL-safe de alertas H-25-01 (incluido `actualizacion_mismo_analisis`), y `registrar_customer_interaction` mantiene el contrato restrictivo H-25-02 (solo owner `postgres`/trigger/definer; sin `EXECUTE` para `PUBLIC`, `anon`, `authenticated` ni `service_role`). No hay migraciones duplicadas; el par de migraciones CE mantiene orden `20261229180000` → `20261229210000`.

---

## 5. Archivos modificados en el conjunto final

Trackeados modificados (16, sin stage):

- Documentación: `docs/intelligence-dashboard/{architecture,data-model,deployment,privacy-pseudonymization-proposal,security-and-privacy,staging-deployment-runbook,staging-requirements,testing}.md`.
- Código: `supabase/functions/_shared/{customer-experience,edge-auth,sanitizacion-ia,telemetria}.ts`, `supabase/functions/intelligence-copilot/index.ts`, `supabase/functions/process-customer-interaction/index.ts`.
- Migración: `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`.
- Pruebas: `tests/sanitizacionIA.test.ts`.

Cambios específicos de Fase 2.8 sobre el estado 2.7:

- F-27-04: nuevo `_shared/cors.ts`; integración en ambas Edge Functions reemplazando el `ALLOWED_ORIGIN || "*"` global; `respuestaJson`/`respuestaNoAutorizado` usan cabeceras por solicitud; log de error de configuración CORS sin secretos.
- F-27-07: `edge-auth.ts` y `telemetria.ts` importan `@supabase/supabase-js@2.49.4`.
- F-27-03: nuevo `scripts/vercel-csp-staging.mjs`.
- Pruebas nuevas: `tests/cors.test.ts`, `tests/vercelCspStaging.test.ts`.
- Documentación: `deployment.md` (F-27-02), `security-and-privacy.md`, `staging-deployment-runbook.md`, `staging-validation-matrix.md`, `testing.md`, `staging-requirements.md`.

## 6. Archivos nuevos

- `docs/intelligence-dashboard/consolidation-manifest-phase-2-8.md` (artefacto de consolidación; fuera del parche)
- `docs/intelligence-dashboard/consolidation-audit-phase-2-8.md` (este informe; artefacto de auditoría; fuera del parche)
- `supabase/functions/_shared/cors.ts`
- `scripts/vercel-csp-staging.mjs`
- `tests/cors.test.ts`
- `tests/vercelCspStaging.test.ts`

Además permanecen como no rastreados del conjunto previo los informes 2.3–2.7, `staging-validation-matrix.md`, `tests/customerExperiencePrivacyVersioning.test.ts` y `tests/sql/customer-experience/*`, todos incluidos en el parche y el manifiesto.

---

## 7. F-27-01 y estrategia de empaquetado

- **Delimitación del conjunto:** 32 archivos del perímetro Intelligence Dashboard (16 trackeados modificados + 16 no rastreados), clasificados en código (8 incluyendo script local), migración (1), pruebas (9), documentación (14). El manifiesto detalla archivo, categoría, fase de origen y SHA-256 de cada uno.
- **Parche local generado fuera del repositorio:**
  - Ruta: `/tmp/opencode/phase-2-8/komanda-intelligence-dashboard-phase-2-8.patch`
  - Tamaño: 407 611 bytes (6 137 líneas, 32 entradas `diff --git`)
  - SHA-256: `bd8b8f055c2da2119fd36cb15f9fd9a060d99dec81208ecad8d725d8f52f5a96`
  - Incluye cambios de archivos trackeados y archivos untracked (sin stage) y **no** incluye los artefactos de auditoría 2.8 (`consolidation-manifest...` y este informe), para evitar referencias circulares de hashes.
- **Verificación de reproducibilidad:** se extrajo `HEAD 304dff1` con `git archive HEAD` en `/tmp/opencode/phase-2-8/verify-head`, se pasó `git apply --check` y `git apply` del parche en esa copia temporal y se compararon SHA-256 de los 32 archivos reconstruidos contra el working tree: **100 % coincidencia**. No se aplicó el parche al working tree actual ni a ningún entorno remoto; no se creó commit ni stage.
- **Excluidos del parche:** `vercel.json` (intacto), `deno.lock` (sin cambios; ya contenía 2.49.4), `.env.example`, archivos no relacionados del worktree IMAP (`scripts/backups/`, `local_versions.txt`, `supabase/bootstrap.sql`, migraciones IMAP, etc.), servicios IA excluidos y resto de módulos ITSM, y los dos artefactos de auditoría 2.8.
- **Limitación:** `/tmp/opencode/` es un directorio temporal local; para conservar el artefacto debe copiarse a un almacenamiento local apropiado fuera del repositorio o regenerarse con los hashes del manifiesto. El contenido del working tree actual es la fuente de verdad y el parche no sustituye al working tree.

---

## 8. F-27-02 y decisión de modelo IA

Investigación local de `ai-proveedores.ts`, `knowledge_config`, `AiProvidersSettings`, `classify-ticket`, `receive-ticket-email` y `deployment.md`/docs:

| Punto | Comportamiento verificado |
| --- | --- |
| Default del adaptador (`MODELO_DEFAULT`) | OpenAI `gpt-4o-mini`; Anthropic `claude-sonnet-4-6`; OpenRouter `tencent/hy3:free` |
| Experiencia con `ia_experiencia_proveedor` vacío/inválido | Hereda proveedor del asistente (`ia_proveedor_activo` o `openrouter` por default) y su modelo |
| Experiencia con proveedor fijo | `ia_experiencia_modelo_<proveedor>` → `ia_modelo_<proveedor>`/`modelo_openrouter` → default del adaptador |
| Configuración por administrador | `knowledge_config` (`ia_experiencia_*`, `ia_api_key_*`, `ia_base_url_*`) se guarda desde Configuración → Proveedores IA; claves en BD tienen prioridad sobre variables de entorno |
| Base nueva sin configuración | Migración base siembra `modelo_openrouter = 'tencent/hy3:free'` (migración antigua) y `ia_experiencia_habilitado = 'false'`; experiencia efectiva por default sería OpenRouter/`tencent/hy3:free` heredado |
| Clasificación operativa | `classify-ticket` y `receive-ticket-email` usan `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`; **no** es default del adaptador ni de experiencia y no se tocó |
| Proveedor sin respuesta | `llamadaChatIA` sanitiza el motivo, reintenta una vez en 429/5xx/red y devuelve fallo; el procesador usa fallback solo si `ia_experiencia_fallback_proveedor` está configurado y marca el job para backoff/dead-letter; copiloto devuelve 502 controlado |
| IA deshabilitada por defecto | `ia_experiencia_habilitado=false`; sin activación explícita no hay cron ni llamada al proveedor |

**Decisión:** la implementación es correcta para el contrato; **no se cambió el modelo por defecto ni lógica de selección**. Se corrigió únicamente la documentación (`deployment.md` sección «Comportamiento de modelos IA», runbook y manifiesto/informe) y se mantiene la exigencia de que el administrador fije explícitamente `ia_experiencia_proveedor` y `ia_experiencia_modelo_<proveedor>` en staging. No se asume disponibilidad actual de modelos gratuitos ni se realizaron llamadas reales a proveedores.

---

## 9. F-27-03 y CSP de staging

- **Problema:** `vercel.json` contiene CSP de producción con `connect-src`/`wss` a `rpcivoqkuwwkyfmqprcz.supabase.co`; un build staging con esa CSP no puede conectar a staging o referencia producción. No se modificó `vercel.json` (hash antes/después `cd8bcaf5a1e5fabffc3851fd42673405ca41eb3b07ebb6aada86643259d5fd20`, idéntico).
- **Solución local:** `scripts/vercel-csp-staging.mjs`:
  - Exige `STAGING_SUPABASE_URL` HTTPS explícito; rechaza `rpcivoqkuwwkyfmqprcz`, placeholders `TU_PROYECTO`, credenciales/query/fragmento/ruta y HTTP.
  - Lee `vercel.json` como fuente y genera una copia (por defecto requiere `--out <ruta>`) sustituyendo en la directiva `connect-src` únicamente el host de producción por `https://<staging>` y `wss://<staging>`, conservando el resto de directivas y orígenes necesarios; rechaza si queda el project-ref de producción o si falta `connect-src`; no admite el token comodín `*`.
  - No modifica `vercel.json` ni despliega; se ejecutó una prueba local con URL de ejemplo (`https://staging-demo.example.com`) hacia `/tmp/opencode/phase-2-8/vercel.staging.json`: `connect-src` quedó restringido a staging + orígenes existentes, 0 referencias a producción, `vercel.json` sin cambios.
- **Pruebas:** `tests/vercelCspStaging.test.ts` (4 pruebas) cubren validación de URL, reemplazo sin producción, no mutación de `vercel.json`, preservación de directivas y error si no hay `connect-src`.
- **Pendiente de entorno:** definir el dominio/URL real de staging y `STAGING_SUPABASE_URL`; generar la configuración Vercel de staging fuera del repo (o flujo de despliegue staging autorizado). No se inventó project-ref ni se modificó hosting/dominios.

---

## 10. F-27-04 y CORS

- **Implementación:** nuevo `supabase/functions/_shared/cors.ts` (sin APIs Deno a nivel de módulo; entorno leído perezosamente). Interpretación de variables:
  - `ALLOWED_ORIGIN`: un origen exacto o lista separada por comas; se normaliza cada origen (HTTPS obligatorio; HTTP solo loopback `localhost`/`127.0.0.1`/`::1` para desarrollo; sin ruta/query/hash/credenciales/comodines). Se rechaza cualquier origen inválido.
  - `APP_ENV`/`ENVIRONMENT`/`SUPABASE_ENV`: si es `staging`/`stage`, el modo es **estricto**; si falta o es otro, se conserva compatibilidad histórica.
- **Comportamiento:**
  - **Staging estricto:** `ALLOWED_ORIGIN` es obligatorio y no puede ser `*`; si falta, es `*` o inválido → configuración bloqueada con `503` y sin `Access-Control-Allow-Origin`; origen no permitido en `OPTIONS` o `POST` → `403` sin ACAO; origen permitido → `204` preflight/`200` normal con `Access-Control-Allow-Origin` exacto y `Vary: Origin`; peticiones backend sin `Origin` siguen permitidas si el origen configurado es válido; nunca se envía `Access-Control-Allow-Credentials`.
  - **Producción/local sin staging:** sin `ALLOWED_ORIGIN` conserva fallback `*` (compatibilidad); con origen explícito devuelve solo orígenes permitidos; no refleja orígenes ajenos; sin `Allow-Credentials`.
- **Integración:** `process-customer-interaction` e `intelligence-copilot` usan `evaluarCors(req)` antes de `OPTIONS`/método/handler y pasan `cors.cabeceras` a todas las respuestas (`respuestaJson`, `respuestaNoAutorizado`, errores controlados). Se registra solo el motivo de configuración inválida (sin secretos). No se modificaron otras Edge Functions.
- **Pruebas:** `tests/cors.test.ts` (6 pruebas) cubren compatibilidad con fallback `*`, origen único, orígenes múltiples, staging sin/config inválida/`*` → `503`, staging origen ajeno → `403`, preflight `OPTIONS`, métodos/headers, ausencia de `Allow-Credentials`, loopback local y rechazo de HTTP remoto/rutas/comodines.
- **Pendiente:** en staging configurar `APP_ENV=staging` y `ALLOWED_ORIGIN=https://<frontend-staging>` reales (sin valor inventado). Documentado en runbook y matriz.

---

## 11. F-27-07 y dependencias

- **Versiones de `@supabase/supabase-js`:**
  - `package.json`: `^2.49.4`; `package-lock.json` resuelto `2.49.4`.
  - `process-customer-interaction/index.ts`: `https://esm.sh/@supabase/supabase-js@2.49.4` (ya fijado).
  - `intelligence-copilot/index.ts`: `https://esm.sh/@supabase/supabase-js@2.49.4` (ya fijado).
  - `_shared/edge-auth.ts` y `_shared/telemetria.ts`: antes `@2`; **fijados a `@2.49.4` en Fase 2.8**.
  - `_shared/ai-proveedores.ts`, `_shared/customer-experience.ts`, `_shared/sanitizacion-ia.ts`: no importan `@supabase/supabase-js`; solo `sanitizacion-ia.ts` compartido y stdlib externo `zod@3.23.8` en el procesador.
- **`deno.lock`:** existe en la raíz; contiene integridad de `https://esm.sh/@supabase/supabase-js@2.49.4` y `esm.sh/zod`/stdlib usados, además del redirect `@2 → 2.118.0` requerido por funciones excluidas que aún usan `@2`. Como el perímetro CE ya usa 2.49.4, no fue necesario modificar el lockfile; no se regeneró para evitar arrastrar cambios de funciones fuera de alcance. Se documenta que los imports `@2` de funciones excluidas siguen fuera del alcance de F-27-07.
- **Compatibilidad:** Deno check `--no-lock` exit 0 en `cors.ts`, `edge-auth.ts`, `telemetria.ts`, `sanitizacion-ia.ts`, `customer-experience.ts`, `ai-proveedores.ts`, `process-customer-interaction/index.ts` e `intelligence-copilot/index.ts`; no se actualizó a la última versión ni se cambiaron paquetes npm.

---

## 12. Referencias documentales corregidas

- `docs/intelligence-dashboard/staging-requirements.md`: línea de rama/commit actualizada de `3750195` a **HEAD base `304dff1`**, indicando explícitamente que los cambios locales de Fases 2.4–2.6 no están en ese commit y requieren commit/empaquetado futuro aprobado. No se afirmó que `304dff1` contenga esas correcciones.
- `docs/intelligence-dashboard/deployment.md`: añadida sección de comportamiento de modelos IA (F-27-02), sin alterar el procedimiento de producción.
- `docs/intelligence-dashboard/security-and-privacy.md`: documentados CORS estricto de staging (`_shared/cors.ts`) y CSP staging generada con script, sin declarar validaciones remotas.
- `docs/intelligence-dashboard/staging-deployment-runbook.md`: actualizado con CORS (`APP_ENV=staging` + `ALLOWED_ORIGIN`), script de CSP staging, contrato H-25-02 y commit base/condición de commit ya de Fase 2.7/2.8.
- `docs/intelligence-dashboard/staging-validation-matrix.md`: filas INF-10/INF-11 actualizadas con el generador CSP y el comportamiento CORS estricto; todas las pruebas de staging siguen `PENDIENTE STAGING`.
- `docs/intelligence-dashboard/testing.md`: añadida cobertura Fase 2.8 y resultados finales.
- Informes históricos `privacy-security-audit-phase-2-3.md` a `phase-2-6.md` y `staging-readiness-audit-phase-2-7.md`: **no modificados**; sus dictámenes históricos se conservan.

---

## 13. Resultados de pruebas

| Validación | Resultado | Comparación línea base |
| --- | --- | --- |
| `npx vitest run tests/sanitizacionIA.test.ts tests/customerExperience.test.ts tests/customerExperiencePrivacyVersioning.test.ts tests/cors.test.ts tests/vercelCspStaging.test.ts` | **100/100 PASS** (5 archivos) | Antes 90/90; +10 pruebas Fase 2.8 |
| `npx vitest run` | **645 PASS / 2 fallos preexistentes** (647 total; 2 archivos fallidos: `ticketEmailTemplates.test.ts`, `transferService.test.ts`) | Antes 635 PASS / 2 fallos (637); +10 pruebas nuevas |
| `npm run build` | **exit 0** | PASS |
| `npx tsc -p tsconfig.app.json --noEmit` | **exit 2, 128 errores preexistentes**, 0 nuevos en archivos auditados | Igual baseline |
| `npm run lint` | **2 errores preexistentes** en `AuditDashboard.tsx:486,520`; 0 errores nuevos; sin warnings nuevos en archivos Fase 2.8 | Igual baseline |
| `deno check --no-lock` (8 módulos CE modificados/dependencias) | **exit 0** en todos | PASS |
| Verificación local script CSP (`--out /tmp/opencode/phase-2-8/vercel.staging.json`) | exit 0; CSP staging sin producción; SHA-256 de `vercel.json` sin cambio (`cd8bca...`) | PASS |
| Verificación de parche sobre copia temporal de HEAD | `git apply --check`/`git apply` OK; hashes de 32 archivos coinciden al 100 % | PASS |

No se corrigieron ni alteraron fallos ajenos al alcance. No se declararon PASS de pruebas no ejecutadas.

---

## 14. Riesgos residuales

- **Staging sin confirmar:** no hay project-ref, URL, credenciales, Auth/usuarios, respaldo/restauración ni proveedor IA de pruebas verificados; la ejecución real sigue bloqueada por información administrativa (heredado de 2.7).
- **CORS estricto depende de configuración:** si en staging no se define `APP_ENV=staging`, se conservaría el comportamiento legacy (fallback `*` si falta `ALLOWED_ORIGIN`). El runbook, matriz y pruebas exigen `APP_ENV=staging` + `ALLOWED_ORIGIN` explícito; verificar en despliegue real.
- **CSP staging:** el script no fija `STAGING_SUPABASE_URL` ni aplicación Vercel; la configuración generada debe integrarse en el flujo de despliegue de staging con autorización, sin tocar producción.
- **Modelo IA:** la disponibilidad/cuota del modelo elegido para staging no se verificó (no se permiten llamadas reales); el administrador debe decidir proveedor/modelo y cuota. El default OpenRouter sigue siendo `tencent/hy3:free`.
- **Triggers síncronos:** los triggers de captura en tickets/comentarios siguen ejecutándose en la transacción de negocio (riesgo de regresión de camino crítico si fallan/bloquean; validar en staging REG-01..04).
- **Sanitización heurística y salida copiloto:** la sanitización es reducción de riesgo, no anonimización completa; la respuesta final del copiloto no se re-sanitiza antes de devolverla (contexto/pregunta sí); validar en staging y decidir si se requiere capa posterior antes de producción.
- **Migración con bloqueo:** `DROP/ADD CONSTRAINT`/`ADD COLUMN` requieren ventana controlada; medir con volumen representativo en staging.
- **Dependencias fuera del perímetro:** funciones excluidas conservan imports `@supabase/supabase-js@2` sin patch fijo y `deno.lock` mantiene su redirect; no se tocaron por restricción de alcance.
- **Artefacto en `/tmp/opencode/`:** el parche y las verificaciones viven en almacenamiento temporal local; conservar copia fuera del repo si se requiere trazabilidad posterior. El working tree actual sigue siendo la fuente de verdad.

---

## 15. Requisitos pendientes para staging

1. Aprobar el conjunto/manifiesto y autorizar un commit/empaquetado futuro (no creado en esta fase).
2. Confirmar `STAGING_PROJECT_REF` y URL de staging distintos de `rpcivoqkuwwkyfmqprcz`, con organización/responsable.
3. Proveer credenciales dedicadas de staging (CLI, BD, anon, service_role, usuarios sintéticos) fuera del repo.
4. Tomar respaldo de staging y verificar restauración.
5. Verificar `pg_cron`, `pg_net`, `vault` y configurar secretos de Vault de staging.
6. Definir proveedor/modelo de IA de pruebas y fallback, cuota/límite y clave exclusiva; fijar `ia_experiencia_proveedor`/`ia_experiencia_modelo_*`.
7. Configurar `APP_ENV=staging` y `ALLOWED_ORIGIN` exacto del frontend staging en ambas Edge Functions.
8. Configurar frontend staging con variables `VITE_*` de staging y CSP generada con `scripts/vercel-csp-staging.mjs` usando la URL real de staging.
9. Configurar Auth/OTP y sink de correo de staging; mantener IMAP/integraciones productivas desactivadas.
10. Ejecutar la matriz `staging-validation-matrix.md` con autorización explícita; no iniciado.

---

## 16. Hashes del manifiesto y artefactos

| Artefacto | SHA-256 |
| --- | --- |
| `docs/intelligence-dashboard/consolidation-manifest-phase-2-8.md` | `9ea43785cac92c3c84650ab0f21884adeb0994dc2e535b97392a53cf049202bb` |
| `/tmp/opencode/phase-2-8/komanda-intelligence-dashboard-phase-2-8.patch` | `bd8b8f055c2da2119fd36cb15f9fd9a060d99dec81208ecad8d725d8f52f5a96` |
| `vercel.json` (sin cambios; verificación) | `cd8bcaf5a1e5fabffc3851fd42673405ca41eb3b07ebb6aada86643259d5fd20` |

El SHA-256 de este informe (`consolidation-audit-phase-2-8.md`) se reporta en la entrega final tras su creación, ya que no puede incluirse dentro de sí mismo.

---

## 17. Estado Git final

- Rama `feature/komanda-intelligence-dashboard`, HEAD `304dff12c8bdd43615f53929976678d714fbf5a9` (sin commits nuevos).
- Sin archivos staged.
- 16 archivos trackeados modificados y archivos no rastreados del perímetro Intelligence Dashboard (32 archivos del parche + 2 artefactos de auditoría 2.8 = 34 archivos de cambio local), más los cambios ajenos preexistentes del worktree IMAP que no se tocaron.
- Sin operaciones remotas, sin cambios en producción/staging, sin secretos añadidos y sin modificación de servicios IA excluidos, clasificación operativa, prioridades, categorías, SLA, estados, asignaciones, recepción de correo ni worktree IMAP.

---

## 18. Dictamen

# **APTO PARA APROBACIÓN DE EMPAQUETADO**

**Fundamento:** el conjunto acumulado de Fases 2.4–2.8 está inventariado, es reproducible mediante parche local verificado contra `HEAD` y conserva todas las correcciones de privacidad, versionado, idempotencia H-25-01 y permisos H-25-02. F-27-01 queda mitigado con manifiesto/parche local sin commit; F-27-02 resuelto documentalmente sin cambiar modelo; F-27-03 y F-27-04 resueltos con script CSP local y CORS estricto de staging con pruebas unitarias; F-27-07 corregido en el alcance CE; referencias documentales actualizadas. Las pruebas relevantes pasaron sin errores nuevos y no hay defectos críticos conocidos. Los pendientes de proyecto/credenciales/backup/configuración de staging están claramente identificados y bloquean únicamente la ejecución remota futura, no la aprobación del empaquetado local. No se creó commit ni se autorizó staging.
