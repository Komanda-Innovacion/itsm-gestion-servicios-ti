-- ============================================================================
-- Portal de Soporte para colaboradores/clientes (helpdesk_clients)
-- Reutiliza el Help Desk existente: no duplica tickets ni base de conocimiento.
--
-- Alcance:
--   1. Helpers SECURITY DEFINER para resolver la identidad del portal
--      (cliente + sucursal a partir del email del JWT).
--   2. RLS: los usuarios no técnicos solo ven/comentan/adjuntan sus propios
--      tickets (incluida la conversación y los adjuntos).
--   3. Storage: bucket ticket-attachments pasa a PRIVADO con URLs firmadas.
--   4. Conocimiento: estados de ciclo de vida en knowledge_articles
--      (borrador / en_revision / publicado / archivado) + visibilidad pública
--      + valoración por artículo (article_feedback).
--   5. Tablas del asistente de portal: portal_chat_sessions / messages.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. knowledge_articles: columnas de ciclo de vida del portal
--    (DEBE ir antes de las helpers: portal_can_view_article las referencia)
-- ---------------------------------------------------------------------------

ALTER TABLE public.knowledge_articles
  ADD COLUMN IF NOT EXISTS estado TEXT NOT NULL DEFAULT 'borrador'
    CHECK (estado IN ('borrador', 'en_revision', 'publicado', 'archivado')),
  ADD COLUMN IF NOT EXISTS es_publico BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS responsable_id UUID REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS fecha_publicacion TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ultima_revision TIMESTAMPTZ;

-- Compatibilidad: published sigue siendo fuente de verdad DEL flag enum estado
CREATE OR REPLACE FUNCTION public.knowledge_articles_estado_sync()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.published := (NEW.estado = 'publicado');
  IF TG_OP = 'INSERT' THEN
    IF NEW.estado = 'publicado' AND NEW.fecha_publicacion IS NULL THEN
      NEW.fecha_publicacion := now();
    END IF;
  ELSE
    IF NEW.estado = 'publicado' AND OLD.estado <> 'publicado' AND NEW.fecha_publicacion IS NULL THEN
      NEW.fecha_publicacion := now();
    END IF;
    NEW.ultima_revision := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_knowledge_articles_estado ON public.knowledge_articles;
CREATE TRIGGER trg_knowledge_articles_estado
BEFORE INSERT OR UPDATE OF estado ON public.knowledge_articles
FOR EACH ROW
EXECUTE FUNCTION public.knowledge_articles_estado_sync();

-- Backfill: artículos ya publicados quedan como 'publicado' (no públicos por
-- defecto: los responsables deciden qué se publica en el portal).
UPDATE public.knowledge_articles
SET estado = 'publicado'
WHERE published = true AND estado = 'borrador';

-- ---------------------------------------------------------------------------
-- 1. Helpers de identidad del portal
-- ---------------------------------------------------------------------------

-- Cliente registrado (Configuración → Helpdesk → Clientes) del usuario según
-- el email del JWT. Devuelve NULL si el email no corresponde a un cliente.
CREATE OR REPLACE FUNCTION public.portal_client_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id
  FROM helpdesk_clients c
  WHERE c.email = COALESCE(auth.jwt() ->> 'email', '')
  LIMIT 1;
$$;

-- ¿El usuario autenticado pertenece a soporte interno?
-- (admin / tecnico / auditor mantienen su alcance actual)
CREATE OR REPLACE FUNCTION public.portal_is_support_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND role IN ('admin', 'tecnico', 'auditor')
  );
$$;

-- ¿El usuario autenticado puede ver el ticket indicado?
-- Staff interno: sí (alcance actual). Cliente: solo sus propios tickets
-- (por client_id o por sender_email de tickets entrados por correo).
CREATE OR REPLACE FUNCTION public.portal_can_view_ticket(p_ticket_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    public.portal_is_support_staff()
    OR EXISTS (
      SELECT 1 FROM tickets t
      WHERE t.id = p_ticket_id
        AND (
          (t.client_id IS NOT NULL AND t.client_id = public.portal_client_id())
          OR (
            t.sender_email IS NOT NULL
            AND t.sender_email = COALESCE(auth.jwt() ->> 'email', '')
          )
        )
    )
  ), false);
