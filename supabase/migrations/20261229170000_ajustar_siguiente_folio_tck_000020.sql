-- ============================================================================
-- Ajuste de numeración de tickets: siguiente folio = TCK-000020
-- ============================================================================
-- La secuencia `ticket_number_seq` quedó en 2 tras la reconstrucción de la
-- base (tickets existentes: TCK-000001 y TCK-000002). A partir de este ajuste
-- los nuevos tickets inician en TCK-000020.
--
-- Idempotente y monótona: solo avanza la secuencia, nunca retrocede y nunca
-- queda por debajo del folio máximo ya emitido.
-- ============================================================================

DO $$
DECLARE
  v_max_folio BIGINT;
  v_seq_last  BIGINT;
  v_objetivo  BIGINT;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(ticket_number FROM 5) AS BIGINT)), 0)
    INTO v_max_folio
    FROM public.tickets
   WHERE ticket_number ~ '^TCK-[0-9]+$';

  -- setval(..., 19, true) hace que el próximo nextval() devuelva 20.
  v_objetivo := GREATEST(19, v_max_folio);

  SELECT last_value INTO v_seq_last FROM public.ticket_number_seq;

  IF v_seq_last < v_objetivo THEN
    PERFORM setval('public.ticket_number_seq', v_objetivo, true);
  END IF;
END;
$$;
