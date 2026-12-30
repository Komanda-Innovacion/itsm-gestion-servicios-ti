# Auditoría de seguridad previa a producción — Komanda Intelligence Dashboard

**Fecha:** 2026-12-29  
**Rama auditada:** `feature/komanda-intelligence-dashboard`  
**Commit:** `47abc34` (`feat(inteligencia): implementar dashboard híbrido y experiencia del cliente`)  
**Base:** `main` (`cf36e3b`)  
**Alcance:** revisión inicial de solo lectura (commit `47abc34`) y posterior corrección local de hallazgos en la misma rama, sin tocar producción. No se ejecutaron `supabase db reset`, `supabase db push`, migraciones contra producción, despliegues, cambios de secretos/Vault, merge ni PR. Las pruebas SQL se ejecutaron en un contenedor PostgreSQL 16 efímero.

---

## 1. Resumen ejecutivo

La implementación está bien acotada a nivel de repositorio: es un cambio lineal sobre `main`, no incluye los cambios pendientes de IMAP, no modifica `classifyWithAI()`, `calculate_ticket_priority`, el cálculo de SLA, `receive-ticket-email` ni `poll-imap-tickets`, y la migración es predominantemente aditiva (tablas nuevas, vista, funciones y triggers nuevos sobre `tickets`/`ticket_comments`). Las políticas RLS de las tablas nuevas están orientadas correctamente a bloquear a clientes del portal y `read_only`, y las funciones de métricas usan `SECURITY INVOKER`.

Sin embargo, **la migración no es apta para producción en su estado actual**. Se identificó un hallazgo crítico de autorización: la función `SECURITY DEFINER` `registrar_customer_interaction(...)` quedó ejecutable por `PUBLIC`/`anon`/`authenticated` por privilegios por defecto de PostgreSQL, sin `REVOKE`, lo que permite escrituras directas en las tablas nuevas y encolado arbitrario de trabajos de IA saltándose RLS. También se identificaron riesgos altos de privacidad (datos personales sin redactar enviados a proveedores IA, especialmente en el copiloto), activación automática del procesamiento de IA por defecto y ausencia de pruebas reales de RLS con JWT.

**Dictamen original:** `NO APTO PARA PRODUCCIÓN` (previo a correcciones).  
**Estado tras correcciones:** hallazgos C-01, A-01, A-02 y M-01 a M-06 corregidos y verificados localmente; validaciones en Supabase hosting/JWT reales y producción siguen pendientes de autorización. **Dictamen actualizado: `APTO CON OBSERVACIONES`** (ver sección 12).

---

## 2. Archivos revisados

### Repositorio y rama
- `git status`, `git log`, `git diff main...HEAD`, `git show` de `47abc34`.
- `VERSION`, `CHANGELOG.md`, `index.html`, `src/components/layout/AppSidebar.tsx`.
- Verificación de que los cambios IMAP de la rama `feat/imap-recepcion-produccion` no están incluidos en el diff de la rama de inteligencia.

### Migración y esquema existente
- `supabase/migrations/20261229180000_customer_experience_intelligence.sql` (2070 líneas, revisión completa).
- Migraciones y helpers existentes para compatibilidad:
  - `20260720000002_ai_assistant_tables.sql` (estructura de `knowledge_config`).
  - `20261022000001_portal_de_soporte.sql` (helpers de portal y RLS).
  - `20261029000006_fix_helpers_y_listas_owner.sql` (paridad `owner` y helpers de staff).
  - `20261105000000_optimize_helpdesk_perf.sql` (RLS de `tickets`/`ticket_comments`).
  - `20261209153052_reparar_categorias_y_permisos_helpdesk.sql` (privilegios por defecto y helpers).
  - `20261210170000_phone_attentions.sql` (enum `ticket_channel`).
  - `20261214000000_resumen_itsm_cron_vault.sql` (patrón de cron y Vault).
  - `20261224004703_imap_recepcion_persistencia.sql`, `20261224203005_imap_cutover_p01_correcciones.sql`, `20261228234500_tickets_b2b_auto_vinculacion_y_prioridad.sql` (columnas/triggers existentes de tickets y correo).
  - `20261229120000_auditoria_integral.sql` (triggers de auditoría existentes).

### Edge Functions y módulos compartidos
- `supabase/config.toml`.
- `supabase/functions/process-customer-interaction/index.ts`.
- `supabase/functions/intelligence-copilot/index.ts`.
- `supabase/functions/_shared/customer-experience.ts`.
- `supabase/functions/_shared/ai-proveedores.ts`.
- `supabase/functions/_shared/edge-auth.ts`, `_shared/jwt-role.ts`, `_shared/telemetria.ts`.

### Frontend, pruebas y documentación
- `src/contexts/AuthContext.tsx`, `src/types/auth.ts`.
- `src/pages/Dashboard.tsx`, `src/pages/helpdesk/TicketDetail.tsx`.
- `src/components/settings/AiProvidersSettings.tsx`.
- `src/components/intelligence-dashboard/*`.
- `src/services/customerExperienceService.ts`, `src/services/customerInteractionService.ts`.
- `src/hooks/useCustomerExperienceAnalytics.ts`, `useCustomerInteractionAnalysis.ts`, `useCustomerExperienceAlerts.ts`.
- `src/types/customerExperience.ts`.
- `tests/customerExperience.test.ts`.
- `docs/intelligence-dashboard/*` y `scripts/auditar-deriva-esquema.sh` (solo lectura).
- `supabase/.temp/` (sin `linked-project.json`; no se usó ninguna referencia local como fuente de producción).

---

## 3. Hallazgos

### 3.1 Críticos

#### C-01 — Función `SECURITY DEFINER` de escritura expuesta a `PUBLIC`/`anon`/`authenticated`
- **Ubicación:** `supabase/migrations/20261229180000_customer_experience_intelligence.sql:373-487` (`registrar_customer_interaction`).
- **Problema:** es una función `SECURITY DEFINER` que inserta/actualiza `customer_interactions`, invalida trabajos y encola `customer_interaction_jobs`. La migración **no ejecuta** `REVOKE ALL ... FROM PUBLIC, anon, authenticated` sobre ella. PostgreSQL concede `EXECUTE` a `PUBLIC` por defecto al crear funciones; el repositorio no configura un `ALTER DEFAULT PRIVILEGES ... REVOKE` para funciones y, de hecho, todas las funciones sensibles existentes revocan explícitamente `PUBLIC/anon/authenticated`. Por PostgREST, una función de `public` ejecutable por `PUBLIC` queda invocable con la clave anónima o con JWT de cualquier usuario autenticado.
- **Impacto:**
  - Un cliente del portal, `read_only` o incluso una petición con rol `anon` puede invocar la RPC directamente y **saltarse RLS** porque la función corre como definer.
  - Puede insertar interacciones arbitrarias para cualquier `ticket_id` existente (la FK solo valida el ticket, no la autoría ni el `source_id`), con `speaker_role`, `channel`, `occurred_at`, `author_user_id` y `content_hash` controlados.
  - Puede crear trabajos de IA ilimitados con `source_id` arbitrarios de tipo `ticket_description`, disparando consumo de tokens/costos y contaminando métricas, timeline y alertas del ticket elegido.
  - Si conoce el UUID de un comentario interno, puede forzar su análisis como `customer`/`agent`; el procesador leería el comentario interno y almacenaría evidencia/resumen en las tablas de análisis, exponiendo contenido interno a un proveedor externo y al flujo de evidencia.
  - También puede sobreescribir la clasificación de una interacción existente (`ON CONFLICT` actualiza `speaker_role`, `content_hash`, etc.).
- **Evidencia adicional:** las funciones `clasificar_comentario_interaccion` (líneas 267-337) y `clasificar_descripcion_ticket` (líneas 339-368) también son `SECURITY DEFINER` y no tienen `REVOKE`; su impacto es menor (fuga de clasificación de rol y lectura interna), pero deben endurecerse igual.
- **Corrección obligatoria:** revocar `EXECUTE` de `PUBLIC`, `anon` y `authenticated` en todas las funciones internas/definer; conceder solo a `service_role` cuando aplique. Idealmente `registrar_customer_interaction` no debe ser callable desde PostgREST en absoluto (prefijo interno/privado o revocación total y llamada solo desde triggers/funciones definer). Verificar privilegios efectivos con `information_schema.routine_privileges` / `\df+`.

### 3.2 Altos

#### A-01 — Datos personales enviados sin redactar a los proveedores de IA
- **Ubicación:**
  - `process-customer-interaction/index.ts:310-318` y `_shared/customer-experience.ts:365-373`: se redacta el cuerpo del mensaje, pero **no** el título del ticket (`ticketTitle`), que puede contener nombres, correos, teléfonos o datos de cliente. El título se inserta directo en el prompt.
  - `intelligence-copilot/index.ts:231-268, 270-305`: el contexto enviado al LLM incluye `client_name`, `contact_name`, `branch_name`, `agent_name`, `ticket_title`, y descripciones/recomendaciones de alertas; solo se pasa `redactarContenidoParaIA` a la pregunta del usuario, no al contexto de datos. Además `redactarContenidoParaIA` solo cubre correos, teléfonos, tokens, HTML y hashes largos; no cubre nombres, direcciones, RFC/CURP ni otros identificadores.
- **Impacto:** incumplimiento de la minimización/redacción prometida antes de enviar información a terceros; exposición de nombres de clientes y agentes y de títulos/evidencia a OpenAI/Anthropic/OpenRouter.
- **Corrección:** redactar o pseudonimizar título, nombres de cliente/contacto/agente, sucursal y cualquier metadato personal antes de construir prompts; aplicar `redactarContenidoParaIA` al contexto completo del copiloto o enviar solo métricas agregadas y `ticket_number`; ampliar pruebas de privacidad.

#### A-02 — Activación automática del procesamiento de IA y del cron desde la migración
- **Ubicación:** migración líneas 38-51 (`ia_experiencia_habilitado = 'true'`) y 2029-2068 (programación incondicional de `cron.schedule('process-customer-interaction', '*/5 * * * *', ...)` si existen `pg_cron` y `pg_net`).
- **Problema:** aplicar la migración deja el análisis habilitado por defecto y crea un cron activo cada 5 minutos. En cuanto se despliegue la función y exista `intelligence_cron_service_key`, el sistema empieza a enviar contenido de tickets/comentarios a un proveedor IA y a consumir tokens sin una activación administrativa explícita posterior.
- **Impacto:** riesgo de costo no autorizado, tratamiento de datos personales no aprobado y efectos laterales inmediatos en producción; además, el fallo silencioso del cron mientras la función no existe puede dificultar el diagnóstico.
- **Corrección:** sembrar `ia_experiencia_habilitado = 'false'` por defecto; programar el cron solo cuando el administrador habilite la función o hacer que el job dependa explícitamente de una bandera/flujo aprobado; documentar el orden seguro (migración inactiva → despliegue → verificación → activación).

### 3.3 Medios

#### M-01 — Actualización de alertas con permisos de tabla demasiado amplios
- **Ubicación:** migración líneas 1116-1120 (política `cea_update_staff`) y 1141 (`GRANT SELECT, UPDATE ON public.customer_experience_alerts TO authenticated`).
- **Problema:** cualquier `admin`/`owner`/`tecnico` puede actualizar por PostgREST cualquier columna de la alerta (`evidence`, `ticket_id`, `analysis_id`, `alert_type`, `severity`, `dedupe_key`, `created_at`, etc.), no solo el estado y los campos de seguimiento. El trigger de auditoría solo registra cambios de `status` y `assigned_to` (líneas 1071-1084), por lo que la manipulación de evidencia/severidad/relación con ticket queda sin trazabilidad.
- **Impacto:** corrupción de evidencia y del historial de alertas; integridad de auditoría insuficiente.
- **Corrección:** exponer una RPC controlada para transiciones de estado/asignación o usar `GRANT UPDATE (status, assigned_to, acknowledged_by, acknowledged_at, resolved_at)`; registrar todos los campos modificados relevantes en eventos.

