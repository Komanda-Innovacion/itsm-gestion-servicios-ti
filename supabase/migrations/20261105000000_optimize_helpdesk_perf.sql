-- ============================================================================
-- FASE 0 — Optimización de rendimiento del helpdesk (Postgres-first)
-- ============================================================================
-- Objetivo: reducir la latencia de la sección de tickets sin migrar a Rust y
-- sin eliminar Supabase. El frontend del helpdesk habla directo con PostgREST,
-- por lo que el camino crítico vive en Postgres (índices + RLS + folios).
--
-- Diagnóstico previo (medido con EXPLAIN ANALYZE sobre producción):
--   1) Las políticas RLS invocaban is_admin(), portal_is_support_staff() y
--      portal_client_id() POR FILA (7.380 veces por consulta). La tabla
--      `profiles` (8 filas) acumulaba 536 M de seq_scan. El listado pasó de
--      ~37 ms (sin RLS) a ~1.600 ms (con RLS) => 43x.
--   2) No existía ningún índice por status/created_at: el listado hacía
--      Seq Scan + top-N heapsort de 7.380 filas para devolver 20.
--   3) La carga de página disparaba 6 escaneos completos de `tickets`
--      (1 count exact + 1 fetch + 4 counts exact de estadísticas).
--   4) generate_ticket_number() calculaba MAX(...) sobre toda la tabla en cada
--      INSERT (420 ms) y sufría una condición de carrera bajo concurrencia.
--
-- Resultado esperado tras esta migración (medido en transacción de prueba):
--   listado 843 ms -> 6.7 ms | conteo 1.627 ms -> 3.6 ms | búsqueda 215 ms -> 8.2 ms
--
-- SEGURIDAD: la semántica de aislamiento del Portal de Soporte se preserva
-- EXACTAMENTE. Sólo cambia CÓMO se evalúa el predicado (InitPlan evaluated
-- once por consulta en lugar de una vez por fila).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0) Extensión trigram (ya instalada en la BD; se deja registrada aquí)
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- 1) ÍNDICES
-- ---------------------------------------------------------------------------
-- Listado por defecto del helpdesk: status IN ('abierto','nuevo') + ORDER BY
-- created_at DESC. Índice parcial: sólo cubre ~180 de 7.380 filas (2.4%).
CREATE INDEX IF NOT EXISTS idx_tickets_open_created_at
  ON public.tickets (created_at DESC)
  WHERE status IN ('abierto', 'nuevo');

-- Listado con filtro de estado puntual (cerrado, pendiente, ...).
CREATE INDEX IF NOT EXISTS idx_tickets_status_created_at
  ON public.tickets (status, created_at DESC);

-- Portal de Soporte: tickets del cliente.
CREATE INDEX IF NOT EXISTS idx_tickets_client_created_at
  ON public.tickets (client_id, created_at DESC)
  WHERE client_id IS NOT NULL;

-- Filtro "mis tickets" / por asignado.
CREATE INDEX IF NOT EXISTS idx_tickets_assigned_status_created_at
  ON public.tickets (assigned_to, status, created_at DESC)
  WHERE assigned_to IS NOT NULL;

-- Filtro por categoría.
CREATE INDEX IF NOT EXISTS idx_tickets_category_status_created_at
  ON public.tickets (category_id, status, created_at DESC)
  WHERE category_id IS NOT NULL;

-- Filtro por prioridad.
CREATE INDEX IF NOT EXISTS idx_tickets_priority
  ON public.tickets (priority);

-- Búsqueda por folio (patrón ILIKE '%...%'). Trigram permite usar índice GIN.
CREATE INDEX IF NOT EXISTS idx_tickets_ticket_number_trgm
  ON public.tickets USING gin (ticket_number extensions.gin_trgm_ops);

-- Búsqueda por título.
CREATE INDEX IF NOT EXISTS idx_tickets_title_trgm
  ON public.tickets USING gin (title extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- 2) RLS: forzar InitPlan (1 evaluación por consulta, no 1 por fila)
-- ---------------------------------------------------------------------------
-- Envolver las funciones de política en (SELECT ...) convierte la expresión en
-- un InitPlan: PostgreSQL la evalúa UNA vez y reutiliza el resultado para
-- todas las filas. Semántica idéntica, coste O(1) en lugar de O(n filas).
-- ---------------------------------------------------------------------------

