# Fase 4.20 — Preparación de liberación controlada del sanitizador 2.1

**Proyecto:** Komanda ITSM — Intelligence Dashboard

**Rama de trabajo:** `feature/komanda-intelligence-dashboard`

**Fecha:** 2026-12-30

**Resultado de la fase:** **APTO CON OBSERVACIONES** — plan técnico preparado y viable; liberación **NO autorizada** ni ejecutada.

> **Alcance exclusivamente documental y local.** Esta fase no consultó ni modificó producción, no modificó `knowledge_config`, no ejecutó migraciones, no desplegó Edge Functions ni Vercel, no habilitó IA ni cron, no procesó jobs, no invocó proveedores IA y no realizó stage, commit, push ni merge.

---

## 1. Resumen ejecutivo

La versión `SANITIZER_VERSION = 2.1`, junto con `PROMPT_VERSION = 1.2` y `SCHEMA_VERSION = 1.1`, está validada localmente en los flujos de Customer Experience Intelligence e Intelligence Copilot (Fases 4.18 y 4.19). Sin embargo, la liberación requiere coordinar tres planos:

1. **Código de Edge Functions:** desplegar individualmente `process-customer-interaction` (que incluye el sanitizador y el contrato de experiencia) e `intelligence-copilot` (sanitización de entrada/salida del copiloto).
2. **Configuración SQL de versiones objetivo:** actualizar `knowledge_config` desde `1.1 / 1.0 / 2.0` a `1.2 / 1.1 / 2.1`, y armonizar el fallback de `customer_experience_processing_versions()`, mediante una migración futura revisada y autorizada.
3. **Frontend:** desplegar en Vercel los cambios locales del copiloto (`IntelligenceCopilot.tsx` y tipos asociados) en la misma ventana o de forma compatible, sin bloquear el backend.

El plan recomendado es una **ventana coordinada con la IA desactivada y el cron desprogramado**, desplegando primero las funciones nuevas, aplicando inmediatamente la migración de versiones, verificando que el objetivo SQL coincide con el código y manteniendo la IA apagada hasta la prueba controlada de un único job, que requerirá autorización expresa en una fase posterior.

**Decisión de esta fase:** **APTO CON OBSERVACIONES** para continuar a una fase de liberación controlada autorizada. El plan es técnicamente viable, pero la liberación no está autorizada y quedan prechecks obligatorios y una migración de configuración pendiente de preparar/aprobar en esa fase futura.

---

## 2. Estado de la versión 2.1

### 2.1 Validaciones ya realizadas (Fases 4.18 y 4.19)

| Validación | Resultado local |
|---|---|
| Pruebas focalizadas `sanitizacionIA`, `customerExperience`, `customerExperiencePrivacyVersioning`, `intelligenceCopilot` | **160/160 PASS** |
| Suite completa Vitest | **741 PASS**, 2 fallos preexistentes ajenos al alcance (`ticketEmailTemplates`, `transferService`) |
| Oxlint sobre archivos modificados | **0 errores**; advertencias preexistentes |
| TypeScript focalizado `--strict` | **PASS** |
| TypeScript app completo | Errores preexistentes en `transferService.ts` y `transferStatsService.ts`, fuera del alcance |
| Build de producción | **PASS** |
| Deno check de las dos Edge Functions involucradas | **PASS** (Deno 2.9.10) |
| `git diff --check` | **PASS** |
| Revisión de residuos sensibles | Solo datos sintéticos; sin secretos reales |

### 2.2 Estado local verificado

- Rama activa: `feature/komanda-intelligence-dashboard`.
- `SANITIZER_VERSION = "2.1"` en `supabase/functions/_shared/sanitizacion-ia.ts`.
- `PROMPT_VERSION = "1.2"` y `SCHEMA_VERSION = "1.1"` en `supabase/functions/_shared/customer-experience.ts`.
- `SANITIZER_VERSION_LEGACY = "1.0"`.
- `VERSIONES_ACTUALES = { prompt_version: "1.2", schema_version: "1.1", sanitizer_version: "2.1" }`.
- `supabase/config.toml` declara `verify_jwt = true` para `process-customer-interaction` e `intelligence-copilot`.
- Los cambios de código locales de las fases previas **no están integrados en un commit**; algunos archivos requeridos están sin trackear (por ejemplo `_shared/customer-interaction-processor.ts` y migraciones locales). La integración/commit autorizado será un precheck de la futura liberación.

### 2.3 Estado conocido de producción (referencia histórica, NO re-verificado en esta fase)

Según la documentación de fases previas (4.7, 4.11, 4.15, 4.17), el estado conocido de producción es:

- Proyecto Supabase `rpcivoqkuwwkyfmqprcz` (us-west-2).
- `process-customer-interaction` v6 ACTIVE y `intelligence-copilot` v4 ACTIVE, con `verify_jwt = true`.
- `ia_experiencia_habilitado = false`, cron `0`, sin locks activos.
- 7 análisis históricos con versiones `1.1 / 1.0 / 2.0`.
- `knowledge_config` con versiones objetivo `1.1 / 1.0 / 2.0`.

**Estos datos no fueron consultados en esta fase y deben re-verificarse en los prechecks de la futura liberación.** No se asume que el estado local equivalga al estado desplegado.

---

## 3. Componentes involucrados y matriz de liberación

### 3.1 Matriz de componentes

