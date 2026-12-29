# Integración nativa de recepción de correos IMAP — Documento técnico

**Proyecto:** ITSM — Gestión de Servicios de TI (Komanda)
**Supabase project ref:** `rpcivoqkuwwkyfmqprcz`
**Cuenta IMAP:** `soporte@komanda.mx` · `mail.komanda.mx:993` · TLS
**Estado:** auditoría y diseño. **Ningún cambio aplicado.**
**Fecha:** 2026-12-23

---

## 1. Diagnóstico de arquitectura actual

### 1.1 Estructura del proyecto

```
src/
  components/helpdesk/   31 componentes (CreateTicketDialog, TicketComments,
                         TicketAttachments, TicketStatusSelect, TicketSidebar…)
  pages/helpdesk/        Tickets · TicketDetail · Knowledge · News · Newsletters
  services/              55+ servicios (ticketCrud, ticketComment, ticketHistory,
                         ticketAttachment, ticketPriority, ticketEmailSettings…)
  repositories/          BaseRepository · HelpdeskClient · Profile · Purchase
  types/helpdesk.ts      Tipos de dominio del módulo
  schemas/               Validación (zod)
supabase/
  functions/             44 Edge Functions
  migrations/            Migraciones SQL (convención <timestamp>_<slug>.sql)
```

**Patrón de datos:** la app habla con Postgres **directamente** vía `supabase-js`
(queries dentro de los servicios), no por RPC, salvo para lógica de negocio que necesita
`SECURITY DEFINER` (`calculate_ticket_priority`, `portal_can_view_ticket`, etc.).
Las reglas de acceso viven en **RLS de Postgres**, no en la app.

### 1.2 Módulo Help Desk — modelo de datos

#### `tickets` (tabla central, 30 columnas)

```
id uuid PK (gen_random_uuid)
ticket_number varchar NOT NULL   ← trigger generate_ticket_number_trigger
title varchar NOT NULL
description text NOT NULL
description_html text             ← cuerpo HTML original (post-migrate 20261222)
status ticket_status NOT NULL DEFAULT 'nuevo'
priority ticket_priority NOT NULL DEFAULT 'media'
category_id uuid → ticket_categories(id)
client_id uuid → helpdesk_clients(id)            [legacy]
contact_id uuid → contacts(id) ON DELETE SET NULL [B2B]
branch_id uuid → branches(id) ON DELETE SET NULL  [B2B]
assigned_to uuid → profiles(id)
created_by uuid → profiles(id)
asset_id uuid → assets(id) ON DELETE SET NULL
sender_email text                                 ← email tickets
sender_name text
channel text DEFAULT 'manual'                      ← 'email' | 'manual' | 'phone'
policy_tier_snapshot text → policy_plans(code)
calculated_priority text                           ← P1_CRITICAL…P4_LOW
sla_due_at timestamptz
requires_admin_clearance boolean
incident_severity text
categoria_sugerida_id uuid
created_at / updated_at / closed_at / merged_into / merged_at
```

**ENUMs verificados en Postgres:**
- `ticket_status`: `sin_asignar` · `nuevo` · `abierto` · `pendiente` · `cerrado`
- `ticket_priority`: `baja` · `media` · `alta` · `critica`

**Triggers verificados:**
| Trigger | Momento | Función |
| :--- | :--- | :--- |
| `generate_ticket_number_trigger` | BEFORE INSERT | `generate_ticket_number()` → `'TCK-' || LPAD(nextval('ticket_number_seq'), 6, '0')` |
| `update_tickets_updated_at` | BEFORE UPDATE | `update_updated_at_column()` |

> **Implicación decisiva:** el folio es de **fuente única** (secuencia `ticket_number_seq`,
> `last_value = 10`). El lector IMAP **no debe calcular folios**: inserta y lee
> `ticket_number` de la fila devuelta.

#### Tablas de soporte y relaciones

| Tabla | Rol | FK desde `tickets` |
| :--- | :--- | :--- |
| `profiles` | Usuarios internos; `role ∈ (admin, owner, tecnico, …)` | `assigned_to`, `created_by` |
| `helpdesk_clients` | Cliente legacy (`full_name`, `email`) | `client_id` (RESTRICT) |
| `contacts` | Contacto B2B (`email`, `is_active`, `account_id`) | `contact_id` (SET NULL) |
| `branches` | Sucursal (`account_id`, `operational_status`) | `branch_id` (SET NULL) |
| `accounts` / `service_policies` / `policy_plans` | Tenant, póliza, plan | vía `policy_tier_snapshot` |
| `ticket_categories` | Categorías con `keywords[]` | `category_id` |
| `ticket_comments` | Conversación (`comment`, `is_internal`, `user_id`) | `ticket_id` (CASCADE) |
| `ticket_history` | Auditoría (`accion`, `actor_tipo`, `metadata jsonb`) | `ticket_id` (CASCADE) |
| `ticket_attachments` | Adjuntos | `ticket_id` (CASCADE) |
| `assets` | Activos tiedos al ticket | `asset_id` (SET NULL) |

**Restricciones de dominio ya prepared para el canal de correo** (verificadas en BD):

```sql
CHECK (accion IN ('creado','comentario','asignacion','estatus','categoria','prioridad',
                   'cliente','activo','adjunto','fusion','reapertura','edicion'))
CHECK (actor_tipo IN ('usuario','sistema','email'))
```

`'email'` (actor), `'adjunto'` y `'reapertura'` (acciones) **ya están permitidos**.
El modelo de datos **no requiere migración** para soportar el canal IMAP.

#### Estados y prioridades

- `status` inicial: `"nuevo"` (sin asignar) o `"abierto"` (con `assigned_to`) —
  exactamente la regla de `ticketCrudService.createTicket` (L276).
- `priority` es **legacy**: el modelo vigente usa `calculated_priority` (P1–P4) +
  `sla_due_at`, calculados por `calculate_ticket_priority(branch_id, severity)`.
- El `CreateTicketDialog` del frontend fija `priority: "media"` explícitamente
  ("legacy field, not used for new model"). **El lector IMAP debe hacer lo mismo.**

#### Asignación de responsables

`tickets.assigned_to` → `profiles.id`. No hay tabla de asignación aparte; el flujo de
asignación usa `ticket_history` con `accion='asignacion'`. Los roles que reciben push de
correos nuevos son `profiles.role IN ('admin','owner')`.

#### Sistema de comentarios y respuestas

- `ticket_comments`: `user_id` nullable (FK `profiles`), `is_internal` boolean.
  Un `user_id = NULL` + `actor_tipo='email'` en `ticket_history` es el patrón ya usado
  para entrada por correo.
- **Hilo existente:** `receive-ticket-email` busca `TCK-(\d{4,10})` en el asunto y, si
  encuentra el ticket, inserta un comentario en vez de crear uno nuevo. Si el ticket
  está `cerrado` hace ≤30 días, **reabre** (`accion='reapertura'`); si >30 días, crea
  ticket nuevo referenciando el anterior.

#### Manejo de archivos adjuntos

**Bucket `ticket-attachments`** (verificado): `public = false`, `file_size_limit = NULL`
(sin tope), `allowed_mime_types = NULL` (sin restricción de tipo).

Flujo de referencia (`ticketAttachmentService`):
```
1. Sanitizar nombre + Date.now() → ruta tickets/<ticketId>/<nombre>
2. supabase.storage.from("ticket-attachments").upload(ruta, bytes)
3. INSERT en ticket_attachments (ticket_id, file_path, file_name, file_type, file_size,
                                 storage_backend, external_url)
4. INSERT en ticket_history (accion='adjunto', metadata={canal, file_name, file_size, backend})
```

**Backend dual**: Cloudinary (preferido, con firma vía `get-cloudinary-signature`) →
fallback a Supabase Storage. La Edge Function `receive-ticket-email` usa
`_shared/cloudinary-upload.ts` directamente (Basic Auth `api_key:api_secret`).

> **⚠ Hallazgo crítico (esquema real ≠ código).** En producción, `ticket_attachments`
> **no tiene** las columnas `storage_backend` ni `external_url`, aunque:
> - el código las escribe (`receive-ticket-email` L1297-1298, `ticketAttachmentService` L73-74),
> - las migraciones `20260922054930_cloudinary_backend.sql` y
>   `20260922051053_ticket_attachments_r2_backend.sql` las crean.
>
> La tabla está **vacía (0 filas)**, así que el bug no se ha manifesto. Es el mismo
> tipo de deriva que corrigió `20261214000001_resumen_itsm_service_role_grants.sql`.
> **Debe resolverse antes de activar el lector.**

### 1.3 Reglas de permisos y RLS (verificadas)

| Tabla | Políticas |
| :--- | :--- |
| `tickets` | `Admins can manage all tickets` (ALL, `is_admin()`) · `Portal: staff ve todo, clientes solo sus tickets` (SELECT) · `Portal: cliente reabre su ticket cerrado` (UPDATE) |
| `ticket_comments` | `Admins can delete/update` · `Portal: staff ve todos, cliente solo su conversación pública` (SELECT) · `Portal: staff y cliente comentan en sus tickets` (INSERT) |
| `ticket_attachments` | `Admins can delete/update` · `Portal: staff y cliente suben/ven adjuntos` |
| `ticket_history` | (solo `service_role` en la práctica) |
| `helpdesk_clients` | `Admins can manage` · `Authenticated users can view` · `Portal: staff/cliente` |
| `contacts` | `Admins can manage` · `Authenticated users can view active contacts` (`is_active = true`) |

**Función `public.is_admin()`** (`SECURITY DEFINER`, `STABLE`):
```sql
SELECT EXISTS (SELECT 1 FROM public.profiles p
               WHERE p.id = auth.uid() AND p.role IN ('admin','owner'))
```

**`service_role` omite RLS.** El control de acceso real para las Edge Functions está en
la propia función, mediante `_shared/edge-auth.ts` → `autorizarLlamada()`:
- `service_role` → autorizado (invocación interna).
- `authenticated` → valida contra Auth con `getUser()` (detecta tokens revocados).
- `anon` → **rechazado** (la anon key es pública: no protege nada).

