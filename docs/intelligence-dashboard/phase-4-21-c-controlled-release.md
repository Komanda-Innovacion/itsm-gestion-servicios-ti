# Fase 4.21-C — Liberación coordinada del Sanitizador 2.1

**Proyecto:** Komanda ITSM — Intelligence Dashboard

**Repositorio:** `Komanda-Innovacion/itsm-gestion-servicios-ti`

**Rama local:** `feature/komanda-intelligence-dashboard`

**Producción Supabase:** `rpcivoqkuwwkyfmqprcz` (ITMS-Komanda, `ACTIVE_HEALTHY`, `us-west-2`, PostgreSQL `17.12.0.002`)

**Fecha de precheck:** 2026-12-30 (UTC)

**Estado de la fase:** **Operaciones 1, 2 y 3 ejecutadas y verificadas (GO).** Liberación coordinada completada con IA deshabilitada (`false`) y sin cron de experiencia; sin rollback necesario.

---

## 1. Estado inicial verificado

### 1.1 Repositorio y artefactos locales

| Elemento | Resultado |
|---|---|
| Rama local | `feature/komanda-intelligence-dashboard` |
| Migración preparada | `supabase/migrations/20261230120000_update_customer_experience_processing_versions.sql` presente (2,872 bytes) |
| SHA-256 migración | `fd085fae5fd929842f83bcac6adf8e245cca8263942610b2ad8306a4a57d4ff9` |
| Migración pendiente en remoto | Sí; `supabase db push --dry-run --remote=rpcivoqkuwwkyfmqprcz` reportó únicamente `20261230120000_update_customer_experience_processing_versions.sql` |
| Artefacto rollback `process-customer-interaction-v6` | 9 archivos; `files_ok=true`; `tree_sha256` OK (`79fb734d6acc8237ae8425e07de4635bd176766c81b9bee53544642d9187e75e`); constantes `1.1 / 1.0 / 2.0` |
| Artefacto rollback `intelligence-copilot-v4` | 8 archivos; `files_ok=true`; `tree_sha256` OK (`49f57d7d7480da93d44438b78ea2337d9e43619550cd9a280a7ffe2a24803056`); constantes `1.1 / 1.0 / 2.0` |
| Respaldo cifrado | `/mnt/Storage1/komanda-backups/production/2026-12-30/backup.tar.gz.gpg` (385,900 bytes, `600`) |
| SHA-256 respaldo | `3d7e4e895883d4aa1e3c0d6f8ef6fab0eda1982e457e1099213dbc7af0cca55c`; `sha256sum -c`: **OK** |

### 1.2 Funciones desplegadas antes de la liberación

| Función | Estado | Versión | `verify_jwt` | `updated_at` | `ezbr_sha256` |
|---|---|---:|---|---:|---|
| `process-customer-interaction` | ACTIVE | 6 | `true` | `1798611468516` | `9217f7426b47ff90cf6e8db98d28efbf8fa6bf84d146f8f7ba7d6e90cccc5e99` |
| `intelligence-copilot` | ACTIVE | 4 | `true` | `1798606123706` | `62b36d927055a53e6f8a50dfee1876b55cdce1d8daebaa1d31bb139e45017ac6` |

### 1.3 Estado de producción (solo lectura)

| Verificación | Valor |
|---|---|
| `ia_experiencia_habilitado` | `false` |
| Versiones en `knowledge_config` | `prompt=1.1`, `schema=1.0`, `sanitizer=2.0` |
| Crons de experiencia | `0` (11 crons ajenos en `cron.job`, sin cambios) |
| Jobs en `processing` | `0` |
| Jobs con lock | `0` |
| Jobs por estado | `7 completed`, `9 pending`, `1 dead_letter` (total 17) |
| Análisis históricos | `7`, todos `prompt 1.1 / schema 1.0 / sanitizer 2.0` |
| Alertas | `1`, estado `new` |
| Migración `20261230120000` aplicada | `0` (ausente) |
| Última migración aplicada | `20261230050000` / `customer_experience_job_id_claim` |
| RPC `customer_experience_processing_versions()` | `SECURITY DEFINER=true`; `search_path=pg_catalog, public`; `EXECUTE`: `anon=false`, `authenticated=false`, `service_role=true` |
| Baseline tickets/comentarios (para validación posterior) | 16 tickets, 24 comentarios, hash de estado tickets `2ee4b1f061192ce4e15d6a940763ce36` |

### 1.4 Revisión del contenido local a desplegar