#### M-02 — Clasificación incorrecta de comentarios públicos de `auditor` como si fueran del cliente
- **Ubicación:** migración líneas 294-303 (`clasificar_comentario_interaccion`).
- **Problema:** solo `admin`, `owner` y `tecnico` se clasifican como `agent`; cualquier otro rol autenticado se clasifica como `customer`. La política RLS existente permite a `auditor` (incluido en `portal_is_support_staff()`) insertar comentarios en tickets, incluso con `is_internal = false`. Un comentario público de un auditor se analizaría como voz del cliente, contaminando sentimiento/alertas y mezclando una respuesta interna con métricas de cliente.
- **Impacto:** integridad de métricas y alertas; posible generación de alertas falsas de experiencia del cliente.
- **Corrección:** clasificar explícitamente todos los roles de staff (`admin`, `owner`, `tecnico`, `auditor`), y decidir si un comentario de auditor es `agent`, `internal` o se excluye (`unknown`). Añadir prueba de regresión.

#### M-03 — Ventana de bloqueo de la cola menor que el tiempo máximo de un lote
- **Ubicación:** migración líneas 681-697 (recupera trabajos `processing` con `locked_at < now() - interval '5 minutes'`) y 2039-2059 (cron cada 5 min con `batch_size: 5`); `process-customer-interaction/index.ts:411-456` procesa hasta el lote secuencialmente, con timeout de proveedor de hasta 30 s por intento y fallback opcional.
- **Problema:** un lote de 5 trabajos con dos proveedores y 30 s de timeout por intento puede superar los 5 minutos; el cron siguiente reclamará el mismo trabajo como expirado y podría ejecutar una segunda llamada IA en paralelo. La unicidad de análisis/alertas evita duplicados persistentes, pero no el doble consumo ni el incremento prematuro de intentos.
- **Impacto:** costo duplicado, reintentos prematuros y posibles `dead_letter` prematuros por falta de heartbeat.
- **Corrección:** lease/heartbeat mayor que el peor caso del lote, o reducir `batch_size` del cron a 1 y ajustar el timeout de recuperación; validar propiedad del lock en `completar_customer_interaction_job`.

#### M-04 — RLS y autorización no verificadas con JWT reales
- **Ubicación:** `docs/intelligence-dashboard/testing.md` y pruebas descritas en la entrega.
- **Problema:** la validación SQL realizada se ejecutó en un PostgreSQL efímero con rol propietario/superusuario; eso **no ejercita RLS** (el propietario/superusuario omite políticas). No hay evidencia de pruebas con `SET ROLE authenticated`, `request.jwt.claims` y JWT reales para matrices `admin`, `owner`, `tecnico`, `auditor`, `read_only` y cliente del portal. Tampoco se verificó el gateway `verify_jwt = true` en las funciones desplegadas.
- **Impacto:** riesgo de regresión de aislamiento no detectada antes de exponer datos sensibles.
- **Corrección:** ejecutar la matriz de pruebas RLS en staging/local restaurado con roles no privilegiados y en Supabase real; verificar que el portal y `read_only` reciben 0 filas/403 en tablas, vista, RPCs y timeline; verificar que `anon` no puede ejecutar RPCs de escritura.

#### M-05 — Filtros de alertas/copiloto inconsistentes con los filtros del dashboard
- **Ubicación:** `intelligence-copilot/index.ts:179-186` (consulta de alertas solo por fecha) y `customerExperienceService.ts:126-130` (filtra alertas solo por cliente/sucursal en cliente, ignorando canal/agente/sentimiento/riesgo).
- **Problema:** el copiloto puede incluir alertas de otros clientes/sucursales/canales que no corresponden a los filtros activos; el panel también muestra alertas fuera de filtros para canal/agente/sentimiento/riesgo.
- **Impacto:** respuestas y vistas inconsistentes; un operador podría interpretar métricas de un alcance distinto al seleccionado (sin ser fuga entre staff, porque RLS permite a staff ver todo).
- **Corrección:** aplicar los filtros en SQL/RPC sobre alertas y contexto del copiloto; alinear denominadores y documentar el alcance.

#### M-06 — Correlación de SLA y métricas de “sin respuesta/cierre” pueden ser inexactas antes del backfill
- **Ubicación:** migración líneas 1401-1463 y 1806-1816.
- **Problema:** la correlación SLA vs sentimiento y la detección de conversaciones sin respuesta se basan en `customer_interactions` capturadas desde la migración (o desde backfill manual). Para tickets históricos sin interacciones de agente capturadas, un ticket con SLA vencido puede clasificarse como incumplido sin primera respuesta registrada; además, `customer_experience_risk_tickets` puede generar el motivo “Cierre sin confirmación suficiente” para tickets cerrados que solo tienen interacciones `skipped` o sin análisis, porque la condición no exige una interacción analizada de cliente.
- **Impacto:** indicadores engañosos en las primeras semanas o si no se ejecuta backfill; falsos positivos en la lista de riesgo.
- **Corrección:** exigir `analysis_id IS NOT NULL`/rol cliente en los motivos de riesgo; documentar y medir cobertura; ejecutar backfill solo con aprobación de costo; considerar marcar métricas históricas como no disponibles hasta completar cobertura.

### 3.4 Bajos / observaciones

#### B-01 — `portal_is_support_staff()` sin `SET search_path` en su definición vigente
- La definición más reciente en `main` (`20261029000006_fix_helpers_y_listas_owner.sql`) recrea `portal_is_support_staff()` como `SECURITY DEFINER` sin `SET search_path`. No fue introducido por esta rama, pero las políticas RLS nuevas dependen de él. Conviene endurecerlo en una migración separada y autorizada.

#### B-02 — El copiloto usa la configuración del asistente, no la de experiencia
- `intelligence-copilot/index.ts:280-284` llama `resolverProveedorIA(configMap, "asistente")`, aunque la configuración independiente de experiencia existe. No es un problema de seguridad, pero puede generar costos/comportamiento distintos a los aprobados para experiencia y confundir el modelo usado. Alinear o documentar explícitamente.

#### B-03 — Documentación desactualizada/inconsistente
- `docs/intelligence-dashboard/security-and-privacy.md` afirma que las tablas nuevas no otorgan DML directo a `authenticated`, pero sí se concede `UPDATE` sobre `customer_experience_alerts` (con RLS). Ajustar la redacción.
- `docs/intelligence-dashboard/testing.md` no refleja los resultados concretos declarados en la entrega y no debe presentarse como evidencia de RLS real.
- El auto-bump a `v3.46` (`VERSION`, `index.html`, `AppSidebar.tsx`, `CHANGELOG.md`) proviene del hook de pre-commit y solo contiene `chore: bump to v3.46`; no incluye descripción funcional del cambio ni cambios IMAP. No es bloqueante, pero conviene documentar el cambio en el PR/changelog antes de fusionar.

#### B-04 — Sin retención/purga automática ni cuota de costo
- No hay política implementada de retención de interacciones/análisis/evidencia/eventos, ni límite de gasto o circuit breaker por proveedor. Está documentado como pendiente, pero debe aprobarse antes de habilitar producción.

#### B-05 — Telemetría de errores no redactada en el wrapper compartido
- `conTelemetriaEdge` registra `error.message` crudo en `edge_function_error` y puede persistir `user_agent`/ruta. Las funciones nuevas usan `sanitizarErrorParaRegistro` en sus propios logs, pero un error no controlado puede saltar el wrapper. Revisar redacción centralizada.

---

## 4. Riesgos de migración

- **Operaciones destructivas:** no se encontraron `DROP TABLE`, `DELETE`, `TRUNCATE`, `ALTER TABLE` sobre tablas existentes ni cambios a funciones existentes dentro de la migración. Los `DROP TRIGGER IF EXISTS` y `DROP POLICY IF EXISTS` apuntan a nombres nuevos de esta feature. Es incremental y no destruye datos existentes.
- **Tablas existentes alteradas:** no se altera la estructura de `tickets`, `ticket_comments`, `profiles` ni otras tablas operativas. Solo se añaden triggers `AFTER` sobre `tickets` y `ticket_comments`.
- **Dependencias de esquema real:** la migración asume columnas/objetos que existen en `main` (`tickets.source_ref`, `contact_id`, `branch_id`, `sender_email`, `sla_due_at`, `calculated_priority`; tablas `contacts`, `branches`, `accounts`, `helpdesk_clients`; helpers `portal_is_support_staff`, `is_technician_or_admin`, `is_admin`). Tras el incidente de restauración, la base de producción puede tener deriva entre historial y esquema; **debe verificarse con el script de solo lectura antes de aplicar**.
- **Compatibilidad PostgreSQL:** `WITH (security_invoker = true)` requiere PostgreSQL 15+ (se pidió compatibilidad PG16; Supabase moderno cumple, pero debe confirmarse la versión real). `sha256(bytea)` y `gen_random_uuid()` están disponibles en PG moderno.
- **Triggers en camino crítico:** los triggers de experiencia se ejecutan **sincrónicamente** en la misma transacción que el INSERT/UPDATE de tickets y comentarios. No llaman a IA ni modifican el ticket, pero si fallan (por ejemplo, constraint, FK, error de hash o bloqueo) pueden abortar la creación de tickets o comentarios y, por tanto, afectar recepción de correo/IMAP. Se recomienda probar carga y concurrencia en staging y considerar tolerancia a fallos del trigger si el negocio exige que nunca bloquee el camino crítico.
- **Riesgo de colisión/orden:** la migración es la más reciente local (`20261229180000`) y no se encontraron colisiones de nombres de tablas/funciones en las 193 migraciones previas. Debe confirmarse que no exista una migración remota posterior o deriva por restauración.
- **Idempotencia:** `CREATE TABLE IF NOT EXISTS`, `INSERT ... ON CONFLICT`, `CREATE OR REPLACE` y `DROP/CREATE TRIGGER/POLICY` hacen la migración razonablemente reejecutable, pero si existieran restos parciales con estructura distinta, `IF NOT EXISTS` podría enmascarar diferencias; verificar objetos preexistentes antes de aplicar.
- **Cron en la migración:** la creación del job de `pg_cron` es un efecto secundario no reversible automáticamente y depende de `pg_cron`/`pg_net` y de secretos de Vault. Debe tratarse como cambio operativo explícito, no como parte silenciosa de la migración.
- **Privilegios de funciones:** además de C-01, revisar que las funciones nuevas no expongan `EXECUTE` por defecto a `PUBLIC`; el patrón del repositorio ya revoca en las funciones sensibles y debe aplicarse de forma exhaustiva.

---

## 5. Riesgos RLS y autorización

### Matriz esperada y estado
- **`admin` / `owner`:** acceso de lectura a interacciones, análisis, alertas, eventos, jobs y RPCs; actualización de alertas permitida por `is_technician_or_admin()` (incluye `owner`). Correcto a nivel de políticas, salvo M-01 (columnas excesivas).
- **`tecnico`:** lectura de las tablas nuevas y RPCs; actualización de alertas permitida; `is_technician_or_admin()` lo incluye. Correcto, con la salvedad de M-01.
- **`auditor`:** `portal_is_support_staff()` lo incluye en `SELECT` de tablas/RPCs y timeline (solo lectura); no puede actualizar alertas porque `cea_update_staff` usa `is_technician_or_admin()` (no incluye auditor). Correcto, con M-02 en clasificación de comentarios.
- **`read_only`:** no está en `portal_is_support_staff()` ni en `is_technician_or_admin()`; RLS bloquea tablas nuevas, vista, RPCs de métricas (devuelven vacío) y timeline (chequeo explícito). Correcto en intención, **pendiente de prueba real**.
- **Cliente del portal:** autenticado sin rol staff; RLS bloquea todas las tablas nuevas y las vistas/RPCs `SECURITY INVOKER` no devuelven filas; `intelligence-copilot` devuelve 403. Correcto en intención, **pero C-01 permite invocar `registrar_customer_interaction`** y saltarse RLS; es el bloqueo principal de seguridad.

