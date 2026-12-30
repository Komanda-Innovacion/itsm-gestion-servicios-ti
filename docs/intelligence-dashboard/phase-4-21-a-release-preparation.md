# Fase 4.21-A — Preparación de artefactos, integración y migración para sanitizador 2.1

**Proyecto:** Komanda ITSM — Intelligence Dashboard

**Rama:** `feature/komanda-intelligence-dashboard`

**Fecha:** 2026-12-30

**Dictamen:** **APTO PARA REVISIÓN DE LIBERACIÓN** — artefactos locales y migración preparados y revisados estáticamente; liberación **no autorizada** ni ejecutada.

> **Alcance exclusivamente local.** No se consultó ni modificó producción, no se ejecutó la migración, no se modificó `knowledge_config` remoto, no se desplegaron Edge Functions ni Vercel, no se invocaron proveedores IA, no se procesaron jobs y no se realizaron operaciones Git de stage, commit, push o merge.

---

## 1. Resumen ejecutivo

La Fase 4.21-A dejó preparados y verificados localmente los artefactos necesarios para una futura liberación controlada de `SANITIZER_VERSION 2.1`:

- Se confirmó la integración funcional de `customer-interaction-processor.ts`, `sanitizacion-ia.ts`, `customer-experience.ts`, `process-customer-interaction` e `intelligence-copilot`; los dos puntos de entrada compilan con Deno y contienen las dependencias compartidas necesarias.
- Se confirmaron las versiones objetivo: `PROMPT_VERSION = 1.2`, `SCHEMA_VERSION = 1.1`, `SANITIZER_VERSION = 2.1` y `SANITIZER_VERSION_LEGACY = 1.0`.
- Se creó la migración nueva `supabase/migrations/20261230120000_update_customer_experience_processing_versions.sql`, que actualiza las tres claves de `knowledge_config` y los fallbacks de `public.customer_experience_processing_versions()` conservando `SECURITY DEFINER`, `search_path`, `REVOKE`/`GRANT` y `NOTIFY pgrst`. **No fue ejecutada.**
- Se añadieron 3 pruebas estáticas para la migración y se ejecutaron las validaciones locales: 5 archivos focales con **176/176 PASS**, suite completa **744 PASS y 2 fallos preexistentes ajenos**, build PASS, Deno check PASS, TypeScript focalizado PASS, oxlint 0 errores y `git diff --check` PASS.

El código quedó **preparado en el árbol de trabajo**, no integrado en commit ni desplegado. La revisión/aprobación de la migración, el commit autorizado y los prechecks de la Fase 4.20 siguen siendo obligatorios antes de cualquier liberación.

---

## 2. Estado inicial del repositorio

- **Rama activa:** `feature/komanda-intelligence-dashboard`.
- **Estado Git inicial:** múltiples archivos modificados y sin trackear de fases previas; todos preservados.
- **Restricción cumplida:** no se ejecutó `git add`, `git commit`, `git push` ni merge; no se tocó la rama/worktree IMAP.
- **Producción:** no consultada ni modificada.
- **Cambios locales preexistentes relevantes:** `sanitizacion-ia.ts`, `customer-experience.ts`, `ai-proveedores.ts`, `process-customer-interaction/index.ts`, `intelligence-copilot/index.ts`, `IntelligenceCopilot.tsx`, tipos de frontend, pruebas y documentación de fases 4.14–4.20.
- **Archivos sin trackear relacionados con esta fase:** `supabase/functions/_shared/customer-interaction-processor.ts`, `tests/customerInteractionJobSelection.test.ts`, `tests/sql/customer-experience/escenarios_reclamo_job_id.sql` y la migración `20261230050000_customer_experience_job_id_claim.sql` entre otros de fases previas. La nueva migración de esta fase también queda sin trackear hasta el commit autorizado.

---

## 3. Estado de `customer-interaction-processor.ts`

