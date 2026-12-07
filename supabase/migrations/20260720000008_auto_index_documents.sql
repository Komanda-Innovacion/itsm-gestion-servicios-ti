-- ============================================================
-- MIGRACIÓN: Auto-indexar chunks cuando se crea/actualiza un documento
-- Descripción: Cuando se inserta o actualiza un registro en
--   knowledge_documents, automáticamente se generan los chunks
--   con embeddings llamando a la Edge Function ai-embedding.
-- ============================================================

-- 0. Asegurar que pg_net está disponible en el schema extensions
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- 1. Drop existing trigger if it exists (safety check)
DROP TRIGGER IF EXISTS trg_auto_index_document ON knowledge_documents;

-- 2. Drop existing function if exists (para poder recrear)
DROP FUNCTION IF EXISTS public.auto_index_document();

-- 3. Función que llama la Edge Function ai-embedding para chunking + indexado
CREATE OR REPLACE FUNCTION public.auto_index_document()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  edge_function_url TEXT;
  service_role_key TEXT;
  payload JSONB;
BEGIN
  -- Solo procesar si el documento está activo y tiene contenido
  IF NEW.estado IS DISTINCT FROM 'activo' THEN
    RETURN NEW;
  END IF;

  IF NEW.contenido_texto IS NULL OR LENGTH(TRIM(NEW.contenido_texto)) = 0 THEN
    RETURN NEW;
  END IF;

  -- Solo procesar si no ha cambiado el contenido (en UPDATE) o es INSERT
  IF TG_OP = 'UPDATE'
     AND NEW.contenido_texto IS NOT DISTINCT FROM OLD.contenido_texto
     AND NEW.estado IS NOT DISTINCT FROM OLD.estado THEN
    RETURN NEW;
  END IF;

  -- Construir URLs usando current_setting
  edge_function_url := COALESCE(
    current_setting('app.settings.supabase_url', true),
    'https://oveqaxavcsskanbsrrzx.supabase.co'
  ) || '/functions/v1/ai-embedding';

  service_role_key := COALESCE(
    current_setting('app.settings.service_role_key', true),
    ''
  );

  IF service_role_key = '' THEN
    RAISE WARNING 'service_role_key not configured, skipping auto-index for document %', NEW.id;
    RETURN NEW;
  END IF;

  -- Payload para la Edge Function
  payload := jsonb_build_object(
    'action', 'chunk_and_index',
    'document_id', NEW.id,
    'text', NEW.contenido_texto
  );

  -- Llamar a la Edge Function de forma asíncrona
  PERFORM extensions.net.http_post(
    url := edge_function_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || service_role_key
    ),
    body := payload
  );

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Failed to auto-index document %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;

-- 4. Crear trigger
CREATE TRIGGER trg_auto_index_document
  AFTER INSERT OR UPDATE ON knowledge_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_index_document();

-- 5. Comentario para documentación
COMMENT ON FUNCTION public.auto_index_document() IS
  'Auto-generates knowledge_chunks with embeddings via ai-embedding Edge Function when a document is inserted or updated.';
