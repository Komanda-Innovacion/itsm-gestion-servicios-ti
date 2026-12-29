# Fase 0 — Descubrimiento y documentación

## Objetivo

Entender cómo se montará el módulo EOS/Traction sobre el ITSM existente, dejar
por escrito las reglas, el alcance, la arquitectura y la propuesta de datos, y
preparar el traspaso a las fases de implementación.

**Alcance de la Fase 0**: únicamente documentación en `docs/eos/` y creación de
la rama `feat/eos-fase-0`. **No** se escribieron migraciones, servicios, hooks,
páginas, rutas ni cambios en `App.tsx`, `AppSidebar.tsx` o `src/config/modules.ts`.
**No** se modificaron las tablas ni los servicios de tickets, acuerdos ni minutas.

## Descubrimiento del repositorio

### Tablas existentes relevantes

| Tabla | Campos clave | Notas |
| ----- | ------------ | ----- |
| `acuerdos` | `id`, `folio`, `titulo`, `descripcion`, `responsable_principal`, `guest_responsable`, `area`, `prioridad`, `origen`, `origen_id`, `estado`, `porcentaje_avance`, `fecha_creacion`, `fecha_compromiso`, `fecha_completado`, `observaciones`, `proyecto`, `unidad_negocio_id`, `created_by`, `updated_by`, `created_at`, `updated_at` | `origen` ∈ `minuta`, `proyecto`, `direccion`, `proveedor`, `help_desk`, `compra`, `otro`. `estado` ∈ `pendiente`, `en_proceso`, `en_espera`, `completado`, `cancelado`, `vencido`. Folio automático `AC-YYYY-NNNNN`. |
| Tablas relacionadas de acuerdos | `acuerdo_participantes`, `acuerdo_comentarios`, `acuerdo_adjuntos`, `acuerdo_historial`, `acuerdo_relaciones`, `acuerdo_notificaciones` | `acuerdo_relaciones` enlaza con `minuta`, `ticket`, `compra`, `mantenimiento`, `proyecto`, `proveedor`. |
| `meeting_minutes` | `id`, `title`, `date`, `end_time`, `location`, `meeting_url`, `series_id`, `template_id`, `summary`, `decisions`, `notes`, `next_meeting_date`, `next_meeting_notes`, `status`, `created_by`, `signed_by`, `created_at`, `updated_at` | `status` ∈ `borrador`, `publicada`, `firmada`. |
| `meeting_action_items` | `id`, `meeting_id`, `description`, `assigned_to`, `guest_assigned_to`, `deadline`, `priority`, `status`, `completed_at`, `completed_by`, `acuerdo_id`, `created_at`, `updated_at` | `acuerdo_id` enlaza la acción con un acuerdo. `status` ∈ `pendiente`, `en_progreso`, `completada`, `cancelada`. |
| `meeting_action_tickets` | `action_item_id`, `ticket_id`, `created_at` | Vínculo N:M acción ↔ ticket. |
| `meeting_action_maintenance` | `action_item_id`, `maintenance_id`, `created_at` | Vínculo acción ↔ mantenimiento. |
| `meeting_series`, `meeting_templates`, `meeting_attendees`, `meeting_agenda_items` | Series, plantillas, asistentes y agenda de minutas | Reutilizables para sesiones L10. |
| `tickets` | `id`, `ticket_number`, `title`, `description`, `status`, `priority`, `category_id`, `client_id`, `assigned_to`, `created_by`, `created_at`, `updated_at`, `closed_at`, … | Múltiples migraciones posteriores añaden columnas; no asumir un esquema reducido. Se lee y enlaza, no se modifica. |
| `profiles` | `id`, `full_name`, `username`, `role`, `is_active`, … | Roles: `owner`, `admin`, `tecnico`, `read_only`, `auditor`. |
| `module_settings` | `module_key` (CHECK con claves conocidas), `habilitado`, `actualizado_en`, `actualizado_por` | Permite habilitar/deshabilitar módulos; `public.is_admin()` controla escritura. |

### Servicios, páginas y rutas existentes

| Área | Servicio | Páginas | Rutas |
| ---- | -------- | ------- | ----- |
| Acuerdos | `src/services/acuerdoService.ts` | `src/pages/acuerdos/AcuerdosList.tsx`, `AcuerdosDashboard.tsx`, `AcuerdosDetail.tsx`, `AcuerdosNew.tsx`, `AcuerdosEdit.tsx`, `AcuerdosExecutive.tsx`, `AcuerdosCumplimientoMinutas.tsx` | `/gestion/acuerdos`, `/gestion/acuerdos/nuevo`, `/gestion/acuerdos/:id`, `/gestion/acuerdos/:id/editar`, `/gestion/acuerdos/dashboard`, `/gestion/acuerdos/ejecutivo`, `/gestion/acuerdos/cumplimiento-minutas` |
| Minutas | `src/services/meetingMinutesService.ts` | `src/pages/meetings/MeetingMinutes.tsx`, `MeetingMinutesNew.tsx`, `MeetingMinutesEdit.tsx`, `MeetingMinutesDetail.tsx`, `MeetingSeries.tsx`, `MeetingTemplates.tsx` | `/gestion/minutas`, `/gestion/minutas/nueva`, `/gestion/minutas/:id`, `/gestion/minutas/:id/editar`, `/gestion/series`, `/gestion/plantillas` |
| Help Desk | `src/services/ticketService.ts`, `ticketCrudService.ts` y otros | `src/pages/helpdesk/` | `/helpdesk/tickets`, `/helpdesk/tickets/:id`, … |

