# Fase 4.21-B — Prechecks remotos y evaluación de liberación controlada del sanitizador 2.1

**Proyecto:** Komanda ITSM — Intelligence Dashboard

**Rama local:** `feature/komanda-intelligence-dashboard`

**Proyecto consultado:** `rpcivoqkuwwkyfmqprcz` (production)

**Fecha de verificación:** 2026-12-30 10:29 UTC (aprox.)

**Dictamen:** **NO APTO** para autorizar la liberación en el estado actual — bloqueo por respaldo/restauración no verificables y artefactos de rollback no capturados.

> En esta fase solo se ejecutaron consultas remotas de lectura y validaciones locales. No se modificó producción, no se ejecutaron migraciones, no se desplegaron Edge Functions ni Vercel, no se modificó `knowledge_config`, no se activó IA/cron, no se procesaron ni reclamaron jobs, no se invocaron proveedores IA y no se realizaron operaciones Git remotas ni stage/commit/push/merge.

---

## 1. Resumen ejecutivo

Se verificó el estado real de producción mediante consultas de solo lectura y la lista de funciones desplegadas:

- El proyecto consultado es el correcto: `rpcivoqkuwwkyfmqprcz` (producción, región `us-west-2`).
- `knowledge_config` mantiene los valores históricos esperados: `prompt_version=1.1`, `schema_version=1.0`, `sanitizer_version=2.0`; `ia_experiencia_habilitado=false`.
- La función `public.customer_experience_processing_versions()` conserva la definición histórica con fallbacks `1.1/1.0/2.0`; el resultado vigente derivado de configuración y definición es `1.1 / 1.0 / 2.0`. Su ejecución directa no fue posible con el rol `supabase_read_only_user` porque el permiso está revocado correctamente a ese rol (solo `service_role` tiene EXECUTE).
- Las Edge Functions `process-customer-interaction` (v6) e `intelligence-copilot` (v4) están `ACTIVE` y con `verify_jwt=true`; son versiones previas a la liberación preparada, por lo que el código nuevo aún no está desplegado (comportamiento esperado antes de Fase 4.21-C).
- Migraciones: `20261230050000_customer_experience_job_id_claim.sql` **está aplicada**; `20261230120000_update_customer_experience_processing_versions.sql` **no está aplicada** (pendiente esperada de la liberación). No hay migraciones remotas inesperadas (`remote_not_local=[]`).
- IA deshabilitada (`false`), sin cron de experiencia (`0` jobs de cron que referencien experiencia; los 11 crons activos son de otros módulos), sin jobs `processing` ni locks, sin ejecuciones recientes de experiencia.
- Inventario estable: 7 jobs completed, 9 pending, 1 dead_letter; 7 interacciones completed, 9 pending, 1 dead_letter; 7 análisis históricos `1.1/1.0/2.0`; 1 alerta activa.
- **Bloqueo:** no hay respaldo/restauración verificable. La API de backups físicos de Supabase devuelve `backups: []`, `pitr_enabled: false`; existe un archivo local cifrado de producción del 2026-12-29 (302,591 bytes) cuyo SHA-256 coincide con su `.sha256`, pero su alcance no está confirmado como respaldo completo de la base, no se desencriptó/inspeccionó y no hay evidencia de restauración probada. Tampoco hay artefactos previos de Edge Functions capturados/verificados para rollback.

Por ello, aunque los prechecks de estado operativo y versiones pendientes son mayormente favorables, el dictamen es **NO APTO** hasta resolver el bloqueo de respaldo/restauración y rollback.

---

## 2. Estado de configuración

Valores obtenidos por consulta SQL de solo lectura (sin mostrar secretos ni contenido sensible):

| Clave | Valor remoto |
|---|---|
| `ia_experiencia_habilitado` | `false` |
| `ia_experiencia_prompt_version` | `1.1` |
| `ia_experiencia_schema_version` | `1.0` |
| `ia_experiencia_sanitizer_version` | `2.0` |

Definición remota de `public.customer_experience_processing_versions()` obtenida con `pg_get_functiondef`:

- `LANGUAGE sql`, `STABLE`, `SECURITY DEFINER`, `SET search_path TO 'pg_catalog', 'public'`.
- Fallbacks actuales: `'1.1'`, `'1.0'`, `'2.0'`.
- Privilegios: el rol de consulta `supabase_read_only_user` no tiene EXECUTE (correcto); `service_role` sí lo tiene.
- Resultado vigente derivado de configuración y definición: `prompt_version=1.1`, `schema_version=1.0`, `sanitizer_version=2.0`.

No se modificó ningún valor.

---

## 3. Versiones remotas frente a versiones objetivo

| Elemento | Remoto actual | Objetivo preparado | Estado |
|---|---|---|---|
| `knowledge_config` prompt | `1.1` | `1.2` | Pendiente de migración coordinada |
| `knowledge_config` schema | `1.0` | `1.1` | Pendiente de migración coordinada |
| `knowledge_config` sanitizer | `2.0` | `2.1` | Pendiente de migración coordinada |
| Fallbacks función SQL | `1.1 / 1.0 / 2.0` | `1.2 / 1.1 / 2.1` | Pendiente de migración coordinada |
| `process-customer-interaction` desplegada | v6 (previa) | Artefacto local preparado con `2.1` | Pendiente de despliegue autorizado |
| `intelligence-copilot` desplegada | v4 (previa) | Artefacto local preparado con validación de salida | Pendiente de despliegue autorizado |

La diferencia es la esperada antes de la liberación coordinada; no se corrigió en esta fase. No se detectaron referencias activas a versiones viejas en el código local fuera de históricos/fallbacks/migraciones.

---

## 4. Estado de Edge Functions

Consulta de solo lectura mediante `supabase functions list --remote=rpcivoqkuwwkyfmqprcz`:

| Función | Estado | Versión | `verify_jwt` | Creada (UTC) | Actualizada (UTC) |
|---|---:|---:|---:|---|---|
| `process-customer-interaction` | ACTIVE | 6 | `true` | 2026-12-30 03:19:46 | 2026-12-30 06:17:48 |
| `intelligence-copilot` | ACTIVE | 4 | `true` | 2026-12-30 03:19:35 | 2026-12-30 04:48:43 |

- Ambas existen, están ACTIVE y protegidas con `verify_jwt = true`.
- Las versiones desplegadas son anteriores a los cambios locales preparados de las Fases 4.13/4.18/4.19.
- No se invocaron las funciones, no se descargó ni modificó código remoto y no se desplegó nada.

---

## 5. Estado de IA, cron y pruebas indirectas de procesamiento

- **IA:** `ia_experiencia_habilitado = false`.
- **Extensiones:** `pg_cron 1.6.4`, `pg_net 0.20.4` presentes.
- **Cron:** 11 jobs activos en `cron.job`, todos de otros módulos (retención, IMAP, newsletters, suscripciones, reglas de endpoint, resúmenes, EOS); **0** jobs con nombre/referencia a `process-customer-interaction` o `customer_experience`.
- **Ejecuciones recientes de experiencia:** 0 registros en `cron.job_run_details` para `process-customer-interaction`.
- No se identificó una tarea de cron que active procesamiento de experiencia de forma indirecta; con IA `false`, el registro de interacciones tampoco encola trabajos (`skipped`).

---

## 6. Inventario de jobs, locks y estado operativo

### 6.1 Jobs

| Estado | Cantidad |
|---|---:|
| `completed` | 7 |
| `pending` | 9 |
| `dead_letter` | 1 |
| `processing` | 0 |
| `error` | 0 |

- **Locks de jobs:** 0 con `locked_at` o `locked_by` no nulos.
- **Interacciones:** 7 `completed`, 9 `pending`, 1 `dead_letter`.
- **Dead-letter conocido:** `191d878a-84ea-46ea-8f24-964765489d6b` (`attempts=1`, `max_attempts=4`) permanece intacto.
- **Pendientes:** 9 jobs; 8 con `attempts=1` y 1 con `attempts=0` (`d7bc3ec3-fb7e-436a-8d51-40be2ea8aa57`, intacto). No se modificaron intentos ni se reclamó ningún trabajo.
- **Locks de base de datos sobre tablas de experiencia:** 0 (`pg_locks` sobre `customer_interactions`, `customer_interaction_jobs`, `customer_sentiment_analyses`, `customer_experience_alerts`, `customer_experience_alert_events`).

