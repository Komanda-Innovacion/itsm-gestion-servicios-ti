
-- Limpiar todas las políticas problemáticas del bucket invoices
DROP POLICY IF EXISTS "Allow all authenticated users to upload invoices" ON storage.objects;
DROP POLICY IF EXISTS "Allow all authenticated users to view invoices" ON storage.objects;
DROP POLICY IF EXISTS "Allow all authenticated users to update invoices" ON storage.objects;
DROP POLICY IF EXISTS "Allow all authenticated users to delete invoices" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload invoices" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can view invoices" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update invoices" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete invoices" ON storage.objects;

-- Crear políticas simples y coherentes para el bucket invoices
CREATE POLICY "invoices_upload_policy" 
  ON storage.objects 
  FOR INSERT 
  WITH CHECK (
    bucket_id = 'invoices' AND 
    auth.uid() IS NOT NULL
  );

CREATE POLICY "invoices_select_policy" 
  ON storage.objects 
  FOR SELECT 
  USING (
    bucket_id = 'invoices' AND 
    auth.uid() IS NOT NULL
  );

CREATE POLICY "invoices_update_policy" 
  ON storage.objects 
  FOR UPDATE 
  USING (
    bucket_id = 'invoices' AND 
    auth.uid() IS NOT NULL
  );

CREATE POLICY "invoices_delete_policy" 
  ON storage.objects 
  FOR DELETE 
  USING (
    bucket_id = 'invoices' AND 
    auth.uid() IS NOT NULL
  );

-- Limpiar políticas problemáticas de la tabla invoice_files
DROP POLICY IF EXISTS "Users can view their own invoice files" ON invoice_files;
DROP POLICY IF EXISTS "Users can insert their own invoice files" ON invoice_files;
DROP POLICY IF EXISTS "Users can update their own invoice files" ON invoice_files;
DROP POLICY IF EXISTS "Users can delete their own invoice files" ON invoice_files;

-- Habilitar RLS en invoice_files si no está habilitado
ALTER TABLE invoice_files ENABLE ROW LEVEL SECURITY;

-- Crear políticas simples para invoice_files que permitan a usuarios autenticados
CREATE POLICY "authenticated_users_can_select_invoice_files" 
  ON invoice_files 
  FOR SELECT 
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "authenticated_users_can_insert_invoice_files" 
  ON invoice_files 
  FOR INSERT 
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "authenticated_users_can_update_invoice_files" 
  ON invoice_files 
  FOR UPDATE 
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "authenticated_users_can_delete_invoice_files" 
  ON invoice_files 
  FOR DELETE 
  USING (auth.uid() IS NOT NULL);

-- Asegurar que el bucket invoices sea público
UPDATE storage.buckets 
SET public = true 
WHERE id = 'invoices';
