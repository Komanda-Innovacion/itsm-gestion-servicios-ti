-- ============================================================
-- MIGRACIÓN: Auto-sync trigger para newsletters
-- Descripción: Sincroniza newsletters enviadas con knowledge_documents
-- ============================================================

CREATE OR REPLACE FUNCTION sync_newsletter_to_knowledge()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $body$
DECLARE
  existing_id UUID;
  source_id UUID;
BEGIN
  SELECT id INTO source_id FROM knowledge_sources WHERE nombre = 'Noticia Técnica' LIMIT 1;

  IF TG_OP = 'DELETE' THEN
    DELETE FROM knowledge_chunks WHERE document_id IN (
      SELECT id FROM knowledge_documents
      WHERE metadata->>'newsletter_id' = OLD.id::text
    );
    DELETE FROM knowledge_documents
    WHERE metadata->>'newsletter_id' = OLD.id::text;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
    IF NEW.status != 'sent' THEN
      IF TG_OP = 'UPDATE' THEN
        DELETE FROM knowledge_chunks WHERE document_id IN (
          SELECT id FROM knowledge_documents
          WHERE metadata->>'newsletter_id' = NEW.id::text
        );
        DELETE FROM knowledge_documents
        WHERE metadata->>'newsletter_id' = NEW.id::text;
      END IF;
      RETURN NEW;
    END IF;

    SELECT id INTO existing_id
    FROM knowledge_documents
    WHERE metadata->>'newsletter_id' = NEW.id::text;

    IF existing_id IS NULL THEN
      INSERT INTO knowledge_documents (
        titulo, contenido_texto, tipo, fuente_id,
        creado_por, estado, metadata, fecha_publicacion
      ) VALUES (
        NEW.title, NEW.content, 'noticia', source_id,
        NEW.author_id, 'activo',
        jsonb_build_object('newsletter_id', NEW.id),
        COALESCE(NEW.sent_at, NEW.created_at)
      );
    ELSE
      UPDATE knowledge_documents SET
        titulo = NEW.title,
        contenido_texto = NEW.content,
        updated_at = NOW()
      WHERE id = existing_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$body$;

DROP TRIGGER IF EXISTS trg_sync_newsletter_to_knowledge ON newsletters;
CREATE TRIGGER trg_sync_newsletter_to_knowledge
  AFTER INSERT OR UPDATE OR DELETE ON newsletters
  FOR EACH ROW EXECUTE FUNCTION sync_newsletter_to_knowledge();
