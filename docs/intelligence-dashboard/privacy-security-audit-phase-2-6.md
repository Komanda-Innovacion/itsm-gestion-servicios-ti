# Corrección de idempotencia y validación de permisos — Fase 2.6

**Proyecto:** Komanda Intelligence Dashboard — alertas, eventos, SQL y concurrencia
**Rama:** `feature/komanda-intelligence-dashboard`
**HEAD auditado:** `304dff12c8bdd43615f53929976678d714fbf5a9` (`304dff1`)
**Fecha:** 2026-12-29 / 2026-12-30 (UTC)
**Carácter:** corrección local de H-25-01 y H-25-02 con validación exclusivamente local en PostgreSQL 16 efímero. Datos 100 % sintéticos. Sin `supabase db reset`, `db push`, `link`, SQL remoto, despliegues, secretos/Vault, llamadas reales a proveedores IA, commits, stage, push, merge ni PR. Sin conexión al proyecto de producción `rpcivoqkuwwkyfmqprcz`. No se modificó el worktree IMAP.

---

## 1. Resumen ejecutivo

| Hallazgo | Severidad | Estado Fase 2.6 | Resumen |
| --- | --- | --- | --- |
| **H-25-01** | MEDIO | **CORREGIDO y validado en PostgreSQL local + concurrencia** | `completar_customer_interaction_job` compara `analysis_id` y todos los campos relevantes de la alerta con `IS NOT DISTINCT FROM`; si no hay cambio efectivo no ejecuta `UPDATE`, no cambia `updated_at`, no inserta evento y no incrementa `alerts_updated`. Un cambio real (incluido el mismo `analysis_id` con campos distintos) actualiza y genera exactamente un evento. La resolución automática y la resolución humana conservan su integridad. |
| **H-25-02** | BAJO | **RESUELTO (Opción A: permiso restrictivo documentado)** | `registrar_customer_interaction` solo es invocable por su owner `postgres`, triggers y funciones `SECURITY DEFINER` internas; ningún flujo Edge/RPC la llama directamente. Se mantuvieron los permisos (sin `EXECUTE` para `PUBLIC`, `anon`, `authenticated` ni `service_role`) y se corrigieron comentario y documentación. Validado con roles PostgreSQL locales reales. |

**Dictamen:** **APTO PARA STAGING**. Las pruebas SQL reales de H-25-01 (secuenciales, rollback/reintento y dos sesiones concurrentes), H-25-02 (matriz de permisos y roles), H-23-01, H-23-05 y H-23-06 pasaron en PostgreSQL 16.16 local. La regresión general mantiene la línea base de Fase 2.5 (2 fallos preexistentes ajenos y 128 errores TypeScript preexistentes; sin errores nuevos). No se ejecutó ninguna operación remota. Staging y producción quedan pendientes de autorización y validación con JWT/PostgREST reales.

---

## 2. Commit y rama auditados

| Dato | Valor |
| --- | --- |
| Rama de trabajo | `feature/komanda-intelligence-dashboard` |
| HEAD | `304dff12c8bdd43615f53929976678d714fbf5a9` (`304dff1`) |
| Commits nuevos | Ninguno |
| Estado inicial | Cambios locales de Fase 2.4 y archivos nuevos de Fase 2.5 intactos |
| Estado final | Cambios de Fase 2.6 agregados sobre los anteriores; sin stage ni commit |
| Worktree IMAP | Verificado en solo lectura en `t3-ebf63ba5-669b82241fa51bd3`: rama `feat/imap-recepcion-produccion`, HEAD `e7dad3acc01483036b7ed3e579d2de7e91201a94`, con cambios locales propios; no fue modificado |
| Base de trabajo | Todas las ediciones y validaciones se hicieron en el worktree `komanda-intelligence-dashboard` |

---

## 3. Archivos modificados

### Modificados

- `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`
  - H-25-01: variables normalizadas de alerta, comparación NULL-safe de todos los campos relevantes, `CONTINUE` sin cambio efectivo, `motivo` diferenciado (`reprocesamiento_version` / `actualizacion_mismo_analisis`).
  - H-25-02: comentarios alineados con el contrato real (owner `postgres`, triggers y funciones `SECURITY DEFINER`; sin `EXECUTE` directo de `service_role`).
