# Plan técnico de implementación — Recepción IMAP nativa (Help Desk Komanda)

**Proyecto:** ITSM — Gestión de Servicios de TI (Komanda)
**Supabase project ref:** `rpcivoqkuwwkyfmqprcz`
**Documento fuente:** `docs/imap-recepcion-nativa-itsm.md`
**Estado:** plan preparado. **Ningún cambio ejecutado.**
**Fecha:** 2026-12-23

---

## 0. Resumen de la revisión de decisiones

| Decisión | Estado | Resultado de la auditoría |
| :--- | :--- | :--- |
| **R4** — permisos de `service_role` | ✅ Autorizado a preparar | **Confirmado y delimitado.** 7 tablas de lectura y 3 de escritura sin privilegios. Migración exacta en §Etapa 0-A. |
| **R5** — estructura de `ticket_attachments` | ✅ Autorizado a preparar | **Causa raíz identificada.** Afecta a `ticket_attachments` **y** `invoice_files`. La RPC `insert_invoice_file_metadata` también quedó con la firma vieja. Migración en §Etapa 0-B. |
| **P5** — extraer a `_shared/ticket-ingesta.ts` | ✅ Autorizado a preparar | **Inventario de 11 unidades extraíbles** + **7 invariantes de comportamiento** + batería de regresión. §Etapa 1. |
| **P4** — fecha de corte | ⏸️ No autorizada | **Procedimiento de inicialización en 7 pasos** con informe previo obligatorio. §Etapa 4-C. |

### 0.1 Hallazgos nuevos de esta revisión

| # | Hallazgo | Impacto |
| :--- | :--- | :--- |
| **N1** | R5 no es solo `ticket_attachments`: **`invoice_files` tampoco tiene** `storage_backend`/`external_url`, y su RPC `insert_invoice_file_metadata` conserva la **firma de 5 parámetros** (la versión de 8 parámetros de `20260922054930` nunca llegó a la BD) | Amplía la Etapa 0-B. El módulo de Compras tiene el mismo defecto. |
| **N2** | La causa raíz de R5 es **deriva de esquema por restauración**: `supabase_migrations.schema_migrations` registra `20260922051053` y `20260922054930` como aplicadas, pero sus efectos **no están en el esquema**. La BD fue reemplazada después | La migración correctiva debe ser **idempotente y de reconciliación**, no una copia ciega del original. |
| **N3** | `supabase/functions/_shared/slim-html.ts` (**ya en producción**) escribe `storage_backend` y `external_url` en `ticket_attachments`, y además hace `SELECT file_name, external_url … WHERE storage_backend = 'cloudinary'` | **R5 ya está rompiendo producción hoy**, no solo preventivamente. Esto eleva R5 de «riesgo del lector IMAP» a «defecto activo». |
| **N4** | De 10 tickets: **0 con `channel='email'`**, 3 con `sender_email`, y **3 con marcador `email_id:`** (TCK-000001, TCK-000004, TCK-000010) | El canal Resend **funciona** (creó 3 tickets) pero **no asigna `channel`** → queda indistinguible de un alta manual. El lector IMAP debe asignar `channel='email'` desde el primer día. |
| **N5** | `helpdesk_clients` está **vacía (0 filas)**; `contacts` tiene 3; `profiles` tiene 2 | La resolución de remitente debe priorizar `contacts` (B2B) sobre `helpdesk_clients` (legacy vacío). |
| **N6** | `ticket_attachments` está vacía (0 filas) | La corrección R5-B es de **esquema puro**, sin backfill de datos. Simplifica la migración. |

---

# ETAPA 0 — Corrección de R4 y R5

## Objetivo

Cerrar los dos defectos preexistentes **antes** de escribir una sola línea del lector IMAP.
Ninguna de las dos correcciones depende de IMAP: son defectos del Help Desk que el lector
IMAP simplemente haría visibles.

## Etapa 0-A — Permisos de `service_role` (R4)

### Causa raíz verificada

`service_role` **omite RLS**, pero los `GRANT` de privilegios SQL siguen aplicando. En esta
base, `service_role` heredó solo `REFERENCES, TRIGGER, TRUNCATE` en casi todas las tablas
del Help Desk (consecuencia de una restauración). PostgREST devuelve `401/403` ante un
privilegio denegado — **fallo silencioso**, no un mensaje útil.

### Inventario exacto verificado en `information_schema.table_privileges`

| Tabla | `service_role` actual | Necesario | Uso en el lector IMAP |
| :--- | :--- | :--- | :--- |
| `tickets` | `DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE` | ✅ ok | Crear ticket, reabrir, actualizar `closed_at` |
| `ticket_comments` | `REFERENCES,TRIGGER,TRUNCATE` | `SELECT,INSERT` | Hilo de respuestas (`TCK-XXXX`) |
| `ticket_history` | `REFERENCES,TRIGGER,TRUNCATE` | `SELECT,INSERT` | Auditoría (`creado`, `comentario`, `adjunto`, `reapertura`) |
| `ticket_attachments` | `REFERENCES,TRIGGER,TRUNCATE` | `SELECT,INSERT` | Registro de adjuntos |
| `contacts` | `REFERENCES,TRIGGER,TRUNCATE` | `SELECT` | Resolver remitente → contacto B2B |
| `helpdesk_clients` | `REFERENCES,TRIGGER,TRUNCATE` | `SELECT` | Resolver remitente → cliente legacy |
| `ticket_categories` | CRUD completo | ✅ ok | Clasificación |
| `profiles` | CRUD completo | ✅ ok | Notificación push a admins |
| `ticket_email_settings` | `REFERENCES,SELECT,TRIGGER,TRUNCATE` | ✅ ok | Respetar `envio_recepcion` |

### Migración exacta (a crear, NO aplicada)

**Archivo:** `supabase/migrations/<TIMESTAMP>_helpdesk_service_role_grants.sql`

```sql
-- ============================================================================
-- Help Desk: privilegios de service_role para las Edge Functions
--
-- Por qué:
--   En esta base, service_role heredó solo (REFERENCES, TRIGGER, TRUNCATE) de
--   una restauración, y service_role OMITE RLS pero NO los GRANT de SQL.
--   PostgREST responde 401/403 ante un privilegio denegado: la Edge Function
--   falla en silencio al escribir comentarios, historial o adjuntos, sin
--   mensaje útil. Es la misma clase de deriva que corrigió
--   20261214000001_resumen_itsm_service_role_grants.sql para otros módulos.
--
-- Alcance: solo lectura/escritura de las tablas del Help Desk. No cambia
-- ninguna política RLS ni otorga acceso a datos de negocio de otros módulos.
--
-- service_role omitte RLS: el control de acceso real está en la Edge Function
-- (verify_jwt = true + autorizarLlamada() de _shared/edge-auth.ts, que
-- rechaza el rol 'anon').
--
-- Reversible:
--   REVOKE SELECT, INSERT ON public.ticket_comments    FROM service_role;
--   REVOKE SELECT, INSERT ON public.ticket_history     FROM service_role;
--   REVOKE SELECT, INSERT ON public.ticket_attachments FROM service_role;
--   REVOKE SELECT ON public.contacts                  FROM service_role;
--   REVOKE SELECT ON public.helpdesk_clients          FROM service_role;
-- ============================================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_comments    TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_history     TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_attachments TO service_role;
GRANT SELECT                         ON public.contacts            TO service_role;
GRANT SELECT                         ON public.helpdesk_clients    TO service_role;
```

### Por qué `SELECT, INSERT` y no `UPDATE, DELETE` en comentarios/historial

El lector IMAP **solo inserta** comentarios e historial; nunca los modifica ni borra.
Dar `UPDATE`/`DELETE` ampliaría la superficie de la credencial sin necesidad. La
reversión parcial listada arriba lo refleja.

> **Nota sobre `ticket_attachments`:** se otorga `SELECT, INSERT, UPDATE, DELETE` porque
> el módulo de Compras (`subscriptionService.ts`, `ticketAttachmentService.ts`) ya
> actualiza y borra adjuntos desde la app con `service_role`. Es el estado real del
> sistema, no una ampliación de esta etapa.

### Impacto

| Ámbito | Impacto |
| :--- | :--- |
| Esquema | Sin cambios (solo permisos) |
| Datos | Ninguno |
| RLS | Ninguna política modificada |
| App web | **Sin efecto**: la app usa el JWT del usuario, no `service_role` |
| Edge Functions | `service_role` deja de fallar en silencio |
| Rollback | 5 `REVOKE` (listados arriba) |

### Pruebas de regresión

| # | Prueba | Resultado esperado |
| :--- | :--- | :--- |
| T0.1 | `SELECT ... FROM information_schema.table_privileges WHERE grantee='service_role'` | Las 5 tablas aparecen con los privilegios del bloque `GRANT` |
| T0.2 | `SELECT * FROM ticket_comments LIMIT 1` como `service_role` | 18 filas, sin error |
| T0.3 | `SELECT * FROM ticket_history LIMIT 1` como `service_role` | 56 filas, sin error |
| T0.4 | `SELECT * FROM contacts LIMIT 1` como `service_role` | 3 filas, sin error |
| T0.5 | `SELECT * FROM helpdesk_clients LIMIT 1` como `service_role` | 0 filas, sin error |
| T0.6 | **`anon`** intenta `SELECT` en `ticket_comments` | Sigue denegado (los `GRANT` son solo para `service_role`) |
| T0.7 | **`authenticated`** (JWT de usuario) intenta `INSERT` en `ticket_comments` de un ticket ajeno | Sigue denegado por RLS (policy `portal_can_view_ticket`) |
| T0.8 | `pg_policies` sin cambios | Mismo conjunto de políticas que antes de la migración (diff vacío) |
| T0.9 | La app web sigue funcionando (login + lista + detalle de ticket) | Sin cambios observables |

---

## Etapa 0-B — Estructura de `ticket_attachments` e `invoice_files` (R5)

### Causa raíz verificada (N2)

`supabase_migrations.schema_migrations` registra estas migraciones como **aplicadas**:

| Versión | Nombre | Efecto esperado | Efecto real en BD |
| :--- | :--- | :--- | :--- |
| `20260922051053` | `ticket_attachments_r2_backend` | `+ storage_backend`, `+ external_url`, constraint, índice | ❌ **Ausente** |
| `20260922054930` | `cloudinary_backend` | Cambia el CHECK a `('supabase','cloudinary')`, replica a `invoice_files`, actualiza la RPC | ❌ **Ausente** |

**Causa:** la base fue reemplazada/restaurada **después** de que esas migraciones se
registraran. El historial dice "aplicada" pero el esquema no la refleja. Es **deriva de
esquema**, no un error de la migración.

### Defecto adicional en el SQL original (relevante para no repetirlo)

En `20260922054930_cloudinary_backend.sql`:
- Línea 20 y 27-29: **usa** `storage_backend` en `ticket_attachments` (contRAINT y `count(*)`).
- Línea 33: el `ADD COLUMN IF NOT EXISTS` está **solo** en `invoice_files`.

El `ADD COLUMN` de `ticket_attachments` estaba en la migración anterior (`20260922051053`),
así que el conjunto era correcto en su momento. Pero **`invoice_files` también perdió sus
columnas** (N1), lo que confirma que la restauración borró ambas.

### Estado real verificado

```sql
ticket_attachments: id, ticket_id, file_path, file_name, file_type, file_size, uploaded_at
                    (SIN storage_backend, SIN external_url, SIN chk_ticket_attachments_backend,
                     SIN idx_ticket_attachments_backend)   -- 0 filas
invoice_files:     id, purchase_id, file_path, file_name, file_type, file_size, uploaded_at
                    (SIN storage_backend, SIN external_url) -- 0 filas
insert_invoice_file_metadata(purchase_id, file_path, file_name, file_type, file_size)
                    -- firma de 5 params; la versión de 8 (con backend) NO existe
```

