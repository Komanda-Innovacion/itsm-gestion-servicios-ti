-- ============================================================================
-- Tickets: vinculación automática B2B y cálculo de prioridad/SLA
--
-- Corrige dos brechas observadas con el ticket TCK-000015 (recibido por IMAP):
--   1. El ticket entró sin contacto/cliente porque el remitente aún no estaba
--      registrado. Al registrarlo después (contacts o helpdesk_clients), el
--      ticket seguía mostrando "No registrado" porque no se enlazaba por
--      sender_email.
--   2. La creación por IMAP (`process_imap_message`) no resolvía el contexto
--      B2B (contacto → sucursal accesible → póliza activa) ni calculaba
--      prioridad/SLA, a diferencia de `receive-ticket-email`. Además, al
--      cambiar el contacto, la sucursal o la póliza de un ticket existente no
--      se recalculaba su prioridad calculada.
--
-- Alcance:
--   · `resolve_contact_ticket_context`: resuelve sucursal y contexto B2B de
--     un contacto (reutiliza `get_contact_accessible_branches` y
--     `calculate_ticket_priority`).
--   · `process_imap_message`: crea tickets con contact_id, branch_id,
--     calculated_priority, sla_due_at, requires_admin_clearance,
--     policy_tier_snapshot e incident_severity.
--   · Triggers de sincronización: al registrar/actualizar un contacto o
--     cliente, al asignar sucursales a un contacto y al cambiar una póliza o
--     la operatividad de una sucursal se vinculan tickets huérfanos y se
--     recalcula prioridad/SLA.
--   · Backfill idempotente para tickets ya existentes (incluye TCK-000015).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0) calculate_ticket_priority: corregir uso de campos inexistentes en RECORD
--
-- La definición previa intentaba asignar `v_policy.account_is_delinquent` y
-- `v_policy.policy_is_expired`, campos que no estaban en el SELECT ... INTO,
-- por lo que cualquier cálculo fallaba con "record has no field...". Se
-- reescribe con variables escalares y se conserva la misma firma y contrato.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calculate_ticket_priority(
  p_branch_id UUID,
  p_incident_severity TEXT DEFAULT 'medium'
)
RETURNS TABLE (
  calculated_priority TEXT,
  priority_weight INT,
  sla_due_at TIMESTAMPTZ,
  requires_admin_clearance BOOLEAN,
  policy_tier TEXT,
  policy_name TEXT,
  policy_color_hex TEXT,
  policy_icon_name TEXT,
  account_is_delinquent BOOLEAN,
  policy_is_expired BOOLEAN,
  branch_name TEXT,
  account_name TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_branch_name TEXT;
  v_account_name TEXT;
  v_financial_status public.account_financial_status;
  v_plan_code TEXT;
  v_plan_name TEXT;
  v_priority_weight INT;
  v_sla_minutes INT;
  v_color_hex TEXT;
  v_icon_name TEXT;
  v_end_date DATE;
  v_severity_weight INT;
  v_final_weight INT;
  v_priority TEXT;
  v_sla_due_at TIMESTAMPTZ;
  v_requires_admin BOOLEAN := FALSE;
  v_account_is_delinquent BOOLEAN := FALSE;
  v_policy_is_expired BOOLEAN := FALSE;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  SELECT b.name, a.commercial_name, a.financial_status,
         pp.code, pp.name, pp.priority_weight, pp.sla_response_minutes,
         pp.color_hex, pp.icon_name, sp.end_date
  INTO v_branch_name, v_account_name, v_financial_status,
       v_plan_code, v_plan_name, v_priority_weight, v_sla_minutes,
       v_color_hex, v_icon_name, v_end_date
  FROM public.service_policies sp
  JOIN public.branches b ON b.id = sp.branch_id
  JOIN public.accounts a ON a.id = b.account_id
  JOIN public.policy_plans pp ON pp.id = sp.policy_plan_id
  WHERE sp.branch_id = p_branch_id
    AND sp.status = 'active'
    AND pp.is_active = TRUE
    AND b.operational_status = 'production'
  ORDER BY sp.start_date DESC
  LIMIT 1;

  IF NOT FOUND THEN
    SELECT pp.code, pp.name, pp.priority_weight, pp.sla_response_minutes,
           pp.color_hex, pp.icon_name
    INTO v_plan_code, v_plan_name, v_priority_weight, v_sla_minutes,
         v_color_hex, v_icon_name
    FROM public.policy_plans pp
    WHERE pp.code = 'none'
    LIMIT 1;

    SELECT b.name, a.commercial_name, a.financial_status
    INTO v_branch_name, v_account_name, v_financial_status
    FROM public.branches b
    JOIN public.accounts a ON a.id = b.account_id
    WHERE b.id = p_branch_id;

    v_plan_code := COALESCE(v_plan_code, 'none');
    v_plan_name := COALESCE(v_plan_name, 'Sin póliza');
    v_priority_weight := COALESCE(v_priority_weight, 10);
    v_sla_minutes := COALESCE(v_sla_minutes, 960);
    v_end_date := NULL;
  END IF;

  v_account_is_delinquent := COALESCE(v_financial_status = 'delinquent', FALSE);
  v_policy_is_expired := (v_end_date IS NOT NULL AND v_end_date < CURRENT_DATE);

  v_severity_weight := CASE lower(COALESCE(p_incident_severity, 'medium'))
    WHEN 'critical' THEN 100
    WHEN 'high' THEN 75
    WHEN 'medium' THEN 50
    WHEN 'low' THEN 25
    ELSE 50
  END;

  IF v_account_is_delinquent OR v_policy_is_expired THEN
    v_priority := 'P4_LOW';
    v_final_weight := 1;
    v_sla_minutes := 1440;
    v_requires_admin := TRUE;
  ELSE
    v_final_weight := (COALESCE(v_priority_weight, 10) * v_severity_weight) / 100;

    IF v_final_weight >= 80 THEN
      v_priority := 'P1_CRITICAL';
    ELSIF v_final_weight >= 55 THEN
      v_priority := 'P2_HIGH';
    ELSIF v_final_weight >= 30 THEN
      v_priority := 'P3_MEDIUM';
    ELSE
      v_priority := 'P4_LOW';
    END IF;

    v_sla_minutes := COALESCE(v_sla_minutes, 960);
    v_requires_admin := FALSE;
  END IF;

  v_sla_due_at := v_now + make_interval(mins => v_sla_minutes);

  RETURN QUERY SELECT
    v_priority,
    v_final_weight,
    v_sla_due_at,
    v_requires_admin,
    v_plan_code,
    v_plan_name,
    v_color_hex,
    v_icon_name,
    v_account_is_delinquent,
    v_policy_is_expired,
    v_branch_name,
    v_account_name;
END;
$$;

GRANT EXECUTE ON FUNCTION public.calculate_ticket_priority(UUID, TEXT) TO authenticated, anon, service_role;

-- ----------------------------------------------------------------------------
-- 1) Resolver contexto B2B de un contacto
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolve_contact_ticket_context(
  p_contact_id UUID,
  p_incident_severity TEXT DEFAULT 'medium'
)
RETURNS TABLE (
  branch_id UUID,
  calculated_priority TEXT,
  sla_due_at TIMESTAMPTZ,
  requires_admin_clearance BOOLEAN,
  policy_tier TEXT,
  incident_severity TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_branch_id UUID;
  v_severity TEXT;
  v_calc RECORD;
BEGIN
  v_severity := CASE lower(COALESCE(NULLIF(trim(p_incident_severity), ''), 'medium'))
    WHEN 'critical' THEN 'critical'
    WHEN 'high' THEN 'high'
    WHEN 'low' THEN 'low'
    ELSE 'medium'
  END;

  IF p_contact_id IS NULL THEN
    RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::TIMESTAMPTZ, FALSE, NULL::TEXT, v_severity;
    RETURN;
  END IF;

  -- Sucursales accesibles del contacto (producción y acceso total o explícito).
  -- Si hay varias, preferir la que tiene póliza activa con mayor peso; si
  -- ninguna tiene póliza activa, elegir la primera accesible para aplicar el
  -- plan "none" de calculate_ticket_priority. Se consulta directo en lugar de
  -- get_contact_accessible_branches para no depender de su firma/cast.
  SELECT b.id
  INTO v_branch_id
  FROM public.branches b
  LEFT JOIN public.service_policies sp
    ON sp.branch_id = b.id AND sp.status = 'active'
  LEFT JOIN public.policy_plans pp
    ON pp.id = sp.policy_plan_id AND pp.is_active = TRUE
  WHERE b.operational_status = 'production'
    AND (
      EXISTS (
        SELECT 1
        FROM public.contacts c
        WHERE c.id = p_contact_id
          AND c.all_branches_access = TRUE
          AND c.account_id = b.account_id
      )
      OR EXISTS (
        SELECT 1
        FROM public.contact_branches cb
        WHERE cb.contact_id = p_contact_id
          AND cb.branch_id = b.id
      )
    )
  ORDER BY
    CASE WHEN sp.status = 'active' THEN 0 ELSE 1 END,
    COALESCE(pp.priority_weight, 0) DESC,
    b.name ASC
  LIMIT 1;

  IF v_branch_id IS NULL THEN
    RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::TIMESTAMPTZ, FALSE, NULL::TEXT, v_severity;
    RETURN;
  END IF;

  SELECT *
  INTO v_calc
  FROM public.calculate_ticket_priority(v_branch_id, v_severity);

  RETURN QUERY SELECT
    v_branch_id,
    v_calc.calculated_priority,
    v_calc.sla_due_at,
    COALESCE(v_calc.requires_admin_clearance, FALSE),
    v_calc.policy_tier,
    v_severity;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_contact_ticket_context(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_contact_ticket_context(UUID, TEXT) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2) Recalcular un ticket concreto desde su contacto
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.aplicar_contexto_b2b_ticket(p_ticket_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_ticket public.tickets;
  v_ctx RECORD;
  v_severity TEXT;
BEGIN
  SELECT *
  INTO v_ticket
  FROM public.tickets
  WHERE id = p_ticket_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'ticket_no_encontrado');
  END IF;

  IF v_ticket.contact_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'sin_contacto');
  END IF;

  v_severity := COALESCE(NULLIF(v_ticket.incident_severity, ''), 'medium');

  SELECT *
  INTO v_ctx
  FROM public.resolve_contact_ticket_context(v_ticket.contact_id, v_severity);

  UPDATE public.tickets
  SET branch_id = v_ctx.branch_id,
      calculated_priority = v_ctx.calculated_priority,
      sla_due_at = v_ctx.sla_due_at,
      requires_admin_clearance = COALESCE(v_ctx.requires_admin_clearance, FALSE),
      policy_tier_snapshot = v_ctx.policy_tier,
      incident_severity = CASE
        WHEN v_ctx.branch_id IS NOT NULL THEN v_ctx.incident_severity
        ELSE v_ticket.incident_severity
      END
  WHERE id = p_ticket_id;

  IF v_ticket.calculated_priority IS DISTINCT FROM v_ctx.calculated_priority
     OR v_ticket.policy_tier_snapshot IS DISTINCT FROM v_ctx.policy_tier
     OR v_ticket.branch_id IS DISTINCT FROM v_ctx.branch_id THEN
    INSERT INTO public.ticket_history (
      ticket_id, user_id, actor_nombre, actor_tipo, accion, detalle,
      campo, valor_anterior, valor_nuevo, metadata
    )
    VALUES (
      p_ticket_id,
      NULL,
      'Sistema B2B',
      'sistema',
      'prioridad',
      format(
        'Prioridad calculada actualizada: %s → %s (póliza %s)',
        COALESCE(v_ticket.calculated_priority, '—'),
        COALESCE(v_ctx.calculated_priority, '—'),
        COALESCE(v_ctx.policy_tier, 'none')
      ),
      'calculated_priority',
      v_ticket.calculated_priority,
      v_ctx.calculated_priority,
      jsonb_build_object(
        'automatico', true,
        'branch_id', v_ctx.branch_id,
        'policy_tier_snapshot', v_ctx.policy_tier
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'branch_id', v_ctx.branch_id,
    'calculated_priority', v_ctx.calculated_priority,
    'sla_due_at', v_ctx.sla_due_at,
    'requires_admin_clearance', v_ctx.requires_admin_clearance,
    'policy_tier', v_ctx.policy_tier,
    'incident_severity', v_ctx.incident_severity
  );
END;
$$;

REVOKE ALL ON FUNCTION public.aplicar_contexto_b2b_ticket(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aplicar_contexto_b2b_ticket(UUID) TO service_role;

-- ----------------------------------------------------------------------------
-- 3) Recalcular tickets de una sucursal (cambios de póliza u operatividad)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.recalcular_tickets_rama(p_branch_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_ticket RECORD;
  v_calc RECORD;
  v_count INTEGER := 0;
BEGIN
  IF p_branch_id IS NULL THEN
    RETURN 0;
  END IF;

  FOR v_ticket IN
    SELECT id, calculated_priority, policy_tier_snapshot,
           COALESCE(NULLIF(incident_severity, ''), 'medium') AS severity
    FROM public.tickets
    WHERE branch_id = p_branch_id
      AND status <> 'cerrado'
  LOOP
    SELECT *
    INTO v_calc
    FROM public.calculate_ticket_priority(p_branch_id, v_ticket.severity);

    UPDATE public.tickets
    SET calculated_priority = v_calc.calculated_priority,
        sla_due_at = v_calc.sla_due_at,
        requires_admin_clearance = COALESCE(v_calc.requires_admin_clearance, FALSE),
        policy_tier_snapshot = v_calc.policy_tier
    WHERE id = v_ticket.id;

    IF v_ticket.calculated_priority IS DISTINCT FROM v_calc.calculated_priority
       OR v_ticket.policy_tier_snapshot IS DISTINCT FROM v_calc.policy_tier THEN
      INSERT INTO public.ticket_history (
        ticket_id, user_id, actor_nombre, actor_tipo, accion, detalle,
        campo, valor_anterior, valor_nuevo, metadata
      )
      VALUES (
        v_ticket.id,
        NULL,
        'Sistema B2B',
        'sistema',
        'prioridad',
        format(
          'Prioridad calculada actualizada: %s → %s (póliza %s)',
          COALESCE(v_ticket.calculated_priority, '—'),
          COALESCE(v_calc.calculated_priority, '—'),
          COALESCE(v_calc.policy_tier, 'none')
        ),
        'calculated_priority',
        v_ticket.calculated_priority,
        v_calc.calculated_priority,
        jsonb_build_object(
          'automatico', true,
          'branch_id', p_branch_id,
          'policy_tier_snapshot', v_calc.policy_tier
        )
      );
    END IF;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.recalcular_tickets_rama(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recalcular_tickets_rama(UUID) TO service_role;

-- ----------------------------------------------------------------------------
-- 4) Vincular tickets huérfanos por correo del contacto / cliente
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.vincular_tickets_contacto_b2b(p_contact_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_contact RECORD;
  v_match_count INTEGER;
  v_ticket RECORD;
  v_linked INTEGER := 0;
BEGIN
  SELECT id, full_name, email, is_active
  INTO v_contact
  FROM public.contacts
  WHERE id = p_contact_id;

  IF NOT FOUND
     OR NOT v_contact.is_active
     OR NULLIF(trim(v_contact.email), '') IS NULL THEN
    RETURN 0;
  END IF;

  -- Si el correo existe en varios contactos activos, no adivinar.
  SELECT count(*)
  INTO v_match_count
  FROM public.contacts c
  WHERE c.is_active = TRUE
    AND lower(trim(c.email)) = lower(trim(v_contact.email));

  IF v_match_count <> 1 THEN
    RETURN 0;
  END IF;

  FOR v_ticket IN
    SELECT id
    FROM public.tickets
    WHERE contact_id IS NULL
      AND sender_email IS NOT NULL
      AND lower(trim(sender_email)) = lower(trim(v_contact.email))
    FOR UPDATE
  LOOP
    UPDATE public.tickets
    SET contact_id = p_contact_id
    WHERE id = v_ticket.id;

    INSERT INTO public.ticket_history (
      ticket_id, user_id, actor_nombre, actor_tipo, accion, detalle,
      campo, valor_anterior, valor_nuevo, metadata
    )
    VALUES (
      v_ticket.id,
      NULL,
      'Sistema B2B',
      'sistema',
      'cliente',
      format(
        'Contacto vinculado automáticamente: %s (%s)',
        COALESCE(v_contact.full_name, 'Sin nombre'),
        v_contact.email
      ),
      'contact_id',
      NULL,
      p_contact_id::TEXT,
      jsonb_build_object('automatico', true, 'email', v_contact.email)
    );

    v_linked := v_linked + 1;
  END LOOP;

  RETURN v_linked;
END;
$$;

REVOKE ALL ON FUNCTION public.vincular_tickets_contacto_b2b(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vincular_tickets_contacto_b2b(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.recalcular_tickets_contacto(p_contact_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_ticket RECORD;
  v_count INTEGER := 0;
BEGIN
  IF p_contact_id IS NULL THEN
    RETURN 0;
  END IF;

  FOR v_ticket IN
    SELECT id
    FROM public.tickets
    WHERE contact_id = p_contact_id
      AND status <> 'cerrado'
  LOOP
    PERFORM public.aplicar_contexto_b2b_ticket(v_ticket.id);
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.recalcular_tickets_contacto(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recalcular_tickets_contacto(UUID) TO service_role;

-- ----------------------------------------------------------------------------
-- 5) Triggers de sincronización
-- ----------------------------------------------------------------------------

-- 5.1 Contactos: al crear/actualizar, vincular tickets huérfanos y recalcular.
CREATE OR REPLACE FUNCTION public.trg_contacts_b2b_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.is_active THEN
    PERFORM public.vincular_tickets_contacto_b2b(NEW.id);
  END IF;
  PERFORM public.recalcular_tickets_contacto(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_contacts_b2b_sync ON public.contacts;
CREATE TRIGGER trg_contacts_b2b_sync
AFTER INSERT OR UPDATE OF email, is_active, account_id, all_branches_access, full_name
ON public.contacts
FOR EACH ROW
EXECUTE FUNCTION public.trg_contacts_b2b_sync();

-- 5.2 Asignación de sucursales al contacto.
CREATE OR REPLACE FUNCTION public.trg_contact_branches_b2b_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    PERFORM public.recalcular_tickets_contacto(OLD.contact_id);
  END IF;
  IF TG_OP <> 'DELETE' THEN
    PERFORM public.recalcular_tickets_contacto(NEW.contact_id);
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_contact_branches_b2b_sync ON public.contact_branches;
CREATE TRIGGER trg_contact_branches_b2b_sync
AFTER INSERT OR UPDATE OR DELETE
ON public.contact_branches
FOR EACH ROW
EXECUTE FUNCTION public.trg_contact_branches_b2b_sync();

-- 5.3 Pólizas: recalcular tickets abiertos de la sucursal afectada.
CREATE OR REPLACE FUNCTION public.trg_service_policies_b2b_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recalcular_tickets_rama(OLD.branch_id);
  ELSIF TG_OP = 'UPDATE' THEN
    PERFORM public.recalcular_tickets_rama(OLD.branch_id);
    IF NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
      PERFORM public.recalcular_tickets_rama(NEW.branch_id);
    END IF;
  ELSE
    PERFORM public.recalcular_tickets_rama(NEW.branch_id);
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_service_policies_b2b_sync ON public.service_policies;
CREATE TRIGGER trg_service_policies_b2b_sync
AFTER INSERT OR UPDATE OR DELETE
ON public.service_policies
FOR EACH ROW
EXECUTE FUNCTION public.trg_service_policies_b2b_sync();

-- 5.4 Cambio de operatividad de una sucursal.
CREATE OR REPLACE FUNCTION public.trg_branches_b2b_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.operational_status IS DISTINCT FROM OLD.operational_status THEN
    PERFORM public.recalcular_tickets_rama(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_branches_b2b_sync ON public.branches;
CREATE TRIGGER trg_branches_b2b_sync
AFTER UPDATE OF operational_status
ON public.branches
FOR EACH ROW
EXECUTE FUNCTION public.trg_branches_b2b_sync();

-- 5.5 Clientes legacy (helpdesk_clients): vincular por correo.
CREATE OR REPLACE FUNCTION public.trg_helpdesk_clients_tickets_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NULLIF(trim(NEW.email), '') IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE public.tickets
  SET client_id = NEW.id
  WHERE client_id IS NULL
    AND sender_email IS NOT NULL
    AND lower(trim(sender_email)) = lower(trim(NEW.email));

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_helpdesk_clients_tickets_sync ON public.helpdesk_clients;
CREATE TRIGGER trg_helpdesk_clients_tickets_sync
AFTER INSERT OR UPDATE OF email
ON public.helpdesk_clients
FOR EACH ROW
EXECUTE FUNCTION public.trg_helpdesk_clients_tickets_sync();

-- ----------------------------------------------------------------------------
-- 6) process_imap_message con resolución B2B (idempotente)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.process_imap_message(
  p_mailbox text,
  p_uidvalidity bigint,
  p_uid bigint,
  p_message jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_existing public.imap_processed_messages;
  v_message_id text := NULLIF(lower(trim(p_message->>'message_id')), '');
  v_in_reply_to text := NULLIF(lower(trim(p_message->>'in_reply_to')), '');
  v_references text[] := ARRAY(
    SELECT lower(trim(value))
    FROM jsonb_array_elements_text(COALESCE(p_message->'references', '[]'::jsonb))
    WHERE trim(value) <> ''
  );
  v_sender text := NULLIF(lower(trim(p_message->>'sender_email')), '');
  v_sender_name text := NULLIF(trim(p_message->>'sender_name'), '');
  v_subject text := left(COALESCE(NULLIF(trim(p_message->>'subject'), ''), 'Sin asunto'), 255);
  v_text text := COALESCE(p_message->>'text_body', '');
  v_html text := NULLIF(p_message->>'html_body', '');
  v_date timestamptz := NULLIF(p_message->>'message_date', '')::timestamptz;
  v_size integer := NULLIF(p_message->>'size_bytes', '')::integer;
  v_ticket public.tickets;
  v_comment_id uuid;
  v_ticket_id uuid;
  v_thread_ticket_count integer;
  v_ticket_number text;
  v_category_id uuid;
  v_client_id uuid;
  v_contact_id uuid;
  v_branch_id uuid;
  v_calculated_priority text;
  v_sla_due_at timestamptz;
  v_requires_admin_clearance boolean := false;
  v_policy_tier text;
  v_outcome text;
  v_status text;
  v_closed_days integer;
  v_recipients jsonb := jsonb_build_object(
    'to', COALESCE(p_message->'to', '[]'::jsonb),
    'cc', COALESCE(p_message->'cc', '[]'::jsonb)
  );
BEGIN
  IF p_mailbox IS NULL OR p_uidvalidity IS NULL OR p_uid IS NULL OR p_uid <= 0 THEN
    RAISE EXCEPTION 'Identidad IMAP inválida' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('imap-message:' || p_mailbox, 0));

  SELECT * INTO v_existing
  FROM public.imap_processed_messages
  WHERE mailbox = p_mailbox AND uidvalidity = p_uidvalidity AND uid = p_uid
  FOR UPDATE;

  IF FOUND AND v_existing.status IN ('processed', 'skipped', 'duplicate') THEN
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'outcome', v_existing.outcome,
      'ticket_id', v_existing.ticket_id,
      'ticket_number', v_existing.ticket_number,
      'ticket_comment_id', v_existing.ticket_comment_id
    );
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.imap_excluded_message_ids
    WHERE message_id = v_message_id AND v_message_id IS NOT NULL
  ) THEN
    INSERT INTO public.imap_processed_messages (
      mailbox, uidvalidity, uid, message_id, in_reply_to, references_ids,
      status, outcome, sender_email, subject, message_date, size_bytes
    )
    VALUES (
      p_mailbox, p_uidvalidity, p_uid, v_message_id, v_in_reply_to, v_references,
      'skipped', 'excluded_message_id', v_sender, v_subject, v_date, v_size
    )
    ON CONFLICT (mailbox, uidvalidity, uid) DO UPDATE SET
      status = 'skipped', outcome = 'excluded_message_id',
      processed_at = now(), attempts = public.imap_processed_messages.attempts + 1;
    RETURN jsonb_build_object('status', 'skipped', 'outcome', 'excluded_message_id');
  END IF;

  -- H-03: reintento tras fallo parcial (p. ej. adjunto no subido). El intento
  -- anterior ya dejó ticket_id en esta fila: reutilizarlo y NO crear un
  -- segundo ticket. La Edge continuará con los adjuntos pendientes.
  IF v_existing.id IS NOT NULL AND v_existing.status = 'error'
     AND v_existing.ticket_id IS NOT NULL THEN
    UPDATE public.imap_processed_messages
    SET status = 'processed',
        attempts = attempts + 1,
        claimed_at = now(),
        error_stage = NULL,
        error_message = NULL,
        processed_at = now()
    WHERE id = v_existing.id
    RETURNING * INTO v_existing;

    SELECT ticket_number INTO v_ticket_number
    FROM public.tickets
    WHERE id = v_existing.ticket_id;

    RETURN jsonb_build_object(
      'status', 'processed',
      'outcome', COALESCE(v_existing.outcome, 'ticket_created'),
      'ticket_id', v_existing.ticket_id,
      'ticket_number', v_ticket_number,
      'ticket_comment_id', v_existing.ticket_comment_id,
      'recovered', true
    );
  END IF;

  IF v_existing.id IS NULL THEN
    IF v_message_id IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.imap_processed_messages pm
      WHERE pm.message_id = v_message_id
        AND pm.status IN ('processed', 'skipped')
    ) THEN
      INSERT INTO public.imap_processed_messages (
        mailbox, uidvalidity, uid, message_id, in_reply_to, references_ids,
        status, outcome, sender_email, subject, message_date, size_bytes
      )
      VALUES (
        p_mailbox, p_uidvalidity, p_uid, v_message_id, v_in_reply_to, v_references,
        'duplicate', 'message_id_repeated', v_sender, v_subject, v_date, v_size
      )
      ON CONFLICT (mailbox, uidvalidity, uid) DO UPDATE SET
        status = 'duplicate', outcome = 'message_id_repeated',
        processed_at = now(), attempts = public.imap_processed_messages.attempts + 1;
      RETURN jsonb_build_object('status', 'duplicate', 'outcome', 'message_id_repeated');
    END IF;

    INSERT INTO public.imap_processed_messages (
      mailbox, uidvalidity, uid, message_id, in_reply_to, references_ids,
      status, sender_email, subject, message_date, size_bytes, claimed_at
    )
    VALUES (
      p_mailbox, p_uidvalidity, p_uid, v_message_id, v_in_reply_to, v_references,
      'processing', v_sender, v_subject, v_date, v_size, now()
    )
    RETURNING * INTO v_existing;
  ELSE
    UPDATE public.imap_processed_messages
    SET status = 'processing', attempts = attempts + 1, claimed_at = now(),
        error_stage = NULL, error_message = NULL, processed_at = now()
    WHERE id = v_existing.id
    RETURNING * INTO v_existing;
  END IF;

  SELECT count(DISTINCT pm.ticket_id)::integer, min(pm.ticket_id::text)::uuid
  INTO v_thread_ticket_count, v_ticket_id
  FROM public.imap_processed_messages pm
  WHERE pm.ticket_id IS NOT NULL
    AND (
      (v_in_reply_to IS NOT NULL AND pm.message_id = v_in_reply_to)
      OR (cardinality(v_references) > 0 AND pm.message_id = ANY(v_references))
    );

  IF v_thread_ticket_count > 1 THEN
    UPDATE public.imap_processed_messages
    SET status = 'error',
        error_stage = 'threading',
        error_message = 'Referencias de correo asociadas a más de un ticket',
        processed_at = now(),
        claimed_at = NULL
    WHERE id = v_existing.id;
    RETURN jsonb_build_object(
      'status', 'error',
      'error_stage', 'threading',
      'error_message', 'Referencias de correo ambiguas'
    );
  END IF;

  IF v_ticket_id IS NOT NULL THEN
    SELECT * INTO v_ticket
    FROM public.tickets
    WHERE id = v_ticket_id
    FOR UPDATE;

    INSERT INTO public.ticket_comments (
      ticket_id, user_id, comment, is_internal
    )
    VALUES (
      v_ticket.id, NULL,
      format(
        '**Respuesta por correo de:** %s%s%s',
        COALESCE(v_sender, 'remitente desconocido'),
        E'\n\n',
        left(COALESCE(NULLIF(v_text, ''), 'Respuesta por correo sin contenido de texto'), 50000)
      ),
      false
    )
    RETURNING id INTO v_comment_id;

    INSERT INTO public.ticket_history (
      ticket_id, user_id, actor_nombre, actor_tipo, accion, detalle,
      comment_id, metadata
    )
    VALUES (
      v_ticket.id, NULL, COALESCE(v_sender, v_sender_name, 'correo'),
      'email', 'comentario',
      format('Respuesta por correo de %s', COALESCE(v_sender, 'remitente desconocido')),
      v_comment_id,
      jsonb_build_object(
        'canal', 'imap', 'message_id', v_message_id,
        'in_reply_to', v_in_reply_to, 'references', to_jsonb(v_references)
      ) || v_recipients
    );

    IF v_ticket.status::text = 'cerrado' THEN
      v_closed_days := floor(
        extract(epoch FROM (now() - COALESCE(v_ticket.closed_at, v_ticket.updated_at)))
        / 86400
      )::integer;
      IF v_closed_days <= 30 THEN
        UPDATE public.tickets
        SET status = 'abierto', closed_at = NULL
        WHERE id = v_ticket.id;
        INSERT INTO public.ticket_history (
          ticket_id, user_id, actor_nombre, actor_tipo, accion, detalle,
          campo, valor_anterior, valor_nuevo, metadata
        )
        VALUES (
          v_ticket.id, NULL, COALESCE(v_sender, 'correo'), 'email', 'reapertura',
          'Ticket reabierto por respuesta IMAP', 'status', 'cerrado', 'abierto',
          jsonb_build_object('canal', 'imap', 'message_id', v_message_id)
        );
        v_outcome := 'reopened';
      ELSE
        v_outcome := 'comment_added';
      END IF;
    ELSE
      v_outcome := 'comment_added';
    END IF;

    v_status := 'processed';
    v_ticket_number := v_ticket.ticket_number;
  ELSE
    SELECT id INTO v_client_id
    FROM public.helpdesk_clients
    WHERE lower(email) = v_sender
    LIMIT 1;

    SELECT id INTO v_contact_id
    FROM public.contacts
    WHERE lower(email) = v_sender AND is_active = true
    ORDER BY created_at
    LIMIT 1;

    -- Contexto B2B: contacto → sucursal accesible con póliza activa →
    -- prioridad/SLA. Fail-soft: si falla, el ticket se crea sin contexto.
    IF v_contact_id IS NOT NULL THEN
      BEGIN
        SELECT ctx.branch_id, ctx.calculated_priority, ctx.sla_due_at,
               ctx.requires_admin_clearance, ctx.policy_tier
        INTO v_branch_id, v_calculated_priority, v_sla_due_at,
             v_requires_admin_clearance, v_policy_tier
        FROM public.resolve_contact_ticket_context(v_contact_id, 'medium') ctx;
      EXCEPTION WHEN OTHERS THEN
        v_branch_id := NULL;
        v_calculated_priority := NULL;
        v_sla_due_at := NULL;
        v_requires_admin_clearance := FALSE;
        v_policy_tier := NULL;
        RAISE WARNING 'No se pudo resolver contexto B2B para contacto %: %', v_contact_id, SQLERRM;
      END;
    END IF;

    SELECT id INTO v_category_id
    FROM public.ticket_categories
    ORDER BY created_at NULLS LAST, name
    LIMIT 1;

    INSERT INTO public.tickets (
      title, description, description_html, status, priority, category_id,
      client_id, contact_id, branch_id, sender_email, sender_name, channel, source_ref,
      calculated_priority, sla_due_at, requires_admin_clearance,
      policy_tier_snapshot, incident_severity
    )
    VALUES (
      v_subject,
      format(
        '**Recibido por IMAP de:** %s%s%s',
        COALESCE(v_sender, 'remitente desconocido'),
        E'\n\n',
        left(COALESCE(NULLIF(v_text, ''), 'Correo sin contenido de texto'), 100000)
      ),
      v_html,
      'nuevo', 'media', v_category_id, v_client_id, v_contact_id, v_branch_id,
      v_sender, v_sender_name, 'email',
      format('imap:%s:%s:%s', p_mailbox, p_uidvalidity, p_uid),
      v_calculated_priority, v_sla_due_at, COALESCE(v_requires_admin_clearance, false),
      v_policy_tier,
      CASE WHEN v_branch_id IS NOT NULL THEN 'medium' ELSE NULL END
    )
    RETURNING id, ticket_number INTO v_ticket_id, v_ticket_number;

    INSERT INTO public.ticket_history (
      ticket_id, user_id, actor_nombre, actor_tipo, accion, detalle, metadata
    )
    VALUES (
      v_ticket_id, NULL, COALESCE(v_sender, v_sender_name, 'correo'), 'email',
      'creado', format('Ticket creado por correo IMAP de %s', COALESCE(v_sender, 'remitente desconocido')),
      jsonb_build_object(
        'canal', 'imap', 'message_id', v_message_id,
        'in_reply_to', v_in_reply_to, 'references', to_jsonb(v_references)
      ) || v_recipients
    );
    v_outcome := 'ticket_created';
    v_status := 'processed';
  END IF;

  UPDATE public.imap_processed_messages
  SET status = v_status, outcome = v_outcome, ticket_id = v_ticket_id,
      ticket_comment_id = v_comment_id, ticket_number = v_ticket_number,
      processed_at = now(), claimed_at = NULL
  WHERE id = v_existing.id;

  RETURN jsonb_build_object(
    'status', v_status, 'outcome', v_outcome, 'ticket_id', v_ticket_id,
    'ticket_number', v_ticket_number, 'ticket_comment_id', v_comment_id
  );
EXCEPTION WHEN OTHERS THEN
  IF v_existing.id IS NOT NULL THEN
    UPDATE public.imap_processed_messages
    SET status = 'error', error_stage = 'database',
        error_message = left(SQLERRM, 1000), processed_at = now(),
        claimed_at = NULL
    WHERE id = v_existing.id;
  END IF;
  RETURN jsonb_build_object(
    'status', 'error',
    'error_stage', 'database',
    'error_message', left(SQLERRM, 1000)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.process_imap_message(text, bigint, bigint, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_imap_message(text, bigint, bigint, jsonb)
  TO service_role;

-- ----------------------------------------------------------------------------
-- 7) Backfill idempotente de tickets existentes (incluye TCK-000015)
-- ----------------------------------------------------------------------------
UPDATE public.tickets t
SET client_id = hc.id
FROM public.helpdesk_clients hc
WHERE t.client_id IS NULL
  AND t.sender_email IS NOT NULL
  AND lower(trim(t.sender_email)) = lower(trim(hc.email));

-- Solo enlazar contactos cuyo correo sea inequívoco entre contactos activos.
UPDATE public.tickets t
SET contact_id = c.id
FROM public.contacts c
WHERE t.contact_id IS NULL
  AND t.sender_email IS NOT NULL
  AND c.is_active = TRUE
  AND NULLIF(trim(c.email), '') IS NOT NULL
  AND lower(trim(c.email)) = lower(trim(t.sender_email))
  AND (
    SELECT count(*)
    FROM public.contacts c2
    WHERE c2.is_active = TRUE
      AND lower(trim(c2.email)) = lower(trim(t.sender_email))
  ) = 1;

-- Recalcular prioridad/SLA de tickets abiertos con contacto.
DO $$
DECLARE
  v_ticket RECORD;
BEGIN
  FOR v_ticket IN
    SELECT id FROM public.tickets
    WHERE contact_id IS NOT NULL
      AND status <> 'cerrado'
  LOOP
    PERFORM public.aplicar_contexto_b2b_ticket(v_ticket.id);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
