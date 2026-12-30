# Escenarios SQL reproducibles — Customer Experience

Estos archivos documentan escenarios de verificación **no ejecutados** durante
Fase 2.4 (restricción expresa: no `db reset`, no `db push`, no migraciones, no
SQL remoto). Están destinados a un PostgreSQL/Supabase de staging o efímero
autorizado, con la migración base
`20261229180000_customer_experience_intelligence.sql` y la migración
`20261229210000_customer_experience_privacy_versioning.sql` aplicadas.

- `escenarios_versionado_h23_01.sql`: payloads con/sin `sanitizer_version`,
  histórico legacy `'1.0'`, detección de obsoletos, reintento idempotente y
  migración aplicada antes de actualizar Edge Functions.
- `escenarios_concurrencia_h23_06.sql`: worker vs reproceso administrativo,
  dos reprocesos simultáneos, dos workers, reintento bloqueado, dead-letter y
  rollback transaccional.
- `escenarios_alertas_h25_01.sql`: idempotencia de alertas en reintentos del
  mismo análisis, cambios reales, actualización con el mismo `analysis_id`,
  resolución automática, resolución humana respetada y fallo transaccional con
  reintento. Usa transacciones separadas por paso y limpia sus fixtures
  sintéticos; ejecutar solo en base local efímera o staging autorizado.
- `escenarios_permisos_h25_02.sql`: matriz de permisos de
  `registrar_customer_interaction` (owner `postgres` sí; `anon`,
  `authenticated` y `service_role` denegados), camino por trigger y función
  dependiente `SECURITY DEFINER`; ejecuta dentro de `BEGIN ... ROLLBACK`.

Todas las pruebas usan datos sintéticos; no deben ejecutarse contra producción
ni contra datos reales. Las pruebas concurrentes H-25-01 se ejecutan con dos
sesiones `psql` independientes sobre una base efímera (ver informe Fase 2.6).
- `escenarios_reclamo_job_id.sql`: selección determinista por `p_job_id` en
  `reclamar_customer_interaction_job` (UUID válido, inexistente, no elegible,
  agotado, batch sin cambios, recuperación expirada, permisos y concurrencia).
- `escenarios_manuales_fase_4_32.sql`: captura de comunicaciones en tickets
  manuales (llamada, WhatsApp, atención presencial, sin canal, nota interna,
  comunicación del agente, contenido vacío/insuficiente, sensible, idempotencia,
  RLS/rol no staff, job asíncrono, compatibilidad con correo y comentarios).
  Requiere la migración `20261230150000_manual_ticket_interaction_capture.sql`.
- `escenarios_auditoria_fase_4_33.sql`: validaciones adicionales de auditoría
  (canal `other`, ticket sin rol, compatibilidad legada `read_only`, bloqueo de
  captura ante actores no staff y edición por staff). Requiere la versión
  endurecida de la migración `20261230150000_manual_ticket_interaction_capture.sql`.
