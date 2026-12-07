-- ============================================================================
-- Índices para las claves foráneas restantes
-- ============================================================================
-- Tercera tanda: completa la indexación de las claves foráneas de las tablas
-- con volumen real. PostgreSQL no crea índices automáticamente sobre las
-- columnas de FK, y su ausencia obliga a un Seq Scan de la tabla hija
-- completa cada vez que se borra o actualiza la fila padre.
--
-- FKs cubiertas en las migraciones anteriores:
--   tickets.created_by, tickets.merged_into, ticket_comments.user_id,
--   ticket_history.user_id, ticket_history.comment_id,
--   ticket_notifications.ticket_id
--
-- FKs que quedaban pendientes en tablas con volumen:
--   assets.location_id, assets.purchase_id, toner_tracking.purchase_id,
--   newsletter_recipients.client_id, newsletter_feedback.recipient_id
-- ============================================================================

-- Inventario: activos vinculados a una ubicación y a una compra.
CREATE INDEX IF NOT EXISTS idx_assets_location_id
    ON public.assets (location_id);

CREATE INDEX IF NOT EXISTS idx_assets_purchase_id
    ON public.assets (purchase_id);

-- Tóneres: consumos registrados contra una compra.
CREATE INDEX IF NOT EXISTS idx_toner_tracking_purchase_id
    ON public.toner_tracking (purchase_id);

-- Newsletters: destinatario asociado a un cliente del helpdesk.
CREATE INDEX IF NOT EXISTS idx_newsletter_recipients_client_id
    ON public.newsletter_recipients (client_id);

-- Newsletters: feedback asociado a un destinatario concreto.
CREATE INDEX IF NOT EXISTS idx_newsletter_feedback_recipient_id
    ON public.newsletter_feedback (recipient_id);

-- ---------------------------------------------------------------------------
-- Estadísticas del planificador
-- ---------------------------------------------------------------------------
ANALYZE public.assets;
ANALYZE public.toner_tracking;
ANALYZE public.newsletter_recipients;
ANALYZE public.newsletter_feedback;