### Observaciones
- Las cinco tablas nuevas tienen RLS habilitado y `REVOKE ALL` de `anon/authenticated` seguido de grants selectivos; excepto `customer_experience_alerts` con `UPDATE` (ver M-01).
- La vista `v_customer_experience_interactions` usa `security_invoker = true`; las funciones `customer_experience_base`, `_overview`, `_trends`, `_risk_tickets`, `_ticket_timeline` son `SECURITY INVOKER` y el timeline exige además `portal_is_support_staff()`. Esto es correcto siempre que PostgreSQL respete `security_invoker` (PG15+) y que no exista otra función definer expuesta.
- `encolar_interacciones_historicas` es `SECURITY DEFINER` y tiene chequeo `auth.uid() IS NOT NULL AND NOT is_admin()`; los usuarios normales quedan bloqueados. Es una operación administrativa y debe mantenerse con `REVOKE PUBLIC, anon` y idealmente solo `service_role`/admin autorizado.
- Las funciones de la cola (`reclamar`, `liberar`, `fallar`, `completar`) sí tienen `REVOKE ALL ... FROM PUBLIC, anon, authenticated` y `GRANT ... TO service_role`; patrón correcto que debe extenderse a las demás funciones internas.
- No hay `organization_id`; el aislamiento efectivo es personal de soporte vs. clientes del portal. Está documentado como limitación de diseño; si en el futuro existe multi-organización, las políticas deberán incorporar ese filtro.

---

## 6. Riesgos de Edge Functions

### `process-customer-interaction`
- **Autenticación/autorización:** `verify_jwt = true` en `config.toml`; dentro exige `autorizarLlamada()` y `rol === 'service_role'`. Correcto **siempre que el gateway tenga efectivamente `verify_jwt = true`**; `_shared/jwt-role.ts` no verifica firma por sí mismo. Debe comprobarse la configuración desplegada, no solo el archivo.
- **Validación:** Zod + reglas semánticas + verificación de evidencia contra el contenido redactado; evita salida arbitraria. Correcto.
- **Prompt injection:** contenido delimitado, rol de sistema explícito, sin herramientas de escritura; el modelo no decide acciones sobre tickets. Correcto en diseño.
- **Privacidad:** ver A-01 (título del ticket sin redactar). El cuerpo del mensaje se redacta y se trunca a 12 000 caracteres; los errores se sanitizan en los logs propios.
- **Manejo de errores:** errores terminales (contenido vacío, fuente inexistente, fuente no soportada) van a `dead_letter`; errores transitorios reintentan con backoff. No hay cuota/límite de costo por periodo; batch máximo 20 por invocación. Revisar telemetría compartida (B-05).
- **Exposición de secretos:** no devuelve `SERVICE_ROLE_KEY` ni API keys; no se encontró `service_role` en frontend. El cliente admin se usa solo en backend.
- **CORS:** `ALLOWED_ORIGIN` por defecto `*`; no permite por sí solo robo de bearer token, pero conviene restringirlo al origen de producción.

### `intelligence-copilot`
- **Autenticación/autorización:** `verify_jwt = true`; `autorizarLlamada()` valida sesión con `getUser()`; rechaza `service_role`/`anon`; verifica `profiles.role` contra `admin/owner/tecnico/auditor` con cliente admin. Correcto en diseño; confirmar despliegue.
- **Aislamiento:** las consultas de métricas y alertas se hacen con el JWT del usuario (`clienteConSesion`), por lo que RLS aplica. La lectura de `profiles` y `knowledge_config` usa service_role, necesaria para verificar rol y resolver proveedor; no se devuelve el contenido de configuración.
- **Validación:** pregunta obligatoria, longitud máxima 2000; fechas parseadas, rango máximo 366 días; UUIDs validados por regex; canal en lista blanca; no acepta `user_id`/`organization_id` del cuerpo. Correcto.
- **Prompt injection:** pregunta y contexto van como datos no confiables; el modelo no tiene herramientas. Correcto en diseño.
- **Privacidad:** ver A-01; el contexto incluye nombres, título y metadatos sin redactar.
- **Filtros:** ver M-05; alertas no respetan todos los filtros.
- **Proveedor:** usa configuración del asistente en vez de experiencia (B-02).
- **Sin acciones:** no escribe datos ni ejecuta acciones; correcto.

---

## 7. Riesgos de cron y Vault

- **Secretos:** no se creó ni modificó ningún secreto durante la auditoría. La migración espera `resumen_itsm_base_url` (patrón ya usado por crons existentes) e `intelligence_cron_service_key` (nuevo, debe contener la `service_role`). El cuerpo del job lee los secretos en tiempo de ejecución desde `vault.decrypted_secrets`; no hay `service_role` en el frontend ni en variables `VITE_*` (búsqueda en `src` sin coincidencias).
- **Exposición:** la `service_role` se usa como `Authorization: Bearer` hacia la Edge Function desde `net.http_post` dentro de `pg_cron`; no se registra en respuestas ni logs de la función. El riesgo principal es el almacenamiento/rotación del secreto en Vault y el acceso administrativo a `vault.decrypted_secrets`.
- **Cron opcional:** el job solo se programa si existen `pg_cron` y `pg_net`; si faltan secretos, el job termina con `RAISE NOTICE` y no hace la petición. Correcto como fail-safe operativo.
- **Concurrencia:** el claim usa `FOR UPDATE ... SKIP LOCKED`, por lo que dos invocaciones no reclaman el mismo trabajo *simultáneamente* mientras el lock está vigente. Queda el riesgo M-03 por expiración de lease de 5 min antes de terminar un lote y por doble llamada si se solapan invocaciones largas.
- **Recuperación:** trabajos bloqueados se devuelven a `pending` o `dead_letter` según intentos; `fallar_customer_interaction_job` aplica backoff; `liberar` reduce attempts y reprograma. Se validó funcionalmente en PostgreSQL efímero, pero no con `pg_cron`/`pg_net` reales.
- **Riesgo de activación:** A-02 (job y análisis activos por defecto). Antes de aplicar la migración debe decidirse explícitamente si se crea el cron inactivo o se omite hasta aprobación; no ejecutar `vault.create_secret` sin autorización.
- **Observabilidad:** no se inspecciona la respuesta de `net.http_post` ni se registra fallo del cron en una tabla; monitorear `cron.job_run_details`/logs tras habilitar.

---

## 8. Compatibilidad con producción

### Cambios respecto a `main`
- Rama `feature/komanda-intelligence-dashboard` tiene un único commit sobre `main` (`47abc34`), con 40 archivos nuevos/modificados. No incluye archivos de la rama IMAP pendiente (`feat/imap-recepcion-produccion`) ni cambios en `receive-ticket-email`, `poll-imap-tickets`, `classify-ticket`, `calculate_ticket_priority` o funciones de SLA.
- Auto-bump `v3.46`: solo modifica `VERSION`, `index.html`, `src/components/layout/AppSidebar.tsx` y `CHANGELOG.md` mediante el hook; no altera lógica funcional. El texto del changelog solo dice `chore: bump to v3.46`.

### Funcionalidad existente
- **`classifyWithAI()`:** no modificado; no hay llamadas desde el motor de experiencia.
- **`calculate_ticket_priority`:** no modificado; la migración no toca funciones de prioridad/SLA.
- **Cálculo de SLA:** no modificado; el nuevo código solo *lee* `sla_due_at` para correlaciones de solo lectura. Los triggers nuevos no cambian columnas de SLA.
- **Recepción Resend/IMAP:** no se modificó el código de `receive-ticket-email` ni `poll-imap-tickets`; sí se añaden triggers en `tickets` y `ticket_comments` que se ejecutan en su misma transacción (riesgo de bloqueo/fallo descrito en sección 4).
- **Creación/reapertura de tickets:** sin cambios en lógica; el trigger `trg_tickets_interaccion_inicial_ins/upd` solo inserta/actualiza la interacción de experiencia y la cola, sin modificar `NEW`.
- **Notificaciones existentes:** no modificadas.
- **Independencia del motor:** razonablemente independiente a nivel lógico y de clasificación operativa; acoplado a nivel de transacción por los triggers síncronos, lo que debe validarse en staging.

### Estado de migraciones en producción
- **No verificado: no se consultó producción** (restricción expresa y ausencia de autorización para acceso). No se ejecutó `supabase migration list`, `db push --dry-run`, `db push`, ni consultas a `supabase_migrations.schema_migrations`, `pg_extension`, `cron.job` o Vault.
- En el repositorio local, la única migración nueva de esta rama es `supabase/migrations/20261229180000_customer_experience_intelligence.sql`; el resto de las 193 migraciones ya están en `main`. No se asume que el estado restaurado de producción coincida con `main` ni que las migraciones anteriores estén reflejadas en el esquema físico.
- **Antes de aplicar en producción**, con autorización explícita y usando `--project-ref rpcivoqkuwwkyfmqprcz`:
  1. Consulta de solo lectura del historial remoto (`supabase migration list --linked --project-ref rpcivoqkuwwkyfmqprcz` o `SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version DESC`).
  2. Ejecutar `scripts/auditar-deriva-esquema.sh` con `DATABASE_URL` de solo lectura para verificar esquema real vs. migraciones.
  3. Verificar existencia/versión de PostgreSQL (`SHOW server_version;`), extensiones `pg_cron`/`pg_net`, objetos de la migración y ausencia de deriva en columnas referenciadas.
  4. Probar la migración primero en una copia/staging restaurada, nunca directamente sobre producción.
  5. Verificar explícitamente `verify_jwt = true` de ambas Edge Functions en el proyecto desplegado.

---

## 9. Comprobaciones no realizadas y por qué

| Comprobación | Motivo |
|---|---|
| Consultar migraciones aplicadas/pendientes en producción (`supabase_migrations`, `db push --dry-run`, `migration list`) | Restricción de solo lectura y prohibición de acceso/operaciones sobre producción; requiere autorización explícita. |
| Verificar deriva de esquema real tras la restauración | Requiere conexión de solo lectura a producción o a una copia; no se proporcionó `DATABASE_URL` ni autorización. |
| Aplicar migración en PostgreSQL/Supabase de staging | No autorizado; no se ejecutó ninguna migración ni `db reset`. |
| Pruebas RLS con JWT reales y roles `anon`, `read_only`, cliente portal, `auditor`, `tecnico`, `admin`, `owner` | Solo se hizo revisión estática; la prueba previa en contenedor efímero usó rol propietario y no ejercita RLS. |
| Prueba de concurrencia real de `pg_cron`/`pg_net` y recuperación de locks con Edge Function desplegada | Implica despliegue y ejecución sobre Supabase; no autorizado. |
| Pruebas E2E de UI/API y llamadas reales a proveedores IA | Requiere despliegue, claves y posible costo; no se ejecutó en esta auditoría. |
| Igualdad exacta del esquema de pruebas efímero con producción | El contenedor usó un esquema mínimo de stub; no garantiza todas las columnas/políticas/triggers reales. |
| Revisión dinámica de `knowledge_config`/Vault y secretos existentes | Prohibido crear/modificar/leer secretos sin autorización; solo se revisó el patrón de código y migraciones. |
| Análisis de llamadas telefónicas/GoTo | No implementado en el MVP; solo canal `phone` reservado y documentado como pendiente de API/legal. |

---

## 10. Lista de correcciones necesarias

### Bloqueantes (antes de autorizar producción)
1. **C-01:** revocar `EXECUTE` de `PUBLIC`, `anon` y `authenticated` en `registrar_customer_interaction`, `clasificar_comentario_interaccion`, `clasificar_descripcion_ticket` y demás funciones internas/definer; conceder solo a `service_role` o dejar acceso exclusivamente vía triggers/funciones internas. Verificar privilegios efectivos de todas las funciones nuevas.
2. **A-01:** redactar/pseudonimizar antes de IA el título del ticket y todos los metadatos personales del copiloto (nombres de cliente/contacto/agente, sucursal, títulos, evidencia); aplicar redacción al contexto completo del copiloto y añadir pruebas de fuga de PII.
3. **A-02:** cambiar el valor por defecto de `ia_experiencia_habilitado` a `false` y no activar el cron/procesamiento hasta una habilitación administrativa explícita; documentar el orden de despliegue seguro.
4. **M-04:** ejecutar matriz de pruebas RLS con JWT reales en staging/Supabase antes de producción y verificar `verify_jwt = true` de ambas funciones desplegadas; incluir pruebas de portal/`read_only` contra todas las tablas, vista, RPCs y timeline, y de `anon` contra RPCs de escritura.