### Migración exacta (a crear, NO aplicada)

**Archivo:** `supabase/migrations/<TIMESTAMP>_reconciliar_backends_adjuntos.sql`

```sql
-- ============================================================================
-- Reconciliación de backends de archivos (Cloudinary / Supabase Storage)
--
-- Por qué:
--   schema_migrations registra `20260922051053` (ticket_attachments_r2_backend)
--   y `20260922054930` (cloudinary_backend) como aplicadas, pero sus efectos
--   NO están en el esquema: la base fue reemplazada por una restauración
--   posterior. Consecuencia: el código de producción escribe columnas que
--   no existen:
--     - supabase/functions/_shared/slim-html.ts  → INSERT con
--       storage_backend + external_url, y SELECT ... WHERE storage_backend='cloudinary'
--     - supabase/functions/receive-ticket-email → INSERT con ambos campos
--     - src/services/ticketAttachmentService.ts → INSERT con ambos campos
--     - src/utils/fileUpload.ts                 → INSERT con ambos campos
--   `_shared/slim-html.ts` está en producción: el defecto está activo hoy.
--
--   invoice_files suffered la misma deriva y su RPC
--   insert_invoice_file_metadata conserva la firma de 5 parámetros (la versión
--   de 8 con backend nunca llegó a la base).
--
-- Idempotente: todo con IF NOT EXISTS / DROP ... IF EXISTS.
-- Seguro: ambas tablas están vacías (0 filas), no hay backfill de datos.
--
-- Reversible:
--   ALTER TABLE public.ticket_attachments
--     DROP COLUMN IF EXISTS storage_backend, DROP COLUMN IF EXISTS external_url;
--   ALTER TABLE public.invoice_files
--     DROP COLUMN IF EXISTS storage_backend, DROP COLUMN IF EXISTS external_url;
--   DROP INDEX IF EXISTS public.idx_ticket_attachments_backend;
--   DROP FUNCTION IF EXISTS public.insert_invoice_file_metadata(text,text,text,text,integer,text,text);
-- ============================================================================

-- ── 1) ticket_attachments ───────────────────────────────────────────────────
ALTER TABLE public.ticket_attachments
  ADD COLUMN IF NOT EXISTS storage_backend text NOT NULL DEFAULT 'supabase',
  ADD COLUMN IF NOT EXISTS external_url text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_ticket_attachments_backend'
  ) THEN
    ALTER TABLE public.ticket_attachments
      ADD CONSTRAINT chk_ticket_attachments_backend
      CHECK (storage_backend IN ('supabase', 'cloudinary'));
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_ticket_attachments_backend
  ON public.ticket_attachments (ticket_id, storage_backend);

-- ── 2) invoice_files ───────────────────────────────────────────────────────
ALTER TABLE public.invoice_files
  ADD COLUMN IF NOT EXISTS storage_backend text NOT NULL DEFAULT 'supabase',
  ADD COLUMN IF NOT EXISTS external_url text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_invoice_files_backend'
  ) THEN
    ALTER TABLE public.invoice_files
      ADD CONSTRAINT chk_invoice_files_backend
      CHECK (storage_backend IN ('supabase', 'cloudinary'));
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_invoice_files_backend
  ON public.invoice_files (purchase_id, storage_backend);

-- ── 3) RPC con los parámetros de backend (8 params, con defaults) ───────────
-- Se conservan los defaults para no romper las llamadas existentes con 5 args.
CREATE OR REPLACE FUNCTION public.insert_invoice_file_metadata(
  p_purchase_id UUID,
  p_file_path TEXT,
  p_file_name TEXT,
  p_file_type TEXT,
  p_file_size INTEGER,
  p_storage_backend TEXT DEFAULT 'supabase',
  p_external_url TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  purchase_id UUID,
  file_path TEXT,
  file_name TEXT,
  file_type TEXT,
  file_size INTEGER,
  uploaded_at TIMESTAMPTZ,
  storage_backend TEXT,
  external_url TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  INSERT INTO public.invoice_files (
    purchase_id, file_path, file_name, file_type, file_size,
    storage_backend, external_url
  ) VALUES (
    p_purchase_id, p_file_path, p_file_name, p_file_type, p_file_size,
    COALESCE(p_storage_backend, 'supabase'), p_external_url
  )
  RETURNING
    invoice_files.id, invoice_files.purchase_id, invoice_files.file_path,
    invoice_files.file_name, invoice_files.file_type, invoice_files.file_size,
    invoice_files.uploaded_at, invoice_files.storage_backend, invoice_files.external_url;
END;
$$;

GRANT EXECUTE ON FUNCTION public.insert_invoice_file_metadata(
  uuid, text, text, text, integer, text, text
) TO service_role, authenticated;

NOTIFY pgrst, 'reload schema';
```

### Diferencias deliberadas respecto al original

| Cambio | Motivo |
| :--- | :--- |
| `SECURITY DEFINER SET search_path = public` | El original no fijaba `search_path` — vector de search-path injection. Patrón del repo (ver `public.is_admin()`). |
| `COALESCE(p_storage_backend, 'supabase')` | Evita `NOT NULL` violado si alguien pasa `NULL` explícitamente. |
| `GRANT EXECUTE` explícito | El original no lo declaraba; PostgREST requiere privilegio de ejecución. |
| Se conserva el nombre de la RPC y el orden de parámetros | Compatibilidad: las llamadas existentes con 5 argumentos siguen funcionando por los defaults. |

### Impacto

| Ámbito | Impacto |
| :--- | :--- |
| Esquema | +2 columnas en `ticket_attachments`, +2 en `invoice_files`, +2 constraints, +2 índices, RPC reemplazada |
| Datos | **Ninguno** (ambas tablas vacías). El `DEFAULT 'supabase'` clasifica correctamente cualquier fila futura |
| RLS | Ninguna política tocada |
| App web | **Mejora**: `ticketAttachmentService` y `fileUpload.ts` dejan de fallar al insertar |
| `_shared/slim-html.ts` | **Deja de fallar** (producción) |
| `receive-ticket-email` | Deja de fallar al adjuntar |
| Rollback | 2 `ALTER TABLE … DROP COLUMN` + `DROP INDEX` + `DROP FUNCTION` (listados arriba) |

### Pruebas de regresión

| # | Prueba | Resultado esperado |
| :--- | :--- | :--- |
| T0.10 | `information_schema.columns` de `ticket_attachments` | 9 columnas, incluidas `storage_backend` y `external_url` |
| T0.11 | `information_schema.columns` de `invoice_files` | 9 columnas, incluidas `storage_backend` y `external_url` |
| T0.12 | `pg_constraint` | Existen `chk_ticket_attachments_backend` y `chk_invoice_files_backend` |
| T0.13 | `pg_indexes` | Existen `idx_ticket_attachments_backend` e `idx_invoice_files_backend` |
| T0.14 | `pg_proc` | `insert_invoice_file_metadata` con **8** parámetros |
| T0.15 | **INSERT de prueba** con 5 argumentos (firma vieja) | Funciona; `storage_backend='supabase'`, `external_url=NULL` — **compatibilidad** |
| T0.16 | **INSERT de prueba** con 8 argumentos | Funciona; guarda el backend indicado |
| T0.17 | `INSERT` con `storage_backend='r2'` | **Rechazado** por el CHECK (debe ser `supabase` o `cloudinary`) |
| T0.18 | `UPDATE ticket_attachments SET storage_backend='cloudinary'` sobre una fila de prueba | Aceptado; `external_url` sigue `NULL` |
| T0.19 | **`_shared/slim-html.ts`** — insertar un HTML con imagen inline | El `INSERT` con `storage_backend` **ya no falla** (hoy es un error silencioso) |
| T0.20 | `receive-ticket-email` — procesar un correo con adjunto | El `INSERT` en `ticket_attachments` **ya no falla** |
| T0.21 | `ticketAttachmentService.addAttachment` (frontend) | El `INSERT` con `storage_backend` **ya no falla** |
| T0.22 | Módulo de Compras: subir una factura | La RPC con 5 args sigue funcionando |
| T0.23 | `SELECT count(*) FROM ticket_attachments` | 0 filas (las de prueba se limpian) — sin cambio de volumen real |
| T0.24 | `pg_policies` sin cambios | Diff vacío |

### Dependencias

- Ninguna. La Etapa 0 es autocontenida y previa a todo lo demás.
- **Requisito de orden**: 0-B antes de 0-A o viceversa (independientes entre sí), pero
  **ambas antes** de la Etapa 2 (que creará la RPC transaccional que escribe adjuntos).

### Riesgos

| Riesgo | Severidad | Mitigación |
| :--- | :--- | :--- |
| Un `INSERT` con `storage_backend` en una tabla que aún no tiene la columna | 🔴 | La migración 0-B se aplica **antes** de cualquier prueba que ejercite adjuntos. Orden estricto en el plan. |
| La RPC cambiada rompe llamadas existentes | 🟠 | Los defaults `DEFAULT 'supabase'` / `DEFAULT NULL` preservan la firma de 5 args. Prueba T0.15. |
| Otorgar `SELECT` a `service_role` sobre `contacts` expone PII de contactos | 🟢 | `service_role` **ya** tiene acceso equivalente vía `tickets` y `profiles`; es una clave de servidor, no de usuario. La policy RLS de `contacts` sigue aplicando a `authenticated`. |
| La deriva de esquema indica que puede haber **más** columnas perdidas | 🟠 | Auditoría de deriva en la Etapa 4-C: comparar el esquema real contra las migraciones registradas y listar toda divergencia antes de activar. |

---

# ETAPA 1 — Extracción de lógica compartida a `_shared/ticket-ingesta.ts`

## Objetivo

Extraer la lógica de negocio del canal de correo a un módulo compartido, **sin cambiar
el comportamiento observable** de `receive-ticket-email`.

## 1.1 Comportamiento actual documentado (`receive-ticket-email`, 1455 líneas)

### Contrato de entrada

