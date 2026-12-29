# Módulo EOS/Traction — Documentación

Documentación viva para el módulo EOS/Traction del ITSM de Komanda. Su objetivo es
que cualquier sesión futura pueda retomar el proyecto sin releer el código completo
y conocer **qué se decidió, qué existe y qué falta en cada fase**.

## Estado actual

| Dato                         | Valor                                                       |
| ---------------------------- | ----------------------------------------------------------- |
| **Fase en curso**            | Fase 0 — Descubrimiento y documentación                     |
| **Estado de la fase**        | ✅ Completada (solo documentación)                          |
| **Rama**                     | `feat/eos-fase-0`                                           |
| **Migraciones aplicadas**    | Ninguna (la Fase 0 no crea ni modifica tablas)              |
| **Rutas / código nuevos**    | Ninguno                                                     |
| **Próxima fase**             | Fase 1 — Scorecard (ver `plan-maestro.md` y `fase-0.md`)    |

> La Fase 0 **no** implementa el módulo todavía. No hay migraciones, servicios,
> páginas ni cambios en `App.tsx` o `AppSidebar.tsx`. Todo lo propuesto en
> `modelo-datos.md` es una propuesta sujeta a validación al abrir la Fase 1.

## Cómo consultar el resultado de las fases

Leer en este orden al iniciar una sesión:

1. **`README.md`** (este archivo): reglas del repo y estado general.
2. **`registro-fases.md`**: tabla de avance por fase, bitácora de sesiones y
   plantilla de cierre que debe actualizarse en cada fase.
3. **`fase-0.md`**: resultado de la Fase 0 (descubrimiento, decisiones,
   criterios de aceptación y traspaso a Fase 1).
4. **`plan-maestro.md`**: alcance EOS, arquitectura, rutas, menú, roles y
   roadmap de fases 1 a 6.
5. **`modelo-datos.md`**: propuesta de tablas EOS, RLS, índices y reglas de
   fechas/Scorecard.
6. **`decisiones.md`**: registro de decisiones de arquitectura (ADR) vigentes.

Al cerrar una fase nueva:

- Crear `docs/eos/fase-N.md` con su resultado y evidencias.
- Actualizar la fila de la fase y añadir la entrada de bitácora en
  `registro-fases.md`.
- Añadir decisiones nuevas en `decisiones.md`.
- Actualizar la tabla de estado de este `README.md`.

## Archivos de esta carpeta

| Archivo               | Propósito                                                              |
| --------------------- | ---------------------------------------------------------------------- |
| `README.md`           | Índice, estado general y reglas obligatorias.                          |
| `registro-fases.md`   | Seguimiento de fases, bitácora de sesiones y plantilla de cierre.      |
| `fase-0.md`           | Resultado de la Fase 0: descubrimiento y traspaso a Fase 1.            |
| `plan-maestro.md`     | Alcance EOS, arquitectura, rutas/menú, roles y roadmap de fases.       |
| `modelo-datos.md`     | Propuesta de esquema SQL, RLS, índices y convenciones de fechas.       |
| `decisiones.md`       | Registro de decisiones (ADR) con fecha y estado.                       |

## Contexto base (ya existente en el ITSM)

El módulo EOS **se monta encima** de lo que ya existe; no duplica ni reemplaza:

| Tabla / entidad existente | Uso previsto dentro de EOS                                        |
| ------------------------- | ----------------------------------------------------------------- |
| `acuerdos`                | Fuente y vínculo para Rocks, Issues y seguimiento.                |
| `meeting_minutes`         | Base para sesiones L10 (agenda, asistentes, acuerdos de reunión). |
| `meeting_action_items`    | To-Dos / acciones de 7 días (con vínculo opcional a `acuerdos`).  |
| `meeting_action_tickets`  | Trazabilidad acción ↔ ticket.                                     |
| `tickets`                 | Fuente de Issues y métricas operativas del Scorecard.             |
| `profiles`                | Responsables, asistentes y roles (`owner`, `admin`, `tecnico`, `read_only`, `auditor`). |
| `module_settings`         | Habilitación del módulo configurable `eos`.                       |

Servicios y páginas existentes que se **solo se leen y enlazan**: `acuerdoService`,
`meetingMinutesService`, servicios de tickets (`ticketService`, `ticketCrudService`,
etc.), páginas de `src/pages/acuerdos/`, `src/pages/meetings/` y
`src/pages/helpdesk/`.

## Reglas obligatorias del repo

Estas reglas aplican a todas las fases del módulo EOS:

- **Idioma**: todo en español (UI, documentación, comentarios, commits).
- **Estructura**:
  - Páginas: `src/pages/<modulo>/` (para EOS: `src/pages/eos/`).
  - Servicios: `src/services/`.
  - Repositorios: `src/repositories/`.
  - Hooks: `src/hooks/`.
  - Esquemas Zod: `src/schemas/`.
  - Tipos: `src/types/`.
  - Componentes compartidos EOS: `src/components/eos/`; primitivos UI de shadcn
    en `src/components/ui/`.
- **Supabase**: usar el cliente de `src/integrations/supabase/client.ts`.
- **Rutas**: `React.lazy()` en `src/App.tsx`, dentro del bloque protegido
  (`<Route element={<ProtectedRoute />}>` → `<Route element={<AppLayout />}>`).
- **Menú lateral**: `src/components/layout/AppSidebar.tsx` con `Collapsible`,
  `SidebarMenuSub`, `SidebarMenuButton`/`SidebarMenuSubButton` y `NavLink`, como
  los grupos «Minutas» y «Acuerdos». Respetar `estaHabilitado("eos")`.
- **Migraciones**: `supabase/migrations/YYYYMMDDHHMMSS_descripcion.sql`, con
  timestamp posterior a la última migración existente. La última al cierre de la
  Fase 0 es `20261228234500_tickets_b2b_auto_vinculacion_y_prioridad.sql`.
- **Roles**: `owner`, `admin`, `tecnico`, `read_only`, `auditor`.
- **RLS**: usar helpers existentes (`public.is_admin_user(auth.uid())`,
  `public.is_admin()`, que cubre `admin` y `owner`). No usar literales de rol en
  políticas nuevas. Lectura autenticada; escritura `admin`/`owner` (ver
  `decisiones.md` D-005).
- **Fechas**: en UTC usando los helpers existentes
  (`src/config/timezone.ts`: `nowUTC()`, `formatInTimezone()`). En el Scorecard la
  semana se guarda como el **lunes** de esa semana (`semana_inicio`, tipo `date`).
- **Prohibición de la Fase 0**: no modificar tablas ni servicios de tickets,
  acuerdos ni minutas; solo leerlos y enlazarlos desde estructuras nuevas.
- **Calidad**: TypeScript sin `any` innecesario, Zod para validación,
  `useQuery`/`useMutation` de TanStack Query, nodos UI de shadcn, `cn()` de
  Tailwind. Antes de cerrar una fase ejecutar lint, typecheck, pruebas y build
  según corresponda y registrar la evidencia en `fase-N.md`.
- **Gestión de módulos**: si se agrega la clave `eos` a `module_settings`, hay
  que actualizar el `CHECK` de `module_key` (verificar su nombre real en la base
  antes de escribir la migración), sembrar la fila, añadir `"eos"` a
  `ClaveModulo`/`MODULOS` y el prefijo `/gestion/eos` en `src/config/modules.ts`.

## Reglas de ejecución por fase (obligatorias)

1. **Verificar antes de cerrar**: ejecutar `npm run lint` y `npm run build`. Si
   alguno falla, corregir los errores y volver a ejecutar ambos hasta que pasen;
   registrar los resultados reales en `fase-N.md`.
2. **Un commit por fase**: el commit de cierre de cada fase se titula
   `feat(eos): fase N — <resumen>` (por ejemplo
   `feat(eos): fase 1 — scorecard semanal`). No mezclar cambios de fases
   distintas ni archivos ajenos al módulo en ese commit.
3. **No reescribir tablas existentes**: no alterar tablas existentes de tickets,
   acuerdos, minutas ni `profiles`. Si falta una columna, agregar una migración
   nueva que la añada y explicar en la migración/fase por qué es necesaria.
4. **Leer la migración antes de escribir**: si un nombre de columna real difiere
   de lo que dice el prompt o esta documentación, usar el nombre real del repo y
   documentar la diferencia en `fase-N.md`/`modelo-datos.md`.
5. **Actualizar documentación al cerrar**: crear `fase-N.md`, actualizar
   `registro-fases.md`, `decisiones.md`, `modelo-datos.md` (si cambió el esquema)
   y la tabla de estado de este `README.md`.

## Próximo paso (Fase 1)

Comenzar por el **Scorecard** siguiendo el traspaso de `fase-0.md` y la propuesta
de `modelo-datos.md`. Antes de escribir la migración, confirmar en la base los
nombres reales de constraints/helpers y no asumir el estado de RLS existente.
