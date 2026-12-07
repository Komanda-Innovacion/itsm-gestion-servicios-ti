-- Create a bucket for newsletter images
INSERT INTO storage.buckets (id, name, public)
VALUES ('newsletter-images', 'newsletter-images', true)
ON CONFLICT (id) DO NOTHING;

-- Allow authenticated users to upload images
CREATE POLICY "Authenticated users can upload newsletter images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'newsletter-images');

-- Allow public read access to newsletter images
CREATE POLICY "Public can view newsletter images"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'newsletter-images');

-- Allow authenticated users to delete their uploaded images
CREATE POLICY "Authenticated users can delete newsletter images"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'newsletter-images');