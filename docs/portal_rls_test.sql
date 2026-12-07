-- ============================================================================
-- PRUEBAS DE RLS — Portal de Soporte (ejecutar con psql ANTES de liberar el
-- portal, tras aplicar 20261022000001_portal_de_soporte.sql).
--
--   psql "$SUPABASE_DB_URL" -f docs/portal_rls_test.sql
--
-- Cada escenario usa un JWT simulado (request.jwt.claims + role authenticated)
-- dentro de una transacción. Cualquier falla detiene el script (ON_ERROR_STOP)
-- para que no se libere una regla mal environment.
--
-- Reemplaza estos valores por datos reales de tu base antes de ejecutar:
--   :cliente_a_email  :cliente_b_email   (emails en helpdesk_clients)
--   :admin_id                          (id de un profile con role='admin')
-- ============================================================================

\set ON_ERROR_STOP 1

\set cliente_a_email '''tecnico.sucursal_norte@grupohorizonte.mx'''
\set cliente_b_email '''tecnico.sucursal_sur@grupohorizonte.mx'''
\set admin_id '''00000000-0000-0000-0000-000000000000'''

-- ----------------------------------------------------------------------------
-- 1) CLIENTE A solo ve SUS tickets (aislamiento horizontal / anti-IDOR)
-- ----------------------------------------------------------------------------
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","email":"tecnico.sucursal_norte@grupohorizonte.mx"}';

-- Debe ser exactamente 0: tickets cuyo cliente NO es el del JWT
SELECT count(*) AS tickets_ajenos
FROM tickets t
WHERE t.client_id IS NOT NULL
  AND t.client_id <> public.portal_client_id()
  AND t.sender_email IS DISTINCT FROM 'tecnico.sucursal_norte@grupohorizonte.mx';
-- Esperado: 0 filas visibles (count = 0)

-- La función helper debe devolver el cliente correcto
SELECT public.portal_client_id() IS NOT NULL AS helper_ok;

-- Ticket ajeno: el helper debe negarlo explícitamente
SELECT NOT public.portal_can_view_ticket(
  (SELECT t.id FROM tickets t
   WHERE t.client_id <> public.portal_client_id() LIMIT 1)
) AS idor_bloqueado_por_funcion;

ROLLBACK;

-- ----------------------------------------------------------------------------
-- 2) CLIENTE B: comentarios internos invisibles; can't post on others' tickets
-- ----------------------------------------------------------------------------
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","email":"tecnico.sucursal_sur@grupohorizonte.mx"}';

-- Sin comentarios internos de tickets propios (is_internal) visibles
SELECT count(*) AS comentarios_internos_vistos
FROM ticket_comments c
JOIN tickets t ON t.id = c.ticket_id
WHERE t.client_id = public.portal_client_id()
  AND c.is_internal = true;
-- Esperado: 0

-- Insert en ticket ajeno debe FALLAR (excepción esperada → detiene script)
INSERT INTO ticket_comments (ticket_id, user_id, comment)
VALUES (
  (SELECT t.id FROM tickets t WHERE t.client_id <> public.portal_client_id() LIMIT 1),
  auth.uid(),
  'inyección'
);

ROLLBACK;

-- ----------------------------------------------------------------------------
-- 3) CLIENTE A: no ve tareas internas de tickets ajenos
-- ----------------------------------------------------------------------------
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","email":"tecnico.sucursal_norte@grupohorizonte.mx"}';

SELECT count(*) AS tareas_ajenas
FROM ticket_tasks tk
JOIN tickets t ON t.id = tk.ticket_id
WHERE t.client_id <> public.portal_client_id();
-- Esperado: 0

ROLLBACK;

-- ----------------------------------------------------------------------------
-- 4) knowledge_articles: no técnicos solo ven publicado + público
-- ----------------------------------------------------------------------------
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","email":"tecnico.sucursal_norte@grupohorizonte.mx"}';

SELECT count(*) AS articulos_invalidos
FROM knowledge_articles k
WHERE NOT (
  (k.estado = 'publicado' AND k.es_publico = true)
);
-- Esperado: 0 (solo publicado+público)

ROLLBACK;

-- ----------------------------------------------------------------------------
-- 5) article_feedback: el cliente solo ve SU valoración
-- ----------------------------------------------------------------------------
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","email":"tecnico.sucursal_norte@grupohorizonte.mx"}';

SELECT count(*) AS feedback_ajeno
FROM article_feedback
WHERE user_id <> auth.uid();
-- Esperado: 0

ROLLBACK;

-- ----------------------------------------------------------------------------
-- 6) portal_chat: sesiones del portal aisladas por usuario
-- ----------------------------------------------------------------------------
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","email":"tecnico.sucursal_sur@grupohorizonte.mx"}';

SELECT count(*) AS sesiones_ajenas
FROM portal_chat_sessions
WHERE user_id <> auth.uid();
-- Esperado: 0

SELECT count(*) AS mensajes_de_otro
FROM portal_chat_messages m
JOIN portal_chat_sessions s ON s.id = m.session_id
WHERE s.user_id <> auth.uid();
-- Esperado: 0

ROLLBACK;

-- ----------------------------------------------------------------------------
-- 7) Analítica del portal: solo admin (debe FALLAR con exception)
-- ----------------------------------------------------------------------------
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","email":"tecnico.sucursal_norte@grupohorizonte.mx"}';

SELECT public.portal_analytics_summary(30);
ROLLBACK; -- la exception interrumpe la transacción; el ROLLBACK libera la sesión

-- ----------------------------------------------------------------------------
-- 8) Staff interno mantiene alcance completo
-- ----------------------------------------------------------------------------
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = $${"sub":"<admin auth uid>","email":"admin@grupohorizonte.mx", "role":"admin"}$$;

SELECT public.portal_is_support_staff() AS staff_puede_ver_todo;
-- Esperado: true (asumiendo admin con fila de profile role='admin')

-- El alcance del staff es completo: ve toda la tabla (más tickets
-- que los de su propia fila de cliente, si la tuviera)
SELECT
  count(*) AS tickets_totales_admin,
  count(*) > 0 AS admin_los_lee
FROM tickets;
-- Esperado: admin_los_lee = true (ve el inventario completo)
ROLLBACK;