- `supabase/functions/_shared/sanitizacion-ia.ts`: `SANITIZER_VERSION = "2.1"`, `SANITIZER_VERSION_LEGACY = "1.0"`.
- `supabase/functions/_shared/customer-experience.ts`: `PROMPT_VERSION = "1.2"`, `SCHEMA_VERSION = "1.1"` y reexporta `SANITIZER_VERSION = "2.1"`.
- `process-customer-interaction/index.ts` importa `PROMPT_VERSION`, `SCHEMA_VERSION`, `SANITIZER_VERSION` y funciones de sanitización de `_shared/customer-experience.ts`; importa además `_shared/customer-interaction-processor.ts` (nuevo módulo compartido).
- `intelligence-copilot/index.ts` usa `sanitizarRespuestaCopilotoIA` y sanitización de errores de `_shared/customer-experience.ts`.
- `supabase/config.toml`: `verify_jwt = true` para ambas funciones.
- Revisión de diff acotado: cambios en funciones compartidas de sanitización/experiencia, `ai-proveedores.ts` (rechazo de respuesta vacía), `intelligence-copilot/index.ts` (validación fail-closed de salida) y `process-customer-interaction/index.ts` (esquema de evidencia, reclamación de job y versiones). Sin cambios en archivos IMAP ni en clasificación operativa/SLA/categorías/prioridades.
- Escaneo de patrones de secretos en `process-customer-interaction`, `intelligence-copilot` y `_shared`: 0 coincidencias.

---

## 1.5 Operación 1 — resultado de ejecución

**Autorización:** expresa del responsable del proyecto para la Operación 1.

**Ejecución:**
- Inicio UTC: `2026-12-30T11:07:18Z`
- Fin UTC: `2026-12-30T11:07:21Z`
- Comando ejecutado:
  ```bash
  supabase functions deploy process-customer-interaction \
    --remote=rpcivoqkuwwkyfmqprcz --use-api --yes
  ```
- **Incidencia sin efecto:** el primer intento (`2026-12-30T11:07:13Z`) con el comando sin `--yes` devolvió `HostedMutationConsentRequiredError` indicando que la CLI en modo agente requiere confirmación y que **nada fue cambiado**. Dado que la operación ya contaba con autorización expresa, se reejecutó con `--yes` como único cambio de confirmación y finalizó con éxito.
- Resultado: `DEPLOY_RC=0`, `{"functions":["process-customer-interaction"],"message":"Deployed Functions."}`.
- Activos subidos: `process-customer-interaction/index.ts` y `_shared/{customer-experience,sanitizacion-ia,customer-interaction-processor,ai-proveedores,telemetria,cors,edge-auth,jwt-role}.ts` (9 archivos).

**Cambio de versión:**

| Dato | Antes | Después |
|---|---|---|
| Función | `process-customer-interaction` | `process-customer-interaction` |
| Estado | ACTIVE | ACTIVE |
| Versión | 6 | **7** |
| `verify_jwt` | `true` | **`true`** |
| `updated_at` | `1798611468516` | `1798628840139` |
| `ezbr_sha256` | `9217f7426b47ff90cf6e8db98d28efbf8fa6bf84d146f8f7ba7d6e90cccc5e99` | `c651fea75eda602bec088c228a5b2c0f0725146a868552ce4915a3bb0176d06e` |

**Verificación del código desplegado:**
- Descarga de solo lectura con `supabase functions download process-customer-interaction --remote=rpcivoqkuwwkyfmqprcz --use-api` (directorio temporal eliminado al finalizar).
- Constantes confirmadas en el código desplegado:
  - `PROMPT_VERSION = "1.2"` en `_shared/customer-experience.ts`
  - `SCHEMA_VERSION = "1.1"` en `_shared/customer-experience.ts`
  - `SANITIZER_VERSION = "2.1"` en `_shared/sanitizacion-ia.ts`

**Alcance y no regresión:**
- Total de funciones en el proyecto: 47 antes y 47 después; sin funciones agregadas ni eliminadas.
- Única función con cambios de metadata: `process-customer-interaction`.
- `intelligence-copilot` permanece **v4 ACTIVE**, `verify_jwt=true`, mismo `updated_at` y `ezbr_sha256` (sin cambios).
- `ia_experiencia_habilitado`: `false`.
- Cron de experiencia: `0` (11 crons ajenos sin cambios).
- Jobs: `0 processing`, `0 locks`; `7 completed / 9 pending / 1 dead_letter` sin cambios.
- Análisis históricos: `7` intactos (`prompt 1.1 / schema 1.0 / sanitizer 2.0`).
- Alertas: `1` (`new`) sin cambios.
- `knowledge_config`: permanece en `1.1 / 1.0 / 2.0` (Operación 3 no ejecutada).
- Migración `20261230120000`: **no aplicada** (`0` registros).
- Tickets/comentarios: 16 / 24 con hash de estado `2ee4b1f061192ce4e15d6a940763ce36` sin cambios.
- No se invocó la función, no se procesaron jobs, no se llamaron proveedores de IA.
- **Rollback:** no fue necesario.