> **⚠ Hallazgo crítico (permisos).** `service_role` **no tiene** `SELECT`/`INSERT` sobre
> `ticket_comments`, `ticket_history`, `ticket_attachments`, `contacts` ni
> `helpdesk_clients` — solo `REFERENCES, TRIGGER, TRUNCATE` (heredado de la restauración).
> Comprobado en `information_schema.table_privileges`:
>
> | Tabla | `service_role` actual | Necesario para el lector IMAP |
> | :--- | :--- | :--- |
> | `tickets` | ✅ CRUD completo | ok |
> | `ticket_comments` | ❌ solo REFERENCES | SELECT, INSERT |
> | `ticket_history` | ❌ solo REFERENCES | SELECT, INSERT |
> | `ticket_attachments` | ❌ solo REFERENCES | SELECT, INSERT |
> | `contacts` | ❌ solo REFERENCES | SELECT |
> | `helpdesk_clients` | ❌ solo REFERENCES | SELECT |
> | `ticket_categories` | ✅ CRUD | ok |
> | `profiles` | ✅ CRUD | ok |
> | `ticket_email_settings` | ✅ SELECT | ok |
>
> Sin estos `GRANT`, la Edge Function fallaría **en silencio** (PostgREST devuelve
> error 403/401, no un mensaje útil). Es exactamente lo que corrigió
> `20261214000001_resumen_itsm_service_role_grants.sql` para otros módulos.

### 1.4 Edge Functions existentes (44)

| Función | `verify_jwt` | Relación con el canal de correo |
| :--- | :--- | :--- |
| `imap-connectivity-test` | `true` | **Validación de conectividad ya en producción** |
| `receive-ticket-email` | `false` | **Pipeline actual de entrada por correo** (webhook Resend) |
| `send-ticket-email` | `true` | Salida: acuse, respuestas, cierre |
| `auth-request-code` | `false` | Login ITSM por OTP |
| `create-portal-ticket` | `true` | Alta desde el portal del cliente |
| `get-cloudinary-signature` | `false` | Firma de subida a Cloudinary |
| `classify-ticket` | `false` | Clasificación por IA (paralelo) |
| `send-push-notification` | `true` | Notificación push a admins |

### 1.5 Integración de correo actual — el hallazgo que condiciona el diseño

**El sistema NO recibe correo por IMAP hoy.** El pipeline vigente es:

```
Cliente envía a <dirección en inbound.komanda.mx>
        │
        ▼  (MX → receive.forge.rmta.net — Resend Inbound)
   Webhook JSON  →  receive-ticket-email  →  INSERT tickets
```

**Evidencia (DNS real, consultado vía DoH):**

```
komanda.mx         MX  →  mail.komanda.mx.        (prio 0,  3.22.92.234 — Hestia/MexDevelop)
inbound.komanda.mx MX  →  receive.forge.rmta.net.  (prio 10 — Resend Inbound)
komanda.mx         NS  →  ns1..ns4.mexdevelop.com
komanda.mx         TXT →  v=spf1 a mx ip4:3.22.92.234 -all
```

Y en el código, `receive-ticket-email` consume `emailData.email_id` / `message_id` de
**Resend** y consulta `api.resend.com/emails/receiving/{id}`.

**Consecuencia arquitectónica:** el lector IMAP es un **canal de entrada nuevo y
paralelo**, no una reescritura del existente. Esto es una ventaja (no se toca el flujo
productivo) y una responsabilidad (evitar que el mismo correo llegue por ambos canales).

**Flujo de salida (ya existente, no se toca):**
```
send-ticket-email  →  Resend  →  From: soporte@komanda.mx
                                      Reply-To: soporte@inbound.komanda.mx
```
Como el `Reply-To` apunta a `inbound.komanda.mx` (Resend), **las respuestas de los
clientes NO regresan a `mail.komanda.mx`**. El buzón IMAP contiene correo *humano* y
*directo*, no el hilo de respuestas del Help Desk.

### 1.6 Verificación de supuestos del enunciado

| Supuesto | Verificación | Resultado |
| :--- | :--- | :--- |
| `soporte@komanda.mx` es la cuenta IMAP | Banner IMAP + secreto `IMAP_USERNAME` | ✅ Confirmado |
| `mail.komanda.mx:993` con TLS | `openssl s_client` | ✅ TLS 1.3, `AES_256_GCM_SHA384`, cert `CN=mail.komanda.mx` (LE) |
| 6 829 mensajes, UIDVALIDITY 1676679274 | `imap-connectivity-test` | ✅ Confirmado |
| Capacidades IMAP | `CAPABILITY` | `IMAP4rev1 SASL-IR LOGIN-REFERRALS ID ENABLE IDLE LITERAL+ AUTH=PLAIN AUTH=LOGIN` — **sin `UIDPLUS`, sin `QRESYNC`** |
| Existe integración con FreeScout | Búsqueda en `src/`, `supabase/`, migraciones | ❌ **No existe ninguna referencia.** No se introduce ninguna. |
| ¿Existe ya una tabla de cursor/mensajes IMAP? | `pg_class` filtrado por `%imap% %mail% %sync% %cursor% %uid% %inbox%` | ❌ **No existe.** Solo `ticket_email_settings` y `factura_email_destinatarios` (sin relación). |
| ¿Existe tabla reutilizable para el cursor? | `module_settings` | ⚠ Es key-value con `habilitado boolean` — **no sirve** para un cursor con UID/UIDVALIDITY tipados. |

### 1.7 Puntos de extensión identificados

| # | Punto de extensión | Ubicación | Uso |
| :--- | :--- | :--- | :--- |
| **E1** | `tickets.channel = 'email'` | `src/types/helpdesk.ts` (`TicketChannel`) | **Ya existe** el valor `'email'` en el tipo. No requiere migración. |
| **E2** | `ticket_history.actor_tipo = 'email'` | CHECK constraint | **Ya existe**. Patrón de auditoría del canal. |
| **E3** | `ticket_history.accion ∈ {'adjunto','reapertura','comentario'}` | CHECK constraint | **Ya existen** las acciones necesarias. |
| **E4** | `public.calculate_ticket_priority(branch_id, severity)` | RPC | Reutilizar para SLA/prioridad, igual que el Portal. |
| **E5** | `public.get_contact_accessible_branches(contact_id)` | RPC | Reutilizar para elegir sucursal/póliza. |
| **E6** | `_shared/edge-auth.ts` → `autorizarLlamada()` | Módulo compartido | Autorización de la nueva función (rechaza `anon`). |
| **E7** | `_shared/cloudinary-upload.ts` | Módulo compartido | Subida de adjuntos (Cloudinary → fallback Storage). |
| **E8** | `_shared/ticket-email-settings.ts` | Módulo compartido | Respetar `envio_recepcion` / `envio_respuesta` / `envio_cierre`. |
| **E9** | `_shared/ticket-email.ts` | Módulo compartido | Render del acuse de recepción. |
| **E10** | Bucket `ticket-attachments` | Supabase Storage | Subida de adjuntos (privado, sin tope configurado). |
| **E11** | `public.is_admin()` | RPC | RLS de las tablas nuevas. |
| **E12** | `pg_cron` + `pg_net` + `vault.decrypted_secrets` | Postgres | Programación. **Ya en uso** por 2 jobs activos. |
| **E13** | `generate_ticket_number_trigger` | Postgres | Folio de fuente única. |

---

## 2. Arquitectura propuesta

### 2.1 Principios

1. **Reutilización estricta.** No se crea un segundo sistema de tickets. El lector IMAP
   inserta en `tickets`, comenta en `ticket_comments`, registra en `ticket_history` y
   adjunta en `ticket_attachments` — **las mismas tablas y las mismas columnas** que usa
   el frontend y el Portal.
2. **No tocar el flujo actual.** `receive-ticket-email` (Resend) y `send-ticket-email`
   quedan **intactos**. El lector IMAP es un canal adicional.
3. **Solo lectura del buzón.** `EXAMINE` + `BODY.PEEK[]`. Nunca `STORE`/`EXPUNGE`/`MOVE`.
4. **Idempotencia por estado persistido**, no por heurística de texto.
5. **Atomicidad ticket + registro del mensaje** en una sola transacción.
6. **Fallo explícito.** Si una etapa falla, el mensaje se marca `error` y el cursor
   **no avanza**.

### 2.2 Componentes

```
                        ┌───────────────────────────────────────────────┐
                        │  Buzón IMAP: mail.komanda.mx:993 (TLS)        │
                        │  soporte@komanda.mx · UIDVALIDITY 1676679274   │
                        │  6 829 mensajes (histórico — NO se importa)    │
                        └───────────────────┬───────────────────────────┘
                                            │
                       ┌────────────────────▼────────────────────┐
   [nuevo]             │  Edge Function: poll-imap-tickets          │
                       │  • verify_jwt = true                       │
                       │  • autorizarLlamada() → service_role|admin │
                       │  • Cliente IMAP mínimo (connectTls)         │
                       │  • EXAMINE → UID SEARCH → UID FETCH PEEK   │
                       │  • Parser MIME (headers, texto, adjuntos)  │
                       └────────────────────┬────────────────────┘
                                            │
                        ┌───────────────────▼───────────────────────┐
   [nuevo]             │  _shared/ticket-ingesta.ts  (nuevo)        │
                       │  Lógica de negocio reutilizada del canal  │
                       │  Resend, parametrizada por origen (imap)   │
                       └────────────────────┬───────────────────────┘
                                            │
        ┌───────────────────────────────────┼───────────────────────────────┐
        ▼                                   ▼                               ▼
┌──────────────────┐            ┌──────────────────────┐          ┌─────────────────┐
│ tickets          │            │ ticket_comments      │          │ ticket_attachments│
│ ticket_history   │            │ ticket_history       │          │ ticket_history   │
│ (canal='email')  │            │ (actor_tipo='email') │          │ (accion=adjunto)│
└──────────────────┘            └──────────────────────┘          └─────────────────┘
        ▲
        │ memoria del cursor y bitácora
┌───────┴──────────────────────────────────────────────────────────┐
│  public.imap_sync_cursor        (cursor UID/UIDVALIDITY)         │
│  public.imap_processed_messages (registro idempotente)          │
│  public.imap_run_log            (bitácora de ejecuciones)       │
└─────────────────────────────────────────────────────────────────┘

  Programación (fase posterior, NO en este trabajo):
    pg_cron → pg_net → POST /functions/v1/poll-imap-tickets
              (Authorization: Bearer <service_role desde vault>)
              — patrón idéntico a send-weekly-summary / send-monthly-report
```