| Aspecto | Valor actual |
| :--- | :--- |
| Método | `POST` (cualquier otro → 500 con `{error}`) |
| `verify_jwt` | `false` — el webhook de Resend no tiene sesión |
| Origen | Webhook JSON de Resend, evento `email.received` |
| Forma del cuerpo | `{ created_at, data: { from, subject, html, text, attachments, email_id, message_id, envelope }, type }` |
| Credenciales | `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `OPENROUTER_API_KEY` |

### Flujo paso a paso (numerado según el código)

| # | Paso | Línea | Comportamiento | Resultado |
| :--- | :--- | :--- | :--- | :--- |
| 1 | CORS `OPTIONS` | 611-615 | Responde 204 con `getCorsHeaders` | 204 |
| 2 | Parseo del cuerpo | 623 | `req.json()` → `emailData = webhookPayload.data \|\| webhookPayload` | objeto |
| 3 | Filtro de tipo de evento | 636-644 | Si `type` existe y **no** es `email.received` → `200 {success, skipped:true, reason:"not_inbound"}` | **salida** |
| 4 | Extracción de `emailId` | 647 | `emailData.email_id \|\| emailData.message_id \|\| null` | string\|null |
| 5 | Registro de `emailId` ausente | 654-658 | Solo `console.log`. **No bloquea** | continúa |
| 6 | Anti-duplicado | 661-679 | `SELECT id FROM tickets WHERE description ILIKE '%email_id:{id}%' LIMIT 1` → si existe, `200 {success:true, message:"Duplicate email, already processed"}` | **salida** |
| 7 | Lectura de `from`/`subject` | 681-682 | `emailData.from \|\| emailData.envelope?.from`; `emailData.subject \|\| "Sin asunto"` | — |
| 8 | Enriquecimiento con Resend | 689-726 | Si hay `RESEND_API_KEY` y `emailId`: `GET /emails/receiving/{id}` (cuerpo) + `GET /emails/receiving/{id}/attachments` (adjuntos), en paralelo, timeout 15 s | html/text/adjuntos |
| 9 | Merge de adjuntos | 728-733 | Concatena `emailData.attachments` a los de la API | array |
| 10 | Validación de remitente | 735-744 | Sin `from` → `400 {error:"No sender email"}` | **salida** |
| 11 | Filtro de remitentes del sistema | 747-763 | `SYSTEM_EMAILS` (def. `soporte@komanda.mx,noreply@komanda.mx,no-reply@komanda.mx`) → si el `from` **contiene** alguno → `200 {success:true, message:"Email from system address, skipped"}` | **salida** |
| 12 | Extracción de `TCK-XXXX` | 770-772 | Regex `/TCK-(\d{4,10})/i` sobre el **asunto** | ref\|null |
| 13 | Detección de notificación de sistema | 774-779 | Asunto contiene `ticket tck-` **y** (`asignado`\|`actualizado`\|`cerrado`\|`nuevo comentario`) | bool |
| 14 | Filtro de respuesta sin hilo | 781-794 | Sin ref **y** (`re:` + `ticket tck-` \| notificación de sistema) → `200 {success:true, message:"System notification or reply email, skipped"}` | **salida** |
| 15 | Parseo del remitente | 800-802 | `parseFromAddress()` + `extractNameFromEmail()` fallback | nombre/email |
| 16 | Firma del webhook (observación) | 804-813 | `console.log` de presencia de `x-resend-*`. **No bloquea** | continúa |
| 17 | Búsqueda de cliente | 816-833 | `helpdesk_clients` por `ilike('email', …)`. Si no existe → `clientId = null`, **el ticket se crea sin cliente** | id\|null |
| 18 | Hilo por `TCK-XXXX` | 843-956 | Ver desglose 18.a-18.e abajo | **salida o `previousTicketRef`** |
| 19 | Clasificación por IA | 959-961 | `classifyWithAI()` → OpenRouter `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` | categoría/prioridad |
| 20 | Resolución B2B | 965-1066 | `contacts` por email + `contact_branches` + `service_policies` → `calculate_ticket_priority()` | ids + calculados |
| 21 | INSERT del ticket | 1075-1113 | `status:'nuevo'`, `channel` **NO se asigna** (queda `'manual'`), **sin folio** (lo pone el trigger) | ticket |
| 22 | Historial de creación | 1123-1141 | `accion:'creado'`, `actor_tipo:'email'`, `actor_nombre = email normalizado` | 1 fila |
| 23 | Notificación push | 1146-1175 | A `profiles.role IN ('admin','owner')` vía `send-push-notification`, timeout 10 s | — |
| 24 | Procesado de adjuntos | 1180-1355 | Por adjunto: Cloudinary → fallback Storage → `ticket_attachments` + `ticket_history(accion:'adjunto')`. **Tope de 10 MB por archivo y 30 MB total** para el acuse | filas |
| 25 | Slim del HTML inline | 1360-1376 | `slimTicketHtml()` extrae `data:`/`cid:` a Cloudinary y reescribe | html actualizado |
| 26 | Acuse de recepción | 1381-1435 | Si `envio_recepcion` ∧ `RESEND_API_KEY` → envía a `FROM_EMAIL`, `reply_to: REPLY_TO_EMAIL` | correo |
| 27 | Respuesta | 1437-1447 | `200 {success:true, ticket_number, ticket_id}` | **salida** |
| 28 | Error global | 1448-1454 | `500 {error: message}` | **salida** |

### Desglose del paso 18 (hilo por `TCK-XXXX`)

| Sub-paso | Condición | Acción | Respuesta |
| :--- | :--- | :--- | :--- |
| 18.a | Ticket existe y **no** está `cerrado` | `INSERT ticket_comments` (`user_id:null`, `is_internal:false`, texto `**Respuesta por correo de:** {email}\n\n{body}\n\n<!-- email_id:… -->`) + `ticket_history(accion:'comentario')` | `200 {success, threaded:true, reopened:false, ticket_number, ticket_id}` |
| 18.b | Ticket `cerrado` hace **≤ 30 días** | Comentario (18.a) + `UPDATE tickets SET status='abierto', closed_at=null` + `ticket_history(accion:'reapertura')` | `200 {success, threaded:true, reopened:true, …}` |
| 18.c | Ticket `cerrado` hace **> 30 días** | `previousTicketRef = ticket_number`; **continúa** a creación de ticket nuevo | (flujo normal) |
| 18.d | `ticket_number` no existe en BD | `ticketCommentError` → `console.error`; **continúa** a creación de ticket | (flujo normal) |
| 18.e | `INSERT ticket_comments` falla | `console.error`; **continúa** a creación de ticket | (flujo normal) |

**Días cerrados**: `floor((now - (closed_at ?? updated_at)) / 86400000)`. Si el ticket nunca
se cerró, `daysClosed = 0` → se reabre.

### 7 invariantes de comportamiento (a preservar **exactamente**)

| # | Invariante | Riesgo si se altera |
| :--- | :--- | :--- |
| **I1** | Los filtros (evento no-entrante, remitente del sistema, respuesta sin hilo) devuelven **200 con `skipped`**, no error | Rompería la semántica de reintento de Resend |
| **I2** | El anti-duplicado se hace por `ILIKE` sobre `tickets.description` | Cambiarlo alters el comportamiento del canal Resend (y su base de datos) |
| **I3** | El `INSERT` del ticket **no** lleva `channel` → queda `'manual'` | Cambiarlo a `'email'` **modificaría el comportamiento actual**. El enunciado prohíbe cambiar el flujo actual sin justificación técnica. Decisión: **el refactor NO lo cambia**; el lector IMAP sí asigna `'email'` (canal nuevo, sin regresión posible) |
| **I4** | El folio **nunca** se envía en el `INSERT`; se lee de la fila insertada | Reintroduciría la condición de carrera documentada en el código (L439-455) |
| **I5** | La resolución de cliente es `helpdesk_clients` con `.maybeSingle()`; si no hay match, el ticket se crea **sin** `client_id` | Un `.single()` lanzaría error y perdería el correo |
| **I6** | La clasificación degrada a `keyword_fallback` si la IA falla; y a `categorías[0]` si no hay match | Un error duro perdería el correo |
| **I7** | La resolución B2B es **fail-soft**: cualquier excepción se captura con `console.warn` y el ticket se crea sin `contact_id`/`branch_id`/prioridad calculada | Un error duro perdería el correo |

> **Sobre I3 (decisión explícita).** El diagnóstico detectó que el canal Resend no asigna
> `channel`, lo que deja 3 tickets de producción indistinguibles de altas manuales (N4).
> Corregirlo sería un cambio de comportamiento del canal existente → **fuera de alcance
> del refactor**. Se propone como **cambio separado y explícito** (etapa opcional §Etapa
> 1-D), a decidir por el usuario. El lector IMAP sí usará `channel='email'` porque es un
> canal **nuevo**: no hay regresión posible.

### 1.2 Inventario de unidades extraíbles

| # | Unidad | Líneas actuales | Tipo | Compartible | Notas |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **U1** | `parseFromAddress()` | 468-487 | pura | ✅ | Sin dependencias. Entrada: `From` header → `{name, email}` |
| **U2** | `extractNameFromEmail()` | 458-465 | pura | ✅ | Fallback de U1 |
| **U3** | `cleanEmailBody()` | 490-603 | pura | ✅ | 114 líneas. Quita VML/CSS/Office, decodifica entidades, quita URLs y emails del cuerpo, elimina cabeceras de reenvío. **Alta复用** |
| **U4** | `tokenize()` + `STOPWORDS` | 120-174 | puro (datos) | ✅ | `STOPWORDS` es un `Set` de módulo |
| **U5** | `keywordDetectFromDb()` | 176-212 | pura + datos | ✅ | Degradación sin IA |
| **U6** | `fetchFewShotExamples()` | 215-255 | I/O (supabase) | ✅ | Lee `ticket_category_corrections` |
| **U7** | `classifyWithAI()` | 258-436 | I/O (fetch + supabase) | ✅ | La más grande. Depende de `OPENROUTER_API_KEY` + `fetchWithTimeout` |
| **U8** | `leerConfiguracionCorreos()` | 65-87 | I/O (supabase) | ✅ | **Ya existe** `_shared/ticket-email-settings.ts` con la política; falta solo el lector de BD |
| **U9** | `getCorsHeaders()` | 90-118 | pura | ⚠️ | **Específica del webhook** (CORS público). El lector IMAP no es público → **no se extrae** |
| **U10** | `fetchWithTimeout()` | 44-52 | pura | ✅ | Reutilizable. **No** está en `_shared` todavía |
| **U11** | `leerNombreOrganizacion()` | importada | — | ✅ | Ya en `_shared/organizacion.ts` |

### 1.3 Qué se extrae, qué no, y por qué

**Se extraen a `_shared/ticket-ingesta.ts`:**

```
ticket-ingesta.ts
├── Tipos de dominio
│   ├── ResultadoClasificacion { categoryId, categoryName, priority, confidence, method }
│   ├── ContextoIngestaCorreo { supabase, fromEmail, fromName, subject, textBody,
│   │                           htmlBody, messageId, messageDate, attachments }
│   └── OpcionesIngesta { origen: 'resend' | 'imap', dryRun?: boolean }
├── Puras (testeables sin Deno ni BD)
│   ├── parseFromAddress        (U1)
│   ├── extractNameFromEmail    (U2)
│   ├── cleanEmailBody          (U3)
│   ├── tokenize                (U4)
│   └── keywordDetectFromDb     (U5)
├── Datos
│   └── STOPWORDS               (U4)
├── I/O
│   ├── fetchWithTimeout        (U10)  → reutilizable por el lector IMAP
│   ├── fetchFewShotExamples    (U6)
│   ├── classifyWithAI          (U7)
│   └── leerConfiguracionCorreos (U8)
└── Orquestación (la que hoy vive inline en `serve()`)
    ├── resolverCliente         (paso 17)
    ├── resolverContextoB2B     (paso 20)
    └── construirTicketCorreo   (paso 21) → devuelve el objeto a insertar
```

**NO se extrae:**

| Unidad | Motivo |
| :--- | :--- |
| U9 `getCorsHeaders` | Específica del webhook público. El lector IMAP no expone CORS público. Compartirla induciría a abrir el lector IMAP a origins arbitrarios. |
| El paso 18 (hilo por `TCK-XXXX`) | **Decisión a validar en la revisión.** Es la lógica más sensible (comentario + reapertura). Ver §Etapa 1-C. |
| Los pasos 22-27 (historial, push, adjuntos, slim, acuse) | Dependen de `service_role` y de módulos `_shared` ya existentes; se dejan en la función llamadora o se parametrizan por `origen`. |

### 1.4 Dos Strategies de orquestación

El módulo expone **funciones**, no un `serve()`. Cada canal compone las suyas:

```
Shared:  parse → clean → classify → resolveCliente → resolveB2B → construirTicket
                              │
      ┌───────────────────────┴───────────────────────┐
      │                                               │
receive-ticket-email (Resend)                    poll-imap-tickets (IMAP)
  payload Resend → ContextoIngestaCorreo          payload IMAP → ContextoIngestaCorreo
  + paso 18 (hilo) + acuse vía Resend             + paso 18 (hilo) + acuse vía Resend
  + adjuntos Resend                               + adjuntos IMAP (MIME)
