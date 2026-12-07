
-- Limpiar políticas existentes problemáticas para el bucket de facturas
DROP POLICY IF EXISTS "Authenticated users can upload invoices" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can view invoices" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update invoices" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete invoices" ON storage.objects;

-- Crear políticas más permisivas para el bucket de facturas
CREATE POLICY "Allow all authenticated users to upload invoices" 
  ON storage.objects 
  FOR INSERT 
  WITH CHECK (
    bucket_id = 'invoices' AND 
    auth.uid() IS NOT NULL
  );

CREATE POLICY "Allow all authenticated users to view invoices" 
  ON storage.objects 
  FOR SELECT 
  USING (
    bucket_id = 'invoices' AND 
    auth.uid() IS NOT NULL
  );

CREATE POLICY "Allow all authenticated users to update invoices" 
  ON storage.objects 
  FOR UPDATE 
  USING (
    bucket_id = 'invoices' AND 
    auth.uid() IS NOT NULL
  );

CREATE POLICY "Allow all authenticated users to delete invoices" 
  ON storage.objects 
  FOR DELETE 
  USING (
    bucket_id = 'invoices' AND 
    auth.uid() IS NOT NULL
  );

-- También asegurar que el bucket de facturas tenga los permisos correctos
UPDATE storage.buckets 
SET public = true 
WHERE id = 'invoices';
