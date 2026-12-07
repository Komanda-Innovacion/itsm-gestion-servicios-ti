-- ============================================================
-- MIGRACIÓN: Búsqueda de tickets para el Asistente IA
-- Descripción: Función de búsqueda textual en tickets para
--   proporcionar contexto al asistente IA cuando consulta
--   sobre tickets de soporte.
-- ============================================================

-- 1. ÍNDICE GIN PARA BÚSQUEDA FULL-TEXT EN TICKETS

CREATE INDEX IF NOT EXISTS idx_tickets_fts_search
ON tickets
USING gin(to_tsvector('spanish', COALESCE(title, '') || ' ' || COALESCE(description, '') || ' ' || COALESCE(ticket_number, '')));

-- 2. ÍNDICE EN TICKET_COMMENTS PARA BÚSQUEDA RÁPIDA

CREATE INDEX IF NOT EXISTS idx_ticket_comments_ticket_created
ON ticket_comments(ticket_id, created_at DESC);

-- 3. FUNCIÓN DE BÚSQUEDA DE TICKETS

CREATE OR REPLACE FUNCTION search_tickets_for_ai(
  search_query TEXT,
  max_results INTEGER DEFAULT 5
)
RETURNS TABLE(
  ticket_id UUID,
  ticket_number VARCHAR(50),
  titulo VARCHAR(255),
  descripcion TEXT,
  estado VARCHAR(20),
  prioridad VARCHAR(10),
  categoria_nombre VARCHAR(100),
  asignado_nombre VARCHAR(255),
  creado_por_nombre VARCHAR(255),
  cerrado BOOLEAN,
  created_at TIMESTAMPTZ,
  comentarios TEXT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  WITH matched_tickets AS (
    SELECT
      t.id,
      t.ticket_number,
      t.title,
      t.description,
      t.status::text AS estado,
      t.priority::text AS prioridad,
      tc.name AS categoria_nombre,
      p.full_name AS asignado_nombre,
      cp.full_name AS creado_por_nombre,
      t.closed_at IS NOT NULL AS cerrado,
      t.created_at
    FROM tickets t
    LEFT JOIN ticket_categories tc ON tc.id = t.category_id
    LEFT JOIN profiles p ON p.id = t.assigned_to
    LEFT JOIN profiles cp ON cp.id = t.created_by
    WHERE (
      to_tsvector('spanish', COALESCE(t.title, '')) ||
      to_tsvector('spanish', COALESCE(t.description, '')) ||
      to_tsvector('spanish', COALESCE(t.ticket_number, ''))
    ) @@ plainto_tsquery('spanish', search_query)
    ORDER BY
      CASE WHEN t.status = 'cerrado' THEN 2 ELSE 1 END,
      ts_rank(
        to_tsvector('spanish', COALESCE(t.title, '') || ' ' || COALESCE(t.description, '')),
        plainto_tsquery('spanish', search_query)
      ) DESC,
      t.created_at DESC
    LIMIT max_results
  )
  SELECT
    mt.id,
    mt.ticket_number,
    mt.titulo,
    mt.descripcion,
    mt.estado,
    mt.prioridad,
    mt.categoria_nombre,
    mt.asignado_nombre,
    mt.creado_por_nombre,
    mt.cerrado,
    mt.created_at,
    COALESCE(
      (SELECT string_agg(tc.comment, E'\n---\n' ORDER BY tc.created_at DESC)
       FROM ticket_comments tc
       WHERE tc.ticket_id = mt.id
       LIMIT 3),
      ''
    ) AS comentarios
  FROM matched_tickets mt;
END;
$$;
