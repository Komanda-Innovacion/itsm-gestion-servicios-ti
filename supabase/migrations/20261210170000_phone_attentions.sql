-- ============================================================================
-- FASE: Registro de Atenciones Telefónicas
-- ============================================================================
-- Extiende el modelo B2B para registrar atenciones telefónicas que generan tickets.
-- 
-- Cambios:
-- 1. Enum 'ticket_channel' con valores: email, manual, phone
-- 2. Tabla ticket_phone_attentions: datos específicos de llamadas
-- 3. RPC create_phone_ticket: creación transaccional con validaciones
-- 4. Actualización de canal en ticket_history para trazabilidad
-- ============================================================================

-- 1. Crear tipo enum para canales de ticket (si no existe)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ticket_channel') THEN
        CREATE TYPE public.ticket_channel AS ENUM ('email', 'manual', 'phone');
    END IF;
END
$$;

-- 2. Crear tabla para datos de atención telefónica
CREATE TABLE IF NOT EXISTS public.ticket_phone_attentions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
    call_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    call_start_time TIME,
    call_end_time TIME,
    call_duration_minutes NUMERIC(5,2),
    receiver_technician_id UUID REFERENCES public.profiles(id),
    responsible_technician_id UUID REFERENCES public.profiles(id),
    attention_type TEXT NOT NULL DEFAULT 'support',  -- support, consultation, configuration, incident, request, follow_up
    result TEXT NOT NULL,  -- resolved, partially_resolved, requires_follow_up
    diagnosis TEXT,
    activities_performed TEXT,
    solution_applied TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_phone_attentions_ticket_id ON public.ticket_phone_attentions(ticket_id);
CREATE INDEX IF NOT EXISTS idx_phone_attentions_call_date ON public.ticket_phone_attentions(call_date);
CREATE INDEX IF NOT EXISTS idx_phone_attentions_result ON public.ticket_phone_attentions(result);

-- Trigger updated_at
CREATE OR REPLACE FUNCTION public.handle_phone_attentions_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_phone_attentions_updated_at
    BEFORE UPDATE ON public.ticket_phone_attentions
    FOR EACH ROW EXECUTE FUNCTION public.handle_phone_attentions_updated_at();

-- 3. Actualizar columna channel a usar el enum (migrar valores existentes)
-- Los valores 'manual' existentes se mantiene como default
-- Agregar valores de ejemplo para email y phone
UPDATE public.tickets 
SET channel = 'email' 
WHERE channel = 'correo' OR channel ILIKE '%email%';

UPDATE public.tickets 
SET channel = 'phone' 
WHERE channel ILIKE '%telefono%' OR channel ILIKE '%phone%' OR channel ILIKE '%llamada%';

