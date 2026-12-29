# Registro de fases del módulo EOS

Este archivo es el **punto único de seguimiento** del proyecto EOS. Debe
actualizarse al cerrar cada fase y en cada sesión relevante.

## Tabla de fases

| Fase | Nombre                         | Estado      | Documento        | Migraciones | Rutas / UI | Pruebas | Fecha de cierre |
| ---- | ------------------------------ | ----------- | ---------------- | ----------- | ---------- | ------- | --------------- |
| 0    | Descubrimiento y documentación | ✅ Completada | `fase-0.md`      | Ninguna     | Ninguna    | N/A     | 2026-12-28      |
| 1    | Núcleo: V/TO, Rocks y Scorecard | ✅ Completada | `fase-1.md` | `20261229000000_eos_fase_1.sql` (aplicada) | `/gestion/eos/*` | `tests/eos.test.ts` | 2026-12-28 |
| 2    | Ritual: plantilla L10 e Issues | ✅ Completada | `fase-2.md` | `20261228000003_seed_l10_template.sql`, `20261229000001_eos_issues_ids_causa_raiz.sql` (aplicadas) | `/gestion/eos/issues`, `/gestion/eos/l10`, `/gestion/eos/l10/:id` | `tests/eosFase2.test.ts` | 2026-12-28 |
| 3    | Automatización: métricas y alertas | ✅ Completada | `fase-3.md` | `20261228000004_eos_metricas_auto.sql` (aplicada) | Scorecard (badge Automática + Recalcular ahora) | `tests/eosFase3.test.ts` | 2026-12-28 |
| 4    | Asientos (Accountability Chart) y People Analyzer | ✅ Completada | `fase-4.md` | `20261228000005_eos_asientos.sql` (aplicada) | `/gestion/eos/asientos` | `tests/eosFase4.test.ts` | 2026-12-28 |
| 5    | IA y dirección (asistente IA, dashboard y V/TO imprimible) | ✅ Completada | `fase-5.md` | Ninguna | `/gestion/eos` (dashboard), `/gestion/eos/vto` (imprimir), `eos-ai` Edge Function | `tests/eosFase5.test.ts` | 2026-12-28 |

Estados sugeridos: `⏳ Pendiente`, `🚧 En curso`, `✅ Completada`, `⏸️ Pausada`,
`🔁 Reabierta`. El alcance detallado de cada fase está en `plan-maestro.md`.

## Bitácora de sesiones

| Fecha      | Fase | Rama               | Resumen                                                                 | Archivos principales |
| ---------- | ---- | ------------------ | ----------------------------------------------------------------------- | -------------------- |
| 2026-12-28 | 0    | `feat/eos-fase-0`  | Descubrimiento del repo, plan maestro, modelo de datos propuesto y decisiones. Sin cambios de código. | `docs/eos/*`         |
| 2026-12-28 | 1    | `feat/eos-fase-1`  | Implementación del núcleo EOS: V/TO versionado, Rocks, Scorecard semanal, Issues y módulo configurable `eos`. Migración aplicada a producción. | `src/pages/eos/*`, `src/components/eos/*`, `src/services/eos*`, `src/schemas/eosSchema.ts`, `supabase/migrations/20261229000000_eos_fase_1.sql` |
| 2026-12-28 | 2    | `feat/eos-fase-2`  | Plantilla L10 (EOS), Issues List con flujo IDS, conversión a acuerdo y vínculo a ticket; sesión L10 con cronómetro, Issues y To-Dos. Migraciones aplicadas a producción. | `src/pages/eos/EosL10Page.tsx`, `src/pages/eos/EosIssuesPage.tsx`, `src/components/eos/IssueList.tsx`, `src/components/eos/IssueEditDialog.tsx`, `src/services/eosService.ts`, `supabase/migrations/20261228000003_seed_l10_template.sql`, `supabase/migrations/20261229000001_eos_issues_ids_causa_raiz.sql` |
| 2026-12-28 | 3    | `feat/eos-fase-3`  | Métricas automáticas del Scorecard, función `eos_sync_metricas`, cron, alertas EOS y resumen semanal. Migración y Edge Functions desplegadas a producción. | `supabase/migrations/20261228000004_eos_metricas_auto.sql`, `supabase/functions/send-eos-alerts/index.ts`, `supabase/functions/send-weekly-summary/index.ts`, `src/services/eosAlertsService.ts`, `src/services/eosScorecardService.ts`, `src/components/eos/ScorecardTable.tsx`, `src/pages/eos/EosScorecardPage.tsx`, `tests/eosFase3.test.ts` |
| 2026-12-28 | 4    | `feat/eos-fase-4`  | Accountability Chart (asientos con jerarquía y CRUD) y People Analyzer contra valores del V/TO vigente. Migración aplicada a producción. | `supabase/migrations/20261228000005_eos_asientos.sql`, `src/pages/eos/EosAsientosPage.tsx`, `src/components/eos/AsientoDialog.tsx`, `src/components/eos/PeopleAnalyzerSection.tsx`, `src/services/eosAsientoService.ts`, `tests/eosFase4.test.ts` |
| 2026-12-28 | 5    | `feat/eos-fase-5`  | Asistente EOS con IA (`eos-ai`: resumen L10, causa raíz y borrador V/TO), dashboard ejecutivo en `/gestion/eos` y V/TO imprimible de una página. Sin migración. | `supabase/functions/eos-ai/index.ts`, `supabase/functions/_shared/eos-ai.ts`, `src/pages/eos/EosDashboard.tsx`, `src/components/eos/VtoPrintView.tsx`, `src/services/eosIaService.ts`, `src/services/eosDashboardService.ts`, `tests/eosFase5.test.ts` |

## Cómo cerrar una fase

Al terminar una fase, crear `docs/eos/fase-N.md` con la siguiente estructura y
actualizar las tablas de arriba:

```markdown
# Fase N — <Nombre de la fase>

## Objetivo
<Qué debía lograr la fase y qué quedó fuera de alcance.>

## Entregables
- <Migración(es) creadas/aplicadas, con nombre exacto.>
- <Servicios, repositorios, hooks, esquemas y tipos añadidos.>
- <Páginas, rutas y entradas de menú.>
- <Pruebas añadidas.>

## Cambios de base de datos
| Migración | Estado (aplicada/pendiente) | Tablas/objetos | Notas |
| --------- | --------------------------- | -------------- | ----- |

## Rutas y menú
| Ruta | Página | Acceso | Visible en menú |
| ---- | ------ | ------ | --------------- |

## Pruebas y verificación
- Comandos ejecutados y resultado real (lint, typecheck, vitest, build, E2E).
- Evidencia o enlaces a artefactos.

## Decisiones y desviaciones
- Decisiones nuevas (enlazar a `decisiones.md`).
- Cambios respecto al plan maestro y por qué.

## Riesgos y pendientes
- <Pendientes concretos con responsable o condición de desbloqueo.>

## Traspaso a la siguiente fase
- <Qué debe leer y hacer la siguiente sesión.>
```

## Reglas de actualización

1. **No borrar** entradas anteriores de la bitácora; agregar al final.
2. Si una fase se reabre, cambiar su estado y documentar el motivo en una nueva
   entrada de bitácora.
3. Toda decisión que afecte a fases posteriores se registra en `decisiones.md` y
   se referencia desde `fase-N.md`.
4. Si una migración se crea pero no se aplica a producción, dejarlo explícito en
   la tabla de cambios de base de datos de la fase y en `README.md`.
5. Mantener la tabla de estado de `README.md` sincronizada con este archivo.
