-- ============================================================================
-- Komanda Intelligence Dashboard — Evolución "Línea base" por ticket
-- ============================================================================
--
-- PROBLEMA
--   `customer_experience_risk_tickets` devolvía `indeterminate` cuando un
--   ticket tenía 0 o 1 interacción de cliente con score, mezclando "sin datos"
--   con "hay una medición pero todavía no hay tendencia".
--
-- CAMBIO
--   - 0 scores de cliente (o score nulo): `indeterminate`.
--   - 1 score de cliente: `baseline` (línea base).
--   - 2 o más: `improving` / `stable` / `deteriorating` con la regla ±15.
--
-- No cambia denominadores, métricas de overview, RLS, ACL, alertas derivadas
-- ni ningún otro cálculo; solo la clasificación de `evolution` por ticket.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.customer_experience_risk_tickets(
  p_from timestamptz,
  p_to timestamptz,
  p_client_id uuid DEFAULT NULL,
  p_branch_id uuid DEFAULT NULL,
  p_channel text DEFAULT NULL,
  p_sentiment text DEFAULT NULL,
  p_risk text DEFAULT NULL,
  p_agent_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  ticket_id uuid,
  ticket_number text,
  ticket_title text,
  ticket_status text,
  priority text,
  calculated_priority text,
  client_id uuid,
  client_name text,
  contact_name text,
  branch_name text,
  assigned_to uuid,
  agent_name text,
  last_customer_at timestamptz,
  customer_interactions bigint,
  analyzed_customer bigint,
  negative_count bigint,
  high_frustration_count bigint,
  avg_sentiment_score numeric,
  last_sentiment text,
  last_frustration text,
  last_experience_risk text,
  last_solution_perception text,
  last_confidence numeric,
  last_evidence jsonb,
  last_recommendation text,
  evolution text,
  unanswered boolean,
  communication_gap boolean,
  risk_level text,
  risk_reasons text[]
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
  WITH base AS MATERIALIZED (
    SELECT * FROM public.customer_experience_base(
      p_from, p_to, p_client_id, p_branch_id, p_channel, p_agent_id
    )
  ),
  ticket_info AS (
    SELECT DISTINCT ON (ticket_id)
      ticket_id, ticket_number, ticket_title, ticket_status, priority,
      calculated_priority, client_id, client_name, contact_name, branch_name,
      assigned_to, agent_name
    FROM base
    ORDER BY ticket_id
  ),
  agg AS (
    SELECT
      ticket_id,
      max(occurred_at) FILTER (WHERE speaker_role = 'customer') AS last_customer_at,
      count(*) FILTER (WHERE speaker_role = 'customer') AS customer_interactions,
      count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL) AS analyzed_customer,
      count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND sentiment = 'negative') AS negative_count,
      count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND frustration_level IN ('high', 'critical')) AS high_frustration_count,
      round(avg(sentiment_score) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL)::numeric, 1) AS avg_sentiment_score
    FROM base
    GROUP BY ticket_id
  ),
  last_customer AS (
    SELECT DISTINCT ON (ticket_id)
      ticket_id, sentiment, frustration_level, experience_risk, solution_perception,
      confidence, evidence, recommendation
    FROM base
    WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL
    ORDER BY ticket_id, occurred_at DESC, analysis_created_at DESC
  ),
  scores_ranked AS (
    SELECT
      ticket_id, sentiment_score,
      row_number() OVER (PARTITION BY ticket_id ORDER BY occurred_at, analysis_created_at) AS rn,
      count(*) OVER (PARTITION BY ticket_id) AS total
    FROM base
    WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND sentiment_score IS NOT NULL
  ),
  scores AS (
    SELECT
      ticket_id,
      max(total) AS total,
      max(sentiment_score) FILTER (WHERE rn = 1) AS first_score,
      max(sentiment_score) FILTER (WHERE rn = total) AS last_score
    FROM scores_ranked
    GROUP BY ticket_id
  ),
  agent_gaps AS (
    SELECT ticket_id,
      bool_or(
        COALESCE(next_steps_clarity_score, 100) < 60
        OR COALESCE(clarity_score, 100) < 60
        OR experience_risk IN ('high', 'critical')
      ) AS communication_gap
    FROM base
    WHERE speaker_role = 'agent' AND analysis_id IS NOT NULL
    GROUP BY ticket_id
  ),
  computed AS (
    SELECT
      ti.*,
      ag.last_customer_at,
      COALESCE(ag.customer_interactions, 0)::bigint AS customer_interactions,
      COALESCE(ag.analyzed_customer, 0)::bigint AS analyzed_customer,
      COALESCE(ag.negative_count, 0)::bigint AS negative_count,
      COALESCE(ag.high_frustration_count, 0)::bigint AS high_frustration_count,
      ag.avg_sentiment_score,
      lc.sentiment AS last_sentiment,
      lc.frustration_level AS last_frustration,
      lc.experience_risk AS last_experience_risk,
      lc.solution_perception AS last_solution_perception,
      lc.confidence AS last_confidence,
      COALESCE(lc.evidence, '[]'::jsonb) AS last_evidence,
      lc.recommendation AS last_recommendation,
      CASE
        WHEN COALESCE(sc.total, 0) = 1
             AND sc.first_score IS NOT NULL
          THEN 'baseline'
        WHEN COALESCE(sc.total, 0) < 2
             OR sc.first_score IS NULL
             OR sc.last_score IS NULL
          THEN 'indeterminate'
        WHEN sc.last_score - sc.first_score >= 15 THEN 'improving'
        WHEN sc.last_score - sc.first_score <= -15 THEN 'deteriorating'
        ELSE 'stable'
      END AS evolution,
      (
        ti.ticket_status <> 'cerrado'
        AND ag.last_customer_at IS NOT NULL
        AND ag.last_customer_at <= now() - interval '24 hours'
        AND NOT EXISTS (
          SELECT 1 FROM public.customer_interactions ia
          WHERE ia.ticket_id = ti.ticket_id
            AND ia.speaker_role = 'agent'
            AND ia.occurred_at > ag.last_customer_at
        )
      ) AS unanswered,
      COALESCE(gap.communication_gap, false) AS communication_gap
    FROM ticket_info ti
    LEFT JOIN agg ag ON ag.ticket_id = ti.ticket_id
    LEFT JOIN last_customer lc ON lc.ticket_id = ti.ticket_id
    LEFT JOIN scores sc ON sc.ticket_id = ti.ticket_id
    LEFT JOIN agent_gaps gap ON gap.ticket_id = ti.ticket_id
  ),
  classified AS (
    SELECT c.*,
      CASE
        WHEN lc_risk_rank(c.last_experience_risk) >= 4
          OR lc_frustration_rank(c.last_frustration) >= 4
          OR (c.negative_count >= 2 AND c.high_frustration_count >= 2) THEN 'critical'
        WHEN lc_risk_rank(c.last_experience_risk) = 3
          OR lc_frustration_rank(c.last_frustration) = 3
          OR c.negative_count >= 2 THEN 'high'
        WHEN c.last_sentiment IN ('negative', 'mixed') OR c.negative_count >= 1 THEN 'medium'
        ELSE 'low'
      END AS risk_level,
      array_remove(ARRAY[
        CASE WHEN c.high_frustration_count > 0 OR c.last_frustration IN ('high', 'critical')
          THEN 'Frustración alta' END,
        CASE WHEN c.last_sentiment = 'negative' THEN 'Sentimiento negativo' END,
        CASE WHEN c.last_experience_risk IN ('high', 'critical') THEN 'Riesgo de experiencia alto' END,
        CASE WHEN c.communication_gap THEN 'Brecha comunicativa del agente' END,
        CASE WHEN c.unanswered THEN 'Conversación sin respuesta' END,
        CASE WHEN c.ticket_status = 'cerrado'
              AND c.last_solution_perception IN ('not_confirmed', 'insufficient_evidence')
          THEN 'Cierre sin confirmación suficiente' END,
        CASE WHEN c.evolution = 'deteriorating' THEN 'Evolución en deterioro' END,
        CASE WHEN c.negative_count >= 2 THEN 'Reincidencia negativa' END
      ], NULL) AS risk_reasons
    FROM computed c
  )
  SELECT
    ticket_id, ticket_number, ticket_title, ticket_status, priority,
    calculated_priority, client_id, client_name, contact_name, branch_name,
    assigned_to, agent_name, last_customer_at, customer_interactions,
    analyzed_customer, negative_count, high_frustration_count,
    avg_sentiment_score, last_sentiment, last_frustration, last_experience_risk,
    last_solution_perception, last_confidence, last_evidence, last_recommendation,
    evolution, unanswered, communication_gap, risk_level, risk_reasons
  FROM classified
  WHERE (p_sentiment IS NULL OR last_sentiment = p_sentiment)
    AND (p_risk IS NULL OR risk_level = p_risk)
    AND cardinality(risk_reasons) > 0
  ORDER BY
    CASE risk_level
      WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END DESC,
    negative_count DESC,
    last_customer_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
$$;

REVOKE ALL ON FUNCTION public.customer_experience_risk_tickets(timestamptz, timestamptz, uuid, uuid, text, text, text, uuid, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_experience_risk_tickets(timestamptz, timestamptz, uuid, uuid, text, text, text, uuid, integer)
  TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
