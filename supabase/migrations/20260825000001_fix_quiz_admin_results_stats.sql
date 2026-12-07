-- Fix: quiz_admin_results falla con "missing FROM-clause entry for table s"
-- (42P01) en el bloque de estadísticas por pregunta.
-- Causa: jsonb_agg(s ...)引用 alias incorrecto (la subconsulta se llama sq,
-- y la columna se llama s → Postgres busca tabla "s").
-- Corrección: alias interno=v, derived-table=t, ORDER BY cast explícito.

CREATE OR REPLACE FUNCTION public.quiz_admin_results(p_game_id UUID)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public AS $$
DECLARE
    g public.quiz_games%ROWTYPE;
    v_attempts JSONB;
    v_stats JSONB;
    v_invites JSONB;
BEGIN
    IF auth.uid() IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'NO_AUTORIZADO';
    END IF;
    SELECT * INTO g FROM public.quiz_games WHERE id = p_game_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'JUEGO_NO_ENCONTRADO';
    END IF;

    SELECT jsonb_agg(x ORDER BY x.score DESC, x.completed_at ASC)
    INTO v_attempts
    FROM (
        SELECT t.id, t.score, t.correct_count, t.started_at, t.completed_at,
               COALESCE(p.full_name, c.full_name, t.participant_name) AS participant_name,
               COALESCE(c.email, t.participant_email) AS participant_email,
               CASE
                   WHEN t.user_id IS NOT NULL THEN 'usuario'
                   WHEN t.client_id IS NOT NULL THEN 'cliente'
                   ELSE 'externo'
               END AS identity
        FROM public.quiz_attempts t
        LEFT JOIN public.profiles p ON p.id = t.user_id
        LEFT JOIN public.helpdesk_clients c ON c.id = t.client_id
        WHERE t.game_id = p_game_id
    ) x;

    SELECT jsonb_agg(v ORDER BY (v->>'order')::int)
    INTO v_stats
    FROM (
        SELECT jsonb_build_object(
            'questionId', q.id,
            'order', q.order_index,
            'questionText', q.question_text,
            'points', q.points,
            'answeredCount', COUNT(DISTINCT a.id),
            'correctCount', COUNT(DISTINCT a.id) FILTER (WHERE a.is_correct),
            'avgResponseMs', ROUND(AVG(a.response_ms))::INTEGER,
            'options', (
                SELECT jsonb_agg(jsonb_build_object(
                            'optionId', o.id,
                            'optionText', o.option_text,
                            'isCorrect', o.is_correct,
                            'selections', (
                                SELECT COUNT(*)
                                FROM public.quiz_answers aa
                                JOIN public.quiz_attempts ta ON ta.id = aa.attempt_id
                                WHERE aa.selected_option_id = o.id
                                  AND ta.game_id = p_game_id
                                  AND ta.completed_at IS NOT NULL
                            )
                        ) ORDER BY o.order_index)
                FROM public.quiz_options o
                WHERE o.question_id = q.id
            )
        ) AS v
        FROM public.quiz_questions q
        LEFT JOIN public.quiz_answers a ON a.question_id = q.id
        WHERE q.game_id = p_game_id
        GROUP BY q.id, q.order_index, q.question_text, q.points
    ) t;

    SELECT jsonb_agg(jsonb_build_object(
        'invitationId', i.id,
        'clientId', i.client_id,
        'clientName', hc.full_name,
        'clientEmail', hc.email,
        'token', i.token,
        'emailedAt', i.emailed_at,
        'completedAt', i.completed_at
    ) ORDER BY hc.full_name)
    INTO v_invites
    FROM public.quiz_client_invitations i
    JOIN public.helpdesk_clients hc ON hc.id = i.client_id
    WHERE i.game_id = p_game_id;

    RETURN jsonb_build_object(
        'game', to_jsonb(g),
        'attempts', COALESCE(v_attempts, '[]'::jsonb),
        'questionStats', COALESCE(v_stats, '[]'::jsonb),
        'invitations', COALESCE(v_invites, '[]'::jsonb)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.quiz_admin_results(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.quiz_admin_results(UUID) TO authenticated;
