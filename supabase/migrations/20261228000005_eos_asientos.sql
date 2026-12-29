-- ============================================================================
-- Módulo EOS/Traction — Fase 4: Accountability Chart y People Analyzer
--
-- Qué hace:
--   * Crea `eos_asientos` (asientos del Accountability Chart) con jerarquía
--     opcional vía `reporta_a`, responsable desde `profiles` y RLS igual al
--     resto de tablas EOS (lectura autenticada; escritura admin/owner).
--   * Crea `eos_people_analyzer` con una fila por persona y valor del V/TO
--     vigente (`valor_index` 0-based) y calificación '+', '+/-' o '-'.
--     Se eligió tabla dedicada en lugar de JSONB dentro de `eos_vto` porque:
--       - `eos_vto` es versionado e inmutable al aprobar; las calificaciones
--         cambian con el tiempo y no deben crear nuevas versiones del V/TO.
--       - Permite FK a `profiles`, restricción UNIQUE por persona/valor,
--         auditoría de quién actualizó (`actualizado_por`) y RLS por tabla.
--
-- No se reescriben tablas existentes: solo se referencian `profiles`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Accountability Chart: asientos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.eos_asientos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre_asiento text NOT NULL
    CHECK (length(btrim(nombre_asiento)) > 0),
  persona_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reporta_a uuid REFERENCES public.eos_asientos(id) ON DELETE SET NULL,
  responsabilidad text,
  orden integer NOT NULL DEFAULT 0,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT eos_asientos_no_autorreferencia_check
    CHECK (reporta_a IS NULL OR reporta_a <> id)
);

CREATE INDEX IF NOT EXISTS idx_eos_asientos_reporta_a
  ON public.eos_asientos (reporta_a);
CREATE INDEX IF NOT EXISTS idx_eos_asientos_persona
  ON public.eos_asientos (persona_id);
CREATE INDEX IF NOT EXISTS idx_eos_asientos_activo_orden
  ON public.eos_asientos (activo, orden);

-- ----------------------------------------------------------------------------
-- 2. People Analyzer: calificación por persona y valor del V/TO
--    `valor_index` es el índice 0-based del valor en el orden de
--    `eos_vto.valores_centrales` vigente.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.eos_people_analyzer (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  persona_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  valor_index integer NOT NULL CHECK (valor_index >= 0),
  calificacion text NOT NULL CHECK (calificacion IN ('+', '+/-', '-')),
  actualizado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT eos_people_analyzer_persona_valor_unique
    UNIQUE (persona_id, valor_index)
);

CREATE INDEX IF NOT EXISTS idx_eos_people_analyzer_persona
  ON public.eos_people_analyzer (persona_id);

-- ----------------------------------------------------------------------------
-- 3. RLS, privilegios y políticas (mismo patrón de las tablas EOS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.eos_asientos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eos_people_analyzer ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.eos_asientos FROM anon;
REVOKE ALL ON public.eos_people_analyzer FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.eos_asientos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.eos_people_analyzer TO authenticated;

-- eos_asientos
DROP POLICY IF EXISTS "Lectura EOS asientos para autenticados" ON public.eos_asientos;
CREATE POLICY "Lectura EOS asientos para autenticados"
  ON public.eos_asientos FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin/owner gestionan EOS asientos" ON public.eos_asientos;
CREATE POLICY "Admin/owner gestionan EOS asientos"
  ON public.eos_asientos FOR ALL
  TO authenticated
  USING (public.is_admin_user(auth.uid()))
  WITH CHECK (public.is_admin_user(auth.uid()));

-- eos_people_analyzer
DROP POLICY IF EXISTS "Lectura EOS people analyzer para autenticados" ON public.eos_people_analyzer;
CREATE POLICY "Lectura EOS people analyzer para autenticados"
  ON public.eos_people_analyzer FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin/owner gestionan EOS people analyzer" ON public.eos_people_analyzer;
CREATE POLICY "Admin/owner gestionan EOS people analyzer"
  ON public.eos_people_analyzer FOR ALL
  TO authenticated
  USING (public.is_admin_user(auth.uid()))
  WITH CHECK (public.is_admin_user(auth.uid()));

NOTIFY pgrst, 'reload schema';