### Importantes (corregir antes o inmediatamente después, según aprobación)
5. **M-01:** restringir actualización de alertas a columnas/RPC de seguimiento y auditar todos los cambios.
6. **M-02:** clasificar explícitamente `auditor` y demás roles de staff; añadir prueba de regresión.
7. **M-03:** ampliar lease/heartbeat o reducir lote del cron; validar lock en la finalización para evitar doble procesamiento.
8. **M-05:** aplicar todos los filtros en alertas y contexto del copiloto.
9. **M-06:** exigir análisis de cliente para el motivo de cierre sin confirmación y documentar cobertura/backfill; corregir métricas históricas.
10. **B-01/B-02/B-05:** endurecer `search_path` de `portal_is_support_staff` (fuera de esta rama), alinear configuración del copiloto y centralizar redacción de errores de telemetría.

### Operativas / documentación
11. Verificar estado de producción y deriva de esquema con herramientas de solo lectura antes de aplicar.
12. Probar la migración en copia/staging con carga y concurrencia de tickets/comentarios/correo; medir impacto de los triggers síncronos.
13. Corregir documentación (`security-and-privacy.md`, `testing.md`, changelog/PR) y definir política de retención y presupuesto/cuota de IA antes de habilitar.
14. Revisar `ALLOWED_ORIGIN` de las nuevas funciones y monitoreo de `cron.job_run_details`.

---

## 11. Dictamen original (auditoría previa a correcciones)

# **NO APTO PARA PRODUCCIÓN**

**Motivo:** existe una vulnerabilidad crítica de autorización por función `SECURITY DEFINER` ejecutable por `PUBLIC`/`anon`/`authenticated` (C-01), junto con riesgos altos de privacidad por envío de datos personales sin redactar a proveedores IA (A-01), activación automática del procesamiento/cron (A-02) y ausencia de verificación real de RLS y del estado de producción (M-04 y sección 8).

**Condición para pasar a `APTO CON OBSERVACIONES`:** aplicar las correcciones bloqueantes 1–4, ejecutar pruebas RLS/JWT y de staging, verificar el estado real de producción con autorización de solo lectura y presentar evidencia de los resultados. No se aplicó ninguna migración ni se desplegó ninguna función durante esta auditoría.

---

# 12. Reauditoría de correcciones (post-fix local)

**Fecha de correcciones:** 2026-12-29  
**Rama:** `feature/komanda-intelligence-dashboard` (corrección aplicada en la rama; sin despliegue, merge ni PR)  
**Alcance:** corrección de C-01, A-01, A-02 y M-01 a M-06; sin tocar producción, sin secretos, sin migraciones productivas, sin tocar la rama IMAP.

## 12.1 Resumen de correcciones

| Hallazgo | Estado | Archivos modificados |
| --- | --- | --- |
| C-01 `SECURITY DEFINER` expuesta | Corregido | `supabase/migrations/20261229180000_customer_experience_intelligence.sql` |
| A-01 PII enviada a IA | Corregido | `supabase/functions/_shared/customer-experience.ts`, `supabase/functions/process-customer-interaction/index.ts`, `supabase/functions/intelligence-copilot/index.ts`, `tests/customerExperience.test.ts`, docs |
| A-02 Activación/cron automáticos | Corregido | migración, `src/components/settings/AiProvidersSettings.tsx`, `src/services/ai/configService.ts`, `docs/intelligence-dashboard/deployment.md`, `security-and-privacy.md` |
| M-01 UPDATE amplio en alertas | Corregido | migración (grants por columna + auditoría de asignación) |
| M-02 Auditor clasificado como cliente | Corregido | migración (`clasificar_comentario_interaccion`, `clasificar_descripcion_ticket`) |
| M-03 Lock/recuperación de cola | Corregido | migración (ventana 5 → 15 min, doc de peor caso) |
| M-04 RLS no probada | Parcialmente verificado local; hosting/JWT real pendiente | pruebas SQL efímeras PostgreSQL 16; sin cambios de código adicionales |
| M-05 Filtros inconsistentes | Corregido | migración (`customer_experience_alerts_feed` y filtros de alertas en overview), `intelligence-copilot/index.ts`, `customerExperienceService.ts`, `useCustomerExperienceAlerts.ts` |
| M-06 Métricas históricas/riesgo | Corregido | migración (`data_quality`, cierre sin confirmación solo con análisis), `types/customerExperience.ts`, `CustomerExperienceOverview.tsx`, docs |
| B-02 Copiloto usaba config asistente | Corregido | `intelligence-copilot/index.ts` usa ámbito `experiencia` |

### Detalle por hallazgo

#### C-01 — Función `SECURITY DEFINER` de escritura expuesta
- **Hallazgo original:** `registrar_customer_interaction`, `clasificar_*` y helpers internos quedaban ejecutables por `PUBLIC`/`anon`/`authenticated`; permitía saltarse RLS e insertar/encolar interacciones arbitrarias.
- **Causa identificada:** PostgreSQL concede `EXECUTE` a `PUBLIC` por defecto al crear funciones; la migración solo revocaba en RPCs de cola/métricas/backfill y omitió las funciones internas de captura/clasificación.
- **Corrección implementada:** `REVOKE ALL` de `PUBLIC`, `anon` y `authenticated` para `normalizar_texto_interaccion`, `hash_contenido_interaccion`, `extraer_email_*`, `clasificar_comentario_interaccion`, `clasificar_descripcion_ticket` y `registrar_customer_interaction`; `lc_*` solo quedan para `authenticated`/`service_role`; todas las funciones `SECURITY DEFINER` nuevas usan `SET search_path = pg_catalog, public`; `registrar_customer_interaction` valida parámetros y coherencia `ticket_description`/`source_id`.
- **Pruebas realizadas:** `has_function_privilege` en PostgreSQL 16 efímero confirmó `false` para `anon`/`authenticated` en todas las funciones internas; intento de ejecución como `authenticated` lanzó `insufficient_privilege`; triggers siguieron creando interacciones correctamente; revisión de `proconfig` confirmó `search_path=pg_catalog, public` en todas las `SECURITY DEFINER` nuevas.
- **Resultado:** corregido y verificado localmente.
- **Riesgos residuales:** `portal_is_support_staff()` existente en `main` sigue sin `SET search_path` explícito; se recomienda endurecerlo en migración separada.
- **Validaciones pendientes:** comprobar privilegios efectivos en Supabase staging/producción con `\df+`/`information_schema.routine_privileges` y gateway PostgREST.

#### A-01 — Datos personales sin redactar enviados a proveedores IA
- **Hallazgo original:** el análisis enviaba el título del ticket sin redactar; el copiloto enviaba nombres de cliente/contacto/agente, sucursal, título, evidencia y recomendaciones; la redacción no cubría RFC/CURP.
- **Causa identificada:** la minimización solo se aplicaba al cuerpo del mensaje y a la pregunta, no a metadatos/contexto; `construirMensajesAnalisis` incluía `ticketTitle`; el copiloto armaba su propio JSON con campos PII.
- **Corrección implementada:**
  - `construirMensajesAnalisis` omite el título del ticket; redacta contenido y categoría; se añadieron máscaras de RFC/CURP.
  - El procesador ya no consulta/envía `ticket.title`.
  - Nuevo `construirContextoCopilot` en `_shared/customer-experience.ts`: envía solo periodo, filtros agregados (canal/sentimiento/riesgo), métricas agregadas sin `filters` UUID, tendencias numéricas y filas de riesgo con folio/estado/riesgo/motivos/clasificaciones; excluye nombres, títulos, sucursal, UUIDs, evidencia cruda y texto libre de alertas/tickets. La evidencia de UI se construye aparte en el backend y no viaja al LLM.
  - El copiloto ahora usa configuración de proveedor del ámbito `experiencia` y acepta filtros de sentimiento/riesgo validados.
  - Documentado en `security-and-privacy.md` (tabla de qué se envía/redacta/conserva) y `customer-experience-analysis.md`.
- **Pruebas realizadas:** pruebas unitarias nuevas/actualizadas (redacción de correos/teléfonos/RFC/CURP/tokens/HTML; prompt sin título y con PII redactada; contexto de copiloto sin nombres/títulos/UUIDs/evidencia/texto libre y conservando folio/clasificaciones); `deno check` exit 0; 35 pruebas en archivos de experiencia/proveedores y 55 en la selección ampliada.
- **Resultado:** corregido y verificado localmente.
- **Riesgos residuales:** la redacción por patrones no identifica nombres propios ni direcciones postales dentro del texto libre del mensaje (necesario para comprender el problema técnico); el copiloto no recibe ese texto libre, pero el procesador sí lo envía redactado solo por patrones. Requiere aceptación de política de datos/proveedor.
- **Validaciones pendientes:** inspección de payload real en staging con proveedor de pruebas para confirmar que no salen PII; revisión de política de tratamiento con el proveedor.

#### A-02 — Activación automática y cron
- **Hallazgo original:** `ia_experiencia_habilitado` nacía `true` y la migración programaba el cron cada 5 minutos.
- **Causa identificada:** semilla explícita `'true'` y bloque `DO $cron$` con `cron.schedule` en la migración.
- **Corrección implementada:**
  - Semilla `ia_experiencia_habilitado = 'false'`.
  - Eliminado el bloque de cron de la migración.
  - Nueva RPC `configurar_procesamiento_experiencia(p_habilitado)` (`SECURITY DEFINER`, `search_path` endurecido, solo `admin/owner`/backend): actualiza la bandera, programa/desprograma el cron solo por decisión explícita y devuelve estado/motivo/pendientes.
  - El interruptor de Configuración → Proveedores IA invoca la RPC solo al cambiar el estado; muestra advertencia si no hay `pg_cron`/`pg_net`.
  - `registrar_customer_interaction` no encola trabajos si la IA está deshabilitada; deja la interacción en `skipped` sin job, evitando backlog y consumo. La función procesadora responde `omitido`.
- **Pruebas realizadas:** SQL efímero: semilla `false`; RPC denegada a no-admin y `anon`; admin activa/desactiva y recibe `cron_programado=false`/`pg_cron no disponible`; ticket creado con IA deshabilitada queda `skipped` y sin job; pruebas unitarias de `resolverConfigExperiencia` (sin clave/false/true).
- **Resultado:** corregido y verificado localmente (sin pg_cron real).
- **Riesgos residuales:** si existen jobs `pending` de un periodo activo anterior, al reactivar se procesarán; no hay circuit breaker de costo; si falta `pg_cron`/`pg_net` la RPC informa el motivo y no programa cron.
- **Validaciones pendientes:** en staging con `pg_cron`/`pg_net` reales programar/desprogramar y verificar `cron.job`; prueba E2E de Edge Function con IA off/on y proveedor de pruebas.

#### M-01 — Permisos UPDATE sobre alertas
- **Hallazgo original:** `GRANT UPDATE` de tabla completa permitía modificar evidencia, ticket, análisis, severidad, dedupe_key; auditoría solo de estado/asignación.
- **Causa identificada:** grant de tabla sin columnas y política RLS sin restricción de columnas.
- **Corrección implementada:** `GRANT UPDATE (status, assigned_to, acknowledged_by, acknowledged_at, resolved_at)` únicamente; trigger registra `status_changed` y `assigned` de forma independiente si ambos cambian.
- **Pruebas realizadas:** SQL efímero: `auditor` no actualiza filas (RLS); `tecnico` actualiza `status`+`assigned_to` y genera ambos eventos; intentos de modificar `evidence` o `ticket_id` fallan con `insufficient_privilege`.
- **Resultado:** corregido y verificado localmente.
- **Riesgos residuales:** no se auditan cambios de `acknowledged_by/at`/`resolved_at` por separado si no cambia `status`; pueden añadirse eventos si se requiere trazabilidad total.
- **Validaciones pendientes:** verificar la UI real y PostgREST con JWT real (permisos por columna).