| # | Componente | Archivo / recurso | Versión / estado actual | Versión / estado objetivo | Dependencias | Operación futura | Orden recomendado | Validación necesaria | Riesgo de incompatibilidad |
|---|---|---|---|---|---|---|---|---|---|
| A | Sanitizador compartido | `supabase/functions/_shared/sanitizacion-ia.ts` | Local `2.1`; producción empaquetada en v6 anterior | `2.1` en ambos bundles | Se importa desde `customer-experience.ts`; se empaqueta con las Edge Functions | Incluido en despliegue de funciones; no se despliega por separado | 1 (junto con D/E) | Pruebas de privacidad, Deno check, build, hash del artefacto, verificación de versión en payload | Alto si se despliega sin actualizar configuración objetivo o con funciones desincronizadas |
| B | Contrato Customer Experience | `supabase/functions/_shared/customer-experience.ts` | Local `1.2 / 1.1 / 2.1`; producción conocida `1.1 / 1.0 / 2.0` | `1.2 / 1.1 / 2.1` | Importa `sanitizacion-ia.ts`; usado por D y E; expone `sanitizarRespuestaCopilotoIA`, `prepararAnalisisComunicacion`, `validarAnalisisComunicacion`, `construirContextoCopiloto`, `construirMensajeUsuarioCopiloto` | Empaquetado en despliegue de D y E | 1 (junto con D/E) | Pruebas focalizadas, Deno check, validación de contratos de evidencia/versión | Alto si el payload nuevo llega a SQL con configuración objetivo vieja |
| C | Contrato del procesador | `supabase/functions/_shared/customer-interaction-processor.ts` | Local presente (archivo sin trackear en Git) | Incluido en bundle | Usado por D; implementa selección determinista por `job_id` | Empaquetado con D; no se despliega por separado | 1 (con D) | Pruebas `customerInteractionJobSelection`, revisión de archivo en artefacto | Medio si el archivo no se integra al commit/artefacto de liberación |
| D | Procesador de interacciones | `supabase/functions/process-customer-interaction/index.ts` | Producción conocida v6 (pre-4.13/4.18); local actualizado con sanitizador 2.1 y contrato `1.2/1.1` | Nueva versión individual con `2.1` | `_shared/{sanitizacion-ia,customer-experience,customer-interaction-processor,ai-proveedores,edge-auth,cors,telemetria}.ts`; lee `knowledge_config` y RPC de cola | Despliegue individual con Supabase CLI en ventana autorizada; `verify_jwt = true` | 2 (después de preparar artefacto y antes de configurar/activar) | Deno check, build, pruebas, verificar ACTIVE, `verify_jwt`, respuesta sin job/IA deshabilitada, payload de prueba | Alto si se despliega después de cambiar configuración dejando una ventana con función vieja; medio con IA apagada y cron 0 |
| E | Intelligence Copilot | `supabase/functions/intelligence-copilot/index.ts` | Producción conocida v4; local con `sanitizarRespuestaCopilotoIA()` | Nueva versión individual con validación de salida | `_shared/{customer-experience,sanitizacion-ia,ai-proveedores,edge-auth,cors,telemetria}.ts`; RPC de experiencia | Despliegue individual con Supabase CLI en ventana autorizada; `verify_jwt = true` | 3 (misma ventana, después o junto con D) | Deno check, pruebas de copiloto, verificar ACTIVE/`verify_jwt`, prueba determinista con IA off y prueba controlada con IA on autorizada | Medio: si queda v4, no protege salida del modelo; no afecta versionado de análisis |
| F | Configuración de versiones SQL | `knowledge_config` + `public.customer_experience_processing_versions()` (migración histórica `20261229210000_customer_experience_privacy_versioning.sql`) | Producción conocida: `1.1 / 1.0 / 2.0`; fallback histórico igual | `1.2 / 1.1 / 2.1` en filas y fallback de la función | Leída por `registrar_customer_interaction`, `completar_customer_interaction_job`, `encolar_interacciones_historicas`, `reprocesar_customer_experience`, `customer_experience_analyses_obsoletas` | Migración **nueva** futura o actualización SQL autorizada; no ejecutada en esta fase | 4 (inmediatamente después de D/E, misma ventana, IA `false`, cron `0`) | Aplicación idempotente revisada, lectura de las tres llaves, `customer_experience_processing_versions()` devuelve `1.2/1.1/2.1`, `NOTIFY pgrst` | Alto: desfase con Edge produce análisis no vigentes, reencolados o marcas obsoletas |
| G | Frontend / consumidores | `src/components/intelligence-dashboard/IntelligenceCopilot.tsx`, `src/types/customerExperience.ts`, `src/services/customerExperienceService.ts` (consumidor) | Cambios locales pendientes de despliegue; componentes existentes desplegados | Versión frontend con tarjetas `undetermined` / `insufficient_evidence` y tipos compatibles | Consume `intelligence-copilot`; no modifica SQL ni contratos de escritura | Build y despliegue Vercel en ventana autorizada | 5 (misma ventana o posterior, compatible en ambos sentidos) | Build, pruebas UI/servicio, verificación de respuesta real con RPC/Edge | Bajo: campos nuevos opcionales; frontend antiguo ignora campos extra y frontend nuevo muestra `No disponible` si faltan |

### 3.2 Dependencias compartidas incluidas en los bundles

Ambas Edge Functions empaquetan módulos `_shared` locales. El artefacto de liberación debe incluir las versiones locales actuales de:

- `supabase/functions/_shared/sanitizacion-ia.ts`
- `supabase/functions/_shared/customer-experience.ts`
- `supabase/functions/_shared/customer-interaction-processor.ts`
- `supabase/functions/_shared/ai-proveedores.ts`
- `supabase/functions/_shared/edge-auth.ts`
- `supabase/functions/_shared/cors.ts`
- `supabase/functions/_shared/telemetria.ts`

No se requieren cambios en `supabase/config.toml` (`verify_jwt = true` ya está declarado), `deno.lock` (mantener sin cambios), migraciones históricas aplicadas ni `vercel.json`.

### 3.3 Componentes que NO requieren liberación

No requieren cambios ni despliegue en esta liberación:

- `classifyWithAI()`, `calculate_ticket_priority`, triggers/clasificación operativa de tickets.
- Categorías, prioridades, SLA, estados de tickets.
- RPC/tablas/RLS fuera del cambio puntual de configuración de versiones propuesto.
- Contrato de evidencias `1.2 / 1.1` (ya definido localmente en `customer-experience.ts`).
- Migraciones históricas aplicadas; no se edita `20261229210000_customer_experience_privacy_versioning.sql`.
- Los paquetes de evaluación humana de Fase 4.17.
- Funciones de IA fuera del perímetro de experiencia (`ai-chat`, `ai-portal-chat`, `eos-ai`, etc.).

---

## 4. Plan de actualización de versiones

### 4.1 Valores actuales y objetivo

| Clave / constante | Dónde vive | Actual local | Actual conocido en SQL | Objetivo |
|---|---|---|---|---|
| `PROMPT_VERSION` | `supabase/functions/_shared/customer-experience.ts` | `1.2` | `knowledge_config.ia_experiencia_prompt_version = '1.1'` | `1.2` |
| `SCHEMA_VERSION` | `supabase/functions/_shared/customer-experience.ts` | `1.1` | `knowledge_config.ia_experiencia_schema_version = '1.0'` | `1.1` |
| `SANITIZER_VERSION` | `supabase/functions/_shared/sanitizacion-ia.ts` | `2.1` | `knowledge_config.ia_experiencia_sanitizer_version = '2.0'` | `2.1` |
| `SANITIZER_VERSION_LEGACY` | `supabase/functions/_shared/sanitizacion-ia.ts` | `1.0` | — | `1.0` (sin cambio) |

`process-customer-interaction` construye el payload del análisis con estas constantes. La función SQL `customer_experience_processing_versions()` lee las tres llaves de `knowledge_config` y usa fallbacks históricos `1.1 / 1.0 / 2.0`.

### 4.2 Cambio futuro propuesto (NO ejecutado)

En la fase de liberación autorizada, crear una **migración nueva** (no editar la histórica) mediante `supabase migration new` o el procedimiento aprobado, que:

1. Haga upsert de las tres llaves de `knowledge_config` a `1.2 / 1.1 / 2.1`, conservando tipo/descripción y actualizando `updated_at`.
2. Actualice los valores de fallback de `public.customer_experience_processing_versions()` a `1.2 / 1.1 / 2.1`, manteniendo `SECURITY DEFINER`, `search_path`, `REVOKE`/`GRANT` actuales.
3. Termine con `NOTIFY pgrst, 'reload schema'`.
4. No modifique análisis históricos, jobs, alertas, tablas de tickets, categorías, SLA ni RLS.
5. No habilite IA ni programe cron.

Propuesta de SQL a revisar en la fase de liberación (no creada ni aplicada en Fase 4.20):

```sql
-- Propuesta documental; NO ejecutar en Fase 4.20.
INSERT INTO public.knowledge_config (clave, valor, tipo, descripcion) VALUES
  ('ia_experiencia_prompt_version', '1.2', 'texto', 'Versión de prompt objetivo para análisis de experiencia'),
  ('ia_experiencia_schema_version', '1.1', 'texto', 'Versión de esquema JSON objetivo para análisis de experiencia'),
  ('ia_experiencia_sanitizer_version', '2.1', 'texto', 'Versión del sanitizador objetivo para análisis de experiencia')
ON CONFLICT (clave) DO UPDATE SET
  valor = EXCLUDED.valor,
  updated_at = now();

CREATE OR REPLACE FUNCTION public.customer_experience_processing_versions()
RETURNS TABLE (prompt_version text, schema_version text, sanitizer_version text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    COALESCE(
      (SELECT NULLIF(btrim(kc.valor), '') FROM public.knowledge_config kc
        WHERE kc.clave = 'ia_experiencia_prompt_version'),
      '1.2'
    ),
    COALESCE(
      (SELECT NULLIF(btrim(kc.valor), '') FROM public.knowledge_config kc
        WHERE kc.clave = 'ia_experiencia_schema_version'),
      '1.1'
    ),
    COALESCE(
      (SELECT NULLIF(btrim(kc.valor), '') FROM public.knowledge_config kc
        WHERE kc.clave = 'ia_experiencia_sanitizer_version'),
      '2.1'
    );
$$;

REVOKE ALL ON FUNCTION public.customer_experience_processing_versions()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.customer_experience_processing_versions()
  TO service_role;

NOTIFY pgrst, 'reload schema';
```

La versión exacta de la migración y su timestamp deben asignarse en la fase autorizada; no se crea archivo de migración en esta fase.

### 4.3 Validaciones que comparan versiones y efectos

- `registrar_customer_interaction` consulta `customer_experience_processing_versions()` para decidir si ya existe un análisis vigente y/o encolar trabajo con la terna objetivo.
- `completar_customer_interaction_job` persiste las versiones declaradas por el payload (con fallback a la versión del trabajo / `1.0`) y establece `sanitizer_version` en la clave única.
- `encolar_interacciones_historicas`, `reprocesar_customer_experience` y `customer_experience_analyses_obsoletas` comparan la terna de cada análisis contra la configuración objetivo.
- Con IA deshabilitada (`ia_experiencia_habilitado = false`), `registrar_customer_interaction` deja nuevas interacciones en `skipped` y no encola trabajos; por tanto, la ventana de cambio de configuración con IA apagada no debe procesar jobs.
- Si se desplegara una Edge antigua contra configuración nueva, escribiría payloads con versiones anteriores (`1.1/1.0/2.0` o legacy `1.0`) y sus análisis quedarían no vigentes/obsoletos; por eso el código nuevo debe desplegarse en la misma ventana coordinada antes de cualquier activación.
- Si se desplegara la Edge nueva contra configuración vieja y se habilitara IA, los análisis nuevos quedarían marcados como no vigentes frente a la terna objetivo vieja y podrían reencolarse; por eso la configuración debe actualizarse en la misma ventana antes de habilitar IA.

