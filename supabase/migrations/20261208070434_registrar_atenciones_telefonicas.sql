-- Canal estructurado del ticket. Los registros existentes se conservan como
-- manuales; el correo se marca explícitamente desde su Edge Function.
ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'manual';

ALTER TABLE public.tickets
  DROP CONSTRAINT IF EXISTS tickets_channel_check;

ALTER TABLE public.tickets
  ADD CONSTRAINT tickets_channel_check
  CHECK (channel IN ('email', 'manual', 'phone'));

-- Backfill no destructivo de los tickets cuyo historial ya identifica el
-- ingreso por correo. El resto conserva el valor manual por compatibilidad.
UPDATE public.tickets AS t
SET channel = 'email'
WHERE EXISTS (
  SELECT 1
  FROM public.ticket_history AS h
  WHERE h.ticket_id = t.id
    AND h.metadata ->> 'canal' IN ('email-inbound', 'email')
);

CREATE INDEX IF NOT EXISTS idx_tickets_channel_created_at
  ON public.tickets (channel, created_at DESC);

COMMENT ON COLUMN public.tickets.channel IS
  'Canal de origen del ticket: email, manual o phone.';

-- Datos específicos de la llamada. El ticket sigue siendo la entidad central;
-- esta relación 1:1 evita sobrecargar tickets con columnas telefónicas.
CREATE TABLE IF NOT EXISTS public.ticket_phone_attentions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL UNIQUE REFERENCES public.tickets(id) ON DELETE CASCADE,
  attended_at TIMESTAMPTZ NOT NULL,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_minutes INTEGER,
  receiver_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  technician_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  contact_phone VARCHAR(50),
  attention_type TEXT NOT NULL CHECK (attention_type IN (
    'support', 'consultation', 'configuration', 'incident', 'request', 'follow_up'
  )),
  user_report TEXT NOT NULL,
  technical_observations TEXT,
  diagnosis TEXT,
  activities TEXT,
  solution TEXT,
  additional_observations TEXT,
  result TEXT NOT NULL CHECK (result IN ('resolved', 'partially_resolved', 'follow_up')),
  pending_work TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ticket_phone_attentions_duration_check CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
  CONSTRAINT ticket_phone_attentions_time_order_check CHECK (
    ended_at IS NULL OR started_at IS NULL OR ended_at >= started_at
  ),
  CONSTRAINT ticket_phone_attentions_result_pending_check CHECK (
    result = 'resolved' OR NULLIF(btrim(COALESCE(pending_work, '')), '') IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_ticket_phone_attentions_attended_at
  ON public.ticket_phone_attentions (attended_at DESC);
CREATE INDEX IF NOT EXISTS idx_ticket_phone_attentions_receiver
  ON public.ticket_phone_attentions (receiver_id, attended_at DESC);
CREATE INDEX IF NOT EXISTS idx_ticket_phone_attentions_technician
  ON public.ticket_phone_attentions (technician_id, attended_at DESC);

ALTER TABLE public.ticket_phone_attentions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Personal autorizado consulta atenciones telefónicas"
  ON public.ticket_phone_attentions;
CREATE POLICY "Personal autorizado consulta atenciones telefónicas"
  ON public.ticket_phone_attentions FOR SELECT TO authenticated
  USING ((SELECT public.is_technician_or_admin()));

DROP POLICY IF EXISTS "Personal autorizado registra atenciones telefónicas"
  ON public.ticket_phone_attentions;
CREATE POLICY "Personal autorizado registra atenciones telefónicas"
  ON public.ticket_phone_attentions FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_technician_or_admin())
    AND created_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Personal autorizado actualiza atenciones telefónicas"
  ON public.ticket_phone_attentions;
CREATE POLICY "Personal autorizado actualiza atenciones telefónicas"
  ON public.ticket_phone_attentions FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()) OR created_by = (SELECT auth.uid()))
  WITH CHECK ((SELECT public.is_admin()) OR created_by = (SELECT auth.uid()));

DROP TRIGGER IF EXISTS update_ticket_phone_attentions_updated_at
  ON public.ticket_phone_attentions;
CREATE TRIGGER update_ticket_phone_attentions_updated_at
  BEFORE UPDATE ON public.ticket_phone_attentions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.ticket_phone_attentions IS
  'Registro estructurado 1:1 de la atención telefónica asociada a un ticket.';

-- Mantiene el evento identificable sin duplicar los datos de la atención en
-- el timeline. Los valores históricos de accion no se modifican.
ALTER TABLE public.ticket_history
  DROP CONSTRAINT IF EXISTS ticket_history_accion_check;
ALTER TABLE public.ticket_history
  ADD CONSTRAINT ticket_history_accion_check CHECK (accion IN (
    'creado', 'atencion_telefonica', 'comentario', 'asignacion', 'estatus',
    'categoria', 'prioridad', 'cliente', 'activo', 'adjunto', 'fusion',
    'reapertura', 'edicion'
  ));

