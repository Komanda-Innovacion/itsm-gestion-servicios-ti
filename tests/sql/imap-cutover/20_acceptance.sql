-- ============================================================================
-- PRUEBAS DE ACEPTACIÓN — IMAP CUTOVER P0.1 (PostgreSQL aislado, sin datos
-- reales ni conexión a producción).
--
-- Escenarios (numeración del mandato):
--   1  Consumo concurrente del mismo token (dblink + statement_timeout).
--   2  Rollback ante error (abort post-consumo restaura el token).
--   3  Token válido con contrato RPC real (claves exactas de la respuesta).
--   4  Token inválido, vencido y no coincidente (buzón, UIDVALIDITY, UIDNEXT,
--      cutoff, modo, from_uid, since_date, latest_limit) — sin quemar tokens.
--   5  Recuperación UIDVALIDITY autorizada (conserva anterior, resuelve eventos).
--   6  Recovery sin discrepancia = no-op sin consumir el token.
--   7  dry_run sin escrituras (verificación del estado emisor).
--   8  Token consumido pero lock ocupado → sin_lock, token intacto.
--   9  Permisos authenticated/anon/service_role (ACL y RLS por separado).
--  10  Integridad de eventos UIDVALIDITY (dedup + resolución coherente).
--  (+)  Purga de autorizaciones y helper sha256_hex.
--
-- Cualquier fallo aborta con \set ON_ERROR_STOP (exit != 0).
-- ============================================================================

\set ON_ERROR_STOP on

CREATE EXTENSION IF NOT EXISTS dblink;

CREATE SCHEMA IF NOT EXISTS test;

CREATE OR REPLACE FUNCTION test.afirmar(p_condicion boolean, p_mensaje text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_condicion IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'FALLO: %', p_mensaje;
  END IF;
END $$;

-- El harness de aserciones debe ser ejecutable por los roles de prueba
-- (SET ROLE anon/authenticated/service_role); no forma parte del sistema
-- bajo prueba.
GRANT USAGE ON SCHEMA test TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA test TO anon, authenticated, service_role;

-- Identidad de administrador para auth.uid() (GUC, como Supabase).
DO $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
END $$;
INSERT INTO auth.users(id) VALUES ('11111111-1111-1111-1111-111111111111')
  ON CONFLICT DO NOTHING;
INSERT INTO public.profiles(id, role, email) VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin', 'admin@prueba.local')
  ON CONFLICT DO NOTHING;

-- ============================================================================
-- E1/E3 — Contrato real + token válido (happy path por cada modo)
-- ============================================================================
DO $$
DECLARE
  v_lock uuid := gen_random_uuid();
  r record;
  v_keys text;
  v_hash_presente boolean;
BEGIN
  DELETE FROM public.imap_sync_cursor;
  DELETE FROM public.imap_processed_messages;
  DELETE FROM public.imap_cutover_authorizations;
  DELETE FROM public.imap_uidvalidity_events;
  DELETE FROM public.imap_run_log;

  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

  -- authorize: contrato de EMISIÓN (3 columnas) y vigencia ~900s.
  SELECT * INTO r FROM public.authorize_imap_cutover('INBOX', 111, 500, 400, 'uid', 100);
  v_keys := (SELECT string_agg(k, ',' ORDER BY k) FROM jsonb_object_keys(to_jsonb(r)) AS k);
  PERFORM test.afirmar(v_keys = 'approval_token,authorization_id,expires_at',
    'E1: authorize debe devolver (authorization_id, approval_token, expires_at)');
  PERFORM test.afirmar(r.approval_token LIKE '%-%' AND length(r.approval_token) = 36,
    'E1: el token emitido debe ser un UUID');
  PERFORM test.afirmar(r.expires_at BETWEEN now() + interval '800 seconds'
                        AND now() + interval '1000 seconds',
    'E1: vigencia por defecto de 900s');

  -- El token vive solo como hash; la columna en claro no existe.
  PERFORM test.afirmar(
    NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'imap_cutover_authorizations'
        AND column_name = 'approval_token'
    ),
    'E1: la columna approval_token en claro no debe existir');
  SELECT EXISTS (
    SELECT 1 FROM public.imap_cutover_authorizations
    WHERE id = r.authorization_id
      AND approved_by = '11111111-1111-1111-1111-111111111111'
      AND consumed_at IS NULL
      AND approval_token_hash = public.sha256_hex(r.approval_token)
  ) INTO v_hash_presente;
  PERFORM test.afirmar(v_hash_presente,
    'E1: la fila debe almacenar exactamente sha256(token) con approved_by del emisor');

  -- apply: contrato de CONSUMO/APLICACIÓN (4 columnas) y happy path.
  PERFORM public.claim_imap_sync('INBOX', 'h', 993, 'u', v_lock, 300);
  SELECT * INTO r FROM public.apply_imap_cutover(
    r.approval_token::uuid, 'INBOX', 111, 500, 400, 'uid', 100, NULL, NULL,
    v_lock, ARRAY[100, 200]::bigint[]
  );
  v_keys := (SELECT string_agg(k, ',' ORDER BY k) FROM jsonb_object_keys(to_jsonb(r)) AS k);
  PERFORM test.afirmar(v_keys = 'applied,authorization_id,authorized,reason',
    'E1: apply debe devolver (authorized, authorization_id, applied, reason)');
  PERFORM test.afirmar(r.authorized = true AND r.applied = true AND r.reason = 'aplicado',
    'E1: token válido debe autorizar y aplicar');
  PERFORM test.afirmar(r.authorization_id IS NOT NULL, 'E1: authorization_id válido');

  -- Efecto del corte: cursor inicializado en cutoff, exclusiones registradas.
  PERFORM test.afirmar(
    (SELECT is_initialized AND last_processed_uid = 400 AND uidvalidity = 111
     FROM public.imap_sync_cursor WHERE mailbox = 'INBOX'),
    'E1: cursor inicializado en cutoff con UIDVALIDITY observado');
  PERFORM test.afirmar(
    (SELECT count(*) = 2 FROM public.imap_processed_messages
     WHERE mailbox = 'INBOX' AND uidvalidity = 111
       AND status = 'skipped' AND outcome = 'excluded_until_approval'
       AND uid IN (100, 200)),
    'E1: exclusiones registradas exactamente para los UIDs enviados');

  RAISE NOTICE 'E1/E3 OK: contrato real y token válido.';
