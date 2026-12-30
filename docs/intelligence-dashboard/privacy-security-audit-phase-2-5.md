# Validación SQL local e integración — Fase 2.5

**Proyecto:** Komanda Intelligence Dashboard — versionado, alertas, idempotencia, concurrencia y PostgREST
**Rama:** `feature/komanda-intelligence-dashboard`
**HEAD auditado:** `304dff12c8bdd43615f53929976678d714fbf5a9` (`304dff1`)
**Fecha:** 2026-12-29 / 2026-12-30 (UTC)
**Carácter:** validación exclusivamente local en PostgreSQL efímero y PostgREST local aislado. Datos 100 % sintéticos. Sin `supabase db reset`, `db push`, `link`, SQL remoto, despliegues, secretos/Vault, push, merge, PR, commits ni stage. Sin conexión al proyecto de producción `rpcivoqkuwwkyfmqprcz`. No se modificó el worktree IMAP.

---

## 1. Resumen ejecutivo

La migración real `20261229210000_customer_experience_privacy_versioning.sql` se aplicó con éxito en PostgreSQL local efímero sobre el esquema base compatible y se validaron ejecutando SQL real:

- **H-23-01 versionado:** PASS. Payload sin versión → legacy `'1.0'`; `1.0` se conserva; `2.0` se registra; histórico pre-migración queda `'1.0'`; obsoletos detectados; reintento no duplica; restricción única/NOT NULL/DEFAULT correctos.
- **H-23-05 alertas:** PASS funcional en ciclo v1→v2→v3, actualización de alerta activa, resolución automática de alerta no justificada, conservación de historial y respeto a resolución humana. **Hallazgo nuevo H-25-01:** reintentos repetidos del mismo análisis insertan eventos `updated` duplicados idénticos y reportan `alerts_updated=1` sin cambio real.
- **H-23-06 concurrencia:** PASS en pruebas reales con dos sesiones independientes: worker vs reproceso, dos reprocesos simultáneos, dos workers, trabajo `processing`, `attempts` de `pending`, dead-letter, rollback transaccional, job huérfano y reintento tras fallo.
- **RPC/PostgREST:** PASS con PostgREST 12.2.3 local real. Esquema cargado, columna nueva visible, RPC con permisos correctos y recarga real de caché al ejecutar `NOTIFY pgrst, 'reload schema'` (log “Received a schema cache reload message”).
- **RLS/permisos:** PASS en la matriz local anon / authenticated staff / portal read_only / service_role; RLS filtra correctamente; sin cambios de políticas; diseño mono-organización.
- **Bloqueos/rendimiento:** medido con 3 000 análisis sintéticos. `DROP/ADD CONSTRAINT` bloquea lectores (`AccessExclusiveLock` en espera frente a `AccessShareLock`); la migración esperó 3.59 s a un lector que retenía lock 4 s. Reaplicación idempotente exitosa (0.16 s). Volumen pequeño, no representativo de producción.

**Dictamen:** **NO APTO** para avanzar a staging conforme a la condición de finalización de esta fase, debido al hallazgo **H-25-01** (eventos `updated` duplicados en reintentos del mismo análisis) detectado en la prueba ejecutada “dos intentos del mismo análisis / duplicación de eventos”. El resto de los criterios de H-23-01/05/06/07, RLS y PostgREST local pasó. Se documenta la causa probable y corrección propuesta; no se corrigió código en esta fase.

---

## 2. Commit y rama auditados

| Dato | Valor |
| --- | --- |
| Rama | `feature/komanda-intelligence-dashboard` |
| HEAD | `304dff12c8bdd43615f53929976678d714fbf5a9` |
| Commits nuevos | Ninguno |
| Estado inicial | Cambios locales Fase 2.4 intactos; informe 2.3 y 2.4 presentes |
| Estado final | Solo se agregó `docs/intelligence-dashboard/privacy-security-audit-phase-2-5.md`; cambios Fase 2.4 intactos |
| Worktree IMAP | No fue modificado por esta fase. Observado en solo lectura: rama `feat/imap-recepcion-produccion`, con cambios locales propios; su HEAD cambió externamente durante la sesión (`3a61d19` al inicio, `e7dad3a` al cierre), sin intervención de estos comandos |