### 2.3 Newtons de la Edge Function

| Decisión | Valor | Justificación |
| :--- | :--- | :--- |
| Nombre | `poll-imap-tickets` | Consistente con `process-scheduled-newsletters` |
| `verify_jwt` | `true` | El gateway valida la firma; `autorizarLlamada()` valida el rol |
| Rol admitido | `service_role` (cron) **o** `admin`/`owner` (disparo manual) | Reutiliza `_shared/edge-auth.ts`; `anon` se rechaza |
| Método | `POST` | Sin efectos en GET |
| Cuerpo | `{ since?, limit?, mode? }` | `mode` ∈ `poll` (default) \| `dry-run` \| `init` |
| Secrets | `IMAP_HOST`, `IMAP_PORT`, `IMAP_USERNAME`, `IMAP_PASSWORD` | **Ya existentes.** No se crean ni se modifican |
| Timeout | ≤ 120 s por ejecución | Lote acotado (por defecto 25 mensajes) |

### 2.4 Secuencia de comandos IMAP

```
a001 CAPABILITY                        → detectar ENABLE / UIDPLUS / QRESYNC (dinámico)
a002 LOGIN "usuario" "clave"           → autenticación (TLS implícito en 993)
a003 EXAMINE "INBOX"                   → solo lectura; leer UIDVALIDITY, UIDNEXT, EXISTS
a004 UID SEARCH UID <last+1>:*         → candidatos por UID (rango acotado)
a005 UID FETCH <set> (BODY.PEEK[])     → contenido SIN marcar \Seen
a006 LOGOUT                            → cierre limpio
```

**Decisiones justificadas:**

- **`EXAMINE` y no `SELECT`.** El servidor mantiene la sesión read-only y **rechaza**
  `STORE`, `COPY`, `MOVE` y `EXPUNGE`. La garantía la da el servidor, no el cliente.
- **`BODY.PEEK[]` y no `BODY[]`.** `BODY[]` es atómico a `+FLAGS (\Seen)`. `PEEK` deja
  el flag intacto. Requisito explícito del enunciado.
- **`UID SEARCH` y no `SEARCH ALL`.** El rango `<last+1>:*` está indexado por UID.
  Un `SEARCH ALL` sobre 6 829 mensajes es inviable y traería histórico.
- **`UID` y no números de secuencia.** Los números de secuencia se reasignan cuando el
  buzón se compacta; los UID no (dentro de una generación `UIDVALIDITY`).
- **`UIDVALIDITY` + `UID`** como identidad. El UID solo es único dentro de una
  generación; el par es la clave real (RFC 3501 §2.3.1.1).

**Detección dinámica de capacidades:** el banner pre-login **no** anuncia `UIDPLUS` ni
`QRESYNC`. El diseño **no depende de ellas**. Si tras `LOGIN` el servidor anuncia
`UIDPLUS`, puede usarse `UID FETCH ... (UIDPLUS)` para validar rangos — mejora
opcional, nunca requisito.

### 2.5 Estrategia de cursor: `UIDVALIDITY` + `UIDNEXT`

El cursor tiene **tres responsabilidades distintas**, y confundirlas es el error
clásico de los lectores IMAP:

| Campo | Significado | Para qué sirve |
| :--- | :--- | :--- |
| `uidvalidity` | Generación del buzón | **Detectar reset.** Si cambia, los UID previos son inservibles. |
| `last_processed_uid` | Último UID **confirmado** (procesado con éxito y registrado) | Punto de reanudación exacto. |
| `uidnext_observed` | `UIDNEXT` anunciado por el servidor en el último `EXAMINE` | **Señal de salud**: "hay algo pendiente" y detección de anomalías. |

**Por qué `UIDNEXT` no es la fuente de verdad.** `UIDNEXT` es el *próximo UID que el
servidor asignará* — un *hint*, no una garantía de que ese mensaje exista ni de que sea
visible. Un servidor reiniciado puede anunciarlo adelantado. Por eso:

- La **fuente de verdad** es `UID SEARCH UID <last+1>:*` → lista explícita de UIDs.
- `UIDNEXT` se usa solo como **diagnóstico** y para decidir si hay trabajo pendiente
  (`uidnext_observed > last_processed_uid + 1` ⇒ probablemente hay correos nuevos).

**Detección de reset de `UIDVALIDITY`:**

```
EXAMINE → * OK [UIDVALIDITY 1676679274] UIDs valid
         * OK [UIDNEXT 12345]
```

Si `UIDVALIDITY` del servidor ≠ el guardado:

1. Se incrementa `reset_count` y se registra el evento en `imap_run_log`.
2. Los UIDs anteriores son **invalidados por el servidor** → el cursor numérico ya no
   describe nada.
3. **Recuperación:** re-sincronización acotada por fecha (§5.3), usando el campo
   `reset_recovery_since` para que el re-barrido sea acotado y auditable.
4. Los mensajes ya registrados en `imap_processed_messages` **siguen bloqueados** por
   su `UNIQUE (mailbox, uidvalidity, uid)` — pero con `uidvalidity` nuevo no colisionan,
   por lo que la protección real pasa a ser el `Message-ID` (L4, §4).

---

## 3. Modelo de datos

### 3.1 Verificación de reutilización (previa a proponer tablas nuevas)

| ¿Existe ya? | Consulta | Resultado |
| :--- | :--- | :--- |
| Tabla de cursor IMAP | `pg_class` ILIKE `%imap% %sync% %cursor% %uid%` | ❌ No existe |
| Tabla de mensajes recibidos | `pg_class` ILIKE `%mail% %inbox% %email%` | ❌ Solo `ticket_email_settings` (banderas de envío) y `factura_email_destinatarios` (destinatarios de facturas) |
| Key-value genérica | `module_settings` | ⚠ `module_key text PK, habilitado boolean` — **no sirve**: un cursor necesita `bigint` tipado, `uidvalidity` y `timestamptz`. Forzar JSON en `text` perdería tipos, índices y validación. |
| Bitácora genérica | `audit_log` | ⚠ Es auditoría de **acciones de usuario** (`user_id`, `username`, `user_role`, `action`, `module`, `entity_type`). Modela "un usuario cambió X", no "una ejecución IMAP procesó Y". Forzarla mezclaría dos dominios distintos. |
| Registro de idempotencia | — | ❌ No existe. El actual es un `ILIKE` sobre `tickets.description` (§3.5). |

**Conclusión:** las tres tablas propuestas son **necesarias y nuevas**. No se duplica
ninguna estructura existente.

### 3.2 `public.imap_sync_cursor` — estado de sincronización y cursor UID

```sql
CREATE TABLE IF NOT EXISTS public.imap_sync_cursor (
  mailbox              text PRIMARY KEY,
  host                 text        NOT NULL,
  port                 integer     NOT NULL,
  username             text        NOT NULL,

  -- Identidad del buzón
  uidvalidity          bigint,             -- generación vigente (NULL = nunca inicializado)
  last_processed_uid   bigint      NOT NULL DEFAULT 0,
  uidnext_observed     bigint,

  -- Salud de la sincronización
  initialized          boolean     NOT NULL DEFAULT false,
  last_examined_at     timestamptz,
  last_success_at      timestamptz,
  consecutive_errors   integer     NOT NULL DEFAULT 0,
  last_error           text,
  last_error_at        timestamptz,

  -- Recuperación ante reset de UIDVALIDITY
  reset_count          integer     NOT NULL DEFAULT 0,
  reset_recovery_since date,

  updated_at           timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT imap_sync_cursor_port_range   CHECK (port BETWEEN 1 AND 65535),
  CONSTRAINT imap_sync_cursor_uid_nonneg   CHECK (last_processed_uid >= 0)
);

COMMENT ON TABLE public.imap_sync_cursor IS
  'Cursor de sincronización IMAP por buzón. last_processed_uid solo avanza cuando
   el mensaje quedó registrado como procesado (idempotencia).';
```

**Clave primaria:** `mailbox` (text). Permite cursores independientes por buzón
(`INBOX`, `INBOX.Soporte`, …) sin ampliar la tabla.

**Índices:** la PK cubre la única consulta real (`WHERE mailbox = $1`). **No** se indexa
`last_processed_uid` ni `uidnext_observed` porque nunca se consultan sin `mailbox`;
un índice adicional sería escritura adicional sin beneficio.

**Por qué `mailbox` y no `host:port`:** si el servidor cambia de host pero el buzón es el
mismo, `UIDVALIDITY` sigue siendo válido. La identidad lógica del buzón es su nombre.

### 3.3 `public.imap_processed_messages` — registro de mensajes e idempotencia

```sql
CREATE TABLE IF NOT EXISTS public.imap_processed_messages (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Identidad IMAP (RFC 3501): UID solo es único dentro de una generación
  mailbox       text   NOT NULL,
  uidvalidity   bigint NOT NULL,
  uid           bigint NOT NULL,

  -- Identidad de correo (auxiliar: no todos los mensajes la traen)
  message_id    text,
  in_reply_to   text,
  references_hdr text,

  -- Clasificación del resultado
  status        text   NOT NULL DEFAULT 'procesado'
                  CHECK (status IN ('procesado','omitido','error','duplicado')),
  outcome       text
                  CHECK (outcome IN ('ticket_creado','comentario_agregado','ticket_reabierto',
                                     'omitido_historico','omitido_filtro','omitido_duplicado',
                                     'omitido_sin_destinatario','error')),

  -- Vínculo con el Help Desk
  ticket_id     uuid REFERENCES public.tickets (id) ON DELETE SET NULL,
  ticket_number text,

  -- Metadatos del mensaje
  sender_email  text,
  sender_name   text,
  subject       text,
  message_date  timestamptz,      -- header Date (no InternalDate)
  size_bytes    integer,
  has_attachments boolean NOT NULL DEFAULT false,

  -- Control de reintentos
  attempts      integer NOT NULL DEFAULT 1,
  error_stage   text,
  error_message text,
  claimed_at    timestamptz,      -- detección de claims abandonados
  processed_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT imap_processed_messages_uid_uniq
    UNIQUE (mailbox, uidvalidity, uid)
);

COMMENT ON TABLE public.imap_processed_messages IS
  'Registro idempotente de mensajes IMAP procesados. La clave (mailbox,
   uidvalidity, uid) impide reprocesar el mismo mensaje.';

-- Índice parcial: solo message_id presente (los ausentes no aportan).
CREATE INDEX IF NOT EXISTS imap_processed_messages_message_id_idx
  ON public.imap_processed_messages (message_id)
  WHERE message_id IS NOT NULL;

-- Trazabilidad ticket ↔ mensaje.
CREATE INDEX IF NOT EXISTS imap_processed_messages_ticket_idx
  ON public.imap_processed_messages (ticket_id)
  WHERE ticket_id IS NOT NULL;

-- Barrido de pendientes y errores.
CREATE INDEX IF NOT EXISTS imap_processed_messages_status_idx
  ON public.imap_processed_messages (status, processed_at DESC NULLS LAST);
```

