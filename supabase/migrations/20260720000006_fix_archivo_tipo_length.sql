-- Fix: archivo_tipo VARCHAR(50) muy corto para MIME types largos (docx, etc.)
ALTER TABLE knowledge_documents ALTER COLUMN archivo_tipo TYPE VARCHAR(255);