### 4.4 Análisis históricos

Los 7 análisis históricos `1.1 / 1.0 / 2.0` no se modifican ni se recalculan en la liberación. Al cambiar la terna objetivo a `1.2 / 1.1 / 2.1`, quedarán no vigentes para reutilización (comportamiento ya previsto por `esAnalisisVigente` y `customer_experience_analyses_obsoletas`), pero seguirán siendo legibles. El reprocesamiento histórico es una operación separada que requiere autorización explícita y no se programa automáticamente.

### 4.5 Orden entre configuración y despliegue

La recomendación es **no separar ambos pasos por una ventana larga**:

1. Congelar estado con IA `false`, cron `0`, sin jobs `processing` ni locks.
2. Desplegar `process-customer-interaction` nuevo y `intelligence-copilot` nuevo (individualmente).
3. Aplicar inmediatamente la migración de configuración de versiones.
4. Verificar que el objetivo SQL y las constantes desplegadas coinciden.
5. Solo entonces, en fase autorizada distinta, realizar la prueba controlada de un único job.

Con IA apagada y cron desprogramado, una ventana breve entre despliegue y configuración no encola ni procesa trabajos; aun así se recomienda misma ventana y verificación inmediata. **No habilitar IA antes de completar los pasos 2, 3 y 4.**

---

## 5. Estrategia de liberación controlada

Secuencia propuesta (todas las operaciones remotas requieren autorización expresa en la fase de liberación; **nada de esto se ejecutó en Fase 4.20**):

1. **Preparación de archivos y artefactos:** confirmar rama/commit aprobado, incluir todos los archivos locales necesarios (incluido `customer-interaction-processor.ts` sin trackear), revisar diff y ejecutar validaciones locales (pruebas focalizadas, Deno check, build, lint, git diff --check).
2. **Verificación de dependencias y prechecks:** ejecutar la lista de la sección 6; confirmar proyecto `rpcivoqkuwwkyfmqprcz`, IA `false`, cron `0`, sin jobs `processing` ni locks, respaldo recuperable y función `customer_experience_processing_versions()` actual.
3. **Ventana coordinada:** con IA/cron congelados, desplegar individualmente `process-customer-interaction` y `intelligence-copilot` (sin `--all`), verificando `verify_jwt = true` y versión ACTIVE.
4. **Actualización coordinada de configuración:** aplicar la migración nueva autorizada que actualiza `knowledge_config` y fallback a `1.2 / 1.1 / 2.1`; verificar valores y `customer_experience_processing_versions()`.
5. **Validación de funciones desplegadas:** comprobar que la función desplegada contiene las constantes `1.2 / 1.1 / 2.1` y sanitizador `2.1`; invocar sin job/IA apagada para confirmar `experiencia_deshabilitada` (no debe reclamar jobs).
6. **Validación de configuración:** consulta de solo lectura de las tres llaves y de `customer_experience_processing_versions()`; confirmar `NOTIFY pgrst` y ausencia de cambios en tablas de tickets/categorías/SLA/estados.
7. **Prueba controlada de procesamiento:** requiere una autorización separada y expresa del UUID de un único job; ver sección 7. Antes de activar IA para la prueba, verificar nuevamente que no hay cron ni jobs `processing`; usar invocación dirigida con `job_id` y cerrar de inmediato IA `false`.
8. **Verificación del análisis generado:** confirmar análisis nuevo con `1.2 / 1.1 / 2.1`, evidencia validada/sanitizada, relación 1:1 job-interacción-ticket-análisis, sin duplicados, sin alteración de tickets/categorías/prioridades/SLA/estados.
9. **Validación de privacidad post-prueba:** revisar payload/resultado/evidencia sanitizada, logs técnicos sin PII, ausencia de residuos y funcionamiento del copiloto con IA deshabilitada.
10. **Criterios para habilitar procesamiento posterior:** solo tras prueba controlada exitosa, validación de privacidad y decisión explícita nueva; no ampliar automáticamente ni programar reprocesamiento histórico. Mantener cron desprogramado y `ia_experiencia_habilitado=false` al cerrar la ventana de prueba.

### 5.1 Despliegue individual de funciones

En la futura ventana autorizada, los despliegues deberán ser individuales y explícitos (sin `--all`), contra el proyecto confirmado `rpcivoqkuwwkyfmqprcz`, según el procedimiento autorizado:

- `process-customer-interaction`
- `intelligence-copilot`

No incluir secretos en comandos, logs ni capturas. Verificar `verify_jwt = true` en el despliegue real, no solo en `supabase/config.toml`.

### 5.2 Frontend

Los cambios locales de `IntelligenceCopilot.tsx` y `src/types/customerExperience.ts` son compatibles hacia atrás (campos opcionales). Pueden desplegarse en Vercel en la misma ventana o después de validar el backend, con autorización específica de despliegue Vercel. El frontend actual seguiría funcionando aunque el backend nuevo agregue campos; el frontend nuevo muestra `No disponible` si el backend antiguo no los envía.

---

## 6. Prechecks obligatorios para la futura liberación

Todos los prechecks remotos son de **solo lectura** y requieren autorización en la fase de liberación; no se ejecutaron en Fase 4.20. No imprimir secretos, tokens, JWT, `service_role` ni contraseñas.