---

## 3. Entorno PostgreSQL utilizado

| Componente | Valor |
| --- | --- |
| Motor PostgreSQL | `PostgreSQL 16.16 on x86_64-pc-linux-musl` (imagen Docker `postgres:16-alpine`) |
| Contenedor PG | `ce-fase25-pg` efímero (`--rm`), puerto `127.0.0.1:55439` |
| Bases locales | `ce_fase25` (funcional/RLS/PostgREST), `ce_conc` (concurrencia limpia), `ce_perf` (bloqueos/volumen) |
| PostgREST | Imagen `postgrest/postgrest:v12.2.3`, contenedor efímero `ce-fase25-pgrst`, puerto `127.0.0.1:55440`, red Docker nueva `ce-fase25-net` |
| Extensiones requeridas | Ninguna adicional; funciones core (`gen_random_uuid`, `sha256`, etc.) disponibles en PG 16 |
| Limpieza | Contenedores `ce-fase25-pg`/`ce-fase25-pgrst` eliminados y red `ce-fase25-net` eliminada; puertos 55439/55440 libres |

---

## 4. Garantías de aislamiento

- Contenedor PostgreSQL creado nuevo para esta fase con `docker run --rm`, sin reutilizar contenedores/volúmenes existentes y sin montar volúmenes de producción ni del repositorio.
- Puerto ligado únicamente a `127.0.0.1:55439`; base de datos nueva llamada `ce_fase25`; bases derivadas locales `ce_conc`/`ce_perf`.
- Sin uso de `supabase link`, CLI de Supabase, credenciales de producción, ni conexión a `rpcivoqkuwwkyfmqprcz` o cualquier host remoto.
- Todos los datos insertados fueron UUID/textos sintéticos (`Admin Sintetico`, `Ticket sintetico`, `proveedor-sintetico`, etc.).
- PostgREST local conectado exclusivamente al contenedor efímero mediante red Docker nueva y credenciales locales efímeras (`authenticator`/`authpass_local_ephemeral`, JWT secreto local).
- Los scripts de prueba se ubican en `/tmp/opencode/` (fuera del repositorio) y no se ejecutaron contra otra base.

---

## 5. Migraciones y esquema aplicados

Orden ejecutado sobre base nueva:

1. **Stub local mínimo** `/tmp/opencode/ce_stub_fase25.sql` (no es migración del repo): roles `anon`, `authenticated`, `service_role` (BYPASSRLS), esquema `auth` con `auth.users`/`auth.uid()`/`auth.jwt()`, tablas mínimas `profiles`, `helpdesk_clients`, `contacts`, `accounts`, `branches`, `ticket_categories`, `tickets`, `ticket_comments`, `knowledge_config`, helpers `is_admin()`, `is_technician_or_admin()`, `portal_is_support_staff()`, `portal_can_view_ticket(uuid)` y privilegios mínimos.
2. **Migración base real:** `supabase/migrations/20261229180000_customer_experience_intelligence.sql` — exit 0.
3. **Fixtures pre-migración** con un análisis y trabajo históricos sin columna `sanitizer_version` y comentario de alerta histórica.
4. **Migración real de versionado:** `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql` — **exit 0**, tiempo 0.09 s en base pequeña.

Dependencias comprobadas: tablas de tickets/comentarios/perfiles/configuración, `auth.uid()`/`auth.jwt()`, helpers de rol/portal, `gen_random_uuid()` y `sha256()`. No se aplicaron migraciones históricas adicionales porque el stub cubrió las dependencias mínimas.

---

## 6. Resultado H-23-01 — Versionado (ejecutado realmente)

### Evidencias SQL clave

```text
D) Histórico pre-migración:
   sanitizer_version = '1.0' (análisis y job histórico) — nunca '2.0'
A) Payload antiguo sin sanitizer_version:
   completar_customer_interaction_job => {"sanitizer_version":"1.0"}
   análisis => '1.0'; job => '1.0'
B) Payload explícito '1.0':
   análisis => '1.0'
C) Payload explícito '2.0':
   análisis => '2.0'
F) Reintento mismo análisis:
   analysis_id idéntico en ambos intentos; 1 fila en customer_sentiment_analyses
G) Edge antigua sobre job nuevo 2.0 (sin declarar versión):
   análisis => '1.0'; job actualizado a '1.0'
E) customer_experience_analyses_obsoletas(500):
   histórico=1 detectado; legacy 1.0=3 detectados; vigentes 2.0=0 detectados
H) Restricciones:
   DEFAULT='1.0'::text; UNIQUE ampliada rechaza duplicado;
   sanitizer_version NULL rechazado; índice único ampliado presente
```

