-- ============================================================
-- MIGRACIÓN: Módulo Asistente IA
-- Descripción: Tablas para RAG, embeddings, chat, feedback
-- ============================================================

-- 1. HABILITAR pgvector
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

-- 2. TABLAS CATÁLOGO

CREATE TABLE IF NOT EXISTS knowledge_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(150) NOT NULL,
  descripcion TEXT,
  color VARCHAR(7) DEFAULT '#3B82F6',
  icono VARCHAR(50),
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS knowledge_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(100) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS knowledge_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre VARCHAR(100) NOT NULL,
  descripcion TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO knowledge_sources (nombre, descripcion) VALUES
  ('Articulo Conocimiento', 'Artículos escritos manualmente en la base de conocimiento'),
  ('Ticket Convertido', 'Tickets cerrados marcados como convertidos en conocimiento'),
  ('Documento Subido', 'Documentos PDF, DOCX, MD, TXT subidos al sistema'),
  ('Noticia Técnica', 'Comunicados, actualizaciones y mantenimientos'),
  ('Configuración Técnica', 'Documentación interna de configuraciones')
ON CONFLICT DO NOTHING;

-- 3. TABLA PRINCIPAL DE DOCUMENTOS PARA RAG

CREATE TABLE IF NOT EXISTS knowledge_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo VARCHAR(500) NOT NULL,
  descripcion TEXT,
  categoria_id UUID REFERENCES knowledge_categories(id),
  tipo VARCHAR(50) NOT NULL DEFAULT 'articulo',
  fuente_id UUID REFERENCES knowledge_sources(id),
  archivo_url TEXT,
  archivo_nombre VARCHAR(255),
  archivo_tipo VARCHAR(50),
  archivo_tamano BIGINT,
  contenido_texto TEXT,
  estado VARCHAR(20) DEFAULT 'activo',
  ticket_id UUID,
  knowledge_article_id UUID REFERENCES knowledge_articles(id),
  etiquetas TEXT[] DEFAULT '{}',
  creado_por UUID REFERENCES profiles(id),
  metadata JSONB DEFAULT '{}',
  fecha_publicacion TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_knowledge_documents_estado ON knowledge_documents(estado);
CREATE INDEX idx_knowledge_documents_categoria ON knowledge_documents(categoria_id);
CREATE INDEX idx_knowledge_documents_tipo ON knowledge_documents(tipo);
CREATE INDEX idx_knowledge_documents_ticket ON knowledge_documents(ticket_id);
CREATE INDEX idx_knowledge_documents_article ON knowledge_documents(knowledge_article_id);

-- 4. TABLA DE CHUNKS CON EMBEDDINGS

CREATE TABLE IF NOT EXISTS knowledge_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
  contenido TEXT NOT NULL,
  embedding extensions.vector(1536),
  orden INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_knowledge_chunks_document ON knowledge_chunks(document_id);
CREATE INDEX idx_knowledge_chunks_orden ON knowledge_chunks(document_id, orden);

