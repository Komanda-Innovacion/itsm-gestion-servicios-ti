# Plan maestro del módulo EOS/Traction

## 1. Propósito y principio rector

Agregar al ITSM un módulo EOS/Traction que **se monta encima** de los módulos ya
existentes de minutas, acuerdos, acciones de reunión y tickets. El principio
rector es **no duplicar ni reemplazar** lo que ya funciona:

- Las tablas y servicios de `meeting_minutes`, `meeting_action_items`,
  `acuerdos` y `tickets` **no se modifican**. Solo se leen y se enlazan desde
  estructuras EOS nuevas (FK o tablas de vínculo).
- Los datos operativos siguen viviendo en sus módulos actuales; EOS aporta la
  capa de disciplina operativa (Scorecard, Rocks, Issues, L10, VTO,
  Accountability Chart).
- Toda fase deja documentación actualizada en `docs/eos/`.

## 2. Mapa conceptual EOS → ITSM

| Componente EOS | Qué resuelve | Base existente que reutiliza | Tablas nuevas previstas (propuesta) |
| -------------- | ------------ | ---------------------------- | ----------------------------------- |
| **VTO** (Vision/Traction Organizer) | Valores, enfoque, meta a 10 años, estrategia, plan a 1 año y Rocks del trimestre | Ninguna; documento estructurado | `eos_vto` (versiones/vigente) |
| **Accountability Chart** | Asientos/roles, responsable y propósito de cada asiento | `profiles` | `eos_accountability_asientos` |
| **Rocks** | 3–7 metas trimestrales con responsable y avance | `acuerdos` (vínculo opcional), `profiles` | `eos_rocks` |
| **Scorecard** | Métricas semanales con meta, sentido y responsable | `tickets`/`acuerdos` (fuente futura opcional), `profiles` | `eos_scorecard_metricas`, `eos_scorecard_semanas` |
| **Issues** | Lista de problemas priorizados con flujo IDS (identificar, discutir, resolver) | `tickets`, `acuerdos`, `meeting_minutes` (vínculos opcionales) | `eos_issues` |
| **To-Dos** | Compromisos de 7 días por persona | `meeting_action_items` (reutilizar), `meeting_action_tickets` | Sin tabla nueva inicialmente; si hace falta, `eos_todos` en Fase 3 |
| **L10 (Level 10 Meeting)** | Reunión semanal con agenda fija, rating y seguimiento | `meeting_minutes`, `meeting_agenda_items`, `meeting_attendees`, `meeting_action_items`, `meeting_series` | `eos_sesiones_l10` (rating y metadatos EOS; vínculo a `meeting_minutes`) |
| **People Analyzer** | Evaluación de valores/habilidades por persona | `profiles` | Futuro / Fase 5, solo si se aprueba alcance |

> Los nombres y columnas definitivos se validan en la fase que implementa cada
> componente. Ver `modelo-datos.md`.

## 3. Arquitectura y estructura de archivos

Se respeta el patrón del repo (Repository + Service + Hooks + Zod + Types):

| Capa | Ruta prevista | Ejemplo |
| ---- | ------------- | ------- |
| Páginas | `src/pages/eos/` | `Scorecard.tsx`, `Rocks.tsx`, `Issues.tsx`, `L10.tsx`, `Vto.tsx` |
| Componentes EOS | `src/components/eos/` | `ScorecardGrid.tsx`, `RocksBoard.tsx`, `IssueDialog.tsx` |
| Primitivos UI | `src/components/ui/` | Reutilizar shadcn; no duplicar |
| Servicios | `src/services/` | `eosScorecardService.ts`, `eosRockService.ts`, `eosIssueService.ts` |
| Repositorios | `src/repositories/` | `EosScorecardRepository.ts` (cuando aplique el patrón) |
| Hooks | `src/hooks/` | `useEosScorecard.ts`, `useEosRocks.ts` |
| Esquemas Zod | `src/schemas/` | `eosScorecardSchema.ts`, `eosRockSchema.ts` |
| Tipos | `src/types/` | `eos.ts` o archivos por dominio (`eosScorecard.ts`, …) |
| Migraciones | `supabase/migrations/` | `YYYYMMDDHHMMSS_eos_scorecard.sql` |
| Pruebas | `tests/` o `src/**/*.test.ts` | `tests/eosScorecard.test.ts` |

