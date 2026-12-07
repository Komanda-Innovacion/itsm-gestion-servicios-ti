-- Re-ejecución del retroactivo de tickets automáticos de endpoints.
-- La migración 20261022000000 corrió a las ~10:22, pero el ciclo de pg_cron de las
-- 10:00 creó tickets (p. ej. TCK-007209..213) con el código anterior (sin client_id)
-- y quedaron fuera. Los UPDATEs son idempotentes: solo tocan filas con
-- client_id/category_id NULL.

-- 1) Cliente: derivado de la unidad de negocio del endpoint marcado en la descripción
--    ([endpoint:<id>]). Se toma el helpdesk_clients más antiguo de esa BU.
UPDATE public.tickets t
SET client_id = m.client_id
FROM (
  SELECT
    tk.id AS ticket_id,
    (
      SELECT hc.id
      FROM public.endpoints e
      JOIN public.helpdesk_clients hc ON hc.business_unit_id = e.business_unit_id
      WHERE e.id = substring(tk.description from '\[endpoint:([0-9a-fA-F-]{36})\]')::uuid
      ORDER BY hc.created_at ASC
      LIMIT 1
    ) AS client_id
  FROM public.tickets tk
  WHERE tk.description ILIKE '%[endpoint:%'
    AND tk.client_id IS NULL
) m
WHERE t.id = m.ticket_id
  AND m.client_id IS NOT NULL;

-- 2) Categoría: tomada de la regla del endpoint correspondiente ([rule:<código>]).
UPDATE public.tickets t
SET category_id = r.category_id
FROM public.endpoint_rules r
WHERE r.category_id IS NOT NULL
  AND t.category_id IS NULL
  AND t.description ILIKE '%[endpoint:%'
  AND t.description ILIKE '%[rule:' || r.rule_code || ']%';