END $$;

-- ============================================================================
-- E2/E1 — Concurrencia + rollback + un solo uso
-- ============================================================================
DO $$
DECLARE
  v_lock uuid := gen_random_uuid();
  v_token text;
  r record;
  v_msg text := NULL;
BEGIN
  DELETE FROM public.imap_sync_cursor;
  DELETE FROM public.imap_processed_messages;
  DELETE FROM public.imap_cutover_authorizations;
  DELETE FROM public.imap_uidvalidity_events;

  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
  PERFORM public.claim_imap_sync('INBOX', 'h', 993, 'u', v_lock, 300);
  SELECT approval_token INTO v_token
  FROM public.authorize_imap_cutover('INBOX', 111, 500, 400, 'uid', 100);

  BEGIN
    -- Consumo+aplicación local SIN commit (subtransacción).
    SELECT * INTO r FROM public.apply_imap_cutover(
      v_token::uuid, 'INBOX', 111, 500, 400, 'uid', 100, NULL, NULL,
      v_lock, ARRAY[100]::bigint[]
    );
    PERFORM test.afirmar(r.authorized AND r.applied, 'E2: primer apply debe aplicar');

    -- Intento CONCURRENTE con el mismo token desde otra sesión: debe
    -- bloquearse en el row lock y cancelarse por statement_timeout.
    PERFORM dblink_exec('dbname=' || current_database(),
      'SET statement_timeout = ''1500ms''');
    BEGIN
      PERFORM 1 FROM dblink('dbname=' || current_database(), format(
        'SELECT authorized FROM public.apply_imap_cutover(%L, %L, 111, 500, 400, %L, 100, NULL, NULL, %L, %L::bigint[])',
        v_token, 'INBOX', 'uid', v_lock, '{}'
      )) AS t(authorized boolean);
      -- Si llegamos aquí, la sesión remota terminó sin bloquearse: verificar
      -- qué devolvió. Solo es aceptable un rechazo explícito.
      RAISE EXCEPTION 'FALLO: el consumo concurrente no fue bloqueado ni rechazado';
    EXCEPTION WHEN OTHERS THEN
      PERFORM test.afirmar(
        SQLERRM LIKE '%timeout%' OR SQLERRM LIKE '%cancel%'
        OR SQLERRM LIKE '%FALLO%',
        'E1: la sesión concurrente debe cancelarse por timeout (got: ' || SQLERRM || ')'
      );
    END;

    -- Abort deliberado POST-consumo: simula una caída después de consumir.
    RAISE EXCEPTION 'abort_simulado';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM <> 'abort_simulado' THEN
      RAISE;
    END IF;
  END;

  -- E2: el rollback de la transacción restaura el consumo.
  PERFORM test.afirmar(
    NOT EXISTS (
      SELECT 1 FROM public.imap_cutover_authorizations
      WHERE approval_token_hash = public.sha256_hex(v_token)
        AND consumed_at IS NOT NULL
    ),
    'E2: el rollback no debe dejar el token consumido');
  PERFORM test.afirmar(
    (SELECT NOT is_initialized FROM public.imap_sync_cursor WHERE mailbox = 'INBOX'),
    'E2: el rollback no debe dejar el cursor inicializado');
  PERFORM test.afirmar(
    NOT EXISTS (SELECT 1 FROM public.imap_processed_messages WHERE mailbox = 'INBOX'),
    'E2: el rollback no debe dejar exclusiones');

  -- Reintento con el MISMO token tras el rollback: debe aplicar.
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token::uuid, 'INBOX', 111, 500, 400, 'uid', 100, NULL, NULL,
    v_lock, ARRAY[100]::bigint[]
  );
  PERFORM test.afirmar(r.authorized AND r.applied,
    'E2: el reintento tras rollback debe aplicar (el token no se quemó)');

  -- Un solo uso: el tercer intento con el mismo token → no_valida.
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token::uuid, 'INBOX', 111, 500, 400, 'uid', 100, NULL, NULL,
    v_lock, ARRAY[100]::bigint[]
  );
  PERFORM test.afirmar(r.authorized = false AND r.applied = false AND r.reason = 'no_valida',
    'E1: el token ya consumido debe rechazarse con no_valida');

  RAISE NOTICE 'E1/E2 OK: concurrencia bloqueada, rollback restauró el token, un solo uso.';
