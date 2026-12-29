-- ============================================================================
-- Receipts persistentes de adjuntos entrantes.
--
-- La tabla registra la intención antes del upload y conserva los estados
-- intermedios para que un timeout no pierda la relación entre Storage y el
-- ticket. No contiene operaciones destructivas ni activa procesamiento.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.inbound_attachment_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id text NOT NULL,
  ticket_id uuid NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  attachment_key text NOT NULL,
  storage_path text NOT NULL,
  file_name text NOT NULL,
  content_type text NOT NULL,
  file_size integer NOT NULL CHECK (file_size >= 0),
  storage_backend text NOT NULL DEFAULT 'supabase'
    CHECK (storage_backend IN ('supabase', 'cloudinary')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'uploaded', 'metadata_saved', 'error')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT inbound_attachment_receipts_message_key_uniq
    UNIQUE (message_id, attachment_key),
  CONSTRAINT inbound_attachment_receipts_ticket_path_uniq
    UNIQUE (ticket_id, storage_path)
);

CREATE INDEX IF NOT EXISTS inbound_attachment_receipts_status_idx
  ON public.inbound_attachment_receipts (status, updated_at);

CREATE INDEX IF NOT EXISTS inbound_attachment_receipts_message_idx
  ON public.inbound_attachment_receipts (message_id);

-- Defensa adicional contra dos reintentos concurrentes que lleguen a metadata
-- después de observar ambos que aún no existía la fila.
CREATE UNIQUE INDEX IF NOT EXISTS ticket_attachments_ticket_path_uniq
  ON public.ticket_attachments (ticket_id, file_path);

ALTER TABLE public.inbound_attachment_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inbound_attachment_receipts FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.inbound_attachment_receipts TO service_role;

-- El cierre global solo puede ocurrir cuando todos los adjuntos conocidos del
-- mensaje tienen metadata persistida. Los mensajes sin adjuntos no tienen filas
-- y conservan el comportamiento existente.
CREATE OR REPLACE FUNCTION public.complete_inbound_message(
  p_message_id text,
  p_channel text,
  p_ticket_id uuid DEFAULT NULL,
  p_ticket_comment_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_updated integer;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.inbound_attachment_receipts
    WHERE message_id = lower(trim(p_message_id))
      AND status <> 'metadata_saved'
  ) THEN
    RETURN false;
  END IF;

  UPDATE public.inbound_message_claims
  SET status = 'processed',
      ticket_id = COALESCE(p_ticket_id, ticket_id),
      ticket_comment_id = COALESCE(p_ticket_comment_id, ticket_comment_id),
      completed_at = now(),
      updated_at = now(),
      last_error = NULL
  WHERE message_id = lower(trim(p_message_id))
    AND channel = lower(trim(p_channel))
    AND status = 'processing';
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated = 1;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_inbound_message(text, text, uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_inbound_message(text, text, uuid, uuid)
  TO service_role;

-- Diagnóstico de solo lectura. El llamador entrega un arreglo JSON con objetos
-- {"path":"..."}, obtenido de Storage. La función nunca elimina ni modifica.
CREATE OR REPLACE FUNCTION public.diagnose_inbound_attachment_storage(
  p_storage_objects jsonb DEFAULT '[]'::jsonb
)
RETURNS TABLE (
  storage_path text,
  issue text,
  detail text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  WITH storage_objects AS (
    SELECT DISTINCT value->>'path' AS storage_path
    FROM jsonb_array_elements(COALESCE(p_storage_objects, '[]'::jsonb)) AS item(value)
    WHERE NULLIF(value->>'path', '') IS NOT NULL
  ),
  receipts AS (
    SELECT r.storage_path, r.status, r.message_id
    FROM public.inbound_attachment_receipts r
  )
  SELECT
    r.storage_path,
    CASE WHEN s.storage_path IS NULL THEN 'receipt_sin_objeto' ELSE 'receipt_pendiente' END,
    format('message_id=%s; status=%s', r.message_id, r.status)
  FROM receipts r
  LEFT JOIN storage_objects s ON s.storage_path = r.storage_path
  WHERE r.status <> 'metadata_saved' OR s.storage_path IS NULL
  UNION ALL
  SELECT
    s.storage_path,
    'objeto_sin_receipt',
    'Storage contiene un objeto sin receipt persistente'
  FROM storage_objects s
  LEFT JOIN receipts r ON r.storage_path = s.storage_path
  WHERE r.storage_path IS NULL;
$$;

REVOKE ALL ON FUNCTION public.diagnose_inbound_attachment_storage(jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.diagnose_inbound_attachment_storage(jsonb)
  TO service_role;