```

El `origen` solo cambia: (a) de dónde vienen los adjuntos, (b) el `messageId` (Resend
`email_id` vs IMAP `Message-ID`), (c) el prefijo del marcador de deduplicación.

### 1.5 Plan de pruebas de regresión (Etapa 1)

**Objetivo:** demostrar que el comportamiento de `receive-ticket-email` **no cambia**.

#### A. Characterization tests (antes del refactor)

Se escribe la prueba **contra el código actual** para fijar el comportamiento. Si una
prueba falla contra el código actual, es un hallazgo, no un fallo del refactor.

**Archivo:** `supabase/functions/_shared/ticket-ingesta.test.ts`

| # | Prueba | Entrada | Esperado |
| :--- | :--- | :--- | :--- |
| R1.1 | `parseFromAddress` con nombre + email | `"Juan Perez <juan@example.com>"` | `{name:"Juan Perez", email:"juan@example.com"}` |
| R1.2 | `parseFromAddress` con email pelado | `"juan@example.com"` | `{name:"Juan", email:"juan@example.com"}` (vía `extractNameFromEmail`) |
| R1.3 | `parseFromAddress` con comillas | `"\"Pérez, Juan\" <j@e.com>"` | email normalizado en minúsculas |
| R1.4 | `parseFromAddress` con cadena vacía | `""` | `{name:"", email:""}` |
| R1.5 | `extractNameFromEmail` normaliza separadores | `"juan.perez_lopez"` | `"Juan Perez Lopez"` |
| R1.6 | `cleanEmailBody` quita VML | `<v:shape style="…">` | sin `v:` |
| R1.7 | `cleanEmailBody` quita `<style>` | `<style>.x{}</style>texto` | `"texto"` |
| R1.8 | `cleanEmailBody` quita `<script>` | `<script>alert(1)</script>` | sin `alert` |
| R1.9 | `cleanEmailBody` decodifica entidades | `&nbsp;&amp;&lt;&gt;&quot;` | `" &<>\""` |
| R1.10 | `cleanEmailBody` quita URLs | `"ver https://a.com/b"` | `"ver"` |
| R1.11 | `cleanEmailBody` quita emails del cuerpo | `"a@b.com"` | `""` |
| R1.12 | `cleanEmailBody` quita cabecera "De:" | `"De: X <x@y.com>"` | eliminado |
| R1.13 | `cleanEmailBody` quita "enviado desde mi iPhone" | variante en español | eliminado |
| R1.14 | `cleanEmailBody` quita el prefijo propio | `"Recibido por correo de: a@b.com"` | eliminado |
| R1.15 | `cleanEmailBody` colapsa espacios | `"a   \n\n  b"` | `"a b"` |
| R1.16 | `tokenize` filtra stopwords y cortos | `"para el ticket con error"` | sin `"para"`, sin `"el"`, sin `"con"` |
| R1.17 | `keywordDetectFromDb` puntúa por keyword | cat. `{keywords:["impresora"]}` + texto con "impresora" | `categoryId` de esa categoría |
| R1.18 | `keywordDetectFromDb` fallback a la primera categoría | sin match | `categories[0]` |
| R1.19 | `keywordDetectFromDb` prioriza `incidente` | categoría cuyo nombre contiene "incidente" | `priority='alta'` |
| R1.20 | `keywordDetectFromDb` con lista vacía | `[]` | `{categoryId:null, priority:'media'}` |

#### B. Golden-master (el test más importante)

**Captura del comportamiento actual**, antes del refactor:

```ts
// Golden master: 8 fixtures, capturadas contra el código ANTES del refactor.
// Si el refactor cambia UNA línea de salida, el test falla.
const FIXTURES_GOLDEN = [
  { nombre: 'email_nuevo_simple',        entrada: {...}, salida: {...} },
  { nombre: 'respuesta_ticket_abierto',   entrada: {...}, salida: {...} },
  { nombre: 'respuesta_ticket_cerrado',   entrada: {...}, salida: {...} },
  { nombre: 'remitente_del_sistema',      entrada: {...}, salida: {...} },
  { nombre: 'evento_no_entrante',         entrada: {...}, salida: {...} },
  { nombre: 'duplicado_por_email_id',     entrada: {...}, salida: {...} },
  { nombre: 'sin_remitente',              entrada: {...}, salida: {...} },
  { nombre: 'adjunto_con_fallback',       entrada: {...}, salida: {...} },
];
```

El golden master captura, por fixture: **código de respuesta, cuerpo JSON de respuesta,
llamadas a `supabase.from(...)` (tabla + operación + payload), llamadas `fetch` (URL +
método), y argumentos de `console.log` de las claves de negocio.**

**Regla:** el golden master se genera contra el código **actual** y se congela. Es el
oráculo del refactor.

#### C. Tests de integración del refactor

| # | Prueba | Verifica |
| :--- | :--- | :--- |
| R1.21 | El golden master pasa **sin cambios** tras el refactor | Identidad de comportamiento |
| R1.22 | `receive-ticket-email` sigue importando y usando `ticket-ingesta.ts` | La extracción está realmente aplicada |
| R1.23 | `receive-ticket-email` **no** contiene funciones duplicadas | `parseFromAddress`, `cleanEmailBody`, `tokenize`, `keywordDetectFromDb`, `classifyWithAI` no están duplicadas |
| R1.24 | `_shared/ticket-ingesta.ts` **no** importa nada de Deno en nivel de módulo | Testeable con Vitest (Node), como `_shared/jwt-role.ts` |
| R1.25 | `_shared/ticket-ingesta.ts` no importa `Deno.*` | Mismo criterio que `ai-proveedores.ts` |
| R1.26 | Ninguna credencial aparece en los logs | `IMAP_PASSWORD`, `RESEND_API_KEY`, `OPENROUTER_API_KEY` ausentes |

#### D. Prueba end-to-end del canal Resend (sin tocar producción)

| # | Prueba | Método |
| :--- | :--- | :--- |
| R1.27 | Un webhook Resend sintético crea **exactamente 1** ticket | Servidor local de prueba con `supabase-js` apuntando a la BD de pruebas (o un stub de `supabase-js`) |
| R1.28 | Reenviar el mismo `email_id` **no** crea un segundo ticket | Ídem, 2ª invocación |
| R1.29 | Una respuesta con `TCK-XXXX` crea un **comentario**, no un ticket | Ídem |
| R1.30 | Un ticket `cerrado` hace ≤30 días **se reabre** | Ídem (manipulando `closed_at`) |
| R1.31 | Un ticket `cerrado` hace >30 días **crea ticket nuevo** referenciando el previo | Ídem |

### 1.6 Archivos de la Etapa 1

| Archivo | Acción | Contenido |
| :--- | :--- | :--- |
| `supabase/functions/_shared/ticket-ingesta.ts` | **Crear** | Módulo compartido (U1-U8, U10 + orquestación) |
| `supabase/functions/_shared/ticket-ingesta.test.ts` | **Crear** | Characterization + golden master (§1.5) |
| `supabase/functions/_shared/ticket-ingesta.fixture.ts` | **Crear** | Fixtures del golden master (entrada/salida esperada) |
| `supabase/functions/receive-ticket-email/index.ts` | **Modificar** | Delegar en el módulo; **eliminar** las funciones duplicadas; **conservar** el orden exacto de las operaciones |
| `supabase/config.toml` | **No tocar** | `receive-ticket-email` mantiene `verify_jwt = false` |

### 1.7 Impacto de la Etapa 1

| Ámbito | Impacto |
| :--- | :--- |
| Esquema | Ninguno |
| Datos | Ninguno |
| `receive-ticket-email` | **Reescrito internamente**, comportamiento idéntico (garantizado por golden master) |
| Despliegue | Requiere redespliegar `receive-ticket-email` (Riesgo R1-1) |
| Reversión | `git revert` del commit; volver a la versión anterior del archivo |

### 1.8 Riesgos de la Etapa 1

| # | Riesgo | Severidad | Mitigación |
| :--- | :--- | :--- | :--- |
| R1-1 | **El redespliegue de `receive-ticket-email` afecta al canal en producción** (el webhook de Resend llama a esta función) | 🔴 Alto | Desplegar con `--dry-run` primero; verificar el diff del bundle; golden master ejecutado **antes** de desplegar; ventana de despliegue sin tráfico; despliegue reversible restaurando la versión anterior |
| R1-2 | Cambio sutil de orden en las operaciones | 🟠 Medio | El golden master captura **el orden de las llamadas**, no solo el resultado |
| R1-3 | `cleanEmailBody` es largo (114 líneas) y easy de corromper al moverlo | 🟠 Medio | Copia **literal** (sin reescribir) + R1.6-R1.15 cubren cada rama |
| R1-4 | Acoplamiento del módulo a `Deno` rompe los tests de Vitest | 🟡 Bajo | Regla: el módulo no toca `Deno.*` a nivel de módulo (patrón de `jwt-role.ts`); el `fetch` y el `supabase` se **inyectan** |
| R1-5 | El módulo compartido se vuelve un "god object" | 🟡 Bajo | Solo lógica **de ingesta**. Push/adjuntos/slim/acuse se quedan en la función o se parametrizan |

### 1.9 Criterios de aceptación de la Etapa 1

| # | Criterio | Verificación |
| :--- | :--- | :--- |
| E1-AC1 | El golden master pasa **sin modificar ni un byte** de las fixtures | `npx vitest run supabase/functions/_shared/ticket-ingesta.test.ts` |
| E1-AC2 | Las 20 pruebas de caracterización pasan | Ídem |
| E1-AC3 | `receive-ticket-email` no duplica ninguna de las 8 unidades extraídas | `grep` del §1.3 |
| E1-AC4 | `_shared/ticket-ingesta.ts` no contiene `Deno.` | `grep -n "Deno\." ` → 0 resultados fuera de funciones con `Deno.env` |
| E1-AC5 | `npm run lint` sin errores nuevos | `vp lint .` |
| E1-AC6 | `npx tsc -p tsconfig.app.json --noEmit` sin errores nuevos | typecheck manual (el linter no chequea tipos) |
| E1-AC7 | El bundle desplegado de `receive-ticket-email` es funcionalmente equivalente | Comparación del golden master contra el bundle |
| E1-AC8 | El canal Resend en producción crea tickets correctamente tras el despliegue | Verificación con 1 correo de prueba controlado (autorizado por separado) |

### 1.10 Procedimiento de reversión de la Etapa 1

```bash
# 1. Restaurar la versión anterior de la Edge Function
supabase functions deploy receive-ticket-email --project-ref rpcivoqkuwwkyfmqprcz \
  --file <bundle-anterior>

# 2. O bien: git revert del commit de la Etapa 1 y redesplegar

# 3. Verificar que el canal Resend volvió a su comportamiento previo
#    (el golden master debe seguir pasando contra el código restaurado)
```

Sin cambios de esquema ni de datos → **reversión sin impacto en la BD**.

---

# ETAPA 2 — Tablas IMAP y RPC transaccional

## Objetivo

Crear la estructura de persistencia y la operación atómica que garantiza idempotencia.

## 2.1 Archivos

| Archivo | Acción |
| :--- | :--- |
| `supabase/migrations/<TS>_imap_sync_tables.sql` | **Crear** |
| `supabase/migrations/<TS>_imap_registrar_ticket_entrante.sql` | **Crear** |
| `supabase/migrations/<TS>_tickets_source_ref.sql` | **Crear** (opcional, ver P3) |

## 2.2 Migración A — Tablas, índices, RLS y permisos

```sql
-- ============================================================================
-- Estado de sincronización IMAP, registro de mensajes procesados y bitácora
-- de ejecuciones, para la recepción nativa de correo del Help Desk.
--
-- Alcance: una sola instancia del sistema (igual que ticket_email_settings y
-- module_settings): no hay columna de organización/tenant.
--
-- Idempotente: CREATE TABLE IF NOT EXISTS + DROP POLICY IF EXISTS antes de
-- cada CREATE POLICY.
-- ============================================================================

