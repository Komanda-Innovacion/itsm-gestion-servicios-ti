
-- Eliminar políticas actuales que pueden estar causando problemas
DROP POLICY IF EXISTS "authenticated_users_can_select_invoice_files" ON invoice_files;
DROP POLICY IF EXISTS "authenticated_users_can_insert_invoice_files" ON invoice_files;
DROP POLICY IF EXISTS "authenticated_users_can_update_invoice_files" ON invoice_files;
DROP POLICY IF EXISTS "authenticated_users_can_delete_invoice_files" ON invoice_files;

-- Crear políticas más simples que solo verifiquen autenticación básica
CREATE POLICY "allow_authenticated_select_invoice_files" 
  ON invoice_files 
  FOR SELECT 
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "allow_authenticated_insert_invoice_files" 
  ON invoice_files 
  FOR INSERT 
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "allow_authenticated_update_invoice_files" 
  ON invoice_files 
  FOR UPDATE 
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "allow_authenticated_delete_invoice_files" 
  ON invoice_files 
  FOR DELETE 
  USING (auth.uid() IS NOT NULL);

-- Verificar que no hay políticas conflictivas en storage.objects
DROP POLICY IF EXISTS "invoices_upload_policy" ON storage.objects;
DROP POLICY IF EXISTS "invoices_select_policy" ON storage.objects;
DROP POLICY IF EXISTS "invoices_update_policy" ON storage.objects;
DROP POLICY IF EXISTS "invoices_delete_policy" ON storage.objects;

-- Recrear políticas de storage más simples
CREATE POLICY "simple_invoices_insert" 
  ON storage.objects 
  FOR INSERT 
  WITH CHECK (bucket_id = 'invoices' AND auth.uid() IS NOT NULL);

CREATE POLICY "simple_invoices_select" 
  ON storage.objects 
  FOR SELECT 
  USING (bucket_id = 'invoices' AND auth.uid() IS NOT NULL);

CREATE POLICY "simple_invoices_update" 
  ON storage.objects 
  FOR UPDATE 
  USING (bucket_id = 'invoices' AND auth.uid() IS NOT NULL);

CREATE POLICY "simple_invoices_delete" 
  ON storage.objects 
  FOR DELETE 
  USING (bucket_id = 'invoices' AND auth.uid() IS NOT NULL);
