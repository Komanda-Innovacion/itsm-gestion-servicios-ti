# Fase 4 — Asientos (Accountability Chart) y People Analyzer

## Objetivo

Implementar el Accountability Chart (asientos con responsable, jerarquía de
reporte y propósito) y el People Analyzer contra los valores centrales del V/TO
vigente, con calificación por celda (`+`, `+/-`, `-`) y resumen de "gente
correcta" por persona.

## Entregables

- Migración `supabase/migrations/20261228000005_eos_asientos.sql` aplicada a
  producción (`rpcivoqkuwwkyfmqprcz`):
  - Tabla `eos_asientos` (`nombre_asiento`, `persona_id`, `reporta_a`,
    `responsabilidad`, `orden`, `activo`, `created_at`), con auto-referencia
    prohibida, índices y RLS igual al resto de tablas EOS.
  - Tabla `eos_people_analyzer` (`persona_id`, `valor_index`, `calificacion`,
    `actualizado_por`, `created_at`) con `UNIQUE (persona_id, valor_index)` y
    `CHECK` de calificación en `('+', '+/-', '-')`.
  - Políticas RLS: lectura para `authenticated`; escritura para `admin`/`owner`
    vía `public.is_admin_user(auth.uid())`; `anon` sin privilegios.
- Tipos en `src/types/eos.ts`: `EosAsiento`, `EosCalificacionValor`,
  `EosPeopleAnalyzerCalificacion`.
- Esquemas Zod en `src/schemas/eosSchema.ts`: `asientoSchema`,
  `calificacionPeopleAnalyzerSchema` y `CALIFICACIONES_PEOPLE_ANALYZER`.
- Servicio `src/services/eosAsientoService.ts`: CRUD de asientos con validación
  de ciclos jerárquicos, lectura de calificaciones y upsert por persona/valor.
- Utilidades puras en `src/lib/eos.ts`: `extraerValoresCentrales`,
  `calcularResumenPeopleAnalyzer`, `asientoGeneraCiclo` y
  `construirArbolAsientos`.
- Componentes:
  - `src/components/eos/AsientoDialog.tsx`: dialog de creación/edición con
    selector de persona y de asiento padre (`reporta_a`), excluyendo a sí mismo
    y a sus subordinados.
  - `src/components/eos/PeopleAnalyzerSection.tsx`: matriz personas × valores
    del V/TO vigente, selectores `+` / `+/-` / `-` y resumen por persona.
- Página `src/pages/eos/EosAsientosPage.tsx` en la ruta
  `/gestion/eos/asientos`, con organigrama jerárquico, CRUD y People Analyzer.
- Ruta lazy en `src/App.tsx` y entrada «Asientos» en el grupo EOS del menú
  lateral (`src/components/layout/AppSidebar.tsx`).
- Pruebas `tests/eosFase4.test.ts`.

## Decisiones y desviaciones

- **Tabla dedicada vs. JSONB en `eos_vto`**: se eligió
  `eos_people_analyzer` porque `eos_vto` es versionado e inmutable al aprobar;
  las calificaciones cambian con el tiempo y no deben crear versiones del V/TO.
  La tabla dedicada permite FK a `profiles`, unicidad por persona/valor,
  auditoría de `actualizado_por`, RLS propia y consultas más simples.
- **`valor_index` 0-based**: corresponde al orden de los valores centrales
  extraídos de `eos_vto.valores_centrales` (un valor por línea; se ignoran
  viñetas y líneas vacías). Si el V/TO vigente cambia sus valores, las
  calificaciones existentes se conservan por índice.
- **Ruta real**: se usó `/gestion/eos/asientos` (prefijo del módulo `eos` según
  D-007 y `module_settings`) en lugar de `/eos/asientos`.
- **Orden de fases**: la Fase 2 ya entregó L10 y la Fase 1 ya entregó V/TO; esta
  Fase 4 cubre Accountability Chart + People Analyzer según el prompt vigente.
- **"Gente correcta"**: una persona cumple cuando todos los valores del V/TO
  vigente están calificados y ninguno es `-` (todos `+` o `+/-`). Si faltan
  calificaciones se muestra «Pendiente».

## Verificación

- `npm run lint`: exit 0 (solo advertencias preexistentes del repo; sin
  advertencias en archivos EOS nuevos/modificados).
- `npx tsc -p tsconfig.app.json --noEmit`: sin errores en archivos EOS (el repo
  conserva errores previos no relacionados).
- `npx vitest run tests/eos.test.ts tests/eosFase2.test.ts tests/eosFase3.test.ts tests/eosFase4.test.ts`:
  4 archivos, 23 pruebas aprobadas.
- `npm run build`: exit 0.
- `supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz`:
  solo `20261228000005_eos_asientos.sql`.
- `supabase db push --include-all --project-ref rpcivoqkuwwkyfmqprcz --yes`:
  migración aplicada en producción.

## Cómo probar manualmente

1. Ir a `/gestion/eos/asientos`.
2. Crear asientos raíz e hijos, asignar personas y verificar que el selector de
   «Reporta a» no permite elegir al propio asiento ni a sus subordinados.
3. Editar y eliminar asientos (al eliminar un padre, sus hijos quedan como
   raíces por `ON DELETE SET NULL`).
4. Con un V/TO vigente que tenga valores centrales (un valor por línea),
   calificar celdas en el People Analyzer y verificar el conteo de `+` y el
   estado «Gente correcta» / «No cumple» / «Pendiente».

## Riesgos y pendientes

- Las calificaciones se indexan por posición del valor; si se reordenan o
  eliminan valores en el V/TO vigente, conviene revisar/recalificar la matriz.
- `valor_index` no tiene tope superior en base; la UI solo muestra los valores
  actuales del V/TO vigente.