- **Archivo:** `supabase/functions/_shared/customer-interaction-processor.ts` (4,771 bytes; sin trackear en Git).
- **Por qué está sin trackear:** fue creado localmente en la Fase 4.7 como módulo compartido para selección determinista de trabajos por UUID (`job_id`) y no se incluyó en un commit porque las fases mantuvieron la prohibición de operaciones Git. No es un archivo borrado ni una versión obsoleta.
- **Consumidores confirmados:** `supabase/functions/process-customer-interaction/index.ts` lo importa para `interpretarSolicitudProcesador`, `reclamarTrabajo`, `parametrosReclamo` y tipos de reclamo; `tests/customerInteractionJobSelection.test.ts` lo prueba directamente.
- **Necesidad para la liberación:** sí forma parte del artefacto funcional esperado; soporta la prueba controlada de un único job mediante `{"job_id":"<UUID>"}` y evita que el procesador caiga a otro trabajo si el solicitado no es elegible.
- **Contenido:** sin constantes de versión; sin APIs de Deno a nivel de módulo; exporta `BATCH_SIZE_DEFAULT`, `BATCH_SIZE_MAX`, `esUuidValido`, `interpretarSolicitudProcesador`, `parametrosReclamo`, `reclamarTrabajo` y tipos asociados. No duplica el sanitizador ni implementa lógica de experiencia.
- **Integración en árbol de trabajo:** verificada por importaciones, pruebas y `deno check` de la Edge Function consumidora. No se modificó su contenido en esta fase.
- **Dependencias relacionadas sin trackear:** `tests/customerInteractionJobSelection.test.ts` y `tests/sql/customer-experience/escenarios_reclamo_job_id.sql`, además de la migración `20261230050000_customer_experience_job_id_claim.sql`. Deben incluirse en el artefacto/commit aprobado si corresponden al alcance de liberación.

No se asumió que estos archivos estén listos para producción solo por estar en el árbol local; requieren revisión y commit autorizado en la fase de liberación.

---

## 4. Archivos creados y modificados en esta fase

Creados:

- `supabase/migrations/20261230120000_update_customer_experience_processing_versions.sql`
- `docs/intelligence-dashboard/phase-4-21-a-release-preparation.md`

Modificados en esta fase:

- `tests/customerExperiencePrivacyVersioning.test.ts` (3 pruebas estáticas para la migración nueva)

Revisados sin cambios funcionales:

- `supabase/functions/_shared/sanitizacion-ia.ts`
- `supabase/functions/_shared/customer-experience.ts`
- `supabase/functions/_shared/customer-interaction-processor.ts`
- `supabase/functions/process-customer-interaction/index.ts`
- `supabase/functions/intelligence-copilot/index.ts`
- `supabase/functions/_shared/ai-proveedores.ts`
- `supabase/functions/_shared/edge-auth.ts`
- `supabase/functions/_shared/cors.ts`
- `supabase/functions/_shared/telemetria.ts`
- `supabase/config.toml` (revisado: `verify_jwt = true` para ambas funciones; sin cambios)
- `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql` (revisada como fuente histórica; sin cambios)
- `deno.lock` (sin cambios)

No se modificó código funcional ni migraciones históricas; no se alteró clasificación operativa, SLA, categorías, prioridades, estados, RLS, contrato de evidencias ni comportamiento determinista del copiloto.

---

## 5. Componentes y dependencias verificadas

### 5.1 Mapa de imports y bundle

| Componente | Importa / depende de | Incluido en bundle |
|---|---|---|
| `process-customer-interaction/index.ts` | `edge-auth.ts`, `cors.ts`, `telemetria.ts`, `ai-proveedores.ts`, `customer-interaction-processor.ts`, `customer-experience.ts` (que importa `sanitizacion-ia.ts`) | `process-customer-interaction` |
| `intelligence-copilot/index.ts` | `edge-auth.ts`, `cors.ts`, `telemetria.ts`, `ai-proveedores.ts`, `customer-experience.ts` (que importa `sanitizacion-ia.ts`) | `intelligence-copilot` |
| `customer-experience.ts` | `sanitizacion-ia.ts` | Ambos bundles |
| `ai-proveedores.ts` | `sanitizacion-ia.ts` para sanitizar detalles de error | Ambos bundles |
| `customer-interaction-processor.ts` | Sin dependencias de Deno a nivel de módulo | Bundle de `process-customer-interaction` |

### 5.2 Verificaciones de privacidad e integración

