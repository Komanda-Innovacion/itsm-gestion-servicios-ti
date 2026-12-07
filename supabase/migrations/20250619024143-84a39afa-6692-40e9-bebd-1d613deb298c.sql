
-- Create a function to insert invoice file metadata bypassing RLS
CREATE OR REPLACE FUNCTION public.insert_invoice_file_metadata(
  p_purchase_id UUID,
  p_file_path TEXT,
  p_file_name TEXT,
  p_file_type TEXT,
  p_file_size INTEGER
)
RETURNS TABLE (
  id UUID,
  purchase_id UUID,
  file_path TEXT,
  file_name TEXT,
  file_type TEXT,
  file_size INTEGER,
  uploaded_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Insert the record and return it
  RETURN QUERY
  INSERT INTO public.invoice_files (
    purchase_id,
    file_path,
    file_name,
    file_type,
    file_size
  ) VALUES (
    p_purchase_id,
    p_file_path,
    p_file_name,
    p_file_type,
    p_file_size
  )
  RETURNING 
    invoice_files.id,
    invoice_files.purchase_id,
    invoice_files.file_path,
    invoice_files.file_name,
    invoice_files.file_type,
    invoice_files.file_size,
    invoice_files.uploaded_at;
END;
$$;
