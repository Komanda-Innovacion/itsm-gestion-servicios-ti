-- ============================================================================
-- Portal de Soporte: alcance por rol de contacto (B2B)
-- ============================================================================
-- Reglas de visibilidad para el contacto/cliente autenticado:
--   · operator / billing_approver:
--       solo tickets propios (contact_id, created_by, client_id legacy o
--       sender_email) y dentro de su(s) sucursal(es) asignada(s).
--   · manager:
--       todos los tickets de su(s) sucursal(es) asignada(s).
--   · corporate:
--       todos los tickets de su cuenta en todas las sucursales.
--   · staff interno (admin / owner / tecnico / auditor):
--       conserva acceso total para vista previa y soporte.
--
-- La identidad se resuelve por el correo del JWT contra `contacts`
-- (contacto B2B). Si no existe contacto, se mantiene compatibilidad con
-- `helpdesk_clients` (clientes legacy) como operador de su sucursal.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Helpers de identidad y sucursales del contacto autenticado
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.portal_current_contact_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id
  FROM public.contacts c
  WHERE c.is_active = TRUE
    AND NULLIF(trim(COALESCE(c.email, '')), '') IS NOT NULL
    AND NULLIF(trim(COALESCE(auth.jwt() ->> 'email', '')), '') IS NOT NULL
    AND lower(trim(c.email)) = lower(trim(auth.jwt() ->> 'email'))
  ORDER BY c.updated_at DESC NULLS LAST, c.created_at DESC NULLS LAST
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.portal_current_contact_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.portal_current_contact_id() TO authenticated;

-- Sucursales asignadas al contacto actual. Considera:
--   1. contact_branches explícitas
--   2. todas las sucursales de su cuenta si all_branches_access = true
--   3. compatibilidad legacy: business_unit_id de helpdesk_clients cuando no
--      hay asignaciones explícitas.
CREATE OR REPLACE FUNCTION public.portal_current_branch_ids()
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH me AS (
    SELECT
      c.id,
      c.account_id,
      c.all_branches_access,
      NULLIF(trim(c.email), '') AS email
    FROM public.contacts c
    WHERE c.id = public.portal_current_contact_id()
  ),
  explicit_branches AS (
    SELECT cb.branch_id
    FROM public.contact_branches cb
    JOIN me ON me.id = cb.contact_id
  ),
  account_branches AS (
    SELECT b.id AS branch_id
    FROM public.branches b
    JOIN me ON me.account_id = b.account_id
    WHERE me.all_branches_access = TRUE
  ),
  legacy_branch AS (
    SELECT hc.business_unit_id AS branch_id
    FROM public.helpdesk_clients hc
    JOIN me ON lower(trim(hc.email)) = lower(me.email)
    JOIN public.branches b
      ON b.id = hc.business_unit_id
     AND b.account_id = me.account_id
    WHERE NOT EXISTS (SELECT 1 FROM explicit_branches)
  ),
  all_ids AS (
    SELECT branch_id FROM explicit_branches
    UNION
    SELECT branch_id FROM account_branches
    UNION
    SELECT branch_id FROM legacy_branch
  )
  SELECT COALESCE(array_agg(DISTINCT branch_id), ARRAY[]::uuid[])
  FROM all_ids
  WHERE branch_id IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.portal_current_branch_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.portal_current_branch_ids() TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Visibilidad de tickets por rol (usada por RLS de tickets, comentarios,
--    adjuntos y storage)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.portal_can_view_ticket(p_ticket_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    (SELECT public.portal_is_support_staff())
    OR EXISTS (
      SELECT 1
      FROM public.tickets t
      LEFT JOIN public.contacts c
        ON c.id = (SELECT public.portal_current_contact_id())
      WHERE t.id = p_ticket_id
        AND (
          CASE
            WHEN c.id IS NOT NULL AND c.role = 'corporate' THEN
              -- Toda la cuenta: por sucursal, por contacto o por cliente legacy
              t.branch_id IN (
                SELECT b.id
                FROM public.branches b
                WHERE b.account_id = c.account_id
              )
              OR t.contact_id IN (
                SELECT c2.id
                FROM public.contacts c2
                WHERE c2.account_id = c.account_id
              )
              OR t.client_id IN (
                SELECT hc.id
                FROM public.helpdesk_clients hc
                JOIN public.branches b ON b.id = hc.business_unit_id
                WHERE b.account_id = c.account_id
              )

            WHEN c.id IS NOT NULL AND c.role = 'manager' THEN
              -- Todas las solicitudes de sus sucursales asignadas
              t.branch_id = ANY(public.portal_current_branch_ids())
              OR (
                t.branch_id IS NULL
                AND (
                  t.contact_id = c.id
                  OR (
                    NULLIF(trim(COALESCE(t.sender_email, '')), '') IS NOT NULL
                    AND lower(trim(t.sender_email)) = lower(trim(COALESCE(c.email, '')))
                  )
                )
              )

            WHEN c.id IS NOT NULL THEN
              -- operator / billing_approver: solo lo creado por él mismo,
              -- dentro de su sucursal asignada.
              (
                t.contact_id = c.id
                OR t.created_by = (SELECT auth.uid())
                OR t.client_id = (SELECT public.portal_client_id())
                OR (
                  NULLIF(trim(COALESCE(t.sender_email, '')), '') IS NOT NULL
                  AND lower(trim(t.sender_email)) = lower(trim(COALESCE(c.email, '')))
                )
              )
              AND (
                t.branch_id IS NULL
                OR t.branch_id = ANY(public.portal_current_branch_ids())
              )

            ELSE
              -- Cliente legacy sin contacto B2B (compatibilidad)
              (t.client_id IS NOT NULL AND t.client_id = (SELECT public.portal_client_id()))
              OR (
                NULLIF(trim(COALESCE(t.sender_email, '')), '') IS NOT NULL
                AND lower(trim(t.sender_email)) = lower(
                  trim(COALESCE((SELECT auth.jwt() ->> 'email'), ''))
                )
              )
          END
        )
    )
  ), false);
$$;

REVOKE ALL ON FUNCTION public.portal_can_view_ticket(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.portal_can_view_ticket(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Políticas RLS de tickets alineadas al alcance por rol
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Portal: staff ve todo, clientes solo sus tickets" ON public.tickets;
DROP POLICY IF EXISTS "Portal: staff ve todo, clientes por rol y sucursal" ON public.tickets;

CREATE POLICY "Portal: staff ve todo, clientes por rol y sucursal"
  ON public.tickets FOR SELECT
  TO authenticated
  USING ((SELECT public.portal_can_view_ticket(id)));

-- Reapertura por cliente/contacto con alcance al ticket (≤30 días lo valida
-- el servicio al comentar; la política solo permite el cambio de estado).
DROP POLICY IF EXISTS "Portal: cliente reabre su ticket cerrado" ON public.tickets;

CREATE POLICY "Portal: cliente reabre su ticket cerrado"
  ON public.tickets FOR UPDATE
  TO authenticated
  USING (
    (SELECT public.portal_can_view_ticket(id))
    AND status = 'cerrado'
  )
  WITH CHECK (
    (SELECT public.portal_can_view_ticket(id))
    AND status IN ('cerrado', 'abierto')
  );

-- Nota: las políticas de ticket_comments, ticket_attachments y storage.objects
-- ya delegan en portal_can_view_ticket(), por lo que heredan el nuevo alcance
-- sin cambios adicionales.
