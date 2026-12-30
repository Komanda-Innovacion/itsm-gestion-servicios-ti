# Matriz de validación de staging — Komanda Intelligence Dashboard

**Estado:** matriz preparada, **ninguna prueba de staging ejecutada** y staging **no desplegado** (todas las filas permanecen `PENDIENTE STAGING`).
**Fase:** 2.7 — alistamiento previo a autorización de despliegue; revisada en Fase 3.0.1.
**Rama:** `feature/komanda-intelligence-dashboard`
**Commit de consolidación vigente:** `d90f011cce382a563be679e0263f504368a2ea54` (`d90f011`), que incorpora Fases 2.4–2.8 tras Fase 2.9. El HEAD base histórico `304dff1` no contiene esas correcciones y no debe usarse para staging.
**Referencias:** `staging-readiness-audit-phase-2-7.md`, `privacy-security-audit-phase-2-6.md`, `staging-deployment-runbook.md`, `staging-requirements.md`, `staging-discovery-phase-3-0.md`, `staging-remediation-phase-3-0-1.md`, `staging-infrastructure-matrix.md`, `staging-backup-restore-plan.md`, `staging-environment-variables.md`.

> **BACKUP STAGING: NO CONFIRMADO. RESTAURACIÓN STAGING: NO PROBADA.** No se ha confirmado ningún proyecto staging ni se ha ejecutado ninguna prueba remota; esta matriz es un plan futuro.

> No ejecutar estos casos contra producción `rpcivoqkuwwkyfmqprcz` ni con
> credenciales reales hasta recibir autorización explícita para staging.
> Guardar evidencia sanitizada: sin JWT, tokens, claves, contraseñas, cuerpos
> originales ni datos personales reales. Todos los datos deben ser sintéticos.

## Convenciones

- **Estado inicial de todas las filas:** `PENDIENTE STAGING`. Al ejecutar se
  sustituye por `PASS`, `FAIL` o `BLOQUEADO`, con fecha, operador y enlace a la
  evidencia sanitizada.
- **Roles:** `anon` (sin sesión / anon key), `authenticated` (usuario con sesión
  sin rol staff), `read_only` interno, `read_only` portal con correo
  coincidente, `agente` (`tecnico`), `administrador` (`admin`/`owner`),
  `auditor`, `service_role`.
- **Referencia local Fase 2.6:** los contratos SQL/permisos ya validados en
  PostgreSQL local 16.16 se indican como antecedente; no sustituyen la
  validación con JWT/RLS/PostgREST reales de staging.

---

## A. Infraestructura y despliegue