#### M-02 — Clasificación de `auditor`
- **Hallazgo original:** comentario público de `auditor` se clasificaba como `customer`; descripción creada por auditor también podía caer como `customer`.
- **Causa identificada:** rama `ELSE customer` para cualquier rol distinto de admin/owner/tecnico.
- **Corrección implementada (actualizada en sección 13):** `admin/owner/tecnico` → `agent`; `auditor`/roles inesperados → `unknown` (sin job); `read_only` ya no se clasifica como cliente por defecto: solo es `customer` si identidad (email en `auth.users`/JWT/`username`) y contexto del ticket (`helpdesk_clients.email` o `sender_email`) coinciden con el cliente; si no, queda `unknown`. Descripción de ticket: misma regla de identidad/contexto para `created_by`.
- **Pruebas realizadas:** SQL efímero insertó comentarios de cada rol (incluido `read_only` interno y `read_only` del portal, además de otro cliente) y verificó `speaker_role`/`processing_status`/ausencia de job.
- **Resultado:** corregido y verificado localmente en PostgreSQL 16 efímero (ver sección 13).
- **Riesgos residuales:** `read_only` depende de que la identidad/email coincida; una cuenta interna con el mismo email que un cliente del ticket sería tratada como cliente (misma condición de pertenencia que usa el Portal). Si el email no está en `auth.users` se usa JWT/username-email como respaldo; si no coincide queda `unknown` (conservador).
- **Validaciones pendientes:** validar con JWT reales y perfiles reales en staging (sección 13).

#### M-03 — Ventana de lock y recuperación
- **Hallazgo original:** recuperación de trabajos `processing` a los 5 min mientras el peor caso de un lote/proveedor podía superarlos.
- **Causa identificada:** intervalo `5 minutes` igual al periodo del cron y sin margen para timeouts de proveedor/fallback.
- **Corrección implementada:** umbral de recuperación de 15 min (cubre dos proveedores con timeout máximo de 120 s y margen) y documentación de la ventana; el claim por trabajo sigue usando `SKIP LOCKED`.
- **Pruebas realizadas:** SQL efímero: job reclamado no se recupera a los 10 min, sí a los 16 min con `attempts=2`; fallo no terminal reprograma backoff y devuelve interacción a `pending`; `liberar` devuelve job a `pending` con `attempts=0`; cuatro fallos llevan a `dead_letter` y la interacción a `dead_letter`; dos reclamaciones secuenciales obtienen jobs distintos; `completar` como `service_role` cierra job/interacción y `authenticated` no tiene permiso.
- **Resultado:** corregido y verificado localmente.
- **Riesgos residuales:** sin heartbeat explícito por job; el lease de 15 min debe revisarse si se aumenta `ia_experiencia_timeout_ms` por encima del máximo validado (120 s) o el número de fallbacks.
- **Validaciones pendientes:** prueba de concurrencia real con dos invocaciones simultáneas de la Edge Function y `pg_cron`.

#### M-04 — RLS y autorización con JWT reales
- **Hallazgo original:** solo se había probado con rol propietario en PostgreSQL efímero, sin RLS real ni gateway.
- **Corrección/verificación implementada:** pruebas SQL en PostgreSQL 16 efímero con `SET ROLE authenticated` y reclamos JWT simulados localmente (stub `auth.uid()/auth.jwt()`): `admin`, `owner`, `tecnico`, `auditor` ven tablas/eventos; cliente del portal/`read_only` obtienen 0 filas en tablas, vista, feed y timeline; `customer_experience_overview` del portal devuelve cobertura 0; `anon`/`authenticated` no ejecutan funciones internas ni `configurar_procesamiento_experiencia`; filtros de alertas y overview consistentes.
- **Resultado:** parcialmente verificado en entorno local no hospedado; **no se declara prueba real de Supabase hosting**.
- **Riesgos residuales:** diferencias entre stub y esquema real de producción (columnas/triggers/RLS existentes), y JWT reales.
- **Validaciones pendientes:** repetir matriz en Supabase staging con JWT reales y PostgREST; verificar `verify_jwt=true` desplegado para ambas Edge Functions; luego autorización para producción.

#### M-05 — Consistencia de filtros
- **Hallazgo original:** copiloto no filtraba alertas por todos los filtros; el panel filtraba alertas solo por cliente/sucursal en el cliente; overview no aplicaba canal/sentimiento/riesgo a alertas.
- **Causa identificada:** consultas de alertas separadas con filtros parciales; overview sin joins a interacción/análisis para alertas.
- **Corrección implementada:** nueva RPC `customer_experience_alerts_feed` con filtros SQL completos; overview aplica los mismos filtros a alertas; copilot acepta/valida `sentiment` y `risk`, los envía a todas las RPC y frontend los incluye; hook/servicio usan el feed con todos los filtros.
- **Pruebas realizadas:** SQL efímero: feed devuelve alerta para filtros coincidentes y 0 para canal/sentimiento no coincidentes; overview devuelve 0/1 alertas según filtro de sentimiento; portal recibe 0 filas.
- **Resultado:** corregido y verificado localmente.
- **Riesgos residuales:** alertas sin `interaction_id`/`analysis_id` quedarían fuera cuando se filtra por canal/sentimiento/riesgo (las alertas generadas actualmente siempre enlazan ambos); validar datos reales.
- **Validaciones pendientes:** prueba UI con filtros combinados y PostgREST/hosting.

#### M-06 — Cobertura y métricas históricas
- **Hallazgo original:** el motivo “cierre sin confirmación” podía aparecer en tickets cerrados sin análisis; las métricas históricas podían parecer totales del servicio sin indicar captura parcial.
- **Causa identificada:** `COALESCE(last_solution_perception,'insufficient_evidence')` y ausencia de metadatos de captura en overview/UI.
- **Corrección implementada:** el motivo exige `last_solution_perception IN ('not_confirmed','insufficient_evidence')`; overview devuelve `data_quality` (`capture_started_at`, `period_precedes_capture`, `coverage_basis`, `note`); UI muestra aviso de cobertura histórica parcial; documentación actualizada.
- **Pruebas realizadas:** SQL efímero verificó que ticket cerrado con solo interacción `skipped` no aparece en riesgo y que `data_quality.capture_started_at` existe; build/TypeScript sin errores en archivos tocados.
- **Resultado:** corregido y verificado localmente.
- **Riesgos residuales:** el aviso depende de que existan interacciones capturadas; si no hay ninguna, `capture_started_at` es null y la UI muestra “Aún no hay interacciones capturadas”. Backfill histórico sigue siendo manual y no se midió su costo.
- **Validaciones pendientes:** validar visualmente el aviso en la UI con datos reales/staging y confirmar con negocio el criterio de backfill.

## 12.2 Archivos modificados en la corrección

- `supabase/migrations/20261229180000_customer_experience_intelligence.sql`
- `supabase/functions/_shared/customer-experience.ts`
- `supabase/functions/process-customer-interaction/index.ts`
- `supabase/functions/intelligence-copilot/index.ts`
- `src/services/customerExperienceService.ts`
- `src/services/ai/configService.ts`
- `src/hooks/useCustomerExperienceAlerts.ts`
- `src/components/settings/AiProvidersSettings.tsx`
- `src/components/intelligence-dashboard/CustomerExperienceOverview.tsx`
- `src/types/customerExperience.ts`
- `tests/customerExperience.test.ts`
- `docs/intelligence-dashboard/security-and-privacy.md`
- `docs/intelligence-dashboard/deployment.md`
- `docs/intelligence-dashboard/customer-experience-analysis.md`
- `docs/intelligence-dashboard/data-model.md`
- `docs/intelligence-dashboard/pre-deployment-security-audit.md` (este informe)

## 12.3 Pruebas ejecutadas (resultados reales)

| Prueba | Comando/entorno | Resultado |
| --- | --- | --- |
| Unitarias de experiencia/proveedores/portal/JWT | `npx vitest run tests/customerExperience.test.ts supabase/functions/_shared/ai-proveedores.test.ts tests/portal.test.ts tests/jwtRole.test.ts` | 4 archivos, **56 pruebas pasaron** (incluye regresión `read_only` y límite de redacción) |
| Suite unitaria completa | `npx vitest run` | **571 pasaron, 2 fallos preexistentes** en archivos no tocados (`tests/ticketEmailTemplates.test.ts`, `tests/transferService.test.ts`) |
| Build producción | `npm run build` | **exitoso** |
| TypeScript | `npx tsc -p tsconfig.app.json --noEmit` | 0 errores en archivos tocados; persisten errores de tipos preexistentes en otros módulos |
| Lint | `npm run lint` | Sin errores nuevos en archivos tocados; persisten 2 errores preexistentes en `src/pages/AuditDashboard.tsx` y 1 warning preexistente en `src/services/ai/configService.ts:41` |
| Deno check Edge Functions | `deno check _shared/customer-experience.ts process-customer-interaction/index.ts intelligence-copilot/index.ts` | **exit 0** |
| Migración y pruebas SQL | PostgreSQL 16 efímero (Docker), `ON_ERROR_STOP=1` | Migración aplicada **exit 0**; `AUDIT_FIX_SQL_OK` y `AUDIT_FIX_SQL2_OK` |
| Permisos/EXECUTE/search_path | SQL efímero | `anon`/`authenticated` sin EXECUTE en funciones internas; `SECURITY DEFINER` con `pg_catalog, public`; triggers operativos |
| RLS/aislamiento por roles | SQL efímero con `SET ROLE`/JWT simulado | admin/owner/tecnico/auditor acceden; portal/read_only 0 filas en tablas/vista/feed/timeline; `anon` bloqueado |
| Redacción PII | Vitest + revisión de prompt/contexto | Sin título, nombres, correos, teléfonos, RFC/CURP, UUIDs, evidencia cruda ni texto libre en copiloto; contenido técnico conservado redactado |
| IA habilitada/deshabilitada | Vitest de configuración + SQL de RPC/trigger | Semilla `false`; RPC solo admin; con `false` interacción `skipped` y sin job; con `true` se encola; `cron_programado=false` sin `pg_cron` |
| Cola/reintentos/recuperación | SQL efímero | Lock 10 min no recupera, 16 min recupera con `attempts=2`; backoff; `liberar`; `dead_letter` tras 4 intentos; dos claims obtienen jobs distintos; `completar` service_role OK |

## 12.4 Validaciones pendientes (no declaradas como realizadas)

1. Aplicar migración en **staging/Supabase local restaurado** con esquema real (no stub) y repetir matriz RLS/JWT reales vía PostgREST; confirmar `pg_cron`/`pg_net` y programar/desprogramar cron real.
2. Verificar `verify_jwt = true` de `process-customer-interaction` e `intelligence-copilot` en el proyecto desplegado.
3. Prueba E2E de Edge Functions con proveedor IA de pruebas: IA deshabilitada (sin llamada), IA habilitada (payload sin PII), fallback y manejo de errores.
4. Prueba de concurrencia real de dos invocaciones simultáneas de la Edge Function y recuperación de locks.
5. Consulta de solo lectura al proyecto `rpcivoqkuwwkyfmqprcz` para estado de migraciones/deriva antes de aplicar (autorización explícita; no ejecutada).
6. Validación visual de `data_quality` y filtros de alertas en UI con datos reales.
7. Política de retención, presupuesto/circuit breaker de IA y endurecimiento separado de `portal_is_support_staff()` (`SET search_path`).

## 12.5 Dictamen actualizado

# **APTO CON OBSERVACIONES**

Las correcciones de código cubren los hallazgos críticos y altos, los medios y las observaciones de bajas seleccionadas; las pruebas locales (unitarias, Deno, build, migración/RLS/permisos/cola en PostgreSQL 16 efímero) pasaron. **No se autoriza despliegue ni migración a producción**: quedan pendientes las validaciones en Supabase staging/hosting con JWT reales, `pg_cron`/`pg_net` reales y la verificación de estado/deriva de producción. Se espera autorización explícita del usuario para cualquier paso productivo.

