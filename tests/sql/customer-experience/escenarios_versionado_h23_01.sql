-- ============================================================================
-- Escenarios reproducibles H-23-01 (versionado) — NO EJECUTADOS en Fase 2.4
-- Ejecutar solo en PostgreSQL local efímero o staging autorizado, con datos
-- sintéticos, dentro de una transacción con ROLLBACK. No usar producción.
-- ============================================================================
--
-- Precondiciones:
--   * esquema base + migración de versionado aplicada;
--   * existe un ticket de prueba (p_ticket_id) y un perfil/rol service_role
--     para invocar RPCs con auth.uid() IS NULL (backend);
--   * ia_experiencia_habilitado = 'false' salvo donde se indique.
--
-- Nota: los UUID/nombres de ticket son marcadores; reemplazarlos por fixtures
-- sintéticos creados en la misma transacción o por un seed de staging.

BEGIN;

-- Escenario D (histórico sin versión): la columna nueva queda en legacy '1.0'.
-- Reemplazar <interaction_id>/<analysis_id> por un análisis sintético insertado
-- antes de la migración o con DEFAULT.
SELECT column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'customer_sentiment_analyses'
  AND column_name = 'sanitizer_version';
-- Esperado: '1.0'::text (nunca '2.0').

-- Escenario A (payload sin sanitizer_version, Edge antigua):
--   completar_customer_interaction_job(<job_id>, <p_analysis sin sanitizer_version>, '[]')
-- Esperado: respuesta.sanitizer_version = '1.0'; la fila queda legacy/no
-- vigente para 2.0; customer_experience_analyses_obsoletas la lista.

-- Escenario B (payload con sanitizer_version = '1.0'):
--   completar_customer_interaction_job(<job_id>, <p_analysis con '1.0'>, '[]')
-- Esperado: se guarda '1.0'; no vigente para objetivo '2.0'.

-- Escenario C (payload con sanitizer_version = '2.0'):
--   completar_customer_interaction_job(<job_id>, <p_analysis con '2.0'>, '[]')
-- Esperado: se guarda '2.0'; esAnálisis vigente para knowledge_config 2.0.

-- Escenario E (registro que necesita reprocesamiento):
--   SELECT * FROM public.customer_experience_analyses_obsoletas(50);
-- Esperado: incluye análisis legacy/sin versión acreditable y los de versión
-- distinta de la objetivo; no expone contenido original.

-- Escenario F (reintento del mismo análisis):
--   Ejecutar dos veces completar_customer_interaction_job con mismo payload y
--   versión '2.0'.
-- Esperado: UPSERT sobre la clave única (interaction_id, content_hash,
-- prompt_version, schema_version, sanitizer_version); no hay filas duplicadas.

-- Escenario G (migración aplicada antes de actualizar Edge Functions):
--   Simular payload de Edge c7ae3b4 (prompt_version 1.1, schema_version 1.0,
--   sin sanitizer_version) contra el SQL nuevo.
-- Esperado: fila con sanitizer_version = '1.0'; NO se certifica '2.0'; queda
-- reprocesable al desplegar la Edge nueva y ejecutar reprocesar_customer_experience.

-- Verificación de alertas (H-23-05) tras reprocesar:
--   1) Guardar análisis v1 con alerta high_frustration (análisis A1).
--   2) Guardar análisis v2 para la misma interacción con la misma alerta (A2).
--      Esperado: una sola alerta activa, analysis_id = A2, evidencia de A2,
--      evento 'updated' con analysis_id_anterior = A1.
--   3) Guardar análisis v3 sin esa alerta.
--      Esperado: alerta activa pasa a 'resolved', resolved_at no nulo, evento
--      con motivo 'alerta_obsoleta_por_reprocesamiento'; historial conservado.

-- Verificación de recarga de esquema (H-23-07):
--   SELECT pg_notification_queue_usage(); -- o revisar logs de PostgREST
--   La migración termina con: NOTIFY pgrst, 'reload schema';

ROLLBACK;