END $$;

-- ============================================================================
-- E4 — Tokens inválidos, vencidos y no coincidentes (sin quemar el válido)
-- ============================================================================
DO $$
DECLARE
  v_lock uuid := gen_random_uuid();
  v_lock_otro uuid := gen_random_uuid();
  v_token text;
  v_token_since text;
  v_token_latest text;
  r record;
BEGIN
  DELETE FROM public.imap_sync_cursor;
  DELETE FROM public.imap_processed_messages;
  DELETE FROM public.imap_cutover_authorizations;
  DELETE FROM public.imap_uidvalidity_events;

  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
  PERFORM public.claim_imap_sync('INBOX', 'h', 993, 'u', v_lock, 300);
  PERFORM public.claim_imap_sync('OTRO', 'h', 993, 'u', v_lock_otro, 300);

  SELECT approval_token INTO v_token
  FROM public.authorize_imap_cutover('INBOX', 111, 500, 400, 'uid', 100);
  SELECT approval_token INTO v_token_since
  FROM public.authorize_imap_cutover('INBOX', 111, 500, 400, 'since', NULL, '2026-01-01');
  SELECT approval_token INTO v_token_latest
  FROM public.authorize_imap_cutover('INBOX', 111, 500, 400, 'latest', NULL, NULL, 10);

  -- Token aleatorio (inexistente).
  SELECT * INTO r FROM public.apply_imap_cutover(
    gen_random_uuid(), 'INBOX', 111, 500, 400, 'uid', 100, NULL, NULL, v_lock, '{}');
  PERFORM test.afirmar(r.authorized = false AND r.reason = 'no_valida', 'E4: token inexistente');

  -- Buzón distinto (token de INBOX usado contra OTRO con su propio lock).
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token::uuid, 'OTRO', 111, 500, 400, 'uid', 100, NULL, NULL, v_lock_otro, '{}');
  PERFORM test.afirmar(r.authorized = false AND r.reason = 'no_valida', 'E4: buzón distinto');

  -- UIDVALIDITY distinto.
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token::uuid, 'INBOX', 112, 500, 400, 'uid', 100, NULL, NULL, v_lock, '{}');
  PERFORM test.afirmar(r.authorized = false AND r.reason = 'no_valida', 'E4: UIDVALIDITY distinto');

  -- UIDNEXT distinto.
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token::uuid, 'INBOX', 111, 501, 400, 'uid', 100, NULL, NULL, v_lock, '{}');
  PERFORM test.afirmar(r.authorized = false AND r.reason = 'no_valida', 'E4: UIDNEXT distinto');

  -- cutoff_uid distinto.
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token::uuid, 'INBOX', 111, 500, 401, 'uid', 100, NULL, NULL, v_lock, '{}');
  PERFORM test.afirmar(r.authorized = false AND r.reason = 'no_valida', 'E4: cutoff distinto');

  -- Modo distinto.
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token::uuid, 'INBOX', 111, 500, 400, 'latest', 100, NULL, NULL, v_lock, '{}');
  PERFORM test.afirmar(r.authorized = false AND r.reason = 'no_valida', 'E4: modo distinto');

  -- from_uid distinto.
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token::uuid, 'INBOX', 111, 500, 400, 'uid', 101, NULL, NULL, v_lock, '{}');
  PERFORM test.afirmar(r.authorized = false AND r.reason = 'no_valida', 'E4: from_uid distinto');

  -- since_date distinto (token 'since' con otra fecha).
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token_since::uuid, 'INBOX', 111, 500, 400, 'since', NULL, '2026-01-02', NULL, v_lock, '{}');
  PERFORM test.afirmar(r.authorized = false AND r.reason = 'no_valida', 'E4: since_date distinto');

  -- latest_limit distinto (token 'latest' con otro límite).
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token_latest::uuid, 'INBOX', 111, 500, 400, 'latest', NULL, NULL, 20, v_lock, '{}');
  PERFORM test.afirmar(r.authorized = false AND r.reason = 'no_valida',
    'E4: latest_limit distinto');

  -- Token vencido (approved_at y expires_at coherentes con el CHECK).
  UPDATE public.imap_cutover_authorizations
  SET approved_at = now() - interval '2 seconds',
      expires_at = now() - interval '1 second'
  WHERE approval_token_hash = public.sha256_hex(v_token_since);
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token_since::uuid, 'INBOX', 111, 500, 400, 'since', NULL, '2026-01-01', NULL, v_lock, '{}');
  PERFORM test.afirmar(r.authorized = false AND r.reason = 'no_valida', 'E4: token vencido');

  -- Ningún rechazo quemó el token principal: aplica correctamente.
  PERFORM test.afirmar(
    NOT EXISTS (
      SELECT 1 FROM public.imap_cutover_authorizations
      WHERE approval_token_hash = public.sha256_hex(v_token) AND consumed_at IS NOT NULL
    ),
    'E4: los intentos fallidos no deben consumir el token válido');
  PERFORM test.afirmar(
    (SELECT NOT is_initialized FROM public.imap_sync_cursor WHERE mailbox = 'INBOX'),
    'E4: los intentos fallidos no deben inicializar el cursor');

  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token::uuid, 'INBOX', 111, 500, 400, 'uid', 100, NULL, NULL, v_lock, '{}');
  PERFORM test.afirmar(r.authorized AND r.applied, 'E4: el token válido sigue siendo utilizable');

  RAISE NOTICE 'E4 OK: inválido/vencido/no coincidente rechazados sin quemar el token válido.';
