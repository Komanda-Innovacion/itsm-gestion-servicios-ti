-- ============================================================================
-- Corrección de public.calculate_call_duration (atenciones telefónicas)
--
-- La versión creada en 20261210170000 sumaba el día de cruce de medianoche
-- sobre el tipo TIME, que en Postgres se envuelve a 24 h y pierde el día:
-- calculate_call_duration('23:50', '00:10') devolvía -1420 en vez de 20.
-- Se castea a timestamp antes de sumar el día. CREATE OR REPLACE: idempotente
-- y sin efecto sobre instalaciones donde la migración original ya quedó
-- corregida (20261210170000 trae el mismo cuerpo corregido para proyectos
-- nuevos como rpcivo…).
-- ============================================================================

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
    -- menor que el inicio, la llamada cruzó medianoche: se suman 1440 min.
    v_minutes := EXTRACT(EPOCH FROM (p_end_time - p_start_time)) / 60;
    IF v_minutes < 0 THEN
        v_minutes := v_minutes + 1440;
    END IF;
    RETURN v_minutes;
END;
$$;

GRANT EXECUTE ON FUNCTION public.calculate_call_duration(TIME, TIME) TO authenticated, anon;
