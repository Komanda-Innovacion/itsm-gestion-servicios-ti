-- ============================================================================
-- Customer Experience Intelligence — privilegio mínimo de lectura
-- ============================================================================
-- Contexto: `intelligence-copilot` y `process-customer-interaction` leen la
-- configuración de IA desde `public.knowledge_config` con `service_role`.
-- Ambas consultas son exclusivamente:
--
--   admin.from("knowledge_config").select("clave, valor")
--
-- Columnas requeridas: `clave` y `valor`. No se requieren `id`, `tipo`,
-- `descripcion`, `created_at` ni `updated_at`; tampoco INSERT, UPDATE,
-- DELETE, TRUNCATE, REFERENCES ni TRIGGER.
--
-- Este cambio es mínimo e idempotente: concede SELECT únicamente sobre las
-- dos columnas consultadas, sin modificar RLS, políticas, datos ni secretos.
--
-- Reversión manual:
--   REVOKE SELECT (clave, valor) ON TABLE public.knowledge_config FROM service_role;
--   NOTIFY pgrst, 'reload schema';
--
-- Nota de alcance: `service_role` omite RLS por diseño (BYPASSRLS), por lo que
-- el privilegio por columna no restringe filas; sí evita exponer/leer las
-- demás columnas de la tabla. Las funciones continúan resolviendo las llaves
-- de proveedor/modelo/claves que necesiten para el ámbito `experiencia` y su
-- herencia/fallback explícitos de la configuración existente.
-- ============================================================================

GRANT SELECT (clave, valor) ON TABLE public.knowledge_config TO service_role;

NOTIFY pgrst, 'reload schema';