-- ── 1) Cursor de sincronización ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.imap_sync_cursor (
  mailbox              text PRIMARY KEY,
  host                 text        NOT NULL,
  port                 integer     NOT NULL,
  username             text        NOT NULL,
  uidvalidity          bigint,
  last_processed_uid   bigint      NOT NULL DEFAULT 0,
  uidnext_observed     bigint,
  initialized          boolean     NOT NULL DEFAULT false,
  last_examined_at     timestamptz,
  last_success_at      timestamptz,
  consecutive_errors   integer     NOT NULL DEFAULT 0,
  last_error           text,
  last_error_at        timestamptz,
  reset_count          integer     NOT NULL DEFAULT 0,
  reset_recovery_since date,
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT imap_sync_cursor_port_range CHECK (port BETWEEN 1 AND 65535),
  CONSTRAINT imap_sync_cursor_uid_nonneg CHECK (last_processed_uid >= 0)
);

COMMENT ON TABLE public.imap_sync_cursor IS
  'Cursor IMAP por buzón. last_processed_uid solo avanza con el mensaje ya
   registrado como procesado: la idempotencia real vive en
   imap_processed_messages, no aquí.';

-- ── 2) Registro de mensajes procesados (idempotencia) ───────────────────────
CREATE TABLE IF NOT EXISTS public.imap_processed_messages (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mailbox        text   NOT NULL,
  uidvalidity    bigint NOT NULL,
  uid            bigint NOT NULL,
  message_id     text,
  in_reply_to    text,
  references_hdr text,
  status         text   NOT NULL DEFAULT 'procesado'
                   CHECK (status IN ('procesado','omitido','error','duplicado')),
  outcome        text
                   CHECK (outcome IN ('ticket_creado','comentario_agregado',
                                      'ticket_reabierto','omitido_historico',
                                      'omitido_filtro','omitido_duplicado',
                                      'omitido_sin_contenido','error')),
  ticket_id      uuid REFERENCES public.tickets (id) ON DELETE SET NULL,
  ticket_number  text,
  sender_email   text,
  sender_name    text,
  subject        text,
  message_date   timestamptz,
  size_bytes     integer,
  has_attachments boolean NOT NULL DEFAULT false,
  attempts       integer NOT NULL DEFAULT 1,
  error_stage    text,
  error_message  text,
  claimed_at     timestamptz,
  processed_at   timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT imap_processed_messages_uid_uniq UNIQUE (mailbox, uidvalidity, uid)
);

COMMENT ON TABLE public.imap_processed_messages IS
  'Registro idempotente de mensajes IMAP. La clave (mailbox, uidvalidity, uid)
   impide reprocesar el mismo mensaje tras un reinicio o un reintento.';

CREATE INDEX IF NOT EXISTS imap_processed_messages_message_id_idx
  ON public.imap_processed_messages (message_id) WHERE message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS imap_processed_messages_ticket_idx
  ON public.imap_processed_messages (ticket_id) WHERE ticket_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS imap_processed_messages_status_idx
  ON public.imap_processed_messages (status, processed_at DESC NULLS LAST);

-- ── 3) Bitácora de ejecuciones ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.imap_run_log (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at      timestamptz NOT NULL DEFAULT now(),
  finished_at     timestamptz,
  duration_ms     integer,
  status          text NOT NULL DEFAULT 'en_curso'
                    CHECK (status IN ('en_curso','ok','parcial','error','degradado')),
  mailbox         text NOT NULL,
  mode            text NOT NULL DEFAULT 'poll'
                    CHECK (mode IN ('poll','dry-run','init','report')),
  uidvalidity     bigint,
  from_uid        bigint,
  to_uid          bigint,
  uidnext_observed bigint,
  messages_found     integer NOT NULL DEFAULT 0,
  messages_processed integer NOT NULL DEFAULT 0,
  tickets_created    integer NOT NULL DEFAULT 0,
  comments_created   integer NOT NULL DEFAULT 0,
  skipped            integer NOT NULL DEFAULT 0,
  errors             integer NOT NULL DEFAULT 0,
  error_stage    text,
  error_message text,
  CONSTRAINT imap_run_log_finished_after_started
    CHECK (finished_at IS NULL OR finished_at >= started_at)
);

CREATE INDEX IF NOT EXISTS imap_run_log_started_at_idx
  ON public.imap_run_log (started_at DESC);
CREATE INDEX IF NOT EXISTS imap_run_log_status_idx
  ON public.imap_run_log (status, started_at DESC);

-- ── 4) RLS y permisos ───────────────────────────────────────────────────────
ALTER TABLE public.imap_sync_cursor        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imap_processed_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imap_run_log            ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.imap_sync_cursor        FROM anon;
REVOKE ALL ON public.imap_processed_messages FROM anon;
REVOKE ALL ON public.imap_run_log            FROM anon;

-- Diagnóstico: solo admin/owner. Sin escritura desde el cliente.
GRANT SELECT ON public.imap_sync_cursor, public.imap_run_log TO authenticated;

DROP POLICY IF EXISTS "IMAP: solo admin lee el cursor" ON public.imap_sync_cursor;
CREATE POLICY "IMAP: solo admin lee el cursor"
  ON public.imap_sync_cursor FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "IMAP: solo admin lee la bitacora" ON public.imap_run_log;
CREATE POLICY "IMAP: solo admin lee la bitacora"
  ON public.imap_run_log FOR SELECT TO authenticated
  USING (public.is_admin());

-- imap_processed_messages SIN políticas para authenticated: contiene metadatos
-- de correos de terceros. Solo service_role.

GRANT SELECT, INSERT, UPDATE, DELETE ON public.imap_sync_cursor        TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.imap_processed_messages TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.imap_run_log            TO service_role;

NOTIFY pgrst, 'reload schema';
```

## 2.3 Migración B — RPC transaccional

```sql
-- ============================================================================
-- Registro atómico de un ticket entrante de correo.
--
-- Por qué una RPC y no llamadas sueltas a PostgREST:
--   PostgREST no expone transacciones multi-operación. Con INSERT en
--   `tickets` y luego INSERT en `imap_processed_messages` por separado existe
--   la ventana "ticket creado pero mensaje no registrado": un reintento
--   crearía un SEGUNDO ticket. Aquí ambas escrituras ocurren en la misma
--   transacción, y el INSERT del mensaje usa ON CONFLICT DO NOTHING como
--   "claim": si otra ejecución ya lo tomó, no se inserta nada y no se crea
--   el ticket.
--
-- SECURITY DEFINER + search_path fijo (patrón de public.is_admin()).
-- Ejecutable SOLO por service_role: es lo que garantiza que la idempotencia
-- no dependa de que el cliente llame a la API con la service_role.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.imap_registrar_ticket_entrante(
  p_mailbox              text,
  p_uidvalidity          bigint,
  p_uid                  bigint,
  p_message_id           text,
  p_in_reply_to          text,
  p_sender_email         text,
  p_sender_name          text,
  p_subject              text,
  p_description          text,
  p_description_html     text,
  p_message_date         timestamptz,
  p_size_bytes           integer,
  p_has_attachments      boolean,
  p_contact_id           uuid,
  p_branch_id            uuid,
  p_client_id            uuid,
  p_category_id          uuid,
  p_priority             text,
  p_incident_severity    text,
  p_calculated_priority  text,
  p_sla_due_at           timestamptz,
  p_policy_tier_snapshot text,
  p_requires_admin_clearance boolean,
  p_accion               text   -- 'crear' | 'comentar' | 'reabrir'
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claim_id  uuid;
  v_ticket_id uuid;
  v_folio     text;
BEGIN
  IF p_accion IS NULL OR p_accion NOT IN ('crear','comentar','reabrir') THEN
    RAISE EXCEPTION 'Acción inválida: %', p_accion;
  END IF;

  -- ── Claim idempotente ─────────────────────────────────────────────────────
  INSERT INTO public.imap_processed_messages (
    mailbox, uidvalidity, uid, message_id, in_reply_to,
    status, outcome, sender_email, sender_name, subject,
    message_date, size_bytes, has_attachments, claimed_at
  ) VALUES (
    p_mailbox, p_uidvalidity, p_uid, p_message_id, p_in_reply_to,
    'procesado',
    CASE p_accion WHEN 'crear' THEN 'ticket_creado'
                  WHEN 'comentar' THEN 'comentario_agregado'
                  ELSE 'ticket_reabierto' END,
    p_sender_email, p_sender_name, p_subject,
    p_message_date, p_size_bytes, p_has_attachments, now()
  )
  ON CONFLICT (mailbox, uidvalidity, uid) DO NOTHING
  RETURNING id INTO v_claim_id;

  -- Ya procesado por otra ejecución: no se inserta nada más.
  IF v_claim_id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', true, 'duplicado', true,
      'mensaje', 'ya registrado previamente'
    );
  END IF;

  -- ── Creación del ticket ───────────────────────────────────────────────────
  IF p_accion = 'crear' THEN
    INSERT INTO public.tickets (
      title, description, description_html,
      status, priority, category_id, categoria_sugerida_id,
      client_id, contact_id, branch_id,
      channel, sender_email, sender_name,
      calculated_priority, sla_due_at, policy_tier_snapshot,
      requires_admin_clearance, incident_severity
    ) VALUES (
      COALESCE(NULLIF(p_subject, ''), 'Sin asunto'),
      p_description, p_description_html,
      'nuevo', COALESCE(p_priority, 'media'),
      p_category_id, p_category_id,
      p_client_id, p_contact_id, p_branch_id,
      'email', p_sender_email, p_sender_name,
      p_calculated_priority, p_sla_due_at, p_policy_tier_snapshot,
      COALESCE(p_requires_admin_clearance, false), p_incident_severity
    )
    RETURNING id, ticket_number INTO v_ticket_id, v_folio;
    -- El folio lo asigna el trigger generate_ticket_number_trigger.

    INSERT INTO public.ticket_history (
      ticket_id, user_id, actor_nombre, actor_tipo, accion, detalle, metadata
    ) VALUES (
      v_ticket_id, NULL, p_sender_email, 'email', 'creado',
      format('Ticket %s creado por correo de %s', v_folio, p_sender_email),
      jsonb_build_object(
        'canal', 'imap', 'message_id', p_message_id,
        'uid', p_uid, 'uidvalidity', p_uidvalidity
      )
    );
  END IF;

  -- ── Actualizar el registro con el resultado ───────────────────────────────
  UPDATE public.imap_processed_messages
     SET ticket_id     = v_ticket_id,
         ticket_number = v_folio,
         processed_at  = now()
   WHERE id = v_claim_id;

  RETURN jsonb_build_object(
    'ok', true, 'duplicado', false,
    'ticket_id', v_ticket_id, 'ticket_number', v_folio
  );
END;
$$;