### Resultado

**PASS.** Se cumple: no certificar `2.0` sin declaración del procesador; distinguir histórico/legacy de procesado 2.0; detectar obsoletos; idempotencia UPSERT; compatibilidad Edge antigua/esquema nuevo; restricciones e índice.

---

## 7. Resultado H-23-05 — Alertas (ejecutado realmente)

### Ciclo v1 → v2 → v3

1. v1: análisis A1 + alerta `high_frustration` activa.
2. v2: análisis A2 (nueva versión), alerta `high_frustration` actualizada en sitio a A2 con evidencia/recomendación v2; se inserta `negative_sentiment` activa.
3. v3: análisis A3; `high_frustration` actualizada a A3 con evidencia/recomendación v3; `negative_sentiment` pasa a `resolved` con `resolved_at`, evento `status_changed` y evento `updated` motivo `alerta_obsoleta_por_reprocesamiento`.

Resultado real:

```text
v3 resultado={"ok":true,"analysis_id":"1902fdc2-...","alerts_updated":1,"alerts_inserted":0,"alerts_obsolete":1,"sanitizer_version":"3.0"}
CICLO_V1_V2_V3_OK alerta_activa=<id>, alerta_resuelta=<id>, eventos=6
```

Verificado: una alerta activa por interacción+tipo; ninguna alerta activa conserva evidencia de análisis obsoleto; historial de análisis y eventos conservado; análisis v1/v2/v3 existen (3 filas); alertas totales=2 sin duplicados.

### Resolución humana

- v1 con alerta activa → resolución manual `resolved`.
- Reproceso v2 con la misma alerta: la alerta cerrada permanece `resolved` (analysis_id=A1); se crea una nueva alerta activa para A2 con `dedupe_key` versionada `...:analysis:<A2>`. Total 2 alertas (1 histórica resuelta + 1 activa), sin duplicados para el mismo análisis.
- Alerta resuelta manualmente y v2 sin esa alerta: permanece `resolved`; no se crea nueva alerta; 0 activas.

### Hallazgo nuevo H-25-01 — Reintentos repetidos duplican eventos `updated`

Al reintentar el mismo análisis v3 (mismo `analysis_id`, misma alerta y misma evidencia), el RPC:

- Actualiza de nuevo la misma alerta activa y reporta `alerts_updated=1`.
- Inserta un nuevo evento `updated` con `analysis_id_anterior = analysis_id_nuevo = A3` y versiones idénticas.
- Un segundo reintento adicional produce dos eventos idénticos en metadata:

```text
alert_id = 7986384b-...
action = updated
motivo = reprocesamiento_version
analysis_id_anterior = 1902fdc2-4f42-41a4-8441-0b91d543c15a
analysis_id_nuevo    = 1902fdc2-4f42-41a4-8441-0b91d543c15a
count = 2
```

- No se duplican análisis (3) ni alertas (2); el problema es de idempotencia de auditoría/contador (`alerts_updated` y eventos).
- **Causa probable:** en `completar_customer_interaction_job`, la rama de alerta activa siempre ejecuta `UPDATE` e `INSERT` en `customer_experience_alert_events` sin comparar si `v_existente.analysis_id = v_analysis_id` y si los campos de alerta cambiaron.
- **Corrección propuesta:** si `v_existente.analysis_id = v_analysis_id` y los campos normalizados (`severity`, `title`, `description`, `evidence`, `recommendation`) no cambiaron (`IS NOT DISTINCT FROM`), omitir `UPDATE` e `INSERT` de evento y no incrementar `alerts_updated`. Si cambiaron con el mismo análisis, actualizar con metadata `motivo = actualizacion_mismo_analisis` (o similar). Repetir prueba de dos/tres reintentos.
- **Estado:** NO CORREGIDO en esta fase (Fase 2.5 es de validación); prueba de “duplicación de eventos” **FALLA**.