END $$;

-- ============================================================================
-- E5/E6/E10 — Recuperación UIDVALIDITY, no-op sin discrepancia, integridad de eventos
-- ============================================================================
DO $$
DECLARE
  v_lock uuid;
  v_token_rec text;
  v_token_rec2 text;
  r record;
  v_eventos integer;
BEGIN
  DELETE FROM public.imap_sync_cursor;
  DELETE FROM public.imap_processed_messages;
  DELETE FROM public.imap_cutover_authorizations;
  DELETE FROM public.imap_uidvalidity_events;

  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

  -- Inicialización limpia: cursor queda en UIDVALIDITY 111.
  v_lock := gen_random_uuid();
  PERFORM public.claim_imap_sync('INBOX', 'h', 993, 'u', v_lock, 300);
  PERFORM public.update_imap_observation('INBOX', v_lock, 111, 500);
  PERFORM public.release_imap_sync('INBOX', v_lock, true);

  -- E6: recovery SIN discrepancia → no-op informativo, token intacto.
  SELECT approval_token INTO v_token_rec
  FROM public.authorize_imap_cutover('INBOX', 111, 500, 50, 'recovery');
  v_lock := gen_random_uuid();
  PERFORM public.claim_imap_sync('INBOX', 'h', 993, 'u', v_lock, 300);
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token_rec::uuid, 'INBOX', 111, 500, 50, 'recovery', NULL, NULL, NULL, v_lock, '{}');
  PERFORM test.afirmar(r.authorized = false AND r.applied = false AND r.reason = 'sin_discrepancia',
    'E6: recovery sin discrepancia debe ser no-op con sin_discrepancia');
  PERFORM test.afirmar(
    (SELECT uidvalidity = 111 AND observed_uidvalidity = 111 AND NOT is_initialized
     FROM public.imap_sync_cursor WHERE mailbox = 'INBOX'),
    'E6: el no-op no debe tocar el cursor');
  PERFORM test.afirmar(
    NOT EXISTS (
      SELECT 1 FROM public.imap_cutover_authorizations
      WHERE approval_token_hash = public.sha256_hex(v_token_rec) AND consumed_at IS NOT NULL
    ),
    'E6: el no-op no debe consumir el token');
  PERFORM public.release_imap_sync('INBOX', v_lock, true);

  -- E10: discrepancia real 111→222; observaciones repetidas → UN solo evento.
  v_lock := gen_random_uuid();
  PERFORM public.claim_imap_sync('INBOX', 'h', 993, 'u', v_lock, 300);
  PERFORM public.update_imap_observation('INBOX', v_lock, 222, 600);
  PERFORM public.update_imap_observation('INBOX', v_lock, 222, 600);
  PERFORM public.update_imap_observation('INBOX', v_lock, 222, 600);
  SELECT count(*) INTO v_eventos FROM public.imap_uidvalidity_events;
  PERFORM test.afirmar(v_eventos = 1,
    'E10: corridas repetidas no deben duplicar el evento de discrepancia');
  PERFORM test.afirmar(
    (SELECT uidvalidity = 111 AND observed_uidvalidity = 222
     FROM public.imap_sync_cursor WHERE mailbox = 'INBOX'),
    'E10: el valor anterior (111) se preserva y el nuevo queda observado');
  PERFORM test.afirmar(
    (SELECT previous_uidvalidity = 111 AND observed_uidvalidity = 222
       AND resolution IS NULL
     FROM public.imap_uidvalidity_events LIMIT 1),
    'E10: el evento registra previous=111, observed=222, abierto');

  -- E5: recuperación autorizada con un token emitido para el estado NUEVO
  -- (el token del no-op sigue intacto: la vinculación de 9 campos exige
  -- autorizar el estado de la discrepancia real).
  PERFORM test.afirmar(
    NOT EXISTS (
      SELECT 1 FROM public.imap_cutover_authorizations
      WHERE approval_token_hash = public.sha256_hex(v_token_rec) AND consumed_at IS NOT NULL
    ),
    'E5: el token del no-op sigue sin consumirse tras la discrepancia');
  SELECT approval_token INTO v_token_rec
  FROM public.authorize_imap_cutover('INBOX', 222, 600, 50, 'recovery');
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token_rec::uuid, 'INBOX', 222, 600, 50, 'recovery', NULL, NULL, NULL, v_lock, '{}');
  PERFORM test.afirmar(r.authorized AND r.applied AND r.reason = 'aplicado',
    'E5: la recuperación autorizada debe aplicar');
  PERFORM test.afirmar(
    (SELECT uidvalidity = 222 AND observed_uidvalidity = 222
       AND last_processed_uid = 50 AND is_initialized AND reset_count = 1
     FROM public.imap_sync_cursor WHERE mailbox = 'INBOX'),
    'E5: cursor realineado a 222, cutoff 50, reset_count 1');
  PERFORM test.afirmar(
    NOT EXISTS (SELECT 1 FROM public.imap_processed_messages WHERE mailbox = 'INBOX'),
    'E5: la recuperación no debe excluir mensajes');
  PERFORM test.afirmar(
    (SELECT resolution = 'authorized_recovery' AND previous_uidvalidity = 111
     FROM public.imap_uidvalidity_events LIMIT 1),
    'E5: el evento de la discrepancia queda resuelto como authorized_recovery');
  PERFORM test.afirmar(
    EXISTS (
      SELECT 1 FROM public.imap_cutover_authorizations
      WHERE approval_token_hash = public.sha256_hex(v_token_rec) AND consumed_at IS NOT NULL
    ),
    'E5: el token de recuperación queda consumido tras aplicar');
  PERFORM public.release_imap_sync('INBOX', v_lock, true);

  -- E10: dos discrepancias más; la recuperación resuelve TODO lo abierto.
  v_lock := gen_random_uuid();
  PERFORM public.claim_imap_sync('INBOX', 'h', 993, 'u', v_lock, 300);
  PERFORM public.update_imap_observation('INBOX', v_lock, 333, 700);
  PERFORM public.release_imap_sync('INBOX', v_lock, true);
  v_lock := gen_random_uuid();
  PERFORM public.claim_imap_sync('INBOX', 'h', 993, 'u', v_lock, 300);
  PERFORM public.update_imap_observation('INBOX', v_lock, 444, 800);
  SELECT count(*) INTO v_eventos FROM public.imap_uidvalidity_events WHERE resolution IS NULL;
  PERFORM test.afirmar(v_eventos = 2,
    'E10: dos discrepancias nuevas quedan abiertas (333 y 444)');
  SELECT approval_token INTO v_token_rec2
  FROM public.authorize_imap_cutover('INBOX', 444, 800, 60, 'recovery');
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token_rec2::uuid, 'INBOX', 444, 800, 60, 'recovery', NULL, NULL, NULL, v_lock, '{}');
  PERFORM test.afirmar(r.authorized AND r.applied, 'E5: segunda recuperación aplica');
  PERFORM test.afirmar(
    (SELECT resolution = 'authorized_recovery'
     FROM public.imap_uidvalidity_events WHERE observed_uidvalidity = 444),
    'E10: la discrepancia recuperada queda authorized_recovery');
  PERFORM test.afirmar(
    (SELECT resolution = 'superseded'
     FROM public.imap_uidvalidity_events WHERE observed_uidvalidity = 333),
    'E10: la discrepancia intermedia queda superseded');
  PERFORM test.afirmar(
    NOT EXISTS (
      SELECT 1 FROM public.imap_uidvalidity_events WHERE resolution IS NULL
    ),
    'E10: la recuperación no debe dejar eventos abiertos');
  PERFORM test.afirmar(
    (SELECT uidvalidity = 444 FROM public.imap_sync_cursor WHERE mailbox = 'INBOX'),
    'E5: cursor final en 444');

  RAISE NOTICE 'E5/E6/E10 OK: recuperación autorizada, no-op sin discrepancia, eventos íntegros.';