Reglas de implementación:

- Usar siempre el cliente de `src/integrations/supabase/client.ts`.
- Páginas con `React.lazy()` en `src/App.tsx`, dentro del bloque protegido
  (`ProtectedRoute` → `AppLayout`).
- Operaciones de datos con TanStack Query (`useQuery`/`useMutation`), invalidando
  las claves de query afectadas.
- Validación con Zod en `src/schemas/` y mensajes en español.
- Evitar `any` (usar `unknown` o tipos explícitos), `console.log`, estilos inline
  y `localStorage` para datos sensibles.
- Fechas en UTC con los helpers de `src/config/timezone.ts` (`nowUTC()`,
  `formatInTimezone()`). Las fechas sin hora (día/semana) se guardan como `date`
  en UTC.
- **Scorecard**: la semana se identifica por su lunes. Guardar `semana_inicio`
  como `date` (`YYYY-MM-DD`) correspondiente al lunes de esa semana en UTC, con
  restricción `EXTRACT(ISODOW FROM semana_inicio) = 1` y unicidad por métrica +
  semana. No guardar la semana como texto libre ni como timestamp con hora.

## 4. Rutas y menú lateral

### Rutas propuestas (a confirmar en Fase 1)

Todas dentro de `/gestion/eos` para integrarse al grupo «Gestión» existente y
reutilizar el prefijo de módulo:

| Ruta | Página | Acceso |
| ---- | ------ | ------ |
| `/gestion/eos` | Dashboard EOS (resumen de Scorecard, Rocks, Issues y próxima L10) | Autenticados |
| `/gestion/eos/scorecard` | Scorecard semanal | Autenticados (escritura admin/owner) |
| `/gestion/eos/rocks` | Rocks del trimestre | Autenticados (escritura admin/owner) |
| `/gestion/eos/issues` | Lista de Issues (IDS) | Autenticados (escritura admin/owner) |
| `/gestion/eos/l10` | Sesiones L10 / agenda / rating | Autenticados (escritura admin/owner) |
| `/gestion/eos/vto` | VTO y Accountability Chart (según fase) | Autenticados (escritura admin/owner) |

Reglas de rutas:

- Declarar cada página con `React.lazy()` en `src/App.tsx`.
- Montar las rutas de lectura dentro del bloque protegido existente.
- Si en el futuro una ruta requiere edición exclusiva, agregarla en el bloque
  `requireEditPermission` o `requireAdmin` según la decisión de roles. Para EOS
  la propuesta es lectura para todos los autenticados y escritura efectiva
  controlada por RLS para `admin`/`owner` (ocultar acciones de escritura en UI
  con `isAdmin`, que incluye `owner`). Si negocio pide que `tecnico` edite, se
  documenta y se ajusta la política RLS explícitamente.

### Menú lateral (`src/components/layout/AppSidebar.tsx`)

- Seguir el patrón de los grupos «Minutas» y «Acuerdos y Seguimiento» dentro del
  grupo «Gestión»: `Collapsible` + `CollapsibleTrigger` (`SidebarMenuSubButton`
  con `NavLink`) + `CollapsibleContent` con `SidebarMenuSub` y
  `SidebarMenuSubItem`/`SidebarMenuSubButton` + `NavLink`.
- Estado de apertura inicial: `location.pathname.startsWith("/gestion/eos")`.
- Mostrar el grupo solo si `estaHabilitado("eos")`.
- Incluir `estaHabilitado("eos")` en la condición `mostrarGestion` del sidebar.
- Cerrar el sidebar en móvil con `handleNavClick` en cada `NavLink`.
- No romper las expresiones regulares de `scripts/bump-version.sh` ni el texto
  de versión del header del sidebar.

### Módulo configurable `eos`

Al implementar la Fase 1:

1. Migración: ampliar el `CHECK` de `module_settings.module_key` para incluir
   `'eos'` (verificar el nombre real de la constraint) y sembrar
   `('eos', true)` con `ON CONFLICT DO NOTHING`.
