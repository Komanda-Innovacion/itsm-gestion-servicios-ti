# Modelo de datos — Customer Experience Intelligence

Migraciones:

- `supabase/migrations/20261229180000_customer_experience_intelligence.sql` (base)
- `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`
  (Fase 2.2; incluida en el commit consolidado `d90f011`, **no ejecutada**;
  pendiente de aplicación controlada en staging)

## Criterios de diseño

- El contenido original permanece en `tickets.description` / `ticket_comments.comment`.
  Las tablas nuevas guardan referencia + hash, no copias de correos, HTML ni
  adjuntos.
- No se usa `organization_id` porque el esquema real es de una sola
  organización; el aislamiento se aplica con las funciones RLS existentes.
- Todos los campos de calidad usan escala explícita **0–100**; la confianza usa
  **0–1**. Los campos que no aplican a un rol son `null` (nunca 0).
- La IA no modifica tickets ni ejecuta acciones; solo crea análisis y alertas.

## `customer_interactions`

Interacción normalizada.

| Columna | Tipo | Notas |
| --- | --- | --- |
| `id` | uuid PK | `gen_random_uuid()` |
| `ticket_id` | uuid FK tickets | `ON DELETE CASCADE` |
| `channel` | text | `email`, `ticket_comment`, `phone` |
| `source_type` | text | `ticket_description`, `ticket_comment`, `phone_call` |
| `source_id` | uuid | id del comentario o del ticket (descripción) |
| `source_message_id` | text | `email_id` de Resend o `source_ref` de IMAP |
| `speaker_role` | text | `customer`, `agent`, `system`, `internal`, `unknown` |
| `author_user_id` | uuid FK profiles | autor cuando existe |
| `occurred_at` | timestamptz | fecha del mensaje/ticket |
| `content_hash` | text | SHA-256 del texto normalizado |
| `content_length` | integer | longitud normalizada (minimización/monitoreo) |
| `processing_status` | text | `pending`, `processing`, `completed`, `skipped`, `error`, `dead_letter` |
| `last_error` | text | error sanitizado, sin contenido sensible |
| `created_at`, `updated_at` | timestamptz | auditoría |

Restricción única: `(source_type, source_id)`. Índices por ticket/fecha,
rol/estado y fecha.

## `customer_sentiment_analyses`

Resultado versionado del análisis.

| Columna | Tipo | Notas |
| --- | --- | --- |
| `id` | uuid PK | |
| `interaction_id` | uuid FK | `ON DELETE CASCADE` |
| `ticket_id` | uuid FK | desnormalizado para consultas |
| `speaker_role` | text | `customer` o `agent` |
| `sentiment` | text | `positive`, `neutral`, `negative`, `mixed`, `undetermined` |
| `sentiment_score` | numeric(5,2) | 0–100 (`null` si no hay sustento) |
| `frustration_level` | text | `low`, `medium`, `high`, `critical`, `unknown`; `null` para agente |
| `urgency_level` | text | idem; `null` para agente |
| `experience_risk` | text | `low`, `medium`, `high`, `critical`, `unknown` |
| `intent` | text | intención comunicativa breve |
| `customer_effort` | text | solo cliente |
| `clarity_score` | numeric(5,2) | 0–100 solo agente |
| `empathy_score` | numeric(5,2) | 0–100 solo agente |
| `professionalism_score` | numeric(5,2) | 0–100 solo agente |
| `resolution_orientation_score` | numeric(5,2) | 0–100 solo agente |
| `next_steps_clarity_score` | numeric(5,2) | 0–100 solo agente |
| `follow_up_commitment` | boolean | solo agente |
| `solution_perception` | text | `confirmed`, `partial`, `not_confirmed`, `insufficient_evidence`; solo cliente |
| `topics` | text[] | temas principales (máx. 8) |
| `evidence` | jsonb | arreglo `{excerpt, category, explanation}` verificado contra el contenido |
| `recommendation` | text | sugerencia para revisión humana |
| `confidence` | numeric(4,3) | 0–1 |
| `insufficient_evidence` | boolean | fuerza `undetermined`/`unknown` |
| `provider`, `model` | text | proveedor/modelo usados |
| `prompt_version`, `schema_version`, `sanitizer_version` | text | versionado conjunto del análisis (`1.1`, `1.0`, `2.0`; Fases 2.2/2.4); `sanitizer_version` se agrega en la migración incluida en `d90f011` y pendiente de aplicar en staging. Histórico y payloads sin `sanitizer_version` quedan como legacy `'1.0'` (nunca `'2.0'`) |
| `content_hash` | text | hash analizado |
| `tokens_prompt`, `tokens_completion`, `tokens_total`, `latency_ms` | integer | telemetría de uso |
| `analyzed_at`, `created_at`, `updated_at` | timestamptz | |