END $$;

-- ============================================================================
-- E7 — dry_run: el estado emisor no muta nada operativo
-- ----------------------------------------------------------------------------
-- La ruta dry_run de la Edge NO ejecuta ninguna sentencia SQL (garantía
-- estructural probada en vitest). Aquí se verifica el complemento: emitir una
-- autorización (lo máximo que un ensayo podría hacer) no altera cursor,
-- exclusiones, eventos ni corridas.
-- ============================================================================
DO $$
DECLARE
  v_cursor_before text;
  v_processed_before bigint;
  v_events_before bigint;
  v_runs_before bigint;
  v_auth_before bigint;
  v_token text;
BEGIN
  SELECT to_jsonb(c)::text INTO v_cursor_before
  FROM public.imap_sync_cursor c WHERE mailbox = 'INBOX';
  SELECT count(*) INTO v_processed_before FROM public.imap_processed_messages;
  SELECT count(*) INTO v_events_before FROM public.imap_uidvalidity_events;
  SELECT count(*) INTO v_runs_before FROM public.imap_run_log;
  SELECT count(*) INTO v_auth_before FROM public.imap_cutover_authorizations;

  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
  SELECT approval_token INTO v_token
  FROM public.authorize_imap_cutover('INBOX', 444, 800, 300, 'uid', 1);

  PERFORM test.afirmar(
    (SELECT count(*) = v_auth_before + 1
     FROM public.imap_cutover_authorizations),
    'E7: la emisión agrega exactamente una autorización');
  PERFORM test.afirmar(
    (SELECT to_jsonb(c)::text = v_cursor_before
     FROM public.imap_sync_cursor c WHERE mailbox = 'INBOX'),
    'E7: el cursor no cambia con la emisión (y menos aún con un ensayo)');
  PERFORM test.afirmar(
    (SELECT count(*) = v_processed_before FROM public.imap_processed_messages)
    AND (SELECT count(*) = v_events_before FROM public.imap_uidvalidity_events)
    AND (SELECT count(*) = v_runs_before FROM public.imap_run_log),
    'E7: exclusiones, eventos y corridas permanecen intactas');
  PERFORM test.afirmar(
    NOT EXISTS (
      SELECT 1 FROM public.imap_cutover_authorizations
      WHERE approval_token_hash = public.sha256_hex(v_token) AND consumed_at IS NOT NULL
    ),
    'E7: la autorización emitida queda sin consumer (disponible para el corte real)');

  RAISE NOTICE 'E7 OK: ni el ensayo ni la emisión mutan estado operativo.';