REVOKE ALL ON FUNCTION public.imap_registrar_ticket_entrante(
  text,bigint,bigint,text,text,text,text,text,text,text,timestamptz,integer,boolean,
  uuid,uuid,uuid,uuid,text,text,text,timestamptz,text,boolean,text
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.imap_registrar_ticket_entrante(
  text,bigint,bigint,text,text,text,text,text,text,text,timestamptz,integer,boolean,
  uuid,uuid,uuid,uuid,text,text,text,timestamptz,text,boolean,text
) TO service_role;
```

## 2.4 Migración C — `tickets.source_ref` (opcional, decisión P3)

```sql
-- Red de seguridad a nivel de tabla: si el INSERT del ticket ocurre con la
-- misma referencia de origen, la segunda fila es rechazada por el índice
-- único. Complementa (no sustituye) la idempotencia de
-- imap_processed_messages.
ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS source_ref text;

CREATE UNIQUE INDEX IF NOT EXISTS tickets_source_ref_uniq
  ON public.tickets (source_ref) WHERE source_ref IS NOT NULL;

COMMENT ON COLUMN public.tickets.source_ref IS
  'Referencia estable del origen (ej. imap:INBOX:1676679274:12345).';
```

> **Nota:** la RPC de §2.3 no escribe `source_ref` en el `INSERT`. Si se aprueba P3, la
> RPC debe incluirlo. Se deja fuera del SQL de arriba hasta que P3 se decida, para no
> dejar una columna sin usar.

## 2.5 Impacto, pruebas y reversión de la Etapa 2

### Impacto

| Ámbito | Impacto |
| :--- | :--- |
| Esquema | +3 tablas, +5 índices, +3 policies, +1 RPC, +1 columna opcional |
| Datos | Ninguno (tablas nuevas vacías) |
| RLS | Solo en las tablas nuevas |
| App web | Sin efecto |
| `receive-ticket-email` | Sin efecto (no usa las tablas nuevas) |
| Rollback | `DROP TABLE ... CASCADE` + `DROP FUNCTION` + `DROP INDEX` |

### Pruebas

| # | Prueba | Esperado |
| :--- | :--- | :--- |
| T2.1 | Las 3 tablas existen con RLS activo | `pg_class` + `pg_policies` |
| T2.2 | `anon` sin privilegios | `table_privileges` |
| T2.3 | `authenticated` no tiene `SELECT` en `imap_processed_messages` | ídem |
| T2.4 | `authenticated` (admin) sí tiene `SELECT` en cursor y bitácora | ídem |
| T2.5 | La RPC tiene `SECURITY DEFINER` y `search_path='public'` | `pg_proc.proconfig` |
| T2.6 | La RPC no es ejecutable por `anon`/`authenticated` | `routine_privileges` |
| T2.7 | **Prueba de atomicidad**: 2 llamadas concurrentes con el mismo `(mailbox,uidvalidity,uid)` | Exactamente 1 ticket creado, 1 fila en `imap_processed_messages` |
| T2.8 | La 2ª llamada con el mismo UID devuelve `{ok:true, duplicado:true}` y **no** crea ticket | `count(*)` de tickets sin cambios |
| T2.9 | El folio lo asigna el trigger | `ticket_number` con formato `TCK-NNNNNN`, secuencia sin saltos |
| T2.10 | La RPC inserta `channel='email'` | verifiable |
| T2.11 | La RPC inserta `ticket_history` con `accion='creado'`, `actor_tipo='email'` | 1 fila |
| T2.12 | `p_accion` inválida → excepción | `RAISE EXCEPTION` |
| T2.13 | **Rollback**: si el `INSERT tickets` falla, no queda fila en `imap_processed_messages` | `count(*) = 0` |
| T2.14 | `source_ref` (si se aprueba P3): 2 inserts con el mismo `source_ref` | El 2º falla por el índice único |

### Dependencias

- **Requiere Etapa 0-A** (la RPC inserta en `ticket_history`; sin los `GRANT` falla).
- **Requiere Etapa 0-B** solo si se aprueban los adjuntos en la misma fase (la RPC no
  escribe `ticket_attachments`; el lector lo hace aparte → opcional).

### Riesgos

| # | Riesgo | Severidad | Mitigación |
| :--- | :--- | :--- | :--- |
| R2-1 | La RPC expone escritura a `tickets` a quien tenga `service_role` | 🟠 Medio | `service_role` solo la tiene el backend. El `REVOKE` a `PUBLIC/anon/authenticated` es explícito. |
| R2-2 | `SECURITY DEFINER` sin `search_path` fijo → search-path injection | 🔴 Alto | `SET search_path = public` en la firma (patrón del repo) |
| R2-3 | La RPC no es reentrante: 2 llamadas simultáneas con el mismo UID | 🟡 Bajo | `ON CONFLICT DO NOTHING` resuelve el claim; prueba T2.7 |
| R2-4 | `p_description` con NUL o caracteres inválidos | 🟢 Bajo | Postgres rechaza UTF-8 inválido → la transacción aborta limpiamente |

### Criterios de aceptación

| # | Criterio |
| :--- | :--- |
| E2-AC1 | T2.1 – T2.14 pasan |
| E2-AC2 | La migración es idempotente: aplicarla dos veces no falla |
| E2-AC3 | `pg_policies` de las tablas preexistentes sin cambios |
| E2-AC4 | `npm run lint` sin errores nuevos |

### Reversión

```sql
DROP FUNCTION IF EXISTS public.imap_registrar_ticket_entrante(text,bigint,bigint,text,text,text,text,text,text,text,timestamptz,integer,boolean,uuid,uuid,uuid,uuid,text,text,text,timestamptz,text,boolean,text);
DROP TABLE IF EXISTS public.imap_processed_messages, public.imap_run_log, public.imap_sync_cursor CASCADE;
DROP INDEX IF EXISTS public.tickets_source_ref_uniq;
ALTER TABLE public.tickets DROP COLUMN IF EXISTS source_ref;
```

---

# ETAPA 3 — Lector IMAP incremental

## Objetivo

Implementar la Edge Function que lee el buzón de forma incremental, sin modificar flags
y con idempotencia garantizada.

## 3.1 Archivos

| Archivo | Acción |
| :--- | :--- |
| `supabase/functions/poll-imap-tickets/index.ts` | **Crear** |
| `supabase/functions/_shared/imap-client.ts` | **Crear** — cliente IMAP reutilizable |
| `supabase/functions/_shared/imap-parser.ts` | **Crear** — parser MIME |
| `supabase/functions/_shared/imap-client.test.ts` | **Crear** |
| `supabase/functions/_shared/imap-parser.test.ts` | **Crear** |
| `supabase/config.toml` | **Modificar** — añadir la sección de la función |

## 3.2 Diseño del cliente IMAP

Reutiliza el patrón **ya validado en producción** por `imap-connectivity-test`:
`Deno.connectTls` + lector de líneas con buffer + `command(tag, cmd)` que valida
`^<tag> OK`.

**Capacidades del módulo `imap-client.ts`:**

```typescript
export interface ImapOptions {
  host: string; port: number; username: string; password: string;
  timeoutMs?: number;
}

export class ImapClient {
  static async connect(opts: ImapOptions): Promise<ImapClient>;
  async capability(): Promise<string[]>;          // parsea la lista CAPABILITY
  async examine(mailbox: string): Promise<{
    uidvalidity: number; uidnext: number; exists: number;
  }>;
  async uidSearch(criteria: string): Promise<number[]>;   // UID SEARCH
  async uidFetchPeek(uids: number[]): Promise<RawMessage[]>;  // UID FETCH (BODY.PEEK[])
  async logout(): Promise<void>;
  close(): void;
}
```

**Reglas duras del cliente (verificables por test):**

| # | Regla | Test |
| :--- | :--- | :--- |
| IM1 | Nunca emite `SELECT` — solo `EXAMINE` | El test inspecciona los comandos enviados |
| IM2 | Nunca emite `STORE`, `COPY`, `MOVE`, `EXPUNGE`, `UID STORE` | Ídem |
| IM3 | El `UID FETCH` usa **siempre** `(BODY.PEEK[])` | Ídem |
| IM4 | `LOGIN` escapa las credenciales y rechaza CRLF/NUL | Test de inyección |
| IM5 | Toda respuesta se limita a 64 KB por línea | Test con línea gigante |
| IM6 | `LOGOUT` se emite siempre, incluso en error (`finally`) | Test de excepción |

## 3.3 Parser MIME

```
parseMime(raw: RawMessage): MensajeParseado {
  headers: Map<string,string>        // From, To, Cc, Subject, Date, Message-ID,
                                     // In-Reply-To, References, List-Id, Return-Path
  textoPlano: string | null
  html: string | null
  adjuntos: Adjunto[]                // { fileName, contentType, contentId, bytes, size }
  hasAttachments: boolean
  esNewsletter: boolean               // List-Id / List-Unsubscribe / Precedence: bulk
}
```

**Casos que debe cubrir el parser:**

| Caso | Regla |
| :--- | :--- |
| `multipart/alternative` | Prefiere `text/plain`; usa `text/html` solo si no hay plano |
| `multipart/mixed` | Recorre las partes; las de `Content-Disposition: attachment` son adjuntos |
| `Content-Transfer-Encoding: base64` | Decodifica (soporta `LITERAL+`) |
| `Content-Transfer-Encoding: quoted-printable` | Decodifica |
| `7bit` / `8bit` / `binary` | Literal |
| `Content-ID: <cid>` | Se conserva para resolver `<img src="cid:…">` |
| `message/rfc822` | Se ignora (no se anida) |
| `Content-Type` ausente | Assume `text/plain` |
| ISO-8859-1 / Windows-1252 | Decodifica según `charset` |

## 3.4 Orquestación de la función

```
POST /functions/v1/poll-imap-tickets
  Authorization: Bearer <JWT>          ← gateway valida (verify_jwt=true)
  Body: { mode?: 'poll'|'dry-run'|'init'|'report',
          since?: 'YYYY-MM-DD', limit?: number, mailbox?: string }
```

| Paso | Acción | Modo `dry-run` | Modo `init` |
| :--- | :--- | :--- | :--- |
| 1 | `autorizarLlamada()` → `service_role` o admin/owner | igual | igual |
| 2 | `pg_try_advisory_lock('imap-poll:'+mailbox)` | sí | sí |
| 3 | `INSERT imap_run_log (status='en_curso', mode=…)` | sí (modo `report`) | sí |
| 4 | Leer cursor | sí | sí |
| 5 | Si `initialized = false` y mode=`poll` → registrar "requiere init" y **salir** | — | — |
| 6 | `EXAMINE` → `uidvalidity`, `uidnext`, `exists` | sí | sí |
| 7 | Comparar `uidvalidity` con el guardado → detectar reset | sí | sí |
| 8 | Calcular conjunto de UIDs | según modo | según modo |
| 9 | `UID FETCH (BODY.PEEK[])` | sí | **no** (solo metadatos) |
| 10 | Analizar y clasificar cada mensaje | sí | conteos y categorías |
| 11 | **Reportar** | sí | sí |
| 12 | Escribir (`RPC imap_registrar_ticket_entrante`) | **NO** | solo `omitido_historico` |
| 13 | Actualizar cursor (CAS) | **NO** | sí (`last_processed_uid`) |
| 14 | Cerrar `imap_run_log`, `pg_advisory_unlock` | sí | sí |

## 3.5 Comandos IMAP exactos

```
a001 CAPABILITY
a002 LOGIN "<user>" "<pass>"
a003 EXAMINE "INBOX"                     → * OK [UIDVALIDITY N] UIDs valid
                                            * OK [UIDNEXT M]
                                            * N EXISTS
a004 UID SEARCH UID <last+1>:*           → * SEARCH <uids>
a005 UID FETCH <set> (BODY.PEEK[])       → * 1 FETCH (BODY[] {n} ...)
a006 LOGOUT
```

**Modo `init`:**
```
a004a UID SEARCH SINCE <fecha>
a004b UID SEARCH SINCE <fecha> TEXT "TCK-"
```

## 3.6 Impacto, pruebas, riesgos y reversión

### Impacto

| Ámbito | Impacto |
| :--- | :--- |
| Esquema | Ninguno (usa las tablas de la Etapa 2) |
| Datos | Solo cuando se ejecuta en modo `poll`/`init` (fuera del alcance actual) |
| Producción | **Sin desplegar** hasta autorización explícita |

### Pruebas

| # | Prueba | Esperado |
| :--- | :--- | :--- |
| T3.1 | El cliente **nunca** emite `SELECT` | Test sobre un socket simulado |
| T3.2 | El cliente **nunca** emite `STORE`/`COPY`/`MOVE`/`EXPUNGE` | Ídem |
| T3.3 | El `UID FETCH` incluye `(BODY.PEEK[])` | Ídem |
| T3.4 | `LOGIN` con credencial que contiene CRLF → error, no comando malformado | Test de inyección |
| T3.5 | `LOGOUT` se emite ante excepción en `EXAMINE` | Test con socket que falla |
| T3.6 | El parser decodifica `multipart/alternative` | Fixture real |
| T3.7 | El parser decodifica base64 con `LITERAL+` | Fixture |
| T3.8 | El parser decodifica `quoted-printable` | Fixture |
| T3.9 | El parser extrae adjuntos de `multipart/mixed` | Fixture |
| T3.10 | El parser resuelve `Content-ID` | Fixture |
| T3.11 | El parser detecta `List-Unsubscribe` → `esNewsletter=true` | Fixture |
| T3.12 | El parser maneja `charset=ISO-8859-1` | Fixture |
| T3.13 | Un mensaje sin `Message-ID` no rompe el parser | Fixture |
| T3.14 | `mode='dry-run'` no escribe **nada** | `count(*)` de las 3 tablas antes/después |
| T3.15 | `mode='poll'` con cursor no inicializado no crea tickets | ídem |
| T3.16 | `mode='init'` marca históricos como `omitido_historico` | `imap_processed_messages` |

### Dependencias

- **Etapa 0** (completa), **Etapa 1** (reutiliza `ticket-ingesta.ts`), **Etapa 2**
  (tablas + RPC).

### Riesgos

| # | Riesgo | Severidad | Mitigación |
| :--- | :--- | :--- | :--- |
| R3-1 | Un bug en el parser pierde el cuerpo del correo | 🔴 Alto | Fixtures de MIME reales; el parser se prueba con mensajes de verdad |
| R3-2 | Un bug en el cliente IMAP deja la sesión colgada | 🟠 Medio | `finally` con `LOGOUT` + `close()`; timeouts por comando |
| R3-3 | Descargar adjuntos muy grandes agota la memoria | 🟠 Medio | Tope de 25 MB por mensaje; el `BODY[]` se lee en trozos con descarte temprano |
| R3-4 | Un mensaje malicioso rompe el parser (billion laughs, ZIP bomb) | 🟠 Medio | Solo se procesan `text/*` y adjuntos; no se descomprimen archives; límite de tamaño |
| R3-5 | El `UID FETCH` con muchos UIDs devuelve una respuesta enorme | 🟡 Bajo | Lote acotado (25); se pide en rangos pequeños |

### Criterios de aceptación

| # | Criterio |
| :--- | :--- |
| E3-AC1 | T3.1 – T3.16 pasan |
| E3-AC2 | `verify_jwt = true` en `config.toml` |
| E3-AC3 | `npm run lint` y typecheck sin errores nuevos |
| E3-AC4 | La función **no se ha desplegado** |

### Reversión

Borrar `supabase/functions/poll-imap-tickets/` y su sección en `config.toml`. Sin
despliegue, no hay nada que revertir en producción.

---

# ETAPA 4 — Simulación y pruebas

## Objetivo

Validar el comportamiento completo **sin crear tickets** y con un informe previo
obligatorio antes de cualquier inicialización.

## 4.1 Etapa 4-A — Simulación contra el buzón real (sin escritura)

Requiere desplegar `poll-imap-tickets` (autorización específica) con `mode='report'`.

**Comando:**
```bash
curl -sS -X POST \
  "https://rpcivoqkuwwkyfmqprcz.supabase.co/functions/v1/poll-imap-tickets" \
  -H "Authorization: Bearer <JWT service_role o admin>" \
  -H "apikey: <publishable key>" \
  -H "Content-Type: application/json" \
  -d '{"mode":"report","since":"2026-11-01"}'
```

**Verificaciones obligatorias del ensayo:**

| # | Verificación |
| :--- | :--- |
| V4.1 | `ticket_attachments` / `ticket_comments` / `ticket_history` / `tickets`: conteos **idénticos** antes y después |
| V4.2 | `imap_processed_messages` / `imap_run_log`: la única fila nueva es la de `imap_run_log` |
| V4.3 | Los flags `\Seen` de 5 mensajes muestreados son **idénticos** antes y después |
| V4.4 | `EXAMINE` no reporta `* FLAGS` con cambios |
| V4.5 | El informe lista los conteos esperados (ver §4.3) |

## 4.2 Etapa 4-B — Procedimiento de inicialización en 7 pasos (P4)

Este es el diseño del que pediste el detalle. **Ninguna fecha de corte está fijada**;
es un parámetro que tú defines al aprobar.

### Paso 1 — Cursor frío por defecto

**Estado inicial:** `imap_sync_cursor` **no tiene fila** para el buzón.

```
mode='poll' con cursor inexistente
  → no busca UIDs
  → no descarga mensajes
  → no escribe nada
  → devuelve { ok:true, requiresInitialization:true, reason:"buzón sin cursor: usa mode='init'" }
  → registra en imap_run_log: status='ok', messages_found=0
```

**Verificación:** `imap_processed_messages` = 0 filas, `tickets` sin cambios.

**Por qué:** el error más probable (empezar en UID 1 e importar 6 829 correos) **no puede
ocurrir** sin una acción explícita.

### Paso 2 — Modo `dry-run` (simulación sin escritura)

```
mode='dry-run', since=<fecha de corte tentativa>
  → EXAMINE (solo lectura)
  → UID SEARCH SINCE <fecha>            → conjunto A
  → UID SEARCH SINCE <fecha> TEXT "TCK-" → conjunto B
  → U = A ∪ B
  → para cada UID de U: UID FETCH (BODY.PEEK[]) y análise
  → genera el INFORME (§4.3)
  → NO escribe en ninguna tabla salvo la fila de imap_run_log (mode='dry-run')
  → NO mueve el cursor
```

**Verificación:** conteos idénticos antes/después en las 4 tablas del Help Desk.

### Paso 3 — Conteo de mensajes candidatos

El informe debe incluir:

| Métrica | Cómo se obtiene |
| :--- | :--- |
| Total en INBOX | `EXISTS` del `EXAMINE` |
| Candidatos desde la fecha de corte | `|A|` (UID SEARCH SINCE) |
| Candidatos por hilo (`TCK-`) | `|B|` |
| Union | `|A ∪ B|` |
| Rango de UIDs | `min(uid) .. max(uid)` |
| `UIDNEXT` observado | del `EXAMINE` |
| `UIDVALIDITY` | del `EXAMINE` |
| Correos **entre** el corte y hoy (estimación por rango de UIDs) | `max(uid) - min(uid) + 1` |

**Interpretación:** `UIDNEXT - UIDVALIDITY` no es el conteo, pero
`max(uid) - min(uid) + 1` **sí** es una cota superior exacta de los mensajes en el
rango (los UIDs son monotonicos dentro de una generación).

### Paso 4 — Identificación de mensajes relacionados con tickets existentes

Para cada mensaje candidato, el informe clasifica:

| Categoría | Criterio | Acción prevista |
| :--- | :--- | :--- |
| **Respuesta a ticket** | Asunto contiene `TCK-XXXX` **y** ese folio existe en `tickets` | **Comentario** (no ticket nuevo). Si el ticket está `cerrado` ≤30 días → además **reabre** |
| **Referencia a ticket inexistente** | Asunto contiene `TCK-XXXX` pero el folio no existe | **Ticket nuevo** (con la referencia en la descripción) |
| **Respuesta sin hilo** | Asunto `Re:` + `ticket tck-`, sin folio resoluble | **Omitido** (regla I1) |
| **Notificación del sistema** | Asunto con `ticket tck-` + (`asignado`\|`actualizado`\|`cerrado`\|`nuevo comentario`) | **Omitido** (regla I1) |
| **Solicitud nueva** | Sin `TCK-XXXX` en el asunto | **Ticket nuevo** |

**Cruce con la BD:** el informe lista, por folio, el `ticket_number`, `status`,
`closed_at`, `days_closed` y la acción prevista. Esto permite **revisar manualmente**
qué mensajes «reabrirán» tickets antes de autorizar.

### Paso 5 — Detección de posibles duplicados

| Comprobación | Cómo |
| :--- | :--- |
| Duplicado por `Message-ID` ya procesado | `imap_processed_messages.message_id` (tabla vacía al inicio → 0) |
| Duplicado por UID ya registrado | `imap_processed_messages` con `(mailbox, uidvalidity, uid)` |
| Duplicado por **ticket ya existente con el mismo `email_id:`** | `tickets.description ILIKE '%email_id:%'` — **reproduce el mecanismo actual** del canal Resend, para que el informe muestre los 3 tickets existentes (TCK-000001, TCK-000004, TCK-000010) |
| Duplicado por remitente + asunto idénticos | Heurística: mismo `From` + mismo `Subject` normalizado → **marcar como «revisar»**, no eliminar |
| Mensaje ya enviado por el propio sistema | `From` ∈ `SYSTEM_EMAILS` → **omitido** |
| Newsletter / bulk | `List-Id` / `List-Unsubscribe` / `Precedence: bulk` → **omitido** |

**Salida del paso:** una lista de mensajes marcados como **«revisar manualmente»**, que
el operador decide antes de la inicialización.

### Paso 6 — Exclusión de mensajes históricos que no deben importarse

**Se excluyen (marcados `omitido_historico`, sin ticket):**

| Regla | Justificación |
| :--- | :--- |
| Todo UID anterior a la fecha de corte | Fuera del alcance temporal |
| `From` ∈ `SYSTEM_EMAILS` | Correo propio del sistema |
| Newsletter / bulk (`List-*`, `Precedence: bulk`) | No es una solicitud |
| Sin cuerpo útil (texto plano vacío, sin adjuntos, sin `TCK-`) | No genera información |
| Tamaño > 25 MB | Riesgo de memoria; se registra el motivo |
| Ya representado por un ticket existente (mismo `email_id:`) | Duplicado |

**No se excluyen (se procesarán tras la inicialización):** los correos posteriores a la
fecha de corte que no caigan en ninguna regla de exclusión.

### Paso 7 — Informe previo a cualquier inicialización

**El informe es un artefacto revisable** que debe aprobarse explícitamente. Estructura:

```json
{
  "mailbox": "INBOX",
  "uidvalidity": 1676679274,
  "uidnext_observed": 12345,
  "exists_total": 6829,
  "since": "2026-11-01",
  "candidatos": {
    "search_since": 412,
    "search_tck": 38,
    "union": 447
  },
  "rango_uids": { "min": 11898, "max": 12344 },
  "clasificacion": {
    "respuesta_a_ticket": 38,
    "referencia_ticket_inexistente": 3,
    "solicitud_nueva": 251,
    "omitido_notificacion_sistema": 12,
    "omitido_respuesta_sin_hilo": 7,
    "omitido_remitente_sistema": 44,
    "omitido_newsletter": 61,
    "omitido_sin_contenido": 18,
    "revisar_manualmente": 13
  },
  "tickets_afectados": [
    { "ticket_number": "TCK-000010", "status": "cerrado", "days_closed": 3,
      "accion": "comentario + reapertura" }
  ],
  "duplicados_detectados": {
    "por_message_id": 0,
    "por_uid": 0,
    "por_email_id_en_tickets": 1,
    "mismo_remitente_y_asunto": 13
  },
  "estimacion_tickets_nuevos": 254,
  "estimacion_comentarios": 38,
  "estimacion_reaperturas": 2,
  "requiere_aprobacion": true
}
```

**Regla dura:** el informe se genera con `mode='report'` y **no habilita nada**. La
inicialización real (`mode='init'`) es un comando **distinto** que exige el informe
aprobado.

## 4.3 Etapa 4-C — Auditoría de deriva de esquema (por N2)

Antes de activar, comparar el esquema real contra las migraciones registradas:

```sql
-- Detectar tablas/columnas que las migraciones dicen haber creado pero no existen
SELECT version, name FROM supabase_migrations.schema_migrations
WHERE version NOT IN (
  -- el conjunto que se haya verificado manualmente
) ORDER BY version;
```

El objetivo es listar **toda** la divergencia (no solo R5), porque R5 demostró que el
historial de migraciones no refleja el esquema. Sin esta auditoría, podría haber otros
defectos latentes que solo se manifiesten en el canal IMAP.

**Entregable:** una lista de divergencias encontradas y su clasificación (¿afecta al
lector IMAP? ¿afecta a otro módulo?).

## 4.4 Etapa 4-D — Pruebas de regresión sobre el canal Resend

| # | Prueba | Esperado |
| :--- | :--- | :--- |
| T4.1 | Golden master (Etapa 1) sigue pasando | Sin cambios |
| T4.2 | El canal Resend crea tickets tras las Etapas 0-3 | Verificado con correo de prueba autorizado |
| T4.3 | `service_role` puede insertar en comentarios/historial/adjuntos | T0.2-T0.5 |

## 4.5 Impacto, pruebas, riesgos y reversión de la Etapa 4

### Impacto

| Ámbito | Impacto |
| :--- | :--- |
| Esquema | Ninguno |
| Datos | **Ninguno**, salvo la fila de `imap_run_log` de los ensayos |
| Producción | Un despliegue de `poll-imap-tickets` (autorización específica) |

### Riesgos

| # | Riesgo | Severidad | Mitigación |
| :--- | :--- | :--- | :--- |
| R4-1 | El `dry-run` descarga 6 829 mensajes y agota el tiempo de ejecución | 🟠 Medio | El `dry-run` **cuenta primero** (`UID SEARCH` sin `FETCH`) y solo descarga los candidatos del rango seleccionado; lote acotado con paginación |
| R4-2 | El informe identifica mal los mensajes «a reabrir» | 🟠 Medio | El informe muestra el detalle por folio; revisión humana obligatoria |
| R4-3 | La auditoría de deriva encuentra **más** defectos | 🟠 Medio | Es el objetivo de la auditoría. Se detiene la activación si hay defects que afecten al canal IMAP |

### Criterios de aceptación

| # | Criterio |
| :--- | :--- |
| E4-AC1 | T4.1 – T4.3 pasan |
| E4-AC2 | V4.1 – V4.5 (verificaciones del ensayo) |
| E4-AC3 | El informe generado está completo y es legible |
| E4-AC4 | La auditoría de deriva está documentada |
| E4-AC5 | **Ninguna fecha de corte está fijada** hasta que el usuario la autorice |

### Reversión

Borrar la función desplegada (`supabase functions delete poll-imap-tickets`) y borrar
las filas de `imap_run_log` de los ensayos. Las tablas quedan inertes.

---

# ETAPA 5 — Activación controlada y Cron

## Objetivo

Activar el procesamiento automático de forma controlada y reversible.

> **Fuera del alcance de esta entrega.** Requiere autorización explícita y separada.

## 5.1 Secuencia de activación (gradual)

| Fase | Acción | Duración | Reversión |
| :--- | :--- | :--- | :--- |
| 5.a | **Inicialización** con la fecha de corte aprobada: `mode='init'` | 1 ejecución | `DELETE FROM imap_processed_messages WHERE outcome='omitido_historico'` + reset del cursor |
| 5.b | **Primeras pasadas manuales**: `mode='poll'` con `limit=5` | 3-5 ejecuciones | Detener; el cursor conserva lo hecho |
| 5.c | Verificación de los tickets creados | 1 revisión | (los tickets se revierten a mano si aplica) |
| 5.d | **Cron cada 10 min** | — | `cron.unschedule` |
| 5.e | Primeras 24 h en modo `poll` con `limit=25` | 24 h | `cron.unschedule` |
| 5.f | Límite normal | — | — |

## 5.2 Cron (patrón idéntico al ya usado en el proyecto)

```sql
-- following el patrón de 20261214000000_resumen_itsm_cron_vault.sql
SELECT cron.schedule(
  'poll-imap-tickets',
  '*/10 * * * *',
  $job$
  DO $inner$
  DECLARE
    base_url TEXT := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='resumen_itsm_base_url' LIMIT 1);
    srv_key  TEXT := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='imap_service_role_key' LIMIT 1);
  BEGIN
    IF base_url IS NULL OR srv_key IS NULL THEN
      RAISE NOTICE 'poll-imap-tickets omitido: faltan secretos en vault';
      RETURN;
    END IF;
    PERFORM net.http_post(
      url := base_url || '/functions/v1/poll-imap-tickets',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'Authorization','Bearer ' || srv_key
      ),
      body := jsonb_build_object('mode','poll','limit',25)
    );
  END $inner$;
  $job$
);
```

**Secretos en Vault** (a crear, fuera de migraciones):
- `imap_service_role_key` → la `service_role` del proyecto.

> Nota: el cron existente usa la **anon key** porque esas funciones tienen
> `verify_jwt = false`. El lector IMAP tiene `verify_jwt = true` → **requiere
> `service_role` o un JWT de admin**, no la anon key. Por eso se necesita un secreto
> nuevo en Vault.

## 5.3 Criterios de aceptación de la Etapa 5

| # | Criterio |
| :--- | :--- |
| E5-AC1 | Tras 5.b, se crearon tickets **correctos** y verificados |
| E5-AC2 | Los flags del buzón no cambian |
| E5-AC3 | Reejecutar el mismo tramo **no** crea tickets duplicados |
| E5-AC4 | `imap_run_log` muestra ejecuciones sin solapamiento |
| E5-AC5 | `consecutive_errors` = 0 tras 24 h |
| E5-AC6 | El cron se puede desprogramar en 1 comando |

## 5.4 Reversión

```sql
SELECT cron.unschedule('poll-imap-tickets');
-- Opcional: pausar sin desprogramar
UPDATE public.imap_sync_cursor SET initialized = false WHERE mailbox = 'INBOX';
```

---

## Resumen de dependencias entre etapas

```
Etapa 0-A (GRANT service_role) ──┐
                                  ├──► Etapa 2 (tablas + RPC) ──┐
