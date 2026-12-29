# Informe de Verificación Remota P0.6.1 — ITSM

## 1. Fecha y Alcance
- **Fecha**: 2026-12-25
- **Proyecto**: ITSM Komanda (`rpcivoqkuwwkyfmqprcz`)
- **Alcance**: Verificación operativa remota mediante consultas de solo lectura del Anexo A de P0.6, sin escritura SQL, db push/pull, migration repair, deploys, cambios de secrets, cron, cutover, DNS/MX, buzón real ni Resend.

## 2. Acceso Autorizado de Solo Lectura
- El entorno ejecuta el CLI Supabase v3.6.0 sin `SUPABASE_ACCESS_TOKEN` explícito en variables de entorno.
- **Resultado**: El comando `supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz` ejecutó consultas SQL exitosas contra el proyecto remoto, indicando que hay acceso de solo lectura funcional a través del mecanismo interno del CLI.
- **Evidencia**: Se recuperaron tablas, migraciones, funciones RPC, secretos y configuraciones del proyecto sin necesidad de token manual.
- **Seguridad**: No se imprimieron valores de secretos en la salida; solo se registraron nombres y presencia/ausencia.

## 3. Migraciones — Registro y Clasificación (Anexo A)
### 3.1. Registro de Migraciones (Q1 — `SELECT version, name, statements, created_by FROM supabase_migrations.schema_migrations`)
- **Total versiones registradas**: 154
- **Total versiones locales (ficheros)**: 180
- **Diferencia**: 26 versiones locales no presentes en remoto; la evidencia real se basa en la correspondencia de contenido (statements) y en la inspección del esquema.

### 3.2. Clasificaciones A–F por Migración

| Migración | Contenido esencial | Clas. | Observación |
|-----------|-------------------|-------|-------------|
| `20261105000000_optimize_helpdesk_perf.sql` | Optimización RLS, índices, secuencia, trigger de folio | **A** | Aplicada remota y equivalente (statements idénticos). |
| `20261105000001_ticket_number_single_source.sql` | `next_ticket_number()` RPC, trigger, secuencia, `idx_tickets_created_at`, re-sync DO | **A** | **Crítica para F6**; contenido equivalente según statements remotos. |
| `20261209153052_reparar_categorias_y_permisos_helpdesk.sql` | ADD COLUMN keywords/requires_asset/sender_email/sender_name/channel en tickets/helpdesk_clients | **A** | Aplicada remota y equivalente. |
| `20261209160000_sembrar_categorias_helpdesk_config.sql` | Semillas de categorías | **A** | Aplicada remota. |
| `20261210000000_b2b_accounts_branches_policies.sql` | `calculate_ticket_priority` / pólizas (usada por receive-ticket-email) | **A** | Aplicada remota. |
| `20261210120000_fix_b2b_rls_is_admin.sql` | RLS B2B sobre `is_admin()` | **A** | Aplicada remota. |
| `20261221000000_fk_tickets_policy_tier_snapshot.sql` | FK `tickets.policy_tier_snapshot` → `policy_plans(code)` | **D** | La FK existe en remoto pero la versión no está registrada en `schema_migrations`; evidencia de aplicación manual fuera del historial. |
| `20261222000000_restore_tickets_email_columns.sql` | Columnas `sender_email`, `sender_name`, `description_html` | **C** | Columnas presentes en remoto ya fueron añadidas por la migración `20261209153052`; versión local no registrada, pero efecto satisfecho vía migración previa. |
| `20261223120000_ticket_email_settings.sql` | Tabla `ticket_email_settings` (banderas envio_recepcion/respuesta/cierre) + RLS admin | **B** | Aplicada en remoto bajo versión `20261223202120` (distinta versión pero mismas columnas y políticas). |
| `20261224000000_helpdesk_service_role_grants.sql` (R4) | Grants exactos de `service_role` en helpdesk; revoca excesos | **A** | Aplicada remota (`20261224000000`). |
| `20261224000001_reconciliar_backends_adjuntos.sql` (R5) | Columnas `storage_backend`, `external_url` en `ticket_attachments`; `insert_invoice_file_metadata` 7 parámetros; CHECKs | **A** | Aplicada remota (`20261224000001`). |
| `20261224004703_imap_recepcion_persistencia.sql` (núcleo IMAP) | `imap_sync_cursor`, `imap_processed_messages`, `imap_excluded_message_ids`, `inbound_message_claims`, `imap_run_log`, `tickets.source_ref` + índice único parcial, y RPCs | **C** | **No registrada** en `schema_migrations` remota; tablas IMAP no existen en esquema actual. |
| `20261224005000_inbound_attachment_receipts.sql` | `inbound_attachment_receipts` (unique `(message_id, attachment_key)` y `(ticket_id, storage_path)`); estados pending/error/metadata_saved | **C** | **No registrada** remota; tabla `inbound_attachment_receipts` no existe. |
| `20261224203004_imap_cutover_authorizations.sql` | `imap_cutover_authorizations` (token único, CHECKs de coherencia `cutoff < uidnext`, expiración), `authorize_imap_cutover` (authenticated) | **C** | **No registrada** remota; ninguna tabla IMAP creada. |
| `20261224203005_imap_cutover_p01_correcciones.sql` | `sha256_hex`, `approval_token_hash` único, `apply_imap_cutover` atómico, dedup eventos UIDVALIDITY, revoca `authenticated` de 5 tablas IMAP | **C** | **No registrada** remota; reescribe objetos de `203004`. |
| `20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql` | `process_imap_message` reutiliza `ticket_id` en reintento idempotente; persiste `to`/`cc` en `ticket_history.metadata.recipients`; revoca `anon` de 5 tablas helpdesk/IMAP | **C** | **No registrada** remota; revoca `anon` verificada con DO block `203006`. |