- `tests/customerExperiencePrivacyVersioning.test.ts`
  - Ajuste del contrato SQL de actualización de alerta y bloques nuevos H-25-01/H-25-02 (+4 pruebas).
- `docs/intelligence-dashboard/security-and-privacy.md`
  - Contrato explícito de permisos de `registrar_customer_interaction`.
- `docs/intelligence-dashboard/testing.md`
  - Referencia a la cobertura y escenarios SQL de Fase 2.6.
- `tests/sql/customer-experience/README.md`
  - Documentación de los nuevos escenarios H-25-01/H-25-02.

### Nuevos

- `docs/intelligence-dashboard/privacy-security-audit-phase-2-6.md` (este informe)
- `tests/sql/customer-experience/escenarios_alertas_h25_01.sql`
- `tests/sql/customer-experience/escenarios_permisos_h25_02.sql`

Se conservaron íntegramente los cambios locales de Fase 2.4 y los archivos de Fase 2.5 (no se restauró nada desde HEAD, no se descartó nada, no se ejecutó `git reset`).

---

## 4. Causa raíz H-25-01

En la versión previa de `completar_customer_interaction_job`, la rama de alerta activa (`v_existente.id IS NOT NULL`) ejecutaba siempre:

1. `UPDATE public.customer_experience_alerts ... updated_at = now()` (disparando además el trigger `trg_cea_updated_at`);
2. `INSERT INTO public.customer_experience_alert_events (...) action='updated' ...`;
3. `v_updated_alerts := v_updated_alerts + 1`.

No comparaba `v_existente.analysis_id` con `v_analysis_id` ni los campos normalizados (`severity`, `title`, `description`, `evidence`, `recommendation`). Por tanto, cada reintento idéntico del mismo análisis:

- reescribía la alerta activa y cambiaba `updated_at`;
- insertaba un evento `updated` con `analysis_id_anterior = analysis_id_nuevo` y versiones idénticas;
- reportaba `alerts_updated = 1` aunque no existiera cambio efectivo.

No duplicaba análisis ni alertas (UPSERT por clave única y dedupe), pero rompía la idempotencia de auditoría y contadores. El análisis (`ON CONFLICT ... DO UPDATE`) conserva su funcionamiento previo de UPSERT; H-25-01 se refiere a la alerta y sus eventos.

---

## 5. Solución implementada

### H-25-01 — Idempotencia de alertas

En `completar_customer_interaction_job`, antes de actualizar una alerta activa se normalizan en variables los valores que se escribirían:

```sql
v_new_severity := v_severity;
v_new_title := COALESCE(NULLIF(v_alert->>'title', ''), 'Alerta de experiencia');
v_new_description := COALESCE(
  NULLIF(v_alert->>'description', ''),
  'Revisar la interacción analizada.'
);
v_new_evidence := COALESCE(v_alert->'evidence', p_analysis->'evidence', '[]'::jsonb);
v_new_recommendation := NULLIF(btrim(v_alert->>'recommendation'), '');

IF v_existente.analysis_id IS NOT DISTINCT FROM v_analysis_id
   AND v_existente.severity IS NOT DISTINCT FROM v_new_severity
   AND v_existente.title IS NOT DISTINCT FROM v_new_title
   AND v_existente.description IS NOT DISTINCT FROM v_new_description
   AND v_existente.evidence IS NOT DISTINCT FROM v_new_evidence
   AND v_existente.recommendation IS NOT DISTINCT FROM v_new_recommendation THEN
  CONTINUE;
END IF;

UPDATE public.customer_experience_alerts
SET analysis_id = v_analysis_id,
    severity = v_new_severity,
    title = v_new_title,
    description = v_new_description,
    evidence = v_new_evidence,
    recommendation = v_new_recommendation,
    updated_at = now()
WHERE id = v_existente.id;
```

Decisiones:

