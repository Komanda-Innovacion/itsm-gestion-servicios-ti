# Fase 1 — Núcleo EOS: V/TO, Rocks y Scorecard

## Objetivo

Implementar el núcleo operativo del módulo EOS/Traction sobre la base
documentada en la Fase 0: V/TO versionado, Rocks trimestrales vinculados
opcionalmente a acuerdos, Scorecard semanal con captura y exportación CSV, e
integración básica de Issues desde métricas fuera de meta.

## Entregables

- Migración `supabase/migrations/20261229000000_eos_fase_1.sql` aplicada a
  producción (`rpcivoqkuwwkyfmqprcz`).
- Módulo configurable `eos` en `module_settings` y `src/config/modules.ts`.
- Tipos en `src/types/eos.ts`, utilidades de fechas/evaluación en
  `src/lib/eos.ts` y esquemas Zod en `src/schemas/eosSchema.ts`.
- Servicios: `eosVtoService`, `eosRockService`, `eosScorecardService`,
  `eosIssueService` y `eosCommon`.
- Páginas: `EosVtoPage`, `EosRocksPage`, `EosScorecardPage`.
- Componentes: `VtoEditor`, `RockCard`, `RockDialog`, `ScorecardTable`,
  `ScorecardCaptureDialog`, `MetricaDialog`, `IssueDialog`.
- Rutas lazy en `src/App.tsx` y grupo EOS en `AppSidebar.tsx`.
- Pruebas unitarias en `tests/eos.test.ts`.

## Cambios de base de datos

| Migración | Estado | Tablas / objetos | Notas |
| --------- | ------ | ---------------- | ----- |
| `20261229000000_eos_fase_1.sql` | Aplicada (2026-12-28) | `eos_vto`, `eos_rocks`, `eos_scorecard_metricas`, `eos_scorecard_semanas`, `eos_issues`, `module_settings` | RLS lectura autenticados / escritura admin-owner con `public.is_admin_user(auth.uid())`; semana como lunes UTC con `CHECK`; una sola versión vigente de V/TO. |

## Rutas y menú

| Ruta | Página | Acceso | Visible en menú |
| ---- | ------ | ------ | --------------- |
| `/gestion/eos` | Redirige a Scorecard | Autenticados | Sí (grupo EOS) |
| `/gestion/eos/scorecard` | Scorecard semanal | Lectura autenticados; escritura admin/owner | Sí |
| `/gestion/eos/rocks` | Rocks del trimestre | Lectura autenticados; escritura admin/owner | Sí |
| `/gestion/eos/vto` | V/TO e historial | Lectura autenticados; escritura admin/owner | Sí |

## Pruebas y verificación

- `npm run lint`: sin errores (salida 0). Sin advertencias en archivos EOS.
- `npx tsc -p tsconfig.app.json --noEmit`: sin errores en archivos EOS; el
  repositorio conserva errores previos en módulos ajenos.
- `npx vitest run tests/eos.test.ts`: 10 pruebas aprobadas.
- `npm run build`: compilación correcta.

## Riesgos y pendientes

- Migración aplicada al proyecto `rpcivoqkuwwkyfmqprcz` el 2026-12-28.
- Fases posteriores del plan maestro (Issues completo, To-Dos, L10,
  Accountability Chart) quedan fuera de este alcance.