**Clave primaria:** `id uuid` (generada). **La garantía de idempotencia la impone
`UNIQUE (mailbox, uidvalidity, uid)`**, no la PK.

**Por qué `message_id` NO es la clave primaria:**
- No todos los mensajes lo incluyen (algunos clientes lo omiten).
- Algunos servidores lo duplican (copias, reenvíos con el mismo ID).
- No es inmutable: un reenvío puede reusar el `Message-ID` original.

`message_id` funciona como **índice de apoyo** (L4, §4) para detectar el mismo correo
llegado por otro camino. La deduplicación primaria es siempre por UID.

**Índices:** tres, todos justificados:
- `message_id` parcial → busca "¿este Message-ID ya se procesó?" (rápido, poco volumen).
- `ticket_id` parcial → "¿qué mensajes originaron este ticket?" (trazabilidad).
- `(status, processed_at DESC)` → "listar errores a reintentar" y "últimos procesados".

**Relaciones:** `ticket_id → tickets(id) ON DELETE SET NULL`. Si el ticket se borra, el
registro del mensaje **sobrevive** (la idempotencia no debe depender del ticket).

### 3.4 `public.imap_run_log` — bitácora de ejecuciones y errores

```sql
CREATE TABLE IF NOT EXISTS public.imap_run_log (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at    timestamptz NOT NULL DEFAULT now(),
  finished_at   timestamptz,
  duration_ms   integer,

  status        text NOT NULL DEFAULT 'en_curso'
                  CHECK (status IN ('en_curso','ok','parcial','error','degradado')),
  mailbox       text NOT NULL,
  mode          text NOT NULL DEFAULT 'poll'
                  CHECK (mode IN ('poll','dry-run','init')),

  uidvalidity   bigint,
  from_uid      bigint,
  to_uid        bigint,
  uidnext_observed bigint,

  messages_found     integer NOT NULL DEFAULT 0,
  messages_processed integer NOT NULL DEFAULT 0,
  tickets_created    integer NOT NULL DEFAULT 0,
  comments_created   integer NOT NULL DEFAULT 0,
  skipped            integer NOT NULL DEFAULT 0,
  errors             integer NOT NULL DEFAULT 0,

  error_stage   text,
  error_message text,

  CONSTRAINT imap_run_log_finished_after_started
    CHECK (finished_at IS NULL OR finished_at >= started_at)
);

CREATE INDEX IF NOT EXISTS imap_run_log_started_at_idx
  ON public.imap_run_log (started_at DESC);

CREATE INDEX IF NOT EXISTS imap_run_log_status_idx
  ON public.imap_run_log (status, started_at DESC);
```

**Por qué una tabla propia y no `audit_log`:** `audit_log` modela acciones de **usuario**
(`user_id`, `username`, `user_role`, `action`, `module`). Una ejecución IMAP no es una
acción de usuario: es una operación de sistema con métricas propias (UIDs, conteos,
duración). **Mezclarlas rompería el significado de ambas.**

### 3.5 Análisis del mecanismo anti-duplicado actual (justifica la tabla nueva)

`receive-ticket-email` L663-668:
```typescript
const { data: existingTicket } = await supabase
  .from("tickets")
  .select("id")
  .ilike("description", `%email_id:${emailId}%`)
  .limit(1);
```

**Defectos:**
1. **Sin índice utilizable** → `ILIKE '%…%'` sobre `text` obliga a un seq scan de
   `tickets`. Con el histórico creciendo, es O(n) por correo.
2. **Semántica frágil**: el marcador `email_id:` es un comentario HTML dentro de
   `description`. Cualquier edición del texto, o un `description` regenerado, rompe la
   detección.
3. **No cubre el canal IMAP**: el `email_id` de Resend no existe para un mensaje leído
   por IMAP (allí la identidad es `UIDVALIDITY`+`UID`).
4. **No distingue "mismo correo" de "mismo cliente con el mismo asunto"**: el marcador
   sí es único por correo, pero no hay garantía atómica.

**La tabla `imap_processed_messages` resuelve los cuatro puntos** con un `UNIQUE`
real y una semántica que no depende del contenido de un `text`.

### 3.6 Estrategia de retención

| Tabla | Retención | Justificación |
| :--- | :--- | :--- |
| `imap_processed_messages` | **Permanente** (con purga opcional de `omitido_historico` a 90 días) | Es la garantía de idempotencia. Eliminar filas `procesado` **reabre la puerta a duplicados**. Solo se purgan las filas `omitido_historico` (marcadas en la siembra, §5), que nunca将成为 tickets. |
| `imap_run_log` | 90 días | Es bitácora operativa; el volumen es 1 fila por ejecución (144/día a cada 10 min). |
| `imap_sync_cursor` | 1 fila por buzón | Permanente mientras exista el buzón. |

**⚠ Nota crítica sobre la purga:** eliminar filas con `status='procesado'` permitiría que
un `UID SEARCH` antiguo re-traiga el mensaje y **cree un ticket duplicado**. Si se
purga, el cursor debe desplazarse por encima del UID purgado **en la misma transacción**.
La recomendación es **no purgar `procesado`** y, si el volumen lo exige, hacer la purga
con corte coordinado.

### 3.7 ¿Modificar `tickets`?

**No es necesario.** El modelo ya soporta el canal:
- `channel` es `text` con default `'manual'` → se escribe `'email'`. **El tipo TS
  `TicketChannel` ya incluye `'email'`.** Sin migración.
- `sender_email` / `sender_name` ya existen y son la semántica exacta.

**Opcional (recomendado):** `tickets.source_ref text` + índice único parcial
```sql
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS source_ref text;
CREATE UNIQUE INDEX IF NOT EXISTS tickets_source_ref_uniq
  ON public.tickets (source_ref) WHERE source_ref IS NOT NULL;
```
Valor: `imap:INBOX:1676679274:12345`. Da una **garantía de no-duplicado a nivel de
base de datos** sobre la propia tabla de tickets, como red de seguridad adicional a
`imap_processed_messages`.

---

## 4. Estrategia de idempotencia

### 4.1 Capas de defensa

| Capa | Mecanismo | Cubre |
| :--- | :--- | :--- |
| **L1 — Rango de búsqueda** | `UID SEARCH UID <last+1>:*` | Nunca se re-considera lo anterior al cursor |
| **L2 — Índice IMAP** | `UNIQUE (mailbox, uidvalidity, uid)` | Reintento del mismo UID |
| **L3 — Índice de ticket** | `UNIQUE` en `tickets.source_ref` (opcional) | Inserción duplicada por otra vía |
| **L4 — Message-ID** | Índice parcial + comprobación previa | Mismo correo por otro camino (Resend) |
| **L5 — Regla de negocio** | Hilo por `TCK-XXXX` en el asunto | Respuestas a tickets existentes |
| **L6 — Filtro de remitente** | `SYSTEM_EMAILS` | Auto-notificaciones del propio sistema |

### 4.2 Algoritmo por mensaje

```
procesar(mensaje):
  1. INSERT imap_processed_messages (mailbox, uidvalidity, uid, status='procesado',
                                     claimed_at=now())
       ON CONFLICT (mailbox, uidvalidity, uid) DO NOTHING
     → 0 filas ⇒ ya processed. RETURN duplicado. (No se toca nada.)

  2. ¿message_id presente y ya visto? → RETURN omitido_duplicado.

  3. ¿Remitente en SYSTEM_EMAILS? → RETURN omitido_filtro.
     ¿List-Unsubscribe / List-Id / Precedence:bulk? → RETURN omitido_filtro.

  4. ¿Asunto referencia TCK-XXXX?
       ├─ Ticket existe y NO cerrado  → INSERT ticket_comments + ticket_history
       │                               → outcome='comentario_agregado'
       ├─ Ticket cerrado ≤ 30 días    → comentario + UPDATE status='abierto'
       │                               → outcome='ticket_reabierto'
       └─ Ticket cerrado > 30 días    → cae a creación de ticket nuevo (§4.4)

  5. Crear ticket:
       a) Resolver contacto  (contacts.email ilike, is_active=true)
       b) Resolver sucursal  (get_contact_accessible_branches + póliza activa)
       c) Calcular prioridad (calculate_ticket_priority(branch_id, severity))
       d) Clasificar categoría (IA con fallback a keywords — reutilizar lógica)
       e) INSERT tickets (sin folio; el trigger lo asigna)
       f) INSERT ticket_history (accion='creado', actor_tipo='email')
       g) Subir adjuntos → ticket_attachments + ticket_history(accion='adjunto')
       h) Acuse de recepción (si ticket_email_settings.envio_recepcion)

  6. UPDATE imap_processed_messages SET status='procesado', outcome=…,
       ticket_id=…, ticket_number=…, processed_at=now()
     COMMIT
```

**Atomicidad.** Los pasos 5.a–5.h y el paso 6 deben ejecutarse **en una sola
transacción** (RPC `SECURITY DEFINER` en Postgres, no llamadas sueltas a PostgREST).
PostgREST no expone transacciones multi-operación; sin la RPC existiría la ventana
"ticket creado pero mensaje no registrado" → un reintento generaría un **ticket
duplicado**. Esta es la razón técnica principal para usar una RPC.