Restricciones:
- Única por `(interaction_id, content_hash, prompt_version, schema_version,
  sanitizer_version)` (Fases 2.2/2.4): reintentos = UPSERT; cambio de prompt,
  esquema o sanitizador conserva histórico y exige nuevo análisis.
- `sanitizer_version` tiene `DEFAULT '1.0'` para registros históricos. Si el
  payload no declara la versión (Edge Function anterior a Fase 2.2), se
  registra `'1.0'` legacy; no se certifica `'2.0'` sin declaración explícita del
  procesador (H-23-01).
- Un análisis solo se considera vigente si coincide con las versiones
  actuales (`claveLogicaAnalisis`/`esAnalisisVigente` en
  `_shared/customer-experience.ts`).
- CHECK de rangos y de coherencia de rol (atributos de agente solo para
  `agent`; atributos de cliente solo para `customer`).

## `customer_interaction_jobs`

Cola durable (outbox) procesada por `process-customer-interaction`.

| Columna | Notas |
| --- | --- |
| `id` uuid PK | |
| `interaction_id` uuid FK | `ON DELETE CASCADE` |
| `content_hash` text | versión del contenido a analizar |
| `prompt_version`, `schema_version`, `sanitizer_version` text | versiones objetivo del trabajo (Fase 2.2; migración incluida en `d90f011`, pendiente de aplicar en staging) |
| `status` | `pending`, `processing`, `completed`, `error`, `dead_letter` |
| `attempts` / `max_attempts` | reintentos limitados (4 por defecto) |
| `available_at` | backoff / disponibilidad |
| `locked_at`, `locked_by` | claim atómico con `FOR UPDATE SKIP LOCKED` |
| `last_error`, `completed_at`, `created_at`, `updated_at` | |

Única por `(interaction_id, content_hash)`.

## `customer_experience_alerts`

Alertas derivadas de análisis, sujetas a revisión humana.

Campos: `id`, `ticket_id`, `interaction_id`, `analysis_id`, `alert_type`,
`severity`, `title`, `description`, `evidence` (jsonb), `recommendation`,
`status` (`new`, `acknowledged`, `in_progress`, `resolved`, `dismissed`),
`assigned_to`, `acknowledged_by`, `acknowledged_at`, `resolved_at`,
`dedupe_key` único, `created_at`, `updated_at`.

`alert_type`: `high_frustration`, `negative_sentiment`,
`experience_deterioration`, `communication_gap`, `unanswered_customer`,
`closed_without_confirmation`, `recurring_dissatisfaction`, `experience_risk`.

**Ciclo de vida al reprocesar (Fase 2.4, H-23-05):** existe como máximo una
alerta activa (`new`/`acknowledged`/`in_progress`) por interacción + tipo. Al
guardar un análisis de nueva versión, la alerta activa se actualiza en sitio
(`analysis_id`, `severity`, `title`, `description`, `evidence`,
`recommendation`) y se inserta un evento `updated` en
`customer_experience_alert_events` con `analysis_id`/versiones anterior y nueva.
Si el análisis vigente ya no justifica un tipo de alerta activa, esta pasa a
`resolved` con `resolved_at` y evento de auditoría
(`motivo = alerta_obsoleta_por_reprocesamiento`). Las alertas históricas
cerradas no se borran ni se reabren: si una versión nueva vuelve a justificar
el tipo, se crea una alerta activa con `dedupe_key` versionada por
`analysis_id`; si la alerta cerrada ya refleja el mismo análisis, no se duplica.
No se pierden eventos ni se conserva evidencia obsoleta en una alerta activa.

## `customer_experience_alert_events`

Bitácora de auditoría funcional de alertas (creación, cambio de estado,
asignación): `id`, `alert_id`, `actor_id`, `action`, `from_status`,
`to_status`, `note`, `metadata`, `created_at`. La escribe un trigger
`SECURITY DEFINER` a partir de `auth.uid()`.

## Vistas y RPCs de métricas

- `v_customer_experience_interactions` (`security_invoker = true`): vista de
  lectura que une interacción, último análisis del `content_hash` vigente,
  ticket, cliente, contacto, sucursal, categoría y agente. Respeta RLS.
- `customer_experience_base(...)`: filtro reutilizable por fechas, cliente,
  sucursal, canal y agente asignado.