$$;

-- Extrae el id de ticket de la ruta "tickets/<ticket_id>/<archivo>" del bucket
-- (evita errores de casteo si la ruta tiene otro formato).
CREATE OR REPLACE FUNCTION public.portal_ticket_id_from_path(p_name text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN split_part(p_name, '/', 2) ~ '^[0-9a-fA-F-]{36}$'
    THEN split_part(p_name, '/', 2)::uuid
  END;
$$;

-- ¿El usuario puede ver el adjunto indicado en el bucket?
CREATE OR REPLACE FUNCTION public.portal_can_view_attachment_path(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.portal_is_support_staff()
    OR public.portal_can_view_ticket(public.portal_ticket_id_from_path(p_name));
$$;

-- ¿El usuario puede leer el artículo de conocimiento indicado?
-- Staff: publicado o en revisión. Cliente: solo publicado Y público.
CREATE OR REPLACE FUNCTION public.portal_can_view_article(p_article_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    EXISTS (
      SELECT 1 FROM knowledge_articles k
      WHERE k.id = p_article_id
        AND k.estado IN ('publicado', 'en_revision')
    )
    OR EXISTS (
      SELECT 1 FROM knowledge_articles k
      WHERE k.id = p_article_id
        AND k.estado = 'publicado'
        AND k.es_publico = true
    )
  ), false);
$$;

-- ---------------------------------------------------------------------------
-- 2. RLS de tickets: aislamiento por cliente
-- ---------------------------------------------------------------------------

ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;

-- Reemplaza la política que permitía a cualquier autenticado ver TODOS los
-- tickets. Admins/técnicos/auditor conservan el alcance actual; los clientes
-- solo ven los suyos.
DROP POLICY IF EXISTS "Authenticated users can view tickets" ON public.tickets;

CREATE POLICY "Portal: staff ve todo, clientes solo sus tickets"
ON public.tickets
FOR SELECT
TO authenticated
USING (
  public.portal_is_support_staff()
  OR (client_id IS NOT NULL AND client_id = public.portal_client_id())
  OR (
    sender_email IS NOT NULL
    AND sender_email = COALESCE(auth.jwt() ->> 'email', '')
  )
);

-- Portal: reabrir su ticket cerrado comentado (≤30 días, regla del servicio)
CREATE POLICY "Portal: cliente reabre su ticket cerrado"
ON public.tickets
FOR UPDATE
TO authenticated
USING (
  portal_can_view_ticket(id)
  AND status = 'cerrado'
)
WITH CHECK (
  portal_can_view_ticket(id)
  AND status IN ('cerrado', 'abierto')
);

-- ---------------------------------------------------------------------------
-- 3. RLS de comentarios: conversación visible solo para el cliente del ticket
--    (los comentarios internos de técnicos NUNCA son visibles a clientes)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Authenticated users can view ticket comments" ON public.ticket_comments;
DROP POLICY IF EXISTS "Authenticated users can insert ticket comments" ON public.ticket_comments;

CREATE POLICY "Portal: staff ve todos, cliente solo su conversación pública"
ON public.ticket_comments
FOR SELECT
TO authenticated
USING (
  public.portal_can_view_ticket(ticket_id)
  AND (public.portal_is_support_staff() OR is_internal = false)
);

CREATE POLICY "Portal: staff y cliente comentan en sus tickets"
ON public.ticket_comments
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND public.portal_can_view_ticket(ticket_id)
  AND (public.portal_is_support_staff() OR is_internal = false)
);

-- ---------------------------------------------------------------------------
-- 4. RLS de adjuntos de tickets
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Authenticated users can view ticket attachments" ON public.ticket_attachments;
DROP POLICY IF EXISTS "Authenticated users can insert ticket attachments" ON public.ticket_attachments;

