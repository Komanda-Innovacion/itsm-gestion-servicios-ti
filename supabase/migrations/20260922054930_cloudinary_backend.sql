-- Migración: reemplazo total R2 -> Cloudinary (R2 nunca llegó a prod, sin filas 'r2').
-- 1) ticket_attachments: check ('supabase','r2') -> ('supabase','cloudinary')
-- 2) invoice_files: storage_backend + external_url
-- 3) RPC insert_invoice_file_metadata: nuevos params de backend

-- 1) ticket_attachments
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_ticket_attachments_backend') THEN
    ALTER TABLE public.ticket_attachments DROP CONSTRAINT chk_ticket_attachments_backend;
  END IF;
END
$$;

-- Seguridad: no debe existir ninguna fila 'r2' (R2 nunca se configuró en prod)
DO $$
DECLARE
  v_r2 INT;
BEGIN
  SELECT count(*) INTO v_r2 FROM public.ticket_attachments WHERE storage_backend = 'r2';
  IF v_r2 > 0 THEN
    RAISE EXCEPTION 'Hay % filas con backend r2, migrar manualmente antes', v_r2;
  END IF;
END
$$;

ALTER TABLE public.ticket_attachments
  ADD CONSTRAINT chk_ticket_attachments_backend
  CHECK (storage_backend IN ('supabase', 'cloudinary'));

-- 2) invoice_files
ALTER TABLE public.invoice_files
  ADD COLUMN IF NOT EXISTS storage_backend TEXT NOT NULL DEFAULT 'supabase',
  ADD COLUMN IF NOT EXISTS external_url TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_invoice_files_backend') THEN
    ALTER TABLE public.invoice_files
      ADD CONSTRAINT chk_invoice_files_backend
      CHECK (storage_backend IN ('supabase', 'cloudinary'));
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_invoice_files_backend
  ON public.invoice_files (purchase_id, storage_backend);

-- 3) RPC: acepta backend nuevo (defaults mantienen compatibilidad con llamadas viejas)
CREATE OR REPLACE FUNCTION public.insert_invoice_file_metadata(
  p_purchase_id UUID,
  p_file_path TEXT,
  p_file_name TEXT,
  p_file_type TEXT,
  p_file_size INTEGER,
  p_storage_backend TEXT DEFAULT 'supabase',
  p_external_url TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  purchase_id UUID,
  file_path TEXT,
  file_name TEXT,
  file_type TEXT,
  file_size INTEGER,
  uploaded_at TIMESTAMPTZ,
  storage_backend TEXT,
  external_url TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  INSERT INTO public.invoice_files (
    purchase_id,
    file_path,
    file_name,
    file_type,
    file_size,
    storage_backend,
    external_url
  ) VALUES (
    p_purchase_id,
    p_file_path,
    p_file_name,
    p_file_type,
    p_file_size,
    p_storage_backend,
    p_external_url
  )
  RETURNING
    invoice_files.id,
    invoice_files.purchase_id,
    invoice_files.file_path,
    invoice_files.file_name,
    invoice_files.file_type,
    invoice_files.file_size,
    invoice_files.uploaded_at,
    invoice_files.storage_backend,
    invoice_files.external_url;
END;
$$;
