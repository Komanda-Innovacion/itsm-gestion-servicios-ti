-- Configuración pública mínima de identidad organizacional de la plataforma.
CREATE TABLE IF NOT EXISTS public.platform_identity (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  nombre_organizacion text CHECK (char_length(nombre_organizacion) <= 100),
  logo_claro text,
  logo_oscuro text,
  tema_predeterminado text NOT NULL DEFAULT 'light'
    CHECK (tema_predeterminado IN ('light', 'dark')),
  frase_institucional text CHECK (char_length(frase_institucional) <= 180),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_identity (id, nombre_organizacion)
VALUES (true, 'Grupo Horizonte')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_identity ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.platform_identity TO anon, authenticated;
GRANT UPDATE ON public.platform_identity TO authenticated;

CREATE POLICY "La identidad de plataforma es de lectura pública"
  ON public.platform_identity FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Solo administradores gestionan la identidad de plataforma"
  ON public.platform_identity FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'platform-branding',
  'platform-branding',
  true,
  2097152,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Administradores pueden consultar logotipos de plataforma"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'platform-branding' AND public.is_admin());

CREATE POLICY "Administradores pueden cargar logotipos de plataforma"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'platform-branding' AND public.is_admin());

CREATE POLICY "Administradores pueden actualizar logotipos de plataforma"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'platform-branding' AND public.is_admin())
  WITH CHECK (bucket_id = 'platform-branding' AND public.is_admin());

CREATE POLICY "Administradores pueden eliminar logotipos de plataforma"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'platform-branding' AND public.is_admin());