## 1.6 Operación 2 — resultado de ejecución

**Autorización:** expresa del responsable del proyecto para la Operación 2.

**Ejecución:**
- Inicio UTC: `2026-12-30T11:15:57Z`
- Fin UTC: `2026-12-30T11:16:00Z`
- Comando ejecutado:
  ```bash
  supabase functions deploy intelligence-copilot \
    --remote=rpcivoqkuwwkyfmqprcz --use-api --yes
  ```
- Resultado: `DEPLOY_RC=0`, `{"functions":["intelligence-copilot"],"message":"Deployed Functions."}`.
- Activos subidos: `intelligence-copilot/index.ts` y `_shared/{customer-experience,sanitizacion-ia,ai-proveedores,telemetria,cors,edge-auth,jwt-role}.ts` (8 archivos).

**Cambio de versión:**

| Dato | Antes | Después |
|---|---|---|
| Función | `intelligence-copilot` | `intelligence-copilot` |
| Estado | ACTIVE | ACTIVE |
| Versión | 4 | **5** |
| `verify_jwt` | `true` | **`true`** |
| `updated_at` | `1798606123706` | `1798629359171` |
| `ezbr_sha256` | `62b36d927055a53e6f8a50dfee1876b55cdce1d8daebaa1d31bb139e45017ac6` | `cbbc5f47dc5e84205ed1734842e8291c520d158ed6f24f591d5d94f513fd2791` |

**Verificación del código desplegado:**
- Descarga de solo lectura con `supabase functions download intelligence-copilot --remote=rpcivoqkuwwkyfmqprcz --use-api` (directorio temporal eliminado al finalizar).
- Constantes confirmadas en el código desplegado: `PROMPT_VERSION = "1.2"`, `SCHEMA_VERSION = "1.1"`, `SANITIZER_VERSION = "2.1"`.
- Comparación archivo por archivo de los 8 archivos descargados contra la fuente local validada: **8/8 idénticos** (`ALL_MATCH_LOCAL True`), incluyendo `intelligence-copilot/index.ts`, `_shared/customer-experience.ts`, `_shared/sanitizacion-ia.ts` y `_shared/ai-proveedores.ts`.

**Alcance y no regresión:**
- Total de funciones en el proyecto: 47 antes y 47 después; sin altas ni bajas.
- Única función con cambios de metadata: `intelligence-copilot`.
- `process-customer-interaction` permanece **v7 ACTIVE**, `verify_jwt=true`, mismo `updated_at` (`1798628840139`) y `ezbr_sha256` (`c651fea75eda602bec088c228a5b2c0f0725146a868552ce4915a3bb0176d06e`).
- `ia_experiencia_habilitado`: `false`.
- Cron de experiencia: `0`; 11 crons ajenos intactos.
- Jobs: `0 processing`, `0 locks`; `7 completed / 9 pending / 1 dead_letter` sin cambios.
- Análisis históricos: `7` intactos (`1.1 / 1.0 / 2.0`).
- Alertas: `1` (`new`) sin cambios.
- `knowledge_config`: permanece en `1.1 / 1.0 / 2.0` (Operación 3 no ejecutada).
- Migración `20261230120000`: **no aplicada**.
- Tickets/comentarios: 16 / 24 con hash de estado `2ee4b1f061192ce4e15d6a940763ce36` sin cambios.
- No se invocó la función, no se procesaron jobs, no se llamaron proveedores de IA.
- **Rollback:** no fue necesario.

## 1.7 Operación 3 — resultado de aplicación de la migración

**Autorización:** expresa del responsable del proyecto para la Operación 3.

**Ejecución:**
- Inicio UTC: `2026-12-30T11:22:27Z`
- Fin UTC: `2026-12-30T11:22:31Z`
- SHA-256 de la migración: `fd085fae5fd929842f83bcac6adf8e245cca8263942610b2ad8306a4a57d4ff9`
- Prevalidación de pendientes: `supabase db push --dry-run --remote=rpcivoqkuwwkyfmqprcz --skip-vault` reportó únicamente `20261230120000_update_customer_experience_processing_versions.sql`, sin seeds ni roles.
- Comando ejecutado:
  ```bash
  supabase db push --remote=rpcivoqkuwwkyfmqprcz --skip-vault --yes
  ```
