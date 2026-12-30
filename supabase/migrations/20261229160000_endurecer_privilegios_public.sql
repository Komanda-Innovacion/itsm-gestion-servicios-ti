-- ============================================================================
-- Endurecimiento de privilegios en esquema public + trigger de Auth
--
-- Corrige el efecto de 20261209153052_reparar_categorias_y_permisos_helpdesk:
-- esa migración concedió ALL ON ALL TABLES/SEQUENCES IN SCHEMA public a anon.
-- Con RLS los datos quedaban filtrados, pero un rol anónimo no debe tener
-- privilegios de tabla por defecto sobre el esquema público.
--
-- Además reafirma el trigger de creación de perfiles (handle_new_user), que
-- dependía del bootstrap original.
--
-- Idempotente: puede reaplicarse sin efectos secundarios.
-- ============================================================================

-- 1) Quitar privilegios directos de anon sobre tablas y secuencias de public
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

-- 2) Evitar que futuras tablas vuelvan a heredar privilegios para anon
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;

-- 3) Mantener acceso de esquema para los roles de la API
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- 4) Única tabla con lectura pública explícita (branding/identidad de plataforma)
GRANT SELECT ON TABLE public.platform_identity TO anon;

-- 5) Trigger de creación de perfiles desde auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
