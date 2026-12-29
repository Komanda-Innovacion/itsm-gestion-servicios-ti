# Fase 3 — Automatización: métricas y alertas

## Objetivo

Automatizar el Scorecard EOS: calcular semanalmente 8 métricas desde tickets,
tickets/comentarios/historial, Rocks y To-Dos; sincronizarlas a la tabla real de
valores; alertar al dueño cuando una métrica automática queda en rojo o un Rock
pasa a `en_riesgo`; y enviar el resumen por push/email reutilizando la
infraestructura existente.

## Entregables

- Migración `supabase/migrations/20261228000004_eos_metricas_auto.sql` aplicada
  a producción (`rpcivoqkuwwkyfmqprcz`):
  - Columnas nuevas en `eos_scorecard_metricas`: `fuente` (`manual`/`auto`) y
    `clave_automatica`, con índice único parcial y checks.
  - Semilla idempotente de las 8 métricas automáticas (sin meta; el admin define
    la meta desde el Scorecard).
  - Función `public.v_eos_metricas_auto(p_semana date)` con las 8 métricas.
  - Función `public.eos_sync_metricas(p_semana date)` `SECURITY DEFINER` que
    hace upsert en `eos_scorecard_semanas` y registra alertas de métricas en rojo.
  - Tabla `eos_alertas` con RLS y trigger `trg_eos_rocks_alerta_en_riesgo` en
    `eos_rocks`.
  - Job pg_cron `eos-sync-metricas` (`0 8 * * 1`) y job `eos-send-alertas`
    (`15 8 * * 1`) con el patrón de secretos de Vault del resumen ITSM.
  - `REVOKE`/`GRANT` explícitos para `v_eos_metricas_auto`, `eos_sync_metricas`
    y la función trigger.
- Edge Function nueva `supabase/functions/send-eos-alerts/index.ts` desplegada:
  lee alertas pendientes y envía push al dueño reutilizando
  `send-push-notification`.
- `supabase/functions/send-weekly-summary/index.ts` actualizado y desplegado:
  agrega el resumen del Scorecard EOS (métricas automáticas, rojas y Rocks en
  riesgo) al correo semanal existente.
- `src/services/eosAlertsService.ts`: listado de alertas recientes y envío de
  pendientes vía la Edge Function.
- `src/services/eosScorecardService.ts`: normaliza `fuente`/`clave_automatica` y
  agrega `recalcularMetricas(semana)` (`supabase.rpc('eos_sync_metricas', {
  p_semana })`).
- `src/pages/eos/EosScorecardPage.tsx`: botón admin «Recalcular ahora» que
  recalcula la semana seleccionada y dispara el envío de alertas pendientes.
- `src/components/eos/ScorecardTable.tsx`: badge «Automática» y fecha del último
  cálculo por semana para métricas automáticas.
- `src/services/eosRockService.ts`: al crear/actualizar un Rock a `en_riesgo`
  dispara el envío de alertas pendientes (la alerta la crea el trigger SQL).
- Pruebas unitarias `tests/eosFase3.test.ts`.

## Cambios de base de datos

| Migración | Estado | Tablas / objetos | Notas |
| --------- | ------ | ---------------- | ----- |
| `20261228000004_eos_metricas_auto.sql` | Aplicada (2026-12-28) | `eos_scorecard_metricas`, `eos_scorecard_semanas`, `eos_alertas`, `v_eos_metricas_auto`, `eos_sync_metricas`, trigger en `eos_rocks`, crons `eos-*` | No se reescribieron tablas: se agregaron columnas con migración nueva. |

## Decisiones y desviaciones respecto al prompt

- **`eos_metricas_valor` → `eos_scorecard_semanas`**: la tabla real de valores
  semanales del repo es `eos_scorecard_semanas` (Fase 1); el upsert se hace ahí.
- **`eos_metricas` → `eos_scorecard_metricas`**: se agregaron ahí `fuente` y
  `clave_automatica` con migración nueva en lugar de reescribir la Fase 1.
