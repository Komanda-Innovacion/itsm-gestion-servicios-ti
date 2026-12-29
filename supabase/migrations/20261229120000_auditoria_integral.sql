-- ============================================================================
-- Auditoría integral: captura confiable, cobertura de Configuración,
-- identificadores textuales, configuración legible y auditoría de IMAP.
-- ============================================================================

-- 1) Identificadores de entidad como texto (UUID, folios, correos)
ALTER TABLE public.audit_log
  ALTER COLUMN entity_id TYPE text USING entity_id::text;

ALTER TABLE public.audit_log_archive
  ALTER COLUMN entity_id TYPE text USING entity_id::text;

ALTER TABLE public.audit_config
  ALTER COLUMN updated_by TYPE text USING updated_by::text;

-- Campos sensibles por defecto: incluir webhooks y credenciales de integración
ALTER TABLE public.audit_config
  ALTER COLUMN sensitive_fields
  SET DEFAULT '["password","token","api_key","secret","private_key","webhook","authorization"]'::jsonb;

UPDATE public.audit_config
SET sensitive_fields = CASE
  WHEN sensitive_fields IS NULL OR jsonb_typeof(sensitive_fields) <> 'array'
    THEN '["password","token","api_key","secret","private_key","webhook","authorization"]'::jsonb
  ELSE sensitive_fields
    || CASE WHEN sensitive_fields ? 'webhook' THEN '[]'::jsonb ELSE '["webhook"]'::jsonb END
    || CASE WHEN sensitive_fields ? 'authorization' THEN '[]'::jsonb ELSE '["authorization"]'::jsonb END
END
WHERE id = 1;

-- 2) Catálogo de acciones: se agregan acciones de IMAP
ALTER TABLE public.audit_log DROP CONSTRAINT IF EXISTS chk_audit_action;
ALTER TABLE public.audit_log ADD CONSTRAINT chk_audit_action CHECK (
  action IN (
    'CREATE','READ','UPDATE','DELETE','LOGIN','LOGOUT',
    'LOGIN_FAILED','EXPORT','PRINT','ASSIGN','APPROVE','REJECT','RESTORE',
    'TRANSFER_REQUESTED','TRANSFER_APPROVED','TRANSFER_REJECTED',
    'TRANSFER_EXECUTED','TRANSFER_COMPLETED','TRANSFER_CANCELLED',
    'REVEAL','COPY','SHARE',
    'IMAP_SYNC','IMAP_SYNC_FAILED','IMAP_CONNECTIVITY_TEST',
    'IMAP_MESSAGE_ERROR','IMAP_MESSAGE_REJECTED'
  )
);

DO $$
DECLARE
  v_conname text;
BEGIN
  FOR v_conname IN
    SELECT conname
    FROM pg_constraint
    WHERE contype = 'c'
      AND conrelid = 'public.audit_log_archive'::regclass
      AND pg_get_constraintdef(oid) ILIKE '%action%'
  LOOP
    EXECUTE format('ALTER TABLE public.audit_log_archive DROP CONSTRAINT %I', v_conname);
  END LOOP;
END $$;

ALTER TABLE public.audit_log_archive ADD CONSTRAINT chk_audit_action CHECK (
  action IN (
    'CREATE','READ','UPDATE','DELETE','LOGIN','LOGOUT',
    'LOGIN_FAILED','EXPORT','PRINT','ASSIGN','APPROVE','REJECT','RESTORE',
    'TRANSFER_REQUESTED','TRANSFER_APPROVED','TRANSFER_REJECTED',
    'TRANSFER_EXECUTED','TRANSFER_COMPLETED','TRANSFER_CANCELLED',
    'REVEAL','COPY','SHARE',
    'IMAP_SYNC','IMAP_SYNC_FAILED','IMAP_CONNECTIVITY_TEST',
    'IMAP_MESSAGE_ERROR','IMAP_MESSAGE_REJECTED'
  )
);

-- 3) Inmutabilidad configurable (por defecto TRUE)
CREATE OR REPLACE FUNCTION public.prevent_audit_mod()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_immutable boolean;
BEGIN
  SELECT COALESCE(is_immutable, TRUE) INTO v_immutable
  FROM public.audit_config WHERE id = 1;

  IF COALESCE(v_immutable, TRUE) THEN
    RAISE EXCEPTION 'audit_log es inmutable. Use el proceso de retención para purgar registros.';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