- Comparación **NULL-safe** con `IS NOT DISTINCT FROM` en todos los campos relevantes; no se compara solo `analysis_id` ni timestamps.
- **Sin cambio efectivo:** se omite `UPDATE` y el `INSERT` de evento; `updated_at`, `alerts_updated` y el historial permanecen estables.
- **Cambio con nuevo `analysis_id`:** se conserva la trazabilidad y el evento usa `motivo = 'reprocesamiento_version'` con `analysis_id_anterior`/`analysis_id_nuevo` y versiones, como antes.
- **Cambio de campos con el mismo `analysis_id`:** se actualiza la alerta y se registra un único evento con `motivo = 'actualizacion_mismo_analisis'`. Así no se ignora un cambio legítimo de severidad/evidencia/recomendación/título/descripción.
- **Resolución automática de obsoletas:** sin cambios; solo selecciona alertas activas (`new`, `acknowledged`, `in_progress`). Tras resolverlas pasan a `resolved` y los reintentos ya no las seleccionan, por lo que no se duplica el evento de resolución.
- **Resolución humana:** sin cambios; una alerta `resolved`/`dismissed` no se reabre ni se sobrescribe. Si ya refleja el mismo análisis no se duplica; si llega un análisis nuevo que justifica el tipo se crea una alerta activa nueva con `dedupe_key` versionada por `analysis_id`, manteniendo intacta la histórica.
- **Concurrencia:** se mantiene el orden de bloqueo `job FOR UPDATE` → `interaction FOR UPDATE` → alerta activa `FOR UPDATE`. La segunda sesión espera, reevalúa con los datos confirmados y, al no haber cambio efectivo, no actualiza ni inserta eventos. No se usaron locks nuevos ni se cambió el contrato de la cola.
- **Historial:** no se borran alertas, análisis ni eventos; no se modificó `customer_experience_alert_events` ni sus triggers.

### H-25-02 — Contrato de permisos (Opción A)

Se determinó el uso real de `registrar_customer_interaction`:

- **Funciones SQL internas:** `encolar_interacciones_historicas` (en la migración de versionado) la invoca con `PERFORM`; es `SECURITY DEFINER` y se ejecuta como owner `postgres`.
- **Triggers:** `trg_ticket_comments_interaccion*` y `trg_tickets_interaccion_inicial*` son funciones `SECURITY DEFINER` en la migración base y la invocan como owner `postgres`.
- **Edge Functions / frontend / RPC directa:** no existe ninguna llamada a `registrar_customer_interaction` en `supabase/functions` ni en `src` (búsqueda en el repositorio y en `rpc(...)`).
- **Owner:** `postgres` conserva `EXECUTE` (`proacl = {postgres=X/postgres}`).

Conclusión: **Opción A**. No hay necesidad real de `EXECUTE` directo para `service_role`; se mantienen los permisos restrictivos y se corrigen los comentarios/documentación para reflejar que la invocación es solo interna (owner/triggers/funciones `SECURITY DEFINER`). No se concedieron permisos nuevos.

---

## 6. Evidencia de idempotencia — escenarios secuenciales H-25-01

Escenario reproducible ejecutado: `tests/sql/customer-experience/escenarios_alertas_h25_01.sql` sobre PostgreSQL 16.16 local con la migración aplicada. Los pasos usan transacciones separadas para que `now()`/`updated_at` cambien entre reintentos. Salida real destacada:

```text
NOTICE:  H25_01_V1_OK alerta=7d871eb0-4028-44d7-bb88-4155e26f0462 analisis=b0614c16-c03b-42df-a368-52aa543d3494 eventos=1
NOTICE:  H25_01_RETRY_V1_OK updated_estable=2026-12-30 01:00:34.238538+00 eventos=1
NOTICE:  H25_01_V2_OK alerta=7d871eb0-4028-44d7-bb88-4155e26f0462 analisis=9ca516ee-92f5-439e-a69e-261c05f8b646 motivo=reprocesamiento_version eventos=1
NOTICE:  H25_01_RETRY_V2_OK updated_estable=2026-12-30 01:00:34.291962+00 eventos=2
NOTICE:  H25_01_MISMO_ANALISIS_CAMBIO_OK alerta=7d871eb0-4028-44d7-bb88-4155e26f0462 titulo=H25 Alerta v2b eventos=1
NOTICE:  H25_01_RETRY_V2B_OK updated_estable=2026-12-30 01:00:34.33983+00 eventos=3
NOTICE:  H25_01_V3_OBSOLETA_OK alerta=7d871eb0-4028-44d7-bb88-4155e26f0462 status=resolved eventos_resolucion=1
NOTICE:  H25_01_RETRY_V3_OK sin_duplicar_resolucion eventos=5
NOTICE:  H25_01_MANUAL_RESUELTA_SETUP_OK alerta=937e5b42-5b39-4eb6-b7af-be5f6002d407 analisis=0511ad16-214f-4d67-a04e-2a0a8444fbe4
NOTICE:  H25_01_RETRY_RESUELTA_MANUAL_OK alerta=937e5b42-5b39-4eb6-b7af-be5f6002d407 status=resolved updated_estable=2026-12-30 01:00:34.414095+00 eventos=2
NOTICE:  H25_01_NUEVA_ALERTA_V2_OK old=937e5b42-5b39-4eb6-b7af-be5f6002d407 resuelta new=7d34b21a-2237-4ff4-89a3-31aeffd2c1f4 analysis=41934b6e-2824-4b1d-8c94-bdb8bab04684 dedupe=interaction:b2501000-0000-4000-8000-000000000002:negative_sentiment:analysis:41934b6e-2824-4b1d-8c94-bdb8bab04684
NOTICE:  H25_01_RETRY_V2_TRAS_MANUAL_OK alerta_activa=7d34b21a-2237-4ff4-89a3-31aeffd2c1f4 eventos=3 alertas=2
NOTICE:  H25_01_ROLLBACK_RETRY_OK alerta=f0aaa3bb-db44-48d4-9a50-3a3c3944ee23 eventos_creado=1
H25_01_TODOS_ESCENARIOS_SECUENCIALES_OK
```

Verificaciones realizadas por el script (todas PASS):

1. v1 crea análisis A1 y alerta activa (`alerts_inserted=1`, 1 evento `created`).
2. Reintento exacto de v1: `alerts_updated=0`, `alerts_inserted=0`, `alerts_obsolete=0`, `updated_at` idéntico, `analysis_id` idéntico, evidencia/recomendación iguales, 1 solo evento, 1 sola alerta.
3. v2 con cambio real: `alerts_updated=1`, exactamente 1 evento `reprocesamiento_version` con `analysis_id_anterior=A1` y `analysis_id_nuevo=A2`.
4. Reintento exacto de v2: `alerts_updated=0`, `updated_at` estable, eventos sin cambios.
5. Mismo `analysis_id` A2 con cambio real de título: `alerts_updated=1`, exactamente 1 evento `actualizacion_mismo_analisis`; reintento posterior no-op (`alerts_updated=0`, `updated_at` estable).
6. v3 sin la alerta: `alerts_obsolete=1`, alerta `resolved` con `resolved_at`, 1 evento de resolución (`alerta_obsoleta_por_reprocesamiento`); reintento de v3: `alerts_obsolete=0`, `resolved_at` y `updated_at` estables, sin evento nuevo.
7. Resolución humana: alerta resuelta manualmente permanece `resolved`; reintento exacto no reabre, no duplica ni agrega eventos. Nuevo análisis v2 crea una segunda alerta activa versionada; reintento de v2 no duplica.
8. Fallo transaccional simulado (subtransacción) y reintento posterior: sin estado parcial; el reintento crea exactamente 1 alerta y 1 evento `created`.

### Regresión H-23-05 observada tras la corrección

En la misma base efímera se ejecutó el ciclo v1→v2→v3 de Fase 2.5:

```text
NOTICE:  CICLO_V1_V2_V3_OK alerta_activa=110140b8-e0e8-42be-b7ae-c52035c5b1cf, alerta_resuelta=77761fc8-5a06-4841-8277-683ee42fae98, eventos=6
NOTICE:  RETRY_V3 resultado={"ok": true, "analysis_id": "6861dad5-7f60-494a-a4a3-fad77f8a14f0", "alerts_updated": 0, "alerts_inserted": 0, "alerts_obsolete": 0, "sanitizer_version": "3.0"}, analisis=3, alertas=2, eventos_antes=6, eventos_despues=6
NOTICE:  RESUELTA_MANUAL_OK old_alert=b3eb3dcd-27aa-4906-9815-0ed89b4033b7 resuelta, nueva_alerta=fbb63bbe-52b2-4118-9495-995efd94547a activa analysis=2a856c51-42fe-4fb9-aa93-c594de45e241 dedupe=interaction:bbbbbbbb-0000-4000-8000-000000000202:high_frustration:analysis:2a856c51-42fe-4fb9-aa93-c594de45e241
```