| ID | Caso / acción | Resultado esperado | Evidencia requerida | Estado |
| --- | --- | --- | --- | --- |
| INF-01 | Verificar `STAGING_PROJECT_REF`, URL y organización del proyecto | Ref no vacío, distinto de `rpcivoqkuwwkyfmqprcz`; URL de staging confirmada; guardas anti-producción activas | Captura sanitizada de variables de guarda (sin tokens), fecha/operador | PENDIENTE STAGING |
| INF-02 | Comprobar versión PostgreSQL, extensiones `pg_cron`, `pg_net` y esquema `vault` en staging | PG compatible (16.x); extensiones/Vault presentes o bloqueo documentado con plan B | Consulta de solo lectura a `version()`, `pg_extension`; sin valores de secretos | PENDIENTE STAGING |
| INF-03 | Ejecutar `supabase migration list` y `db push --dry-run --include-all --project-ref "$STAGING_PROJECT_REF"` | Historial coincide con el commit aprobado; el plan solo contiene migraciones revisadas (incluidas `20261229180000` y `20261229210000` en orden) | Salida sanitizada de ambos comandos y revisión firmada | PENDIENTE STAGING |
| INF-04 | Verificar respaldo de staging y restauración en instancia desechable | Respaldo con checksum/tamaño; restauración sin errores; esquema y `schema_migrations` coinciden | Logs sanitizados, checksum, comparación de conteos | PENDIENTE STAGING |
| INF-05 | Aplicar migraciones aprobadas exclusivamente en staging | Exit 0; existen 5 tablas, vista, funciones, triggers, políticas RLS y constraints esperados; IA en `false`; sin cron de experiencia programado | Log del despliegue, consultas de catálogo, `relrowsecurity` | PENDIENTE STAGING |
| INF-06 | Verificar privilegios y `SECURITY DEFINER` tras migración | Matriz de permisos coincide; funciones `DEFINER` con `search_path=pg_catalog, public`; `registrar_customer_interaction` solo owner | Consulta a `pg_proc`/`information_schema.routine_privileges`/`has_function_privilege` | PENDIENTE STAGING |
| INF-07 | Verificar recarga de esquema PostgREST (`NOTIFY pgrst, 'reload schema'` / endpoint) | Columnas, tablas y RPC visibles tras recarga; sin caché obsoleta | Log de PostgREST de staging y llamada RPC de lectura | PENDIENTE STAGING |
| INF-08 | Desplegar solo `process-customer-interaction` e `intelligence-copilot` en staging | Ambas activas; `verify_jwt = true`; ninguna otra función de servicios excluidos desplegada por esta iniciativa | Lista de funciones desplegadas y configuración de cada una (sin secretos) | PENDIENTE STAGING |
| INF-09 | Revisar variables/secretos de staging por nombre (sin valores) | `SUPABASE_URL` y claves apuntan a staging; `ALLOWED_ORIGIN` explícito del frontend staging; clave IA de prueba aislada; sin variables de producción | Lista de nombres y origen (Edge secrets/Vault/config), sin valores | PENDIENTE STAGING |
| INF-10 | Construir frontend staging con `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY` de staging y CSP de staging (generable con `scripts/vercel-csp-staging.mjs` y `STAGING_SUPABASE_URL`) | Build apunta a staging; CSP `connect-src`/`wss` contiene solo staging (sin host de producción ni comodines); `vercel.json` versionado no se modifica; sin claves secretas en bundle | Hash del bundle, inspección de variables públicas, encabezado CSP servido y salida sanitizada del generador | PENDIENTE STAGING |
| INF-11 | Probar CORS de ambas Edge Functions con `APP_ENV=staging` y `ALLOWED_ORIGIN` explícito | Origen permitido: `204` preflight/headers con `Access-Control-Allow-Origin` exacto y `Vary: Origin`, sin `Allow-Credentials`; origen no permitido: `403` sin ACAO; configuración vacía/`*`: `503` fail-closed; backend sin `Origin` sigue funcionando si el origen está configurado | Respuestas HTTP `OPTIONS`/`POST` sanitizadas | PENDIENTE STAGING |
| INF-12 | Verificar que no existen cron jobs, webhooks ni integraciones de producción activos en staging | Solo jobs de staging autorizados; WhatsApp/Resend/Slack/Telegram/IMAP/Cloudinary/otros sin credenciales ni destinos de producción | Consulta a `cron.job`, configuración de Auth/Storage/Functions, inventario sanitizado | PENDIENTE STAGING |
| INF-13 | Verificar ausencia de datos de producción en staging | Client/tickets/usuarios/perfiles sintéticos; sin PII real; sin importar respaldo de producción | Conteo y muestreo sintético, declaración del administrador | PENDIENTE STAGING |

---

## B. Seguridad, autenticación y RLS