1. **Proyecto Supabase correcto:** confirmar `rpcivoqkuwwkyfmqprcz`, URL `https://rpcivoqkuwwkyfmqprcz.supabase.co` y credenciales de la sesión correspondientes; rechazar cualquier otro `project-ref`.
2. **Rama y commit a liberar:** confirmar `feature/komanda-intelligence-dashboard` (o rama aprobada) y commit autorizado; verificar que incluye todos los archivos requeridos, incluidos los hoy sin trackear (`customer-interaction-processor.ts` y migraciones locales aprobadas). Sin cambios locales no revisados en el artefacto.
3. **Cambios locales integrados y probados:** ejecutar en local `npx vitest run` focalizado y suite, `npm run build`, TypeScript focalizado, oxlint y `git diff --check`; confirmar resultados y registrar commit/hash del artefacto.
4. **Versiones de código:** confirmar `SANITIZER_VERSION=2.1`, `PROMPT_VERSION=1.2`, `SCHEMA_VERSION=1.1`, `SANITIZER_VERSION_LEGACY=1.0` y `VERSIONES_ACTUALES` en el commit a desplegar.
5. **Valores de `knowledge_config`:** consultar de solo lectura las tres llaves y registrar valores actuales antes de cambiar; esperado de partida `1.1 / 1.0 / 2.0` (verificar, no asumir).
6. **Función SQL de versiones:** invocar/consultar `public.customer_experience_processing_versions()` según autorización y registrar la terna actual.
7. **Estado de Edge Functions:** confirmar función/versión ACTIVE de `process-customer-interaction` e `intelligence-copilot`, y respaldar/registrar el artefacto o referencia de la versión desplegada actual para rollback (sin secretos).
8. **`verify_jwt = true`:** confirmar tanto en `supabase/config.toml` como en las funciones desplegadas antes y después del despliegue.
9. **IA deshabilitada:** confirmar `ia_experiencia_habilitado = false` y que no hay cambios pendientes que la activen.
10. **Cron deshabilitado:** confirmar que no existe job `process-customer-interaction` en `cron.job` (o que está desprogramado) y que no hay invocaciones concurrentes.
11. **Jobs sin `processing`:** confirmar 0 jobs en estado `processing`; revisar también `processing_status='processing'` en interacciones.
12. **Locks activos:** confirmar 0 trabajos con `locked_at IS NOT NULL` / `locked_by IS NOT NULL`.
13. **Estado de jobs pendientes y dead-letter:** registrar conteos y UUIDs de jobs `pending`, `error` y `dead_letter`; no reclamar, reintentar ni modificar ninguno; confirmar que el job de prueba futuro no está bloqueado ni procesándose y que el dead-letter permanece intacto hasta autorización expresa.
14. **Integridad de análisis históricos:** contar y registrar los 7 análisis históricos y sus versiones (`1.1/1.0/2.0`), sin modificarlos; confirmar lectura y ausencia de análisis duplicados.
15. **Migraciones pendientes inesperadas:** ejecutar `supabase migration list` y `supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz` en la fase autorizada; revisar que el plan contenga solo la migración nueva de versiones aprobada (y cualquier migración pendiente previamente aprobada), sin deriva inesperada.
16. **Respaldo recuperable:** antes de cualquier cambio de configuración o despliegue, confirmar respaldo reciente de base de datos/artefactos con checksum y prueba de restauración en entorno desechable; almacenar fuera del repositorio con permisos restrictivos.
17. **Integridad operativa:** registrar huella/estado de tickets, categorías, prioridades, SLA y estados para comparar antes/después; confirmar que los cambios propuestos no tocan esas tablas.
18. **Configuración de proveedor:** confirmar que existe configuración de proveedor/modelo para la prueba controlada solo cuando se autorice; no leer ni mostrar claves. Sin autorización, IA sigue apagada.

### 6.1 Comandos/consultas de referencia (solo futura fase autorizada)

No ejecutados en Fase 4.20. Ejemplos de comprobación local/remota que deberán adaptarse al procedimiento aprobado:

```bash
# Local
git branch --show-current
git status --short --untracked-files=all
git log --oneline -1
npx vitest run tests/sanitizacionIA.test.ts tests/customerExperience.test.ts \
  tests/customerExperiencePrivacyVersioning.test.ts tests/intelligenceCopilot.test.ts
npm run build
git diff --check

# Remoto (solo con autorización explícita y --project-ref correcto)
supabase migration list --project-ref rpcivoqkuwwkyfmqprcz
supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz
```

Consultas SQL de solo lectura esperadas (no ejecutadas aquí):

```sql
SELECT clave, valor FROM public.knowledge_config
WHERE clave IN (
  'ia_experiencia_habilitado',
  'ia_experiencia_prompt_version',
  'ia_experiencia_schema_version',
  'ia_experiencia_sanitizer_version'
) ORDER BY clave;

SELECT * FROM public.customer_experience_processing_versions();

SELECT status, count(*) FROM public.customer_interaction_jobs GROUP BY status;

SELECT count(*) FROM public.customer_experience_alerts WHERE status IN ('new','acknowledged','in_progress');
```

Las consultas de estado de cron, proveedores y secretos deberán hacerse sin mostrar valores sensibles y solo según autorización.

---

## 7. Plan de prueba controlada (futura, requiere autorización expresa)

**No se seleccionó ni procesó ningún job en esta fase.** La prueba se ejecutará únicamente en una fase posterior con autorización explícita del UUID del job y del gasto/llamada al proveedor.

### 7.1 Selección y verificación previa del job

Antes de habilitar IA para la prueba:

1. Registrar el UUID del job elegido por el responsable autorizado.
2. Confirmar que el job existe, está `pending`, `attempts < max_attempts`, `available_at <= now()`, `locked_at IS NULL`, `locked_by IS NULL`.
3. Confirmar que la interacción asociada está en estado `pending` o `error` (no `processing`, no `dead_letter`), que su `content_hash` coincide con el job, que `speaker_role` es `customer` o `agent`, y que el tipo de fuente existe (`ticket_description`/`ticket_comment`).
4. Confirmar que la interacción no es el job `dead_letter` excluido ni un job que se haya decidido dejar intacto; no sustituir el UUID por otro si no es elegible.
5. Verificar localmente o mediante comprobación autorizada, sin imprimir contenido sensible, que el contenido fuente pasa `sanitizarTextoParaIA` con versión `2.1` y no deja residuos; si falla, no procesar, documentar y detener.
6. Confirmar que las versiones objetivo SQL y las constantes desplegadas son `1.2 / 1.1 / 2.1`.
7. Registrar snapshot previo: conteos de jobs por estado, análisis por versión, alertas activas, relación job-interacción y estado de ticket (categoría, prioridad, SLA, estado, campos de auditoría relevantes).
8. Confirmar que el cron está desprogramado y que no hay procesamiento concurrente ni locks.

### 7.2 Condiciones de activación temporal

- La función `process-customer-interaction` responde `experiencia_deshabilitada` si `ia_experiencia_habilitado=false`; por tanto, la prueba requiere habilitar temporalmente la IA con autorización expresa.
- **Riesgo de `configurar_procesamiento_experiencia(true)`:** esa RPC programa el cron cada 5 minutos si existen `pg_cron` y `pg_net`. Para una prueba de un único job se recomienda **no** usar la RPC que programe cron, o si se usa, desprogramar inmediatamente y confirmar `cron.job` vacío antes de invocar; la alternativa preferida es una actualización SQL autorizada y acotada únicamente de `ia_experiencia_habilitado='true'` con cron desprogramado, seguida de invocación única y restauración inmediata a `false`.
- Cualquier cambio de `knowledge_config` durante la prueba es una operación remota sujeta a autorización expresa.

### 7.3 Invocación única

- Una sola invocación controlada de `process-customer-interaction` con `Authorization` de `service_role` (sin imprimir ni registrar el token) y cuerpo exactamente `{"job_id":"<UUID-autorizado>"}`; **no** enviar `batch_size` mayor ni usar modo batch.
- Verificar respuesta esperada: `procesados=1`, `completados=1` (o fallo controlado), `excluidos_privacidad=0`; no sustituir por otro job si `job_no_elegible`.
- No reintentar automáticamente si falla; registrar el error sanitizado y detenerse según criterios de aborto.
- Al finalizar, desactivar inmediatamente IA (`false`) y confirmar ausencia de cron/locks/processing adicionales.

### 7.4 Verificación del resultado

- Job autorizado: `status='completed'` (o estado esperado de fallo controlado), `attempts` consistente, `locked_at/locked_by` nulos, `last_error` sin PII; sin cambios en otros jobs.
- Análisis: exactamente +1 análisis nuevo para la interacción/hash autorizados, con `prompt_version='1.2'`, `schema_version='1.1'`, `sanitizer_version='2.1'` o fallo documentado; sin duplicados (misma clave única), sin reemplazar análisis históricos.
- Relación: `analysis_id` ↔ `interaction_id` ↔ `ticket_id` ↔ `job_id` consistente; ticket no alterado en categoría, prioridad, SLA ni estado.
- Evidencias: extractos verificables, explicación presente según contrato `1.2/1.1`, sin nombres/correos/teléfonos/tokens/UUID/información sintética sensible residual; sanitización repetida en salida.
- Alertas: solo las derivadas por reglas existentes; sin duplicados; no se amplía procesamiento ni se cierra/crea nada fuera de la lógica existente sin revisión.
- Logs: solo mensajes técnicos sanitizados; sin contenido de interacción, PII ni código de provider con secretos.
- Copiloto: con IA deshabilitada responde resumen determinista sin invocar proveedor; con IA habilitada (solo si la prueba lo autoriza) valida salida mediante `sanitizarRespuestaCopilotoIA`.

---

## 8. Plan de reversión

### 8.1 Código (Edge Functions)

- Antes de desplegar, registrar la versión/artefacto desplegado actual de `process-customer-interaction` e `intelligence-copilot` y conservar una copia recuperable del bundle/commit aprobado anterior, sin secretos.
- Si el despliegue falla o la función nueva presenta error operativo, detener procesamiento (IA `false`, cron `0`) y, solo con autorización, redeployar la versión anterior capturada o el commit estable aprobado.
- Si no existe artefacto anterior recuperable, **no improvisar** una reconstrucción desde memoria; mantener IA/cron apagados y escalar como bloqueo de rollback.
- El rollback de código no revierte análisis ya generados ni jobs completados; esos datos permanecen para auditoría.

### 8.2 Configuración SQL

- Guardar los valores previos exactos de `knowledge_config` (esperados `1.1 / 1.0 / 2.0`) y la definición previa de `customer_experience_processing_versions()`.
- Si se revierte configuración **antes** de generar análisis nuevos, restaurar las tres llaves y el fallback a `1.1 / 1.0 / 2.0` con una migración/actualización autorizada, manteniendo IA/cron apagados y verificando `NOTIFY pgrst`.
- Si ya existen análisis nuevos con `1.2 / 1.1 / 2.1`, revertir la configuración objetivo hará que esos análisis dejen de ser vigentes y podrían aparecer como obsoletos/reencolables por funciones de reprocesamiento; **no** ejecutar reversión automática de datos ni borrar análisis. Decidir entre mantener la configuración nueva y corregir, o revertir con IA apagada y aceptar que los análisis nuevos queden como versión histórica, con autorización y evaluación explícita.
- No modificar la migración histórica aplicada; la reversión se documenta como operación nueva y autorizada.

### 8.3 Datos

- No se eliminan ni reescriben análisis históricos, alertas, jobs ni eventos de auditoría como parte del rollback.
- Jobs pendientes/dead-letter permanecen intactos salvo el job de prueba autorizado; no se rehabilita automáticamente ningún `dead_letter`.
- Si un análisis de prueba resultara inválido o con residuos, detener procesamiento, conservar evidencia para auditoría y requerir una fase autorizada para su tratamiento; no borrar ni reescribir a ciegas.
- Ante cualquier duda de integridad, **detener el procesamiento** es preferible a una reversión automática.

