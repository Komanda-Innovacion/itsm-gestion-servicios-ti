-- ============================================================================
-- Corrección de public.calculate_call_duration: cruce de medianoche
--
-- La versión de 20261215120000 intentó castear TIME a TIMESTAMP, cast que
-- Postgres no permite (42846) y que solo fallaba en tiempo de ejecución.
-- Esta versión calcula los minutos y, si el fin es anterior al inicio
-- (la llamada cruzó medianoche), suma 1440. `time + interval '1 day'` no
-- sirve: se envuelve a 24 h y pierde el día. CREATE OR REPLACE idempotente;
-- la migración original 20261210170000 ya trae esta misma lógica corregida
-- para proyectos nuevos.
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

    v_minutes := EXTRACT(EPOCH FROM (p_end_time - p_start_time)) / 60;
    IF v_minutes < 0 THEN
        v_minutes := v_minutes + 1440;
    END IF;
    RETURN v_minutes;
END;
$$;

GRANT EXECUTE ON FUNCTION public.calculate_call_duration(TIME, TIME) TO authenticated, anon;