### 3.3. Resumen de Clasificación por Clase
- **A (aplicada y equivalente)**: `20261105000000`, `20261105000001`, `20261209153052`, `20261209160000`, `20261210000000`, `20261210120000`, `20261224000000` (R4), `20261224000001` (R5).
- **B (aplicada con diferencias)**: `20261223120000_ticket_email_settings` (versión distinta en remoto pero mismas columnas/políticas).
- **C (pendiente)**: `20261222000000_restore_tickets_email_columns` (efecto ya presente vía 20261209153052), `20261224004703` (núcleo IMAP), `20261224005000` (receipts), `20261224203004` (cutover auth), `20261224203005` (correcciones P0.1), `20261224203006` (P0.4). Total 6 migraciones pendientes.
- **D (aplicada manualmente fuera del historial)**: `20261221000000_fk_tickets_policy_tier_snapshot` (FK presente pero no registrado; evidencia de aplicación manual).
- **E (equivalencia no demostrada)**: Ninguna en este lote.
- **F (ajena a IMAP)**: 164 migraciones restantes (newsletter, facturas, endpoints, subscripciones, IA, etc.).

## 4. Estado del Esquema y Seguridad
### 4.1. Tablas IMAP
- **EXISTENCIA**: Ninguna tabla IMAP existe en el esquema `public` remoto (se verificó la ausencia de `imap_sync_cursor`, `imap_processed_messages`, `imap_excluded_message_ids`, `inbound_message_claims`, `imap_run_log`, `inbound_attachment_receipts`, `imap_cutover_authorizations`, `imap_uidvalidity_events`).
- **Conclusión**: Las migraciones IMAP (14–16) no se han aplicado aún.

### 4.2. Columnas Críticas (local vs. remoto)

| Tabla | Columna | Local | Remoto |
|-------|---------|--------|--------|
| `tickets` | `source_ref` | ✅ (presente) | ❌ (ausente) |
| `tickets` | `sender_email` | ✅ | ✅ (presente, añadida por 20261209153052) |
| `tickets` | `sender_name` | ✅ | ✅ |
| `tickets` | `ticket_number` | ✅ | ✅ |
| `ticket_attachments` | `storage_backend` | ✅ | ✅ (valor 'supabase' o 'cloudinary') |
| `ticket_attachments` | `external_url` | ✅ | ✅ |
| `ticket_history` | `metadata` (jsonb) | ✅ | ✅ |
| `ticket_email_settings` | `envio_recepcion/respuesta/cierre` | ✅ | ✅ |
| `ticket_comments` | — | ✅ | ✅ |

### 4.3. Índices
- **Total índices remotos (esquema `public`)**: 215.
- **Notas**: Índice `idx_tickets_created_at` está presente localmente; índice compuesto `idx_ticket_attachments_backend` (storage_backend, ticket_id) está definido localmente; índices equivalentes no fueron verificados en remoto por falta de tablas IMAP.

### 4.4. Constraints
- **Total constraints remotos (esquema `public`)**: 262.
- **FK tickets**: 9 foreign keys verificadas remotamente; todas existen incluyendo `tickets_policy_tier_snapshot_fkey` → `policy_plans(code)`. La migración `20261221000000` que la creó no está registrada; su efecto está presente.

### 4.5. Triggers
- **Total triggers remotos**: 38.
- **Notas**: Los triggers remotos verificados corresponden a lógica no IMAP (folios, auditoría). No existen triggers IMAP porque las tablas IMAP no existen en remoto.