| ID | Caso / acción | Resultado esperado | Evidencia requerida | Estado |
| --- | --- | --- | --- | --- |
| SEC-01 | `anon` intenta `SELECT` en las 5 tablas de experiencia | Denegado (`401/403` o `permission denied`); cero filas | Código HTTP/error sanitizado por tabla | PENDIENTE STAGING |
| SEC-02 | `anon` invoca RPCs de métricas, timeline, cola, backfill, reproceso y configuración | Denegado en todas (`42501`/401); no ejecuta funciones internas | Lista de RPCs y códigos de error | PENDIENTE STAGING |
| SEC-03 | `authenticated` sin rol staff / `read_only` interno consulta tablas y vista | `SELECT` devuelve 0 filas por RLS; no ve evidencia, alertas, jobs ni análisis | Conteos por tabla/vista y códigos | PENDIENTE STAGING |
| SEC-04 | `read_only` interno invoca RPCs de métricas y timeline | Funciones ejecutan pero devuelven 0 filas/agregados vacíos; sin error que filtre datos; copiloto devuelve 403 | Respuestas JSON sanitizadas | PENDIENTE STAGING |
| SEC-05 | `read_only` con correo coincidente con cliente del ticket (portal) consulta inteligencia | 0 filas en tablas/vista/RPCs; timeline vacío; sin acceso a evidencia | Conteos y respuestas por endpoint | PENDIENTE STAGING |
| SEC-06 | Cliente portal autenticado intenta leer/actualizar alertas y análisis | Denegado/0 filas; no puede escribir ni ver evidencia | Códigos HTTP y conteos | PENDIENTE STAGING |
| SEC-07 | `agente` (`tecnico`) consulta tablas, vista, métricas y timeline | Lectura permitida según RLS (solo su ámbito organizacional mono-organización); timeline permitido | Conteos y respuestas | PENDIENTE STAGING |
| SEC-08 | `agente` actualiza columnas de seguimiento de alerta (`status`, `resolved_at`, etc.) | Permitido en columnas autorizadas; no permitido modificar `evidence`, `severity`, `title`, `dedupe_key`, `analysis_id` | Pruebas `UPDATE ... RETURNING` y errores de permiso | PENDIENTE STAGING |
| SEC-09 | `agente` invoca RPCs administrativas (`reprocesar`, `encolar`, `configurar_procesamiento_experiencia`) | Denegado con `42501 No autorizado` (no admin/owner); `customer_experience_analyses_obsoletas` devuelve 0 filas | Respuestas sanitizadas | PENDIENTE STAGING |
| SEC-10 | `auditor` consulta tablas/métricas/timeline y alertas | Lectura permitida; `UPDATE` de alertas denegado; RPCs administrativas denegadas/0 filas | Matriz de lectura/escritura y códigos | PENDIENTE STAGING |
| SEC-11 | `administrador` (`admin`/`owner`) consulta y actualiza alertas | Lectura completa; `UPDATE` solo columnas de seguimiento; columnas sensibles denegadas por GRANT | Pruebas de columnas y respuestas | PENDIENTE STAGING |
| SEC-12 | `admin`/`owner` invoca `reprocesar_customer_experience`, `encolar_interacciones_historicas`, `configurar_procesamiento_experiencia` | Permitido según contrato; `configurar` solo cambia estado si autorización de prueba; verificar retorno y cron | Respuesta JSON sanitizada; estado de `knowledge_config`/cron | PENDIENTE STAGING |
| SEC-13 | `service_role` invoca RPCs de cola/métricas/backfill/reproceso/completar | Permitido según grants; `service_role` no se usa en frontend ni se expone en respuestas/logs | Pruebas directas con JWT de staging y revisión de bundle/logs | PENDIENTE STAGING |
| SEC-14 | `service_role` intenta ejecutar directamente `registrar_customer_interaction`, `clasificar_*` y helpers internos | Denegado (`42501`); el flujo sigue funcionando solo por trigger/definer owner `postgres` | `has_function_privilege` y llamadas reales con rol de staging | PENDIENTE STAGING |
| SEC-15 | Alta/edición de ticket y comentario dispara captura de interacción | Interacción creada/actualizada correctamente por trigger; sin error de permisos al usuario de negocio | Filas sintéticas y códigos de error | PENDIENTE STAGING |
| SEC-16 | Cambio de estado/assigned de alerta genera evento de auditoría | Evento `status_changed`/`assigned` creado por trigger; usuario no puede insertar eventos directamente | Filas de `customer_experience_alert_events` y prueba de denegación de INSERT | PENDIENTE STAGING |
| SEC-17 | JWT ausente, malformado, expirado o revocado llama a `intelligence-copilot` y `process-customer-interaction` | Rechazo `401/403`; no se ejecuta lógica sensible | Códigos HTTP y cuerpo genérico sin detalles | PENDIENTE STAGING |
| SEC-18 | Usuario `authenticated` staff llama a `process-customer-interaction` y usuario no staff llama a `intelligence-copilot` | Procesador 403; copiloto 403 para no staff (incluido read_only/portal); staff autorizado 200 en copiloto | Códigos y respuestas sanitizadas | PENDIENTE STAGING |
| SEC-19 | Revisar que ninguna respuesta, log o asset del frontend exponga `service_role`, claves IA, tokens de staging o config de proveedor | Cero coincidencias de secretos; solo valores públicos esperados | Inspección de red/logs/bundle sin pegar secretos | PENDIENTE STAGING |
| SEC-20 | Verificar aislamiento mono-organización y ausencia de `organization_id`/tabla de organizaciones | No se afirma multi-tenancy; el control es staff vs portal y RLS por rol; documentar como límite conocido | Consulta de catálogo y respuesta de arquitectura | PENDIENTE STAGING |

