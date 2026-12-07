-- ============================================================
-- Módulo de Trivias y Encuestas (estilo Kahoot auto-gestionado)
-- Los admins crean trivias/juegos/encuestas; técnicos, usuarios y
-- clientes de helpdesk participan. Score y validación 100% server-side.
-- ============================================================

-- ---------- Tablas ----------

CREATE TABLE IF NOT EXISTS public.quiz_games (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    title VARCHAR(200) NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 200),
    description TEXT CHECK (description IS NULL OR char_length(description) <= 1000),
    game_type TEXT NOT NULL DEFAULT 'trivia'
        CHECK (game_type IN ('trivia', 'encuesta')),
    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published', 'closed')),
    audience TEXT NOT NULL DEFAULT 'all'
        CHECK (audience IN ('all', 'internal', 'clients')),
    time_per_question INTEGER NOT NULL DEFAULT 20
        CHECK (time_per_question BETWEEN 5 AND 120),
    randomize_questions BOOLEAN NOT NULL DEFAULT false,
    show_leaderboard BOOLEAN NOT NULL DEFAULT true,
    enable_generic_link BOOLEAN NOT NULL DEFAULT false,
    access_code VARCHAR(6),
    closes_at TIMESTAMPTZ,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (access_code)
);

CREATE TABLE IF NOT EXISTS public.quiz_questions (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    game_id UUID NOT NULL REFERENCES public.quiz_games(id) ON DELETE CASCADE,
    question_text TEXT NOT NULL CHECK (char_length(btrim(question_text)) BETWEEN 3 AND 500),
    question_type TEXT NOT NULL DEFAULT 'multiple_choice'
        CHECK (question_type IN ('multiple_choice', 'true_false')),
    order_index INTEGER NOT NULL DEFAULT 0,
    points INTEGER NOT NULL DEFAULT 1000 CHECK (points BETWEEN 100 AND 2000),
    time_limit INTEGER CHECK (time_limit IS NULL OR time_limit BETWEEN 5 AND 120),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.quiz_options (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    question_id UUID NOT NULL REFERENCES public.quiz_questions(id) ON DELETE CASCADE,
    option_text TEXT NOT NULL CHECK (char_length(btrim(option_text)) BETWEEN 1 AND 200),
    is_correct BOOLEAN NOT NULL DEFAULT false,
    order_index INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Invitaciones con link único por cliente (sin login)
CREATE TABLE IF NOT EXISTS public.quiz_client_invitations (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    game_id UUID NOT NULL REFERENCES public.quiz_games(id) ON DELETE CASCADE,
    client_id UUID NOT NULL REFERENCES public.helpdesk_clients(id) ON DELETE CASCADE,
    token UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    emailed_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (game_id, client_id)
);

-- Un intento por identidad: usuario autenticado, cliente invitado
-- o participante genérico (nombre obligatorio, email opcional)
CREATE TABLE IF NOT EXISTS public.quiz_attempts (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    game_id UUID NOT NULL REFERENCES public.quiz_games(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    client_id UUID REFERENCES public.helpdesk_clients(id) ON DELETE CASCADE,
    participant_name VARCHAR(80),
    participant_email VARCHAR(120),
    score INTEGER NOT NULL DEFAULT 0,
    correct_count INTEGER NOT NULL DEFAULT 0,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ,
    CONSTRAINT quiz_attempts_single_identity CHECK (
        (CASE WHEN user_id IS NOT NULL THEN 1 ELSE 0 END) +
        (CASE WHEN client_id IS NOT NULL THEN 1 ELSE 0 END) +
        (CASE WHEN participant_name IS NOT NULL THEN 1 ELSE 0 END) = 1
    ),
    CONSTRAINT quiz_attempts_participant_name_len
        CHECK (participant_name IS NULL OR char_length(btrim(participant_name)) BETWEEN 2 AND 80)
);

CREATE TABLE IF NOT EXISTS public.quiz_answers (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    attempt_id UUID NOT NULL REFERENCES public.quiz_attempts(id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES public.quiz_questions(id) ON DELETE CASCADE,
    selected_option_id UUID REFERENCES public.quiz_options(id) ON DELETE SET NULL,
    is_correct BOOLEAN,
    earned_points INTEGER NOT NULL DEFAULT 0 CHECK (earned_points >= 0),
    response_ms INTEGER NOT NULL DEFAULT 0 CHECK (response_ms >= 0),
    answered_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Índices y unicidades ----------

CREATE INDEX IF NOT EXISTS idx_quiz_questions_game
    ON public.quiz_questions (game_id);
CREATE INDEX IF NOT EXISTS idx_quiz_options_question
    ON public.quiz_options (question_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_game
    ON public.quiz_attempts (game_id);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user
    ON public.quiz_attempts (user_id);
CREATE INDEX IF NOT EXISTS idx_quiz_answers_attempt
    ON public.quiz_answers (attempt_id);
CREATE INDEX IF NOT EXISTS idx_quiz_answers_question
    ON public.quiz_answers (question_id);
CREATE INDEX IF NOT EXISTS idx_quiz_invitations_game
    ON public.quiz_client_invitations (game_id);

-- Un intento completado por usuario autenticado
CREATE UNIQUE INDEX IF NOT EXISTS uq_quiz_attempt_user
    ON public.quiz_attempts (game_id, user_id)
    WHERE user_id IS NOT NULL;
-- Un intento por cliente invitado
CREATE UNIQUE INDEX IF NOT EXISTS uq_quiz_attempt_client
    ON public.quiz_attempts (game_id, client_id)
    WHERE client_id IS NOT NULL;
-- Soft-check anti duplicados en link genérico (mismo email)
CREATE UNIQUE INDEX IF NOT EXISTS uq_quiz_attempt_generic_email
    ON public.quiz_attempts (game_id, lower(participant_email))
    WHERE participant_email IS NOT NULL;

-- ---------- RLS ----------

ALTER TABLE public.quiz_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_client_invitations ENABLE ROW LEVEL SECURITY;

-- Juegos: autenticados ven publicados/cerrados; admin ve todo y gestiona
CREATE POLICY "Authenticated can view published games"
    ON public.quiz_games FOR SELECT
    USING (
        auth.uid() IS NOT NULL
        AND (public.is_admin() OR status IN ('published', 'closed'))
    );

CREATE POLICY "Admins manage games"
    ON public.quiz_games FOR ALL
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Preguntas/opciones/respuestas: solo admin vía acceso directo;
-- los jugadores leen exclusivamente por RPCs SECURITY DEFINER
CREATE POLICY "Admins manage questions"
    ON public.quiz_questions FOR ALL
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

CREATE POLICY "Admins manage options"
    ON public.quiz_options FOR ALL
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

CREATE POLICY "Admins manage answers"
    ON public.quiz_answers FOR ALL
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Intentos: el dueño o admin consulta; escritura solo por RPC
CREATE POLICY "Owner or admin view attempts"
    ON public.quiz_attempts FOR SELECT
    USING (public.is_admin() OR user_id = auth.uid());

-- Invitaciones: gestión admin (el envío de email usa service role)
CREATE POLICY "Admins manage invitations"
    ON public.quiz_client_invitations FOR ALL
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ============================================================
-- Funciones privadas (helper de payload sin respuestas correctas)
-- ============================================================

-- Payload de preguntas para jugadores (SIN is_correct)
CREATE OR REPLACE FUNCTION public.quiz_questions_payload(p_game_id UUID)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public AS $$
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', q.id,
            'questionText', q.question_text,
            'questionType', q.question_type,
            'points', q.points,
            'timeLimit', q.time_limit,
            'options', (
                SELECT jsonb_agg(
                    jsonb_build_object('id', o.id, 'optionText', o.option_text)
                    ORDER BY o.order_index
                )
                FROM public.quiz_options o
                WHERE o.question_id = q.id
            )
        ) ORDER BY q.order_index
    ), '[]'::jsonb)
    FROM public.quiz_questions q
    WHERE q.game_id = p_game_id;
$$;

REVOKE ALL ON FUNCTION public.quiz_questions_payload(UUID) FROM PUBLIC, anon, authenticated;

-- Validación común de juego activo; devuelve la fila o lanza excepción
CREATE OR REPLACE FUNCTION public.quiz_assert_active_game(p_game_id UUID, p_for_clients BOOLEAN)
RETURNS RECORD
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public AS $$
DECLARE
    g public.quiz_games%ROWTYPE;
BEGIN
    SELECT * INTO g FROM public.quiz_games WHERE id = p_game_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'JUEGO_NO_ENCONTRADO';
    END IF;
    IF g.status <> 'published'
       OR (g.closes_at IS NOT NULL AND g.closes_at < now()) THEN
        RAISE EXCEPTION 'JUEGO_NO_DISPONIBLE';
    END IF;
    IF p_for_clients THEN
        IF NOT (g.audience IN ('all', 'clients')) THEN
            RAISE EXCEPTION 'JUEGO_NO_DISPONIBLE';
        END IF;
    ELSE
        IF NOT (g.audience IN ('all', 'internal')) THEN
            RAISE EXCEPTION 'JUEGO_NO_DISPONIBLE';
        END IF;
    END IF;
    RETURN g;
END;
$$;

REVOKE ALL ON FUNCTION public.quiz_assert_active_game(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;

-- Cálculo de score, guardado de respuestas y armado de resultados.
-- Contrato de p_answers: [{"questionId":uuid,"optionId":uuid,"responseMs":int}]
CREATE OR REPLACE FUNCTION public.quiz_finalize_attempt(p_attempt_id UUID, p_answers JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public AS $$
DECLARE
    v_attempt public.quiz_attempts%ROWTYPE;
    v_game public.quiz_games%ROWTYPE;
    v_elem JSONB;
    v_question public.quiz_questions%ROWTYPE;
    v_option public.quiz_options%ROWTYPE;
    v_limit_ms INTEGER;
    v_response_ms INTEGER;
    v_is_correct BOOLEAN;
    v_earned INTEGER;
    v_score INTEGER := 0;
    v_correct_count INTEGER := 0;
    v_rank INTEGER;
    v_total INTEGER;
    v_review JSONB;
BEGIN
    SELECT * INTO v_attempt FROM public.quiz_attempts WHERE id = p_attempt_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'INTENTO_NO_ENCONTRADO';
    END IF;
    IF v_attempt.completed_at IS NOT NULL THEN
        RAISE EXCEPTION 'YA_PARTICIPASTE';
    END IF;

    SELECT * INTO v_game FROM public.quiz_games WHERE id = v_attempt.game_id;
    IF v_game.status <> 'published'
       OR (v_game.closes_at IS NOT NULL AND v_game.closes_at < now()) THEN
        RAISE EXCEPTION 'JUEGO_NO_DISPONIBLE';
    END IF;

    -- Reinicio defensivo si se reanudó un intento incompleto
    DELETE FROM public.quiz_answers WHERE attempt_id = p_attempt_id;

    FOR v_elem IN SELECT * FROM jsonb_array_elements(COALESCE(p_answers, '[]'::jsonb))
    LOOP
        SELECT * INTO v_question
        FROM public.quiz_questions
        WHERE id = (v_elem->>'questionId')::UUID
          AND game_id = v_attempt.game_id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'PREGUNTA_INVALIDA';
        END IF;

        SELECT * INTO v_option
        FROM public.quiz_options
        WHERE id = (v_elem->>'optionId')::UUID
          AND question_id = v_question.id;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'OPCION_INVALIDA';
        END IF;

        v_limit_ms := COALESCE(v_question.time_limit, v_game.time_per_question) * 1000;
        v_response_ms := GREATEST(0, LEAST(
            COALESCE((v_elem->>'responseMs')::INTEGER, v_limit_ms), v_limit_ms));

        IF v_game.game_type = 'trivia' THEN
            v_is_correct := v_option.is_correct;
            IF v_option.is_correct THEN
                -- Bonus por velocidad: 100% instantáneo → 50% al agotar el timer
                v_earned := ROUND(v_question.points * (
                    0.5 + 0.5 * (1 - v_response_ms::NUMERIC / v_limit_ms)));
            ELSE
                v_earned := 0;
            END IF;
        ELSE
            v_is_correct := NULL;
            v_earned := 0;
        END IF;

        INSERT INTO public.quiz_answers
            (attempt_id, question_id, selected_option_id, is_correct, earned_points, response_ms)
        VALUES
            (p_attempt_id, v_question.id, v_option.id, v_is_correct, v_earned, v_response_ms);

        v_score := v_score + v_earned;
        IF COALESCE(v_is_correct, false) THEN
            v_correct_count := v_correct_count + 1;
        END IF;
    END LOOP;

    -- Se permiten preguntas sin responder (timeout u omisión): puntúan 0.
    -- La unicidad por pregunta la garantiza UNIQUE(attempt_id, question_id).

    UPDATE public.quiz_attempts
    SET completed_at = now(), score = v_score, correct_count = v_correct_count
    WHERE id = p_attempt_id;

    SELECT COUNT(*) + 1 INTO v_rank
    FROM public.quiz_attempts
    WHERE game_id = v_attempt.game_id
      AND completed_at IS NOT NULL
      AND score > v_score;

    SELECT COUNT(*) INTO v_total
    FROM public.quiz_attempts
    WHERE game_id = v_attempt.game_id AND completed_at IS NOT NULL;

    SELECT jsonb_agg(jsonb_build_object(
        'questionId', r.question_id,
        'questionText', r.question_text,
        'selectedOptionId', r.selected_option_id,
        'correctOptionId', r.correct_option_id,
        'isCorrect', r.is_correct,
        'earnedPoints', r.earned_points,
        'options', r.options
    ) ORDER BY r.order_index)
    INTO v_review
    FROM (
        SELECT a.question_id, q.question_text, q.order_index,
               a.selected_option_id, a.is_correct, a.earned_points,
               (SELECT o.id FROM public.quiz_options o
                WHERE o.question_id = a.question_id AND o.is_correct
                ORDER BY o.order_index LIMIT 1) AS correct_option_id,
               (SELECT jsonb_agg(jsonb_build_object(
                            'id', o.id, 'optionText', o.option_text, 'isCorrect', o.is_correct)
                        ORDER BY o.order_index)
                FROM public.quiz_options o
                WHERE o.question_id = a.question_id) AS options
        FROM public.quiz_answers a
        JOIN public.quiz_questions q ON q.id = a.question_id
        WHERE a.attempt_id = p_attempt_id
    ) r;

    RETURN jsonb_build_object(
        'score', v_score,
        'correctCount', v_correct_count,
        'totalQuestions', (SELECT COUNT(*) FROM public.quiz_questions WHERE game_id = v_attempt.game_id),
        'rank', v_rank,
        'totalParticipants', v_total,
        'showLeaderboard', v_game.show_leaderboard,
        'review', COALESCE(v_review, '[]'::jsonb)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.quiz_finalize_attempt(UUID, JSONB) FROM PUBLIC, anon, authenticated;

-- ============================================================
-- RPCs para jugadores internos (autenticados)
-- ============================================================

-- Obtener juego jugable (preguntas SIN is_correct)
CREATE OR REPLACE FUNCTION public.quiz_get_playable(p_game_id UUID)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public AS $$
DECLARE
    g public.quiz_games%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'NO_AUTENTICADO';
    END IF;
    SELECT * INTO g FROM public.quiz_assert_active_game(p_game_id, false);
    RETURN jsonb_build_object(
        'game', to_jsonb(g),
        'questions', public.quiz_questions_payload(p_game_id)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.quiz_get_playable(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.quiz_get_playable(UUID) TO authenticated;

-- Iniciar intento (idempotente mientras esté incompleto)
CREATE OR REPLACE FUNCTION public.quiz_start_attempt(p_game_id UUID)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public AS $$
DECLARE
    g public.quiz_games%ROWTYPE;
    v_existing public.quiz_attempts%ROWTYPE;
    v_new_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'NO_AUTENTICADO';
    END IF;
    SELECT * INTO g FROM public.quiz_assert_active_game(p_game_id, false);

    SELECT * INTO v_existing
    FROM public.quiz_attempts
    WHERE game_id = p_game_id AND user_id = auth.uid();
    IF FOUND THEN
        IF v_existing.completed_at IS NOT NULL THEN
            RAISE EXCEPTION 'YA_PARTICIPASTE';
        END IF;
        UPDATE public.quiz_attempts SET started_at = now() WHERE id = v_existing.id;
        RETURN v_existing.id;
    END IF;

    INSERT INTO public.quiz_attempts (game_id, user_id)
    VALUES (p_game_id, auth.uid())
    RETURNING id INTO v_new_id;
    RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.quiz_start_attempt(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.quiz_start_attempt(UUID) TO authenticated;

-- Completar intento: valida y califica en servidor
CREATE OR REPLACE FUNCTION public.quiz_complete_attempt(p_attempt_id UUID, p_answers JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public AS $$
DECLARE
    v_owner UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'NO_AUTENTICADO';
    END IF;
    SELECT user_id INTO v_owner FROM public.quiz_attempts WHERE id = p_attempt_id;
    IF v_owner IS NULL OR v_owner <> auth.uid() THEN
        RAISE EXCEPTION 'INTENTO_NO_ENCONTRADO';
    END IF;
    RETURN public.quiz_finalize_attempt(p_attempt_id, p_answers);
END;
$$;

REVOKE ALL ON FUNCTION public.quiz_complete_attempt(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.quiz_complete_attempt(UUID, JSONB) TO authenticated;

-- Leaderboard visible post-juego (respeta show_leaderboard)
CREATE OR REPLACE FUNCTION public.quiz_leaderboard(p_game_id UUID)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public AS $$
DECLARE
    g public.quiz_games%ROWTYPE;
    v_rows JSONB;
    v_total INTEGER;
BEGIN
    SELECT * INTO g FROM public.quiz_games WHERE id = p_game_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'JUEGO_NO_ENCONTRADO';
    END IF;
    IF NOT g.show_leaderboard THEN
        RETURN jsonb_build_object('enabled', false, 'entries', '[]'::jsonb, 'totalParticipants', 0);
    END IF;

    SELECT jsonb_agg(x ORDER BY x.score DESC, x.completed_at ASC)
    INTO v_rows
    FROM (
        SELECT t.score, t.completed_at,
               COALESCE(p.full_name, c.full_name, t.participant_name) AS name
        FROM public.quiz_attempts t
        LEFT JOIN public.profiles p ON p.id = t.user_id
        LEFT JOIN public.helpdesk_clients c ON c.id = t.client_id
        WHERE t.game_id = p_game_id AND t.completed_at IS NOT NULL
        ORDER BY t.score DESC, t.completed_at ASC
        LIMIT 10
    ) x;

    SELECT COUNT(*) INTO v_total
    FROM public.quiz_attempts
    WHERE game_id = p_game_id AND completed_at IS NOT NULL;

    RETURN jsonb_build_object(
        'enabled', true,
        'entries', COALESCE(v_rows, '[]'::jsonb),
        'totalParticipants', v_total
    );
END;
$$;

REVOKE ALL ON FUNCTION public.quiz_leaderboard(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.quiz_leaderboard(UUID) TO authenticated;

-- ============================================================
-- RPCs públicos (clientes vía link, sin login)
-- ============================================================

-- Resolver invitación por token único
CREATE OR REPLACE FUNCTION public.quiz_resolve_invitation(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public AS $$
DECLARE
    inv public.quiz_client_invitations%ROWTYPE;
    g public.quiz_games%ROWTYPE;
BEGIN
    IF p_token IS NULL OR char_length(btrim(p_token)) < 20 THEN
        RAISE EXCEPTION 'LINK_INVALIDO';
    END IF;
    SELECT * INTO inv FROM public.quiz_client_invitations WHERE token::TEXT = btrim(p_token);
    IF NOT FOUND THEN
        RAISE EXCEPTION 'LINK_INVALIDO';
    END IF;

    SELECT * INTO g FROM public.quiz_assert_active_game(inv.game_id, true);

    IF inv.completed_at IS NOT NULL THEN
        RETURN jsonb_build_object('alreadyCompleted', true);
    END IF;

    RETURN jsonb_build_object(
        'alreadyCompleted', false,
        'invitationId', inv.id,
        'participantName',
            (SELECT full_name FROM public.helpdesk_clients WHERE id = inv.client_id),
        'game', to_jsonb(g),
        'questions', public.quiz_questions_payload(inv.game_id)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.quiz_resolve_invitation(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.quiz_resolve_invitation(TEXT) TO anon, authenticated;

-- Resolver link genérico por código
CREATE OR REPLACE FUNCTION public.quiz_resolve_generic(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public AS $$
DECLARE
    g public.quiz_games%ROWTYPE;
BEGIN
    IF p_code IS NULL OR char_length(btrim(p_code)) <> 6 THEN
        RAISE EXCEPTION 'CODIGO_INVALIDO';
    END IF;
    SELECT * INTO g FROM public.quiz_games WHERE upper(access_code) = upper(btrim(p_code));
    IF NOT FOUND THEN
        RAISE EXCEPTION 'LINK_INVALIDO';
    END IF;
    IF NOT g.enable_generic_link THEN
        RAISE EXCEPTION 'LINK_INVALIDO';
    END IF;
    PERFORM public.quiz_assert_active_game(g.id, true);

    RETURN jsonb_build_object(
        'game', to_jsonb(g),
        'questions', public.quiz_questions_payload(g.id)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.quiz_resolve_generic(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.quiz_resolve_generic(TEXT) TO anon, authenticated;

-- Enviar intento de cliente invitado
CREATE OR REPLACE FUNCTION public.quiz_submit_invitation_attempt(p_token TEXT, p_answers JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public AS $$
DECLARE
    inv public.quiz_client_invitations%ROWTYPE;
    v_existing public.quiz_attempts%ROWTYPE;
    v_result JSONB;
BEGIN
    IF p_token IS NULL OR char_length(btrim(p_token)) < 20 THEN
        RAISE EXCEPTION 'LINK_INVALIDO';
    END IF;
    SELECT * INTO inv FROM public.quiz_client_invitations WHERE token::TEXT = btrim(p_token);
    IF NOT FOUND THEN
        RAISE EXCEPTION 'LINK_INVALIDO';
    END IF;
    IF inv.completed_at IS NOT NULL THEN
        RAISE EXCEPTION 'YA_PARTICIPASTE';
    END IF;
    PERFORM public.quiz_assert_active_game(inv.game_id, true);

    SELECT * INTO v_existing
    FROM public.quiz_attempts
    WHERE game_id = inv.game_id AND client_id = inv.client_id;
    IF FOUND AND v_existing.completed_at IS NOT NULL THEN
        UPDATE public.quiz_client_invitations
        SET completed_at = v_existing.completed_at
        WHERE id = inv.id;
        RAISE EXCEPTION 'YA_PARTICIPASTE';
    ELSIF NOT FOUND THEN
        INSERT INTO public.quiz_attempts (game_id, client_id)
        VALUES (inv.game_id, inv.client_id);
    END IF;

    v_result := public.quiz_finalize_attempt(
        (SELECT id FROM public.quiz_attempts
         WHERE game_id = inv.game_id AND client_id = inv.client_id),
        p_answers);

    UPDATE public.quiz_client_invitations
    SET completed_at = now()
    WHERE id = inv.id;

    RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.quiz_submit_invitation_attempt(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.quiz_submit_invitation_attempt(TEXT, JSONB) TO anon, authenticated;

-- Enviar intento de link genérico (nombre obligatorio, email opcional)
CREATE OR REPLACE FUNCTION public.quiz_submit_generic_attempt(
    p_code TEXT, p_name TEXT, p_email TEXT, p_answers JSONB
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public AS $$
DECLARE
    g public.quiz_games%ROWTYPE;
    v_name TEXT := btrim(coalesce(p_name, ''));
    v_email TEXT := NULLIF(btrim(coalesce(p_email, '')), '');
    v_attempt_id UUID;
    v_result JSONB;
BEGIN
    IF v_name IS NULL OR char_length(v_name) < 2 OR char_length(v_name) > 80 THEN
        RAISE EXCEPTION 'NOMBRE_INVALIDO';
    END IF;
    IF v_email IS NOT NULL AND v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
        RAISE EXCEPTION 'EMAIL_INVALIDO';
    END IF;
    IF v_email IS NOT NULL THEN
        v_email := lower(v_email);
    END IF;

    IF p_code IS NULL OR char_length(btrim(p_code)) <> 6 THEN
        RAISE EXCEPTION 'CODIGO_INVALIDO';
    END IF;
    SELECT * INTO g FROM public.quiz_games WHERE upper(access_code) = upper(btrim(p_code));
    IF NOT FOUND OR NOT g.enable_generic_link THEN
        RAISE EXCEPTION 'LINK_INVALIDO';
    END IF;
    PERFORM public.quiz_assert_active_game(g.id, true);

    BEGIN
        INSERT INTO public.quiz_attempts (game_id, participant_name, participant_email)
        VALUES (g.id, v_name, v_email)
        RETURNING id INTO v_attempt_id;
    EXCEPTION
        WHEN unique_violation THEN
            RAISE EXCEPTION 'YA_PARTICIPASTE';
    END;

    v_result := public.quiz_finalize_attempt(v_attempt_id, p_answers);
    RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.quiz_submit_generic_attempt(TEXT, TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.quiz_submit_generic_attempt(TEXT, TEXT, TEXT, JSONB) TO anon, authenticated;

-- Leaderboard público para participantes externos
CREATE OR REPLACE FUNCTION public.quiz_public_leaderboard(p_game_id UUID)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public AS $$
DECLARE
    g public.quiz_games%ROWTYPE;
    v_rows JSONB;
    v_total INTEGER;
BEGIN
    SELECT * INTO g FROM public.quiz_games WHERE id = p_game_id;
    IF NOT FOUND OR NOT g.show_leaderboard THEN
        RETURN jsonb_build_object('enabled', false, 'entries', '[]'::jsonb, 'totalParticipants', 0);
    END IF;

    SELECT jsonb_agg(x ORDER BY x.score DESC, x.completed_at ASC)
    INTO v_rows
    FROM (
        SELECT t.score, t.completed_at,
               COALESCE(c.full_name, t.participant_name) AS name
        FROM public.quiz_attempts t
        LEFT JOIN public.helpdesk_clients c ON c.id = t.client_id
        WHERE t.game_id = p_game_id
          AND t.completed_at IS NOT NULL
          AND t.user_id IS NULL
        ORDER BY t.score DESC, t.completed_at ASC
        LIMIT 10
    ) x;

    SELECT COUNT(*) INTO v_total
    FROM public.quiz_attempts
    WHERE game_id = p_game_id AND completed_at IS NOT NULL;

    RETURN jsonb_build_object(
        'enabled', true,
        'entries', COALESCE(v_rows, '[]'::jsonb),
        'totalParticipants', v_total
    );
END;
$$;

REVOKE ALL ON FUNCTION public.quiz_public_leaderboard(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.quiz_public_leaderboard(UUID) TO anon, authenticated;

-- ============================================================
-- RPC admin: resultados agregados
-- ============================================================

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

    SELECT jsonb_agg(s ORDER BY s."order")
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
        ) AS s
        FROM public.quiz_questions q
        LEFT JOIN public.quiz_answers a ON a.question_id = q.id
        WHERE q.game_id = p_game_id
        GROUP BY q.id, q.order_index, q.question_text, q.points
    ) sq;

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

-- ---------- Trigger updated_at ----------

CREATE OR REPLACE TRIGGER update_quiz_games_updated_at
    BEFORE UPDATE ON public.quiz_games
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();