### 4.3 Integridad de la RPC

```sql
CREATE OR REPLACE FUNCTION public.imap_registrar_ticket_entrante(
  p_mailbox text, p_uidvalidity bigint, p_uid bigint,
  p_message_id text, p_sender_email text, p_sender_name text,
  p_subject text, p_description text, p_description_html text,
  p_message_date timestamptz, p_size_bytes integer,
  p_contact_id uuid, p_branch_id uuid, p_category_id uuid,
  p_priority text, p_incident_severity text,
  p_calculated_priority text, p_sla_due_at timestamptz,
  p_policy_tier_snapshot text, p_requires_admin_clearance boolean,
  p_action text            -- 'crear' | 'comentar' | 'reabrir'
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
...
$$;
```

- `SECURITY DEFINER` + `search_path = public` (patrón del repo).
- `REVOKE ALL … FROM PUBLIC, anon, authenticated; GRANT EXECUTE … TO service_role;`
  → **solo la Edge Function** puede invocarla. Es la que garantiza que la idempotencia
  no dependa de que el cliente llame a la API con el `service_role`.

### 4.4 Duplicados por otro canal (IMAP ↔ Resend)

Ambos canales pueden ver el mismo correo (mismo dominio `@komanda.mx`). Mitigaciones:

1. **Filtro de remitente del sistema** (`SYSTEM_EMAILS`): el acuse de recepción sale de
   `soporte@komanda.mx`; si la respuesta vuelve a ese buzón, se descarta.
2. **Hilo por `TCK-XXXX`**: si el asunto referencia un ticket existente, se comenta en
   vez de crear — aunque llegue por el canal que sea.
3. **Comprobación de `Message-ID`** antes de crear: si ya existe un `message_id`
   procesado con `outcome='ticket_creado'`, se omite.
4. **Acuse de recepción** con `Reply-To: soporte@inbound.komanda.mx` → **las respuestas
   de los clientes no regresan a `mail.komanda.mx`**. Esto ya elimina por diseño el
   solapamiento del ciclo vida natural del ticket.

### 4.5 Mensajes sin `Message-ID`

No es un caso exceptional en la práctica, pero el diseño lo cubre:

- La deduplicación **primaria** es por UID → **siempre disponible**.
- `message_id` ausente → `NULL` en la columna; el índice parcial (`WHERE message_id IS
  NOT NULL`) lo excluye limpiamente.
- Se registra `in_reply_to` / `references` cuando existen, para enhancing el
  hilado por hilo cuando el asunto no trae `TCK-`.
- Sin `Message-ID` **y** sin `TCK-` en el asunto → se crea ticket normalmente (es una
  solicitud nueva legítima).

---

## 5. Estrategia de inicialización y protección del histórico

### 5.1 El problema

INBOX contiene **6 829 mensajes**. Un barrido completo generaría un tsunami de tickets
históricos,Kb dispararía llamadas de IA, subiría adjuntos antiguos y saturaría el
Storage. **Es inaceptable.**

### 5.2 Principio rector

> **Un buzón sin cursor inicializado nunca se procesa.** El estado por defecto es
> "frío": la función registra que falta inicializar y termina sin tocar nada.

Esto elimina el riesgo por diseño: el error más probable (empezar en UID 1) **no puede
ocurrir** sin una acción explícita.

### 5.3 Modos de inicialización

| Modo | Parámetro | Comportamiento | Caso de uso |
| :--- | :--- | :--- | :--- |
| `poll` (default) | — | Si no hay cursor inicializado → **no hace nada** y lo registra. Si hay cursor → procesa lo pendiente. | Operación normal |
| `init-since` | `since=YYYY-MM-DD` | Siembra el cursor: marca como `omitido_historico` todo lo anterior a la fecha, y procesa desde ahí | **Arranque recomendado** |
| `init-latest` | `limit=N` | Siembra con los N mensajes más recientes | Prueba de humo |
| `init-uid` | `from_uid=N` | Siembra a partir de un UID concreto | Recuperación dirigida |

**`init-since` — mecánica:**

```
1. EXAMINE → uidvalidity, uidnext, EXISTS
2. UID SEARCH SINCE <fecha>              → conjunto A (por INTERNALDATE)
3. UID SEARCH SINCE <fecha> TEXT "TCK-"  → conjunto B (rescata respuestas con
                                              Date manipulado, que A no ve)
4. U = A ∪ B
5. Por cada UID de U:
     INSERT imap_processed_messages (…, status='omitido', outcome='omitido_historico')
     → NO se crea ticket
6. last_processed_uid = max(UID de U)   ← y solo entonces el buzón queda "caliente"
```

**¿Por qué el paso 3?** `SINCE` filtra por **`INTERNALDATE`** (fecha de llegada al
servidor), no por el header `Date`. Un correo con `Date` alterado hacia atrás pero
entregado hoy **quedaría fuera de A**. Como las respuestas del cliente a tickets del
Help Desk son precisamente el caso interesante, B rescata esos mensajes. `TEXT "TCK-"`
es una búsqueda indexada por el servidor y acotada a la fecha: el coste es aceptable y
ocurre **una sola vez** (en la siembra).

### 5.4 Las marcas del histórico

Cada UID histórico se registra en `imap_processed_messages` con
`status='omitido'`, `outcome='omitido_historico'`. Efectos:

1. Un `UID SEARCH` posterior **no los re-trae** (L1 + L2).
2. Queda **trazabilidad**: se sabe exactamente qué se ignoró y por qué.
3. La purga de §3.6 puede limpiarlos sin riesgo (nunca son tickets).

**Memoria:** 6 829 filas de registro ≈ poco más de 1 MB. Irrelevante.

### 5.5 Capa adicional — reglas de contenido

Descartados con `status='omitido'` y `outcome` explícito (registro, no silencio):
- Remitente en `SYSTEM_EMAILS` (`soporte@`, `noreply@`, `no-reply@`).
- `List-Unsubscribe` / `List-Id` / `Precedence: bulk` → newsletter.
- Sin cuerpo útil (texto plano vacío y sin adjuntos) → se registra; no se crea ticket
  vacío (el `description` es `NOT NULL` y un ticket sin información no es útil).
- Tamaño > 25 MB → `omitido` con motivo (no se pierde silenciosamente).

---

## 6. Concurrencia y confiabilidad

### 6.1 Ejecuciones simultáneas

**Escenario:** el cron dispara mientras un operador lanza un disparo manual, o dos
instancias del cron se solapan.

**Defensa en 4 capas:**

**Capa 1 — Advisory lock en Postgres.**
```sql
SELECT pg_try_advisory_lock(hashtext('imap-poll:INBOX'));
```
Devuelve `false` → la ejecución termina de inmediato con
`{"ok": false, "reason": "ya hay una sincronización en curso"}`. Es atómico, no
requiere infraestructura y muere con la sesión si la función se corta (el lock se
libera solo al cerrar la conexión).

**Capa 2 — Claim atómico por mensaje.**
El `INSERT … ON CONFLICT DO NOTHING` sobre `imap_processed_messages` es el «derecho de
proceso»: solo una ejecución lo obtiene.

**Capa 3 — Compare-and-swap del cursor.**
```sql
UPDATE imap_sync_cursor
   SET last_processed_uid = :nuevo
 WHERE mailbox = :mbox
   AND last_processed_uid = :esperado;   -- valor leído al inicio de la pasada
```
`rowCount = 0` → otra ejecución movió el cursor → esta no lo pisa. Se **relee** el
cursor y se cede el turno.

**Capa 4 — RPC transaccional.**
`imap_registrar_ticket_entrante` es un único `INSERT` atómico: no existe estado
parcial.

### 6.2 Reintentos

**Clasificación de fallos:**

| Tipo | Ejemplos | Tratamiento | ¿Cursor avanza? |
| :--- | :--- | :--- | :--- |
| **Transitorio** | TLS handshake fail, timeout, `421`/`450` IMAP, red caída, 5xx de OpenRouter | `status='error'`, `attempts+1`, `consecutive_errors+1` | **NO** |
| **Transitorio (IA)** | OpenRouter caído / timeout | Degradar a `keyword_fallback` (como ya hace el pipeline actual). **El ticket se crea igual.** | Sí |
| **Permanente por mensaje** | MIME corrupto, adjunto ilegible, `Message-ID` ausente | `status='omitido'` con `outcome` y motivo | Sí |
| **Permanente de config** | Secret ausente, `host` inválido | Abortar la pasada; `last_error` en el cursor | NO |
| **Duplicado** | Ya registrado | `status='duplicado'` | Sí |

**Backoff exponencial** sobre `consecutive_errors`:

| `consecutive_errors` | Delay |
| :--- | :--- |
| 1 | 2 s |
| 2 | 4 s |
| 3 | 8 s |
| 4–7 | 16 s … 128 s |
| ≥8 | 300 s (tope) |

Un éxito → `consecutive_errors = 0`.

**Techo de degradación:** si `consecutive_errors > 10`, la pasada devuelve
`status='degraded'` (no un `ok` engañoso) y el cursor queda en `last_error`. La
bitácora `imap_run_log` conserva el diagnóstico.

### 6.3 Errores de red y timeouts

- **Timeout de conexión IMAP:** 20 s para `connectTls`, 15 s por comando.
- **Timeout por mensaje:** el fetch de un mensaje grande no debe agotar la ejecución →
  tope de 25 MB por mensaje.
- **Lote acotado:** `limit` por defecto 25 mensajes. Si quedan pendientes, el cursor
  queda listo para la siguiente pasada (no hay pérdida).
- **Llamadas externas** (OpenRouter, Cloudinary, Resend) con `AbortController` y timeout
  — patrón `fetchWithTimeout` ya presente en el repo.
- **Sin dependencia de red durante el commit:** la RPC es local a Postgres.

### 6.4 Fallos durante la creación del ticket

Orden de operaciones dentro de la transacción:
1. Claim del mensaje (dentro de la misma transacción).
2. Resolución de contacto / sucursal / prioridad → si falla, **fallback** a valores por
   defecto (`priority='media'`, sin `branch_id`) en lugar de abortar.