---

# 13. Validación controlada posterior — corrección `read_only` y estado de staging

**Fecha:** 2026-12-29
**Rama:** `feature/komanda-intelligence-dashboard`
**Alcance:** corrección de clasificación `read_only` y ejecución de pruebas locales; **no se ejecutaron pruebas contra un proyecto Supabase de staging remoto** porque no se confirmó proyecto staging, credenciales dedicadas ni respaldo verificable (ver 13.2). No se realizaron cambios en producción, no se ejecutó `supabase db reset` ni `db push`, no se desplegaron Edge Functions ni se fusionó nada.

## 13.1 Corrección de clasificación para `read_only`

- **Problema original:** el mapeo `read_only → customer` trataba a cualquier usuario interno con ese rol como cliente, contaminando sentimiento/cobertura y alertas.
- **Causa:** la clasificación dependía solo de `profiles.role` y no de la identidad/procedencia del autor ni del contexto del ticket.
- **Corrección implementada** en `supabase/migrations/20261229180000_customer_experience_intelligence.sql`:
  - `clasificar_comentario_interaccion`: `admin/owner/tecnico` → `agent`; `auditor`/roles inesperados → `unknown`; `read_only` solo → `customer` si el email del autor (`auth.users.email`, con fallback a JWT cuando `p_user_id = auth.uid()` y a `profiles.username` si contiene `@`) coincide con `helpdesk_clients.email` del ticket o con `tickets.sender_email`. Si no hay coincidencia → `unknown` (skipped, sin job).
  - `clasificar_descripcion_ticket`: misma regla de identidad/contexto para `created_by` con rol `read_only`; si no coincide → `unknown`.
  - `is_internal = true` sigue produciendo `internal` (o `system` si `user_id` es null), sin job; correos entrantes sin `user_id` mantienen identificación por remitente verificado.
  - Documentado en `security-and-privacy.md`.
- **Pruebas añadidas/actualizadas:**
  - SQL de integración en PostgreSQL 16 efímero: comentario de `read_only` interno → `unknown/skipped` sin job; comentario de `read_only` del portal con email coincidente → `customer/pending`; comentario de `read_only` de otro cliente en ticket ajeno → `unknown/skipped`; auditor → `unknown/skipped`; `system`/`internal` → `skipped`; descripción creada por `read_only` interno → `unknown/skipped`; descripción creada por `read_only` del portal → `customer/pending`; `customer_experience_overview` no cuenta los `unknown` como elegibles de cliente.
  - `tests/customerExperience.test.ts`: prueba de regresión del límite de redacción (nombres/domicilios en texto libre) y pruebas existentes de prompt/contexto sin PII.
- **Resultado:** corrección aplicada y verificada localmente (SQL `AUDIT_FIX_SQL_OK`, `AUDIT_FIX_SQL2_OK`; migración aplicada con `ON_ERROR_STOP=1`).

## 13.2 Puerta previa a staging (comprobaciones antes de ejecutar)

| Comprobación previa | Resultado | Evidencia / motivo |
| --- | --- | --- |
| Project-ref de staging confirmado | **NO CONFIRMADO** | No hay project-ref de staging en el repositorio ni en el entorno (sin `VITE_SUPABASE_URL`/`SUPABASE_URL` de staging, `supabase/.temp` solo contiene `cli-latest`). No se consultó la API remota de proyectos para no usar credenciales de producción. |
| Independencia respecto a producción (`rpcivoqkuwwkyfmqprcz`) | **NO VERIFICABLE** | No hay credenciales/proyecto staging que inspeccionar; no se usó ninguna credencial de producción. |
| Respaldos de staging recuperables | **NO VERIFICADO** | No se proporcionó destino/credencial de respaldo de staging ni evidencia de restauración. |
| Rama IMAP intacta | **VERIFICADO (sin cambios por esta fase)** | Worktree `t3-ebf63ba5-669b82241fa51bd3` conserva su rama y cambios locales propios; esta fase no escribió en ella. |
| Credenciales de producción no utilizadas | **VERIFICADO** | No se ejecutaron comandos remotos ni `supabase db push/reset`; solo lectura/edición local. |
| Stack local ajeno no modificado | **VERIFICADO** | Existe un stack `komanda-local-validation` asociado a `/tmp/opencode/komanda-local-validation` y al worktree IMAP; no se tocó para no contaminar la rama IMAP. |

> **Decisión de control:** al no cumplirse las comprobaciones previas de staging, **no se ejecutaron pruebas en Supabase staging/hosting**. Se continuó únicamente con pruebas locales reproducibles en PostgreSQL 16 efímero y unitarias. Para ejecutar la fase staging se requiere: (1) project-ref de staging distinto de `rpcivoqkuwwkyfmqprcz`; (2) credenciales dedicadas de staging (no producción); (3) confirmación de respaldo de staging y prueba de restauración; (4) autorización explícita para desplegar la migración y Edge Functions en staging.

## 13.3 Pruebas de seguridad y operativas

### Ejecutadas localmente (PostgreSQL 16 efímero y Vitest)

| Prueba realizada | Entorno | Rol utilizado | Resultado esperado | Resultado obtenido | Evidencia | Incidencias | Riesgos residuales |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Aplicación de migración completa | PostgreSQL 16 Docker efímero, stub de esquema | postgres (owner) | Aplicar sin errores y crear objetos/privilegios | **PASS** (exit 0) | `psql -v ON_ERROR_STOP=1 -f migration`; salida `CREATE FUNCTION/GRANT/NOTIFY` | Stub no idéntico a esquema real | Requiere aplicar en staging real con esquema restaurado |
| Clasificación `read_only` interno / portal / auditor / system / internal | PostgreSQL 16 efímero con `auth.users`, triggers y clasificador | postgres en fixtures; `authenticated` en RLS | Interno y auditor fuera de métricas; portal identificado por email/contexto; system/internal excluidos | **PASS** | `AUDIT_FIX_SQL_OK`; 2 filas `unknown/skipped` sin job; portal `customer/pending` | Solo stub local | Validar con identidades/JWT reales en staging |
| RLS y aislamiento de tablas/vista/feed/timeline | PostgreSQL 16 efímero, `SET ROLE authenticated`, `request.jwt.claims` simulado | admin, owner, tecnico, auditor, read_only interno, portal, anon | Staff lee; portal y read_only 0 filas; anon bloqueado | **PASS local** | `AUDIT_FIX_SQL_OK`; conteos 0 para portal/read_only; staff >0 | No es PostgREST/JWT real de Supabase | Repetir con JWT reales en staging |
| Permisos `EXECUTE` en funciones protegidas y `SECURITY DEFINER` | PostgreSQL 16 efímero | anon, authenticated, service_role | Internas revocadas; cola solo service_role; search_path endurecido | **PASS local** | `has_function_privilege=false` anon/auth en funciones internas; `insufficient_privilege` al intentar ejecutar; `proconfig` con `pg_catalog, public` | Gateway PostgREST no probado | Verificar privilegios efectivos y `verify_jwt` desplegados en staging |
| Update de alertas por columnas y eventos de auditoría | PostgreSQL 16 efímero | auditor, tecnico | Auditor no actualiza; tecnico solo columnas de seguimiento; eventos status/assigned | **PASS** | `AUDIT_FIX_SQL_OK`; `insufficient_privilege` en `evidence`/`ticket_id`; 2 eventos | Sin prueba PostgREST real | Validar en staging con JWT reales |
| Activación/desactivación de IA y comportamiento deshabilitada | PostgreSQL 16 efímero + Vitest | admin/owner, no-admin, anon | Default false; RPC solo admin; sin `pg_cron` informa motivo; con false no encola | **PASS local** | `AUDIT_FIX_SQL_OK`; `ia_experiencia_habilitado=false` inicial; `cron_programado=false`, `pg_cron no disponible`; ticket deshabilitado `skipped` sin job; Vitest config false/true | Sin `pg_cron`/`pg_net` reales | Programar/desprogramar en staging y monitorear `cron.job` |
| Cola, reintentos, `dead_letter`, recuperación e idempotencia de esquema | PostgreSQL 16 efímero | service_role / postgres | Claim atómico, lock 15 min, backoff, dead-letter a 4 intentos, liberar, completar | **PASS local** | `AUDIT_FIX_SQL2_OK`; lock 10 min no recupera / 16 min recupera attempts=2; dead-letter y eventos | Sin concurrencia real de dos instancias Edge | Probar concurrencia con Edge Functions y `pg_cron` en staging |
| Redacción de PII y contexto del copiloto | Vitest | N/A (funciones puras) | Sin título/nombres/UUIDs/evidencia/texto libre en contexto; correos/teléfonos/RFC/CURP redactados | **PASS 36 pruebas experiencia/proveedores; 56 selección ampliada** | `npx vitest run ...`; pruebas de prompt/contexto/redacción | Proveedor real no invocado | Ver payload real en staging con proveedor de pruebas |
| `verify_jwt` y ausencia de service_role en frontend | Revisión local + parser TOML + grep | N/A | Ambas funciones `verify_jwt=true`; sin service_role en frontend de inteligencia | **PASS estático** | `tomllib` confirma `True`; grep sin coincidencias | Config desplegada no verificada | Confirmar en staging con `functions list`/config remota |
| No efecto en correo/tickets/SLA/clasificación operativa | Git diff local | N/A | Sin cambios en `receive-ticket-email`, `poll-imap-tickets`, `classify-ticket`, prioridad/SLA | **PASS estático** | `git diff --name-only main --` no muestra esos archivos | No prueba funcional E2E en staging | Ejecutar regresión de correo/tickets/SLA en staging |

### Bloqueadas / no ejecutadas por falta de staging confirmado

| Prueba solicitada | Entorno | Rol utilizado | Resultado esperado | Resultado obtenido | Evidencia / motivo | Incidencias | Riesgos residuales |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PostgREST/Edge Functions con JWT reales (admin, owner, tecnico, auditor, read_only, portal, anon) | Supabase staging | Todos | Matriz RLS/RPC/EXECUTE correcta | **NO EJECUTADO** | Sin project-ref staging, credenciales dedicadas ni autorización de despliegue; no se usaron credenciales de producción | Bloqueo de staging | Aislamiento real no validado en hosting |
| `verify_jwt=true` en funciones desplegadas y ausencia de credenciales en respuestas | Supabase staging | admin/staff/anon | 401/403 correctos; sin service_role en cliente | **NO EJECUTADO** | No hay funciones desplegadas en staging | Bloqueo de staging | Debe confirmarse antes de producción |
| Activación/desactivación E2E y cron real (`pg_cron`/`pg_net`) | Supabase staging | admin/owner | RPC programa/desprograma `cron.job`; job ejecuta Edge Function | **NO EJECUTADO** | No hay staging con `pg_cron`/`pg_net` confirmado | Bloqueo de staging | Riesgo de configuración de cron no verificada |
| Procesamiento E2E de interacciones, errores de proveedor, fallback y dead-letter desde Edge Function | Supabase staging | service_role backend | Procesa, reintenta, aísla fallos y no afecta correo/tickets | **NO EJECUTADO** | Sin staging ni claves de proveedor de pruebas | Bloqueo de staging | Flujo Edge real no validado |
| Dashboard, copiloto y filtros en navegador | Supabase staging + frontend | admin/tecnico/auditor/read_only/portal | Widgets, timelines, filtros y copiloto correctos; sin datos para no autorizados | **NO EJECUTADO** | Sin entorno staging desplegado | Bloqueo de staging | Validación visual/E2E pendiente |
| Regresión funcional de recepción de correo, alta/reapertura de tickets y SLA | Supabase staging | admin/tecnico/portal | Sin cambios de comportamiento | **NO EJECUTADO** | Sin staging; solo verificación estática de diff | Bloqueo de staging | Impacto de triggers síncronos no medido con carga real |
| Payload real a proveedor IA (privacidad) | Supabase staging + proveedor de pruebas | service_role backend | Sin PII no autorizada en payload | **NO EJECUTADO** | Sin staging/proveedor de pruebas | Bloqueo de staging | Depende de política de datos |