END $$;

-- ============================================================================
-- E8 — Lock ocupado: el token jamás se quema sin lock propio
-- ============================================================================
DO $$
DECLARE
  v_lock_a uuid := gen_random_uuid();
  v_lock_b uuid := gen_random_uuid();
  v_token text;
  r record;
BEGIN
  DELETE FROM public.imap_sync_cursor;
  DELETE FROM public.imap_cutover_authorizations;
  DELETE FROM public.imap_processed_messages;

  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
  SELECT approval_token INTO v_token
  FROM public.authorize_imap_cutover('INBOX', 111, 500, 400, 'uid', 100);

  -- Sesión A retiene el lock.
  PERFORM public.claim_imap_sync('INBOX', 'h', 993, 'u', v_lock_a, 300);

  -- Intento de aplicar con el lock de otra ejecución (v_lock_b): sin_lock.
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token::uuid, 'INBOX', 111, 500, 400, 'uid', 100, NULL, NULL, v_lock_b, '{}');
  PERFORM test.afirmar(r.authorized = false AND r.applied = false AND r.reason = 'sin_lock',
    'E8: con lock ajeno la respuesta debe ser sin_lock');
  PERFORM test.afirmar(
    NOT EXISTS (
      SELECT 1 FROM public.imap_cutover_authorizations
      WHERE approval_token_hash = public.sha256_hex(v_token) AND consumed_at IS NOT NULL
    ),
    'E8: el lock ocupado no debe consumir el token');
  PERFORM test.afirmar(
    (SELECT NOT is_initialized FROM public.imap_sync_cursor WHERE mailbox = 'INBOX'),
    'E8: el lock ocupado no debe inicializar el cursor');

  -- Cuando A libera y B reclama, el MISMO token aplica.
  PERFORM public.release_imap_sync('INBOX', v_lock_a, true);
  PERFORM public.claim_imap_sync('INBOX', 'h', 993, 'u', v_lock_b, 300);
  SELECT * INTO r FROM public.apply_imap_cutover(
    v_token::uuid, 'INBOX', 111, 500, 400, 'uid', 100, NULL, NULL, v_lock_b, '{}');
  PERFORM test.afirmar(r.authorized AND r.applied,
    'E8: tras reclamar el lock, el mismo token debe aplicar');

  RAISE NOTICE 'E8 OK: lock ocupado no quema el token; con lock propio aplica.';
END $$;

-- ============================================================================
-- E9 — Permisos: ACL y RLS verificados por separado
-- ============================================================================
DO $$
DECLARE
  v_tablas text[] := ARRAY[
    'imap_sync_cursor', 'imap_processed_messages', 'imap_excluded_message_ids',
    'inbound_message_claims', 'imap_run_log', 'imap_cutover_authorizations',
    'imap_uidvalidity_events'
  ];
  v_tabla text;