3. Clasificación de categoría → si la IA falla, `keyword_fallback`; si no hay
   categorías, `category_id = NULL` (la columna es nullable).
4. `INSERT tickets` → si falla, **se aborta toda la transacción** (no queda ticket
   huérfano ni mensaje marcado).
5. Adjuntos → si falla la subida de **un** adjunto, se registra el error y se continúa
   (el ticket ya existe; perder un adjunto no debe perder el ticket). Se usa el
   patrón Cloudinary → Storage fallback ya existente.
6. `UPDATE imap_processed_messages` + `COMMIT`.

**Punto clave:** los pasos 1–4 y 6 son **una sola transacción**. Los adjuntos (5) se
suben **después** del commit (a Storage/Cloudinary) porque son sistemas externos que no
participan en la transacción de Postgres; sus fallos se registran como warning sin
deshacer el ticket.

### 6.5 Recuperación tras interrupciones

| Momento de la muerte | Estado en BD | Recuperación |
| :--- | :--- | :--- |
| Antes del `EXAMINE` | Cursor intacto | La pasada siguiente repite. Sin efectos. |
| Tras `EXAMINE`, antes del primer mensaje | Cursor intacto | Igual. |
| Con N mensajes procesados | Cursor avanzado hasta el último confirmado | Se retoma desde ahí; los confirmados no se reprocesan (L2). |
| A mitad de un mensaje | La transacción abortó → **nada** quedó escrito | El mensaje se reintenta en la pasada siguiente. |
| Tras el commit, antes del `UPDATE` del cursor | Ticket + mensaje registrados; cursor no avanzado | La pasada siguiente re-encuentra el UID → `ON CONFLICT DO NOTHING` lo salta → **no hay duplicado**. El cursor se realinea al valor máximo de `imap_processed_messages`. |

**Este último caso es la demostración de por qué la idempotencia debe vivir en la tabla
de mensajes y no solo en el cursor.**

**Realineación del cursor.** Al inicio de cada pasada:
```sql
-- el cursor nunca debe quedar por detrás de lo realmente procesado
SELECT greatest(last_processed_uid, coalesce(max(uid), 0))
  FROM imap_processed_messages
 WHERE mailbox = :mbox AND uidvalidity = :uv AND status IN ('procesado','omitido');
```

**Claims abandonados.** Como el claim vive **dentro** de la transacción (no hay claim
previo), no existe el estado «procesando» colgado: o se confirma o se aborta entero.
Por eso `claimed_at` es **informativo**, no crítico. Se mantiene para diagnóstico.

### 6.6 Cambio de `UIDVALIDITY`

**Detección:** `EXAMINE` devuelve `UIDVALIDITY`; si difiere del guardado:
1. `reset_count += 1`; se registra el evento en `imap_run_log` con el valor antiguo y
   el nuevo.
2. `uidvalidity` se actualiza al nuevo valor.
3. `last_processed_uid` **deja de ser confiable** → se pone a `0` y se marca
   `reset_recovery_since = current_date - 7` (ventana de recuperación).
4. La siguiente pasada usa `init-since` con esa fecha → re-sincroniza acotada.
5. Los mensajes ya procesados **con el `uidvalidity` viejo** siguen registrados: no se
   reprocesan gracias a la comprobación de `message_id` (L4). Los que no tengan
   `message_id` **podrían duplicarse** → por eso la ventana de recuperación es de 7 días
   (cubre los correos que aún相关性 tengan sentido operativo).

**Prevención:** `UIDVALIDITY` solo cambia si el buzón se recrea (restore, migración de
servidor, `rm -rf` del mailbox). Es raro, pero el diseño lo trata sin perder datos.

### 6.7 Bots y spam

Un buzón real recibe spam. Sin filtro, el buzón se llena de tickets basura.
Mitigaciones (sin servicios externos):
- **Lista de remitentes bloqueados** (tabla o array en configuración de la función).
- **Puntuación simple:** remitente de dominio libre + cuerpo corto + sin adjuntos →
  `omitido` con motivo.
- **No se usan servicios anti-spam externos** (restricción de no introducir
  dependencias con sistemas externos).

---

## 7. Seguridad y RLS

### 7.1 Modelo de acceso

| Actor | Acceso |
| :--- | :--- |
| `anon` | **Prohibido** en todas las tablas nuevas. La anon key es pública: no protege nada. |
| `authenticated` (usuario normal) | Lectura **limitada**: `imap_run_log` solo para admins. `imap_processed_messages` **no se expone**. |
| `authenticated` (admin/owner) | Lectura de cursor y bitácora (diagnóstico). Sin escritura. |
| `service_role` | CRUD completo. Omite RLS. Es la Edge Function. |
| `postgres` / `cron` | Acceso directo vía `pg_net` con el secreto de Vault. |

### 7.2 SQL de RLS

```sql
ALTER TABLE public.imap_sync_cursor        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imap_processed_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imap_run_log            ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.imap_sync_cursor        FROM anon;
REVOKE ALL ON public.imap_processed_messages FROM anon;
REVOKE ALL ON public.imap_run_log            FROM anon;

GRANT SELECT ON public.imap_sync_cursor, public.imap_run_log TO authenticated;

-- Diagnóstico: solo admin/owner.
DROP POLICY IF EXISTS "IMAP: solo admin lee el cursor" ON public.imap_sync_cursor;
CREATE POLICY "IMAP: solo admin lee el cursor"
  ON public.imap_sync_cursor FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "IMAP: solo admin lee la bitacora" ON public.imap_run_log;
CREATE POLICY "IMAP: solo admin lee la bitacora"
  ON public.imap_run_log FOR SELECT TO authenticated
  USING (public.is_admin());

-- imap_processed_messages: SIN políticas para authenticated.
-- Solo service_role (la Edge Function). Contiene metadatos de correos ajenos.

-- service_role: CRUD completo (service_role omite RLS, pero los GRANT son explícitos).
GRANT SELECT, INSERT, UPDATE, DELETE ON public.imap_sync_cursor        TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.imap_processed_messages TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.imap_run_log            TO service_role;
```

**Por qué `imap_processed_messages` no se expone a `authenticated`:** contiene remitente,
asunto y fecha de correos **de terceros**. No hay necesidad operativa de que un técnico
los consulte por API; el diagnóstico se hace por `imap_run_log` (agregado) o por
`service_role`.

### 7.3 Permisos que faltan (hallazgo crítico §1.3)

```sql
-- Requerido por la nueva Edge Function (misma clase de fix que
-- 20261214000001_resumen_itsm_service_role_grants.sql).
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_comments    TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_history     TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_attachments TO service_role;
GRANT SELECT, INSERT                      ON public.contacts       TO service_role;
GRANT SELECT, INSERT                      ON public.helpdesk_clients TO service_role;
```

Sin estos, la función fallaría al escribir comentarios/historial/adjuntos.

### 7.4 Secretos

- Se reutilizan `IMAP_HOST`, `IMAP_PORT`, `IMAP_USERNAME`, `IMAP_PASSWORD`. **No se crean
  ni se modifican.**
- **Nunca** se imprimen en logs ni en respuestas. La función loguea `host`, `port` y
  `username`; **nunca** la contraseña.
- Las credenciales IMAP se escapan con comillas y se rechazan CRLF/NUL (patrón
  `quoteImap` ya validado en `imap-connectivity-test`).
- La conexión es TLS implícito en el puerto 993 (`Deno.connectTls`), con verificación
  del certificado por defecto de Deno.

### 7.5 Autorización de la Edge Function

```typescript
import { autorizarLlamada, respuestaNoAutorizado } from "../_shared/edge-auth.ts";

const auth = await autorizarLlamada(req);          // valida service_role | authenticated
if (!auth.autorizado) return respuestaNoAutorizado(corsHeaders);
// Rol 'authenticated' → se exige role admin/owner (verificándolo en profiles).
```

Se reutiliza el módulo ya probado en `send-ticket-email` y `admin-create-user`.

### 7.6 Superficie de la API

- La función es `POST` y **siempre** requiere un JWT válido (`verify_jwt = true`).
- Modo `dry-run`: no escribe nada; devuelve el plan (UIDs, remitentes, asuntos, tamaño
  de adjuntos) para revisión humana. **Es el modo de la Fase 4 del plan.**
- Rate limiting: no aplica (uso interno).
- El body de la respuesta **nunca** incluye el cuerpo de los correos ni contraseñas.

---

## 8. Diagrama de flujo