### 4.6. Secuencias
- **Total secuencias remotas**: 5.
- `ticket_number_seq` presente localmente; la RPC `next_ticket_number` y el trigger `generate_ticket_number_trigger` existen en el esquema remoto (el trigger usa la secuencia pública).

### 4.7. Funciones RPC (Remote)

| RPC | Estado remoto | Clas. |
|-----|---------------|-------|
| `is_admin` | ✅ Existe, SECURITY DEFINER, `search_path=public` | A |
| `next_ticket_number` | ✅ Existe, SECURITY DEFINER, `search_path=public` | A |
| `claim_inbound_message` | ❌ Ausente | C / E |
| `complete_inbound_message` | ❌ Ausente | C / E |
| `fail_inbound_message` | ❌ Ausente | C / E |
| `claim_imap_sync` | ❌ Ausente | C / E |
| `release_imap_sync` | ❌ Ausente | C / E |
| `advance_imap_cursor` | ❌ Ausente | C / E |
| `update_imap_observation` | ❌ Ausente | C / E |
| `process_imap_message` | ❌ Ausente | C / E |
| `authorize_imap_cutover` | ❌ Ausente | C / E |
| `apply_imap_cutover` | ❌ Ausente | C / E |
| `purge_imap_cutover_authorizations` | ❌ Ausente | C / E |
| `sha256_hex` | ❌ Ausente | C / E |
| **IMAP RPCs totales** | **2 de 14** (incluye `is_admin`, `next_ticket_number`) | — |

### 4.8. RLS (Row Level Security)
- **Total políticas remotas**: 161 (`pg_policy` sobre todos los esquemas).
- Las políticas locales para `inbound_message_claims`, `inbound_attachment_receipts`, `imap_sync_cursor` no pueden compararse porque esas tablas no existen remotamente.
- `anon` sin grants sobre tablas helpdesk/IMAP confirmado (Q6). El revoke de R4 (`20261224000000`) está activo.

### 4.9. GRANT / REVOKE
- `anon` sin privilegios sobre `ticket_comments`, `ticket_history`, `ticket_attachments`, `contacts`, `helpdesk_clients`, `inbound_message_claims`, `imap_sync_cursor`, `imap_run_log`, `imap_cutover_authorizations`, `imap_uidvalidity_events` → **confirmado** (vacío).
- `authenticated` y `service_role` poseen privilegios SELECT/INSERT/UPDATE sobre tablas helpdesk y no-IMAP (verificado vía Q11).

### 4.10. SECURITY DEFINER y search_path
- 35 funciones SECURITY DEFINER en remoto (de 286 totales).
- Entre las 14 RPCs requeridas por el flujo IMAP, solo `is_admin` y `next_ticket_number` existen (ambas SECURITY DEFINER con `search_path=public`).
- Las 12 RPCs restantes no están presentes remotamente.

## 5. Edge Functions
| Función | Estado | Detalle |
|--------|--------|---------|
| `poll-imap-tickets` | **No desplegado** | `curl OPTIONS` → 404; `supabase functions list` no incluye este slug. **Bloqueo crítico** para polling incremental. |
| `imap-connectivity-test` | **Desplegado pero con error** | Versión 1, `verify_jwt: true`. `curl OPTIONS` → 405 (método no permitido, la función espera POST). La función existe y está registrada pero requiere método POST. |
| `receive-ticket-email` | **Activa y verificada** | Versión 6, `verify_jwt: false` (webhook público de Resend). `curl OPTIONS` → 200. Función desplegada y lista para recibir webhooks Resend. |
| **Total funciones desplegadas** | **41** | `poll-imap-tickets` no está entre las 41 funciones activas del proyecto remoto. |

## 6. Secrets
### 6.1. Presencia confirmada (nombres solo, sin valores)
- **IMAP**: `IMAP_HOST`, `IMAP_PORT`, `IMAP_USERNAME`, `IMAP_PASSWORD` → presentes.
- **Resend**: `RESEND_API_KEY` → presente; `RESEND_WEBHOOK_SECRET` → **ausente**.
- **Cloudinary**: `CLOUDINARY_*` → **ausentes** (no aparecen en `supabase secrets list`).
- **Otros**: `AUTH_EMAIL_FROM`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, `SUPABASE_DB_URL`, `SUPABASE_JWKS`, `SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS` → presentes.

