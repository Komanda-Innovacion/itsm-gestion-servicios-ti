-- Fix: la tabla tickets tenía DOS FKs a ticket_categories
-- (category_id y categoria_sugerida_id). Eso volvía ambiguo el embed
-- "ticket_categories" en PostgREST (PGRST201) y hacía que el query de
-- listado de tickets fallara (400), mostrando la lista vacía.
-- Se elimina la FK redundante de categoria_sugerida_id; la columna se
-- mantiene como UUID simple (es metadato de aprendizaje de la IA y no
-- requiere integridad referencial para las consultas SQL ni el RPC).

ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_categoria_sugerida_id_fkey;

-- En una DB nueva, la migración fase6_4 crea esta FK y ésta la elimina,
-- quedando el estado consistente (columna sin FK).