---

## 8. Resultado H-23-06 — Concurrencia (dos sesiones PostgreSQL independientes reales)

Se usaron sesiones `psql` separadas (procesos/conexiones independientes) coordinadas con `pg_sleep` y locks reales; no consultas secuenciales en una sola conexión.

| Escenario | Ejecución real | Resultado |
| --- | --- | --- |
| **A/D. Worker con lock/claim vs reproceso administrativo** | Sesión A: `BEGIN; reclamar('worker-A'); pg_sleep(4); COMMIT`. Sesión B a 1 s: `reprocesar_customer_experience(1,true,false)` | B devolvió `reencolados=0, omitidos_ocupados=1`; job final `processing`, `attempts=1`, `locked_by=worker-A`, lock presente; no sobrescrito. **PASS** |
| **B/F. Dos reprocesos administrativos simultáneos** | Sesión A `reprocesar(1)` + `pg_sleep(4)`; Sesión B a 1 s `reprocesar(1)` sobre job `pending attempts=2` | A: `reencolados=1`; B: `omitidos_ocupados=1, reencolados=0`; job final `pending attempts=2 sanitizer_version=2.0`; `attempts` preservado y sin doble reproceso. **PASS** |
| **C. Dos workers concurrentes** | Worker C1 `BEGIN; reclamar('worker-C1'); pg_sleep(4); COMMIT`; Worker C2 a 1 s `reclamar('worker-C2')` | C1 obtuvo job 306 (`attempts=1`); C2 devolvió `NULL`; final `processing`, `locked_by=worker-C1`, un solo claim. **PASS** |
| **E. Trabajo en `processing`** | Job 302 preexistente `processing/attempts=1/locked_by=worker-E`; `reprocesar(1,true,false)` | `reencolados=0, omitidos_ocupados=0, obsoletos=0`; job 302 siguió `processing attempts=1 locked_by=worker-E sanitizer_version=1.0`. No sobrescrito. **PASS** |
| **F. `pending` con `attempts>0`** | Job 305 `pending attempts=2`; reproceso administrativo | Final `pending attempts=2 sanitizer_version=2.0`; `attempts` no reiniciado. **PASS** |
| **G. `dead_letter`** | Job 304 `dead_letter attempts=4 locked_by=worker-old`; reproceso con `p_incluir_dead_letter=false` y luego `true` | False: sin tocar (sigue `dead_letter/4/worker-old/1.0`). True: `reencolados=1, dead_letter_rehabilitados=1`; final `pending attempts=0 locked_by NULL sanitizer_version=2.0`. **PASS** |
| **H. Fallo transaccional** | `BEGIN; reprocesar(1); SELECT 1/0; ROLLBACK;` | Error controlado; job 307 volvió a `pending attempts=2 sanitizer_version=1.0`, sin estado parcial. **PASS** |
| **I. Trabajo huérfano** | Interacción 308 `completed` con análisis vigente 2.0 + job `pending`; `registrar_customer_interaction` con IA habilitada | Job final `completed`, `last_error='Análisis vigente ya disponible'`, `completed_at` presente, interacción `completed`. **PASS** |
| **J. Reintento tras fallo** | Job 309 `pending attempts=2`; `fallar(..., terminal=false)`; luego `reprocesar(1)` | Fallo: `terminal=false`, backoff 120 s, `attempts=2`. Reproc: `pending attempts=2 sanitizer_version=2.0 available_at<=now()`; intentos preservados. **PASS** |

**Resultado:** no se detectaron carreras, pérdida de locks, sobrescritura de `processing`, reinicio incorrecto de `attempts` ni estados parciales en los escenarios ejecutados. **PASS** (salvo H-25-01 de alertas que no es concurrencia).

---

## 9. Resultado RPC y PostgREST

### Contratos RPC (catálogo PostgreSQL)