---

## C. Privacidad y sanitización

| ID | Caso / acción | Resultado esperado | Evidencia requerida | Estado |
| --- | --- | --- | --- | --- |
| PRIV-01 | Enviar cliente satisfecho y neutral sintéticos a procesamiento con proveedor simulado/pruebas | Payload contiene solo texto sanitizado; sin PII sintética original; análisis válido y alertas coherentes | Payload capturado del mock/proveedor de pruebas sin datos reales; fila de análisis | PENDIENTE STAGING |
| PRIV-02 | Enviar cliente frustrado/reclamo/seguimiento/incidente urgente sintéticos con PII ficticia | Marcadores `[NOMBRE]`, `[CORREO]`, `[TELEFONO]`, `[DIRECCION]`, `[IDENTIFICADOR]`, `[DATO_SENSIBLE]` según reglas; sin PII original en payload ni logs | Captura del payload del proveedor simulado, logs sanitizados, evidencias | PENDIENTE STAGING |
| PRIV-03 | Casos ambiguos o sin contexto suficiente | Resultado `insufficient_evidence` o `undetermined/unknown`; no se inventan alertas fuertes; no se envía si sanitización falla | Salida del análisis y alertas generadas | PENDIENTE STAGING |
| PRIV-04 | Provocar fallo de sanitización/entrada inválida/residuo sensible | Exclusión fail-closed sin llamada al proveedor; estado técnico `excluido_por_privacidad:<codigo>`; sin contenido original | Job `error`/dead-letter controlado, log de código, contador de exclusión | PENDIENTE STAGING |
| PRIV-05 | Salida IA con campos derivados no sanitizables o evidencia no verificable | Rechazo de salida (fail-closed) sin persistir análisis/evidencia inválida | Error sanitizado y ausencia de fila/alertas | PENDIENTE STAGING |
| PRIV-06 | Revisar logs de Edge Functions, Postgres y proveedor de pruebas | Sin cuerpos originales, correos, nombres, teléfonos, claves ni JWT; solo códigos/métricas sanitizadas | Extractos de logs sanitizados | PENDIENTE STAGING |
| PRIV-07 | Preguntar al copiloto con nombre/correo/dirección ficticios y contextualizar métricas | Pregunta y contexto sanitizados antes del proveedor; sin nombres de cliente/agente, títulos, UUIDs, evidencia cruda; respuesta sin PII no autorizada | Payload capturado del proveedor simulado/pruebas y respuesta JSON | PENDIENTE STAGING |
| PRIV-08 | Revisar persistencia de interacciones/analyses/alertas | Sin duplicar contenido original en `customer_interactions`; análisis/evidencia sanitizados; `last_error` técnico/truncado; sin tabla de correspondencia | Consultas de solo lectura sobre fixtures sintéticos | PENDIENTE STAGING |
| PRIV-09 | Verificar versionado `sanitizer_version` y detección de obsoletos | Nuevos análisis `2.0`; histórico `1.0`/ausente queda legacy; `obsoletas` detecta correctamente; reprocesar crea nueva versión sin borrar historia | Consultas a `customer_sentiment_analyses`, `customer_experience_processing_versions`, `customer_experience_analyses_obsoletas` | PENDIENTE STAGING |
| PRIV-10 | Verificar idempotencia H-25-01 en staging con reintentos | Mismo análisis no cambia `updated_at` de alerta ni duplica eventos/`alerts_updated`; cambio real crea un evento; resoluciones intactas | Respuestas RPC y consultas de alertas/eventos | PENDIENTE STAGING |
| PRIV-11 | Verificar límites de sanitización heurística | Documentado que es reducción de riesgo, no anonimización completa; casos no cubiertos se registran sin afirmar garantía | Nota de aceptación de riesgo y resultados de casos límite | PENDIENTE STAGING |
| PRIV-12 | Verificar que todos los fixtures son sintéticos | Cero PII real de clientes, empleados, tickets o correos de producción | Inventario de fixtures y revisión del administrador | PENDIENTE STAGING |