- `prepararAnalisisComunicacion()` sanitiza contenido y categoría antes de construir el payload al proveedor; `process-customer-interaction` no llama a `analizarConFallback`/`llamadaChatIA` si falla.
- `validarAnalisisComunicacion()` valida y `sanitizarAnalisisDerivado()` re-sanitiza campos textuales y evidencias antes de persistir; `sanitizarRespuestaCopilotoIA()` protege la salida textual del proveedor en el copiloto.
- Los errores de privacidad usan códigos técnicos (`entrada_invalida`, `error_interno_sanitizacion`, `residuo_sensible_detectado`); los logs usan `sanitizarErrorParaRegistro` o solo el código.
- Las pruebas de integración de Fase 4.19 y las pruebas focalizadas de Fase 4.21-A confirman que no existen rutas alternativas en los flujos revisados.
- `supabase/config.toml` mantiene `verify_jwt = true` en `[functions.process-customer-interaction]` e `[functions.intelligence-copilot]`; no se modificó.

---

## 6. Versiones verificadas

### 6.1 Matriz de versiones

| Constante / clave | Valor local verificado | Uso | Estado |
|---|---|---|---|
| `PROMPT_VERSION` | `1.2` | `customer-experience.ts`, payload de `process-customer-interaction` | Consistente |
| `SCHEMA_VERSION` | `1.1` | `customer-experience.ts`, contrato de evidencia | Consistente |
| `SANITIZER_VERSION` | `2.1` | `sanitizacion-ia.ts`, payload del procesador | Consistente |
| `SANITIZER_VERSION_LEGACY` | `1.0` | Compatibilidad con versiones anteriores | Consistente |
| `ia_experiencia_prompt_version` | Configuración histórica `1.1` → migración nueva `1.2` | `knowledge_config` / RPC de versiones | Preparado para revisión; no aplicado |
| `ia_experiencia_schema_version` | Histórico `1.0` → nuevo `1.1` | `knowledge_config` / RPC de versiones | Preparado para revisión; no aplicado |
| `ia_experiencia_sanitizer_version` | Histórico `2.0` → nuevo `2.1` | `knowledge_config` / RPC de versiones | Preparado para revisión; no aplicado |

### 6.2 Referencias residuales a versiones anteriores

Se revisaron las referencias locales y se clasificaron así:

- **Históricos legítimos:** migración `20261229210000_customer_experience_privacy_versioning.sql` (definición original de config/fallbacks `1.1/1.0/2.0`), documentación de fases 4.14–4.20 y fixtures SQL de pruebas de versionado. No se editan porque documentan la transición histórica.
- **Fallbacks pendientes de actualización:** los fallbacks de `public.customer_experience_processing_versions()` se actualizan en la migración nueva de esta fase (`1.2/1.1/2.1`).
- **Configuración a cambiar mediante migración:** las tres filas de `knowledge_config` se actualizan en la misma migración nueva; no se modificó ningún valor remoto.
- **Código funcional activo:** ambos puntos de entrada y módulos compartidos usan las constantes actuales `1.2/1.1/2.1`; no se encontraron referencias activas a versiones anteriores fuera de los históricos/fallbacks mencionados.

Los 7 análisis históricos permanecen intactos; no se recalcularon ni se modificaron.

---

## 7. Migración SQL preparada

### 7.1 Archivo y disponibilidad del nombre

- **Archivo creado:** `supabase/migrations/20261230120000_update_customer_experience_processing_versions.sql`.
- Se comprobó previamente que no existía otra migración con ese identificador en `supabase/migrations/`.
- **No se ejecutó** contra Supabase local ni remoto.

### 7.2 Contenido y comportamiento

La migración:

1. Realiza `INSERT ... ON CONFLICT (clave) DO UPDATE` sobre `public.knowledge_config` únicamente para:
   - `ia_experiencia_prompt_version` = `'1.2'`
   - `ia_experiencia_schema_version` = `'1.1'`
   - `ia_experiencia_sanitizer_version` = `'2.1'`
2. Actualiza el valor y conserva `tipo`/`descripcion` existentes si están presentes; si la fila no existe, inserta valores por defecto `'texto'` y descripción. También actualiza `updated_at = now()`.
3. Redefine `public.customer_experience_processing_versions()` mediante `CREATE OR REPLACE FUNCTION` conservando:
   - `RETURNS TABLE (prompt_version text, schema_version text, sanitizer_version text)`
   - `LANGUAGE sql`, `STABLE`, `SECURITY DEFINER`
   - `SET search_path = pg_catalog, public`
   - Fallbacks `'1.2'`, `'1.1'`, `'2.1'`
4. Conserva los privilegios mínimos:
   - `REVOKE ALL ON FUNCTION public.customer_experience_processing_versions() FROM PUBLIC, anon, authenticated;`
   - `GRANT EXECUTE ON FUNCTION public.customer_experience_processing_versions() TO service_role;`