- **Rock «hecho» → `completado`**: el estado real permitido por el CHECK de
  `eos_rocks.estado` es `completado` (no existe `hecho`).
- **`pct_l1`**: una reasignación se detecta en `ticket_history` como evento
  `accion = 'asignacion'` con `valor_anterior` no vacío (la asignación inicial
  parte de `NULL`).
- **Corte semanal**: la semana se normaliza al lunes UTC (misma convención del
  Scorecard) y el corte es el lunes siguiente a las 00:00 UTC (domingo 23:59:59).
  Sin parámetro, `v_eos_metricas_auto()` / `eos_sync_metricas()` calculan la
  última semana cerrada.
- **Métricas automáticas sin meta inicial**: la semilla deja `meta = NULL` para
  no inventar objetivos de negocio; el admin captura la meta editando la métrica.
  Una métrica sin meta muestra valor pero no genera alerta roja.

## Pruebas y verificación

- `npm run lint`: exit 0 (solo advertencias preexistentes del repo).
- `npx tsc -p tsconfig.app.json --noEmit`: sin errores en archivos EOS (el repo
  conserva errores previos en `transferService.ts`/`transferStatsService.ts`).
- `npx vitest run tests/eos.test.ts tests/eosFase2.test.ts tests/eosFase3.test.ts`:
  3 archivos, 17 pruebas aprobadas.
- `npm run build`: exit 0.
- `supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz`:
  solo `20261228000004_eos_metricas_auto.sql`.
- `supabase db push --include-all --project-ref rpcivoqkuwwkyfmqprcz --yes`:
  migración aplicada.
- Verificación SQL en producción (transacción con `ROLLBACK`):
  `v_eos_metricas_auto('2026-12-21')` devolvió las 8 claves; `eos_sync_metricas`
  actualizó 8 filas; el trigger de Rock y la alerta de métrica en rojo insertaron
  en `eos_alertas`.
- `supabase functions deploy send-eos-alerts` y `send-weekly-summary`
  desplegadas en `rpcivoqkuwwkyfmqprcz`.

## Cómo probar manualmente

```sql
-- Ver las métricas calculadas de una semana (lunes UTC)
SELECT * FROM public.v_eos_metricas_auto('2026-12-21'::date);

-- Ejecutar la sincronización (semana explícita o última cerrada)
SELECT public.eos_sync_metricas('2026-12-21'::date);
SELECT public.eos_sync_metricas();

-- Revisar valores y fecha del último cálculo
SELECT m.clave_automatica, s.semana_inicio, s.valor, s.meta, s.updated_at
FROM public.eos_scorecard_semanas s
JOIN public.eos_scorecard_metricas m ON m.id = s.metrica_id
WHERE m.fuente = 'auto'
ORDER BY s.semana_inicio DESC, m.clave_automatica;

-- Revisar alertas generadas y jobs programados
SELECT tipo, titulo, owner_id, enviada_en, created_at
FROM public.eos_alertas ORDER BY created_at DESC LIMIT 20;
SELECT jobname, schedule FROM cron.job WHERE jobname LIKE 'eos-%';
```

Para probar una alerta de Rock en riesgo sin dejar datos: dentro de una
transacción, crear un Rock en `en_proceso`, actualizarlo a `en_riesgo`, consultar
`eos_alertas` y hacer `ROLLBACK`.

## Riesgos y pendientes

- Las alertas push requieren que el dueño tenga suscripción en
  `push_subscriptions`; si no la tiene, la alerta queda registrada en
  `eos_alertas` como enviada/skipped o con error de envío.
- `eos_sync_metricas()` sin argumento calcula la última semana cerrada; el botón
  «Recalcular ahora» recalcula la semana visible en el Scorecard.
- El job `eos-send-alertas` depende de los secretos de Vault
  `resumen_itsm_base_url` y `resumen_itsm_anon_key` (mismos del resumen ITSM).