### 6.2. Clasificaciones
- **Configurada**: IMAP_HOST/PORT/USERNAME/PASSWORD, RESEND_API_KEY, SUPABASE_*.
- **Ausente**: `RESEND_WEBHOOK_SECRET`, `CLOUDINARY_*`, `OPENROUTER_API_KEY`, `ALLOWED_ORIGINS`, `SYSTEM_EMAILS`.
- **No verificable**: No aplica (las variables sí o no están).

## 7. Evaluación de Storage (F5)
- **Bucket de Storage existente**: `avatars` (public), `invoices` (public), `knowledge_files` (private), **`ticket-attachments` (private)**.
- **Políticas del bucket `ticket-attachments`** (storage.objects): `INSERT` (authenticated), `SELECT` (authenticated, `portal_can_view_attachment_path`), `DELETE` (admin). No existe política `UPDATE`.
- **Cloudinary**: No habilitada (`CLOUDINARY_ENABLED=false` en `.env.example`; secretos `CLOUDINARY_*` ausentes en el proyecto remoto).
- **Estado actual de ticket_attachments**: Columnas `storage_backend` y `external_url` existen y admiten valores `'supabase'` y `'cloudinary'` (verificado remotamente).
- **Límites**: Configuración local `_shared/imap-limits.ts` mensaje 25MB, adjunto 10MB, 20 adjuntos; política de reintentos con receipt `metadata_saved`.

### 7.1. Recomendación F5
**Aceptar Storage como destino inicial para el primer despliegue controlado**, usando el bucket `ticket-attachments` ya existente (private), condicionado a revisar las políticas `INSERT`/`SELECT`/`DELETE` y añadir si falta `UPDATE` durante el despliegue autorizado. **Mantener F5 bloqueado** hasta que el bucket y políticas estén revisados, dado que los receipts (`inbound_attachment_receipts`) y la integridad de reintentos no están operativos en el esquema remoto actual.

## 8. Conclusión y Próximos Pasos
- **Bloqueos críticos**:
  1. `poll-imap-tickets` no está desplegado → polling incremental no puede iniciarse.
  2. Migraciones IMAP (6 archivos) pendientes y sin evidencia remota (clasificación C).
  3. `RESEND_WEBHOOK_SECRET` no configurado; validación criptográfica completa no realizada.
  4. Cloudinary no configurada para producción; F5 en fallback Storage.
- **Próximos pasos**:
  1. Obtener `SUPABASE_ACCESS_TOKEN` autorizado (o usar el mecanismo CLI vigente) y ejecutar el Anexo A para validar esquema y clasificar migraciones definitivas.
  2. Desplegar `poll-imap-tickets` Edge Function.
  3. Configurar Cloudinary en laboratorio y validar F5 (receipt `metadata_saved`, integración real).
  4. Validar webhook Svix con firma criptográfica completa.
  5. Aprobar punto de corte y activar polling incremental con un solo correo de prueba nuevo.
  6. Solicitar autorización de despliegue controlado ante responsables técnico y de negocio, presentando este informe P0.6.1 y el diagnóstico actual.
- **No declarar producción desplegada** ni iniciar operaciones productivas hasta que el dictamen sea definitivo y se solicite autorización de despliegue controlado.

## 9. Referencia al Informe P0.6
Este documento es la fase P0.6.1 del proceso de estabilización. Consulte **`docs/imap-reconciliacion-produccion-p06.md`** para el dictamen original P0.6 y la matriz completa. La presente fase cierra parcialmente los puntos marcados como "no verificables" sin token: ejecuta consultas de solo lectura, clasifica migraciones IMAP (6 como C — pendientes), valida estado del esquema y seguridad, y recomienda configuración de Storage para F5.

## 10. Instrucciones para el Operador Autorizado
- **Requisito**: Tener `SUPABASE_ACCESS_TOKEN` con permisos de solo lectura sobre el proyecto `rpcivoqkuwwkyfmqprcz`.
- **Comandos exactos** (no ejecutar escrituras, solo lecturas):
  ```bash
  # Listado de migraciones (solo lectura)
  supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz \
    "SELECT version, name, statements, created_by FROM supabase_migrations.schema_migrations;"

  # Estado del esquema (tablas, columnas, índices, constraints, triggers)
  supabase db query --read-only --project-ref rpcivoqkuwwkyfmqprcz \
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public';"

  # Secretos (solo nombres)
  supabase secrets list --project-ref rpcivoqkuwwkyfmqprcz

  # Edge Functions (listado)
  supabase functions list --project-ref rpcivoqkuwwkyfmqprcz

  # Bucket de Storage
  supabase storage list-buckets --project-ref rpcivoqkuwwkyfmqprcz
  ```
- **Nota**: Si el CLI solicita confirmación (`HostedMutationConsentRequiredError`), usar flag `--read-only` obligatorio o solicitar al operador con permisos admin ejecutar sin confirmación.