2. `src/config/modules.ts`: añadir `"eos"` a `ClaveModulo`, una definición en
   `MODULOS` con prefijos `["/gestion/eos"]`, nombre y descripción en español,
   e icono de `lucide-react` (por ejemplo `Target`).
3. Con eso, `esRutaHabilitada` bloquea las rutas EOS cuando el módulo está
   deshabilitado y `useModules().estaHabilitado("eos")` controla el menú.

## 5. Roles, permisos y RLS

Roles existentes en `profiles.role`: `owner`, `admin`, `tecnico`, `read_only`,
`auditor`.

Propuesta para tablas EOS nuevas:

| Operación | Política |
| --------- | -------- |
| `SELECT` | `TO authenticated USING (true)` (lectura para todos los autenticados) |
| `INSERT` / `UPDATE` / `DELETE` | `TO authenticated USING (public.is_admin_user(auth.uid())) WITH CHECK (public.is_admin_user(auth.uid()))` (cubre `admin` y `owner`) |
| `anon` | Sin privilegios (`REVOKE ALL ... FROM anon`) |

Notas:

- Usar los helpers existentes; **no** escribir literales
  `role IN ('admin', 'owner')` en políticas nuevas. Verificar en la base el
  nombre/forma exactos del helper antes de la migración (`is_admin_user(uuid)` vs
  `is_admin()`), y usar el que exista y cubra `owner`.
- `auditor` y `read_only` conservan lectura; no escriben.
- Mostrar/ocultar botones de escritura con `isAdmin` de `AuthContext` (que ya
  incluye `owner`), pero la seguridad efectiva vive en RLS.
- No modificar políticas ni triggers de tablas existentes.

## 6. Roadmap de fases

Cada fase debe entregar: migración (si aplica), capas de código, UI, pruebas,
documentación `fase-N.md` y actualización de `registro-fases.md`,
`decisiones.md` y `README.md`. Las estimaciones de alcance son orientativas y se
ajustan al abrir cada fase, documentando el cambio.

### Fase 0 — Descubrimiento y documentación (✅ completada)

- **Entregable**: este paquete documental y la rama `feat/eos-fase-0`.
- **Criterio de aceptación**: documentación completa, sin cambios de código ni
  base de datos; traspaso claro a Fase 1.

### Fase 1 — Scorecard (⏳ siguiente)

- **Objetivo**: métricas semanales con meta, responsable, sentido y captura por
  semana (lunes UTC).
- **Migración**: actualizar `module_settings` con `eos`; crear
  `eos_scorecard_metricas` y `eos_scorecard_semanas` con RLS, índices,
  restricción de lunes y unicidad métrica/semana.
- **Código**: `src/config/modules.ts`, tipos, Zod, repositorio/servicio, hooks y
  páginas `src/pages/eos/Scorecard.tsx` (y dashboard básico `/gestion/eos` si
  aplica). Ruta lazy y grupo de sidebar.
- **Pruebas**: normalización a lunes en UTC, validación Zod de meta/valor,
  servicio con mocks, lint, typecheck, build.
- **Criterio de aceptación**: crear/editar métricas y capturar valores por
  semana; semana no lunes rechazada o normalizada de forma consistente; RLS
  verificada para admin/owner vs read_only/auditor; módulo deshabilitable.

### Fase 2 — Rocks

- **Objetivo**: metas trimestrales (3–7) con responsable, estado, avance y
  vínculo opcional a un acuerdo existente.
- **Migración**: `eos_rocks` (con `acuerdo_id` nullable → `acuerdos(id)`),
  `trimestre`/fechas, RLS, índices. Evaluar si se requiere tabla de vínculo
  muchos-a-muchos.
- **UI**: tablero trimestral, CRUD, enlace de navegación al acuerdo (sin
  modificar el módulo de acuerdos).
- **Criterio de aceptación**: crear Rocks por trimestre, actualizar avance,
  enlazar/desenlazar acuerdo, filtrar por trimestre y responsable; sin cambios
  en tablas/servicios de acuerdos.

### Fase 3 — Issues y To-Dos

- **Objetivo**: lista de Issues con prioridad y flujo IDS; To-Dos de 7 días
  apoyados en `meeting_action_items` y sus vínculos existentes.
