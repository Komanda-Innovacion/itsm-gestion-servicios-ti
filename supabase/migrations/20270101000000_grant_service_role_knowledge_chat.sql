-- ============================================================================
-- Permisos mínimos para el chat del asistente IA (service_role)
-- ============================================================================
-- Contexto: la Edge Function `ai-chat` consulta la base de conocimiento con
-- `service_role` a través de `search_knowledge_chunks` y registra cada
-- consulta en `knowledge_queries`. En el proyecto provisionado sin bootstrap
-- las tablas del módulo IA no heredaron los privilegios de `service_role`,
-- lo que provocaba `permission denied for table knowledge_chunks` al
-- buscar fragmentos desde el chat.
--
-- Solo se conceden los privilegios necesarios:
--   * Lectura de chunks, documentos y categorías para la búsqueda semántica.
--   * Inserción de bitácora en `knowledge_queries`.
--   * Ejecución de las funciones RPC usadas por el chat.
--
-- Idempotente: puede reaplicarse sin efectos secundarios.
-- ============================================================================

GRANT SELECT ON TABLE public.knowledge_chunks TO service_role;
GRANT SELECT ON TABLE public.knowledge_chunks TO authenticated;
GRANT SELECT ON TABLE public.knowledge_documents TO service_role;
GRANT SELECT ON TABLE public.knowledge_categories TO service_role;
GRANT SELECT, INSERT ON TABLE public.knowledge_queries TO service_role;

GRANT EXECUTE ON FUNCTION public.search_knowledge_chunks(
  extensions.vector,
  real,
  integer,
  uuid[]
) TO service_role, authenticated;

GRANT EXECUTE ON FUNCTION public.search_tickets_for_ai(text, integer)
  TO service_role, authenticated;

NOTIFY pgrst, 'reload schema';
