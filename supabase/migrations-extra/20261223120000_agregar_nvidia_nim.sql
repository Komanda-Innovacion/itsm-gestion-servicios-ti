-- Agrega NVIDIA NIM a la configuración de proveedores IA existente.
INSERT INTO knowledge_config (clave, valor, tipo, descripcion) VALUES
  ('ia_modelo_nvidia', 'meta/llama-3.1-8b-instruct', 'texto',
    'Modelo de NVIDIA NIM para el asistente'),
  ('ia_base_url_nvidia', '', 'texto',
    'URL base de NVIDIA NIM (vacío = https://integrate.api.nvidia.com/v1)'),
  ('ia_api_key_nvidia', '', 'secreto',
    'API key de NVIDIA NIM (solo la leen las Edge Functions)'),
  ('ia_playground_modelo_nvidia', 'meta/llama-3.1-8b-instruct', 'texto',
    'Modelo de NVIDIA NIM para el AI Playground')
ON CONFLICT (clave) DO NOTHING;

CREATE OR REPLACE FUNCTION public.obtener_config_proveedores_ia()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_config JSONB;
  v_claves JSONB := '{}'::jsonb;
  v_proveedor TEXT;
  v_clave TEXT;
  v_ultimos4 TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado: se requiere rol admin u owner' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_object_agg(clave, valor), '{}'::jsonb)
    INTO v_config
    FROM knowledge_config
   WHERE tipo <> 'secreto' AND clave NOT LIKE 'ia_api_key\_%';

  FOREACH v_proveedor IN ARRAY ARRAY['openai', 'anthropic', 'openrouter', 'nvidia']
  LOOP
    v_clave := (SELECT valor FROM knowledge_config WHERE clave = 'ia_api_key_' || v_proveedor);
    v_ultimos4 := CASE
      WHEN v_clave IS NOT NULL AND length(v_clave) >= 4 THEN right(v_clave, 4)
      ELSE NULL
    END;
    v_claves := v_claves || jsonb_build_object(
      v_proveedor,
      jsonb_build_object(
        'configurada', v_clave IS NOT NULL AND length(btrim(v_clave)) > 0,
        'ultimos4', v_ultimos4
      )
    );
  END LOOP;

  RETURN jsonb_build_object('config', v_config, 'claves', v_claves);
END;
$$;

COMMENT ON FUNCTION public.obtener_config_proveedores_ia() IS
  'Configuración pública de proveedores IA + estado enmascarado de las API keys. Solo admin/owner.';