- `customer_experience_overview(...)`: resumen JSON ejecutivo (cobertura,
  distribución, frustración, calidad comunicativa, riesgos, evolución,
  alertas y correlaciones descriptivas SLA/resolución).
- `customer_experience_trends(...)`: serie diaria UTC.
- `customer_experience_risk_tickets(...)`: tickets en riesgo con motivos
  explícitos, evolución, sin respuesta, brecha comunicativa y evidencia.
- `customer_experience_alerts_feed(...)`: feed de alertas con filtros
  consistentes (fecha, cliente, sucursal, canal, sentimiento, riesgo, agente).
- `customer_experience_ticket_timeline(ticket_id)`: timeline del ticket (solo
  staff; incluye evidencia).
- `encolar_interacciones_historicas(p_limite, p_ultimos_dias)`: backfill manual
  solo `admin`/`owner`; no se ejecuta automáticamente. En Fase 2.2 reencola
  también interacciones existentes sin análisis vigente para la versión actual,
  sin reactivar `dead_letter`.
- `customer_experience_analyses_obsoletas(p_limite)`: (Fases 2.2/2.4, local)
  identifica análisis cuyo último resultado no coincide con las versiones
  actuales (comparación `IS DISTINCT FROM`, incluye legacy `'1.0'`/sin versión
  acreditable); solo admin/owner o `service_role`; no expone contenido original.
- `reprocesar_customer_experience(p_limite, p_solo_obsoletos,
  p_incluir_dead_letter)`: (Fases 2.2/2.4, local) reprocesamiento histórico
  controlado solo admin/owner o `service_role`. Por defecto no reactiva
  `dead_letter`; requiere `p_incluir_dead_letter = true` explícito. No borra
  análisis previos. Bloquea primero el trabajo con `FOR UPDATE SKIP LOCKED`
  (mismo orden que `completar`/`fallar`), omite trabajos/interacciones
  `processing`, conserva `attempts` de trabajos `pending` y solo lo reinicia al
  reencolar trabajos cerrados (`completed`/`error`/`dead_letter`) con bloqueo;
  devuelve `omitidos_ocupados`. Dos reprocesos simultáneos se excluyen sin
  duplicar trabajo (H-23-06).
- `completar_customer_interaction_job(...)` devuelve además `alerts_updated` y
  `alerts_obsolete`; mantiene `alerts_inserted` y `sanitizer_version`.
- `customer_experience_processing_versions()`: función interna (revocada de
  PUBLIC/anon/authenticated) que devuelve las versiones objetivo configuradas
  en `knowledge_config`.

## Funciones de cola

- `configurar_procesamiento_experiencia(p_habilitado)` (solo admin/owner;
  actualiza `ia_experiencia_habilitado` y programa/desprograma el cron).
- `reclamar_customer_interaction_job(p_worker_id)` (solo `service_role`).
- `fallar_customer_interaction_job(p_job_id, p_error, p_terminal)`.
- `liberar_customer_interaction_job(p_job_id, p_delay_seconds)`.
- `completar_customer_interaction_job(p_job_id, p_analysis, p_alerts)`:
  transacción única análisis + alertas + estados; fallback de
  `sanitizer_version` ausente a `'1.0'` legacy y ciclo de vida de alertas
  descrito arriba.

## Retención y minimización

- No se almacenan cuerpos completos ni adjuntos/grabaciones.
- `evidence` contiene extractos breves (máx. 5 por análisis, 400 caracteres por
  extracto) tomados del texto ya sanitizado y re-sanitizados antes de persistir;
  pueden incluir marcadores como `[NOMBRE]` o `[CORREO]`.
- `topics`, `evidence`, `recommendation` e `intent` se re-sanitizan antes de
  guardarse; no se almacena el cuerpo original ni tablas de correspondencia.
- `last_error` se redacta, sanitiza y trunca a 500/400 caracteres; las
  exclusiones de privacidad guardan solo `excluido_por_privacidad:<codigo>`.
- Las tablas fuente `tickets.description` y `ticket_comments.comment` conservan
  el texto original por diseño; Fase 2.2 no modifica ni elimina datos
  históricos. No existen tablas de correspondencia de marcadores.
- Las versiones de procesamiento (`prompt_version`, `schema_version`,
  `sanitizer_version`) se guardan para trazabilidad e idempotencia; no
  contienen datos personales.
- Las políticas de retención configurables quedan como tarea operativa
  documentada en `security-and-privacy.md`; la estructura permite purgar
  interacciones/análisis por fecha sin afectar tickets.
