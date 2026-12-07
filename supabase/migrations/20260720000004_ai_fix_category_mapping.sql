-- ============================================================
-- MIGRACIÓN: Fix category mapping en triggers de IA
-- knowledge_articles.category_id → ticket_categories
-- knowledge_documents.categoria_id → knowledge_categories
-- Necesitamos mapear entre ambas tablas.
-- ============================================================

-- 1. FUNCIÓN corregida: mapea ticket_categories → knowledge_categories
CREATE OR REPLACE FUNCTION sync_article_to_knowledge()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  existing_id UUID;
  source_id UUID;
  mapped_cat_id UUID;
BEGIN
  SELECT id INTO existing_id
  FROM knowledge_documents
  WHERE knowledge_article_id = NEW.id;

  SELECT id INTO source_id FROM knowledge_sources WHERE nombre = 'Articulo Conocimiento' LIMIT 1;

  -- Mapear category_id de ticket_categories a knowledge_categories
  IF NEW.category_id IS NOT NULL THEN
    SELECT kc.id INTO mapped_cat_id
    FROM knowledge_categories kc
    JOIN ticket_categories tc ON tc.name = kc.nombre
    WHERE tc.id = NEW.category_id;
  END IF;

  IF TG_OP = 'DELETE' THEN
    DELETE FROM knowledge_chunks WHERE document_id IN (
      SELECT id FROM knowledge_documents WHERE knowledge_article_id = OLD.id
    );
    DELETE FROM knowledge_documents WHERE knowledge_article_id = OLD.id;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE') THEN
    IF existing_id IS NULL THEN
      INSERT INTO knowledge_documents (
        titulo, contenido_texto, tipo, categoria_id, fuente_id,
        knowledge_article_id, creado_por, estado, fecha_publicacion
      ) VALUES (
        NEW.title, NEW.content, 'articulo',
        mapped_cat_id, source_id,
        NEW.id, NEW.author_id,
        CASE WHEN NEW.published THEN 'activo' ELSE 'inactivo' END,
        NEW.created_at
      );
    ELSE
      UPDATE knowledge_documents SET
        titulo = NEW.title,
        contenido_texto = NEW.content,
        categoria_id = mapped_cat_id,
        estado = CASE WHEN NEW.published THEN 'activo' ELSE 'inactivo' END,
        updated_at = NOW()
      WHERE id = existing_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 2. Limpiar registros huérfanos (creados por el trigger viejo con FK inválida)
DELETE FROM knowledge_chunks WHERE document_id IN (
  SELECT id FROM knowledge_documents
  WHERE knowledge_article_id IS NOT NULL
  AND categoria_id IS NOT NULL
  AND categoria_id NOT IN (SELECT id FROM knowledge_categories)
);

DELETE FROM knowledge_documents
WHERE knowledge_article_id IS NOT NULL
AND categoria_id IS NOT NULL
AND categoria_id NOT IN (SELECT id FROM knowledge_categories);