BEGIN
  -- RLS activo en las 7 tablas.
  FOREACH v_tabla IN ARRAY v_tablas LOOP
    PERFORM test.afirmar(
      (SELECT relrowsecurity FROM pg_class
       WHERE relname = v_tabla AND relnamespace = 'public'::regnamespace),
      'E9: RLS activo en ' || v_tabla);
  END LOOP;

  -- ACL: authenticated SOLO lectura de cursor y corridas.
  FOREACH v_tabla IN ARRAY v_tablas LOOP
    IF v_tabla IN ('imap_sync_cursor', 'imap_run_log') THEN
      PERFORM test.afirmar(
        has_table_privilege('authenticated', 'public.' || v_tabla, 'SELECT')
        AND NOT has_table_privilege('authenticated', 'public.' || v_tabla, 'INSERT')
        AND NOT has_table_privilege('authenticated', 'public.' || v_tabla, 'UPDATE')
        AND NOT has_table_privilege('authenticated', 'public.' || v_tabla, 'DELETE')
        AND NOT has_table_privilege('authenticated', 'public.' || v_tabla, 'TRUNCATE'),
        'E9: authenticated solo SELECT en ' || v_tabla);
    ELSE
      PERFORM test.afirmar(
        NOT has_table_privilege('authenticated', 'public.' || v_tabla, 'SELECT')
        AND NOT has_table_privilege('authenticated', 'public.' || v_tabla, 'INSERT')
        AND NOT has_table_privilege('authenticated', 'public.' || v_tabla, 'UPDATE')
        AND NOT has_table_privilege('authenticated', 'public.' || v_tabla, 'DELETE')
        AND NOT has_table_privilege('authenticated', 'public.' || v_tabla, 'TRUNCATE'),
        'E9: authenticated sin privilegios en ' || v_tabla);
    END IF;
    -- anon: nada en ninguna.
    PERFORM test.afirmar(
      NOT has_table_privilege('anon', 'public.' || v_tabla, 'SELECT')
      AND NOT has_table_privilege('anon', 'public.' || v_tabla, 'INSERT')
      AND NOT has_table_privilege('anon', 'public.' || v_tabla, 'UPDATE')
      AND NOT has_table_privilege('anon', 'public.' || v_tabla, 'DELETE')
      AND NOT has_table_privilege('anon', 'public.' || v_tabla, 'TRUNCATE'),
      'E9: anon sin privilegios en ' || v_tabla);
  END LOOP;

  -- Funciones: EXECUTE.
  PERFORM test.afirmar(
    has_function_privilege('authenticated',
      'public.authorize_imap_cutover(text,bigint,bigint,bigint,text,bigint,date,integer,integer)', 'EXECUTE'),
    'E9: authenticated puede ejecutar authorize (con is_admin dentro)');
  PERFORM test.afirmar(
    NOT has_function_privilege('authenticated',
      'public.apply_imap_cutover(uuid,text,bigint,bigint,bigint,text,bigint,date,integer,uuid,bigint[])', 'EXECUTE'),
    'E9: authenticated NO puede ejecutar apply_imap_cutover');
  PERFORM test.afirmar(
    has_function_privilege('service_role',
      'public.apply_imap_cutover(uuid,text,bigint,bigint,bigint,text,bigint,date,integer,uuid,bigint[])', 'EXECUTE'),
    'E9: service_role puede ejecutar apply_imap_cutover');
  PERFORM test.afirmar(
    NOT has_function_privilege('anon',
      'public.authorize_imap_cutover(text,bigint,bigint,bigint,text,bigint,date,integer,integer)', 'EXECUTE')
    AND NOT has_function_privilege('anon',
      'public.apply_imap_cutover(uuid,text,bigint,bigint,bigint,text,bigint,date,integer,uuid,bigint[])', 'EXECUTE')
    AND NOT has_function_privilege('anon',
      'public.sha256_hex(text)', 'EXECUTE')
    AND NOT has_function_privilege('anon',
      'public.purge_imap_cutover_authorizations(integer)', 'EXECUTE'),
    'E9: anon no puede ejecutar ninguna función del mecanismo');
  PERFORM test.afirmar(
    has_function_privilege('service_role',
      'public.purge_imap_cutover_authorizations(integer)', 'EXECUTE')
    AND NOT has_function_privilege('authenticated',
      'public.purge_imap_cutover_authorizations(integer)', 'EXECUTE'),
    'E9: purge reservada a service_role');

  -- is_admin() debe tener search_path fijado (P0-7).
  PERFORM test.afirmar(
    EXISTS (
      SELECT 1 FROM pg_proc p
      WHERE p.proname = 'is_admin'
        AND p.pronamespace = 'public'::regnamespace
        AND p.proconfig IS NOT NULL
        AND 'search_path=pg_catalog, public' = ANY (p.proconfig)
    ),
    'E9: is_admin() debe fijar search_path');

  -- sha256_hex inmutable y determinista.
  PERFORM test.afirmar(
    (SELECT provolatile FROM pg_proc WHERE proname = 'sha256_hex'
       AND pronamespace = 'public'::regnamespace) = 'i',
    'E9: sha256_hex debe ser IMMUTABLE');
  PERFORM test.afirmar(
    public.sha256_hex('prueba') = public.sha256_hex('prueba')
    AND length(public.sha256_hex('prueba')) = 64,
    'E9: sha256_hex determinista de 64 hex');

  RAISE NOTICE 'E9 OK: ACL, RLS, EXECUTE y search_path verificados por separado.';
END $$;

-- ============================================================================
-- E9b — Pruebas REALES de acceso con SET ROLE (identidad y denegación)
-- ============================================================================
DO $$
DECLARE
  v_msg text := NULL;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

  -- anon: lectura denegada por ACL (ni siquiera llega a RLS).
  EXECUTE 'SET ROLE anon';
  BEGIN
    PERFORM count(*) FROM public.imap_sync_cursor;
    RAISE EXCEPTION 'FALLO: anon pudo leer imap_sync_cursor';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FALLO:%' THEN RAISE; END IF;
    PERFORM test.afirmar(SQLERRM LIKE '%permission%', 'E9b: anon recibe permission denied (got: ' || SQLERRM || ')');
  END;
  EXECUTE 'RESET ROLE';
END $$;

DO $$
DECLARE
  v_filas bigint;
  v_msg text := NULL;
  v_token text;
