# Fase 2 — Ritual: plantilla L10 e Issues

## Objetivo

Implementar el ritual operativo EOS sobre la Fase 1: plantilla de reunión
`L10 (EOS)` con agenda de 7 bloques, página de sesiones L10 con cronómetro por
bloque e Issues List con flujo IDS completo, filtros, conversión a acuerdo y
enlaces a ticket. No se modificaron tablas ni servicios existentes de minutas,
acuerdos ni tickets.

## Entregables

- Migración `supabase/migrations/20261228000003_seed_l10_template.sql` aplicada
  a producción (`rpcivoqkuwwkyfmqprcz`): inserta de forma idempotente la
  plantilla `L10 (EOS)` en `meeting_templates` con `default_agenda` de 7 bloques.
- Migración `supabase/migrations/20261229000001_eos_issues_ids_causa_raiz.sql`
  aplicada a producción: añade `eos_issues.causa_raiz` y amplía el `CHECK` de
  `estado` con `en_resolucion` (conserva `en_discusion` por compatibilidad).
- Servicio `src/services/eosService.ts` con helpers para actualizar Issue,
  cambiar estado IDS, resolver Issue (causa raíz + resolución + fecha),
  convertir Issue en acuerdo y crear minuta L10 desde la plantilla.
- Tipos, esquemas Zod y utilidades EOS ampliados para `en_resolucion`,
  `causa_raiz`, próxima fecha L10 y orden de prioridades.
- Páginas: `src/pages/eos/EosL10Page.tsx` y
  `src/pages/eos/EosIssuesPage.tsx`.
- Componentes: `src/components/eos/IssueList.tsx` y
  `src/components/eos/IssueEditDialog.tsx`; se reutilizan `IssueDialog`,
  `MeetingMinutesDetail`/`MeetingMinutesEdit` y el servicio de minutas.
- Rutas lazy en `src/App.tsx` y entradas «Issues» y «L10» en `AppSidebar.tsx`.
- Pruebas unitarias en `tests/eosFase2.test.ts`.

## Cambios de base de datos

| Migración | Estado | Tablas / objetos | Notas |
| --------- | ------ | ---------------- | ----- |
| `20261228000003_seed_l10_template.sql` | Aplicada (2026-12-28) | `meeting_templates` | Inserta `L10 (EOS)` si no existe; columnas reales `name`, `description`, `default_location`, `default_agenda`. |
| `20261229000001_eos_issues_ids_causa_raiz.sql` | Aplicada (2026-12-28) | `eos_issues` | La Fase 1 no tenía `causa_raiz` y su `CHECK` no incluía `en_resolucion`; se agrega migración nueva sin reescribir la anterior. |

## Rutas y menú

| Ruta | Página | Acceso | Visible en menú |
| ---- | ------ | ------ | --------------- |
| `/gestion/eos/issues` | Issues List (filtros, IDS, acuerdo, ticket) | Lectura autenticados; escritura admin/owner | Sí (grupo EOS) |
| `/gestion/eos/l10` | Lista L10, próxima fecha y creación | Lectura autenticados; crear admin/owner | Sí (grupo EOS) |
| `/gestion/eos/l10/:id` | Sesión L10 con 7 bloques, cronómetro, Issues y To-Dos | Lectura autenticados; acciones admin/owner | No (subruta) |

## Pruebas y verificación

- `npx tsc -p tsconfig.app.json --noEmit`: sin errores en archivos EOS.
- `npm run lint`: salida correcta; sin errores en archivos EOS (se conservan
  advertencias previas del repositorio y advertencias de pureza/efectos en L10).
- `npx vitest run tests/eos.test.ts tests/eosFase2.test.ts`: 14 pruebas
  aprobadas.
- `npm run build`: compilación correcta.
- `supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz`:
  solo las 2 migraciones nuevas.
- `supabase db push --include-all --project-ref rpcivoqkuwwkyfmqprcz --yes`:
  2 migraciones aplicadas.

## Decisiones y desviaciones

- D-011: se acepta `en_resolucion` como paso explícito del flujo IDS y se
  conserva `en_discusion` para datos previos; `causa_raiz` se agrega con
  migración nueva en lugar de reescribir la Fase 1.
- Las rutas se mantienen bajo `/gestion/eos` según D-007 y el plan maestro.
- No se modificaron `meetingMinutesService`, `acuerdoService` ni tablas de
  minutas/acuerdos/tickets.

## Riesgos y pendientes

- La L10 reutiliza `meeting_minutes` y `meeting_action_items`; no se creó
  `eos_sesiones_l10` ni captura de rating (fuera de este alcance).
- El cronómetro es local a la sesión abierta (no persiste tiempo transcurrido).

## Traspaso a la siguiente fase

- Leer `docs/eos/registro-fases.md`, `decisiones.md` y este documento antes de
  continuar. Revisar si la siguiente fase requiere rating/notas L10 o To-Dos
  independientes de una minuta.