-- Inserta ticket y atención en una sola transacción, aplicando las
-- validaciones críticas en backend bajo el usuario autenticado.
CREATE OR REPLACE FUNCTION public.create_phone_ticket(
  p_title TEXT,
  p_description TEXT,
  p_priority ticket_priority,
  p_category_id UUID,
  p_client_id UUID,
  p_asset_id UUID,
  p_assigned_to UUID,
  p_attended_at TIMESTAMPTZ,
  p_started_at TIMESTAMPTZ,
  p_ended_at TIMESTAMPTZ,
  p_duration_minutes INTEGER,
  p_receiver_id UUID,
  p_technician_id UUID,
  p_contact_phone VARCHAR(50),
  p_attention_type TEXT,
  p_user_report TEXT,
  p_technical_observations TEXT,
  p_diagnosis TEXT,
  p_activities TEXT,
  p_solution TEXT,
  p_additional_observations TEXT,
  p_result TEXT,
  p_pending_work TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_ticket_id UUID;
  v_status ticket_status;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_technician_or_admin() THEN
    RAISE EXCEPTION 'No tienes permisos para registrar atenciones telefónicas';
  END IF;
  IF p_title IS NULL OR btrim(p_title) = '' OR p_description IS NULL OR btrim(p_description) = '' THEN
    RAISE EXCEPTION 'El asunto y la descripción son obligatorios';
  END IF;
  IF p_client_id IS NULL OR NOT EXISTS (SELECT 1 FROM helpdesk_clients WHERE id = p_client_id) THEN
    RAISE EXCEPTION 'El solicitante no es válido';
  END IF;
  IF p_receiver_id IS NULL OR p_technician_id IS NULL THEN
    RAISE EXCEPTION 'El técnico receptor y responsable son obligatorios';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_receiver_id AND role IN ('admin', 'tecnico', 'owner'))
     OR NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_technician_id AND role IN ('admin', 'tecnico', 'owner')) THEN
    RAISE EXCEPTION 'El técnico seleccionado no es válido';
  END IF;
  IF p_assigned_to IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = p_assigned_to AND role IN ('admin', 'tecnico', 'owner') AND is_active = true
  ) THEN
    RAISE EXCEPTION 'El responsable asignado no es válido';
  END IF;
  IF p_duration_minutes IS NOT NULL AND p_duration_minutes < 0 THEN
    RAISE EXCEPTION 'La duración no puede ser negativa';
  END IF;
  IF p_ended_at IS NOT NULL AND p_started_at IS NOT NULL AND p_ended_at < p_started_at THEN
    RAISE EXCEPTION 'La hora de finalización no puede ser anterior al inicio';
  END IF;
  IF p_result NOT IN ('resolved', 'partially_resolved', 'follow_up') THEN
    RAISE EXCEPTION 'Resultado de atención no válido';
  END IF;
  IF p_result <> 'resolved' AND NULLIF(btrim(COALESCE(p_pending_work, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Indica qué queda pendiente para continuar el seguimiento';
  END IF;

  -- La resolución final se ejecuta después mediante el servicio existente de
  -- actualización de tickets, que conserva sus notificaciones e historial.
  v_status := 'abierto'::ticket_status;

  INSERT INTO tickets (
    title, description, status, priority, category_id, client_id, asset_id,
    assigned_to, created_by, channel, closed_at
  ) VALUES (
    btrim(p_title), btrim(p_description), v_status, p_priority, p_category_id, p_client_id, p_asset_id,
    COALESCE(p_assigned_to, p_technician_id), v_user_id, 'phone', NULL
  ) RETURNING id INTO v_ticket_id;

  INSERT INTO ticket_phone_attentions (
    ticket_id, attended_at, started_at, ended_at, duration_minutes, receiver_id,
    technician_id, contact_phone, attention_type, user_report, technical_observations,
    diagnosis, activities, solution, additional_observations, result, pending_work, created_by
  ) VALUES (
    v_ticket_id, p_attended_at, p_started_at, p_ended_at, p_duration_minutes, p_receiver_id,
    p_technician_id, NULLIF(btrim(p_contact_phone), ''), p_attention_type, btrim(p_user_report),
    NULLIF(btrim(p_technical_observations), ''), NULLIF(btrim(p_diagnosis), ''),
    NULLIF(btrim(p_activities), ''), NULLIF(btrim(p_solution), ''),
    NULLIF(btrim(p_additional_observations), ''), p_result, NULLIF(btrim(p_pending_work), ''), v_user_id
  );

  RETURN v_ticket_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_phone_ticket(
  TEXT, TEXT, ticket_priority, UUID, UUID, UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ,
  TIMESTAMPTZ, INTEGER, UUID, UUID, VARCHAR, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  TEXT, TEXT, TEXT, TEXT
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_phone_ticket(
  TEXT, TEXT, ticket_priority, UUID, UUID, UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ,
  TIMESTAMPTZ, INTEGER, UUID, UUID, VARCHAR, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  TEXT, TEXT, TEXT, TEXT
) TO authenticated;
