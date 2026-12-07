-- Historial de movimientos por ticket (timeline unificado)
-- Un row por evento con fecha/hora; no duplica cuerpos de comentarios ni description_html.

CREATE TABLE IF NOT EXISTS ticket_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    actor_nombre TEXT,
    actor_tipo TEXT NOT NULL DEFAULT 'usuario'
        CHECK (actor_tipo IN ('usuario', 'sistema', 'email')),
    accion TEXT NOT NULL CHECK (accion IN (
        'creado', 'comentario', 'asignacion', 'estatus', 'categoria',
        'prioridad', 'cliente', 'activo', 'adjunto', 'fusion',
        'reapertura', 'edicion'
    )),
    detalle TEXT,
    campo TEXT,
    valor_anterior TEXT,
    valor_nuevo TEXT,
    comment_id UUID REFERENCES ticket_comments(id) ON DELETE SET NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ticket_history_ticket
    ON ticket_history(ticket_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ticket_history_accion
    ON ticket_history(ticket_id, accion);

ALTER TABLE ticket_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ticket_history_select" ON ticket_history;
CREATE POLICY "ticket_history_select" ON ticket_history
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "ticket_history_insert" ON ticket_history;
CREATE POLICY "ticket_history_insert" ON ticket_history
    FOR INSERT TO authenticated WITH CHECK (true);

-- Inserciones desde Edge Functions (service_role / SECURITY DEFINER).
-- service_role hace bypass de RLS, no requiere policy adicional.
-- Función helper para registrar eventos del canal email/sistema.
CREATE OR REPLACE FUNCTION log_ticket_history(
    p_ticket_id UUID,
    p_accion TEXT,
    p_detalle TEXT DEFAULT NULL,
    p_campo TEXT DEFAULT NULL,
    p_valor_anterior TEXT DEFAULT NULL,
    p_valor_nuevo TEXT DEFAULT NULL,
    p_comment_id UUID DEFAULT NULL,
    p_actor_nombre TEXT DEFAULT NULL,
    p_actor_tipo TEXT DEFAULT 'sistema',
    p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID AS $$
DECLARE
    v_id UUID;
BEGIN
    INSERT INTO ticket_history (
        ticket_id, user_id, actor_nombre, actor_tipo,
        accion, detalle, campo, valor_anterior, valor_nuevo,
        comment_id, metadata
    ) VALUES (
        p_ticket_id, auth.uid(), p_actor_nombre, p_actor_tipo,
        p_accion, p_detalle, p_campo, p_valor_anterior, p_valor_nuevo,
        p_comment_id, COALESCE(p_metadata, '{}'::jsonb)
    )
    RETURNING id INTO v_id;
    RETURN v_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON TABLE ticket_history IS 'Historial de movimientos por ticket: apertura, comentarios (ref), asignación, categoría, estatus. Timeline unificado.';
