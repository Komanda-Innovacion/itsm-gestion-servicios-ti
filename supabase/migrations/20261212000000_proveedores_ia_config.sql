-- ============================================================
-- MIGRACIÓN: Proveedores de IA configurables desde la UI
--   (OpenAI, Anthropic y OpenRouter)
-- ============================================================
-- Qué hace:
--   * Siembra en `knowledge_config` las claves de proveedor/modelo/
--     URL base por ámbito ("asistente" y "playground"), el proveedor
--     de embeddings y las API keys por proveedor (tipo 'secreto').
--   * Endurece la RLS de SELECT: los técnicos ya NO pueden leer las
--     filas con API keys (antes veían toda la configuración).
--   * Crea la RPC `obtener_config_proveedores_ia()` (SECURITY DEFINER
--     con verificación interna `is_admin()`): devuelve la configuración
--     pública y, de las claves, solo si están configuradas y sus
--     últimos 4 caracteres. La UI nunca vuelve a descargar una clave.
--
-- Las Edge Functions leen las claves con `service_role` (omite RLS)
-- desde esta misma tabla; si una clave está vacía, el módulo compartido
-- `_shared/ai-proveedores.ts` cae a la variable de entorno del servidor
-- (OPENAI_API_KEY / ANTHROPIC_API_KEY / OPENROUTER_API_KEY).
--
-- Compatibilidad: `ia_proveedor_activo` nace en 'openrouter' y
-- `ia_modelo_openrouter` vacío cae al legacy `modelo_openrouter`, así
-- que nada cambia hasta que un admin guarde otra cosa en Configuración.
--
-- Rollback: borrar las filas `ia_*` de knowledge_config, restaurar la
-- policy SELECT original ("Admins y tecnicos pueden ver configuracion"
-- USING (is_technician_or_admin())) y DROP FUNCTION
-- obtener_config_proveedores_ia().
-- ============================================================

INSERT INTO knowledge_config (clave, valor, tipo, descripcion) VALUES
  -- Proveedor activo del asistente (interno y portal comparten la config de chat)
  ('ia_proveedor_activo', 'openrouter', 'texto', 'Proveedor de IA del asistente: openai, anthropic u openrouter'),
  ('ia_modelo_openai', 'gpt-4o-mini', 'texto', 'Modelo de OpenAI para el asistente'),
  ('ia_modelo_anthropic', 'claude-sonnet-4-6', 'texto', 'Modelo de Anthropic (Claude) para el asistente'),
  ('ia_modelo_openrouter', '', 'texto', 'Modelo de OpenRouter para el asistente (vacío = legacy modelo_openrouter)'),
  ('ia_base_url_openai', '', 'texto', 'URL base de OpenAI (vacío = https://api.openai.com/v1)'),
  ('ia_base_url_anthropic', '', 'texto', 'URL base de Anthropic (vacío = https://api.anthropic.com/v1)'),
  ('ia_base_url_openrouter', '', 'texto', 'URL base de OpenRouter (vacío = https://openrouter.ai/api/v1)'),
  ('ia_api_key_openai', '', 'secreto', 'API key de OpenAI (solo la leen las Edge Functions)'),
  ('ia_api_key_anthropic', '', 'secreto', 'API key de Anthropic (solo la leen las Edge Functions)'),
  ('ia_api_key_openrouter', '', 'secreto', 'API key de OpenRouter (solo la leen las Edge Functions)'),
  -- AI Playground (owner): proveedor/modelo independientes del asistente
  ('ia_playground_proveedor', 'openrouter', 'texto', 'Proveedor de IA del AI Playground: openai, anthropic u openrouter'),
  ('ia_playground_modelo_openai', 'gpt-4o-mini', 'texto', 'Modelo de OpenAI para el AI Playground'),
  ('ia_playground_modelo_anthropic', 'claude-sonnet-4-6', 'texto', 'Modelo de Anthropic (Claude) para el AI Playground'),
  ('ia_playground_modelo_openrouter', '', 'texto', 'Modelo de OpenRouter para el AI Playground (vacío = legacy playground_modelo_openrouter)'),
  ('ia_playground_temperatura', '0.2', 'numero', 'Temperatura del AI Playground (0-2)'),
  ('ia_playground_max_tokens', '2048', 'numero', 'Máximo de tokens por respuesta del AI Playground'),
  -- Embeddings: Anthropic no ofrece embeddings; solo OpenAI directo u OpenRouter
  ('ia_embedding_proveedor', 'openrouter', 'texto', 'Proveedor de embeddings: openai u openrouter')
ON CONFLICT (clave) DO NOTHING;

-- ── RLS: las claves ('secreto' / ia_api_key_*) solo las lee un admin ──
DROP POLICY IF EXISTS "Admins y tecnicos pueden ver configuracion" ON knowledge_config;
DROP POLICY IF EXISTS "Configuracion visible segun rol y secreto" ON knowledge_config;
CREATE POLICY "Configuracion visible segun rol y secreto"
  ON knowledge_config FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR (
      public.is_technician_or_admin()
      AND tipo <> 'secreto'
      AND clave NOT LIKE 'ia_api_key\_%'
    )
  );

-- La gestión completa (INSERT/UPDATE/DELETE) sigue siendo solo de
-- admin/owner: se recrea para que el script sea idempotente completo.
DROP POLICY IF EXISTS "Solo admin puede gestionar configuracion" ON knowledge_config;
CREATE POLICY "Solo admin puede gestionar configuracion"
  ON knowledge_config FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ── RPC de lectura segura para la UI ────────────────────────────────
-- SECURITY DEFINER porque debe leer las filas secretas para reportar
-- solo metadatos (configurada sí/no + últimos 4). La guarda interna
-- `is_admin()` usa auth.uid() + profiles, así que anónimos o técnicos
-- no obtienen nada aunque invoquen la función.
CREATE OR REPLACE FUNCTION public.obtener_config_proveedores_ia()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_config JSONB;
  v_claves JSONB;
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
   WHERE tipo <> 'secreto'
     AND clave NOT LIKE 'ia_api_key\_%';

  v_claves := '{}'::jsonb;
  FOREACH v_proveedor IN ARRAY ARRAY['openai', 'anthropic', 'openrouter']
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
  'Configuración pública de proveedores IA + estado enmascarado de las API keys. Solo admin/owner; nunca devuelve el valor completo de una clave.';

REVOKE ALL ON FUNCTION public.obtener_config_proveedores_ia() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtener_config_proveedores_ia() TO authenticated;