- Resultado: `MIGRATION_RC=0`, `{"upToDate":false,"dryRun":false,"migrations":["20261230120000_update_customer_experience_processing_versions.sql"],"seeds":[],"roles":[],"message":"Finished supabase db push."}`.
- Archivos legacy con nombre no válido fueron omitidos por la CLI; no se aplicó ninguna migración adicional.

**Registro remoto:**
- Identificador de versión: `20261230120000`
- Nombre: `update_customer_experience_processing_versions`
- Historial `supabase_migrations.schema_migrations`: `185 → 186` filas; última migración registrada: `20261230120000`.

**Verificaciones posteriores:**
- `knowledge_config`: `ia_experiencia_prompt_version = 1.2`, `ia_experiencia_schema_version = 1.1`, `ia_experiencia_sanitizer_version = 2.1`; total de claves `46` (sin altas/bajas).
- `customer_experience_processing_versions()`: cuerpo lee las tres claves y contiene fallbacks `1.2 / 1.1 / 2.1`; valores efectivos calculados `1.2 / 1.1 / 2.1`.
- `SECURITY DEFINER = true`; `proconfig = ["search_path=pg_catalog, public"]`; `EXECUTE`: `anon=false`, `authenticated=false`, `service_role=true`.
- `ia_experiencia_habilitado`: `false` (sin cambios).
- Cron de experiencia: `0`; 11 crons ajenos intactos.
- Jobs: `0 processing`, `0 locks`; `7 completed / 9 pending / 1 dead_letter` sin cambios.
- Análisis históricos: `7` intactos (`prompt 1.1 / schema 1.0 / sanitizer 2.0`).
- Alertas: `1` (`new`) intacta.
- Edge Functions: 47 en total; `process-customer-interaction` continúa **v7 ACTIVE** `verify_jwt=true`; `intelligence-copilot` continúa **v5 ACTIVE** `verify_jwt=true`; ninguna función modificada por la migración.
- Tickets/comentarios: 16 / 24 con hash `2ee4b1f061192ce4e15d6a940763ce36` sin cambios.
- No se invocaron Edge Functions ni proveedores de IA; no se procesaron jobs.
- **Incidencias:** ninguna que afecte la liberación. La CLI mostró advertencia por clave no reconocida `auth.email.otp_exp` en `supabase/config.toml` y omitió archivos de migración legacy con nombre no válido; no requirió acción ni generó cambios adicionales.
- **Rollback:** no fue necesario.

---

## 2. Alcance congelado

La liberación comprende exclusivamente:

- **A.** `process-customer-interaction`
- **B.** `intelligence-copilot`
- **C.** Migración `20261230120000_update_customer_experience_processing_versions.sql`

No se desplegarán otras funciones, no se usará `--all`/`--prune`, no se modificará Vercel, no se activará IA/cron, no se procesarán jobs y no se harán operaciones Git remotas.

---

## 3. Operaciones remotas (Operaciones 1, 2 y 3 ejecutadas)

> **Operaciones 1, 2 y 3 ejecutadas y verificadas (ver §1.5, §1.6 y §1.7).** Cada operación se ejecutó de forma individual, en el orden indicado, sin errores.

### Operación 1 — Desplegar `process-customer-interaction` — **EJECUTADA (GO)**

**Resultado:** desplegada `v7` ACTIVE con `verify_jwt=true` y constantes `1.2 / 1.1 / 2.1`; ver §1.5. Se conserva el plan original a continuación como referencia.

- **Comando propuesto:**
  ```bash
  supabase functions deploy process-customer-interaction \
    --remote=rpcivoqkuwwkyfmqprcz --use-api
  ```
- **Cambio esperado:** nueva versión del bundle (incremento esperado de `v6` a `v7`) con sanitizador `2.1`, `PROMPT_VERSION=1.2`, `SCHEMA_VERSION=1.1`; `verify_jwt` conservado en `true` (no se pasa `--no-verify-jwt`).
- **Riesgo:** medio-bajo. Se despliega código nuevo de procesamiento con IA aún deshabilitada y sin cron de experiencia; no se invocará la función ni se procesarán jobs.
- **Verificación posterior:** `functions list` con estado `ACTIVE`, versión incrementada y `verify_jwt=true`; descarga de solo lectura del código desplegado o inspección de constantes `1.2/1.1/2.1`; confirmar `ia_experiencia_habilitado=false`, cron experiencia `0`, `processing=0`, locks `0`.
- **Rollback:** solicitar autorización expresa y redesplegar individualmente el artefacto `process-customer-interaction-v6` desde `docs/intelligence-dashboard/rollback-artifacts/` verificando hashes; antes de restaurar, confirmar compatibilidad con el estado de configuración vigente. No tocar base de datos ni otras funciones.