-- 4. Crear RPC para creación transaccional de ticket con atención telefónica
CREATE OR REPLACE FUNCTION public.create_phone_ticket(
    p_contact_id UUID,
    p_branch_id UUID,
    p_title TEXT,
    p_description TEXT,
    p_category_id UUID,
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
SECURITY DEFINER
STABLE
AS $$
DECLARE
    v_user_id UUID;
    v_created_ticket_id UUID;
    v_ticket_number TEXT;
    v_calculated_priority TEXT;
    v_sla_due_at TIMESTAMPTZ;
    v_policy_tier TEXT;
    v_requires_admin_clearance BOOLEAN;
    v_created_attention_id UUID;
BEGIN
    -- Obtener usuario autenticado
    v_user_id := auth.uid();
    
    -- Calcular prioridad y SLA usando función existente
    SELECT 
        calculated_priority, 
        sla_due_at, 
        policy_tier_snapshot,
        requires_admin_clearance
    INTO v_calculated_priority, v_sla_due_at, v_policy_tier, v_requires_admin_clearance
    FROM public.calculate_ticket_priority(p_branch_id, p_incident_severity);
    
    -- Crear el ticket
    INSERT INTO public.tickets (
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
        p_description,
        p_category_id,
        p_incident_severity,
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
    RETURNING id, ticket_number INTO v_created_ticket_id, v_ticket_number;
    
    -- Crear registro de atención telefónica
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
        p_call_date,
        p_call_start_time,
        p_call_end_time,
        p_call_duration_minutes,
        p_receiver_technician_id,
        CASE WHEN p_result = 'resolved' THEN p_assigned_to 
             WHEN p_result = 'partially_resolved' THEN p_assigned_to 
             ELSE p_assigned_to END,
        p_attention_type,
        p_result,
        p_diagnosis,
        p_activities_performed,
        p_solution_applied,
        p_notes
    )
    RETURNING id INTO v_created_attention_id;
    
    -- Registrar en historial
    INSERT INTO public.ticket_history (
        ticket_id,
        action,
        actor_type,
        detail,
        metadata
    ) VALUES (
        v_created_ticket_id,
        'created',
        'usuario',
        'Ticket creado desde atención telefónica',
        jsonb_build_object(
            'canal', 'phone',
            'ticket_number', v_ticket_number,
            'result', p_result,
            'attention_type', p_attention_type
        )
    );
    
    -- Registrar atención telefónica en historial
    INSERT INTO public.ticket_history (
        ticket_id,
        action,
        actor_type,
        detail,
        metadata
    ) VALUES (
        v_created_ticket_id,
        'atencion_telefonica',
        'usuario',
        format('Atención telefónica: %s', p_result),
        jsonb_build_object(
            'call_date', to_char(p_call_date, 'YYYY-MM-DD HH24:Mi'),
            'result', p_result,
            'attention_type', p_attention_type,
            'duration_minutes', p_call_duration_minutes
        )
    );
    
    -- Notificar al solicitante si el resultado no es 'requires_follow_up'
    IF p_result != 'requires_follow_up' THEN
        PERFORM notification_service.notify_ticket_created(
            v_created_ticket_id,
            v_ticket_number,
            v_user_id,
            (SELECT email FROM contacts WHERE id = p_contact_id),
            (SELECT full_name FROM contacts WHERE id = p_contact_id),
            p_title
        );
    END IF;
    
    -- Devolver resultado
    RETURN QUERY
    SELECT 
        v_created_ticket_id,
        v_ticket_number,
        v_created_attention_id,
        'nuevo' as status,
        v_calculated_priority,
        'phone' as channel;
END;
$$;

-- Función para calcular duración automáticamente
CREATE OR REPLACE FUNCTION public.calculate_call_duration(
    p_start_time TIME,
    p_end_time TIME
)
RETURNS NUMERIC(5,2)
LANGUAGE plpgsql
AS $$
DECLARE
    v_minutes NUMERIC;
BEGIN
    IF p_start_time IS NULL OR p_end_time IS NULL THEN
        RETURN NULL;
    END IF;

    -- Duración en minutos (EXTRACT EPOCH viene en segundos). Si el fin es
    -- menor que el inicio, la llamada cruzó medianoche y terminó al día
    -- siguiente: se suman 24 h (1440 min). Ojo: `time + interval '1 day'`
    -- se envuelve a 24 h y pierde el día, por eso no se usa esa vía.
    v_minutes := EXTRACT(EPOCH FROM (p_end_time - p_start_time)) / 60;
    IF v_minutes < 0 THEN
        v_minutes := v_minutes + 1440;
    END IF;
    RETURN v_minutes;
END;
$$;

-- 5. Otorgar permisos
GRANT EXECUTE ON FUNCTION public.create_phone_ticket(UUID, UUID, TEXT, TEXT, UUID, TEXT, UUID, UUID, TIMESTAMPTZ, TIME, TIME, NUMERIC, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.calculate_call_duration(TIME, TIME) TO authenticated, anon;

-- 6. RLS para ticket_phone_attentions
ALTER TABLE public.ticket_phone_attentions ENABLE ROW LEVEL SECURITY;

-- Solo admins pueden gestionar atenciones telefónicas
CREATE POLICY "Admins can manage phone attentions"
    ON public.ticket_phone_attentions FOR ALL
    TO authenticated
    USING (
        EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email IN (SELECT email FROM profiles WHERE role IN ('admin', 'owner')))
    );

-- Técnicos pueden ver sus propias atenciones
CREATE POLICY "Technicians can view their phone attentions"
    ON public.ticket_phone_attentions FOR SELECT
    TO authenticated
    USING (
        responsible_technician_id = auth.uid()
        OR receiver_technician_id = auth.uid()
        OR EXISTS (
            SELECT 1 FROM auth.users u 
            JOIN profiles p ON p.id = u.id 
            WHERE u.id = auth.uid() AND p.role IN ('admin', 'owner')
        )
    );

-- 7. Backfill: establecer canal 'email' en tickets existentes que vengan de correo
-- (Los tickets creados manualmente ya tienen 'manual' por defecto).
-- No existe ninguna tabla `email_tickets` en el esquema: la señal de origen
-- por correo es `tickets.sender_email`, que se rellena al recibir un ticket
-- por correo (ver 20260722000000_add_sender_email_to_tickets.sql).
UPDATE public.tickets
SET channel = 'email'
WHERE channel = 'manual'
  AND sender_email IS NOT NULL;

-- Invalidar caché de esquema
NOTIFY pgrst, 'reload schema';

-- ============================================================================
-- FIN DE MIGRACIÓN
-- ============================================================================