### 6.2 Análisis y alertas

- **Análisis totales:** 7.
- **Distribución agregada por versiones:** 7 análisis con `prompt_version=1.1`, `schema_version=1.0`, `sanitizer_version=2.0`; no se mostró contenido.
- **Alertas:** 1 total, estado `new`.
- No se modificaron análisis ni alertas; no se extrajo ni mostró texto de tickets, comentarios, correos ni evidencias.

---

## 7. Estado de migraciones

| Migración | Estado remoto | Observación |
|---|---|---|
| `20261230050000_customer_experience_job_id_claim.sql` | **Aplicada** | Requisito del procesador con `job_id` presente |
| `20261230120000_update_customer_experience_processing_versions.sql` | **No aplicada** | Pendiente esperada para la liberación coordinada |
| Historial remoto vs local | 185 remotas / 186 locales | `local_not_remote=[20261230120000_update_customer_experience_processing_versions]`; `remote_not_local=[]` |

Conclusión: no hay migraciones remotas inesperadas; la migración de `job_id` está aplicada y la única pendiente local relacionada es la nueva de versiones 2.1. No se ejecutó migración ni se modificó el historial.

---

## 8. Respaldo y rollback

### 8.1 Respaldo de base de datos / recuperación

- `supabase backups list --remote=rpcivoqkuwwkyfmqprcz --output-format json` devuelve:
  - `walg_enabled: true`
  - `pitr_enabled: false`
  - `backups: []`
  - `physical_backup_data: {}`
- En el host local existe un archivo cifrado de producción:
  - `/home/elitetechmx/backups/komanda/production/daily/2026-12-29/backup.tar.gz.gpg`
  - Tamaño: **302,591 bytes**; fecha de archivo: 2026-12-29 11:55 (hora local del host).
  - Existe `backup.tar.gz.gpg.sha256`; el SHA-256 calculado del archivo cifrado **coincide** con el checksum almacenado.
- **Limitaciones:** no se desencriptó ni inspeccionó el contenido; su alcance no está confirmado como respaldo completo de la base de datos de producción —el tamaño es muy pequeño para asumirlo— y no existe evidencia documentada de una restauración exitosa. La documentación local previa (`staging-gate-1-local-infrastructure-validation.md`, `staging-backup-restore-plan.md`) indica explícitamente que la restauración no está probada.
- No se creó, modificó, descargó ni restauró ningún respaldo.

### 8.2 Artefactos anteriores de Edge Functions

- Se dispone de metadatos de las versiones ACTIVE (v6/v4) y sus hashes/identificadores en la respuesta de `functions list`, pero **no se verificó la existencia de un artefacto/bundle previo capturado localmente** que permita un redeploy de rollback reproducible.
- El código local actual no está commiteado y contiene cambios posteriores a las versiones desplegadas; no debe asumirse que el estado actual del worktree sea el artefacto anterior.
- No se descargó ni modificó ninguna función remota.

### 8.3 Valores previos de configuración

- Los valores previos de `knowledge_config` están registrados en la evidencia de esta fase (`1.1 / 1.0 / 2.0`) y coinciden con la definición histórica de la función.
- La reversión de configuración después de generar análisis nuevos exigirá evaluación separada (los análisis `1.2/1.1/2.1` quedarían no vigentes); no se ejecutó ninguna reversión.

---

## 9. Validación local de preparación

- Rama activa confirmada: `feature/komanda-intelligence-dashboard`.
- Archivos preparados presentes:
  - `supabase/functions/_shared/sanitizacion-ia.ts` con `SANITIZER_VERSION = "2.1"`.
  - `supabase/functions/_shared/customer-experience.ts` con `PROMPT_VERSION = "1.2"`, `SCHEMA_VERSION = "1.1"`.
  - `supabase/functions/_shared/customer-interaction-processor.ts` (sin trackear; integrado en el árbol de trabajo).
  - `supabase/functions/process-customer-interaction/index.ts` e `supabase/functions/intelligence-copilot/index.ts`.
  - `supabase/migrations/20261230120000_update_customer_experience_processing_versions.sql`.
  - `docs/intelligence-dashboard/phase-4-21-a-release-preparation.md`.
  - Pruebas y frontend actualizado en cambios locales previos.