Antes de la corrección el reintento de v3 reportaba `alerts_updated=1` y agregaba eventos idénticos; ahora reporta `0` y mantiene `eventos_antes=eventos_despues=6`. El historial y la resolución humana siguen íntegros.

---

## 7. Resultados de concurrencia H-25-01 (dos sesiones PostgreSQL reales)

Base local aislada `ce_h2501_conc`, dos procesos `psql` independientes con transacciones reales, llamadas como `service_role` (con `EXECUTE` concedido a `completar_customer_interaction_job`).

| Escenario | Ejecución real | Resultado observado |
| --- | --- | --- |
| **Dos sesiones procesando el mismo análisis v1** | Sesión A: `BEGIN; completar(job1, v1, alerta); pg_sleep(4); COMMIT`. Sesión B a 1 s: `completar(job1, v1, alerta)` | A: `alerts_inserted=1, alerts_updated=0`; B esperó ~3.03 s, devolvió `alerts_inserted=0, alerts_updated=0, alerts_obsolete=0` y el mismo `analysis_id`. Estado final: 1 análisis, 1 alerta, 1 evento total, 0 eventos `updated`. **PASS** |
| **Dos sesiones intentando actualizar la misma alerta (v1→v2)** | Sesión A: `BEGIN; completar(job2, v2, alerta crít.); pg_sleep(4); COMMIT`. Sesión B a 1 s: mismo `completar(job2, v2)` | A: `alerts_updated=1`; B esperó ~3.03 s, devolvió `alerts_updated=0, alerts_inserted=0, alerts_obsolete=0`. Estado final: 2 análisis (v1,v2), 1 alerta, 2 eventos totales, exactamente 1 evento `reprocesamiento_version`, alerta con severidad `critical`, título/evidencia/recomendación v2. **PASS** |
| **Fallo transaccional real y reintento posterior al rollback** | Transacción: `BEGIN; completar(job3, v2); SELECT 1/0; ROLLBACK;` y luego reintento de v2 | Rollback: job y alerta en estado v1 (título `Conc C3 v1`), 1 análisis, 1 evento, 0 actualizaciones de v2. Reintento: devuelve `alerts_updated=1`; estado final 2 análisis, 1 alerta v2, 2 eventos totales, exactamente 1 evento `reprocesamiento_version`. **PASS** |

No se duplicaron análisis, alertas ni eventos; no hubo actualizaciones artificiales ni contadores falsos en reintentos concurrentes.

### Regresión H-23-06 en PostgreSQL local efímero

Se recreó una base limpia (`ce_conc26_clean`, sin fixtures históricos que alteraran el orden de selección) con datos sintéticos y se ejecutaron escenarios con dos sesiones `psql` independientes y `pg_sleep(4)`:

| Escenario | Resultado observado |
| --- | --- |
| Worker con lock (`worker-A`, job 301) vs reproceso administrativo | Sesión A reclamó job 301 (`processing`, `attempts=1`, `locked_by=worker-A`); B devolvió `reencolados=0, omitidos_ocupados=1`; el job permaneció `processing/1/worker-A/1.0`. **PASS** |
| Dos reprocesos administrativos simultáneos | A: `reencolados=1, obsoletos_detectados=1`; B: `reencolados=0, omitidos_ocupados=1`; job 303 final `pending`, `attempts=3` (preservado), `locked_by=NULL`, `sanitizer_version=2.0`. **PASS** |
| Dos workers concurrentes sobre un único job pendiente | En base aislada con solo job 306 pendiente: C1 reclamó job 306 (`attempts=1`, `locked_by=worker-C1`); C2 devolvió `NULL`; el job quedó `processing/1/worker-C1`. **PASS** |
| Trabajo en `processing` (job 302) | Permaneció `processing/1/worker-E/1.0` tras todos los reprocesos. **PASS** |
| `pending` con `attempts>0` (jobs 303/307/309) | Conservaron `attempts` (3/2/2), pasaron a `sanitizer_version=2.0` y `available_at<=now()`; sin reset de intentos. **PASS** |
| Fallo transaccional de reproceso | `BEGIN; reprocesar(50); SELECT 1/0; ROLLBACK;` devolvió error controlado; hash de estado de los 9 jobs antes/después idéntico (`6674885c147e413711d2904b28b3907e`), sin estado parcial. **PASS** |
| `dead_letter` (job 304) | Con `p_incluir_dead_letter=false` permaneció `dead_letter/4/worker-old/1.0`; con `true`: `reencolados=4, dead_letter_rehabilitados=1`, job 304 final `pending`, `attempts=0`, `locked_by=NULL`, `sanitizer_version=2.0`. **PASS** |
| Trabajo huérfano (job 308 con análisis vigente 2.0 e IA habilitada) | `registrar_customer_interaction` lo cerró: `completed`, `last_error='Análisis vigente ya disponible'`, `completed_at` no nulo; interacción `completed`. **PASS** |
| Fallo no terminal y reintento (job 309) | `fallar(job309,'error sintetico H2306',false)` devolvió `terminal=false`, backoff 120 s, job `pending/attempts=2`; reproceso posterior dejó `pending/attempts=2/2.0` y `available_at<=now()`. **PASS** |

---

## 8. Decisión H-25-02 y matriz de permisos

### Evidencia de uso

- `registrar_customer_interaction` se invoca dentro de `encolar_interacciones_historicas` (migración de versionado, `SECURITY DEFINER`).
- La invocan las funciones de trigger `trg_ticket_comments_interaccion`, `trg_ticket_comments_interaccion_update`, `trg_tickets_interaccion_inicial` y `trg_tickets_interaccion_inicial_update` (migración base, `SECURITY DEFINER`).
- No hay llamadas en `supabase/functions/**`, `src/**` ni RPC desde el frontend/Edge.
- `service_role` no la necesita directamente; los flujos legítimos la ejecutan indirectamente como owner `postgres`.

Se aplicó **Opción A**: mantener el permiso restrictivo y corregir el comentario de la migración y la documentación (`security-and-privacy.md`). No se concedió `EXECUTE` a `service_role` ni se modificó el diseño mono-organización.

### Matriz real (PostgreSQL 16.16 local, `ce_fase26`)

Función: `public.registrar_customer_interaction(uuid,text,uuid,text,text,text,uuid,timestamptz,text)`.

| Rol | `has_function_privilege(..., 'EXECUTE')` | Prueba de invocación real | Resultado |
| --- | --- | --- | --- |
| `postgres` (owner) | `true` | Llamada con parámetros nulos | Error de validación `22023` (ejecución permitida). **PASS** |
| `service_role` | `false` | `SET LOCAL ROLE service_role` + llamada | Error `42501 insufficient_privilege`. **PASS** |
| `authenticated` | `false` | `SET LOCAL ROLE authenticated` + llamada | Error `42501 insufficient_privilege`. **PASS** |
| `anon` | `false` | `SET LOCAL ROLE anon` + llamada | Error `42501 insufficient_privilege`. **PASS** |
| `PUBLIC` | sin grant | `information_schema.routine_privileges` | 0 filas para `PUBLIC`, `anon`, `authenticated`, `service_role`; único grant explícito `postgres EXECUTE`. **PASS** |

Metadatos verificados:

```text
prosecdef = true
proconfig = {"search_path=pg_catalog, public"}
owner     = postgres
proacl    = {postgres=X/postgres}
```

Pruebas de flujos dependientes:

- Trigger `SECURITY DEFINER` de captura: insertar un ticket sintético creó la interacción correspondiente vía `registrar_customer_interaction` como owner. **PASS**
- `service_role` invocó `encolar_interacciones_historicas(50, 3650)` (función `SECURITY DEFINER` con `EXECUTE` para `service_role`) y esta recreó la interacción vía `registrar_customer_interaction` sin que `service_role` tenga `EXECUTE` directo sobre esta última. Resultado: `{"tickets_encolados": 1, "comentarios_encolados": 0}`. **PASS**
- `SECURITY DEFINER` + `search_path` fijo evita resolución insegura de objetos; las validaciones de entrada (`22023`) permanecen dentro de la función. Sin escalamiento de privilegios ni acceso directo por PostgREST. **PASS**