---

## D. Funcionalidad de negocio

| ID | Caso / acción | Resultado esperado | Evidencia requerida | Estado |
| --- | --- | --- | --- | --- |
| FUN-01 | Crear ticket/comentario con IA deshabilitada | Interacción `skipped`; sin job pendiente; sin llamada a proveedor | Filas de interacción/job y contador de llamadas del mock = 0 | PENDIENTE STAGING |
| FUN-02 | Activar procesamiento de experiencia como `admin`/`owner` | `habilitado=true`; cron `process-customer-interaction` programado si `pg_cron`/`pg_net`; si faltan extensiones retorna motivo | Respuesta `configurar_procesamiento_experiencia`, consulta a `cron.job` | PENDIENTE STAGING |
| FUN-03 | Insertar comentarios públicos de cliente/agente con IA habilitada | Interacciones elegibles `pending`; jobs encolados; roles internos/system/auditor/unknown excluidos | Filas por comentario y consulta de cola | PENDIENTE STAGING |
| FUN-04 | Procesar lote manual con `service_role` (`batch_size` acotado) | Análisis guardado, alertas derivadas y eventos `created`; respuesta de resumen sin contenido sensible | Respuesta del endpoint + filas de análisis/alertas/eventos | PENDIENTE STAGING |
| FUN-05 | Reintentar el mismo job/análisis | UPSERT sin duplicar análisis; alerta idempotente; sin eventos duplicados | Respuestas RPC y conteos | PENDIENTE STAGING |
| FUN-06 | Editar contenido de comentario/ticket | Nuevo `content_hash` invalida trabajo anterior (`Superado por edición de contenido`); nueva cola si aplica | Filas de job/análisis y respuesta de trigger | PENDIENTE STAGING |
| FUN-07 | Simular error de proveedor, timeout, cuota/invalid key y respuesta inválida | Reintentos con backoff, fallback solo si configurado, dead-letter tras máximo de intentos; sin bloquear tickets/comentarios/SLA | Logs sanitizados, estados de job, tiempos, respuesta de fallback | PENDIENTE STAGING |
| FUN-08 | Simular job `processing` bloqueado >15 min y <15 min | Con >15 min se recupera/reclama; con <15 min no se roba; `attempts` incrementa correctamente | Consultas de job y respuesta de claim | PENDIENTE STAGING |
| FUN-09 | Marcar/eliminar/reprocesar dead-letter | No se reactiva automáticamente; solo reproceso explícito con `p_incluir_dead_letter=true`; se preserva `attempts` correcto | Respuestas RPC y filas de job | PENDIENTE STAGING |
| FUN-10 | Ejecutar backfill histórico controlado | Solo encola faltantes/obsoletos sin duplicar; respeta límites; no reactiva dead-letter salvo parámetro explícito | Respuesta JSON y conteos antes/después | PENDIENTE STAGING |
| FUN-11 | Consultar dashboard (`overview`, `trends`, `risk_tickets`, `alerts_feed`) y timeline de ticket | Datos deterministas, filtros coherentes, cobertura y `data_quality`; timeline solo staff; evidencia legible por rol autorizado | Capturas sanitizadas y respuestas JSON | PENDIENTE STAGING |
| FUN-12 | Flujo de alertas: nueva, asignar, reconocer, resolver, descartar y filtrar | Cambios de seguimiento permitidos por rol; eventos de auditoría creados; historial conservado; no se reabre resuelta manualmente | Filas y eventos de alertas | PENDIENTE STAGING |
| FUN-13 | Flujo de alertas obsoletas tras reprocesar análisis | Alerta deja de estar justificada → `resolved` automático con evento único; reintento no duplica; historial/evidencia anterior conservados | Filas/eventos y respuestas RPC | PENDIENTE STAGING |
| FUN-14 | Desactivar procesamiento como `admin`/`owner` | `habilitado=false`; cron desprogramado; nuevos eventos quedan `skipped` sin job; no quedan llamadas al proveedor | Respuesta RPC, `cron.job`, filas nuevas | PENDIENTE STAGING |
| FUN-15 | Probar copiloto con datos vacíos y con datos sintéticos procesados | Sin datos responde determinista sin llamada IA; con datos responde con métricas/limitaciones; proveedor caído devuelve error controlado 502 | Respuestas JSON sanitizadas y captura de llamada simulada | PENDIENTE STAGING |
| FUN-16 | Revisar UI de alertas y timeline por rol | `admin/owner/tecnico/auditor` ven según diseño; `read_only`/portal no ven inteligencia; sin errores bloqueantes de consola | Capturas sanitizadas y revisión de red | PENDIENTE STAGING |