- Firmas y tipos coinciden con el contrato base: `completar_customer_interaction_job(uuid,jsonb,jsonb)→jsonb`, `registrar_customer_interaction(...)→uuid`, `encolar_interacciones_historicas(integer,integer)→jsonb`, `reprocesar_customer_experience(integer,boolean,boolean)→jsonb`, `customer_experience_analyses_obsoletas(integer)→TABLE(...)`, `customer_experience_processing_versions()→TABLE(...)`, más cola `reclamar/liberar/fallar`.
- `completar` retorna además `alerts_updated` y `alerts_obsolete`; `reprocesar` retorna además `omitidos_ocupados`; retrocompatibles con clientes existentes.
- Todas las funciones de versionado/cola relevantes: `SECURITY DEFINER=t`, `proconfig={"search_path=pg_catalog, public"}`.
- Permisos: `anon` sin EXECUTE en RPCs internas y admin; `authenticated` con EXECUTE solo en RPCs con guarda admin/owner (`obsoletas`, `reprocesar`, `encolar`, `configurar`) y SELECT en tablas; `service_role` con EXECUTE en `processing_versions`, `completar`, `reclamar`, `liberar`, `fallar`, `encolar`, `obsoletas`, `reprocesar`.
- `registrar_customer_interaction` no es ejecutable por `service_role` (solo owner `postgres`; triggers y funciones `SECURITY DEFINER` la invocan como owner). El comentario de la migración que menciona “trigger y service_role” es inexacto; ver H-25-02. Base migration ya la revocaba de PUBLIC/anon/authenticated sin grant a service_role; no bloquea los flujos reales (triggers/definer).

### PostgREST local real (12.2.3)

Se ejecutó PostgREST real conectado al PostgreSQL efímero y se verificó por HTTP:

```text
Startup: Successfully connected to PostgreSQL 16.16; Schema cache loaded 15 Relations, 28 Functions
GET /customer_sentiment_analyses?select=id,sanitizer_version (JWT admin) => HTTP 200 con sanitizer_version
GET misma tabla (JWT portal read_only) => HTTP 200 []
GET misma tabla (anon) => HTTP 401 permission denied for table
POST /rpc/customer_experience_analyses_obsoletas (admin) => HTTP 200 array con análisis obsoletos
POST /rpc/customer_experience_processing_versions (service_role) => HTTP 200 [{"prompt_version":"1.1","schema_version":"1.0","sanitizer_version":"2.0"}]
POST /rpc/customer_experience_processing_versions (admin) => HTTP 403 permission denied for function
POST /rpc/reprocesar_customer_experience (anon) => HTTP 401 permission denied for function
```

**Recarga real de esquema:**

1. Se creó función local `ce_fase25_ping()` y se ejecutó `NOTIFY pgrst, 'reload schema';`.
2. Log PostgREST: `Received a schema cache reload message on the "pgrst" channel`, `Schema cache loaded 15 Relations, 29 Functions`.
3. `POST /rpc/ce_fase25_ping` con JWT admin → HTTP 200 `"pong"`.

Conclusión: **validado con PostgreSQL local** y **validado con PostgREST local real**. Queda pendiente la validación en Supabase hosting/staging con gateway, JWT reales de Supabase y configuración de proyecto (no se afirma validación de Supabase remoto).

---

## 10. Resultado RLS y permisos

| Prueba | Resultado |
| --- | --- |
| RLS habilitada en 5 tablas (`customer_interactions`, `customer_sentiment_analyses`, `customer_experience_alerts`, `customer_experience_alert_events`, `customer_interaction_jobs`) | **PASS** (`relrowsecurity=t`) |
| Admin autenticado (`authenticated`, perfil admin) ve las 5 tablas | **PASS** (18 interacciones, 12 análisis, 5 alertas, 17 jobs, 11 eventos en `ce_fase25`) |
| Portal `read_only` autenticado: `portal_is_support_staff()=false` | **PASS**: 0 filas en interacciones/análisis/alertas (RLS filtra) |
| Anon: SELECT tablas | **PASS** denegado (`permission denied for table customer_sentiment_analyses`) |
| Anon: EXECUTE RPCs | **PASS** denegado (`permission denied` en obsoletas/reprocesar) |
| Admin autenticado: UPDATE columnas de seguimiento (`status`) | **PASS** (`UPDATE 1` en transacción rollback) |
| Admin autenticado: UPDATE `evidence` | **PASS** denegado (`permission denied for table customer_experience_alerts`); solo columnas permitidas por grant |
| Técnico autenticado: `reprocesar_customer_experience` | **PASS** error `42501 No autorizado: se requiere rol admin u owner` |
| Técnico autenticado: `analyses_obsoletas` | **PASS** devuelve 0 filas (sin error) |
| Service role: SELECT tablas y EXECUTE RPCs backend | **PASS** (BYPASSRLS + grants); `registrar` no ejecutable (ver H-25-02) |
| `SECURITY DEFINER` + `search_path` | **PASS** en 9 funciones revisadas |
| Diseño mono-organización | Confirmado: no existe `organization_id` ni tabla de organizaciones; no se declara aislamiento multi-tenant. No se modificaron políticas. |