-- 2.1) Funciones auxiliares del portal: se optimizan por dentro para que
--      portal_can_view_ticket() (usada por comentarios y adjuntos) también
--      deje de escanear profiles/helpdesk_clients por fila.
CREATE OR REPLACE FUNCTION public.portal_can_view_ticket(p_ticket_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE((
    (SELECT public.portal_is_support_staff())
    OR EXISTS (
      SELECT 1 FROM tickets t
      WHERE t.id = p_ticket_id
        AND (
          (t.client_id IS NOT NULL AND t.client_id = (SELECT public.portal_client_id()))
          OR (
            t.sender_email IS NOT NULL
            AND t.sender_email = COALESCE((SELECT auth.jwt() ->> 'email'), '')
          )
        )
    )
  ), false);
$$;

-- 2.2) tickets ------------------------------------------------------------
DROP POLICY IF EXISTS "Admins can manage all tickets" ON public.tickets;
CREATE POLICY "Admins can manage all tickets"
  ON public.tickets FOR ALL
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Technicians can create tickets" ON public.tickets;
CREATE POLICY "Technicians can create tickets"
  ON public.tickets FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_technician_or_admin()));

DROP POLICY IF EXISTS "Technicians can update tickets" ON public.tickets;
CREATE POLICY "Technicians can update tickets"
  ON public.tickets FOR UPDATE
  TO authenticated
  USING (
    (SELECT public.is_technician_or_admin())
    AND (assigned_to = (SELECT auth.uid()) OR created_by = (SELECT auth.uid()))
  )
  WITH CHECK (
    (SELECT public.is_technician_or_admin())
    AND (assigned_to = (SELECT auth.uid()) OR created_by = (SELECT auth.uid()))
  );

-- Staff ve todo; el cliente sólo sus tickets (por client_id o por sender_email).
DROP POLICY IF EXISTS "Portal: staff ve todo, clientes solo sus tickets" ON public.tickets;
CREATE POLICY "Portal: staff ve todo, clientes solo sus tickets"
  ON public.tickets FOR SELECT
  TO authenticated
  USING (
    (SELECT public.portal_is_support_staff())
    OR (client_id IS NOT NULL AND client_id = (SELECT public.portal_client_id()))
    OR (sender_email IS NOT NULL AND sender_email = COALESCE((SELECT auth.jwt() ->> 'email'), ''))
  );

-- Reapertura por cliente. Se replica el predicado de visibilidad en línea
-- (misma semántica que portal_can_view_ticket(id)) para poder usar InitPlan.
DROP POLICY IF EXISTS "Portal: cliente reabre su ticket cerrado" ON public.tickets;
CREATE POLICY "Portal: cliente reabre su ticket cerrado"
  ON public.tickets FOR UPDATE
  TO authenticated
  USING (
    (
      (SELECT public.portal_is_support_staff())
      OR (client_id IS NOT NULL AND client_id = (SELECT public.portal_client_id()))
      OR (sender_email IS NOT NULL AND sender_email = COALESCE((SELECT auth.jwt() ->> 'email'), ''))
    )
    AND status = 'cerrado'
  )
  WITH CHECK (
    (
      (SELECT public.portal_is_support_staff())
      OR (client_id IS NOT NULL AND client_id = (SELECT public.portal_client_id()))
      OR (sender_email IS NOT NULL AND sender_email = COALESCE((SELECT auth.jwt() ->> 'email'), ''))
    )
    AND status IN ('cerrado', 'abierto')
  );

-- 2.3) ticket_comments ---------------------------------------------------
DROP POLICY IF EXISTS "Admins can update ticket comments" ON public.ticket_comments;
CREATE POLICY "Admins can update ticket comments"
  ON public.ticket_comments FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can delete ticket comments" ON public.ticket_comments;
CREATE POLICY "Admins can delete ticket comments"
  ON public.ticket_comments FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Portal: staff ve todos, cliente solo su conversación pública" ON public.ticket_comments;
CREATE POLICY "Portal: staff ve todos, cliente solo su conversación pública"
  ON public.ticket_comments FOR SELECT
  TO authenticated
  USING (
    (SELECT public.portal_can_view_ticket(ticket_id))
    AND ((SELECT public.portal_is_support_staff()) OR (is_internal = false))
  );

DROP POLICY IF EXISTS "Portal: staff y cliente comentan en sus tickets" ON public.ticket_comments;
CREATE POLICY "Portal: staff y cliente comentan en sus tickets"
  ON public.ticket_comments FOR INSERT
  TO authenticated
  WITH CHECK (
    (user_id = (SELECT auth.uid()))
    AND (SELECT public.portal_can_view_ticket(ticket_id))
    AND ((SELECT public.portal_is_support_staff()) OR (is_internal = false))
  );

-- 2.4) ticket_attachments -------------------------------------------------
DROP POLICY IF EXISTS "Admins can update ticket attachments" ON public.ticket_attachments;
CREATE POLICY "Admins can update ticket attachments"
  ON public.ticket_attachments FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can delete ticket attachments" ON public.ticket_attachments;
CREATE POLICY "Admins can delete ticket attachments"
  ON public.ticket_attachments FOR DELETE
  TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Portal: staff y cliente ven adjuntos de sus tickets" ON public.ticket_attachments;
