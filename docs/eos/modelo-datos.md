# Modelo de datos propuesto — Módulo EOS

> **Estado**: propuesta preliminar de la Fase 0. **No hay migraciones aplicadas
> ni SQL escrito todavía.** Los nombres, columnas y relaciones se confirman al
> abrir cada fase (empezando por Scorecard en Fase 1). Cualquier ajuste se
> registra en `decisiones.md` y en el `fase-N.md` correspondiente.

## 1. Convenciones generales

- **Motor**: Supabase Postgres (proyecto `rpcivoqkuwwkyfmqprcz`).
- **Prefijo de tablas**: `eos_`.
- **Claves primarias**: `uuid PRIMARY KEY DEFAULT gen_random_uuid()`.
- **Fechas/horas**: `timestamptz` en UTC (p. ej. `created_at timestamptz NOT NULL DEFAULT now()`).
- **Fechas de calendario** (día/semana/trimestre): `date` sin hora, en UTC.
  Para el Scorecard la semana se guarda como el **lunes** de esa semana.
- **Responsables**: `uuid REFERENCES public.profiles(id)` (nullable cuando aplique).
- **Auditoría mínima**: `created_by uuid REFERENCES public.profiles(id)`,
  `created_at timestamptz`, `updated_at timestamptz` (con trigger de
  actualización si el proyecto lo usa; revisar convención existente antes de
  crear la migración).
- **Enumeraciones**: preferir `text` + `CHECK` (como las tablas existentes de
  acuerdos/minutas) salvo que se justifique un `ENUM` nuevo.
- **Nombres de constraints**: `snake_case` descriptivo; nombrar explícitamente
  los `CHECK` importantes (p. ej. `eos_scorecard_semanas_lunes_check`).
- **Sin tenant**: el ITSM es de alcance global; no añadir `organization_id`.
- **No modificar tablas existentes**: los vínculos se crean desde las tablas
  EOS hacia `acuerdos`, `tickets`, `meeting_minutes`, `meeting_action_items` y
  `profiles`. Nunca añadir columnas ni triggers a esas tablas en fases EOS.
- **Inmutabilidad de datos fuente**: EOS lee y referencia; si un registro origen
  se elimina, la FK usa `ON DELETE SET NULL` (o `CASCADE` solo si el vínculo es
  propiedad de EOS) para no romper los módulos existentes.

## 2. Módulo configurable `eos`

En la migración de la Fase 1, además de las tablas del Scorecard:

1. Inspeccionar el nombre real de la constraint de `module_settings.module_key`
   (en la migración original `20261211000000_module_settings.sql` es un `CHECK`
   inline; el nombre generado por Postgres debe confirmarse con
   `pg_constraint`).
2. Reemplazar el `CHECK` para incluir `'eos'` junto con las claves existentes.
3. Sembrar la fila:

   ```sql
   INSERT INTO public.module_settings (module_key, habilitado)
   VALUES ('eos', true)
   ON CONFLICT (module_key) DO NOTHING;
   ```

4. No cambiar privilegios ni políticas de `module_settings`.

## 3. Scorecard (Fase 1)

### `eos_scorecard_metricas`

| Columna | Tipo | Restricciones / notas |
| ------- | ---- | --------------------- |
| `id` | `uuid` | PK `DEFAULT gen_random_uuid()` |
| `nombre` | `text` | `NOT NULL`, `CHECK (length(btrim(nombre)) > 0)` |
| `descripcion` | `text` | Nullable |
| `unidad` | `text` | Nullable (ej. `%`, `tickets`, `horas`, `MXN`) |
| `meta` | `numeric` | Nullable; meta numérica |
| `sentido` | `text` | `NOT NULL DEFAULT 'mayor_mejor'`, `CHECK (sentido IN ('mayor_mejor','menor_mejor'))` |
| `responsable_principal` | `uuid` | `REFERENCES public.profiles(id) ON DELETE SET NULL` |
| `orden` | `integer` | `NOT NULL DEFAULT 0` (orden en la cuadrícula) |
| `activo` | `boolean` | `NOT NULL DEFAULT true` |
| `created_by` | `uuid` | `REFERENCES public.profiles(id)` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

Índices propuestos: `(activo, orden)`, `(responsable_principal)`.

### `eos_scorecard_semanas`

| Columna | Tipo | Restricciones / notas |
| ------- | ---- | --------------------- |
| `id` | `uuid` | PK `DEFAULT gen_random_uuid()` |
| `metrica_id` | `uuid` | `NOT NULL REFERENCES public.eos_scorecard_metricas(id) ON DELETE CASCADE` |
| `semana_inicio` | `date` | `NOT NULL`; **lunes de la semana en UTC** |
| `valor` | `numeric` | Nullable (puede existir la fila sin captura o usar solo filas con valor; definir en Fase 1) |
| `nota` | `text` | Nullable |
| `registrado_por` | `uuid` | `REFERENCES public.profiles(id) ON DELETE SET NULL` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

