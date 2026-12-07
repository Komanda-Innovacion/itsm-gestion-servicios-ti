-- Políticas de escritura faltantes del módulo Endpoints (v1 solo lectura del agente;
-- la gestión la hacen admin/tecnico desde la app con el mismo patrón que `acuerdos`).
-- Sin esto, generar tokens y activar/desactivar reglas falla con 403 RLS (el agente
-- luego responde 401 al enrolar con un token inexistente).

-- Tokens de enrolamiento: solo admin puede crearlos
DROP POLICY IF EXISTS "endpoints_admin_insert_tokens" ON public.endpoint_enroll_tokens;
CREATE POLICY "endpoints_admin_insert_tokens" ON public.endpoint_enroll_tokens
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- Reglas: solo admin puede habilitar/ajustar
DROP POLICY IF EXISTS "endpoints_admin_update_rules" ON public.endpoint_rules;
CREATE POLICY "endpoints_admin_update_rules" ON public.endpoint_rules
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'));

-- Endpoints: admin puede conciliar (asset_id, business_unit_id) y revocar (agent_status)
DROP POLICY IF EXISTS "endpoints_admin_manage" ON public.endpoints;
CREATE POLICY "endpoints_admin_manage" ON public.endpoints
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'));

-- Alertas: admin/tecnico pueden reconocerlas
DROP POLICY IF EXISTS "endpoints_ack_alerts" ON public.endpoint_alerts;
CREATE POLICY "endpoints_ack_alerts" ON public.endpoint_alerts
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico')))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico')));
