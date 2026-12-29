-- ============================================================================
-- Módulo EOS/Traction — Fase 1: V/TO, Rocks, Scorecard e Issues
--
-- Qué hace:
--   * Registra el módulo configurable `eos` en module_settings (amplía el
--     CHECK de module_key y siembra la fila habilitada).
--   * Crea las tablas eos_vto, eos_rocks, eos_scorecard_metricas,
--     eos_scorecard_semanas y eos_issues con RLS, índices y restricciones.
--   * No modifica tablas, triggers ni políticas de acuerdos, minutas,
--     tickets ni profiles: solo se referencian con FK.
--
-- RLS: lectura para authenticated; escritura para admin/owner mediante
-- public.is_admin_user(auth.uid()) (mismo helper de las políticas vigentes).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Módulo configurable `eos`
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.module_settings'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%module_key%'
  LOOP
    EXECUTE format('ALTER TABLE public.module_settings DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.module_settings
  ADD CONSTRAINT module_settings_module_key_check
  CHECK (module_key IN (
    'inventario', 'compras', 'toner', 'facturas', 'mantenimiento',
    'endpoints', 'portal', 'helpdesk', 'asistente-ia', 'minutas',
    'acuerdos', 'reportes', 'trivias', 'servicios', 'boveda',
    'herramientas-owner', 'eos'
  ));

INSERT INTO public.module_settings (module_key, habilitado)
VALUES ('eos', true)
ON CONFLICT (module_key) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. V/TO versionado
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.eos_vto (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  vigente boolean NOT NULL DEFAULT false,
  valores_centrales text NOT NULL DEFAULT '',
  enfoque_central text NOT NULL DEFAULT '',
  meta_10_anios text NOT NULL DEFAULT '',
  estrategia_mercado jsonb NOT NULL DEFAULT '{
    "mercado_objetivo": "",
    "diferenciadores": ["", "", ""],
    "proceso_probado": "",
    "garantia": ""
  }'::jsonb,
  imagen_3_anios text NOT NULL DEFAULT '',
  plan_1_anio text NOT NULL DEFAULT '',
  rocks_trimestre text NOT NULL DEFAULT '',
  issues_lista text NOT NULL DEFAULT '',
  aprobado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  aprobado_en timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT eos_vto_version_unique UNIQUE (version)
);

CREATE UNIQUE INDEX IF NOT EXISTS eos_vto_un_vigente_idx
  ON public.eos_vto (vigente)
  WHERE vigente = true;

-- ----------------------------------------------------------------------------
-- 3. Rocks
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.eos_rocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL CHECK (length(btrim(titulo)) > 0),
  descripcion text,
  trimestre text NOT NULL CHECK (trimestre ~ '^[0-9]{4}-Q[1-4]$'),
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  fecha_limite date,
  estado text NOT NULL DEFAULT 'no_iniciado'
    CHECK (estado IN ('no_iniciado', 'en_proceso', 'en_riesgo', 'completado', 'cancelado')),
  porcentaje_avance integer NOT NULL DEFAULT 0
    CHECK (porcentaje_avance BETWEEN 0 AND 100),
  acuerdo_id uuid REFERENCES public.acuerdos(id) ON DELETE SET NULL,
  motivo_incumplimiento text,
  motivo_cancelacion text,
  fecha_completado timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_eos_rocks_trimestre_estado
  ON public.eos_rocks (trimestre, estado);
CREATE INDEX IF NOT EXISTS idx_eos_rocks_owner
  ON public.eos_rocks (owner_id);
CREATE INDEX IF NOT EXISTS idx_eos_rocks_acuerdo
  ON public.eos_rocks (acuerdo_id);

-- ----------------------------------------------------------------------------
-- 4. Scorecard
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.eos_scorecard_metricas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL CHECK (length(btrim(nombre)) > 0),
  descripcion text,
  unidad text,
  meta numeric,
  direccion text NOT NULL DEFAULT 'mayor_mejor'
    CHECK (direccion IN ('mayor_mejor', 'menor_mejor')),
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  orden integer NOT NULL DEFAULT 0,
  activo boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_eos_scorecard_metricas_activo_orden
  ON public.eos_scorecard_metricas (activo, orden);
CREATE INDEX IF NOT EXISTS idx_eos_scorecard_metricas_owner
  ON public.eos_scorecard_metricas (owner_id);

CREATE TABLE IF NOT EXISTS public.eos_scorecard_semanas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  metrica_id uuid NOT NULL
    REFERENCES public.eos_scorecard_metricas(id) ON DELETE CASCADE,
  semana_inicio date NOT NULL,
  meta numeric,
  valor numeric,
  nota text,
  registrado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT eos_scorecard_semanas_metrica_semana_unique
    UNIQUE (metrica_id, semana_inicio),
  CONSTRAINT eos_scorecard_semanas_lunes_check
    CHECK (EXTRACT(ISODOW FROM semana_inicio) = 1)
);

CREATE INDEX IF NOT EXISTS idx_eos_scorecard_semanas_semana
  ON public.eos_scorecard_semanas (semana_inicio);

