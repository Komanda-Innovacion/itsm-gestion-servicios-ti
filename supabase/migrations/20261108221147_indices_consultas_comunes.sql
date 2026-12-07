-- ============================================================================
-- Índices para las consultas más comunes
-- ============================================================================
-- Diagnóstico previo (medido contra producción, proyecto oveqaxavcsskanbsrrzx):
--
--   1) Las tablas `assets`, `purchases`, `knowledge_articles`, `meeting_minutes`
--      y `meeting_agenda_items` sólo tenían su índice PRIMARY KEY. Todos los
--      listados del frontend filtran + ordenan + paginan sobre esas columnas,
--      por lo que cada carga de página resolvía Seq Scan + Sort.
--   2) `audit_log` (3.434 filas) se consulta por (entity_type, entity_id)
--      ordenando por timestamp DESC, y por `username ILIKE '%texto%'`. El
--      índice existente no incluía la columna de orden y la búsqueda textual
--      no tenía soporte de trigram.
--   3) Varias claves foráneas sobre tablas grandes NO estaban indexadas.
--      Esto obliga a escanear la tabla hija completa en cada DELETE/UPDATE
--      del padre. El caso más grave: `ticket_notifications.ticket_id`
--      (3,6 MB), que `deleteTicket()` borra en cascada con
--      `DELETE ... WHERE ticket_id = ?` => Seq Scan sobre 3,6 MB por ticket
--      eliminado.
--   4) `newsletter_recipients` y `newsletter_feedback` se listan por
--      newsletter_id ordenando por created_at DESC; el índice actual sólo
--      cubría la primera columna y obligaba a un Sort en memoria.
--
-- Criterio de diseño:
--   - Índices compuestos ordenados por (filtro..., columna_de_orden) para que
--     el planner pueda devolver las filas ya ordenadas y evitar el Sort.
--   - Índices parciales (WHERE ... IS NOT NULL) para las FKs opcionales, que
--     reducen el tamaño del índice y lo hacen más selectivo.
--   - Trigram (pg_trgm) únicamente donde hay búsqueda textual con ILIKE
--     sobre columnas de texto real. La extensión ya vive en el esquema
--     `extensions` y sus índices conviven con los GIN ya existentes en
--     `tickets`.
--   - No se indexan catálogos diminutos (profiles: 8 filas, suppliers: 11,
--     endpoints: 32, predefined_responses) donde un Seq Scan es más barato
--     que cualquier acceso por índice.
--
-- Nota: se usa CREATE INDEX (no CONCURRENTLY) porque la migración se ejecuta
-- dentro de una transacción y las tablas afectadas son pequeñas (máximo
-- 21.212 filas en ticket_comments); el bloqueo es de milisegundos.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) assets — módulo de Inventario
-- ---------------------------------------------------------------------------
-- fetchAssetsPage() / fetchFilteredAssets(): filtro por tipo de equipo,
-- unidad de negocio y estado, con ORDER BY created_at DESC y paginación.
CREATE INDEX IF NOT EXISTS idx_assets_status_created_at
    ON public.assets (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_assets_business_unit_status_created_at
    ON public.assets (business_unit_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_assets_equipment_type_created_at
    ON public.assets (equipment_type_id, created_at DESC);

-- fetchRecentAssets() y fetchAssetStatsWithTrends(): rango sobre created_at
-- con ORDER BY created_at DESC LIMIT.
CREATE INDEX IF NOT EXISTS idx_assets_created_at_desc
    ON public.assets (created_at DESC);

-- Búsqueda del inventario: description / serial_number / brand / model con
-- ILIKE '%texto%' sobre las cuatro columnas a la vez.
CREATE INDEX IF NOT EXISTS idx_assets_serial_number_trgm
    ON public.assets USING gin (serial_number extensions.gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_assets_description_trgm
    ON public.assets USING gin (description extensions.gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_assets_brand_trgm
    ON public.assets USING gin (brand extensions.gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_assets_model_trgm
    ON public.assets USING gin (model extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- 2) purchases — módulo de Compras
-- ---------------------------------------------------------------------------
-- purchaseStatsService / purchaseAnalyticsService / predictionService /
-- tonerAnalyticsService: más de 10 agregaciones filtran por rango de fechas
-- en la columna `date`.
CREATE INDEX IF NOT EXISTS idx_purchases_date
    ON public.purchases (date DESC);

-- JOIN con suppliers(name) y agrupación por proveedor.
CREATE INDEX IF NOT EXISTS idx_purchases_supplier_date
    ON public.purchases (supplier_id, date DESC);

-- ---------------------------------------------------------------------------
-- 3) audit_log — Auditoría (3.434 filas)
-- ---------------------------------------------------------------------------
-- getHistory(): WHERE entity_type = ? AND entity_id = ? ORDER BY timestamp DESC
-- El índice anterior (entity_type, entity_id) no cubría el orden.
CREATE INDEX IF NOT EXISTS idx_audit_entity_timestamp
    ON public.audit_log (entity_type, entity_id, "timestamp" DESC);

DROP INDEX IF EXISTS public.idx_audit_entity;

-- search(): WHERE username ILIKE '%texto%'
CREATE INDEX IF NOT EXISTS idx_audit_username_trgm
    ON public.audit_log USING gin (username extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- 4) Newsletters — listados por newsletter con orden cronológico
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_newsletter_recipients_newsletter_created_at
    ON public.newsletter_recipients (newsletter_id, created_at DESC);

DROP INDEX IF EXISTS public.idx_newsletter_recipients_newsletter;

CREATE INDEX IF NOT EXISTS idx_newsletter_feedback_newsletter_created_at
    ON public.newsletter_feedback (newsletter_id, created_at DESC);

DROP INDEX IF EXISTS public.idx_newsletter_feedback_newsletter;

-- ---------------------------------------------------------------------------
-- 5) Claves foráneas sin índice sobre tablas con volumen
-- ---------------------------------------------------------------------------
-- ticket_notifications (3,6 MB): deleteTicket() borra en cascada por
-- ticket_id. Sin índice, cada borrado escaneaba los 3,6 MB completos.
CREATE INDEX IF NOT EXISTS idx_ticket_notifications_ticket_id
    ON public.ticket_notifications (ticket_id);

-- ticket_comments (21.212 filas): FK user_id -> profiles
CREATE INDEX IF NOT EXISTS idx_ticket_comments_user_id
    ON public.ticket_comments (user_id);

-- ticket_history (7.015 filas): FKs user_id y comment_id
CREATE INDEX IF NOT EXISTS idx_ticket_history_user_id
    ON public.ticket_history (user_id);

CREATE INDEX IF NOT EXISTS idx_ticket_history_comment_id
    ON public.ticket_history (comment_id);

-- tickets (7.417 filas): FKs created_by y merged_into (auto-referencia)
CREATE INDEX IF NOT EXISTS idx_tickets_created_by
    ON public.tickets (created_by);

CREATE INDEX IF NOT EXISTS idx_tickets_merged_into
    ON public.tickets (merged_into)
    WHERE merged_into IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 6) knowledge_articles — Base de conocimiento
-- ---------------------------------------------------------------------------
-- fetchArticlesPage(): filtro por published / category_id, búsqueda por
-- título y orden por created_at o por vistas.
CREATE INDEX IF NOT EXISTS idx_knowledge_articles_published_created_at
    ON public.knowledge_articles (published, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_knowledge_articles_category_id
    ON public.knowledge_articles (category_id);

CREATE INDEX IF NOT EXISTS idx_knowledge_articles_views
    ON public.knowledge_articles (views DESC);

CREATE INDEX IF NOT EXISTS idx_knowledge_articles_title_trgm
    ON public.knowledge_articles USING gin (title extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- 7) meeting_minutes / meeting_agenda_items / meeting_action_items
-- ---------------------------------------------------------------------------
-- Listado de minutas: filtro por status y series_id, rango de fechas y
-- búsqueda por título, siempre con ORDER BY date DESC.
CREATE INDEX IF NOT EXISTS idx_meeting_minutes_date
    ON public.meeting_minutes (date DESC);

CREATE INDEX IF NOT EXISTS idx_meeting_minutes_status_date
    ON public.meeting_minutes (status, date DESC);

CREATE INDEX IF NOT EXISTS idx_meeting_minutes_series_date
    ON public.meeting_minutes (series_id, date DESC);

CREATE INDEX IF NOT EXISTS idx_meeting_minutes_title_trgm
    ON public.meeting_minutes USING gin (title extensions.gin_trgm_ops);

-- Agenda embebida en el detalle de la minuta: ORDER BY sort_order.
CREATE INDEX IF NOT EXISTS idx_meeting_agenda_items_meeting_sort
    ON public.meeting_agenda_items (meeting_id, sort_order);

-- Acciones de la minuta: ORDER BY created_at.
CREATE INDEX IF NOT EXISTS idx_meeting_action_items_meeting_created_at
    ON public.meeting_action_items (meeting_id, created_at);

-- ---------------------------------------------------------------------------
-- 8) toner_tracking — tóneres
-- ---------------------------------------------------------------------------
-- Último tóner instalado por impresora y consumos por unidad de negocio,
-- ambos ordenados por depletion_date DESC.
CREATE INDEX IF NOT EXISTS idx_toner_tracking_printer_depletion
    ON public.toner_tracking (printer_asset_id, depletion_date DESC);

CREATE INDEX IF NOT EXISTS idx_toner_tracking_business_unit_depletion
    ON public.toner_tracking (business_unit_id, depletion_date DESC);

-- ---------------------------------------------------------------------------
-- 9) Estadísticas del planificador
-- ---------------------------------------------------------------------------
-- Las tablas arrastraban estadísticas obsoletas (reltuples = -1), por lo que
-- el planner estimaba mal la cardinalidad tras crear los índices nuevos.
ANALYZE public.assets;
ANALYZE public.purchases;
ANALYZE public.audit_log;
ANALYZE public.newsletter_recipients;
ANALYZE public.newsletter_feedback;
ANALYZE public.ticket_notifications;
ANALYZE public.ticket_comments;
ANALYZE public.ticket_history;
ANALYZE public.tickets;
ANALYZE public.knowledge_articles;
ANALYZE public.meeting_minutes;
ANALYZE public.meeting_agenda_items;
ANALYZE public.meeting_action_items;
ANALYZE public.toner_tracking;
