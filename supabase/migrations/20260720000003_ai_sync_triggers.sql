-- ============================================================
-- MIGRACIÓN: Auto-sync triggers para el Asistente IA
-- Descripción: Sincroniza automáticamente knowledge_articles,
--   helpdesk_news y newsletters con knowledge_documents
-- ============================================================

-- 1. FUNCIÓN: sincronizar article → document
CREATE OR REPLACE FUNCTION sync_article_to_knowledge()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  existing_id UUID;
  source_id UUID;
BEGIN
  -- Buscar si ya existe un documento vinculado
  SELECT id INTO existing_id
  FROM knowledge_documents
  WHERE knowledge_article_id = NEW.id;

  SELECT id INTO source_id FROM knowledge_sources WHERE nombre = 'Articulo Conocimiento' LIMIT 1;

  IF TG_OP = 'DELETE' THEN
    -- Eliminar chunks y documento
    DELETE FROM knowledge_chunks WHERE document_id IN (
      SELECT id FROM knowledge_documents WHERE knowledge_article_id = OLD.id
    );
    DELETE FROM knowledge_documents WHERE knowledge_article_id = OLD.id;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND NEW.published = true) THEN
    IF existing_id IS NULL THEN
      INSERT INTO knowledge_documents (
        titulo, contenido_texto, tipo, categoria_id, fuente_id,
        knowledge_article_id, creado_por, estado, fecha_publicacion
      ) VALUES (
        NEW.title, NEW.content, 'articulo',
        NEW.category_id, source_id,
        NEW.id, NEW.author_id,
        CASE WHEN NEW.published THEN 'activo' ELSE 'inactivo' END,
        NEW.created_at
      );
    ELSE
      UPDATE knowledge_documents SET
        titulo = NEW.title,
        contenido_texto = NEW.content,
        categoria_id = NEW.category_id,
        estado = CASE WHEN NEW.published THEN 'activo' ELSE 'inactivo' END,
        updated_at = NOW()
      WHERE id = existing_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 2. FUNCIÓN: sincronizar helpdesk_news → document
CREATE OR REPLACE FUNCTION sync_news_to_knowledge()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  existing_id UUID;
  source_id UUID;
BEGIN
  SELECT id INTO source_id FROM knowledge_sources WHERE nombre = 'Noticia Técnica' LIMIT 1;

  IF TG_OP = 'DELETE' THEN
    DELETE FROM knowledge_chunks WHERE document_id IN (
      SELECT id FROM knowledge_documents
      WHERE metadata->>'helpdesk_news_id' = OLD.id::text
    );
    DELETE FROM knowledge_documents
    WHERE metadata->>'helpdesk_news_id' = OLD.id::text;
    RETURN OLD;
  END IF;

  SELECT id INTO existing_id
  FROM knowledge_documents
  WHERE metadata->>'helpdesk_news_id' = NEW.id::text;

  IF existing_id IS NULL THEN
    INSERT INTO knowledge_documents (
      titulo, contenido_texto, tipo, fuente_id,
      creado_por, estado, metadata, fecha_publicacion
    ) VALUES (
      NEW.title, NEW.content, 'noticia', source_id,
      NEW.author_id, 'activo',
      jsonb_build_object('helpdesk_news_id', NEW.id),
      NEW.published_at
    );
  ELSE
    UPDATE knowledge_documents SET
      titulo = NEW.title,
      contenido_texto = NEW.content,
      updated_at = NOW()
    WHERE id = existing_id;
  END IF;

  RETURN NEW;
END;
$$;

-- 3. TRIGGERS

DROP TRIGGER IF EXISTS trg_sync_article_to_knowledge ON knowledge_articles;
CREATE TRIGGER trg_sync_article_to_knowledge
  AFTER INSERT OR UPDATE OR DELETE ON knowledge_articles
  FOR EACH ROW EXECUTE FUNCTION sync_article_to_knowledge();

DROP TRIGGER IF EXISTS trg_sync_news_to_knowledge ON helpdesk_news;
CREATE TRIGGER trg_sync_news_to_knowledge
  AFTER INSERT OR UPDATE OR DELETE ON helpdesk_news
  FOR EACH ROW EXECUTE FUNCTION sync_news_to_knowledge();
