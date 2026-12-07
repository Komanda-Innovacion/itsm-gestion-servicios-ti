
-- Crear bucket de avatares si no existe
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  2048000, -- 2MB limit
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp']
) ON CONFLICT (id) DO NOTHING;

-- Crear bucket de facturas si no existe
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'invoices',
  'invoices',
  true,
  10485760, -- 10MB limit
  ARRAY['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel']
) ON CONFLICT (id) DO NOTHING;

-- Limpiar políticas existentes problemáticas
DROP POLICY IF EXISTS "Users can upload their own avatar files" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own avatar files" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own avatar files" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view avatar files" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload their own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Users can view avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own avatar" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own avatar" ON storage.objects;

-- Políticas para bucket de avatares
CREATE POLICY "Users can upload avatars" 
  ON storage.objects 
  FOR INSERT 
  WITH CHECK (
    bucket_id = 'avatars' AND 
    auth.uid() IS NOT NULL AND
    (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can view avatars" 
  ON storage.objects 
  FOR SELECT 
  USING (bucket_id = 'avatars');

CREATE POLICY "Users can update avatars" 
  ON storage.objects 
  FOR UPDATE 
  USING (
    bucket_id = 'avatars' AND 
    auth.uid() IS NOT NULL AND
    (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can delete avatars" 
  ON storage.objects 
  FOR DELETE 
  USING (
    bucket_id = 'avatars' AND 
    auth.uid() IS NOT NULL AND
    (storage.foldername(name))[1] = auth.uid()::text
  );

-- Políticas para bucket de facturas
CREATE POLICY "Authenticated users can upload invoices" 
  ON storage.objects 
  FOR INSERT 
  WITH CHECK (
    bucket_id = 'invoices' AND 
    auth.uid() IS NOT NULL
  );

CREATE POLICY "Authenticated users can view invoices" 
  ON storage.objects 
  FOR SELECT 
  USING (
    bucket_id = 'invoices' AND 
    auth.uid() IS NOT NULL
  );

CREATE POLICY "Authenticated users can update invoices" 
  ON storage.objects 
  FOR UPDATE 
  USING (
    bucket_id = 'invoices' AND 
    auth.uid() IS NOT NULL
  );

CREATE POLICY "Authenticated users can delete invoices" 
  ON storage.objects 
  FOR DELETE 
  USING (
    bucket_id = 'invoices' AND 
    auth.uid() IS NOT NULL
  );