- **Migración**: `eos_issues` con vínculos opcionales a `acuerdos`, `tickets`,
  `meeting_minutes` (y/o tablas de vínculo). Para To-Dos, primero evaluar
  reutilizar `meeting_action_items`; solo crear tabla nueva si hay una necesidad
  que no cubra.
- **UI**: tablero de Issues, detalle/edición con estado IDS, filtros y enlaces a
  ticket/acuerdo/minuta. Vista de To-Dos de 7 días.
- **Criterio de aceptación**: ciclo identificar → discutir → resolver; enlaces a
  entidades existentes sin escribir en las tablas existentes; permisos RLS.

### Fase 4 — Sesiones L10

- **Objetivo**: reuniones semanales L10 con agenda estándar, rating y
  seguimiento integrado a minutas.
- **Migración**: `eos_sesiones_l10` con `meeting_id` opcional a
  `meeting_minutes(id)` y rating 1–10; evaluar si la agenda se modela con
  `meeting_agenda_items` existentes o una tabla propia.
- **UI**: crear/gestionar sesión L10, asociarla a una minuta, capturar rating y
  notas, ver pendientes/acciones de la sesión.
- **Criterio de aceptación**: L10 ligada a minuta existente sin modificar su
  servicio; seguimiento de acciones vía `meeting_action_items`; pruebas y docs.

### Fase 5 — VTO y Accountability Chart

- **Objetivo**: capturar y versionar el VTO (valores, enfoque, meta a 10 años,
  estrategia, plan a 1 año, Rocks del trimestre) y el Accountability Chart
  (asientos, responsable, propósito, jerarquía).
- **Migración**: `eos_vto` (versionado/vigente) y
  `eos_accountability_asientos`; RLS e índices.
- **UI**: vista VTO por secciones, organigrama/lista de asientos con responsable
  desde `profiles`. People Analyzer solo si se confirma alcance.
- **Criterio de aceptación**: VTO vigente visible y editable por admin/owner;
  asientos creados y asignados a usuarios; sin tocar tablas existentes.

### Fase 6 — Integraciones, automatización y reportes

- **Objetivo**: reducir captura manual y dar visibilidad ejecutiva.
- **Alcance indicativo**:
  - Métricas del Scorecard calculadas desde `tickets` y/o `acuerdos` (solo
    lectura) con configuración explícita de la fuente.
  - Notificaciones/recordatorios (vencimiento de Rocks, captura semanal,
    Issues estancados) usando la infraestructura existente si aplica.
  - Dashboard EOS ejecutivo, exportación CSV/PDF, enlaces profundos entre
    entidades.
- **Criterio de aceptación**: definido al abrir la fase; debe incluir pruebas de
  cálculo de métricas derivadas y de no regresión de los módulos existentes.

## 7. Fuera de alcance

- Modificar esquema, triggers, RLS o servicios de `tickets`, `acuerdos`,
  `meeting_minutes` y `meeting_action_items`.
- Duplicar datos que ya viven en los módulos existentes (por ejemplo, crear una
  tabla de acuerdos EOS paralela).
- Reemplazar el módulo de minutas o el de acuerdos: EOS los complementa.
- Multi-tenant/organización: el sistema existente es de alcance global
  (`module_settings` y `platform_identity` son globales).

## 8. Verificación y cierre por fase

Antes de cerrar cualquier fase:

- `npm run lint` y `npm run build`: obligatorios; si falla alguno, corregir y
  volver a ejecutar hasta que ambos pasen.
- `npx tsc -p tsconfig.app.json --noEmit` (si el repo lo permite; reportar
  errores previos ajenos a EOS sin mezclarlos con la fase).
- `npx vitest run tests/eos*.test.ts` (y la suite afectada).
- Si hay migración: `supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz`
  y aplicar solo con autorización explícita.
- Revisar que no haya cambios accidentales en tablas/servicios prohibidos y usar
  los nombres reales de columnas leídos de las migraciones del repo.
- Cerrar con **un commit por fase** titulado `feat(eos): fase N — <resumen>`.
- Registrar resultados reales (sin inventar) en `fase-N.md`, actualizar
  `registro-fases.md`, `decisiones.md`, `modelo-datos.md` (si aplica) y el
  estado de `README.md`.
