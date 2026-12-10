-- ============================================================================
-- Corrección RLS B2B: escritura con is_admin() (roles admin/owner)
-- ============================================================================
-- Las políticas creadas en 20261210000000 usaban el email placeholder
-- 'admin@ejemplo.com', lo que bloqueaba el CRUD a los administradores reales.
-- Se reemplazan por public.is_admin() (profiles.role IN ('admin','owner')),
-- mismo patrón que el resto del Help Desk. Idempotente.
-- ============================================================================

-- policy_plans: lectura incluye inactivos para admins (pantalla de catálogo)
DROP POLICY IF EXISTS "Authenticated users can view active policy plans" ON public.policy_plans;
CREATE POLICY "Authenticated users can view active policy plans"
    ON public.policy_plans FOR SELECT
    TO authenticated
    USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS "Admins can manage policy plans" ON public.policy_plans;
CREATE POLICY "Admins can manage policy plans"
    ON public.policy_plans FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- accounts
DROP POLICY IF EXISTS "Admins can manage accounts" ON public.accounts;
CREATE POLICY "Admins can manage accounts"
    ON public.accounts FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- branches
DROP POLICY IF EXISTS "Admins can manage branches" ON public.branches;
CREATE POLICY "Admins can manage branches"
    ON public.branches FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- service_policies
DROP POLICY IF EXISTS "Admins can manage service policies" ON public.service_policies;
CREATE POLICY "Admins can manage service policies"
    ON public.service_policies FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- contacts
DROP POLICY IF EXISTS "Admins can manage contacts" ON public.contacts;
CREATE POLICY "Admins can manage contacts"
    ON public.contacts FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- contact_branches
DROP POLICY IF EXISTS "Admins can manage contact_branches" ON public.contact_branches;
CREATE POLICY "Admins can manage contact_branches"
    ON public.contact_branches FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

NOTIFY pgrst, 'reload schema';