- **Pruebas focalizadas re-ejecutadas en Fase 4.21-B:** 5 archivos focales, **176/176 PASS**.
- `git diff --check`: PASS.
- No se modificó código en esta fase; no se ejecutaron stage, commit, push ni merge.

---

## 10. Matriz de prechecks

| Verificación | Estado encontrado | Esperado | Resultado real | Evidencia | Clasificación |
|---|---|---|---|---|---|
| Proyecto correcto | `rpcivoqkuwwkyfmqprcz`, producción | `rpcivoqkuwwkyfmqprcz` | Coincide | `functions list` target + consultas SQL | **PASS** |
| Rama local correcta | `feature/komanda-intelligence-dashboard` | Misma rama | Coincide | `git branch --show-current` | **PASS** |
| Integridad de artefactos locales | Archivos preparados presentes | Presentes y válidos | Presentes; pruebas 176/176 PASS | Archivos + tests focales | **PASS** |
| Artefactos integrados en commit autorizado | Cambios locales y archivos nuevos sin commit/trackear | Commit/artefacto aprobado | Pendiente | `git status` | **WARNING** |
| Migración de `job_id` | Aplicada `20261230050000` | Aplicada | Aplicada | `schema_migrations` | **PASS** |
| Migración de versionado 2.1 | No aplicada `20261230120000` | Pendiente hasta liberación | Pendiente esperada | `schema_migrations` | **WARNING** |
| Versiones remotas `knowledge_config` | `1.1 / 1.0 / 2.0` | `1.2 / 1.1 / 2.1` al liberar | Histórico esperado antes de liberar | Consulta `knowledge_config` | **WARNING** |
| Resultado `customer_experience_processing_versions()` | Definición `1.1/1.0/2.0`; ejecución directa no permitida a rol read-only | `1.2/1.1/2.1` al liberar | Verificado indirectamente por definición + config | `pg_get_functiondef` + config | **PASS (indirecto) / pendiente objetivo** |
| Edge Functions existen y ACTIVE | `process-customer-interaction` v6; `intelligence-copilot` v4 ACTIVE | Ambas ACTIVE con artefacto nuevo al liberar | ACTIVE, versiones previas | `functions list` | **WARNING** |
| `verify_jwt` | `true` en ambas | `true` | Coincide | `functions list` + `config.toml` | **PASS** |
| IA deshabilitada | `false` | `false` | Coincide | `knowledge_config` | **PASS** |
| Cron de experiencia desprogramado | 0 jobs de experiencia; 11 crons de otros módulos | 0 de experiencia | 0 de experiencia; 0 ejecuciones recientes | `cron.job`, `cron.job_run_details` | **PASS** |
| Jobs en `processing` | 0 | 0 | 0 | `customer_interaction_jobs` | **PASS** |
| Locks activos | 0 locks de jobs; 0 locks DB en tablas de experiencia | 0 | 0 | consultas SQL | **PASS** |
| Jobs pendientes | 9 pending (8 attempts=1, 1 attempts=0) | Inventariados, sin tocar | Inventariados, intactos | consulta SQL | **PASS** |
| Dead-letter | 1 (`191d878a-...`, attempts=1) | Intacto | Intacto | consulta SQL | **PASS** |
| Análisis históricos | 7 análisis `1.1/1.0/2.0` | 7 intactos | 7 intactos | consulta agregada | **PASS** |
| Alertas | 1 alerta `new` | Sin cambios | 1 `new` | consulta agregada | **PASS** |
| Migraciones inesperadas | 0 remotas sin archivo local | 0 | 0 | comparación historial local/remoto | **PASS** |
| Respaldo recuperable | API física vacía/PITR off; archivo local cifrado 302,591 bytes con checksum coincidente, alcance/restauración no verificados | Respaldo completo verificable y restauración probada | No verificable como respaldo completo ni restauración | `backups list` + metadatos locales + docs | **BLOCKER** |
| Artefactos de rollback Edge | Sin bundle/artefacto previo capturado y verificado | Artefacto previo recuperable | No verificado | `functions list` (solo metadata) + estado local | **BLOCKER** |

---

## 11. Bloqueos

