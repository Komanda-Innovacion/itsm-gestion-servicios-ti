# Modelo de datos — Customer Experience Intelligence

Migraciones:

- `supabase/migrations/20261229180000_customer_experience_intelligence.sql` (base)
- `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`
  (Fase 2.2; **archivo local no ejecutado**, pendiente de aplicación controlada
  en staging)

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
| `prompt_version`, `schema_version`, `sanitizer_version` | text | versionado conjunto del análisis (`1.1`, `1.0`, `2.0` en Fase 2.2); `sanitizer_version` se agrega en la migración local pendiente |
| `content_hash` | text | hash analizado |
| `tokens_prompt`, `tokens_completion`, `tokens_total`, `latency_ms` | integer | telemetría de uso |
| `analyzed_at`, `created_at`, `updated_at` | timestamptz | |

Restricciones:
- Única por `(interaction_id, content_hash, prompt_version, schema_version,
  sanitizer_version)` (Fase 2.2): reintentos = UPSERT; cambio de prompt,
  esquema o sanitizador conserva histórico y exige nuevo análisis.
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
| `prompt_version`, `schema_version`, `sanitizer_version` text | versiones objetivo del trabajo (Fase 2.2; migración local pendiente) |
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
- `customer_experience_analyses_obsoletas(p_limite)`: (Fase 2.2, local)
  identifica análisis cuyo último resultado no coincide con las versiones
  actuales; solo admin/owner o `service_role`; no expone contenido original.
- `reprocesar_customer_experience(p_limite, p_solo_obsoletos,
  p_incluir_dead_letter)`: (Fase 2.2, local) reprocesamiento histórico
  controlado solo admin/owner o `service_role`. Por defecto no reactiva
  `dead_letter`; requiere `p_incluir_dead_letter = true` explícito. No borra
  análisis previos.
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
  transacción única análisis + alertas + estados.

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