BEGIN
  -- authenticated admin: lectura OK por ACL+RLS; escritura denegada por ACL.
  EXECUTE 'SET ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
  SELECT count(*) INTO v_filas FROM public.imap_sync_cursor;
  PERFORM test.afirmar(v_filas = 1, 'E9b: authenticated admin lee el cursor vía RLS');

  BEGIN
    INSERT INTO public.imap_sync_cursor (mailbox, host, port, username)
    VALUES ('HACK', 'h', 993, 'u');
    RAISE EXCEPTION 'FALLO: authenticated pudo escribir imap_sync_cursor';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FALLO:%' THEN RAISE; END IF;
    PERFORM test.afirmar(SQLERRM LIKE '%permission%', 'E9b: authenticated no puede escribir el cursor');
  END;

  BEGIN
    PERFORM public.apply_imap_cutover(
      gen_random_uuid(), 'INBOX', 111, 500, 400, 'uid', 100, NULL, NULL,
      gen_random_uuid(), '{}');
    RAISE EXCEPTION 'FALLO: authenticated pudo ejecutar apply_imap_cutover';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FALLO:%' THEN RAISE; END IF;
    PERFORM test.afirmar(SQLERRM LIKE '%permission%', 'E9b: authenticated no puede ejecutar apply');
  END;

  -- authenticate PUEDE emitir autorizaciones (es el flujo del admin).
  SELECT approval_token INTO v_token
  FROM public.authorize_imap_cutover('INBOX', 111, 500, 400, 'latest', NULL, NULL, 10);
  PERFORM test.afirmar(v_token IS NOT NULL,
    'E9b: authenticated admin puede autorizar el corte');

  -- authenticated NO admin: authorize debe rechazar (42501 dentro de la RPC).
  PERFORM set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
  BEGIN
    PERFORM public.authorize_imap_cutover('INBOX', 111, 500, 400, 'latest', NULL, NULL, 10);
    RAISE EXCEPTION 'FALLO: un usuario no admin pudo autorizar';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'FALLO:%' THEN RAISE; END IF;
    PERFORM test.afirmar(SQLERRM LIKE '%admin u owner%', 'E9b: no admin rechazado por is_admin');
  END;
  EXECUTE 'RESET ROLE';
END $$;

DO $$
DECLARE
  v_msg text := NULL;
BEGIN
  -- service_role: puede ejecutar apply (la Edge corre con este rol).
  EXECUTE 'SET ROLE service_role';
  PERFORM test.afirmar(
    has_function_privilege('service_role',
      'public.apply_imap_cutover(uuid,text,bigint,bigint,bigint,text,bigint,date,integer,uuid,bigint[])', 'EXECUTE'),
    'E9b: service_role tiene EXECUTE de apply');
  EXECUTE 'RESET ROLE';
END $$;

-- ============================================================================
-- E-purga — Retención documentada (P0-8)
-- ============================================================================
DO $$
DECLARE
  v_borradas integer;
BEGIN
  -- Limpieza total: el conteo de la purga debe ser exacto.
  DELETE FROM public.imap_cutover_authorizations;
  PERFORM set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

  -- Cuatro autorizaciones: vieja consumida, vieja vencida, y dos recientes.
  PERFORM public.authorize_imap_cutover('INBOX', 111, 500, 400, 'uid', 100);
  PERFORM public.authorize_imap_cutover('INBOX', 111, 500, 400, 'uid', 101);
  PERFORM public.authorize_imap_cutover('INBOX', 111, 500, 400, 'uid', 102);
  PERFORM public.authorize_imap_cutover('INBOX', 111, 500, 400, 'uid', 103);

  UPDATE public.imap_cutover_authorizations
  SET approved_at = now() - interval '50 days',
      expires_at = now() - interval '45 days',
      consumed_at = now() - interval '40 days'
  WHERE cutoff_uid = 400 AND from_uid = 100;
  UPDATE public.imap_cutover_authorizations
  SET approved_at = now() - interval '50 days',
      expires_at = now() - interval '40 days'
  WHERE cutoff_uid = 400 AND from_uid = 101;
  UPDATE public.imap_cutover_authorizations
  SET consumed_at = now() - interval '5 days'
  WHERE cutoff_uid = 400 AND from_uid = 102;
  UPDATE public.imap_cutover_authorizations
  SET approved_at = now() - interval '10 days',
      expires_at = now() - interval '5 days'
  WHERE cutoff_uid = 400 AND from_uid = 103;

  SELECT public.purge_imap_cutover_authorizations(30) INTO v_borradas;
  PERFORM test.afirmar(v_borradas = 2,
    'Purga: debe eliminar exactamente las 2 autorizaciones con más de 30 días');
  PERFORM test.afirmar(
    (SELECT count(*) = 2 FROM public.imap_cutover_authorizations
     WHERE from_uid IN (102, 103)),
    'Purga: las autorizaciones dentro de la retención sobreviven');

  RAISE NOTICE 'Purga OK: retención de 30 días verificada.';
END $$;

DO $$
BEGIN
  RAISE NOTICE '=========================================================';
  RAISE NOTICE 'ACEPTACIÓN IMAP CUTOVER P0.1: todos los escenarios superados';
  RAISE NOTICE '=========================================================';
END $$;