Etapa 0-B (esquema adjuntos) ────┘                              │
                                                                 ├──► Etapa 3 ──► Etapa 4 ──► Etapa 5
Etapa 1 (extracción _shared) ────────────────────────────────────┘
```

| Etapa | Puede empezar cuando… | Bloquea a… |
| :--- | :--- | :--- |
| 0-A | Inmediato | 2, 3 |
| 0-B | Inmediato | 3 (adjuntos) |
| 1 | Inmediato (independiente de 0) | 3 (reutiliza `ticket-ingesta.ts`) |
| 2 | 0-A completada | 3 |
| 3 | 0, 1, 2 completadas | 4 |
| 4 | 3 completada y desplegada (con autorización) | 5 |
| 5 | 4 superada + fecha de corte autorizada | — |

---

## Estado de Git y confirmación de no-modificación

### Estado de Git

```
rama: feature/imap-connectivity-test

Archivos nuevos (sin seguimiento):
  ?? docs/imap-recepcion-incremental.md     ← documento de la entrega anterior
  ?? docs/imap-recepcion-nativa-itsm.md      ← documento de la entrega anterior

Modificados (preexistentes, ajenos a este trabajo):
  M e2e/statistics-helpdesk-animation.e2e.ts
  M rust/HANDOFF.md
  M rust/MAP.md
  M rust/app/src/components/ui/select.rs
  M rust/app/target/…                          ← artefactos de compilación de Rust