### Operación 2 — Desplegar `intelligence-copilot` — **EJECUTADA (GO)**

**Resultado:** desplegada `v5` ACTIVE con `verify_jwt=true` y código idéntico al local validado (`1.2 / 1.1 / 2.1`); ver §1.6. Se conserva el plan original a continuación como referencia.

- **Comando propuesto:**
  ```bash
  supabase functions deploy intelligence-copilot \
    --remote=rpcivoqkuwwkyfmqprcz --use-api
  ```
- **Cambio esperado:** nueva versión del bundle (incremento esperado de `v4` a `v5`) con validación fail-closed de salida y constantes compartidas `1.2 / 1.1 / 2.1`; `verify_jwt` conservado en `true`.
- **Riesgo:** bajo. No se invoca el copiloto ni proveedores de IA; el cambio es de validación/saneamiento de salida.
- **Verificación posterior:** `ACTIVE`, versión incrementada, `verify_jwt=true`, constantes esperadas en código desplegado; IA/cron/jobs sin cambios.
- **Rollback:** solicitar autorización expresa y redesplegar individualmente `intelligence-copilot-v4` desde el artefacto verificado; confirmar compatibilidad con configuración/esquema vigente; no ejecutar restauraciones generales de base de datos.

### Operación 3 — Aplicar migración de versionado — **EJECUTADA (GO)**

**Resultado:** migración `20261230120000` aplicada y registrada en remoto; `knowledge_config` y RPC en `1.2 / 1.1 / 2.1` con privilegios conservados; ver §1.7. Se conserva el plan original a continuación como referencia.

- **Comando propuesto:**
  ```bash
  supabase db push --remote=rpcivoqkuwwkyfmqprcz --skip-vault
  ```
- **Cambio esperado:** aplica exclusivamente `20261230120000_update_customer_experience_processing_versions.sql` (dry-run previo confirmó que es la única migración pendiente; `--skip-vault` evita tocar secretos de Vault). Actualiza las 3 claves de versión en `knowledge_config` a `1.2 / 1.1 / 2.1` y reemplaza la función `public.customer_experience_processing_versions()` con fallbacks `1.2 / 1.1 / 2.1`, conservando `SECURITY DEFINER`, `search_path=pg_catalog, public` y `EXECUTE` solo para `service_role`. Emite `NOTIFY pgrst, 'reload schema'`.
- **Riesgo:** bajo. No altera tablas, RLS, políticas, análisis históricos, jobs, interacciones, alertas ni activa IA/cron. Se ejecutará únicamente después de ambas funciones desplegadas y verificadas.
- **Verificación posterior:** `knowledge_config` en `1.2 / 1.1 / 2.1`; definición/fallbacks de la función actualizados y metadatos de seguridad (`SECURITY DEFINER`, `search_path`, privilegios `anon=false`/`authenticated=false`/`service_role=true`); `schema_migrations` con `20261230120000`; conteos históricos sin cambios (7 análisis, 9 pending, 1 dead_letter, 1 alerta new, 0 processing, 0 locks); `ia_experiencia_habilitado=false`; cron experiencia `0`; tickets/comentarios sin cambios.
- **Rollback:** solicitar autorización expresa. Revertir únicamente las 3 claves de versión a `1.1 / 1.0 / 2.0` y restaurar la definición previa de `customer_experience_processing_versions()` desde el respaldo/definición verificada, conservando privilegios y `search_path`; no restaurar la base completa ni objetos excluidos.

---

## 4. Precondiciones para ejecutar

- Autorización expresa del usuario para cada operación remota (A, B y C).
- Mantener IA de experiencia `false` y sin cron de experiencia.
- No invocar `process-customer-interaction` ni `intelligence-copilot`, no procesar jobs y no usar proveedores de IA durante la ventana.
- No realizar operaciones Git remotas, stage, commit, push ni merge.

**Estado actual:** **Operaciones 1, 2 y 3 ejecutadas (GO)**. Liberación coordinada del Sanitizador 2.1 completada; IA permanece `false` y sin cron de experiencia. No se ejecutó ninguna otra escritura remota y no fue necesario rollback.