Pendiente de staging: prueba con JWT reales emitidos por Supabase GoTrue/gateway y RLS sobre datos reales autorizados.

---

## 11. Resultado de bloqueos y rendimiento

Base sintética `ce_perf`: 3 000 interacciones, 3 000 análisis, 3 000 jobs, 3 000 alertas (volumen pequeño; no representa producción a gran escala).

| Prueba | Medición/observación |
| --- | --- |
| Migración en base pequeña sin carga | **0.09 s** exit 0 |
| Migración con lector activo en `customer_sentiment_analyses` | Lectura mantenía `AccessShareLock`; migración quedó esperando `AccessExclusiveLock` (`granted=f`); tiempo total **3.59 s** (el lector durmió 4 s; la migración esperó ~3 s a que liberara el lock) |
| Reaplicación de migración sobre 3 000 análisis | exit 0, **0.16 s**; 3 000 filas siguieron en `'1.0'`; restricción/índice preservados |
| Índices resultantes en `customer_sentiment_analyses` | PK, `customer_sentiment_analyses_version_unique` ampliado con `sanitizer_version`, y 4 índices existentes; no se agregaron índices redundantes |
| `customer_experience_analyses_obsoletas(200)` sobre 3 000 análisis | `Function Scan` 9.6 ms (200 filas), 859 buffers |
| `reprocesar_customer_experience(200,true,false)` sobre 3 000 pendientes obsoletos | 60.7 ms en transacción revertida con rollback (200 reencolados) |
| Locks observados | `AccessExclusiveLock` en espera por `DROP/ADD CONSTRAINT`/`ALTER TABLE`; bloquea lectores/escritores mientras espera y durante la operación |

**Riesgo operativo:** el `DROP/ADD CONSTRAINT` y el `ADD COLUMN` toman bloqueo fuerte; la migración debe ejecutarse en ventana controlada con `lock_timeout`/monitoreo y verificar la recarga PostgREST. La medición con 3 000 filas es orientativa; validar con volumen representativo en staging.

---

## 12. Evidencias SQL y sesiones concurrentes

- Scripts temporales locales usados en `/tmp/opencode/`:
  - `ce_stub_fase25.sql` (stub de esquema local)
  - `ce_fixtures_pre.sql` (histórico pre-migración + alerta histórica)
  - `ce_test_h2301.sql` / `ce_test_h2301_constraints.sql`
  - `ce_test_h2305.sql` / continuación manual
  - `ce_fixtures_concurrency.sql` y sesiones `ses_a.sql`, `ses_b.sql`, `ses_admin_a/b.sql`, `ses_worker_c1/c2.sql`, `ses_fail_tx.sql`
  - `perf_reader.sql`, `perf_repro.sql`
- Las pruebas concurrentes usaron dos procesos `psql` independientes con `BEGIN; ... pg_sleep(...); COMMIT/ROLLBACK` y una segunda sesión que ejecutó el RPC durante el lock; los resultados fueron capturados en `/tmp/opencode/*.out`.
- No se guardaron ni usaron datos personales reales; todos los fixtures son sintéticos.

---

## 13. Resultados de pruebas del repositorio (Fase 8)