## 13.4 Privacidad: riesgo residual de nombres y direcciones en texto libre

- **Prueba realizada:** `redactarContenidoParaIA` sobre el mensaje `"Juan Pérez vive en Calle Reforma 123, Col. Centro, CDMX. Correo juan.perez@cliente.mx, teléfono +52 55 1234 5678."` (Vitest).
- **Resultado observado:** la salida conserva `"Juan Pérez"` y `"Calle Reforma 123"`; sí enmascara el correo (`[correo]`) y el teléfono (`[teléfono]`). Por tanto, si el cliente escribe nombres propios o domicilios en el cuerpo del mensaje, esos fragmentos **sí llegan al proveedor IA** dentro del contenido redactado.
- **Mitigaciones existentes:** el título del ticket no se envía; el copiloto no recibe texto libre de clientes/tickets/alertas, ni nombres, ni UUIDs, ni evidencia cruda; los metadatos de cliente/contacto/agente/sucursal se excluyen; RFC/CURP, correos, teléfonos, tokens, HTML y hashes largos se enmascaran.
- **Limitación documentada:** la redacción es determinista por patrones; no hay reconocimiento de entidades nombradas (NER) ni redacción de direcciones. El cuerpo técnico se conserva porque contiene la descripción del problema. Antes de habilitar en producción debe aprobarse esta política con el proveedor IA o añadir una capa de NER/seudonimización si se exige eliminar nombres/domicilios.
- **Evidencia:** prueba unitaria nueva en `tests/customerExperience.test.ts` (`documenta el límite conocido: nombres propios y direcciones en texto libre no se redactan por patrón`) y `docs/intelligence-dashboard/security-and-privacy.md`.

## 13.5 Estado de las pruebas y del dictamen

- **Corrección `read_only`:** implementada y verificada localmente; no hay cambios en producción.
- **Pruebas unitarias/selección:** **56/56** pasaron en `tests/customerExperience.test.ts`, `_shared/ai-proveedores.test.ts`, `tests/portal.test.ts`, `tests/jwtRole.test.ts`; suite completa **571 pasaron / 2 fallos preexistentes** (`ticketEmailTemplates.test.ts`, `transferService.test.ts`).
- **Build:** `npm run build` exitoso. **Lint:** solo 2 errores preexistentes en `AuditDashboard.tsx` y 1 warning preexistente en `configService.ts:41`. **Typecheck:** sin errores en archivos tocados.
- **Staging:** **no ejecutado** por falta de confirmación de project-ref/credenciales/respaldo/autorización de despliegue; no se usó producción ni la rama IMAP.

### Dictamen actualizado

# **APTO CON OBSERVACIONES**

La corrección de `read_only` y las pruebas locales de seguridad/operación pasan; el sistema **no está autorizado para producción** y la validación en staging queda **pendiente/bloqueada** hasta que se proporcione y confirme un proyecto Supabase staging independiente (project-ref distinto de `rpcivoqkuwwkyfmqprcz`), credenciales dedicadas de staging, respaldo recuperable y autorización explícita para desplegar allí la migración y las Edge Functions.

---

# 14. Preparación de staging y propuesta de privacidad (sin operaciones remotas)

**Fecha:** 2026-12-29
**Rama:** `feature/komanda-intelligence-dashboard` (commit base `3750195`)
**Alcance:** documentación preparatoria únicamente. **No se ejecutaron comandos
remotos**, no se aplicaron migraciones, no se desplegaron Edge Functions, no se
crearon ni modificaron secretos, no se tocó producción, no se modificó la rama
IMAP y no se hizo merge ni PR.

## 14.1 Documentos creados/actualizados

| Documento | Contenido |
| --- | --- |
| `privacy-pseudonymization-proposal.md` (nuevo) | Evaluación de alternativas para seudonimizar nombres propios y direcciones en contenido enviado a proveedores IA; modelo de marcadores, impacto, falsos positivos/negativos, comportamiento ante detección incierta, riesgos, criterios de aceptación y decisiones pendientes. **No implementado** |
| `staging-requirements.md` (nuevo) | Lista de requisitos del proyecto Supabase staging independiente: identidad, credenciales dedicadas, separación, respaldo/restauración verificable, proveedor IA de pruebas, `pg_cron`/`pg_net`/Vault, identidades/roles y evidencia. Todos los puntos remotos **PENDIENTES** |
| `staging-deployment-runbook.md` (nuevo) | Procedimiento de 10 pasos con precondiciones, criterios de éxito, evidencias y reversión/STOP por paso, más criterios de cierre y riesgos. **No ejecutado** |
| `security-and-privacy.md` | Resumen de la propuesta de seudonimización, estado no implementado y riesgo residual vigente |
| `deployment.md` | Separación explícita entre procedimiento de producción (no autorizado) y runbook de staging; advertencia de no usar `rpcivoqkuwwkyfmqprcz` como staging |
| `testing.md` | Pruebas pendientes de staging y enlace a requisitos/runbook; sin declarar pruebas remotas ejecutadas |
| `architecture.md` | Corrección de la descripción de clasificación (`read_only` por identidad y `auditor` excluido) y de la recuperación de lock a 15 minutos |

## 14.2 Propuesta de privacidad: estado y riesgos

- **Problema vigente:** la redacción determinista actual no detecta nombres
  propios ni direcciones en texto libre; la prueba unitaria lo demuestra y el
  riesgo sigue abierto.
- **Alternativas evaluadas:** patrones ampliados, NER local embebido, servicio
  privado autohospedado de seudonimización, diccionario de entidades conocidas
  del ticket, no enviar texto libre y confiar solo en el proveedor (descartada
  como control primario).
- **Recomendación propuesta:** híbrido de redacción actual + NER en servicio
  privado autohospedado (o NER local si no se aprueba infraestructura) +
  diccionario acotado opcional; marcadores consistentes por análisis; mapeo solo
  en memoria; sin envío de original; fail-closed si el detector falla o no
  garantiza cobertura; enmascaramiento conservador de candidatos dudosos; sin
  contenido original en logs.
- **Riesgos residuales:** falsos negativos de NER (apodos, errores, direcciones
  sin palabra clave, terceros, otros datos sensibles fuera de alcance), falsos
  positivos que degradan el análisis, latencia/costo y nueva dependencia
  operativa si se elige servicio privado.
- **Criterios de aceptación propuestos:** corpus sintético, ausencia de PII
  original en payload simulado y logs, comportamiento fail-closed probado,
  consistencia de marcadores, evidencia válida y métricas de precisión/recall
  acordadas antes de implementar.
- **Estado en la sección 14:** no implementada en ese momento; requiere
  decisión del usuario sobre alternativa, alcance, política ante duda,
  evidencia con marcadores, versionado/migración y aceptación de política de
  datos. **Actualización:** ver sección 15 (capa determinista implementada en
  Fase 2; capa NER avanzada sigue pendiente).

## 14.3 Staging: preparación y bloqueo actual

- **Project-ref de staging:** no confirmado; los requisitos exigen que sea
  distinto de `rpcivoqkuwwkyfmqprcz`, con URL y credenciales dedicadas.
- **Respaldo:** requisito de snapshot/`pg_dump` con checksum y restauración
  verificada en instancia desechable **antes** de aplicar la migración; todavía
  no verificado porque no hay proyecto staging autorizado.
- **`pg_cron`/`pg_net`/Vault:** se verifican en staging; si faltan, el bloqueo
  de cron se documenta y no se declara validado.
- **Proveedor IA de pruebas:** cuenta separada con límite de gasto, claves
  aisladas y capacidad de simular fallo/fallback/timeout/respuesta inválida.
- **Runbook de 10 pasos:** elaborado con criterios de éxito y reversión para
  verificación de entorno, respaldo, estado de migraciones, migración,
  despliegue de funciones, secretos, JWT/RLS, cron/procesamiento,
  Dashboard/copiloto y regresión de correo/tickets/SLA.
- **Estado de ejecución:** ninguno de los pasos fue ejecutado; no se usaron
  credenciales de producción ni se consultó la API remota de Supabase.

## 14.4 Criterios de aceptación para levantar el bloqueo de staging

1. Confirmar project-ref de staging independiente y URL exclusiva.
2. Disponer de credenciales dedicadas de staging fuera del repositorio.
3. Tomar respaldo de staging y verificar restauración en instancia desechable.
4. Verificar `pg_cron`/`pg_net`/Vault y configurar proveedor IA de pruebas con
   límites.
5. Ejecutar el runbook de staging con autorización explícita y obtener evidencia
   sanitizada de los 10 pasos, sin incidentes altos/críticos abiertos.
6. Decidir y documentar el tratamiento de la propuesta de seudonimización antes
   de autorizar producción.
7. Autorización humana explícita para cualquier paso posterior.

## 14.5 Dictamen tras esta fase

# **APTO CON OBSERVACIONES**

La documentación de preparación de staging y la propuesta de privacidad están
completas, pero **no se ejecutó validación remota ni se implementó la capa de
seudonimización**. El sistema **sigue sin autorización para producción** y el
staging permanece **bloqueado** hasta cumplir los requisitos, ejecutar el
runbook con autorización y resolver la decisión de privacidad.

---

# 15. Fase 2 — Implementación de sanitización fail-closed (local, sin operaciones remotas)

**Fecha:** 2026-12-29
**Rama:** `feature/komanda-intelligence-dashboard`
**Alcance:** implementación de la capa de protección de datos personales antes
de enviar contenido a proveedores IA. **No se ejecutaron comandos remotos**, no
se aplicaron migraciones, no se desplegaron funciones, no se modificaron
secretos/Vault, no se tocó producción ni la rama IMAP y no se hizo merge/PR.

## 15.1 Archivos modificados/creados

- `supabase/functions/_shared/sanitizacion-ia.ts` (nuevo): sanitizador
  compartido, determinista, sin servicios externos, con marcadores
  `[NOMBRE]`, `[CORREO]`, `[TELEFONO]`, `[DIRECCION]`, `[IDENTIFICADOR]` y
  `[DATO_SENSIBLE]`; `sanitizarEstructuraParaIA`; errores técnicos sin
  contenido; sin tabla de correspondencia.
- `supabase/functions/_shared/customer-experience.ts`:
  `prepararAnalisisComunicacion` (sanitiza contenido/categoría, separa prompt
  cliente/agente y falla cerrado); `construirMensajesAnalisis` usa el mismo
  camino; `construirContextoCopilot` sanitiza recursivamente el contexto;
  `construirMensajeUsuarioCopiloto` sanitiza pregunta y contexto;
  `validarAnalisisComunicacion` re-sanitiza campos derivados antes de
  persistir; `sanitizarErrorParaRegistro` ya no puede devolver contenido
  original; `PROMPT_VERSION=1.1`, `SANITIZER_VERSION=1.0`.
- `supabase/functions/process-customer-interaction/index.ts`: la lectura del
  ticket/comentario no envía nada sin pasar por `prepararAnalisisComunicacion`;
  si falla o deja residuo sensible, el trabajo se marca terminal con
  `last_error = excluido_por_privacidad:<codigo>` y **no se llama al
  proveedor**; no se registra contenido en logs.
- `supabase/functions/intelligence-copilot/index.ts`: contexto construido con
  sanitización fail-closed; pregunta/contexto sanitizados antes del payload;
  fallo devuelve 422 sin llamar al proveedor ni registrar la pregunta.
- `supabase/functions/_shared/ai-proveedores.ts`: sin cambios en selección de
  proveedor/modelo/fallback; se sanitizan los detalles de error HTTP/red antes
  de devolverlos como motivo y no se registran payloads ni claves.
- `tests/sanitizacionIA.test.ts` (nuevo) y `tests/customerExperience.test.ts`
  actualizado: pruebas unitarias/de contrato con `fetch` simulado y datos
  sintéticos exclusivamente.