-- ----------------------------------------------------------------------------
-- 5. Issues
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.eos_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL CHECK (length(btrim(titulo)) > 0),
  descripcion text,
  prioridad text NOT NULL DEFAULT 'media'
    CHECK (prioridad IN ('baja', 'media', 'alta', 'critica')),
  estado text NOT NULL DEFAULT 'abierto'
    CHECK (estado IN ('abierto', 'en_analisis', 'en_discusion', 'resuelto', 'descartado')),
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  metrica_id uuid REFERENCES public.eos_scorecard_metricas(id) ON DELETE SET NULL,
  acuerdo_id uuid REFERENCES public.acuerdos(id) ON DELETE SET NULL,
  ticket_id uuid REFERENCES public.tickets(id) ON DELETE SET NULL,
  meeting_id uuid REFERENCES public.meeting_minutes(id) ON DELETE SET NULL,
  fecha_identificacion date DEFAULT CURRENT_DATE,
  fecha_resolucion timestamptz,
  resolucion text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_eos_issues_estado_prioridad
  ON public.eos_issues (estado, prioridad);
CREATE INDEX IF NOT EXISTS idx_eos_issues_owner
  ON public.eos_issues (owner_id);
CREATE INDEX IF NOT EXISTS idx_eos_issues_metrica
  ON public.eos_issues (metrica_id);

-- ----------------------------------------------------------------------------
-- 6. Trigger de updated_at (reutiliza la función existente del proyecto)
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_eos_vto_updated_at ON public.eos_vto;
CREATE TRIGGER trg_eos_vto_updated_at
  BEFORE UPDATE ON public.eos_vto
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_eos_rocks_updated_at ON public.eos_rocks;
CREATE TRIGGER trg_eos_rocks_updated_at
  BEFORE UPDATE ON public.eos_rocks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_eos_scorecard_metricas_updated_at ON public.eos_scorecard_metricas;
CREATE TRIGGER trg_eos_scorecard_metricas_updated_at
  BEFORE UPDATE ON public.eos_scorecard_metricas
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_eos_scorecard_semanas_updated_at ON public.eos_scorecard_semanas;
CREATE TRIGGER trg_eos_scorecard_semanas_updated_at
  BEFORE UPDATE ON public.eos_scorecard_semanas
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_eos_issues_updated_at ON public.eos_issues;
CREATE TRIGGER trg_eos_issues_updated_at
  BEFORE UPDATE ON public.eos_issues
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 7. RLS, privilegios y políticas
-- ----------------------------------------------------------------------------
ALTER TABLE public.eos_vto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eos_rocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eos_scorecard_metricas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eos_scorecard_semanas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eos_issues ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.eos_vto FROM anon;
REVOKE ALL ON public.eos_rocks FROM anon;
REVOKE ALL ON public.eos_scorecard_metricas FROM anon;
REVOKE ALL ON public.eos_scorecard_semanas FROM anon;
REVOKE ALL ON public.eos_issues FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.eos_vto TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.eos_rocks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.eos_scorecard_metricas TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.eos_scorecard_semanas TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.eos_issues TO authenticated;

-- eos_vto
DROP POLICY IF EXISTS "Lectura EOS VTO para autenticados" ON public.eos_vto;
CREATE POLICY "Lectura EOS VTO para autenticados"
  ON public.eos_vto FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin/owner gestionan EOS VTO" ON public.eos_vto;
CREATE POLICY "Admin/owner gestionan EOS VTO"
  ON public.eos_vto FOR ALL
  TO authenticated
  USING (public.is_admin_user(auth.uid()))
  WITH CHECK (public.is_admin_user(auth.uid()));

-- eos_rocks
DROP POLICY IF EXISTS "Lectura EOS Rocks para autenticados" ON public.eos_rocks;
CREATE POLICY "Lectura EOS Rocks para autenticados"
  ON public.eos_rocks FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin/owner gestionan EOS Rocks" ON public.eos_rocks;
CREATE POLICY "Admin/owner gestionan EOS Rocks"
  ON public.eos_rocks FOR ALL
  TO authenticated
  USING (public.is_admin_user(auth.uid()))
  WITH CHECK (public.is_admin_user(auth.uid()));

-- eos_scorecard_metricas
DROP POLICY IF EXISTS "Lectura EOS metricas para autenticados" ON public.eos_scorecard_metricas;
CREATE POLICY "Lectura EOS metricas para autenticados"
  ON public.eos_scorecard_metricas FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin/owner gestionan EOS metricas" ON public.eos_scorecard_metricas;
CREATE POLICY "Admin/owner gestionan EOS metricas"
  ON public.eos_scorecard_metricas FOR ALL
  TO authenticated
  USING (public.is_admin_user(auth.uid()))
  WITH CHECK (public.is_admin_user(auth.uid()));

-- eos_scorecard_semanas
DROP POLICY IF EXISTS "Lectura EOS semanas para autenticados" ON public.eos_scorecard_semanas;
CREATE POLICY "Lectura EOS semanas para autenticados"
  ON public.eos_scorecard_semanas FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin/owner gestionan EOS semanas" ON public.eos_scorecard_semanas;
CREATE POLICY "Admin/owner gestionan EOS semanas"
  ON public.eos_scorecard_semanas FOR ALL
  TO authenticated
  USING (public.is_admin_user(auth.uid()))
  WITH CHECK (public.is_admin_user(auth.uid()));

-- eos_issues
DROP POLICY IF EXISTS "Lectura EOS issues para autenticados" ON public.eos_issues;
CREATE POLICY "Lectura EOS issues para autenticados"
  ON public.eos_issues FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin/owner gestionan EOS issues" ON public.eos_issues;
CREATE POLICY "Admin/owner gestionan EOS issues"
  ON public.eos_issues FOR ALL
  TO authenticated
  USING (public.is_admin_user(auth.uid()))
  WITH CHECK (public.is_admin_user(auth.uid()));

NOTIFY pgrst, 'reload schema';