1. **Respaldo/restauración no verificables (BLOCKER):** no hay backups físicos expuestos (`backups: []`), PITR deshabilitado, y el único archivo local cifrado de producción no acredita ser un respaldo completo de la base ni tiene restauración probada. Según el criterio de la fase, esto impide autorizar la liberación.
2. **Artefactos de rollback no capturados/verificados (BLOCKER):** no existe un artefacto previo recuperable y verificado de `process-customer-interaction` v6 ni de `intelligence-copilot` v4 para garantizar un redeploy de reversión reproducible. Debe capturarse/verificarse antes de cualquier cambio remoto.

---

## 12. Advertencias

1. **Versiones pendientes de liberación:** `knowledge_config`, fallbacks SQL y Edge Functions siguen en versiones previas (`1.1/1.0/2.0`; v6/v4). Es el estado esperado antes de Fase 4.21-C; requiere la ventana coordinada y la migración autorizada.
2. **Cambios locales sin commit:** las funciones, procesador, migración nueva y documentación no están integrados en un commit/artefacto aprobado. Debe resolverse en la fase de liberación con autorización de Git.
3. **Cron de otros módulos activo:** existen 11 jobs de cron activos de otros módulos; ninguno de experiencia. No representan activación de procesamiento de experiencia, pero deben monitorearse durante la ventana.
4. **Verificación indirecta de la función SQL:** la ejecución directa de `customer_experience_processing_versions()` no está disponible para `supabase_read_only_user` por diseño de privilegios; la lectura de su definición y de `knowledge_config` permite determinar el resultado `1.1/1.0/2.0`.
5. **Backups de producción en host local:** la existencia de un backup cifrado local no debe confundirse con un respaldo verificado de Supabase producción.

---

## 13. Dictamen final

**NO APTO** para autorizar la liberación controlada en el estado actual.

Fundamento: los prechecks operativos y de versiones están mayormente conformes y no hay procesamiento accidental ni cambios no autorizados, pero existen **bloqueos críticos** de la propia matriz:

- respaldo/restauración no verificables;
- artefactos previos de Edge Functions para rollback no capturados/verificados.

No se interpreta este dictamen como autorización para modificar producción. La siguiente fase **Fase 4.21-C — Liberación coordinada del sanitizador 2.1** solo podría solicitarse tras resolver o aceptar expresamente estos bloqueos con evidencia verificable de respaldo/restauración y rollback, completar el commit/artefacto autorizado y contar con autorización expresa. **No se inició Fase 4.21-C.**

---

## 14. Operaciones que requieren autorización posterior

Todas las siguientes quedan pendientes y fuera del alcance de esta fase:

- Crear/verificar un respaldo completo recuperable de producción y probar su restauración en entorno aislado (con autorización).
- Capturar y verificar artefactos/bundles previos de las Edge Functions para rollback.
- Integrar en commit autorizado los cambios locales y la migración nueva.
- Aplicar la migración `20261230120000_update_customer_experience_processing_versions.sql` en ventana coordinada con IA/cron desactivados.
- Desplegar individualmente `process-customer-interaction` e `intelligence-copilot` (y frontend si se autoriza).
- Ejecutar la prueba controlada de un único job con autorización expresa del UUID y del proveedor.
- Cualquier reprocesamiento histórico futuro.

---

## 15. Confirmación de integridad

Se confirma expresamente que en Fase 4.21-B:

- **Solo se realizaron consultas remotas de lectura** (`db query --read-only`, `functions list`, `backups list`); no se ejecutó ninguna escritura remota.
- **Producción no fue modificada.**
- **No se ejecutaron migraciones.**
- **No se desplegaron Edge Functions.**
- **No se desplegó Vercel ni frontend.**
- **No se modificó `knowledge_config`.**
- **No se habilitó IA ni se activó cron.**
- **No se procesaron, reclamaron ni reintentaron jobs.**
- **No se invocaron proveedores de IA.**
- **No se modificaron análisis históricos, alertas ni tablas.**
- **No se leyeron ni imprimieron secretos, tokens ni credenciales.**
- **No se realizaron operaciones Git remotas, stage, commit, push ni merge.**
- **No se inició la prueba controlada ni la Fase 4.21-C.**