- Documentación actualizada: `privacy-pseudonymization-proposal.md`,
  `security-and-privacy.md`, `testing.md`, `architecture.md`,
  `data-model.md` y este informe.

## 15.2 Puntos de entrada protegidos

| Punto de entrada | Protección implementada |
| --- | --- |
| Comentarios de tickets (públicos e internos) | El trigger encola; el procesador lee el comentario y lo sanitiza antes del prompt; internos/auditor/system siguen excluidos |
| Mensajes recibidos por correo (descripción/comentarios) | El procesador lee la descripción o comentario y aplica la misma sanitización fail-closed |
| Respuestas de agentes | Mismo camino con prompt y validación específicos de `agent`; el análisis es orientativo y no evaluación laboral automática |
| Reprocesamiento/backfill | Cada trabajo vuelve a leer la fuente y sanitizar; no se reutiliza texto original en caché |
| Reintentos de trabajos fallidos | Cada reintento ejecuta la misma preparación sanitizada; los fallos de privacidad son terminales y no reintentan |
| Contexto/pregunta del copiloto | Contexto agregado sanitizado recursivamente y pregunta sanitizada antes de `llamadaChatIA`; el copiloto sigue sin recibir texto libre de clientes |
| Detalles de error del proveedor | Sanitizados en `ai-proveedores.ts` y en `sanitizarErrorParaRegistro`; logs/DB solo con estados técnicos |

## 15.3 Política fail-closed y persistencia

- `sanitizarTextoParaIA` devuelve `{ ok: false, codigo }` ante entrada
  inválida, error interno o residuo sensible detectable; nunca devuelve el
  original.
- Procesador: `ErrorExclusionPrivacidad` se registra como terminal
  (`dead_letter`) con `last_error = excluido_por_privacidad:<codigo>`; se añade
  contador `excluidos_privacidad` en la respuesta técnica. Los triggers de
  captura no dependen de esta capa, por lo que tickets/correo/comentarios/SLA
  no se bloquean.
- Copiloto: fallo de sanitización responde HTTP 422 genérico sin llamar a
  `llamadaChatIA`.
- Salida del modelo: `validarAnalisisComunicacion` re-sanitiza `intent`,
  `topics`, `evidence` y `recommendation`; si falla, rechaza la salida. No se
  persiste el cuerpo sanitizado completo ni mapeos; solo campos derivados
  sanitizados justificados para UI/alertas.
- No se añadieron tablas, columnas ni migraciones en esta fase.

## 15.4 Pruebas ejecutadas y resultados reales

| Prueba | Comando/entorno | Resultado |
| --- | --- | --- |
| Selección unitaria/contrato | `npx vitest run tests/sanitizacionIA.test.ts tests/customerExperience.test.ts supabase/functions/_shared/ai-proveedores.test.ts tests/portal.test.ts tests/jwtRole.test.ts` | **76/76 pasaron** (5 archivos) |
| Suite completa | `npx vitest run` | **591 pasaron / 2 fallos preexistentes** (`tests/ticketEmailTemplates.test.ts`, `tests/transferService.test.ts`) |
| Build | `npm run build` | **exitoso** |
| TypeScript | `npx tsc -p tsconfig.app.json --noEmit` | 0 errores en archivos tocados; 128 errores preexistentes en otros módulos |
| Lint | `npm run lint` | sin errores nuevos en archivos tocados; persisten 2 errores preexistentes en `AuditDashboard.tsx` y warnings preexistentes |
| Deno check | `deno check` sobre sanitizador, `customer-experience`, `ai-proveedores`, procesador y copiloto | **exit 0** |
| Evaluación sintética de sanitización | Corpus local de 59 casos sensibles (79 elementos) y 20 mensajes benignos | **75/79 elementos (94.9%)**, **55/59 casos (93.2%)**, **0/20 falsos positivos** |
| Proveedor simulado | `llamadaChatIA` con `fetch` mock | El cuerpo HTTP no contiene PII original en cliente, agente ni copiloto; errores HTTP sanitizados |
| Fallos del sanitizador | Entrada inválida, `maxChars` inválido, estructura profunda, `ErrorSanitizacionIA` | Bloqueo sin payload; error solo con código técnico |
| Separación cliente/agente | Pruebas de prompt/validación | Roles y campos separados; aviso explícito de análisis orientativo no laboral |
| Compatibilidad | Revisión de diff y pruebas existentes | `classifyWithAI`, prioridad, SLA, correo, cola, reintentos y multi-proveedor no modificados en su lógica operativa |

## 15.5 Falsos positivos/negativos y riesgos residuales

- **Falsos negativos conocidos:** apodos/diminutivos (`Juanito`), nombres
  poco comunes aislados o en minúsculas sin contexto (`Brayan`/`brayan`),
  direcciones sin palabra clave de vía (`Reforma 123, Centro`), teléfonos
  locales de 7–9 dígitos sin separadores, referencias implícitas y datos
  sensibles fuera del alcance de nombres/direcciones. No es anonimización
  completa.
- **Falsos positivos esperables:** identificadores técnicos con formato
  `ID: ...`/`cuenta: ...`, combinaciones de palabras capitalizadas fuera de la
  lista de exclusión y cierres de firma con bloque que parece firma. Se
  documentan en `privacy-pseudonymization-proposal.md`.
- **Riesgo residual de proveedor:** el proveedor externo recibe el texto
  sanitizado; su política de retención/entrenamiento debe aprobarse.
- **Capa NER pendiente:** no implementada; requiere decisión y autorización
  para reducir los falsos negativos anteriores.
- **Pruebas remotas pendientes:** JWT/RLS reales, `verify_jwt` desplegado,
  `pg_cron`/`pg_net`, proveedor real y regresión funcional siguen bloqueadas
  por staging no confirmado.

## 15.6 Dictamen actualizado

# **APTO CON OBSERVACIONES**

La capa de sanitización determinista fail-closed está implementada y cubierta
por pruebas locales con datos sintéticos; el proveedor simulado no recibe el
texto original en los flujos de cliente, agente ni copiloto, y los fallos del
control bloquean el envío sin afectar la operación del ITSM. **No se autoriza
producción**: persisten falsos negativos documentados (no es anonimización
completa), faltan pruebas en staging con JWT/RLS/cron/proveedor reales y se
requiere decisión expresa sobre la política de datos o una capa NER antes de
habilitar proyección productiva.

---

# 16. Fase 2.2 — Corrección de privacidad (local, sin operaciones remotas)

**Fecha:** 2026-12-29
**Rama:** `feature/komanda-intelligence-dashboard`
**Commit base:** `c7ae3b4`
**Carácter:** exclusivamente local; no se ejecutaron `supabase db reset`,
`db push`, migraciones, despliegues, cambios de secretos/Vault ni operaciones
remotas; no se modificó la rama/worktree IMAP ni los servicios IA excluidos
(`ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`,
`classify-ticket`, `receive-ticket-email`, `classifyWithAI`).

## 16.1 Cambios realizados

- `supabase/functions/_shared/sanitizacion-ia.ts` (`SANITIZER_VERSION=2.0`):
  normalización NFKC, eliminación de caracteres invisibles, decodificación de
  entidades HTML; correos ofuscados ampliados; teléfonos locales 7–9 dígitos
  contextuales/aislados sin confundir números de serie; direcciones sin vía;
  RFC con guiones; iniciales; nombres poco comunes/minúsculas/apodos; URLs con
  códigos cortos; fail-closed por sospecha no resuelta. `sanitizarEstructuraParaIA`
  ahora sanitiza claves y valores, rechaza tipos no JSON, ciclos, exceso de
  profundidad/nodos/caracteres y colisiones, con `try/catch` sin contenido en
  errores.
- `supabase/functions/_shared/customer-experience.ts`: helpers de identidad
  lógica y vigencia versionada; `construirMensajeUsuarioCopiloto` fail-closed
  ante excepción.
- `supabase/functions/process-customer-interaction/index.ts`: persiste
  `sanitizer_version`; captura excepciones no controladas antes de
  `conTelemetriaEdge`.
- `supabase/functions/intelligence-copilot/index.ts`: manejo fail-closed de
  `construirMensajeUsuarioCopiloto` y captura de excepciones antes de
  `conTelemetriaEdge`; no se modificó globalmente `telemetria.ts`.
- Migración local **no ejecutada**:
  `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`
  (columnas de versión, restricción única con `sanitizer_version`, registro/
  completado/backfill versionados, identificación de obsoletos y RPC
  `reprocesar_customer_experience` que no reactiva `dead_letter` sin bandera
  explícita).
- Pruebas ampliadas en `tests/sanitizacionIA.test.ts` y
  `tests/customerExperience.test.ts`.
- Documentación actualizada: `privacy-pseudonymization-proposal.md`,
  `security-and-privacy.md`, `testing.md`, `architecture.md`,
  `data-model.md`, `deployment.md`, `staging-deployment-runbook.md` y el
  informe `privacy-security-audit-phase-2-2.md`.

## 16.2 Estado de hallazgos P21

| Hallazgo | Estado Fase 2.2 |
| --- | --- |
| P21-01 rutas alternativas sin sanitizar | Delimitado formalmente: fuera del alcance autorizado; no modificado; documentado como riesgo abierto global |
| P21-02 falsos negativos del sanitizador | Corregido en el corpus auditado; quedan límites residuales documentados (nombres aislados sin contexto, apodos fuera del léxico, etc.) |
| P21-03 versionado e idempotencia | Corregido en código/contrato y migración local preparada (no ejecutada); validación SQL/DB pendiente |
| P21-04 estructuras JSON y excepción del copiloto | Corregido y cubierto con pruebas |
| P21-05 persistencia de información | Revisado; derivados re-sanitizados, cola sin contenido, sin tablas de correspondencia; tablas fuente intactas; riesgos residuales documentados |
| P21-06 logs y telemetría de los dos flujos | Mitigado en los dos flujos autorizados sin modificar `telemetria.ts` global; rutas alternativas fuera de alcance |
| P21-07 cobertura y documentación | Ampliada la matriz de pruebas y la delimitación de alcance |

## 16.3 Validaciones locales y resultados

- Selección Vitest (5 archivos): **99/99 pasaron**.
- Suite completa: **614 pasaron / 2 fallos preexistentes** (616 total:
  `tests/ticketEmailTemplates.test.ts`, `tests/transferService.test.ts`).
- Build: **exitoso**.
- TypeScript: **0 errores en archivos tocados**; persisten 128 preexistentes.
- Lint: **0 errores nuevos en archivos tocados**; persisten 2 preexistentes en
  `AuditDashboard.tsx` y warnings preexistentes.
- Deno check (`--no-lock`) sobre sanitizador, `customer-experience`,
  `ai-proveedores`, procesador y copiloto: **exit 0**.
- Payloads con proveedores simulados (`fetch` mock): sin PII sintética en
  cuerpos HTTP de cliente/agente/reintento/fallback; marcadores presentes;
  errores de sanitización impiden llamadas; salidas derivadas re-sanitizadas.
- Migración local: **no ejecutada** (restricción de fase); no se ejecutó SQL
  local ni remoto.

## 16.4 Dictamen Fase 2.2

# **APTO CON OBSERVACIONES**

Para el perímetro autorizado (dos flujos de inteligencia), las correcciones de
privacidad solicitadas quedan implementadas y verificadas localmente con
pruebas sintéticas. **No es APTO pleno ni autoriza producción/staging** porque:

1. P21-01 sigue abierto para el objetivo global (servicios IA fuera del
   perímetro autorizado, deliberadamente no modificados).
2. La sanitización sigue siendo heurística y no es anonimización completa.
3. La migración local de versionado no se ejecutó ni validó contra base de
   datos; requiere staging con respaldo, credenciales dedicadas y autorización.
4. No se ejecutaron pruebas remotas, JWT/RLS reales, `pg_cron`/`pg_net` ni
   proveedor real.

No se autoriza ninguna operación remota ni producción; se espera autorización
explícita para la siguiente fase.