Sin commits. Sin push. Sin staging.
```

> Las modificaciones en `rust/` y `e2e/` son **preexistentes y ajenas** a este proyecto de
> integración IMAP: pertenecen a un trabajo de portabilidad a Rust en curso. **No se
> tocaron** en esta fase ni en las anteriores.

### Confirmación de no-modificación

| Recurso | Verificado | Resultado |
| :--- | :--- | :--- |
| Tablas creadas en producción | `pg_class` filtrado por `imap%` | **0** |
| Filas en `tickets` | `SELECT count(*)` | **10** (sin cambios) |
| Filas en `ticket_comments` | `SELECT count(*)` | **18** (sin cambios) |
| Filas en `ticket_history` | `SELECT count(*)` | **56** (sin cambios) |
| Filas en `ticket_attachments` | `SELECT count(*)` | **0** (sin cambios) |
| Filas en `helpdesk_clients` | `SELECT count(*)` | **0** (sin cambios) |
| Filas en `contacts` | `SELECT count(*)` | **3** (sin cambios) |
| Esquema de `ticket_attachments` | `information_schema.columns` | **7 columnas, sin cambios** |
| Permisos de `service_role` | `information_schema.table_privileges` | **Sin cambios** |
| Edge Functions desplegadas | `list_edge_functions` | **Sin cambios** (44 funciones, ninguna nueva) |
| Jobs de `pg_cron` | `cron.job` | **2 jobs, sin cambios** |
| Secretos de Supabase | No leídos ni modificados | **Sin cambios** |
| Correos descargados | Ninguna sesión IMAP autenticada abierta | **0** |
| Tickets creados | `SELECT count(*)` | **0 nuevos** |
| Migraciones aplicadas | `supabase_migrations.schema_migrations` | **Sin cambios** |
| Commits / push | `git log` / `git status` | **Ninguno** |

### Nota sobre las consultas IMAP

Las únicas sesiones IMAP abiertas en esta fase fueron **sin autenticar** (`CAPABILITY`,
`NOOP` y `EXAMINE` fallido por falta de credenciales). **No se descargó ningún correo**,
no se leyó ningún mensaje y no se marcó ningún flag. El conteo de 6 829 mensajes y el
`UIDVALIDITY` provienen de la Edge Function `imap-connectivity-test` ya desplegada en la
Fase 1.

---

## Decisiones que siguen abiertas

| # | Decisión | Estado | Recomendación |
| :--- | :--- | :--- | :--- |
| **P3** | ¿Añadir `tickets.source_ref` + índice único? | ⏸️ | **Sí** — idempotencia a nivel de BD. Si se aprueba, la RPC de §2.3 debe incluirlo. |
| **P4** | ¿Fecha de corte? | ⏸️ No autorizada | **Elige tú** con el informe de la Etapa 4-B (paso 3) como insumo. |
| **P6** | ¿Frecuencia del cron? | ⏸️ | 10 minutos (sugerido) |
| **P7** | ¿Límite de lote / tamaño? | ⏸️ | 25 mensajes por pasada, 25 MB por mensaje |
| **P8** | ¿Filtro anti-spam en la v1? | ⏸️ | **Sí**, mínimo: remitente bloqueado + `List-*` |
| **P9** | ¿Corregir `channel='manual'` en el canal Resend? (§1.5, I3) | ⏸️ | **No** en el refactor (cambia el comportamiento existente). Propuesta como cambio **separado y explícito** en una etapa opcional, o dejarlo como está. |
| **P10** | ¿Etapa opcional: extraer el paso 18 (hilo por `TCK-`) al módulo compartido? | ⏸️ | **Sí**, pero en un commit **separado** del refactor principal, para que la reversión sea granular (§Etapa 1-C). |