-- Índice HNSW para búsqueda vectorial rápida
CREATE INDEX idx_knowledge_chunks_embedding ON knowledge_chunks
  USING hnsw (embedding extensions.vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- 5. TABLA DE FEEDBACK

CREATE TABLE IF NOT EXISTS knowledge_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  query_id UUID,
  usuario_id UUID REFERENCES profiles(id),
  respuesta_id UUID,
  fue_util BOOLEAN NOT NULL,
  comentario TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. TABLA DE CONSULTAS

CREATE TABLE IF NOT EXISTS knowledge_queries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pregunta TEXT NOT NULL,
  respuesta TEXT,
  fragmentos_utilizados INTEGER DEFAULT 0,
  documentos_utilizados TEXT[] DEFAULT '{}',
  confianza_promedio REAL DEFAULT 0,
  modelo_utilizado VARCHAR(100),
  tokens_utilizados INTEGER DEFAULT 0,
  tiempo_procesamiento_ms INTEGER DEFAULT 0,
  fue_exitosa BOOLEAN DEFAULT true,
  usuario_id UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_knowledge_queries_usuario ON knowledge_queries(usuario_id);
CREATE INDEX idx_knowledge_queries_fecha ON knowledge_queries(created_at DESC);
CREATE INDEX idx_knowledge_queries_exitosa ON knowledge_queries(fue_exitosa);

-- 7. TABLA DE CONFIGURACIÓN DE IA

CREATE TABLE IF NOT EXISTS knowledge_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clave VARCHAR(100) NOT NULL UNIQUE,
  valor TEXT NOT NULL,
  tipo VARCHAR(50) DEFAULT 'texto',
  descripcion TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO knowledge_config (clave, valor, tipo, descripcion) VALUES
  ('modelo_openrouter', 'tencent/hy3:free', 'texto', 'Modelo de OpenRouter para respuestas'),
  ('modelo_embeddings', 'openai/text-embedding-3-small', 'texto', 'Modelo para generar embeddings'),
  ('temperatura', '0.3', 'numero', 'Temperatura del modelo (0-2)'),
  ('top_p', '0.9', 'numero', 'Top P para muestreo'),
  ('max_tokens', '2048', 'numero', 'Máximo de tokens en respuesta'),
  ('system_prompt', 'Eres un asistente técnico experto del departamento de TI. Responde únicamente usando la información proporcionada en el contexto. Si no encuentras suficiente información en el contexto para responder, responde exactamente: "No encontré suficiente información en la Base de Conocimiento." No inventes información ni uses conocimiento externo. Siempre responde en español.', 'texto', 'Prompt del sistema'),
  ('limite_contexto', '5', 'numero', 'Número de fragmentos a incluir en contexto'),
  ('categorias_habilitadas', '[]', 'json', 'Categorías habilitadas (vacío = todas)'),
  ('documentos_habilitados', '[]', 'json', 'Tipos de documento habilitados (vacío = todos)'),
  ('confianza_minima', '0.5', 'numero', 'Confianza mínima para incluir fragmento')
ON CONFLICT (clave) DO NOTHING;

-- 8. AGREGAR CAMPOS A knowledge_articles EXISTENTE

ALTER TABLE knowledge_articles ADD COLUMN IF NOT EXISTS ticket_id UUID REFERENCES tickets(id);
ALTER TABLE knowledge_articles ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}';
ALTER TABLE knowledge_articles ADD COLUMN IF NOT EXISTS source VARCHAR(50) DEFAULT 'manual';
ALTER TABLE knowledge_articles ADD COLUMN IF NOT EXISTS converted_from_ticket BOOLEAN DEFAULT false;

-- 9. TRIGGER updated_at

CREATE TRIGGER update_knowledge_categories_updated_at
  BEFORE UPDATE ON knowledge_categories
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_knowledge_documents_updated_at
  BEFORE UPDATE ON knowledge_documents
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_knowledge_config_updated_at
  BEFORE UPDATE ON knowledge_config
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 10. FUNCIÓN DE BÚSQUEDA VECTORIAL

