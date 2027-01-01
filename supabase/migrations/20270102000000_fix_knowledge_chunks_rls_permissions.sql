-- ============================================================================
-- Corregir permisos y RLS de knowledge_chunks para el Asistente IA
-- ============================================================================
-- Error reportado: "permission denied for table knowledge_chunks" y
-- "Search error: permission denied for table knowledge_chunks" al consultar
-- el Asistente IA (/ai-assistant/chat) y el chat del portal (/portal/chat).
--
-- Causa:
--   * La búsqueda semántica se ejecuta con la RPC
--     public.search_knowledge_chunks(...), que es SECURITY INVOKER y lee
--     public.knowledge_chunks, public.knowledge_documents y
--     public.knowledge_categories con los privilegios del rol que la invoca.
--   * Las Edge Functions ai-chat y ai-portal-chat la invocan con
--     service_role; el frontend puede invocarla con authenticated.
--   * En el proyecto provisionado sin bootstrap esas tablas del módulo IA no
--     heredaron los privilegios de tabla para authenticated/service_role, por
--     lo que PostgreSQL rechaza la lectura antes de evaluar RLS.
--
-- Solución (mínima e idempotente):
--   1. GRANT SELECT sobre las tablas leídas por la búsqueda vectorial.
--   2. Política RLS de lectura de knowledge_chunks: cualquier usuario
--      autenticado puede leer fragmentos de documentos activos; admin,
--      owner y técnico pueden leer todos (según is_technician_or_admin()).
--   3. GRANT EXECUTE de la RPC de búsqueda a authenticated y service_role.
--
-- service_role omite RLS por diseño; su acceso queda habilitado por el GRANT.
-- ============================================================================

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- La búsqueda vectorial hace JOIN con documents y categories.
GRANT SELECT ON TABLE public.knowledge_chunks TO authenticated;
GRANT SELECT ON TABLE public.knowledge_chunks TO service_role;
GRANT SELECT ON TABLE public.knowledge_documents TO authenticated;
GRANT SELECT ON TABLE public.knowledge_documents TO service_role;
GRANT SELECT ON TABLE public.knowledge_categories TO authenticated;
GRANT SELECT ON TABLE public.knowledge_categories TO service_role;

-- RPC de búsqueda semántica
GRANT EXECUTE ON FUNCTION public.search_knowledge_chunks(
  extensions.vector,
  real,
  integer,
  uuid[]
) TO authenticated, service_role;

-- RLS: lectura de fragmentos para usuarios autenticados según visibilidad
ALTER TABLE public.knowledge_chunks ENABLE ROW LEVEL SECURITY;

-- Reemplazar la política histórica permisiva por una acorde a visibilidad.
DROP POLICY IF EXISTS "Usuarios autenticados pueden ver chunks" ON public.knowledge_chunks;
DROP POLICY IF EXISTS "knowledge_chunks_select_authenticated" ON public.knowledge_chunks;
CREATE POLICY "knowledge_chunks_select_authenticated"
  ON public.knowledge_chunks
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() IS NOT NULL
    AND (
      public.is_technician_or_admin()
      OR EXISTS (
        SELECT 1
        FROM public.knowledge_documents kd
        WHERE kd.id = knowledge_chunks.document_id
          AND kd.estado = 'activo'
      )
    )
  );

NOTIFY pgrst, 'reload schema';
