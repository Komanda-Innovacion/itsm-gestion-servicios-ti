# Decisiones de arquitectura — Módulo EOS (ADR)

Registro cronológico de decisiones. Cada decisión tiene identificador estable
(`D-NNN`), fecha, estado y contexto. No se borran decisiones pasadas: si cambian,
se marca `Reemplazada por D-NNN` y se agrega una nueva.

---

## D-001 — Rama y documentación viva del proyecto EOS

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: se inicia el trabajo del módulo EOS/Traction en el ITSM y se
  requiere que sesiones futuras consulten el resultado de cada fase.
- **Decisión**: crear la rama `feat/eos-fase-0` y concentrar la documentación
  del módulo en `docs/eos/`, con `README.md` como índice,
  `registro-fases.md` como seguimiento y un `fase-N.md` por fase.
- **Consecuencias**: cada cierre de fase actualiza `registro-fases.md`,
  `decisiones.md`, el `fase-N.md` y la tabla de estado de `README.md`.

## D-002 — La Fase 0 no modifica código ni base de datos

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: la Fase 0 es de descubrimiento y planificación.
- **Decisión**: la Fase 0 solo crea documentación y la rama. No crea
  migraciones, servicios, hooks, páginas, rutas, entradas de menú ni cambios en
  `App.tsx`, `AppSidebar.tsx` o `src/config/modules.ts`.
- **Consecuencias**: la implementación comienza en Fase 1 (Scorecard). Cualquier
  propuesta de esquema en `modelo-datos.md` es preliminar.

## D-003 — EOS se monta sobre los módulos existentes sin modificarlos

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: ya existen `meeting_minutes`, `meeting_action_items`,
  `acuerdos` y `tickets` con triggers, servicios y RLS propios.
- **Decisión**: no modificar tablas, triggers, políticas ni servicios de
  tickets, acuerdos ni minutas. Las tablas EOS nuevas los referencian mediante
  FK o tablas de vínculo con `ON DELETE SET NULL`/`CASCADE` según corresponda.
  Reutilizar `meeting_action_items` para To-Dos y `acuerdos` para vínculos de
  Rocks/Issues antes de crear estructuras duplicadas.
- **Consecuencias**: los datos operativos permanecen en sus módulos; EOS aporta
  la capa de gestión. Prohibido duplicar acuerdos/minutas/tickets en tablas EOS.

## D-004 — Módulo configurable `eos` en `module_settings`

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: el sistema permite habilitar/deshabilitar módulos desde
  Configuración; `module_settings.module_key` tiene un `CHECK` cerrado.
- **Decisión**: registrar `eos` como módulo configurable en la migración de la
  Fase 1 (ampliar el `CHECK` de `module_key` tras verificar su nombre real y
  sembrar `('eos', true)`), añadir `"eos"` a `ClaveModulo` y `MODULOS` en
  `src/config/modules.ts` con prefijo `/gestion/eos`, y controlar la visibilidad
  del menú con `estaHabilitado("eos")`.
- **Consecuencias**: las rutas EOS quedan bloqueadas si el módulo se deshabilita;
  no se agregan claves núcleo.

## D-005 — Permisos EOS: lectura autenticada, escritura admin/owner vía RLS

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: roles existentes `owner`, `admin`, `tecnico`, `read_only`,
  `auditor`; helpers RLS `public.is_admin_user(auth.uid())` / `public.is_admin()`
  cubren admin y owner.
- **Decisión**: en tablas EOS nuevas, `SELECT` para `authenticated` y
  `INSERT/UPDATE/DELETE` para `admin`/`owner` usando el helper existente, sin
  literales de rol. En la UI ocultar acciones de escritura con `isAdmin` (incluye
  owner). `tecnico`, `read_only` y `auditor` tienen lectura; no escritura, salvo
  decisión posterior documentada.
- **Consecuencias**: la seguridad efectiva está en RLS. Si negocio requiere que
  `tecnico` edite, se crea una decisión nueva y se ajustan políticas y UI.

## D-006 — Scorecard: semana = lunes en UTC como `date`

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: el Scorecard EOS es semanal y el repo exige fechas UTC.
- **Decisión**: guardar la semana en `eos_scorecard_semanas.semana_inicio` como
  `date` (`YYYY-MM-DD`) del lunes de esa semana en UTC, con `UNIQUE (metrica_id,
  semana_inicio)` y `CHECK (EXTRACT(ISODOW FROM semana_inicio) = 1)`. Normalizar
  o rechazar fechas no lunes en Zod/servicio con prueba unitaria.