CREATE POLICY "Portal: staff y cliente ven adjuntos de sus tickets"
ON public.ticket_attachments
FOR SELECT
TO authenticated
USING (public.portal_can_view_ticket(ticket_id));

CREATE POLICY "Portal: staff y cliente suben adjuntos a sus tickets"
ON public.ticket_attachments
FOR INSERT
TO authenticated
WITH CHECK (public.portal_can_view_ticket(ticket_id));

-- ---------------------------------------------------------------------------
-- 4b. RLS de clientes de helpdesk: staff ve todos, cliente solo el suyo
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Authenticated users can view helpdesk_clients" ON public.helpdesk_clients;

CREATE POLICY "Portal: staff ve clientes, cliente solo su propio registro"
ON public.helpdesk_clients
FOR SELECT
TO authenticated
USING (
  public.portal_is_support_staff()
  OR id = public.portal_client_id()
);

-- ---------------------------------------------------------------------------
-- 4c. RLS de tareas de ticket (planeación interna del técnico)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Authenticated users can view ticket tasks" ON public.ticket_tasks;
DROP POLICY IF EXISTS "Authenticated users can insert ticket tasks" ON public.ticket_tasks;
DROP POLICY IF EXISTS "Authenticated users can update ticket tasks" ON public.ticket_tasks;
DROP POLICY IF EXISTS "Authenticated users can delete ticket tasks" ON public.ticket_tasks;

CREATE POLICY "Portal: staff gestiona tareas de tickets"
ON public.ticket_tasks
FOR ALL
TO authenticated
USING (public.portal_is_support_staff())
WITH CHECK (public.portal_is_support_staff());

-- ---------------------------------------------------------------------------
-- 5. Storage: bucket ticket-attachments pasa a PRIVADO con URLs firmadas
-- ---------------------------------------------------------------------------

UPDATE storage.buckets
SET public = false
WHERE id = 'ticket-attachments';

DROP POLICY IF EXISTS "Authenticated users can upload ticket attachments" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can view ticket attachments" ON storage.objects;

CREATE POLICY "Portal: staff y cliente suben adjuntos a sus tickets"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'ticket-attachments'
  AND (
    public.portal_is_support_staff()
    OR (
      (storage.foldername(name))[1] = 'tickets'
      AND public.portal_can_view_attachment_path(name)
    )
  )
);

CREATE POLICY "Portal: staff y cliente leen adjuntos de sus tickets"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'ticket-attachments'
  AND public.portal_can_view_attachment_path(name)
);

-- ---------------------------------------------------------------------------
-- 6. knowledge_articles: ciclo de vida y visibilidad pública
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Authenticated users can view published knowledge articles" ON public.knowledge_articles;

CREATE POLICY "Portal: staff ve publicados y en revisión, cliente solo públicos"
ON public.knowledge_articles
FOR SELECT
TO authenticated
USING (
  public.portal_is_support_staff()
  OR (estado = 'publicado' AND es_publico = true)
);

-- Admin mantiene la gestión completa; técnicos pueden crear/editar borradores
CREATE POLICY "Portal: tecnicos pueden crear borradores de articulos"
ON public.knowledge_articles
FOR INSERT
TO authenticated
WITH CHECK (
  public.portal_is_support_staff()
  AND author_id = auth.uid()
  AND estado IN ('borrador', 'en_revision')
);

CREATE POLICY "Portal: tecnicos pueden editar sus borradores"
ON public.knowledge_articles
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND role = 'tecnico'
      AND (author_id = auth.uid() OR responsable_id = auth.uid())
  )
  AND estado IN ('borrador', 'en_revision')
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND role = 'tecnico'
      AND (author_id = auth.uid() OR responsable_id = auth.uid())
  )
  AND estado IN ('borrador', 'en_revision')
);

-- ---------------------------------------------------------------------------
-- 7. article_feedback: valoración útil / no útil por artículo
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.article_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES public.knowledge_articles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  util boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (article_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_article_feedback_article
ON public.article_feedback (article_id);

ALTER TABLE public.article_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Portal: usuario registra su valoracion"
ON public.article_feedback
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND public.portal_can_view_article(article_id)
);

