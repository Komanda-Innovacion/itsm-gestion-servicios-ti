-- Restaura en la BD remota las columnas de tickets que utilizan los correos entrantes
-- y que quedaron ausentes por desincronización de supabase_migrations.schema_migrations.
--
-- description_html: creada originalmente en 20251224152553_68bec9b9-06fa-4904-b98f-b4d192bfcaf4.sql
-- categoria_sugerida_id: creada en 20260319000000_fase6_4_category_corrections.sql y
--   sin FK desde 20260720000001_drop_redundant_categoria_fk.sql (evita ambigüedad
--   PGRST201 en el embed de ticket_categories).

ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS description_html TEXT;
COMMENT ON COLUMN public.tickets.description_html IS
  'HTML version of description, used for emails with embedded images/signatures';

ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS categoria_sugerida_id UUID;

NOTIFY pgrst, 'reload schema';