- **Consecuencias**: no usar texto de semana ni `timestamptz` para la clave
  semanal. Los `timestamptz` (created_at, updated_at, etc.) se generan con
  `nowUTC()`/`now()`.

## D-007 — Rutas `/gestion/eos` con lazy y grupo en «Gestión»

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: convenciones del repo para rutas y menú.
- **Decisión**: montar las páginas en `src/pages/eos/`, declararlas con
  `React.lazy()` en `src/App.tsx` dentro del bloque protegido y agruparlas en
  `AppSidebar.tsx` dentro de «Gestión» con `Collapsible`, `SidebarMenuSub` y
  `NavLink`, siguiendo el patrón de «Minutas» y «Acuerdos».
- **Consecuencias**: el prefijo `/gestion/eos` identifica al módulo en
  `src/config/modules.ts` y `gestionOpen`/`isGestionActive` ya cubren
  `/gestion`; añadir estado `eosOpen` inicializado por
  `location.pathname.startsWith("/gestion/eos")`.

## D-008 — Estructura de código y convenciones del repo

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: reglas del repositorio para nuevas funcionalidades.
- **Decisión**: páginas en `src/pages/eos/`; servicios en `src/services/`;
  repositorios en `src/repositories/`; hooks en `src/hooks/`; esquemas Zod en
  `src/schemas/`; tipos en `src/types/`; migraciones en
  `supabase/migrations/YYYYMMDDHHMMSS_descripcion.sql`; UI con componentes
  shadcn de `src/components/ui/`; acceso a datos con el cliente de
  `src/integrations/supabase/client.ts`; pruebas con Vitest.
- **Consecuencias**: no crear carpetas alternativas ni importar clientes
  Supabase ad hoc. Todo texto de UI/documentación/commits en español.

## D-009 — Documentación y evidencias por fase

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: necesidad de consultar resultados de fases posteriores.
- **Decisión**: cada fase cierra con `docs/eos/fase-N.md` siguiendo la
  plantilla de `registro-fases.md`, con comandos y resultados reales de
  verificación (lint, typecheck, tests, build) y estado de migraciones
  (aplicada/pendiente).
- **Consecuencias**: una fase no se marca como completada en
  `registro-fases.md` si falta su documento o sus evidencias de verificación.

## D-010 — Alcance de la Fase 1 ampliado a V/TO, Rocks y Scorecard

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: la Fase 1 debía entregar el núcleo operativo EOS y el prompt
  pidió V/TO versionado, Rocks con vínculo a acuerdos y Scorecard semanal en una
  sola entrega, además del diálogo de Issues desde métricas en rojo.
- **Decisión**: agrupar en una migración (`20261229000000_eos_fase_1.sql`) las
  tablas `eos_vto`, `eos_rocks`, `eos_scorecard_metricas`,
  `eos_scorecard_semanas` y `eos_issues`. Usar `owner_id` para responsables,
  `direccion` (`mayor_mejor`/`menor_mejor`) en métricas, `meta` y `valor` por
  semana, y aprobar V/TO insertando una versión nueva que desactiva la anterior.
- **Consecuencias**: las fases posteriores reutilizan estas tablas; la
  migración `20261229000000_eos_fase_1.sql` quedó aplicada en producción el
  2026-12-28.

## D-011 — Fase 2: plantilla L10 y flujo IDS sobre `eos_issues`

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: la Fase 1 creó `eos_issues` sin `causa_raiz` y con
  `en_discusion` en el `CHECK` de estado; la plantilla de minutas existente ya
  usa `meeting_templates.default_agenda` como jsonb de bloques con título y
  duración.
- **Decisión**: sembrar `L10 (EOS)` en `meeting_templates` con 7 bloques y
  agregar una migración nueva que suma `causa_raiz` y permite `en_resolucion`
  en `eos_issues` (conservando `en_discusion` por compatibilidad). Reutilizar
  `meeting_minutes`/`meeting_action_items` para la sesión L10 y sus To-Dos, y
  `acuerdoService` para «Convertir en acuerdo».
- **Consecuencias**: el flujo IDS queda abierto → en_analisis → en_resolucion →
  resuelto; no se modifican servicios existentes de minutas/acuerdos/tickets y
  los helpers nuevos viven en `src/services/eosService.ts`.

