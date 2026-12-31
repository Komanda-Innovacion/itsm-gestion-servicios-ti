-- ============================================================================
-- Corregir ambigüedad de `ticket_number` en create_phone_ticket
-- ============================================================================
-- La función RETURNS TABLE (... ticket_number TEXT ...) declara una variable
-- de salida llamada `ticket_number`. El `RETURNING id, ticket_number` del
-- INSERT en tickets es ambiguo entre la columna de la tabla y la variable de
-- salida:
--   column reference "ticket_number" is ambiguous
-- Se aliasa la tabla destino y se califica la columna en el RETURNING.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_phone_ticket(
    p_contact_id UUID,
    p_branch_id UUID,
    p_title TEXT,
    p_description TEXT,
    p_category_id UUID DEFAULT NULL,
    p_incident_severity TEXT DEFAULT 'medium',
    p_assigned_to UUID DEFAULT NULL,
    p_asset_id UUID DEFAULT NULL,
    p_call_date TIMESTAMPTZ DEFAULT NOW(),
    p_call_start_time TIME DEFAULT NULL,
    p_call_end_time TIME DEFAULT NULL,
    p_call_duration_minutes NUMERIC(5,2) DEFAULT NULL,
    p_receiver_technician_id UUID DEFAULT NULL,
    p_attention_type TEXT DEFAULT 'support',
    p_result TEXT DEFAULT 'requires_follow_up',
    p_diagnosis TEXT DEFAULT NULL,
    p_activities_performed TEXT DEFAULT NULL,
    p_solution_applied TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT NULL
)
RETURNS TABLE (
    ticket_id UUID,
    ticket_number TEXT,
    attention_id UUID,
    status TEXT,
    calculated_priority TEXT,
    channel TEXT
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_actor_nombre TEXT;
    v_created_ticket_id UUID;
    v_ticket_number TEXT;
    v_calculated_priority TEXT;
    v_sla_due_at TIMESTAMPTZ;
    v_policy_tier TEXT;
    v_requires_admin_clearance BOOLEAN := FALSE;
    v_created_attention_id UUID;
    v_description TEXT;
BEGIN
    v_description := COALESCE(NULLIF(btrim(p_description), ''), 'Sin descripción');

    SELECT COALESCE(p.full_name, p.username, 'Sistema')
    INTO v_actor_nombre
    FROM public.profiles p
    WHERE p.id = v_user_id;

    v_actor_nombre := COALESCE(v_actor_nombre, 'Sistema');

    SELECT ctp.calculated_priority,
           ctp.sla_due_at,
           ctp.policy_tier,
           ctp.requires_admin_clearance
    INTO v_calculated_priority,
         v_sla_due_at,
         v_policy_tier,
         v_requires_admin_clearance
    FROM public.calculate_ticket_priority(
        p_branch_id,
        COALESCE(p_incident_severity, 'medium')
    ) ctp;

    v_requires_admin_clearance := COALESCE(v_requires_admin_clearance, FALSE);

    INSERT INTO public.tickets AS t (
        contact_id,
        branch_id,
        title,
        description,
        category_id,
        incident_severity,
        assigned_to,
        asset_id,
        priority,
        status,
        channel,
        created_by,
        calculated_priority,
        sla_due_at,
        policy_tier_snapshot,
        requires_admin_clearance
    ) VALUES (
        p_contact_id,
        p_branch_id,
        p_title,
        v_description,
        p_category_id,
        COALESCE(p_incident_severity, 'medium'),
        p_assigned_to,
        p_asset_id,
        'media',
        'nuevo',
        'phone',
        v_user_id,
        v_calculated_priority,
        v_sla_due_at,
        v_policy_tier,
        v_requires_admin_clearance
    )
    RETURNING t.id, t.ticket_number INTO v_created_ticket_id, v_ticket_number;

    INSERT INTO public.ticket_phone_attentions (
        ticket_id,
        call_date,
        call_start_time,
        call_end_time,
        call_duration_minutes,
        receiver_technician_id,
        responsible_technician_id,
        attention_type,
        result,
        diagnosis,
        activities_performed,
        solution_applied,
        notes
    ) VALUES (
        v_created_ticket_id,
        COALESCE(p_call_date, NOW()),
        p_call_start_time,
        p_call_end_time,
        p_call_duration_minutes,
        p_receiver_technician_id,
        p_assigned_to,
        COALESCE(p_attention_type, 'support'),
        COALESCE(p_result, 'requires_follow_up'),
        p_diagnosis,
        p_activities_performed,
        p_solution_applied,
        p_notes
    )
    RETURNING id INTO v_created_attention_id;

    INSERT INTO public.ticket_history (
        ticket_id,
        user_id,
        actor_nombre,
        actor_tipo,
        accion,
        detalle,
        metadata
    ) VALUES (
        v_created_ticket_id,
        v_user_id,
        v_actor_nombre,
        'usuario',
        'creado',
        'Ticket creado desde atención telefónica',
        jsonb_build_object(
            'canal', 'phone',
            'ticket_number', v_ticket_number,
            'result', COALESCE(p_result, 'requires_follow_up'),
            'attention_type', COALESCE(p_attention_type, 'support')
        )
    );

    INSERT INTO public.ticket_history (
        ticket_id,
        user_id,
        actor_nombre,
        actor_tipo,
        accion,
        detalle,
        metadata
    ) VALUES (
        v_created_ticket_id,
        v_user_id,
        v_actor_nombre,
        'usuario',
        'atencion_telefonica',
        format('Atención telefónica: %s', COALESCE(p_result, 'requires_follow_up')),
        jsonb_build_object(
            'call_date', to_char(COALESCE(p_call_date, NOW()), 'YYYY-MM-DD HH24:Mi'),
            'result', COALESCE(p_result, 'requires_follow_up'),
            'attention_type', COALESCE(p_attention_type, 'support'),
            'duration_minutes', p_call_duration_minutes
        )
    );

    RETURN QUERY
    SELECT
        v_created_ticket_id,
        v_ticket_number,
        v_created_attention_id,
        'nuevo'::TEXT,
        v_calculated_priority,
        'phone'::TEXT;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_phone_ticket(
    UUID, UUID, TEXT, TEXT, UUID, TEXT, UUID, UUID, TIMESTAMPTZ,
    TIME, TIME, NUMERIC, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
) TO authenticated, anon;

NOTIFY pgrst, 'reload schema';

-- ============================================================================
-- FIN DE MIGRACIÓN
-- ============================================================================