Restricciones e índices:

- `UNIQUE (metrica_id, semana_inicio)`.
- `CHECK (EXTRACT(ISODOW FROM semana_inicio) = 1)` — garantiza lunes.
- Índice por `(semana_inicio)` para consultar la semana completa.
- Regla de aplicación: normalizar toda fecha a su lunes en UTC antes de
  guardar; una fecha que no sea lunes debe rechazarse en Zod y/o normalizarse
  de forma determinista (documentar la función y probarla).

> No guardar la semana como `timestamptz` ni como texto `YYYY-Www`; la clave
> canónica es el `date` del lunes (`YYYY-MM-DD`).

## 4. Rocks (Fase 2)

### `eos_rocks`

| Columna | Tipo | Restricciones / notas |
| ------- | ---- | --------------------- |
| `id` | `uuid` | PK |
| `titulo` | `text` | `NOT NULL` |
| `descripcion` | `text` | Nullable |
| `trimestre` | `text` | `NOT NULL`, `CHECK (trimestre ~ '^[0-9]{4}-Q[1-4]$')` (ej. `2027-Q1`) |
| `responsable_principal` | `uuid` | `REFERENCES public.profiles(id) ON DELETE SET NULL` |
| `estado` | `text` | `NOT NULL DEFAULT 'no_iniciado'`, `CHECK (estado IN ('no_iniciado','en_proceso','en_riesgo','completado','cancelado'))` |
| `porcentaje_avance` | `integer` | `NOT NULL DEFAULT 0`, `CHECK (porcentaje_avance BETWEEN 0 AND 100)` |
| `acuerdo_id` | `uuid` | Nullable, `REFERENCES public.acuerdos(id) ON DELETE SET NULL` (vínculo de solo lectura al acuerdo existente) |
| `fecha_inicio` | `date` | Nullable |
| `fecha_objetivo` | `date` | Nullable |
| `fecha_completado` | `timestamptz` | Nullable |
| `created_by` | `uuid` | `REFERENCES public.profiles(id)` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

Índices propuestos: `(trimestre, estado)`, `(responsable_principal)`,
`(acuerdo_id)`.

Regla: máximo sugerido de 3–7 Rocks por trimestre se valida en aplicación
(regla EOS), no como constraint rígido salvo decisión expresa.

## 5. Issues y To-Dos (Fase 3)

### `eos_issues`

| Columna | Tipo | Restricciones / notas |
| ------- | ---- | --------------------- |
| `id` | `uuid` | PK |
| `titulo` | `text` | `NOT NULL` |
| `descripcion` | `text` | Nullable |
| `prioridad` | `integer` | `NOT NULL DEFAULT 0` (orden de prioridad; menor = más prioritaria) o `text` según decisión de UI |
| `estado` | `text` | `NOT NULL DEFAULT 'abierto'`, `CHECK (estado IN ('abierto','en_analisis','en_discusion','resuelto','descartado'))` (ajustar al flujo IDS en Fase 3) |
| `responsable_principal` | `uuid` | `REFERENCES public.profiles(id) ON DELETE SET NULL` |
| `acuerdo_id` | `uuid` | Nullable, `REFERENCES public.acuerdos(id) ON DELETE SET NULL` |
| `ticket_id` | `uuid` | Nullable, `REFERENCES public.tickets(id) ON DELETE SET NULL` |
| `meeting_id` | `uuid` | Nullable, `REFERENCES public.meeting_minutes(id) ON DELETE SET NULL` |
| `fecha_identificacion` | `date` | Nullable / `DEFAULT CURRENT_DATE` en UTC |
| `fecha_resolucion` | `timestamptz` | Nullable |
| `resolucion` | `text` | Nullable |
| `created_by` | `uuid` | `REFERENCES public.profiles(id)` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

Índices propuestos: `(estado, prioridad)`, `(acuerdo_id)`, `(ticket_id)`,
`(meeting_id)`.

### To-Dos

**Reutilizar `meeting_action_items`** como fuente principal de To-Dos:

- `description`, `assigned_to`/`guest_assigned_to`, `deadline`, `priority`,
  `status`, `completed_at`, `acuerdo_id` ya existen.
- Para asociarlos a una sesión L10 se usa `meeting_id` → `meeting_minutes`.
- Si en Fase 3 se concluye que hacen falta To-Dos sin minuta (lista semanal
  independiente), agregar `eos_todos` con FK opcional a `acuerdo_id` y
  `meeting_action_item_id`, documentando la decisión. No duplicar acciones que
  ya estén en `meeting_action_items`.

## 6. Sesiones L10 (Fase 4)