Script reproducible: `tests/sql/customer-experience/escenarios_permisos_h25_02.sql` (`H25_02_PERMISOS_OK`).

---

## 9. Validación PostgreSQL local (entorno y aislamiento)

| Componente | Valor |
| --- | --- |
| Motor | `PostgreSQL 16.16 on x86_64-pc-linux-musl` (imagen Docker `postgres:16-alpine`) |
| Contenedor | `ce-fase26-pg`, creado nuevo con `--rm`, puerto `127.0.0.1:55441`, sin volúmenes ni red externa |
| Bases locales | `ce_fase26` (funcional/regresión/permisos), `ce_h2501_conc` (concurrencia H-25-01), `ce_conc26` (primera prueba de regresión H-23-06), `ce_conc26_clean` (regresión H-23-06 con orden determinista), `ce_workers26` (aislamiento de dos workers) |
| Esquema | Stub local mínimo + migración base `20261229180000_customer_experience_intelligence.sql` + fixtures sintéticos + migración `20261229210000_customer_experience_privacy_versioning.sql` (exit 0) |
| Datos | 100 % sintéticos (UUID/textos de prueba, `*@example.invalid`, `proveedor-sintetico`) |
| Scripts locales | `/tmp/opencode/ce_*` reutilizados para regresión y nuevos `/tmp/opencode/f26_*` para H-25-01/concurrencia; los escenarios reproducibles quedaron en `tests/sql/customer-experience/` |
| Aislamiento | Sin `supabase link`, sin CLI de Supabase, sin credenciales reales, sin conexión a `rpcivoqkuwwkyfmqprcz` ni hosts remotos |
| Limpieza | Contenedor `ce-fase26-pg` eliminado al terminar; no se eliminó ningún recurso preexistente |

### Resultados H-23-01 y H-23-05

- **H-23-01:** A–G PASS (payload sin versión → `'1.0'`; `'1.0'` se conserva; `'2.0'` se registra; histórico pre-migración `'1.0'`; reintento UPSERT con igual `analysis_id` y 1 fila; Edge antigua sobre job 2.0 → `'1.0'`; obsoletos detectados). Restricciones PASS en script separado (`DEFAULT='1.0'::text`, `UNIQUE` ampliada rechaza duplicado, `NOT NULL` rechaza nulo, índice único presente). Nota: el script temporal antiguo de H-23-01 tenía un error de tipado en su aserción final (declaraba `boolean` y asignaba `column_default`); no afecta al producto y se validó con el script de restricciones separado.
- **H-23-05:** ciclo v1→v2→v3 PASS, resolución automática PASS, conservación de historial PASS, resolución humana PASS y reintento v3 ahora idempotente (ver secciones 6 y 7).

---

## 10. Validación PostgREST

**No se realizó** una nueva validación con PostgREST en Fase 2.6 (no se creó contenedor PostgREST). La validación real con PostgREST 12.2.3 local de Fase 2.5 permanece como antecedente; los cambios de Fase 2.6 son cuerpo de función SQL, comentarios y pruebas/documentación, sin cambios de firmas ni de privilegios de RPC. La verificación con Supabase staging (gateway, JWT reales, PostgREST del proyecto y RLS real) sigue **pendiente de staging**.

---

## 11. Pruebas generales y regresión

Ejecutadas sobre el worktree `komanda-intelligence-dashboard`:

| Validación | Resultado | Comparación con línea base Fase 2.5 |
| --- | --- | --- |
| `npx vitest run tests/sanitizacionIA.test.ts tests/customerExperience.test.ts tests/customerExperiencePrivacyVersioning.test.ts` | **90/90 PASS** (3 archivos; +4 pruebas nuevas H-25) | Antes 86/86 |
| `npx vitest run` | **635 PASS / 2 fallos preexistentes** (637 total) | Antes 631 PASS / 2 fallos (633 total); +4 pruebas nuevas |
| Fallos preexistentes | `tests/ticketEmailTemplates.test.ts` y `tests/transferService.test.ts` | Sin cambios; fuera de alcance |
| `npm run build` | **exit 0** | Igual |
| `npx tsc -p tsconfig.app.json --noEmit` | **128 errores preexistentes**, 0 en archivos auditados | Igual |
| `npm run lint` | **2 errores preexistentes** en `src/pages/AuditDashboard.tsx:486,520`; 0 nuevos en archivos auditados | Igual |
| `deno check --no-lock` en `sanitizacion-ia.ts`, `customer-experience.ts`, `process-customer-interaction/index.ts`, `intelligence-copilot/index.ts` | **exit 0** en los 4 módulos | Igual |

No se ocultaron ni modificaron fallos ajenos al alcance. No se ejecutaron `supabase db reset`, `db push`, migraciones remotas, despliegues, cambios de secretos/Vault, llamadas a proveedores IA reales, commits, stage, push, merge ni PR.

---

## 12. Nivel de validación alcanzado

- **Validado realmente en PostgreSQL local:** H-25-01 secuencial (idempotencia, cambio real, mismo `analysis_id`, resolución automática/manual, rollback/reintento), H-25-02 (matriz de permisos con roles reales, trigger y función dependiente), H-23-01, H-23-05 y H-23-06.
- **Validado con sesiones concurrentes reales:** dos sesiones `psql` procesando el mismo análisis v1; dos sesiones intentando actualizar la misma alerta (v2); worker vs reproceso; dos reprocesos simultáneos; dos workers sobre un único job; fallo transaccional con rollback y reintento posterior.
- **Validado estáticamente:** pruebas de contrato SQL/TS (`customerExperiencePrivacyVersioning.test.ts`), `deno check`, búsqueda de llamadas a `registrar_customer_interaction`, revisión de comentarios/documentación y diff.
- **Pendiente de staging:** Supabase hosting con JWT reales, gateway/PostgREST del proyecto, `verify_jwt` desplegado, RLS sobre datos autorizados, proveedor IA de pruebas y ventana de bloqueo de la migración con volumen representativo.
- **Pendiente de producción:** toda aplicación de migración/despliegue, con autorización explícita posterior.

---

## 13. Riesgos residuales

- La migración modifica el cuerpo de `completar_customer_interaction_job` y comentarios; su aplicación en staging/producción mantiene el bloqueo de `DROP/ADD CONSTRAINT` ya documentado en fases previas y debe hacerse en ventana controlada con autorización.
- El UPSERT de `customer_sentiment_analyses` y el cierre de job/interacción conservan su comportamiento previo (actualizan timestamps del análisis/job al reprocesar); H-25-01 corrigió la idempotencia de la alerta, sus eventos y `alerts_updated`, que era el hallazgo reportado. No se cambió el contrato funcional de la cola ni de las alertas fuera de lo necesario.
- No se validó en Fase 2.6 con PostgREST/staging real; queda pendiente la comprobación de integración con JWT y RLS reales.
- H-25-02 queda resuelto por contrato restrictivo; si en el futuro un flujo backend requiriera invocar `registrar_customer_interaction` directamente, deberá justificarse explícitamente y evaluar un `GRANT EXECUTE` acotado con pruebas de permisos.

---

## 14. Dictamen final

# **APTO PARA STAGING**

**Fundamento:** H-25-01 corregido en SQL local y validado realmente en PostgreSQL 16 con reintentos secuenciales, cambios reales, resoluciones automáticas/manuales, rollback y sesiones concurrentes: cero eventos `updated` duplicados por reintento idéntico, cero `UPDATE`/cambios de `updated_at` sin cambio efectivo, exactamente un evento por cambio real, resolución automática sin duplicar, resolución humana respetada e historial íntegro. H-25-02 resuelto mediante contrato restrictivo documentado y verificado con roles `postgres`, `service_role`, `authenticated` y `anon`. Regresión general sin errores nuevos frente a la línea base de Fase 2.5. No se ejecutó ninguna operación remota; staging y producción no fueron modificados. Se espera autorización explícita para continuar con staging; no se inició Fase 2.7 ni se creó commit.