### 8.4 Condición de parada vs reversión

- **Detener primero** (IA `false`, cron `0`, no más invocaciones) si hay error de proveedor, versión incompatible, función no protegida, residuo sensible, análisis inválido, duplicado, lock inesperado o alteración de tickets.
- **Revertir** solo con autorización expresa y tras evaluar el estado de datos; si ya hay análisis nuevos, documentar si la reversión deja datos como históricos o requiere tratamiento separado.

---

## 9. Criterios de éxito y de aborto

### 9.1 Criterios de éxito de la futura liberación controlada

- Versiones de código desplegadas y configuración SQL coinciden exactamente en `1.2 / 1.1 / 2.1`; `customer_experience_processing_versions()` devuelve esa terna.
- `process-customer-interaction` e `intelligence-copilot` están ACTIVE, con `verify_jwt = true` y sin errores de despliegue.
- IA permaneció `false` y cron `0` durante toda la ventana excepto la activación temporal autorizada de la prueba controlada; al cierre quedan nuevamente `false`/`0`.
- La prueba controlada del único job autorizado se completa sin errores, sin procesar otros jobs, sin duplicados y con relación job-interacción-ticket-análisis verificada.
- Análisis generado válido con `1.2 / 1.1 / 2.1`; evidencia verificable y sanitizada; sin residuos sensibles en payload, resultado, evidencia ni logs.
- Sin cambios en clasificación operativa, categorías, prioridades, SLA, estados ni análisis históricos; sin alteraciones inesperadas de jobs.
- Copiloto con IA deshabilitada conserva respuesta determinista sin invocar proveedor; con IA habilitada (si se prueba) aplica `sanitizarRespuestaCopilotoIA()` sin exponer contenido sensible.
- Respaldo y evidencias de la ventana registrados; rollback documentado disponible.

### 9.2 Criterios de aborto

Detener el procedimiento y documentar el hallazgo ante cualquiera de estos eventos:

- Versiones incompatibles entre código desplegado, `knowledge_config` y `customer_experience_processing_versions()`.
- Configuración no verificable o ausencia de respaldo recuperable.
- Error de despliegue o función sin `verify_jwt = true`/protección de rol.
- Presencia de residuos sensibles o fallo de `sanitizarTextoParaIA`/`sanitizarRespuestaCopilotoIA`.
- Respuesta del proveedor incompatible, JSON inválido, evidencia no verificable o análisis rechazado.
- Análisis duplicado, relación inconsistente o error de persistencia.
- Cambios inesperados en jobs, locks, `processing` o alteración de tickets/categorías/prioridades/SLA/estados.
- Activación accidental de cron o procesamiento de más de un job.
- Cualquier error no controlado o exposición de datos en logs/errores.

---

## 10. Validación de compatibilidad histórica

Verificación local (sin consulta remota):

- Las constantes locales son `1.2 / 1.1 / 2.1`; `esAnalisisVigente()` considera vigente únicamente la terna actual y no vigentes las ternas históricas `1.0 / 2.0` (pruebas de `customerExperience`, `customerExperiencePrivacyVersioning` y `sanitizacionIA` PASS en Fase 4.19).
- Los 7 análisis históricos existentes (`1.1 / 1.0 / 2.0`) no se modifican ni se recalculan por este plan; conservan lectura y sus versiones.
- La liberación propuesta no ejecuta `reprocesar_customer_experience`, no programa reprocesamiento automático y no toca el `dead_letter` excluido.
- Cualquier reprocesamiento histórico requerirá una fase separada con autorización específica, presupuesto y evaluación de privacidad.
- La migración propuesta de configuración no incluye `UPDATE`/`DELETE` sobre `customer_sentiment_analyses`, `customer_interactions`, `customer_interaction_jobs`, `customer_experience_alerts` ni tablas operativas.

---

## 11. Riesgos y dependencias

| Riesgo / dependencia | Impacto | Mitigación / estado |
|---|---|---|
| Cambios locales sin commit/untracked | Artefacto de despliegue podría omitir `customer-interaction-processor.ts` o archivos nuevos | Precheck de rama/commit; integrar y revisar artefacto antes de liberar |
| Configuración SQL histórica en `2.0` | Desfase con código `2.1`; análisis nuevos no vigentes/reencolados | Migración nueva coordinada en la misma ventana; verificar `processing_versions()` |
| Dependencia de `knowledge_config` sin actualizar fallback | Si faltan filas, la función SQL devuelve versión vieja | Incluir actualización de fallback en la migración futura revisada |
| Rollback de Edge Function no garantizado por CLI | No se puede volver atrás si falla el despliegue | Capturar/versionar artefacto previo antes de desplegar; si falta, detener y escalar |
| Rollback de configuración después de nuevos análisis | Análisis `1.2/1.1/2.1` podrían quedar obsoletos o elegibles para reprocesamiento | No borrar datos; detener IA/cron; evaluar con autorización antes de revertir |
| Activación temporal de IA para prueba controlada | Riesgo de cron procesando lote o job no autorizado | Cron desprogramado, sin `batch_size`, invocación única por `job_id`, cierre inmediato a `false` |
| Estado de producción no re-verificado en esta fase | Supuestos históricos pueden estar desactualizados | Ejecutar prechecks de solo lectura en fase autorizada |
| Secretos en comandos/logs | Exposición de credenciales | No imprimir tokens/claves; usar gestor seguro; revisar logs sanitizados |
| Copiloto con IA deshabilitada | Cambios de frontend/backend podrían alterar resumen determinista | Pruebas de regresión y verificación de que no se invoca proveedor |
| Validación humana pendiente | Calidad/calibración no acreditadas | Mantener alcance controlado; no usar como decisión automática |