| Validación | Resultado | Comparación línea base |
| --- | --- | --- |
| `npx vitest run tests/sanitizacionIA.test.ts tests/customerExperience.test.ts tests/customerExperiencePrivacyVersioning.test.ts` | **86/86 pasaron** (3 archivos) | Igual que Fase 2.4 |
| `npx vitest run` | **631 pasaron / 2 fallos preexistentes** (633 total): `ticketEmailTemplates.test.ts` y `transferService.test.ts` | Igual que Fase 2.4; no se tocaron |
| `npm run build` | **Exitoso (exit 0)** | Igual |
| `npx tsc -p tsconfig.app.json --noEmit` | **128 errores preexistentes**, **0 en archivos auditados** | Igual |
| `npm run lint` | **2 errores preexistentes** en `AuditDashboard.tsx:486,520`, **0 nuevos en archivos auditados** | Igual |
| Deno check `--no-lock` (sanitizacion, customer-experience, ai-proveedores, processor, copilot) | **exit 0** | Igual |

No se ocultaron ni modificaron fallos ajenos al alcance.

---

## 14. Hallazgos nuevos

| ID | Severidad | Estado | Descripción |
| --- | --- | --- | --- |
| **H-25-01** | MEDIO (idempotencia de auditoría) | **NO CORREGIDO** | Reintentos repetidos del mismo análisis (mismo `analysis_id`) sobre una alerta activa insertan eventos `updated` idénticos (`analysis_id_anterior = analysis_id_nuevo`) y reportan `alerts_updated=1` sin cambio real. Dos reintentos adicionales produjeron `count=2` de evento idéntico en `customer_experience_alert_events`. No duplica análisis ni alertas. Causa: rama de actualización de alerta activa no compara `analysis_id`/campos antes de actualizar y registrar evento. Corrección propuesta en sección 7. |
| **H-25-02** | BAJO (documentación/permisos) | Observación | `registrar_customer_interaction` solo tiene EXECUTE para owner (`postgres`), no para `service_role`, pese a que el comentario de Fase 2.4 dice “triggers y service_role”. Los triggers y funciones `SECURITY DEFINER` funcionan como owner; no hay flujo Edge que la llame directamente. Alinear comentario/documentación o decidir grant explícito si se requiere invocación backend directa. |

---

## 15. Riesgos pendientes

- **H-25-01** debe corregirse y revalidarse con reintentos repetidos antes de considerar la idempotencia de alertas cerrada.
- Validación en **Supabase staging/hosting** con JWT reales, gateway, PostgREST del proyecto (no solo local), `verify_jwt` desplegado y RLS real: pendiente.
- **Proveedores IA reales** y flujos Edge completos con `fetch` real: pendientes (no autorizados).
- **Volumen de producción:** mediciones con 3 000 filas son orientativas; validar duración/bloqueo de `DROP/ADD CONSTRAINT` con datos representativos en staging y ventana con `lock_timeout`.
- **H-25-02:** aclarar permisos de `registrar_customer_interaction` para service_role si algún backend lo requiere; mantener mínimo privilegio.
- El dictamen no es apto para staging por H-25-01; no se ejecutó ninguna acción remota.

---

## 16. Recomendaciones

1. Corregir H-25-01 en `completar_customer_interaction_job`: detectar no-op por `analysis_id` y campos iguales; no insertar evento duplicado ni contar `alerts_updated` si no hubo cambio. Repetir la prueba de dos/tres reintentos y validar que eventos solo se registren en transiciones reales o cambios de contenido.
2. Aclarar H-25-02 (comentario y permisos de `registrar_customer_interaction`).
3. Tras corregir H-25-01, repetir la validación local (SQL + Vitest) y luego preparar staging con JWT/RLS reales, ventana de bloqueo y proveedor IA de pruebas.
4. Mantener los cambios de Fase 2.4 sin descartar; no hacer commit/stage hasta autorización.

---

## 17. Dictamen final

# **NO APTO**

**Fundamento:** las pruebas reales de H-23-01 (versionado), H-23-06 (concurrencia), RPC/PostgREST local, RLS/permisos y bloqueos pasaron; sin embargo, la prueba ejecutada de **reintentos del mismo análisis / duplicación de eventos** falló con **H-25-01** (eventos `updated` duplicados idénticos y `alerts_updated` sin cambio real). Conforme a la condición de finalización de la fase, no se declara aptitud hasta corregir H-25-01 y repetir la validación. No se inició staging ni producción; no se ejecutaron operaciones remotas, migraciones remotas ni despliegues. Se espera autorización explícita para la corrección y validación posterior.