### `eos_sesiones_l10`

| Columna | Tipo | Restricciones / notas |
| ------- | ---- | --------------------- |
| `id` | `uuid` | PK |
| `meeting_id` | `uuid` | Nullable, `UNIQUE`, `REFERENCES public.meeting_minutes(id) ON DELETE SET NULL` (vínculo a la minuta existente) |
| `fecha` | `date` | `NOT NULL` (fecha de la sesión, UTC) |
| `calificacion` | `integer` | Nullable, `CHECK (calificacion BETWEEN 1 AND 10)` |
| `notas` | `text` | Nullable |
| `created_by` | `uuid` | `REFERENCES public.profiles(id)` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

La agenda, asistentes y acciones se reutilizan de `meeting_agenda_items`,
`meeting_attendees` y `meeting_action_items` cuando la sesión tiene minuta. Si
la L10 requiere secciones propias (segue, titulares, IDS) sin minuta, evaluar
una tabla `eos_l10_temas` en esa fase; no modificar `meeting_minutes`.

## 7. VTO y Accountability Chart (Fase 5)

Propuesta inicial (a detallar en Fase 5):

### `eos_vto`

- `id uuid PK`
- `vigente_desde date` / `vigente_hasta date` (o bandera `vigente boolean` con
  índice único parcial para una sola versión vigente)
- Campos estructurados en `jsonb` o columnas: `valores_centrales`,
  `enfoque_central`, `meta_10_anios`, `estrategia_marketing`, `plan_1_anio`,
  `rocks_trimestre`, `issues`
- `created_by`, `created_at`, `updated_at`

### `eos_accountability_asientos`

- `id uuid PK`
- `nombre text NOT NULL`
- `proposito text`
- `responsable_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL`
- `parent_id uuid REFERENCES public.eos_accountability_asientos(id) ON DELETE SET NULL`
- `orden integer NOT NULL DEFAULT 0`
- `created_by`, `created_at`, `updated_at`

## 8. RLS, privilegios y políticas propuestas

Para **cada** tabla EOS nueva, en su migración:

```sql
ALTER TABLE public.eos_<tabla> ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.eos_<tabla> FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.eos_<tabla> TO authenticated;

-- Lectura para todos los usuarios autenticados
CREATE POLICY "Lectura EOS para autenticados"
  ON public.eos_<tabla> FOR SELECT
  TO authenticated
  USING (true);

-- Escritura solo admin/owner mediante helper existente
CREATE POLICY "Admin/owner gestionan EOS"
  ON public.eos_<tabla> FOR ALL
  TO authenticated
  USING (public.is_admin_user(auth.uid()))
  WITH CHECK (public.is_admin_user(auth.uid()));
```

Notas:

- Antes de escribir la migración, confirmar en la base la firma y semántica
  reales de `public.is_admin_user(uuid)` (el prompt del proyecto lo cita como
  `public.is_admin_user(auth.uid())`) y/o `public.is_admin()`, y usar el helper
  correcto que cubra `admin` y `owner`.
- No usar literales de rol en políticas nuevas.
- `DELETE` debe evaluarse por tabla: en tablas con historial/valor semanal suele
  preferirse borrado lógico o `ON DELETE CASCADE` desde la métrica; documentarlo
  en la fase correspondiente.
- Los `GRANT` pueden requerir ajuste según privilegios por defecto del proyecto;
  revisar migraciones recientes de `acuerdos`/`module_settings` antes de aplicar.

## 9. Triggers y auditoría

- Reutilizar la función/trigger de `updated_at` si existe en el proyecto;
  confirmar su nombre antes de la migración.
- Evaluar registrar eventos de auditoría en `audit_log` con módulo `eos` si el
  constraint `audit_log.chk_audit_action` y `module` lo permiten; esto se define
  en la fase que implemente cada entidad. Si se requiere ampliar el constraint
  de `audit_log`, hacerlo en migración propia y documentarlo (no es tabla de
  tickets/acuerdos/minutas, pero sí compartida).
- La eliminación de una métrica puede eliminar sus semanas (`CASCADE`); la
  eliminación de un acuerdo/ticket/minuta referenciado deja el vínculo en
  `NULL` (`SET NULL`) para no afectar datos EOS.

## 10. Validaciones y tipos TypeScript

- Añadir tipos en `src/types/` (`eos.ts` o por dominio) y esquemas Zod en
  `src/schemas/` para crear/editar.
- Validaciones de negocio clave:
  - `semana_inicio` siempre lunes UTC.
  - `porcentaje_avance` 0–100.
  - `calificacion` 1–10.
  - `trimestre` con formato `YYYY-Qn`.
  - Campos de texto obligatorios no vacíos.
- No introducir `any`; usar los tipos existentes de `DatabaseTables` o tipos
  específicos de EOS.