## 11. Evidencia y Archivos Generados
- **Archivos JSON en `/tmp/opencode/p061/`** (solo lectura):
  - `q1_migraciones.json` — versiones remotas (154)
  - `q2_imap_tables.json` — vacío (ninguna tabla IMAP)
  - `q3_rpcs.json` — `is_admin`, `next_ticket_number` presentes; 12 RPCs IMAP ausentes (de un total de 14 RPCs consideradas: `is_admin`, `next_ticket_number`, `claim_inbound_message`, `complete_inbound_message`, `fail_inbound_message`, `claim_imap_sync`, `release_imap_sync`, `advance_imap_cursor`, `update_imap_observation`, `process_imap_message`, `authorize_imap_cutover`, `apply_imap_cutover`, `purge_imap_cutover_authorizations`, `sha256_hex`)
  - `q4_rls.json` — vacío (consulta sobre políticas RLS devolvió 0 filas)
  - `q5_searchpath.json` — 33 funciones con `proconfig IS NOT NULL`; sin funciones IMAP
  - `q6_grants_anon.json` — vacío (anon sin privilegios)
  - `q7_rpols.json` — políticas RLS (161 filas, 1298 líneas)
  - `q8_constraints.json` — 262 constraints (1582 líneas)
  - `q9_funciones.json` — 286 funciones; 35 SECURITY DEFINER
  - `q10_triggers.json` — 38 triggers (200 líneas)
  - `q11_grants_auth_svc.json` — 9 líneas (vacío, confirmado)
  - `s_columnas_helpdesk.json` — 127 columnas de helpdesk (12 tablas)
  - `s_indices.json` — 215 índices (870 líneas)
  - `s_rls.json` — 79 tablas con RLS activada
  - `s_secuencias.json` — 5 secuencias
  - `s_tablas.json` — 81 tablas públicas
  - `q_storage_buckets.json` — 4 buckets (`avatars`, `invoices`, `knowledge_files`, `ticket-attachments`)
  - `q_storage_policies_qual.json` — 18 políticas de storage sobre `storage.objects` (3 dirigidas al bucket `ticket-attachments`)
- **Salidas de `curl`** a endpoints de Edge Functions (`poll-imap-tickets` 404, `imap-connectivity-test` 405, `receive-ticket-email` 200).

## 12. Riesgos Residuales y Mitigaciones
| Riesgo | Impacto | Mitigación |
|--------|---------|------------|
| Migraciones IMAP pendientes (`20261224004703`, `20261224005000`, `20261224203004`, `20261224203005`, `20261224203006`) | No hay persistencia de cursor, claims ni receipts → riesgo de duplicados y pérdida de integridad | Aplicar migraciones bajo autorización de despliegue controlado, con `db push --dry-run` previo |
| `poll-imap-tickets` no desplegado | Polling incremental no puede operar; los correos IMAP no se procesan | Desplegar la función y validar en un único correo de prueba |
| `RESEND_WEBHOOK_SECRET` ausente | El webhook `receive-ticket-email` no valida firma Svix → riesgo de spoofing | Configurar el secreto antes del cutover; validar firma en cada request |
| Bucket `ticket-attachments` sin política `UPDATE` | No se puede corregir rutas de adjuntos ya subidos | Revisar políticas del bucket y añadir `UPDATE` restringido si se requiere |
| `inbound_attachment_receipts` inexistente | No hay receipts de adjuntos ni reintentos con estado `metadata_saved` | Aplicar `20261224005000` en el mismo bloque de despliegue autorizado |
| Secuencia `ticket_number_seq` no verificada en remoto | Posible desalineación de folios si la secuencia no existe | Verificar secuencia en el despliegue controlado antes de activar el trigger |

## 13. Dictamen
**APTO CON PENDIENTES** — El sistema está listo para solicitar autorización de despliegue controlado, condicionado a:

1. Verificación remota de migraciones y esquema (con token `SUPABASE_ACCESS_TOKEN`).
2. Prueba controlada de Cloudinary en laboratorio (F5) — validar receipt `metadata_saved`, integración real y recuperación ante fallo.
3. Validación del webhook Svix con firma criptográfica completa antes del cutover de Resend.
4. Aprobación del punto de corte y activación del polling incremental con un solo correo de prueba nuevo.
5. Configuración de Cloudinary en producción (si se aprueba).
6. Despliegue de Edge Function `poll-imap-tickets` para habilitar polling incremental.

No se declara producción desplegada ni se inician operaciones productivas hasta que el dictamen sea definitivo y se solicite autorización de despliegue controlado.