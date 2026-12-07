-- ============================================================
-- Módulo Quiz: imágenes en preguntas
-- La imagen contextualiza la pregunta (estilo Kahoot).
-- Se guarda la URL pública completa del bucket 'quiz-images';
-- los RPCs la exponen tal cual a jugadores y clientes anónimos.
-- ============================================================

ALTER TABLE public.quiz_questions
    ADD COLUMN IF NOT EXISTS image_url TEXT;

ALTER TABLE public.quiz_questions
    DROP CONSTRAINT IF EXISTS quiz_questions_image_url_check;

ALTER TABLE public.quiz_questions
    ADD CONSTRAINT quiz_questions_image_url_check CHECK (
        image_url IS NULL
        OR (
            char_length(image_url) BETWEEN 10 AND 500
            AND image_url LIKE '%/storage/v1/object/public/quiz-images/%'
        )
    );

COMMENT ON COLUMN public.quiz_questions.image_url IS
    'URL pública de la imagen de la pregunta en el bucket quiz-images (NULL = sin imagen)';

-- ============================================================
-- Bucket público para imágenes de preguntas
-- ============================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('quiz-images', 'quiz-images', true)
ON CONFLICT (id) DO NOTHING;

-- Solo administradores suben imágenes
DROP POLICY IF EXISTS "Admins can upload quiz images" ON storage.objects;
CREATE POLICY "Admins can upload quiz images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'quiz-images' AND public.is_admin());

-- Lectura pública: clientes juegan sin login vía link único/genérico
DROP POLICY IF EXISTS "Anyone can view quiz images" ON storage.objects;
CREATE POLICY "Anyone can view quiz images"
ON storage.objects FOR SELECT
USING (bucket_id = 'quiz-images');

-- Solo administradores eliminan (limpieza al editar preguntas)
DROP POLICY IF EXISTS "Admins can delete quiz images" ON storage.objects;
CREATE POLICY "Admins can delete quiz images"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'quiz-images' AND public.is_admin());

-- ============================================================
-- RPC payload jugable: incluir imageUrl (sin is_correct)
-- ============================================================

CREATE OR REPLACE FUNCTION public.quiz_questions_payload(p_game_id UUID)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public AS $$
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', q.id,
            'questionText', q.question_text,
            'questionType', q.question_type,
            'imageUrl', q.image_url,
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

-- ============================================================
-- Revisión de resultados: incluir miniatura de la imagen
-- ============================================================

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
        'imageUrl', r.image_url,
        'selectedOptionId', r.selected_option_id,
        'correctOptionId', r.correct_option_id,
        'isCorrect', r.is_correct,
        'earnedPoints', r.earned_points,
        'options', r.options
    ) ORDER BY r.order_index)
    INTO v_review
    FROM (
        SELECT a.question_id, q.question_text, q.image_url, q.order_index,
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
