-- ============================================================================
-- Corrige error 42804 en get_contact_accessible_branches:
-- "structure of query does not match function result type"
-- sp.status es del enum policy_status pero la función declara policy_status TEXT.
-- Se castea a TEXT para coincidir con el tipo declarado.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_contact_accessible_branches(p_contact_id UUID)
RETURNS TABLE (
    branch_id UUID,
    branch_name TEXT,
    account_id UUID,
    account_name TEXT,
    policy_tier TEXT,
    policy_name TEXT,
    policy_color_hex TEXT,
    policy_icon_name TEXT,
    policy_priority_weight INT,
    policy_sla_response_minutes INT,
    policy_status TEXT,
    is_expired BOOLEAN,
    account_is_delinquent BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN QUERY
    SELECT
        b.id,
        b.name,
        b.account_id,
        a.commercial_name,
        pp.code,
        pp.name,
        pp.color_hex,
        pp.icon_name,
        pp.priority_weight,
        pp.sla_response_minutes,
        sp.status::text,
        (sp.end_date IS NOT NULL AND sp.end_date < CURRENT_DATE),
        (a.financial_status = 'delinquent')
    FROM public.branches b
    JOIN public.accounts a ON a.id = b.account_id
    LEFT JOIN public.service_policies sp ON sp.branch_id = b.id AND sp.status = 'active'
    LEFT JOIN public.policy_plans pp ON pp.id = sp.policy_plan_id AND pp.is_active = TRUE
    WHERE b.operational_status = 'production'
      AND (
          -- Contacto tiene acceso a todas las sucursales de la cuenta
          EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = p_contact_id AND c.all_branches_access = TRUE AND c.account_id = b.account_id)
          OR
          -- O acceso explícito via tabla pivote
          EXISTS (SELECT 1 FROM public.contact_branches cb WHERE cb.contact_id = p_contact_id AND cb.branch_id = b.id)
      )
    ORDER BY a.commercial_name, b.name;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_contact_accessible_branches(UUID) TO authenticated, anon;

NOTIFY pgrst, 'reload schema';
