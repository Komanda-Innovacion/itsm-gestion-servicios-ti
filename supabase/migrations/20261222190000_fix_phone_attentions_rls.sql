-- ============================================================================
-- Corrección RLS: ticket_phone_attentions consultaba auth.users directamente
-- ============================================================================
-- Las políticas creadas en 20261210170000 hacían SELECT sobre auth.users,
-- tabla a la que el rol `authenticated` no tiene permiso (42501 / HTTP 403).
-- Al embeber `ticket_phone_attentions(*)` en la consulta de detalle de ticket,
-- PostgREST fallaba con 403 y la UI mostraba "Ticket no encontrado".
-- Se reemplazan por public.is_admin() (SECURITY DEFINER sobre public.profiles),
-- mismo patrón que el resto del Help Desk. Idempotente.
-- ============================================================================

DROP POLICY IF EXISTS "Admins can manage phone attentions" ON public.ticket_phone_attentions;
CREATE POLICY "Admins can manage phone attentions"
    ON public.ticket_phone_attentions FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Technicians can view their phone attentions" ON public.ticket_phone_attentions;
CREATE POLICY "Technicians can view their phone attentions"
    ON public.ticket_phone_attentions FOR SELECT
    TO authenticated
    USING (
        responsible_technician_id = auth.uid()
        OR receiver_technician_id = auth.uid()
        OR public.is_admin()
    );

NOTIFY pgrst, 'reload schema';
