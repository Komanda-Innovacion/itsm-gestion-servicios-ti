-- Migration: extender las políticas RLS de la bóveda al rol 'owner'.
--
-- Qué hace: reescribe las 5 políticas de las tablas de bóveda
-- (password_vaults, vault_key_envelopes, vault_invites, vault_items,
-- vault_item_versions) para permitir admin u owner en lugar de solo admin.
--
-- Por qué: el modelo de autorización de la app define
-- isAdmin = role 'admin' OR role 'owner' (src/contexts/AuthContext.tsx) y la
-- ruta del módulo bóveda se protege con ese isAdmin. Las políticas originales
-- (20261012000000) solo aceptaban 'admin'; el rol 'owner' se introdujo después
-- (20261028000000) y nunca se extendió a la bóveda. En un proyecto donde el
-- único usuario privilegiado es 'owner', el módulo no podía leer ni crear la
-- bóveda (RLS bloqueaba todo).
--
-- Se usan las funciones SECURITY DEFINER is_admin_user/is_owner_user
-- (patrón anti-recursión RLS establecido en 20261028000000).
--
-- Cómo revertir:
--   DROP POLICY vault_admin_all ON password_vaults;              -- y recrear con solo 'admin'
--   DROP POLICY vault_envelopes_admin_all ON vault_key_envelopes;
--   DROP POLICY vault_invites_admin_all ON vault_invites;
--   DROP POLICY vault_items_admin_all ON vault_items;
--   DROP POLICY vault_versions_admin_all ON vault_item_versions;
--   (restaurar las versiones originales de 20261012000000_password_vault.sql)
--
-- Aplicada en remoto vía MCP apply_migration el 2026-12-19 (versión 20261219192259).

DROP POLICY IF EXISTS vault_admin_all ON password_vaults;
CREATE POLICY vault_admin_all ON password_vaults
    FOR ALL
    USING (public.is_admin_user(auth.uid()) OR public.is_owner_user(auth.uid()))
    WITH CHECK (public.is_admin_user(auth.uid()) OR public.is_owner_user(auth.uid()));

DROP POLICY IF EXISTS vault_envelopes_admin_all ON vault_key_envelopes;
CREATE POLICY vault_envelopes_admin_all ON vault_key_envelopes
    FOR ALL
    USING (public.is_admin_user(auth.uid()) OR public.is_owner_user(auth.uid()))
    WITH CHECK (public.is_admin_user(auth.uid()) OR public.is_owner_user(auth.uid()));

DROP POLICY IF EXISTS vault_invites_admin_all ON vault_invites;
CREATE POLICY vault_invites_admin_all ON vault_invites
    FOR ALL
    USING (public.is_admin_user(auth.uid()) OR public.is_owner_user(auth.uid()))
    WITH CHECK (public.is_admin_user(auth.uid()) OR public.is_owner_user(auth.uid()));

DROP POLICY IF EXISTS vault_items_admin_all ON vault_items;
CREATE POLICY vault_items_admin_all ON vault_items
    FOR ALL
    USING (public.is_admin_user(auth.uid()) OR public.is_owner_user(auth.uid()))
    WITH CHECK (public.is_admin_user(auth.uid()) OR public.is_owner_user(auth.uid()));

DROP POLICY IF EXISTS vault_versions_admin_all ON vault_item_versions;
CREATE POLICY vault_versions_admin_all ON vault_item_versions
    FOR ALL
    USING (public.is_admin_user(auth.uid()) OR public.is_owner_user(auth.uid()))
    WITH CHECK (public.is_admin_user(auth.uid()) OR public.is_owner_user(auth.uid()));
