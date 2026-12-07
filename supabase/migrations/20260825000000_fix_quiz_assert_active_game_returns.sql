-- Fix: quiz_assert_active_game declarada RETURNS RECORD (genérico) provoca
-- "a column definition list is required for functions returning record"
-- en todo llamador con SELECT * INTO (quiz_get_playable, quiz_start_attempt,
-- quiz_resolve_invitation). Se cambia al tipo concreto de fila quiz_games.
-- CREATE OR REPLACE no permite cambiar el tipo de retorno: DROP + CREATE.

DROP FUNCTION IF EXISTS public.quiz_assert_active_game(UUID, BOOLEAN);

CREATE OR REPLACE FUNCTION public.quiz_assert_active_game(p_game_id UUID, p_for_clients BOOLEAN)
RETURNS public.quiz_games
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