-- 4) Redacción recursiva de campos sensibles (claves y arreglos de cambios)
CREATE OR REPLACE FUNCTION public.audit_is_sensitive_key(p_key text, p_fields jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(COALESCE(p_fields, '[]'::jsonb)) AS f
    WHERE f <> ''
      AND p_key IS NOT NULL
      AND position(lower(f) IN lower(p_key)) > 0
  );
$$;

CREATE OR REPLACE FUNCTION public.audit_redact_jsonb(p_value jsonb, p_fields jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_result jsonb;
  v_key text;
  v_item jsonb;
BEGIN
  IF p_value IS NULL THEN
    RETURN NULL;
  END IF;

  CASE jsonb_typeof(p_value)
    WHEN 'object' THEN
      -- Forma de cambios por campo: { field, old, new }
      IF p_value ? 'field' THEN
        IF public.audit_is_sensitive_key(p_value->>'field', p_fields) THEN
          v_result := p_value;
          IF v_result ? 'old' AND v_result->'old' IS NOT NULL THEN
            v_result := jsonb_set(v_result, '{old}', to_jsonb('***REDACTED***'::text));
          END IF;
          IF v_result ? 'new' AND v_result->'new' IS NOT NULL THEN
            v_result := jsonb_set(v_result, '{new}', to_jsonb('***REDACTED***'::text));
          END IF;
          RETURN v_result;
        END IF;
      END IF;

      v_result := '{}'::jsonb;
      FOR v_key IN SELECT jsonb_object_keys(p_value) LOOP
        IF public.audit_is_sensitive_key(v_key, p_fields) THEN
          v_result := v_result || jsonb_build_object(v_key, '***REDACTED***');
        ELSE
          v_result := v_result || jsonb_build_object(
            v_key,
            public.audit_redact_jsonb(p_value -> v_key, p_fields)
          );
        END IF;
      END LOOP;
      RETURN v_result;

    WHEN 'array' THEN
      SELECT COALESCE(
        jsonb_agg(public.audit_redact_jsonb(elem, p_fields)),
        '[]'::jsonb
      )
      INTO v_result
      FROM jsonb_array_elements(p_value) AS elem;
      RETURN v_result;

    ELSE
      RETURN p_value;
  END CASE;
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_redact_text(p_text text, p_fields jsonb)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF p_text IS NULL THEN
    RETURN NULL;
  END IF;

  IF left(btrim(p_text), 1) IN ('{', '[') THEN
    BEGIN
      RETURN public.audit_redact_jsonb(p_text::jsonb, p_fields)::text;
    EXCEPTION WHEN others THEN
      RETURN p_text;
    END;
  END IF;

  RETURN p_text;
END;
$$;

-- 5) Registro central de auditoría (RPC segura, deriva actor desde auth.uid)
CREATE OR REPLACE FUNCTION public.log_audit_event(p_event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_action text := upper(COALESCE(p_event->>'action', ''));
  v_module text := COALESCE(NULLIF(p_event->>'module', ''), 'system');
  v_entity_id text := NULLIF(p_event->>'entity_id', '');
  v_severity text := upper(COALESCE(p_event->>'severity', ''));
  v_actor_name text;
  v_actor_role text;
  v_profile_name text;
  v_profile_role text;
  v_config public.audit_config%ROWTYPE;
  v_fields jsonb;
  v_is_sensitive boolean := COALESCE((p_event->>'is_sensitive')::boolean, FALSE);
  v_field text := NULLIF(p_event->>'field_name', '');
  v_old text;
  v_new text;
  v_additional jsonb;
  v_old_raw jsonb := p_event->'old_value';
  v_new_raw jsonb := p_event->'new_value';
  v_additional_raw jsonb := p_event->'additional_data';
  v_row public.audit_log%ROWTYPE;
BEGIN
  IF v_action NOT IN (
    'CREATE','READ','UPDATE','DELETE','LOGIN','LOGOUT',
    'LOGIN_FAILED','EXPORT','PRINT','ASSIGN','APPROVE','REJECT','RESTORE',
    'TRANSFER_REQUESTED','TRANSFER_APPROVED','TRANSFER_REJECTED',
    'TRANSFER_EXECUTED','TRANSFER_COMPLETED','TRANSFER_CANCELLED',
    'REVEAL','COPY','SHARE',
    'IMAP_SYNC','IMAP_SYNC_FAILED','IMAP_CONNECTIVITY_TEST',
    'IMAP_MESSAGE_ERROR','IMAP_MESSAGE_REJECTED'
  ) THEN
    RAISE EXCEPTION 'Acción de auditoría inválida: %', v_action;
  END IF;

  SELECT * INTO v_config FROM public.audit_config WHERE id = 1;
  v_fields := COALESCE(v_config.sensitive_fields, '[]'::jsonb);

  -- El rol READ solo se registra si la configuración lo habilita
  IF v_action = 'READ' AND NOT COALESCE(v_config.track_reads, FALSE) THEN
    RETURN NULL;
  END IF;

  -- Actor: si hay sesión se deriva del perfil; sin sesión (service_role,
  -- SQL editor o trigger del sistema) se aceptan los datos del sistema.
  IF v_uid IS NOT NULL THEN
    SELECT
      COALESCE(NULLIF(full_name, ''), NULLIF(username, ''), id::text),
      COALESCE(role, 'read_only')
    INTO v_profile_name, v_profile_role
    FROM public.profiles
    WHERE id = v_uid;

    v_actor_name := COALESCE(v_profile_name, v_uid::text);
    v_actor_role := COALESCE(v_profile_role, 'read_only');
  ELSE
    v_actor_name := COALESCE(NULLIF(p_event->>'actor_username', ''), 'Sistema');
    v_actor_role := COALESCE(NULLIF(p_event->>'actor_role', ''), 'system');
  END IF;

  -- Severidad automática si no viene informada
  IF v_severity NOT IN ('INFO','LOW','MEDIUM','HIGH','CRITICAL') THEN
    v_severity := CASE
      WHEN v_action IN ('DELETE','REJECT','RESTORE') THEN 'CRITICAL'
      WHEN v_action IN (
        'LOGIN_FAILED','EXPORT','APPROVE','ASSIGN',
        'TRANSFER_APPROVED','TRANSFER_REJECTED','TRANSFER_EXECUTED','TRANSFER_COMPLETED',
        'REVEAL','COPY','SHARE','IMAP_SYNC_FAILED',
        'IMAP_MESSAGE_ERROR','IMAP_MESSAGE_REJECTED'
      ) THEN 'HIGH'
      WHEN v_action IN (
        'UPDATE','CREATE','TRANSFER_REQUESTED','TRANSFER_CANCELLED',
        'IMAP_SYNC','IMAP_CONNECTIVITY_TEST'
      ) THEN 'MEDIUM'
      ELSE 'INFO'
    END;
  END IF;

  IF public.audit_is_sensitive_key(v_field, v_fields) THEN
    v_is_sensitive := TRUE;
  END IF;

  IF v_is_sensitive AND v_field IS NOT NULL THEN
    v_old := CASE WHEN v_old_raw IS NULL OR jsonb_typeof(v_old_raw) = 'null'
      THEN NULL ELSE '***REDACTED***' END;
    v_new := CASE WHEN v_new_raw IS NULL OR jsonb_typeof(v_new_raw) = 'null'
      THEN NULL ELSE '***REDACTED***' END;
  ELSE
    IF v_old_raw IS NULL OR jsonb_typeof(v_old_raw) = 'null' THEN
      v_old := NULL;
    ELSIF jsonb_typeof(v_old_raw) IN ('object','array') THEN
      v_old := public.audit_redact_jsonb(v_old_raw, v_fields)::text;
      IF v_old IS DISTINCT FROM v_old_raw::text THEN v_is_sensitive := TRUE; END IF;
    ELSE
      v_old := public.audit_redact_text(v_old_raw #>> '{}', v_fields);
      IF v_old IS DISTINCT FROM (v_old_raw #>> '{}') THEN v_is_sensitive := TRUE; END IF;
    END IF;

    IF v_new_raw IS NULL OR jsonb_typeof(v_new_raw) = 'null' THEN
      v_new := NULL;
    ELSIF jsonb_typeof(v_new_raw) IN ('object','array') THEN
      v_new := public.audit_redact_jsonb(v_new_raw, v_fields)::text;
      IF v_new IS DISTINCT FROM v_new_raw::text THEN v_is_sensitive := TRUE; END IF;
    ELSE
      v_new := public.audit_redact_text(v_new_raw #>> '{}', v_fields);
      IF v_new IS DISTINCT FROM (v_new_raw #>> '{}') THEN v_is_sensitive := TRUE; END IF;
    END IF;
  END IF;

  IF v_additional_raw IS NULL OR jsonb_typeof(v_additional_raw) = 'null' THEN
    v_additional := NULL;
  ELSE
    v_additional := public.audit_redact_jsonb(v_additional_raw, v_fields);
    IF v_additional IS DISTINCT FROM v_additional_raw THEN v_is_sensitive := TRUE; END IF;
  END IF;

  INSERT INTO public.audit_log (
    user_id,
    username,
    user_role,
    user_ip,
    user_agent,
    session_id,
    action,
    module,
    entity_type,
    entity_id,
    entity_description,
    field_name,
    old_value,
    new_value,
    change_reason,
    severity,
    is_sensitive,
    correlation_id,
    application_version,
    additional_data
  ) VALUES (
    0,
    v_actor_name,
    v_actor_role,
    NULLIF(p_event->>'user_ip', ''),
    NULLIF(p_event->>'user_agent', ''),
    COALESCE(NULLIF(p_event->>'session_id', ''), v_uid::text),
    v_action,
    v_module,
    COALESCE(NULLIF(p_event->>'entity_type', ''), 'sistema'),
    v_entity_id,
    NULLIF(p_event->>'entity_description', ''),
    v_field,
    v_old,
    v_new,
    NULLIF(p_event->>'change_reason', ''),
    v_severity,
    v_is_sensitive,
    COALESCE(NULLIF(p_event->>'correlation_id', ''), 'cid-' || extract(epoch from now())::bigint || '-' || substr(md5(random()::text), 1, 8)),
    COALESCE(NULLIF(p_event->>'application_version', ''), 'V3.09'),
    v_additional
  )
  RETURNING * INTO v_row;

  RETURN to_jsonb(v_row);
END;
$$;

REVOKE ALL ON FUNCTION public.log_audit_event(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_audit_event(jsonb) TO authenticated, service_role;

-- 6) Políticas RLS: lectura admin/auditor/owner; inserción directa bloqueada
DROP POLICY IF EXISTS audit_log_insert_all ON public.audit_log;

-- Se revoca TODO privilegio a anon/authenticated (incluye TRUNCATE y REFERENCES,
-- que no respetan RLS) y se concede únicamente lectura a authenticated.
REVOKE ALL ON public.audit_log FROM anon, authenticated;
GRANT SELECT ON public.audit_log TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.audit_log TO service_role;

REVOKE ALL ON public.audit_log_archive FROM anon, authenticated;
GRANT SELECT ON public.audit_log_archive TO authenticated;
GRANT ALL ON public.audit_log_archive TO service_role;

-- audit_config: lectura admin/owner/auditor; escritura mediante RPC.
-- El webhook de Slack es un secreto: no se expone por SELECT al cliente.
DROP POLICY IF EXISTS audit_config_admin ON public.audit_config;
DROP POLICY IF EXISTS audit_config_select ON public.audit_config;
CREATE POLICY audit_config_select ON public.audit_config
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles up
      WHERE up.id = auth.uid()
        AND up.role IN ('admin', 'owner', 'auditor')
    )
  );

REVOKE ALL ON public.audit_config FROM anon, authenticated;
GRANT SELECT (
  id, retention_days, is_immutable, track_reads, auto_export_enabled,
  auto_export_period, alert_email, enable_real_time, sensitive_fields,
  updated_at, updated_by
) ON public.audit_config TO authenticated;
GRANT ALL ON public.audit_config TO service_role;

CREATE OR REPLACE FUNCTION public.update_audit_config(p_changes jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_role text;
  v_row public.audit_config%ROWTYPE;
  v_retention integer;
  v_period text;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'No autenticado' USING ERRCODE = '42501';
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = v_actor;
  IF v_role NOT IN ('admin', 'owner') THEN
    RAISE EXCEPTION 'No autorizado: solo administradores o propietarios pueden cambiar la configuración de auditoría'
      USING ERRCODE = '42501';
  END IF;

  IF p_changes ? 'retention_days' THEN
    v_retention := (p_changes->>'retention_days')::integer;
    IF v_retention IS NULL OR v_retention < 30 OR v_retention > 3650 THEN
      RAISE EXCEPTION 'Los días de retención deben estar entre 30 y 3650';
    END IF;
  END IF;

  IF p_changes ? 'auto_export_period' THEN
    v_period := p_changes->>'auto_export_period';
    IF v_period IS NOT NULL AND v_period NOT IN ('daily','weekly','monthly') THEN
      RAISE EXCEPTION 'Periodo de exportación inválido';
    END IF;
  END IF;

  IF p_changes ? 'sensitive_fields' AND (
    jsonb_typeof(p_changes->'sensitive_fields') IS DISTINCT FROM 'array'
    OR EXISTS (
      SELECT 1
      FROM jsonb_array_elements(p_changes->'sensitive_fields') AS elem
      WHERE jsonb_typeof(elem) <> 'string'
    )
  ) THEN
    RAISE EXCEPTION 'sensitive_fields debe ser una lista de texto';
  END IF;

  UPDATE public.audit_config SET
    retention_days = CASE WHEN p_changes ? 'retention_days'
      THEN (p_changes->>'retention_days')::integer ELSE retention_days END,
    is_immutable = CASE WHEN p_changes ? 'is_immutable'
      THEN (p_changes->>'is_immutable')::boolean ELSE is_immutable END,
    track_reads = CASE WHEN p_changes ? 'track_reads'
      THEN (p_changes->>'track_reads')::boolean ELSE track_reads END,
    auto_export_enabled = CASE WHEN p_changes ? 'auto_export_enabled'
      THEN (p_changes->>'auto_export_enabled')::boolean ELSE auto_export_enabled END,
    auto_export_period = CASE WHEN p_changes ? 'auto_export_period'
      THEN NULLIF(p_changes->>'auto_export_period', '') ELSE auto_export_period END,
    alert_email = CASE WHEN p_changes ? 'alert_email'
      THEN NULLIF(btrim(p_changes->>'alert_email'), '') ELSE alert_email END,
    enable_real_time = CASE WHEN p_changes ? 'enable_real_time'
      THEN (p_changes->>'enable_real_time')::boolean ELSE enable_real_time END,
    sensitive_fields = CASE WHEN p_changes ? 'sensitive_fields'
      THEN p_changes->'sensitive_fields' ELSE sensitive_fields END,
    slack_webhook_url = CASE WHEN p_changes ? 'slack_webhook_url'
      THEN NULLIF(btrim(p_changes->>'slack_webhook_url'), '') ELSE slack_webhook_url END,
    updated_at = now(),
    updated_by = v_actor::text
  WHERE id = 1
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No existe la configuración de auditoría';
  END IF;

  RETURN to_jsonb(v_row) - 'slack_webhook_url';
END;
$$;

REVOKE ALL ON FUNCTION public.update_audit_config(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_audit_config(jsonb) TO authenticated, service_role;

-- 7) Trigger genérico para auditar todos los módulos/submódulos de Configuración
CREATE OR REPLACE FUNCTION public.audit_config_table_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_old jsonb;
  v_new jsonb;
  v_action text;
  v_entity_id text;
  v_desc text;
  v_key text;
  v_old_val jsonb;
  v_new_val jsonb;
  v_changes jsonb := '[]'::jsonb;
  v_fields jsonb := '[]'::jsonb;
  v_ignore text[] := ARRAY[
    'updated_at','created_at','actualizado_en','actualizado_por','updated_by'
  ];
BEGIN
  BEGIN
    IF TG_OP = 'INSERT' THEN
      v_action := 'CREATE';
      v_new := to_jsonb(NEW);
    ELSIF TG_OP = 'UPDATE' THEN
      v_action := 'UPDATE';
      v_old := to_jsonb(OLD);
      v_new := to_jsonb(NEW);
    ELSE
      v_action := 'DELETE';
      v_old := to_jsonb(OLD);
    END IF;

    SELECT COALESCE(sensitive_fields, '[]'::jsonb)
    INTO v_fields
    FROM public.audit_config WHERE id = 1;

    v_entity_id := COALESCE(
      v_new->>'id', v_old->>'id',
      v_new->>'module_key', v_old->>'module_key',
      v_new->>'clave', v_old->>'clave',
      v_new->>'key', v_old->>'key',
      v_new->>'code', v_old->>'code'
    );

    IF v_action = 'UPDATE' THEN
      FOR v_key IN SELECT jsonb_object_keys(v_new) LOOP
        IF v_key = ANY(v_ignore) THEN CONTINUE; END IF;
        IF TG_TABLE_NAME = 'profiles' AND v_key = 'role' THEN CONTINUE; END IF;
        v_old_val := v_old -> v_key;
        v_new_val := v_new -> v_key;
        IF v_old_val IS DISTINCT FROM v_new_val THEN
          -- La redacción y el marcado de is_sensitive los aplica log_audit_event
          -- de forma recursiva; aquí se envían los valores originales.
          v_changes := v_changes || jsonb_build_array(
            jsonb_build_object('field', v_key, 'old', v_old_val, 'new', v_new_val)
          );
        END IF;
      END LOOP;

      IF jsonb_array_length(v_changes) = 0 THEN
        RETURN NEW;
      END IF;
    END IF;

    v_desc := CASE TG_TABLE_NAME
      WHEN 'platform_identity' THEN 'Identidad de la plataforma'
      WHEN 'audit_config' THEN 'Configuración de auditoría'
      WHEN 'ticket_email_settings' THEN 'Correos de tickets'
      WHEN 'weekly_summary_settings' THEN 'Resumen semanal'
      WHEN 'monthly_report_settings' THEN 'Reporte mensual'
      WHEN 'module_settings' THEN COALESCE(v_new->>'module_key', v_old->>'module_key')
      ELSE COALESCE(
        v_new->>'nombre', v_new->>'name', v_new->>'full_name', v_new->>'razon_social',
        v_new->>'title', v_new->>'nombre_organizacion', v_new->>'clave', v_new->>'email',
        v_old->>'nombre', v_old->>'name', v_old->>'full_name', v_old->>'razon_social',
        v_old->>'title', v_old->>'nombre_organizacion', v_old->>'clave', v_old->>'email'
      )
    END;

    PERFORM public.log_audit_event(jsonb_build_object(
      'action', v_action,
      'module', CASE WHEN TG_TABLE_NAME = 'profiles' THEN 'usuarios' ELSE 'configuration' END,
      'entity_type', TG_TABLE_NAME,
      'entity_id', v_entity_id,
      'entity_description', v_desc,
      'old_value', CASE WHEN v_action = 'DELETE' THEN v_old ELSE NULL END,
      'new_value', CASE WHEN v_action = 'CREATE' THEN v_new ELSE NULL END,
      'additional_data', CASE WHEN v_action = 'UPDATE'
        THEN jsonb_build_object('changes', v_changes)
        ELSE NULL END,
      'severity', CASE WHEN v_action = 'DELETE' THEN 'CRITICAL' ELSE 'MEDIUM' END
    ));

  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'No se pudo auditar el cambio en % (%): %', TG_TABLE_NAME, TG_OP, SQLERRM;
  END;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t text;
  v_tables text[] := ARRAY[
    'platform_identity',
    'module_settings',
    'ticket_email_settings',
    'equipment_types',
    'business_units',
    'suppliers',
    'supplier_contacts',
    'maintenance_checklists',
    'maintenance_checklist_items',
    'activity_report_templates',
    'activity_report_template_items',
    'profiles',
    'ticket_categories',
    'accounts',
    'branches',
    'contacts',
    'contact_branches',
    'service_policies',
    'policy_plans',
    'helpdesk_clients',
    'factura_email_destinatarios',
    'weekly_summary_settings',
    'weekly_summary_recipients',
    'monthly_report_settings',
    'knowledge_config',
    'audit_config',
    'endpoint_analytics_settings',
    'subscription_settings',
    'subscription_recipients',
    'subscription_senders',
    'subscription_categories',
    'subscription_providers',
    'subscription_notification_rules',
    'subscription_notification_templates',
    'endpoint_rules',
    'endpoint_risk_weights',
    'meeting_templates',
    'locations',
    'predefined_responses'
  ];
BEGIN
  FOREACH t IN ARRAY v_tables LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format(
        'DROP TRIGGER IF EXISTS trg_audit_config_change ON public.%I',
        t
      );
      EXECUTE format(
        'CREATE TRIGGER trg_audit_config_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.audit_config_table_change()',
        t
      );
    END IF;
  END LOOP;
END $$;

-- 8) Trigger de cambio de rol: alinear con columnas y bitácora central
CREATE OR REPLACE FUNCTION public.guard_profile_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id uuid := auth.uid();
  actor_role text;
  other_owner_count integer;
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF actor_id IS NOT NULL THEN
      SELECT role INTO actor_role FROM public.profiles WHERE id = actor_id;

      IF actor_id = NEW.id THEN
        RAISE EXCEPTION 'No puedes cambiar tu propio rol. Solicita el cambio a otro owner o administrador.';
      END IF;

      IF actor_role IS DISTINCT FROM 'admin' AND actor_role IS DISTINCT FROM 'owner' THEN
        RAISE EXCEPTION 'No autorizado: solo admin u owner pueden cambiar roles de usuario';
      END IF;

      IF NEW.role = 'owner' AND actor_role IS DISTINCT FROM 'owner' THEN
        RAISE EXCEPTION 'No autorizado: solo un owner puede asignar el rol owner';
      END IF;

      IF OLD.role = 'owner' AND NEW.role IS DISTINCT FROM 'owner'
         AND actor_role IS DISTINCT FROM 'owner' THEN
        RAISE EXCEPTION 'No autorizado: solo un owner puede revocar el rol owner';
      END IF;
    END IF;

    IF OLD.role = 'owner' AND NEW.role IS DISTINCT FROM 'owner' THEN
      SELECT count(*) INTO other_owner_count
      FROM public.profiles
      WHERE role = 'owner' AND id <> OLD.id;
      IF other_owner_count = 0 THEN
        RAISE EXCEPTION 'No se puede revocar el rol owner del último propietario del sistema';
      END IF;
    END IF;

    BEGIN
      INSERT INTO public.audit_log (
        user_id, username, user_role, session_id, action, module, entity_type,
        entity_id, entity_description, field_name, old_value, new_value,
        change_reason, severity, is_sensitive, additional_data
      )
      VALUES (
        0,
        COALESCE(
          (SELECT COALESCE(NULLIF(full_name, ''), NULLIF(username, ''), actor_id::text)
           FROM public.profiles WHERE id = actor_id),
          CASE WHEN actor_id IS NULL THEN 'Sistema' ELSE actor_id::text END
        ),
        COALESCE(actor_role, CASE WHEN actor_id IS NULL THEN 'system' ELSE 'read_only' END),
        actor_id::text,
        'UPDATE',
        'usuarios',
        'profiles',
        NEW.id::text,
        'Cambio de rol de ' || COALESCE(NULLIF(OLD.full_name, ''), NULLIF(OLD.username, ''), NEW.id::text),
        'role',
        OLD.role,
        NEW.role,
        'Rol actualizado de ' || OLD.role || ' a ' || NEW.role,
        CASE WHEN 'owner' IN (OLD.role, NEW.role) THEN 'HIGH' ELSE 'MEDIUM' END,
        TRUE,
        jsonb_build_object('changes', jsonb_build_array(
          jsonb_build_object('field', 'role', 'old', OLD.role, 'new', NEW.role)
        ))
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        INSERT INTO public.security_events (user_id, event_type, details, severity)
        VALUES (
          NEW.id,
          'admin_action',
          jsonb_build_object(
            'target_username', NEW.username,
            'old_role', OLD.role,
            'new_role', NEW.role,
            'actor', COALESCE(actor_id::text, 'system'),
            'actor_role', COALESCE(actor_role, 'system')
          ),
          'high'
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'No se pudo auditar el cambio de rol del usuario %', NEW.id;
      END;
    END;
  END IF;

  RETURN NEW;
END;
$$;

-- 9) Retención efectiva según audit_config
CREATE OR REPLACE FUNCTION public.run_retention_cleanup()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_audit INT := 0;
  v_archive INT := 0;
  v_login INT := 0;
  v_security INT := 0;
  v_queries INT := 0;
  v_codes INT := 0;
  v_sessions INT := 0;
  v_notifs INT := 0;
  v_cron INT := 0;
  v_net INT := 0;
  v_ep_updates INT := 0;
  v_ep_attempts INT := 0;
  v_ep_exec INT := 0;
  v_ep_meas INT := 0;
  v_slow INT := 0;
BEGIN
  SELECT public.purge_old_audit_logs(NULL) INTO v_audit;

  DELETE FROM public.audit_log_archive
  WHERE "timestamp" < (now() - INTERVAL '180 days');
  GET DIAGNOSTICS v_archive = ROW_COUNT;

  DELETE FROM public.login_history
  WHERE login_time < (now() - INTERVAL '90 days');
  GET DIAGNOSTICS v_login = ROW_COUNT;

  DELETE FROM public.security_events
  WHERE created_at < (now() - INTERVAL '90 days');
  GET DIAGNOSTICS v_security = ROW_COUNT;

  DELETE FROM public.knowledge_queries
  WHERE created_at < (now() - INTERVAL '60 days');
  GET DIAGNOSTICS v_queries = ROW_COUNT;

  DELETE FROM public.password_reset_codes
  WHERE expires_at < now()
     OR (used = true AND used_at < (now() - INTERVAL '7 days'));
  GET DIAGNOSTICS v_codes = ROW_COUNT;

  DELETE FROM public.telegram_sessions
  WHERE updated_at < (now() - INTERVAL '30 days');
  GET DIAGNOSTICS v_sessions = ROW_COUNT;

  DELETE FROM public.ticket_notifications
  WHERE read = true AND created_at < (now() - INTERVAL '60 days');
  GET DIAGNOSTICS v_notifs = ROW_COUNT;

  DELETE FROM public.endpoint_updates
  WHERE detected_at < (now() - INTERVAL '90 days');
  GET DIAGNOSTICS v_ep_updates = ROW_COUNT;

  DELETE FROM public.endpoint_update_attempts
  WHERE attempted_at < (now() - INTERVAL '90 days');
  GET DIAGNOSTICS v_ep_attempts = ROW_COUNT;

  DELETE FROM public.endpoint_rule_executions
  WHERE executed_at < (now() - INTERVAL '90 days');
  GET DIAGNOSTICS v_ep_exec = ROW_COUNT;

  DELETE FROM public.endpoint_measurements
  WHERE measured_at < (now() - INTERVAL '90 days');
  GET DIAGNOSTICS v_ep_meas = ROW_COUNT;

  DELETE FROM public.slow_requests
  WHERE created_at < (now() - INTERVAL '30 days');
  GET DIAGNOSTICS v_slow = ROW_COUNT;

  DELETE FROM cron.job_run_details
  WHERE end_time < (now() - INTERVAL '30 days');
  GET DIAGNOSTICS v_cron = ROW_COUNT;

  DELETE FROM net._http_response
  WHERE created < (now() - INTERVAL '7 days');
  GET DIAGNOSTICS v_net = ROW_COUNT;

  RETURN jsonb_build_object(
    'audit_log', v_audit,
    'audit_log_archive', v_archive,
    'login_history', v_login,
    'security_events', v_security,
    'knowledge_queries', v_queries,
    'password_reset_codes', v_codes,
    'telegram_sessions', v_sessions,
    'ticket_notifications', v_notifs,
    'endpoint_updates', v_ep_updates,
    'endpoint_update_attempts', v_ep_attempts,
    'endpoint_rule_executions', v_ep_exec,
    'endpoint_measurements', v_ep_meas,
    'slow_requests', v_slow,
    'cron_job_run_details', v_cron,
    'net_http_response', v_net,
    'ran_at', now()
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.run_retention_cleanup() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_retention_cleanup() TO service_role;

-- 10) Consulta de estado y corridas IMAP para la pantalla de Auditoría
CREATE OR REPLACE FUNCTION public.obtener_auditoria_imap()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_role text;
  v_cursor jsonb;
  v_runs jsonb;
  v_job jsonb;
  v_last_run jsonb;
  v_job_id bigint;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autenticado' USING ERRCODE = '42501';
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = auth.uid();
  IF v_role NOT IN ('admin', 'owner', 'auditor') THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;

  IF to_regclass('public.imap_sync_cursor') IS NOT NULL THEN
    -- El lock_token es un secreto operativo: no se expone a la pantalla.
    EXECUTE
      'SELECT to_jsonb(c) - ''lock_token''
       FROM public.imap_sync_cursor c
       WHERE mailbox = $1
       LIMIT 1'
    INTO v_cursor
    USING 'INBOX';
  END IF;

  IF to_regclass('public.imap_run_log') IS NOT NULL THEN
    EXECUTE
      'SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.started_at DESC), ''[]''::jsonb)
       FROM (
         SELECT *
         FROM public.imap_run_log
         ORDER BY started_at DESC
         LIMIT 50
       ) r'
    INTO v_runs;
  END IF;

  v_runs := COALESCE(v_runs, '[]'::jsonb);

  IF to_regclass('cron.job') IS NOT NULL THEN
    BEGIN
      EXECUTE
        'SELECT jobid, jsonb_build_object(
           ''jobname'', jobname,
           ''schedule'', schedule,
           ''active'', active
         )
         FROM cron.job WHERE jobname = $1 LIMIT 1'
      INTO v_job_id, v_job
      USING 'poll-imap-tickets-every-minute';

      IF v_job_id IS NOT NULL AND to_regclass('cron.job_run_details') IS NOT NULL THEN
        EXECUTE
          'SELECT to_jsonb(jr)
           FROM cron.job_run_details jr
           WHERE jr.jobid = $1
           ORDER BY jr.start_time DESC
           LIMIT 1'
        INTO v_last_run
        USING v_job_id;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_job := NULL;
      v_last_run := NULL;
    END;
  END IF;

  RETURN jsonb_build_object(
    'cursor', v_cursor,
    'runs', v_runs,
    'job', v_job,
    'last_cron_run', v_last_run,
    'server_time', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.obtener_auditoria_imap() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.obtener_auditoria_imap() TO authenticated, service_role;

-- 11) Realtime para audit_log
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'audit_log'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.audit_log;
    END IF;
  END IF;
END $$;