### 8.1 Flujo principal de una pasada

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ pg_cron (cada N min)  →  pg_net  →  POST /functions/v1/poll-imap-tickets    │
│                         Authorization: Bearer <service_role desde vault>       │
└───────────────────────────────────┬──────────────────────────────────────────┘
                                    ▼
                    ┌───────────────────────────────┐
                    │ verificar JWT (gateway)       │
                    │ autorizarLlamada() → rol      │  ✗ 401
                    └───────────────┬───────────────┘
                                    │ ✓
                    ┌───────────────▼───────────────┐
                    │ pg_try_advisory_lock(INBOX)    │  ✗ → "ya en curso" (salir)
                    └───────────────┬───────────────┘
                                    │ ✓
                    ┌───────────────▼───────────────┐
                    │ Crear fila imap_run_log        │  mode='poll', status='en_curso'
                    │ status='en_curso'              │
                    └───────────────┬───────────────┘
                                    ▼
                    ┌───────────────────────────────┐
                    │ EXAMINE "INBOX"                │  ✗ → error transitorio
                    │  → uidvalidity, uidnext, EXISTS│
                    └───────────────┬───────────────┘
                                    ▼
                    ┌───────────────────────────────┐
                    │ ¿UIDVALIDITY ≠ guardado?       │──sí──► RESET (§6.6)
                    └───────────────┬───────────────┘
                                    │ no
                    ┌───────────────▼───────────────┐
                    │ ¿cursor inicializado?          │──no──► registrar "requiere init"
                    └───────────────┬───────────────┘       y SALIR (no hace nada)
                                    │ sí
                    ┌───────────────▼───────────────┐
                    │ UID SEARCH UID <last+1>:*      │
                    │ → lista de UIDs candidatos     │
                    └───────────────┬───────────────┘
                                    ▼
                    ┌───────────────────────────────┐
                    │ ¿lista vacía? → no hay nuevos  │──► actualizar cursor (uidnext)
                    └───────────────┬───────────────┘  y SALIR (ok, 0 procesados)
                                    │ no
                    ┌───────────────▼───────────────┐
                    │ tomar hasta `limit` UIDs        │
                    │ UID FETCH <set> (BODY.PEEK[])   │  ✗ → error transitorio
                    │ → mensajes crudos (sin marcar)  │
                    └───────────────┬───────────────┘
                                    ▼
              ┌─────────────────────▼─────────────────────┐
              │  POR CADA MENSAJE (secuencial)             │
              │                                             │
              │  ┌──────────────────────────────────────┐   │
              │  │ 1. Parser MIME                      │   │
              │  │    From, To, Subject, Date,           │   │
              │  │    Message-ID, In-Reply-To,           │   │
              │  │    text/plain, text/html,             │   │
              │  │    adjuntos (base64, cid)             │   │
              │  └───────────────┬──────────────────────┘   │
              │                  ▼                          │
              │  ┌──────────────────────────────────────┐   │
              │  │ 2. ¿message_id ya visto?             │   │
              │  │    → omitir (duplicado)              │   │
              │  └───────────────┬──────────────────────┘   │
              │                  ▼                          │
              │  ┌──────────────────────────────────────┐   │
              │  │ 3. Filtros (sistema, bulk, vacío)    │   │
              │  │    → omitir con motivo               │   │
              │  └───────────────┬──────────────────────┘   │
              │                  ▼                          │
              │  ┌──────────────────────────────────────┐   │
              │  │ 4. RPC imap_registrar_ticket_entrante│   │
              │  │    ┌────────────────────────────┐    │   │
              │  │    │ ¿asunto con TCK-XXXX?       │    │   │
              │  │    │  sí → comentario (+reabrir)│    │   │
              │  │    │  no → crear ticket          │    │   │
              │  │    │  INSERT tickets (trigger    │    │   │
              │  │    │    asigna el folio)          │    │   │
              │  │    │  INSERT ticket_history      │    │   │
              │  │    │  INSERT imap_processed_...  │    │   │
              │  │    │ COMMIT (todo o nada)        │    │   │
              │  │    └────────────────────────────┘    │   │
              │  └───────────────┬──────────────────────┘   │
              │                  ▼                          │
              │  ┌──────────────────────────────────────┐   │
              │  │ 5. Adjuntos → Cloudinary/Storage     │   │
              │  │    + ticket_attachments + history     │   │
              │  │    (fuera de la transacción)          │   │
              │  └───────────────┬──────────────────────┘   │
              │                  ▼                          │
              │  ┌──────────────────────────────────────┐   │
              │  │ 6. Acuse de recepción (si enabled)    │   │
              │  │    Reply-To → inbound.komanda.mx     │   │
              │  └───────────────┬──────────────────────┘   │
              │                  ▼                          │
              │  ┌──────────────────────────────────────┐   │
              │  │ 7. CAS: UPDATE cursor                 │   │
              │  │    WHERE last_processed_uid = :esperado│   │
              │  │    → si rowCount=0, ceder el turno    │   │
              │  └──────────────────────────────────────┘   │
              └─────────────────────┬─────────────────────┘
                                    ▼
                    ┌───────────────────────────────┐
                    │ Cerrar imap_run_log            │
                    │ status='ok'|'parcial', métricas │
                    │ pg_advisory_unlock            │
                    └───────────────────────────────┘
```

### 8.2 Flujo de inicialización (Fase 4)

```
operador → POST poll-imap-tickets { mode: 'init-since', since: '2026-12-01' }
              │
              ▼
        EXAMINE → uidvalidity, uidnext
              │
              ▼
        UID SEARCH SINCE 2026-12-01          → conjunto A
        UID SEARCH SINCE 2026-12-01 TEXT "TCK-" → conjunto B
              │
              ▼
        Para cada UID de A ∪ B:
          INSERT imap_processed_messages (status='omitido',
                                         outcome='omitido_historico')
          (NO se crea ticket)
              │
              ▼
        last_processed_uid = max(UID)
        initialized = true
              │
              ▼
        → A partir de la SIGUIENTE pasada, el buzón está "caliente"
          y solo se procesan los correos posteriores