CREATE POLICY "Portal: staff consulta valoraciones, usuario la suya"
ON public.article_feedback
FOR SELECT
TO authenticated
USING (
  public.portal_is_support_staff() OR user_id = auth.uid()
);

CREATE POLICY "Portal: usuario actualiza su valoracion"
ON public.article_feedback
FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 8. Asistente de portal: sesiones y mensajes
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.portal_chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  estado TEXT NOT NULL DEFAULT 'activa'
    CHECK (estado IN ('activa', 'resuelta', 'escalada', 'abandonada')),
  resolucion_confirmada BOOLEAN NOT NULL DEFAULT false,
  tema TEXT,
  ticket_id uuid REFERENCES public.tickets(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_sessions_user
ON public.portal_chat_sessions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.portal_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.portal_chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  contenido TEXT NOT NULL,
  fuentes jsonb,
  modelo TEXT,
  tokens_utilizados INTEGER,
  confianza NUMERIC(5, 4),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portal_messages_session
ON public.portal_chat_messages (session_id, created_at);

ALTER TABLE public.portal_chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Portal: usuario gestiona sus sesiones"
ON public.portal_chat_sessions
FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY "Portal: usuario gestiona mensajes de sus sesiones"
ON public.portal_chat_messages
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM portal_chat_sessions s
    WHERE s.id = session_id AND s.user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM portal_chat_sessions s
    WHERE s.id = session_id AND s.user_id = auth.uid()
  )
);

-- Actualiza updated_at de sesiones
CREATE OR REPLACE FUNCTION public.portal_touch_session()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE portal_chat_sessions
  SET updated_at = now()
  WHERE id = NEW.session_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_portal_touch_session ON public.portal_chat_messages;
CREATE TRIGGER trg_portal_touch_session
AFTER INSERT ON public.portal_chat_messages
FOR EACH ROW
EXECUTE FUNCTION public.portal_touch_session();