5. Termina con `NOTIFY pgrst, 'reload schema';`.

### 7.3 Validación estática

Se añadieron pruebas estáticas en `tests/customerExperiencePrivacyVersioning.test.ts` y se revisó manualmente la migración:

- Claves y valores objetivo correctos y coincidentes con las constantes del código.
- Upsert idempotente por `clave`; no elimina configuraciones ajenas.
- Función con firma, lenguaje, volatilidad, `SECURITY DEFINER`, `search_path`, `REVOKE`/`GRANT` y `NOTIFY pgrst` esperados.
- Fallbacks de la función actualizados a `1.2 / 1.1 / 2.1`.
- Sin `DELETE`, `TRUNCATE`, `DROP`, `ALTER TABLE`, `CREATE POLICY`, `cron.schedule`/`unschedule`, `reprocesar_customer_experience` ni cambios a tablas de análisis/jobs/alertas/tickets.
- Sin activación de `ia_experiencia_habilitado`.
- Delimitadores `$$` balanceados y estructura SQL revisada estáticamente (no se ejecutó contra PostgreSQL).

### 7.4 Compatibilidad con la estructura existente

La definición de `public.knowledge_config` se confirmó localmente en `supabase/migrations/20260720000002_ai_assistant_tables.sql`: `clave VARCHAR(100) NOT NULL UNIQUE`, `valor TEXT NOT NULL`, `tipo VARCHAR(50)`, `descripcion TEXT`, `updated_at TIMESTAMPTZ`. La definición original de la función se confirmó en `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`. No se inventó estructura ni se consultó producción.

---

## 8. Validaciones de Edge Functions

- **`process-customer-interaction`:** Deno check PASS; importa `customer-interaction-processor.ts`, `customer-experience.ts`, `sanitizacion-ia.ts` (vía customer-experience), `ai-proveedores.ts`, `edge-auth.ts`, `cors.ts` y `telemetria.ts`. No hay imports rotos.
- **`intelligence-copilot`:** Deno check PASS; importa `customer-experience.ts`, `sanitizacion-ia.ts` (vía customer-experience), `ai-proveedores.ts`, `edge-auth.ts`, `cors.ts` y `telemetria.ts`. No hay imports rotos.
- **Bundles preparados localmente:** las funciones contienen las dependencias compartidas actuales y las constantes `1.2 / 1.1 / 2.1`; no se desplegaron ni se usó `supabase functions deploy`, `--all` ni cambios de `verify_jwt`.
- **`verify_jwt = true`:** confirmado en `supabase/config.toml` para ambas funciones.

---

## 9. Resultados de pruebas y validaciones técnicas

### 9.1 Pruebas focalizadas

Comando ejecutado sobre los 5 archivos focales:

- `tests/sanitizacionIA.test.ts`
- `tests/customerExperience.test.ts`
- `tests/customerExperiencePrivacyVersioning.test.ts`
- `tests/intelligenceCopilot.test.ts`
- `tests/customerInteractionJobSelection.test.ts`

Resultado: **176/176 PASS** (5 archivos). Incluye las 3 pruebas nuevas de validación estática de la migración.

### 9.2 Suite completa

Resultado: **744 PASS, 2 fallos preexistentes ajenos al alcance** (746 total):

- `tests/ticketEmailTemplates.test.ts` — expectativa de URL del portal distinta a la implementación existente (preexistente).
- `tests/transferService.test.ts` — `items[0]` indefinido en prueba de aprobaciones (preexistente).

No se corrigieron por estar fuera del alcance y no relacionados con Customer Experience Intelligence.

### 9.3 Lint, TypeScript, build, Deno y diff

- **Oxlint sobre archivos relacionados/modificados:** **0 errores**; advertencias preexistentes de variables/catch no usados, sin advertencias nuevas de esta fase.
- **TypeScript focalizado `--strict`:** PASS en `sanitizacion-ia.ts`, `customer-experience.ts` y `customer-interaction-processor.ts`.
- **Build de producción (`npm run build`):** **PASS**.
- **Deno check (`deno check --no-lock`)**: **PASS** en `process-customer-interaction/index.ts` e `intelligence-copilot/index.ts`; `deno.lock` permaneció sin cambios.
- **`git diff --check`:** **PASS**.

---

## 10. Riesgos y dependencias pendientes