## D-012 — Fase 3: métricas automáticas sobre el Scorecard real y alertas EOS

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: el prompt de Fase 3 cita `eos_metricas_valor` y
  `eos_metricas`, pero el repo ya implementó en Fase 1
  `eos_scorecard_metricas` y `eos_scorecard_semanas`; además los estados reales
  de Rock usan `completado` (no `hecho`).
- **Decisión**: agregar con migración nueva `fuente` y `clave_automatica` a
  `eos_scorecard_metricas`; calcular las 8 métricas con
  `v_eos_metricas_auto(date)`; hacer upsert en `eos_scorecard_semanas` con
  `eos_sync_metricas(date)`; crear `eos_alertas` con trigger en `eos_rocks`
  para `en_riesgo`; enviar push con la Edge Function `send-eos-alerts` reusando
  `send-push-notification`; y añadir el resumen EOS al correo de
  `send-weekly-summary`.
- **Consecuencias**: no se reescriben tablas existentes ni se tocan tablas de
  tickets/minutas/acuerdos; las métricas automáticas se muestran con badge y
  fecha de cálculo en el Scorecard, y el cron `eos-sync-metricas` corre lunes
  08:00 UTC. La semilla deja `meta = NULL` para que el admin defina los
  objetivos.

## D-013 — Fase 4: Accountability Chart y People Analyzer en tablas propias

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: el prompt de Fase 4 pide `eos_asientos` y el People Analyzer
  contra los valores del V/TO vigente, con calificación `+`/`+/-`/`-` por
  persona y valor. La Fase 1 ya creó `eos_vto` versionado y la Fase 2 ya cubrió
  L10; no se reescriben tablas existentes.
- **Decisión**: crear `eos_asientos` y `eos_people_analyzer` en
  `20261228000005_eos_asientos.sql`. El People Analyzer usa tabla dedicada (no
  JSONB en `eos_vto`) por la inmutabilidad del V/TO aprobado, FK a `profiles`,
  unicidad `(persona_id, valor_index)`, auditoría `actualizado_por` y RLS
  propia. `valor_index` es 0-based sobre los valores extraídos de
  `valores_centrales` (un valor por línea). Montar la página en
  `/gestion/eos/asientos` con ruta lazy y entrada de sidebar, siguiendo D-007.
- **Consecuencias**: "gente correcta" exige todos los valores calificados sin
  ningún `-`; el orden de los valores del V/TO vigente define el índice de las
  calificaciones. La Fase 4 cubre Accountability Chart + People Analyzer (L10 y
  V/TO ya estaban entregados en fases previas).

## D-014 — Fase 5: asistente IA (`eos-ai`), dashboard en `/gestion/eos` y V/TO imprimible

- **Fecha**: 2026-12-28
- **Estado**: Aceptada
- **Contexto**: el prompt de la Fase 5 pide un asistente con IA (resumen de
  L10, causa raíz de Issues y borrador de V/TO), dashboard ejecutivo en
  `/eos` y exportación imprimible del V/TO. El plan maestro llamaba Fase 5 a
  «VTO y Accountability Chart», pero V/TO y Asientos ya existen desde fases
  anteriores.
- **Decisión**: crear la Edge Function `eos-ai` con `verify_jwt = true` y
  autorización de usuario autenticado en `_shared/edge-auth.ts`; reutilizar
  `knowledge_config` + `_shared/ai-proveedores.ts` sin exponer la API key y sin
  persistir resultados (acciones de solo lectura). Montar el dashboard en la
  ruta real `/gestion/eos` (prefijo del módulo) y conservar la impresión del
  V/TO en cliente con `window.print()` y estilos `@media print` más una vista
  compacta de una página (`VtoPrintView`). No se requieren migraciones nuevas.
- **Consecuencias**: `eos-ai` debe desplegarse y declararse en
  `supabase/config.toml`; el dashboard es la entrada de EOS en el menú y
  `/gestion/eos` ya no redirige a Scorecard. Los textos generados por IA son
  propuestas para revisión humana y no escriben en la base de datos.

---

## Plantilla para nuevas decisiones

```markdown
## D-NNN — <Título corto>

- **Fecha**: YYYY-MM-DD
- **Estado**: Propuesta | Aceptada | Reemplazada por D-NNN
- **Contexto**: <Situación y restricciones.>
- **Decisión**: <Qué se decide exactamente.>
- **Consecuencias**: <Qué cambia, qué queda prohibido y qué documentación se actualiza.>
```