---

## E. Concurrencia y transacciones

| ID | Caso / acción | Resultado esperado | Evidencia requerida | Estado |
| --- | --- | --- | --- | --- |
| CONC-01 | Dos workers concurrentes reclaman el mismo job pendiente | Solo uno obtiene el job; el otro devuelve `NULL`; `attempts` incrementa una vez | Respuestas de `reclamar_customer_interaction_job` y fila final | PENDIENTE STAGING |
| CONC-02 | Worker con lock vs reproceso administrativo | Trabajo `processing` no se toca; reproceso retorna `omitidos_ocupados>=1`; lock/attempts preservados | Respuestas y fila de job | PENDIENTE STAGING |
| CONC-03 | Dos reprocesos administrativos simultáneos | Uno reencola; el otro omite por lock; no se reinician `attempts` de `pending`; sin deadlocks | Respuestas de ambos y filas finales | PENDIENTE STAGING |
| CONC-04 | Dos sesiones procesan el mismo análisis v1 simultáneamente | Un solo análisis/alerta; segunda sesión espera y no agrega `updated` ni cambia `updated_at` | Respuestas de ambas y conteos de eventos | PENDIENTE STAGING |
| CONC-05 | Dos sesiones intentan actualizar la misma alerta con v2 | Exactamente un evento `reprocesamiento_version`; alerta final v2; segunda sesión no duplica ni actualiza de más | Respuestas y consultas de alerta/eventos | PENDIENTE STAGING |
| CONC-06 | Fallo transaccional durante reproceso (`ROLLBACK`) | Rollback deja jobs/interacciones exactamente en estado previo; sin jobs huérfanos ni estados parciales | Snapshot antes/después y log de error controlado | PENDIENTE STAGING |
| CONC-07 | Fallo transaccional durante `completar_customer_interaction_job` y reintento | Sin análisis/alerta/evento parcial; reintento posterior exitoso con un solo evento | Filas antes/después y respuesta del reintento | PENDIENTE STAGING |
| CONC-08 | Solapamiento de ejecuciones cron/worker | Dos procesadores no procesan el mismo job dos veces; no hay duplicación de alertas/eventos | Logs de workers y conteos de cola/eventos | PENDIENTE STAGING |

---

## F. Rendimiento y capacidad