1. **Archivos sin trackear:** `customer-interaction-processor.ts`, su prueba, migraciones previas y la migración nueva no están integrados en un commit; el commit/artefacto autorizado deberá incluirlos antes de cualquier despliegue.
2. **Migración no ejecutada:** la actualización de `knowledge_config` y fallback debe revisarse y aplicarse solo en una ventana autorizada; hasta entonces el código local `2.1` no coincide con la configuración histórica conocida `2.0`.
3. **Estado de producción no verificado:** los prechecks de Fase 4.20 (IA `false`, cron `0`, jobs, locks, respaldo, versiones desplegadas, `verify_jwt`) deben ejecutarse de solo lectura antes de liberar.
4. **Sincronización de despliegue:** desplegar funciones y aplicar la migración en la misma ventana con IA apagada; no habilitar IA antes de verificar coincidencia de versiones.
5. **Rollback:** depende de conservar artefacto/versión previa de Edge Functions y valores previos de configuración; no debe revertirse datos ni análisis automáticamente.
6. **Validación humana y calibración:** siguen pendientes como limitaciones globales del sistema; no se resuelven con esta preparación técnica.
7. **Frontend:** cambios locales de UI del copiloto requieren despliegue Vercel autorizado en la misma ventana o posterior; son compatibles hacia atrás.
8. **Prueba controlada:** requiere autorización separada del UUID del job, del gasto/proveedor y de la activación temporal de IA; no debe ejecutarse en esta fase.

---

## 11. Checklist para revisión y aprobación

- [ ] Revisión de código del artefacto completo, incluidos `_shared/customer-interaction-processor.ts` y `_shared/{sanitizacion-ia,customer-experience,ai-proveedores}.ts`.
- [ ] Revisión de la migración `20261230120000_update_customer_experience_processing_versions.sql` por responsable técnico/BD.
- [ ] Confirmación de que el nombre/timestamp de migración no colisiona en el historial remoto autorizado (`supabase migration list` en fase de liberación).
- [ ] Ejecución local reproducible de pruebas focalizadas, suite, lint, TypeScript focalizado, build, Deno check y `git diff --check`.
- [ ] Revisión de que no hubo cambios en clasificación operativa, SLA, categorías, prioridades, estados, RLS, contrato de evidencias, `classifyWithAI()`, `calculate_ticket_priority`, análisis históricos ni jobs.
- [ ] Integración en commit autorizado y preparación del artefacto de liberación (no realizado en esta fase).
- [ ] Confirmación de prechecks obligatorios de Fase 4.20: proyecto, respaldo, IA/cron apagados, sin processing/locks, versiones, `verify_jwt`, dead-letter intacto.
- [ ] Autorización explícita para ejecutar migración y desplegar Edge Functions/Vercel en fase posterior.
- [ ] Autorización separada para la prueba controlada de un único job y para cualquier reprocesamiento histórico futuro.

---

## 12. Confirmación de integridad

Se confirma expresamente que en Fase 4.21-A:

- **Producción no fue consultada ni modificada.**
- **La migración fue preparada localmente y no fue ejecutada** contra Supabase local ni remoto.
- **`knowledge_config` no fue modificada remotamente.**
- **No se desplegaron Edge Functions** (`process-customer-interaction` e `intelligence-copilot` permanecen sin despliegue nuevo).
- **No se desplegó Vercel** ni frontend.
- **No se invocaron proveedores de IA.**
- **No se procesaron, reclamaron, reintentaron ni modificaron jobs.**
- **IA y cron permanecen sin cambios.**
- **Los análisis históricos permanecen intactos** (7 análisis; no consultados ni recalculados).
- **No se modificaron RPC en producción, tablas, RLS, SLA, categorías, prioridades, estados ni clasificación operativa.**
- **No se leyeron ni imprimieron secretos, tokens, JWT ni credenciales.**
- **No se realizaron operaciones Git remotas, stage, commit, push ni merge**; se preservaron los cambios locales preexistentes y `deno.lock` permaneció sin cambios.
- **No se inició la Fase 4.21-B ni se realizó liberación en producción.**

---

## Dictamen final

**APTO PARA REVISIÓN DE LIBERACIÓN.** Los artefactos, la integración local del procesador, las pruebas y la migración nueva están preparados y validados localmente. La aprobación de esta fase no autoriza el despliegue ni la ejecución de la migración; la liberación queda pendiente de revisión, commit autorizado, prechecks y autorización expresa en una fase posterior.