---

## 12. Operaciones que requieren autorización (futura fase)

Ninguna de estas operaciones fue ejecutada en Fase 4.20:

1. Integración/commit de los cambios locales necesarios y preparación del artefacto de liberación en Git (la Fase 4.20 no hace stage, commit, push ni merge).
2. Creación/revisión de migración nueva de versiones objetivo (`knowledge_config` y fallback de función).
3. Respaldo y verificación de restauración en producción/entorno objetivo.
4. Consultas remotas de prechecks (solo lectura) y `supabase migration list` / `db push --dry-run`.
5. Aplicación de migración SQL/actualización de `knowledge_config` y función de versiones en producción.
6. Despliegue individual de `process-customer-interaction` e `intelligence-copilot`.
7. Despliegue Vercel del frontend actualizado.
8. Activación temporal autorizada de `ia_experiencia_habilitado` para la prueba controlada (sin programar cron).
9. Invocación única del job autorizado y llamada real al proveedor IA (gasto/API).
10. Cualquier rollback o reversión de configuración/código.
11. Cualquier reprocesamiento histórico (fase separada).

---

## 13. Checklist para la futura liberación

- [ ] Autorización humana explícita de la fase de liberación y del alcance exacto.
- [ ] Rama y commit aprobados; sin cambios locales ajenos sin revisar; archivos requeridos integrados (incluido `customer-interaction-processor.ts`).
- [ ] Pruebas focalizadas, suite, TypeScript focalizado, oxlint, Deno check, build y `git diff --check` PASS en el artefacto a liberar.
- [ ] Proyecto correcto `rpcivoqkuwwkyfmqprcz` confirmado; ninguna credencial de otro proyecto en la sesión.
- [ ] Respaldo reciente con checksum y restauración verificada; evidencia almacenada fuera del repo.
- [ ] `ia_experiencia_habilitado = false`; cron `process-customer-interaction` ausente; sin jobs `processing` ni locks; jobs pendientes/dead-letter inventariados y sin tocar.
- [ ] 7 análisis históricos contados y versiones registradas; sin modificar.
- [ ] `knowledge_config` actual leído (`1.1 / 1.0 / 2.0`) y `customer_experience_processing_versions()` registrada.
- [ ] Migración nueva revisada y aplicada solo tras aprobación; `knowledge_config` y fallback quedan en `1.2 / 1.1 / 2.1`.
- [ ] Edge Functions desplegadas individualmente, ACTIVE y con `verify_jwt = true`; constantes `1.2 / 1.1 / 2.1` verificadas.
- [ ] Copiloto con IA deshabilitada responde resumen determinista sin invocar proveedor.
- [ ] Prueba controlada de un único job autorizado ejecutada con `job_id`; sin batch ni reintentos automáticos.
- [ ] Resultado verificado: 1 análisis nuevo con versiones correctas, evidencia sanitizada/verificable, relación 1:1, sin duplicados ni cambios operativos no autorizados.
- [ ] Cierre: IA `false`, cron `0`, locks `0`, processing `0`; solo el job autorizado cambió.
- [ ] Evidencia de la ventana y logs sanitizados registrados; decisión explícita sobre continuar o detener.
- [ ] No se ejecutó reprocesamiento histórico ni se modificó el `dead_letter` sin autorización específica.

---

## 14. Validaciones locales ejecutadas en Fase 4.20

- Revisión de rama `feature/komanda-intelligence-dashboard` y estado de Git local; cambios preexistentes conservados.
- Revisión local de constantes de versión y referencias en `supabase/functions/_shared` y `process-customer-interaction`.
- Revisión local de `knowledge_config` y funciones SQL de versionado en migraciones existentes.
- Revisión local de `supabase/config.toml` (`verify_jwt = true` para ambas funciones).
- Revisión local de dependencias de frontend y puntos de consumo (`customerExperienceService.ts`, `IntelligenceCopilot.tsx`, `customerExperience.ts`).
- Revisión de planes previos (Fases 4.15, 4.18 y 4.19) y documentación de despliegue.
- **No se modificó código funcional ni migraciones**; no se requirió repetir pruebas de código. Se conservan como evidencia las validaciones de Fase 4.19 (160/160 focalizadas, 741 PASS y 2 fallos preexistentes ajenos, build PASS, Deno check PASS).
- `git diff --check`: **PASS**.

---

## 15. Confirmación de integridad

Se confirma expresamente que en Fase 4.20:

- **Producción no fue consultada ni modificada.**
- **`knowledge_config` no fue modificada.**
- **No se ejecutaron migraciones.**
- **No se desplegaron Edge Functions.**
- **No se desplegó Vercel ni el frontend.**
- **No se invocaron proveedores de IA.**
- **No se procesaron, reclamaron, reintentaron ni modificaron jobs.**
- **IA y cron permanecen sin cambios** (sin activación en esta fase).
- **Los análisis históricos permanecen intactos** (no se consultó ni alteró producción).
- **No se modificaron RPC, tablas, RLS, SLA, categorías, prioridades, estados ni clasificación operativa.**
- **No se leyeron ni imprimieron secretos, tokens, JWT, `service_role` ni contraseñas.**
- **No se realizaron operaciones Git remotas, ni stage, commit, push o merge.**
- **No se inició la Fase 4.21.**
- **No se ejecutó la liberación ni se habilitó IA.**

**Dictamen final de Fase 4.20:** **APTO CON OBSERVACIONES** — existe un plan técnicamente viable y suficientemente seguro para una futura liberación controlada de `SANITIZER_VERSION 2.1`, condicionado a completar los prechecks obligatorios, preparar/aprobar la migración nueva de versiones objetivo y contar con autorización expresa; la liberación **no está autorizada ni ejecutada**.
