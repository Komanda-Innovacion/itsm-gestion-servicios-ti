-- Revertir Fase 6.4 - Remover columna y tabla agregada
-- Esto debería restaurar el funcionamiento normal de los tickets

-- Remover columna categoria_sugerida_id de tickets
ALTER TABLE tickets DROP COLUMN IF EXISTS categoria_sugerida_id;

-- Eliminar la tabla de correcciones
DROP TABLE IF EXISTS ticket_category_corrections CASCADE;

-- Eliminar funciones creadas
DROP FUNCTION IF EXISTS get_category_accuracy();
DROP FUNCTION IF EXISTS get_suggested_keywords_for_category(UUID);
