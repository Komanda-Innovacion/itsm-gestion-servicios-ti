-- ============================================================================
-- Komanda Intelligence Dashboard — Captura de experiencia en llamadas
-- ============================================================================
--
-- PROBLEMA
--   La RPC `create_phone_ticket` (botón "Registrar llamada") insertaba el
--   ticket con `channel = 'phone'` pero sin declaración explícita de
--   interacción. `clasificar_descripcion_ticket` solo honraba declaraciones
--   explícitas en tickets `manual` y, para el resto creados por staff,
--   devolvía `unknown`. El trigger de captura registraba la descripción como
--   `speaker_role = 'unknown'` con `processing_status = 'skipped'`, por lo que
--   nunca se analizaba la voz del cliente y la evolución quedaba indeterminada.
--
-- CAMBIOS
--   1. `clasificar_descripcion_ticket` honra la declaración explícita de
--      interacción también en tickets con `channel = 'phone'` (creados por la
--      RPC de atención telefónica), manteniendo la exigencia de staff y la
--      regla de no inferir voz del cliente sin declaración.
--   2. `create_phone_ticket` declara la descripción de la llamada como
--      comunicación del cliente por canal `phone`
--      (`interaction_channel = 'phone'`, `interaction_role = 'customer'`).
--   3. Reparación puntual: los tickets telefónicos existentes sin declaración
--      (p. ej. TCK-000042) se actualizan; el trigger de UPDATE reclasifica su
--      descripción de `unknown` a `customer` y la encola para análisis.
--   4. Se eleva el presupuesto por defecto de tokens de salida de experiencia
--      de 1200 a 2048: las respuestas JSON observadas llegaban a 1195 tokens.
--
-- NO TOCA: RLS, políticas, grants de tablas, colas de otros canales,
-- configuraciones ajenas a experiencia ni cron/vault.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Clasificación de descripción: captura explícita también para phone
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.clasificar_descripcion_ticket(p_ticket public.tickets)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_rol text;
  v_autor_email text;
  v_match boolean := false;
BEGIN
  -- Correo entrante real: el contenido es del remitente externo.
  IF p_ticket.channel::text = 'email'
     AND NULLIF(btrim(COALESCE(p_ticket.sender_email, '')), '') IS NOT NULL THEN
    RETURN 'customer';
  END IF;

  -- Captura explícita (ticket manual o llamada registrada): solo personal
  -- interno (admin/owner/tecnico) puede declarar la descripción como voz del
  -- cliente, comunicación del agente o nota interna. Sin campos explícitos
  -- (ambos NULL) se conserva la regla previa de identidad para tickets
  -- creados por clientes `read_only` del Portal.
  IF p_ticket.channel::text IN ('manual', 'phone') THEN
    IF p_ticket.interaction_role IS NOT NULL
       OR p_ticket.interaction_channel IS NOT NULL THEN
      IF p_ticket.created_by IS NOT NULL THEN
        SELECT p.role::text INTO v_rol
        FROM public.profiles p
        WHERE p.id = p_ticket.created_by;
      END IF;

      IF v_rol IN ('admin', 'owner', 'tecnico') THEN
        IF p_ticket.interaction_role = 'internal' THEN
          RETURN 'internal';
        END IF;
        IF p_ticket.interaction_role IN ('customer', 'agent')
           AND p_ticket.interaction_channel IN ('email', 'phone', 'manual', 'in_person', 'whatsapp') THEN
          RETURN p_ticket.interaction_role;
        END IF;
      END IF;

      -- Declaración incompleta o hecha por un usuario no staff: no se
      -- interpreta como voz del cliente ni se infiere por contenido.
      RETURN 'unknown';
    END IF;

    -- Ambos campos NULL: continúa al bloque común de identidad read_only.
  END IF;

  -- Ticket creado por un usuario: staff = borrador/no es voz auténtica del
  -- cliente. `read_only` solo es cliente si su identidad coincide con el
  -- cliente del ticket o con su remitente.
  IF p_ticket.created_by IS NOT NULL THEN
    SELECT p.role::text INTO v_rol FROM public.profiles p WHERE p.id = p_ticket.created_by;
    IF v_rol = 'read_only' THEN
      SELECT lower(btrim(COALESCE(
        (SELECT u.email FROM auth.users u WHERE u.id = p_ticket.created_by),
        CASE WHEN p_ticket.created_by = auth.uid() THEN auth.jwt() ->> 'email' ELSE NULL END,
        (SELECT p.username FROM public.profiles p
          WHERE p.id = p_ticket.created_by AND position('@' in COALESCE(p.username, '')) > 1)
      ))) INTO v_autor_email;

      IF v_autor_email IS NOT NULL AND v_autor_email <> '' THEN
        SELECT (
          EXISTS (
            SELECT 1 FROM public.helpdesk_clients hc
            WHERE hc.id = p_ticket.client_id
              AND lower(btrim(COALESCE(hc.email, ''))) = v_autor_email
          )
          OR lower(btrim(COALESCE(p_ticket.sender_email, ''))) = v_autor_email
        ) INTO v_match;
      END IF;

      IF v_match THEN
        RETURN 'customer';
      END IF;
    END IF;
    RETURN 'unknown';
  END IF;

  RETURN 'unknown';
END;
$$;

REVOKE ALL ON FUNCTION public.clasificar_descripcion_ticket(public.tickets)
  FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. RPC de llamada: declarar la descripción como voz del cliente
-- ----------------------------------------------------------------------------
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
        interaction_channel,
        interaction_role,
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
        'phone',
        'customer',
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

-- ----------------------------------------------------------------------------
-- 3. Reparación puntual de tickets telefónicos existentes sin declaración
-- ----------------------------------------------------------------------------
-- El trigger trg_tickets_interaccion_inicial_upd detecta el cambio de
-- interaction_channel/interaction_role y reclasifica la interacción de
-- descripción como `customer`, encolando el análisis correspondiente.
UPDATE public.tickets
SET interaction_channel = 'phone',
    interaction_role = 'customer'
WHERE channel = 'phone'
  AND interaction_channel IS NULL
  AND interaction_role IS NULL;

-- ----------------------------------------------------------------------------
-- 4. Presupuesto de salida de experiencia
-- ----------------------------------------------------------------------------
UPDATE public.knowledge_config
SET valor = '2048',
    updated_at = now()
WHERE clave = 'ia_experiencia_max_tokens'
  AND valor = '1200';

NOTIFY pgrst, 'reload schema';