CREATE POLICY "Portal: staff y cliente ven adjuntos de sus tickets"
  ON public.ticket_attachments FOR SELECT
  TO authenticated
  USING ((SELECT public.portal_can_view_ticket(ticket_id)));

DROP POLICY IF EXISTS "Portal: staff y cliente suben adjuntos a sus tickets" ON public.ticket_attachments;
CREATE POLICY "Portal: staff y cliente suben adjuntos a sus tickets"
  ON public.ticket_attachments FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.portal_can_view_ticket(ticket_id)));

-- 2.5) ticket_tasks ------------------------------------------------------
DROP POLICY IF EXISTS "Portal: staff gestiona tareas de tickets" ON public.ticket_tasks;
CREATE POLICY "Portal: staff gestiona tareas de tickets"
  ON public.ticket_tasks FOR ALL
  TO authenticated
  USING ((SELECT public.portal_is_support_staff()))
  WITH CHECK ((SELECT public.portal_is_support_staff()));

-- 2.6) helpdesk_clients --------------------------------------------------
DROP POLICY IF EXISTS "Admins can manage helpdesk clients" ON public.helpdesk_clients;
CREATE POLICY "Admins can manage helpdesk clients"
  ON public.helpdesk_clients FOR ALL
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Authenticated users can view helpdesk clients" ON public.helpdesk_clients;
CREATE POLICY "Authenticated users can view helpdesk clients"
  ON public.helpdesk_clients FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "Portal: staff ve clientes, cliente solo su propio registro" ON public.helpdesk_clients;
CREATE POLICY "Portal: staff ve clientes, cliente solo su propio registro"
  ON public.helpdesk_clients FOR SELECT
  TO authenticated
  USING (
    (SELECT public.portal_is_support_staff())
    OR (id = (SELECT public.portal_client_id()))
  );

-- ---------------------------------------------------------------------------
-- 3) FOLIOS: secuencia de Postgres en lugar de MAX() sobre toda la tabla
-- ---------------------------------------------------------------------------
-- generate_ticket_number() hacía MAX(CAST(SUBSTRING(ticket_number FROM 5)))
-- sobre las 7.380 filas en CADA INSERT (420 ms) y generaba folios duplicados
-- si dos inserts concurrentes leían el mismo MAX. Una SEQUENCE resuelve ambas
-- cosas: O(1) y sin condición de carrera.
CREATE SEQUENCE IF NOT EXISTS public.ticket_number_seq
  AS BIGINT
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  NO MAXVALUE
  CACHE 1;

-- Posiciona la secuencia por encima del folio más alto existente (TCK-007762),
-- sin bajar nunca el valor si la migración se re-aplica.
DO $$
DECLARE
  v_max_folio BIGINT;
  v_seq_last  BIGINT;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(ticket_number FROM 5) AS BIGINT)), 0)
    INTO v_max_folio
    FROM public.tickets
   WHERE ticket_number ~ '^TCK-[0-9]+$';

  SELECT last_value INTO v_seq_last FROM public.ticket_number_seq;

  IF v_max_folio > v_seq_last THEN
    PERFORM setval('public.ticket_number_seq', v_max_folio, true);
  END IF;
END;
$$;

-- Se conserva el formato EXACTO: 'TCK-' + LPAD(numero, 6, '0').
CREATE OR REPLACE FUNCTION public.generate_ticket_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  next_number BIGINT;
BEGIN
  next_number := nextval('public.ticket_number_seq');
  NEW.ticket_number := 'TCK-' || LPAD(next_number::TEXT, 6, '0');
  RETURN NEW;
END;
$function$;

-- ---------------------------------------------------------------------------
-- 4) RPC de estadísticas: 4 COUNT(*) exactos -> 1 sola query con FILTER
-- ---------------------------------------------------------------------------
-- El frontend pedía 4 conteos exactos en paralelo (4 escaneos completos de
-- tickets por carga de página). Esta función los colapsa en un único
-- aggregate con FILTER. Es SECURITY INVOKER a propósito: las políticas RLS
-- de `tickets` se aplican igual, respetando el aislamiento por cliente.
CREATE OR REPLACE FUNCTION public.ticket_stats()
RETURNS TABLE (
  total   BIGINT,
  nuevos  BIGINT,
  abiertos BIGINT,
  cerrados BIGINT
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT
    count(*) FILTER (WHERE status IN ('abierto', 'nuevo'))::BIGINT,
    count(*) FILTER (WHERE status = 'nuevo')::BIGINT,
    count(*) FILTER (WHERE status IN ('abierto', 'pendiente'))::BIGINT,
    count(*) FILTER (WHERE status = 'cerrado')::BIGINT
  FROM public.tickets;
$$;

-- ---------------------------------------------------------------------------
-- 5) Estadísticas del planificador (la tabla arrastraba 16% de tuplas muertas)
-- ---------------------------------------------------------------------------
ANALYZE public.tickets;