CREATE OR REPLACE FUNCTION search_knowledge_chunks(
  query_embedding extensions.vector(1536),
  match_threshold REAL DEFAULT 0.5,
  match_count INTEGER DEFAULT 5,
  filter_document_ids UUID[] DEFAULT NULL
)
RETURNS TABLE(
  chunk_id UUID,
  document_id UUID,
  contenido TEXT,
  orden INTEGER,
  similitud REAL,
  documento_titulo VARCHAR(500),
  documento_tipo VARCHAR(50),
  documento_categoria_id UUID,
  documento_categoria_nombre VARCHAR(150),
  documento_etiquetas TEXT[]
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    kc.id,
    kd.id,
    kc.contenido,
    kc.orden,
    1 - (kc.embedding <=> query_embedding) AS similitud,
    kd.titulo,
    kd.tipo,
    kd.categoria_id,
    kc2.nombre,
    kd.etiquetas
  FROM knowledge_chunks kc
  JOIN knowledge_documents kd ON kd.id = kc.document_id
  LEFT JOIN knowledge_categories kc2 ON kc2.id = kd.categoria_id
  WHERE kd.estado = 'activo'
    AND (filter_document_ids IS NULL OR kd.id = ANY(filter_document_ids))
    AND 1 - (kc.embedding <=> query_embedding) > match_threshold
  ORDER BY kc.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- 11. RLS POLICIES

ALTER TABLE knowledge_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_queries ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_config ENABLE ROW LEVEL SECURITY;

-- Admin y técnico pueden todo en knowledge_categories
CREATE POLICY "Admins y tecnicos pueden gestionar categorias"
  ON knowledge_categories FOR ALL
  TO authenticated
  USING (is_technician_or_admin())
  WITH CHECK (is_technician_or_admin());

CREATE POLICY "Usuarios autenticados pueden ver categorias"
  ON knowledge_categories FOR SELECT
  TO authenticated
  USING (auth.uid() IS NOT NULL);

-- Tags
CREATE POLICY "Admins y tecnicos pueden gestionar tags"
  ON knowledge_tags FOR ALL
  TO authenticated
  USING (is_technician_or_admin())
  WITH CHECK (is_technician_or_admin());

CREATE POLICY "Usuarios autenticados pueden ver tags"
  ON knowledge_tags FOR SELECT
  TO authenticated
  USING (auth.uid() IS NOT NULL);

-- Sources
CREATE POLICY "Admins y tecnicos pueden gestionar fuentes"
  ON knowledge_sources FOR ALL
  TO authenticated
  USING (is_technician_or_admin())
  WITH CHECK (is_technician_or_admin());

CREATE POLICY "Usuarios autenticados pueden ver fuentes"
  ON knowledge_sources FOR SELECT
  TO authenticated
  USING (auth.uid() IS NOT NULL);

-- Documents
CREATE POLICY "Admins y tecnicos pueden gestionar documentos"
  ON knowledge_documents FOR ALL
  TO authenticated
  USING (is_technician_or_admin())
  WITH CHECK (is_technician_or_admin());

CREATE POLICY "Usuarios autenticados pueden ver documentos activos"
  ON knowledge_documents FOR SELECT
  TO authenticated
  USING (estado = 'activo' OR is_technician_or_admin());

-- Chunks
CREATE POLICY "Admins y tecnicos pueden gestionar chunks"
  ON knowledge_chunks FOR ALL
  TO authenticated
  USING (is_technician_or_admin())
  WITH CHECK (is_technician_or_admin());

CREATE POLICY "Usuarios autenticados pueden ver chunks"
  ON knowledge_chunks FOR SELECT
  TO authenticated
  USING (auth.uid() IS NOT NULL);

-- Feedback: cualquiera autenticado puede insertar
CREATE POLICY "Usuarios autenticados pueden insertar feedback"
  ON knowledge_feedback FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Usuarios autenticados pueden ver su propio feedback"
  ON knowledge_feedback FOR SELECT
  TO authenticated
  USING (usuario_id = auth.uid() OR is_admin());

-- Queries: cualquiera autenticado puede ver las suyas
CREATE POLICY "Usuarios autenticados pueden insertar queries"
  ON knowledge_queries FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Usuarios autenticados pueden ver sus queries"
  ON knowledge_queries FOR SELECT
  TO authenticated
  USING (usuario_id = auth.uid() OR is_admin());

-- Config: solo admin
CREATE POLICY "Solo admin puede gestionar configuracion"
  ON knowledge_config FOR ALL
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY "Admins y tecnicos pueden ver configuracion"
  ON knowledge_config FOR SELECT
  TO authenticated
  USING (is_technician_or_admin());

-- 12. STORAGE BUCKET

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'knowledge_files',
  'knowledge_files',
  false,
  52428800,
  ARRAY['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'text/markdown', 'application/msword']::text[]
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Admins y tecnicos pueden subir archivos conocimiento"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'knowledge_files'
    AND (is_technician_or_admin())
  );

CREATE POLICY "Admins y tecnicos pueden leer archivos conocimiento"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'knowledge_files'
    AND (is_technician_or_admin())
  );

CREATE POLICY "Admins pueden eliminar archivos conocimiento"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'knowledge_files'
    AND is_admin()
  );