```

---

## 9. Plan de implementación

Cada etapa es independiente, reversible y verificable. **Ninguna se ejecuta en este
trabajo.**

### Etapa 0 — Verificación de permisos y esquema (sin código nuevo)

**Objetivo:** cerrar los dos hallazgos críticos (§1.2, §1.3) antes de escribir nada.

1. Verificar si la migración `20260922054930_cloudinary_backend.sql` está pendiente y
   aplicarla (o adaptar el lector al esquema real).
2. Verificar los `GRANT` de `service_role` sobre `ticket_comments`, `ticket_history`,
   `ticket_attachments`, `contacts`, `helpdesk_clients`.

**Entregable:** SQL de ajuste, revisado, **sin aplicar**.

### Etapa 1 — Migraciones de esquema

- `supabase/migrations/<ts>_imap_sync_tables.sql`: las 3 tablas + RLS + índices +
  `GRANT` a `service_role` + `GRANT` de las tablas del Help Desk (§7.3).
- `supabase/migrations/<ts>_imap_registrar_ticket_entrante.sql`: la RPC
  `SECURITY DEFINER` + sus `GRANT`/`REVOKE`.
- *(Opcional)* `<ts>_tickets_source_ref.sql`: columna + índice único parcial.

**Reversión:** `DROP TABLE …` + `DROP FUNCTION …`. Sin datos que perder.

### Etapa 2 — Módulo compartido de ingesta

- `supabase/functions/_shared/ticket-ingesta.ts`: lógica de negocio
  (parseo de remitente, limpieza de HTML, hileado por `TCK-`, resolución B2B,
  clasificación, adjuntos, historial).
- **Decisión pendiente:** ¿se extrae de `receive-ticket-email` (tocando ese archivo) o se
  duplica? Recomendación: **extraer**, para que ambos canales compartan correcciones.
  Si la restricción «no modificar `receive-ticket-email`» se interpreta literalmente,
  se crea el módulo nuevo **sin tocar** el existente y se documenta la duplicación como
  deuda técnica a pagar en una fase posterior.

### Etapa 3 — Edge Function del lector

- `supabase/functions/poll-imap-tickets/index.ts`.
- Cliente IMAP mínimo: `connectTls` + `LOGIN`/`LOGOUT` + lector de respuestas
  literales (patrón ya validado en `imap-connectivity-test`).
- Parser MIME: `Content-Type`, `Content-Transfer-Encoding`, `Content-ID`,
  `Content-Disposition`, multipart/alternative, multipart/mixed, `message/rfc822`.
- `supabase/config.toml`: `[functions.poll-imap-tickets]` + `verify_jwt = true`.
- **Sin desplegar** hasta autorización.

### Etapa 4 — Modo `dry-run` e inicialización

- Modo `dry-run`: plan sin escrituras. Se ejecuta manualmente y se revisa el resultado.
- Modo `init-since`: siembra el cursor con la fecha de corte acordada.
- Verificación: confirmar que `imap_processed_messages` tiene las filas esperadas,
  que **no** se creó ningún ticket y que el buzón quedó «caliente».

### Etapa 5 — Activación del procesamiento

- **Fuera del alcance actual** (restricción del enunciado: no activar Cron).
- Propuesta: `pg_cron` (cada 10 min) → `pg_net` → `POST poll-imap-tickets` con
  `service_role` leído de `vault.decrypted_secrets`. **Patrón idéntico** a los jobs
  `send-weekly-summary-monday` y `send-monthly-report-day1` ya activos.

### Etapa 6 — Observabilidad (opcional)

- Panel en Configuración → Help Desk con `imap_run_log` (últimas ejecuciones, métricas,
  errores).
- Extensión de `ticket_email_settings` con una bandera `recepcion_imap_activa` para
  poder pausar el canal sin desinstalar nada.

---

## 10. Riesgos técnicos

| # | Riesgo | Severidad | Prob. | Mitigación |
| :--- | :--- | :--- | :--- | :--- |
| R1 | **Duplicado de tickets** si el cursor avanza antes de confirmar | 🔴 Crítico | Baja | RPC transaccional (ticket + registro atómicos) + `UNIQUE (mailbox,uidvalidity,uid)` + `source_ref` opcional (§4) |
| R2 | **Importación masiva** de 6 829 correos históricos | 🔴 Crítico | Media | Cursor frío por defecto; `init-since` explícito; marcado de histórico (§5) |
| R3 | **Modificación de flags** del buzón | 🔴 Crítico | Baja | `EXAMINE` (read-only) + `BODY.PEEK[]`; el servidor rechaza `STORE` |
| R4 | **`service_role` sin permisos** → fallos silenciosos en comentarios/historial/adjuntos | 🔴 Crítico | **Cierto hoy** | Etapa 0: verificar y aplicar los `GRANT` (§7.3) |
| R5 | **`ticket_attachments` sin `storage_backend`/`external_url`** → error al insertar adjuntos | 🔴 Crítico | **Cierto hoy** | Etapa 0: aplicar la migración pendiente o adaptar el lector (§1.2) |
| R6 | Reset de `UIDVALIDITY` invalida el cursor | 🟠 Alto | Baja | Detección explícita + re-barrido acotado por fecha + `reset_count` (§6.6) |
| R7 | **Doble consumo** por el canal Resend y el IMAP del mismo correo | 🟠 Alto | Media | `Message-ID` + filtro `SYSTEM_EMAILS` + `Reply-To → inbound.komanda.mx` (§4.4) |
| R8 | Dos ejecuciones simultáneas | 🟠 Alto | Media | `pg_try_advisory_lock` + claim atómico + CAS del cursor (§6.1) |
| R9 | **Spam / ruido** genera tickets basura | 🟠 Alto | Alta | Filtros de remitente y `List-*`; marcador de spam para revisión (§6.7) |
| R10 | Coste de IA por cada correo entrante | 🟡 Medio | Alta | Lote acotado + reuso del clasificador existente + `keyword_fallback` |
| R11 | Lote grande agota el tiempo de ejecución | 🟡 Medio | Media | `limit` por defecto 25; tope 25 MB/mensaje; cursor preparado para la siguiente pasada |
| R12 | Correos sin `Message-ID` weakens la deduplicación entre canales | 🟡 Medio | Media | Deduplicación primaria por UID (siempre disponible) (§4.5) |
| R13 | Adjuntos exóticos o muy grandes | 🟡 Medio | Media | Tope de tamaño; `omitido` con motivo; el ticket **no** se pierde |
| R14 | Pérdida del buzón o recreación → pérdida de correos no procesados | 🟡 Medio | Baja | Cursor + bitácora persistidos; detección de reset; re-barrido acotado |
| R15 | Secrets IMAP expuestos en logs | 🟡 Medio | Baja | Nunca se loguea la contraseña; `quoteImap` sanitiza CRLF/NUL |
| R16 | `tickets.description` grows sin límite (texto + HTML) | 🟢 Bajo | Media | `slimTicketHtml` (ya existe) extrae imágenes inline; el cuerpo se trunca a un tope |
| R17 | Acuse de recibido enviado a un remitente incorrecto (spoofing) | 🟢 Bajo | Baja | Se usa el `From` parseado; no se responde a direcciones del sistema |
| R18 | El buzón mezcla correo humano y tickets | 🟢 Bajo | Alta | Reglas de exclusión + revisión manual en `dry-run` antes de activar |

### 10.1 Riesgo residual principal

**R7 (solapamiento de canales)** es el riesgo que no puede cerrarse por completo desde
el código, porque depende de si algún cliente responde a una dirección que termine en
`mail.komanda.mx` **y** esa misma dirección está enrutada a Resend. La mitigación es
defensiva en tres capas (§4.4) y el `dry-run` de la Etapa 4 permite observar el
comportamiento real antes de activar.

### 10.2 Riesgo de la Fase 0

**R4 y R5 son defectos preexistentes, no introducidos por este diseño.** El lector IMAP
los hace visibles porque es el primer consumidor de `ticket_comments` / `ticket_history` /
`ticket_attachments` vía `service_role`. Resolverlos en la Etapa 0 es **necesario** y es
una mejora del sistema con independencia de IMAP.

---

## 11. Criterios de aceptación

### 11.1 Fase 0 — Permisos y esquema

| # | Criterio | Verificación |
| :--- | :--- | :--- |
| A1 | `service_role` tiene SELECT/INSERT sobre `ticket_comments`, `ticket_history`, `ticket_attachments` | `information_schema.table_privileges` |
| A2 | `service_role` tiene SELECT sobre `contacts`, `helpdesk_clients` | ídem |
| A3 | `ticket_attachments` tiene `storage_backend` y `external_url`, o el lector se adapta | `information_schema.columns` |

### 11.2 Fase 1 — Esquema

| # | Criterio | Verificación |
| :--- | :--- | :--- |
| B1 | Las 3 tablas existen con RLS habilitado | `pg_class` + `pg_policies` |
| B2 | `anon` no tiene ningún privilegio sobre ellas | `table_privileges` |
| B3 | `imap_processed_messages` tiene `UNIQUE (mailbox, uidvalidity, uid)` | `\d` |
| B4 | Existe la RPC con `SECURITY DEFINER` y `search_path = public` | `pg_proc` |
| B5 | La RPC es ejecutable **solo** por `service_role` | `routine_privileges` |
| B6 | La migración es idempotente y reversible | re-aplicar / `DROP` |

### 11.3 Fase 3 — Edge Function

| # | Criterio | Verificación |
| :--- | :--- | :--- |
| C1 | `verify_jwt = true` en `config.toml` **y** en producción | `config.toml` + `list_edge_functions` |
| C2 | Sin `Authorization` → 401 | `curl` |
| C3 | Con JWT `anon` → 401 | `curl` |
| C4 | Con JWT de un usuario no-admin → 403 | `curl` |
| C5 | Con `service_role` → 200 | `curl` |
| C6 | El flujo IMAP usa **solo** `EXAMINE`, `LOGIN`, `LOGOUT`, `UID SEARCH`, `UID FETCH` — **nunca** `SELECT`/`STORE`/`EXPUNGE`/`MOVE`/`COPY` | captura de tráfico / logs |
| C7 | `BODY.PEEK[]` en el `UID FETCH` | inspección del código |
| C8 | Los flags `\Seen` de un mensaje no cambian tras el paso | comparar `FLAGS` antes/después |
| C9 | Los secretos no aparecen en logs ni en la respuesta | inspección de logs |
| C10 | `GET` → 405 | `curl` |

### 11.4 Fase 4 — Inicialización

| # | Criterio | Verificación |
| :--- | :--- | :--- |
| D1 | Con el buzón sin inicializar, la pasada **no crea ningún ticket** | `SELECT count(*) FROM tickets` antes/después |
| D2 | `init-since` marca los históricos como `omitido_historico` | `SELECT outcome, count(*) … GROUP BY outcome` |
| D3 | `init-since` **no crea tickets** | ídem |
| D4 | Tras la siembra, `last_processed_uid` = UID máximo sembrado | `SELECT … FROM imap_sync_cursor` |
| D5 | El `dry-run` lista los candidatos sin escribir nada | `SELECT count(*) FROM tickets` antes/después |
| D6 | Los mensajes históricos quedan registrados (no se re-procesarán) | `SELECT count(*) FROM imap_processed_messages` |

### 11.5 Fase 5 — Procesamiento (tras autorización)

| # | Criterio | Verificación |
| :--- | :--- | :--- |
| E1 | Un correo nuevo crea **exactamente un** ticket | conteo antes/después |
| E2 | El ticket tiene `channel='email'`, `sender_email`, `sender_name` correctos | `SELECT` |
| E3 | El folio lo asignó el trigger (`TCK-NNNNNN`, sin saltos) | `SELECT ticket_number` |
| E4 | `ticket_history` registra `accion='creado'`, `actor_tipo='email'` | `SELECT` |
| E5 | Una **segunda** pasada sobre el mismo correo **no** crea ticket | conteo |
| E6 | Reenviar el mismo `Message-ID` con UID nuevo **no** crea un segundo ticket | conteo |
| E7 | Una respuesta con `TCK-XXXX` en el asunto crea un **comentario**, no un ticket | `SELECT ticket_comments` |
| E8 | Los adjuntos quedan en `ticket_attachments` y en el bucket | `SELECT` + `storage.objects` |
| E9 | El acuse de recepción se envía al remitente, con `Reply-To → inbound.komanda.mx` | log de Resend |
| E10 | El `INBOX` conserva sus flags tras N pasadas | `FLAGS` antes/después |
| E11 | Con la función detenida a mitad de lote y relanzada, **no** hay duplicados | conteo |
| E12 | Dos invocaciones simultáneas → solo una procesa (`advisory lock`) | `imap_run_log` |
| E13 | Un `UIDVALIDITY` simulado diferente → se detecta y no se duplica | simulación |
| E14 | El cron no solapa ejecuciones | `imap_run_log` (intervalos) |

---

## 12. Verificación realizada (sin cambios)

Auditoría **exclusivamente de lectura**. Verificado contra el proyecto real
`rpcivoqkuwwkyfmqprcz` y el repositorio:

- ✅ Esquema completo de `tickets`, `ticket_comments`, `ticket_history`,
  `ticket_attachments`, `helpdesk_clients`, `contacts`, `ticket_categories`, `profiles`.
- ✅ ENUMs `ticket_status` / `ticket_priority` y sus valores.
- ✅ Triggers de `tickets` (`generate_ticket_number_trigger`) y `ticket_number_seq`.
- ✅ CHECK constraints de `ticket_history` (`accion`, `actor_tipo`).
- ✅ Todas las políticas RLS de las 6 tablas del Help Desk.
- ✅ `public.is_admin()` y las RPCs reutilizables.
- ✅ Privilegios de `service_role` → **hallazgo R4/R5**.
- ✅ Ausencia de toda tabla de cursor/registro IMAP reutilizable.
- ✅ Ausencia de referencias a FreeScout en el repositorio (**no se introdujo ninguna**).
- ✅ DNS real de `komanda.mx` / `inbound.komanda.mx` (vía DoH).
- ✅ Capacidades IMAP y certificado TLS.
- ✅ Jobs `pg_cron` activos y patrón `vault` + `pg_net`.
- ✅ Bucket `ticket-attachments` (privado, sin tope).
- ✅ 44 Edge Functions y su matriz `verify_jwt`.
- ✅ Contenido de `receive-ticket-email` (1455 líneas) y de los módulos `_shared`.
- ✅ Flujo de adjuntos del frontend (`ticketAttachmentService`).
- ✅ Flujo de creación del frontend (`ticketCrudService.createTicket`).

**No se hizo:** creación de tablas, migraciones, modificación de Edge Functions,
despliegues, activación de Cron, descarga de correos, creación de tickets, modificación
de datos de producción, commits ni push.

---

## 13. Decisiones pendientes de autorización

| # | Decisión | Recomendación |
| :--- | :--- | :--- |
| **P1** | ¿Se puede aplicar la migración pendiente de `ticket_attachments` (`storage_backend`/`external_url`)? | **Sí** — defectuoso hoy, independientemente de IMAP |
| **P2** | ¿Se pueden añadir los `GRANT` de `service_role` sobre las tablas del Help Desk? | **Sí** — mismo patrón que `20261214000001` |
| **P3** | ¿Se añade `tickets.source_ref` + índice único? | **Sí** — idempotencia a nivel de BD |
| **P4** | ¿Fecha de corte para `init-since`? | La define el usuario (sugerencia: fecha de puesta en marcha del ITSM) |
| **P5** | ¿Se extrae la lógica a `_shared/ticket-ingesta.ts` tocando `receive-ticket-email`, o se duplica? | Extraer — evita divergencia entre canales |
| **P6** | ¿Frecuencia del cron? | 10 min (los correos del Help Desk no requieren latencia sub-minuto) |
| **P7** | ¿Límite de lote y de tamaño de mensaje? | 25 mensajes/pasada, 25 MB/mensaje |
| **P8** | ¿Se incluye el filtro anti-spam en la primera versión? | **Sí**, mínimo: remitente bloqueado + `List-*` |