| ID | Caso / acción | Resultado esperado | Evidencia requerida | Estado |
| --- | --- | --- | --- | --- |
| PERF-01 | Medir migración `20261229210000` con volumen sintético representativo y lector activo | Duración y espera de locks dentro de ventana acordada; sin bloqueo indefinido; plan con `lock_timeout` documentado | Tiempos, `pg_locks`/logs y decisión de ventana | PENDIENTE STAGING |
| PERF-02 | Medir latencia de RPC de dashboard con periodos/filtros y límites máximos | Respuestas dentro del umbral operativo acordado; `p_limit` acotado; sin full scans evitables en tablas principales | `EXPLAIN (ANALYZE, BUFFERS)` y tiempos de PostgREST | PENDIENTE STAGING |
| PERF-03 | Procesar backlog sintético de interacciones con cron/batches | Backlog avanza sin starvation; `batch_size` respetado; tasa de procesamiento y error registradas | Métricas de cola, tiempos de invocaciones y logs | PENDIENTE STAGING |
| PERF-04 | Medir latencia de proveedor de pruebas, timeout y fallback | Timeout configurado respetado (5–120 s); fallback no bloquea indefinidamente; error deja job reintentable | Tiempos por intento y estados de job | PENDIENTE STAGING |
| PERF-05 | Verificar planes de consultas de métricas/feed/timeline | Índices usados razonablemente; sin degradación crítica con volumen de staging | `EXPLAIN (ANALYZE, BUFFERS)` de consultas clave | PENDIENTE STAGING |
| PERF-06 | Probar recuperación de backlog tras caída/timeout de worker | Jobs expirados se recuperan; no se pierde ninguno ni se duplica análisis/eventos | Estado final de cola y auditoría de eventos | PENDIENTE STAGING |

---

## G. Regresión ITSM y servicios excluidos

| ID | Caso / acción | Resultado esperado | Evidencia requerida | Estado |
| --- | --- | --- | --- | --- |
| REG-01 | Crear ticket desde UI/portal con datos sintéticos | Ticket creado; estado/prioridad/SLA iguales a línea base; trigger de experiencia no bloquea ni cambia campos operativos | Ticket + comparación con baseline de staging | PENDIENTE STAGING |
| REG-02 | Añadir comentario público e interno, editar y borrar | Comentario persiste; notificaciones según configuración de prueba; interacción elegible se actualiza sin afectar operación | Filas de comentario/interacción y logs | PENDIENTE STAGING |
| REG-03 | Recibir correo sintético por webhook/Resend de staging o sink | Ticket/comentario creado; sin correos reales a clientes; sin conexión al IMAP de producción | Payload de entrada sintético, ticket resultante, captura de sink | PENDIENTE STAGING |
| REG-04 | Reabrir/cerrar ticket y cambiar prioridad/estado | Reglas de SLA/prioridad existentes se conservan; sin errores de triggers de experiencia | Ticket antes/después y comparación baseline | PENDIENTE STAGING |
| REG-05 | Smoke de Dashboard existente, Help Desk, Inventario, Compras y Transferencias | Módulos cargan y operan sin regresión atribuible a la migración | Capturas/resultados sintéticos por módulo | PENDIENTE STAGING |
| REG-06 | Verificar que servicios IA excluidos (`ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket`, `receive-ticket-email`/clasificación) no se despliegan ni modifican por esta iniciativa | Sin despliegue ni cambios funcionales en staging atribuibles a este paquete; sin llamadas reales a proveedores en pruebas de regresión | Lista de funciones desplegadas y diff del paquete aprobado | PENDIENTE STAGING |
| REG-07 | Verificar notificaciones push/correo/Slack/Telegram/WhatsApp en staging | Sin envíos reales ni destinos de producción; sinks o flags desactivados; sin efectos en clientes | Configuración de staging y evidencia de sink/desactivación | PENDIENTE STAGING |
| REG-08 | Verificar otros cron jobs del proyecto staging | Deshabilitados o apuntando solo a staging; no contaminan datos ni generan tráfico externo no autorizado | `cron.job` y configuración de integraciones | PENDIENTE STAGING |

---

## Criterios de cierre de la matriz

1. Todas las filas ejecutadas o bloqueadas con justificación y aceptación explícita del responsable.
2. Cualquier `FAIL` de seguridad, privacidad, RLS, duplicación de eventos o regresión bloquea el avance y activa el plan de rollback/revisión.
3. Evidencia almacenada fuera del repositorio si contiene datos sintéticos sensibles; en el repositorio solo resúmenes sanitizados.
4. La matriz no autoriza por sí misma el despliegue ni producción; se requiere autorización expresa posterior.