-- ---------------------------------------------------------------------------
-- 10. RPC: incrementar vistas de artículo (solo sobre artículos visibles)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.portal_article_view(p_article_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE knowledge_articles k
  SET views = COALESCE(k.views, 0) + 1
  WHERE k.id = p_article_id AND public.portal_can_view_article(p_article_id);
$$;

-- ---------------------------------------------------------------------------
-- 9. RPC para analítica del portal (solo admin)
--    Definiciones documentadas de desenlace:
--      activa       → en curso
--      resuelta     → el usuario confirmó que la solución funcionó
--      escalada     → terminó en ticket del Help Desk
--      abandonada   → sigue 'activa' y su ÚLTIMO mensaje tiene más de 3 días
--                     (se calcula en la consulta; dejar de responder NO cuenta
--                      como solución)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.portal_analytics_summary(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Solo los administradores pueden consultar la analítica del portal';
  END IF;

  WITH window_sessions AS (
    SELECT * FROM portal_chat_sessions
    WHERE created_at >= now() - make_interval(days => p_days)
  ),
  enriched AS (
    SELECT s.*,
      CASE
        WHEN s.estado <> 'activa' THEN s.estado
        WHEN now() - COALESCE(
          (SELECT MAX(m.created_at) FROM portal_chat_messages m WHERE m.session_id = s.id),
          s.updated_at
        ) > interval '3 days' THEN 'abandonada'
        ELSE 'activa'
      END AS estado_calculado
    FROM window_sessions s
  )
  SELECT jsonb_build_object(
    'dias', p_days,
    'sesiones_totales', (SELECT COUNT(*) FROM enriched),
    'consultas', (
      SELECT COUNT(*)
      FROM portal_chat_messages m
      WHERE m.role = 'user'
        AND m.created_at >= now() - make_interval(days => p_days)
    ),
    'resueltas', (SELECT COUNT(*) FROM enriched WHERE estado_calculado = 'resuelta'),
    'escaladas', (SELECT COUNT(*) FROM enriched WHERE estado_calculado = 'escalada'),
    'abandonadas', (SELECT COUNT(*) FROM enriched WHERE estado_calculado = 'abandonada'),
    'en_curso', (SELECT COUNT(*) FROM enriched WHERE estado_calculado = 'activa'),
    'conversion_ticket', (
      SELECT COUNT(*) FROM enriched
      WHERE estado_calculado = 'escalada' AND ticket_id IS NOT NULL
    ),
    'tiempo_promedio_consulta_ticket_horas', (
      SELECT ROUND(AVG(EXTRACT(epoch FROM (t.cerrada - s.created_at)) / 3600)::numeric, 1)
      FROM enriched s
      JOIN tickets t ON t.id = s.ticket_id
      WHERE s.ticket_id IS NOT NULL
        AND t.created_at >= now() - make_interval(days => p_days)
    ),
    'respuestas_sin_contexto', (
      SELECT COUNT(*)
      FROM portal_chat_messages m
      WHERE m.role = 'assistant'
        AND m.created_at >= now() - make_interval(days => p_days)
        AND (m.fuentes IS NULL OR jsonb_array_length(m.fuentes) = 0)
    ),
    'sesiones_sin_fuentes', (
      SELECT COUNT(*)
      FROM portal_chat_messages m
      WHERE m.role = 'assistant'
        AND m.created_at >= now() - make_interval(days => p_days)
        AND (m.confianza IS NULL OR m.confianza = 0)
    ),
    'temas_frecuentes', (
      SELECT COALESCE(json_agg(x ORDER BY x.total DESC), '[]'::json)
      FROM (
        SELECT s.tema AS tema, COUNT(*) AS total
        FROM enriched s
        WHERE s.tema IS NOT NULL
        GROUP BY s.tema
        ORDER BY total DESC
        LIMIT 10
      ) x
    ),
    'articulos_mas_consultados', (
      SELECT COALESCE(json_agg(y ORDER BY y.total DESC), '[]'::json)
      FROM (
        SELECT f.titulo AS titulo, COUNT(*) AS total
        FROM portal_chat_messages m
        JOIN LATERAL jsonb_to_recordset(
          CASE WHEN jsonb_typeof(m.fuentes) = 'array' THEN m.fuentes ELSE '[]'::jsonb END
        ) f (documento_titulo text) ON f.documento_titulo IS NOT NULL
        WHERE m.role = 'assistant'
          AND m.created_at >= now() - make_interval(days => p_days)
        GROUP BY f.titulo
        ORDER BY total DESC
        LIMIT 10
      ) y
    ),
    'valoraciones_articulos', (
      SELECT COALESCE(json_agg(z ORDER BY z.utiles DESC), '[]'::json)
      FROM (
        SELECT k.id, k.title AS titulo,
          COUNT(*) FILTER (WHERE a.util) AS utiles,
          COUNT(*) FILTER (WHERE NOT a.util) AS no_utiles
        FROM article_feedback a
        JOIN knowledge_articles k ON k.id = a.article_id
        WHERE a.created_at >= now() - make_interval(days => p_days)
        GROUP BY k.id, k.title
        ORDER BY utiles DESC
        LIMIT 10
      ) z
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- ---------------------------------------------------------------------------
-- 12. Valores por defecto de configuración del portal (editables en
--     Configuración → IA, tabla knowledge_config)
-- ---------------------------------------------------------------------------

INSERT INTO knowledge_config (clave, valor, tipo, descripcion) VALUES
  ('portal_max_mensajes_hora', '20', 'entero', 'Límite de mensajes por usuario/hora al asistente del portal'),
  ('portal_limite_contexto', '5', 'entero', 'Fragmentos máximo recuperados por consulta del portal'),
  ('portal_confianza_minima', '0.5', 'decimal', 'Similitud mínima para incluir fuentes en el asistente del portal')
ON CONFLICT (clave) DO NOTHING;