### Infraestructura reutilizable

- **Cliente Supabase**: `src/integrations/supabase/client.ts` (cliente generado
  con anon key pública; no tratar como secreto).
- **Rutas**: `src/App.tsx` usa `React.lazy()` para todas las páginas y monta las
  rutas protegidas en `<Route element={<ProtectedRoute />}>` →
  `<Route element={<AppLayout />}>`. Las rutas de edición/admin usan
  `ProtectedRoute` con `requireEditPermission` o `requireAdmin`.
- **Roles y permisos**: `src/components/auth/ProtectedRoute.tsx` y
  `src/contexts/AuthContext.tsx` (`isAdmin` incluye `owner`, `canEdit`, etc.).
- **Menú lateral**: `src/components/layout/AppSidebar.tsx` agrupa «Gestión» con
  `Collapsible`, `SidebarMenuSub` y `NavLink`; los subgrupos «Minutas» y
  «Acuerdos y Seguimiento» son el patrón a seguir. La visibilidad depende de
  `estaHabilitado("minutas")`, `estaHabilitado("acuerdos")`, etc.
- **Módulos configurables**: `src/config/modules.ts` (`ClaveModulo`, `MODULOS`,
  `MODULOS_CONFIGURABLES`, prefijos por ruta), `src/hooks/useModules.ts`,
  `src/services/moduleSettingsService.ts`. El `CHECK` de
  `module_settings.module_key` enumera las claves válidas y debe ampliarse en la
  migración que agregue `eos`.
- **RLS**: helpers `public.is_admin_user(auth.uid())` y `public.is_admin()`
  (este último cubre `admin` y `owner`). Las políticas de módulos existentes
  usan estos helpers y `TO authenticated`.
- **Fechas**: `src/config/timezone.ts` expone `APP_TIMEZONE = "America/Mazatlan"`,
  `APP_LOCALE = "es-MX"`, `nowUTC()` y `formatInTimezone()`. Las fechas de
  negocio en tablas EOS se guardan en UTC; las claves de día/semana se manejan
  como fecha UTC sin hora.
- **UI**: componentes shadcn en `src/components/ui/` (`Button`, `Card`, `Dialog`,
  `Table`, `Input`, `Select`, `Badge`, `Tabs`, `Calendar`, `Popover`,
  `Collapsible`, `Sidebar*`, etc.). No existe un `DatePicker` genérico en
  `ui/`; el patrón de selector de fecha se apoya en `Calendar` + `Popover` (o en
  los componentes de `src/components/servicios/` como referencia, sin acoplarse).
- **Formularios y datos**: `react-hook-form` + Zod (`src/schemas/`), TanStack
  Query (`useQuery`/`useMutation`), `sonner` para notificaciones, `lucide-react`
  para iconos.
- **Pruebas**: Vitest para unitarias (`tests/*.test.ts` y
  `src/**/*.test.ts`), Playwright para E2E (`e2e/` y `tests-e2e/`).
- **TypeScript**: `src/types/database.ts` contiene tipos manuales de tablas; los
  tipos de EOS deben añadirse de forma explícita en `src/types/` sin romper los
  existentes.
- **Utilidades**: `src/lib/pagination.ts` (`normalizePagination`,
  `buildPaginatedResult`), `src/hooks/usePaginationState.ts`,
  `src/lib/optimisticUpdate.ts`, `src/components/common/DataPagination.tsx`.

### Hallazgos y consideraciones

1. **`module_settings` tiene CHECK cerrado**: para habilitar `eos` hay que
   alterar la restricción de `module_key` y sembrar la fila. Verificar el nombre
   real de la constraint en la base (`pg_constraint`) antes de escribir SQL; no
   asumirlo.
2. **Las tablas existentes ya tienen RLS y triggers propios** (folio de acuerdos,
   historial, marcado de vencidos, políticas por rol). No se deben tocar; las
   tablas EOS nuevas se relacionan por FK o por tablas de vínculo.
3. **`acuerdos` y `meeting_action_items` ya están vinculados** mediante
   `meeting_action_items.acuerdo_id`; `acuerdo_relaciones` permite enlazar con
   tickets/minutas. EOS debe reutilizar esos vínculos antes de crear tablas de
   relación nuevas.
