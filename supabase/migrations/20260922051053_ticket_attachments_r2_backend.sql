-- Migración: backend externo (Cloudflare R2) para adjuntos de tickets
-- Las imágenes inline de emails (data:/cid:) se extraen a R2 y el HTML
-- guarda URLs en vez de base64. Filas existentes quedan en 'supabase'.

ALTER TABLE public.ticket_attachments
  ADD COLUMN IF NOT EXISTS storage_backend TEXT NOT NULL DEFAULT 'supabase',
  ADD COLUMN IF NOT EXISTS external_url TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_ticket_attachments_backend'
  ) THEN
    ALTER TABLE public.ticket_attachments
      ADD CONSTRAINT chk_ticket_attachments_backend
      CHECK (storage_backend IN ('supabase', 'r2'));
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_ticket_attachments_backend
  ON public.ticket_attachments (ticket_id, storage_backend);
