-- ============================================================================
-- Índices de orden y limpieza de duplicados
-- ============================================================================
-- Segunda tanda, derivada de verificar con EXPLAIN ANALYZE los planes de
-- ejecución reales de las consultas del frontend tras la migración anterior.
--
-- Hallazgos:
--   1) "Mis tickets" (vista por defecto de los técnicos y del Portal de
--      Soporte) usaba `idx_tickets_assigned_status_created_at`, pero como
--      `status` es la segunda columna del índice, el `status IN ('abierto',
--      'nuevo')` rompía la continuidad del orden y PostgreSQL tenía que
--      ordenar las filas resultantes (top-N heapsort).
--      Con un índice parcial sobre (assigned_to, created_at DESC) el listado
--      se resuelve con Index Scan y sin Sort:
--        antes  -> Index Scan + Sort, 54 buffers leídos
--        después -> Index Scan,       19 buffers leídos
--
--   2) El listado de facturas ordena por `fecha_registro`, pero el índice
--      existente `idx_facturas_fecha` cubre `fecha_factura`. La columna de
--      orden real del listado (`facturaService.ts`: ORDER BY fecha_registro
--      DESC) no tenía índice.
--
--   3) Índices duplicados exactos que sólo consumen espacio y ralentizan las
--      escrituras:
--        - idx_facturas_purchase  == idx_facturas_purchase_id  (purchase_id)
--        - idx_endpoints_agent_id == endpoints_agent_id_key    (agent_id)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) "Mis tickets": filtro por asignado + estado, orden por fecha desc
-- ---------------------------------------------------------------------------
-- Índice parcial: sólo cubre los tickets asignados que siguen abiertos,
-- que son una fracción muy pequeña del total (decenas sobre miles).
CREATE INDEX IF NOT EXISTS idx_tickets_assigned_open_created_at
    ON public.tickets (assigned_to, created_at DESC)
    WHERE assigned_to IS NOT NULL
      AND status IN ('abierto', 'nuevo');

-- ---------------------------------------------------------------------------
-- 2) Facturas: la columna de orden del listado principal
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_facturas_fecha_registro
    ON public.facturas (fecha_registro DESC);

-- ---------------------------------------------------------------------------
-- 3) Limpieza de índices duplicados
-- ---------------------------------------------------------------------------
DROP INDEX IF EXISTS public.idx_facturas_purchase;

DROP INDEX IF EXISTS public.idx_endpoints_agent_id;

-- ---------------------------------------------------------------------------
-- 4) Estadísticas del planificador
-- ---------------------------------------------------------------------------
ANALYZE public.tickets;
ANALYZE public.facturas;
ANALYZE public.endpoints;