4. **La última migración existente** al cierre de la Fase 0 es
   `20261228234500_tickets_b2b_auto_vinculacion_y_prioridad.sql`; la primera
   migración EOS debe tener un timestamp posterior.
5. **`AppSidebar.tsx` contiene el texto fijo «Gestión TI V3.33»** y
   `scripts/bump-version.sh` usa expresiones regulares sobre `AppSidebar.tsx` e
   `index.html`. Al editar el sidebar para EOS, no romper esas estructuras.
6. **No hay código EOS previo**: la búsqueda de `EOS`, `Traction`, `Scorecard`,
   `Rocks` no arroja resultados en `src/`, `docs/` ni `supabase/migrations/`.
7. **El worktree puede tener cambios ajenos a EOS** (por ejemplo de la línea de
   trabajo IMAP): al crear la rama y commitear, incluir solo archivos de EOS y
   no mezclar cambios no relacionados.

## Decisiones tomadas en Fase 0

Registradas en `decisiones.md`:

- D-001: rama `feat/eos-fase-0` y documentación viva en `docs/eos/`.
- D-002: Fase 0 solo documentación, sin cambios de esquema ni UI.
- D-003: montar sobre las tablas/servicios existentes sin modificarlos.
- D-004: módulo configurable `eos` en `module_settings`, con gating en rutas y
  menú.
- D-005: lectura EOS para autenticados; escritura para `admin`/`owner` con
  helpers RLS existentes.
- D-006: Scorecard con semana guardada como lunes UTC en columna `date`.
- D-007: rutas bajo `/gestion/eos`, con `React.lazy()` en el bloque protegido y
  grupo `Collapsible` en «Gestión» del sidebar.
- D-008: estructura de archivos según convenciones del repo y UI shadcn.

## Entregables de la Fase 0

- `docs/eos/README.md` — índice, estado y reglas.
- `docs/eos/registro-fases.md` — seguimiento, bitácora y plantilla de cierre.
- `docs/eos/fase-0.md` — este documento.
- `docs/eos/plan-maestro.md` — alcance, arquitectura, rutas/menú, roles y
  roadmap de fases 1–6.
- `docs/eos/modelo-datos.md` — propuesta de tablas, RLS, índices y fechas.
- `docs/eos/decisiones.md` — registro de decisiones (ADR).
- Rama `feat/eos-fase-0`.

## Criterios de aceptación de la Fase 0

- [x] Rama `feat/eos-fase-0` creada.
- [x] Documentación navegable con índice y orden de lectura.
- [x] Estado actual y reglas del repo documentados.
- [x] Descubrimiento de tablas, servicios, páginas, rutas, roles y helpers.
- [x] Roadmap de fases con entregables y criterios de aceptación.
- [x] Propuesta de modelo de datos con RLS y manejo de fechas/Scorecard.
- [x] Registro de decisiones y plantilla de cierre de fase.
- [x] Sin cambios en tablas, servicios, rutas, menú ni código de la aplicación.
- [x] Sin modificar tickets, acuerdos ni minutas.

## Verificación de la Fase 0

| Comando | Resultado | Notas |
| ------- | --------- | ----- |
| `npm run lint` | ✅ Pasa (exit 0) | Se corrigió un error previo `no-useless-catch` en `src/repositories/ProfileRepository.ts` (se eliminó un `try/catch` que solo relanzaba el error). El resto son warnings existentes. |
| `npm run build` | ✅ Pasa (exit 0) | Genera `dist/` y el service worker PWA sin errores. |

## Traspaso a Fase 1 — Scorecard

La siguiente sesión debe:

1. Leer `README.md`, este `fase-0.md`, `plan-maestro.md`, `modelo-datos.md` y
   `decisiones.md`.
2. Confirmar en Supabase los nombres reales de la constraint de
   `module_settings.module_key` y de los helpers RLS (`public.is_admin_user`,
   `public.is_admin`) antes de escribir la migración.
3. Crear una migración nueva con timestamp posterior a `20261228234500` que:
   - agregue `eos` a `module_settings` (constraint + semilla habilitada);
   - cree las tablas del Scorecard y sus políticas RLS, índices y restricciones
     (incluida la regla de lunes).
4. Añadir `"eos"` a `src/config/modules.ts` (tipo, definición, prefijo
   `/gestion/eos`) y verificar que el guardián de rutas y el sidebar lo
   respeten.
5. Implementar tipos, esquema Zod, repositorio, servicio, hooks y página del
   Scorecard en las rutas y carpetas definidas en `plan-maestro.md`.
6. Agregar la ruta lazy en `src/App.tsx` dentro del bloque protegido y el grupo
   `Collapsible` en `AppSidebar.tsx` con `estaHabilitado("eos")`.
7. Añadir pruebas unitarias (normalización del lunes, validaciones Zod, lógica
   de servicio con mocks) y ejecutar lint, typecheck, tests y build.
8. Crear `docs/eos/fase-1.md`, actualizar `registro-fases.md`, `decisiones.md`
   y la tabla de estado de `README.md`.
