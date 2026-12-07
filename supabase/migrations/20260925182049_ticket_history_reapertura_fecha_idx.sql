-- Índice para la métrica de reaperturas: filtra por accion + rango de created_at.
-- El índice existente idx_ticket_history_accion(ticket_id, accion) no sirve
-- para escaneos por fecha en calculateHelpdeskAnalytics/fetchTicketReopens.
CREATE INDEX IF NOT EXISTS idx_ticket_history_reapertura_fecha
    ON ticket_history(accion, created_at DESC);
