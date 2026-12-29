# Recepción incremental de correos por IMAP — Documento técnico

**Proyecto:** ITSM Gestión de Servicios de TI (Komanda)
**Supabase project ref:** `rpcivoqkuwwkyfmqprcz`
**Estado:** diseño propuesto — **ningún cambio ejecutado**
**Fecha:** 2026-12-23

---

## 0. Resumen ejecutivo

Se propone un **lector incremental por IMAP** (polling sobre `mail.komanda.mx:993`) que
transforma correos entrantes en tickets del Help Desk, con las siguientes garantías:

| Garantía | Mecanismo |
| :--- | :--- |
| No se duplica ningún correo | Registro idempotente por `(mailbox, uidvalidity, uid)` con PK único |
| No se duplica ningún ticket | Inserción del ticket + registro del mensaje en **una sola transacción** |
| No se modifica el buzón | `EXAMINE` + `BODY.PEEK[]` + `LOGOUT`; jamás `STORE`/`EXPUNGE`/`MOVE` |
| No se procesa correo histórico | Arranque con `UID SEARCH` acotado por `SINCE` +cursor persistido |
| Sobrevive interrupciones | Cursor `UIDNEXT` avanzado solo tras confirmar cada mensaje |
| No se solapa con FreeScout | `mail.komanda.mx` es un buzón distinto de `inbound.komanda.mx` (Resend) |

**Hallazgo central de la inspección:** la recepción actual **no usa IMAP**. El pipeline
vigente es un webhook de **Resend Inbound** (`inbound.komanda.mx` → `receive.forge.rmta.net` →
`receive-ticket-email`). IMAP sería un **canal paralelo y nuevo**, no un reemplazo. Esto
define toda la arquitectura siguiente.

---

## 1. Inspección del estado actual

### 1.1 Topología de correo (verificada por DNS vía DoH)

```
komanda.mx                MX  →  mail.komanda.mx.        (prio 0, IP 3.22.92.234 — Hestia/MexDevelop)
inbound.komanda.mx        MX  →  receive.forge.rmta.net.  (prio 10 — Resend Inbound)
komanda.mx                NS  →  ns1..ns4.mexdevelop.com
komanda.mx                TXT →  v=spf1 a mx ip4:3.22.92.234 -all
```

Implicación: **`soporte@komanda.mx` recibe en el buzón de Hestia**, no en Resend.
`REPLY_TO_EMAIL` / `soporte@inbound.komanda.mx` apuntan al webhook de Resend. Ambos
canales coexisten hoy sin conflicto de entrega.

### 1.2 Capacidades IMAP del servidor (verificadas con `openssl`/`python ssl`)

```
GREETING: * OK [CAPABILITY IMAP4rev1 SASL-IR LOGIN-REFERRALS ID ENABLE IDLE
                   LITERAL+ AUTH=PLAIN AUTH=LOGIN] Mail Delivery Agent
TLS:      TLSv1.3  ·  AES_256_GCM_SHA384  ·  X25519
Cert:     CN=mail.komanda.mx (Let's Encrypt, válido Oct 2026 → Ene 2027)
```

**Limitaciones relevantes para el diseño:**

- **No aparece `UIDPLUS` ni `QRESYNC` en el banner pre-login.** Sin `UIDPLUS` no se puede
  usar `UID FETCH ... (UIDPLUS)` para validar rangos; el diseño **no debe depender de él**.
- `ENABLE` sí está anunciado → se puede usar `ENABLE CONDSTORE`/`QRESYNC` **si el servidor
  lo soporta post-login**, pero hay que **detectarlo en tiempo de ejecución**, no asumirlo.
- `LITERAL+` disponible → se pueden enviar literales grandes sin esperar continuación.
- `IDLE` disponible → base para un futuro modo push (fuera del alcance de este diseño).

### 1.3 Pipeline actual de tickets por correo

`supabase/functions/receive-ticket-email/index.ts` (1455 líneas, `verify_jwt = false`):

1. Recibe el webhook JSON de Resend (`email.received`).
2. **Anti-duplicado actual:** busca en `tickets.description` con `ilike('%email_id:{id}%')`.
   Es un `ILIKE` sobre `text` → **no usa índice** y escala mal (O(n) por correo).
3. Filtra remitentes del sistema (`SYSTEM_EMAILS`).
4. Hila respuestas por `TCK-XXXX` en el asunto → `ticket_comments` + reapertura ≤30 días.
5. Clasifica categoría con IA (OpenRouter) y fallback por keywords.
6. Resuelve contexto B2B (`contacts` → `contact_branches` → `service_policies`) y calcula
   prioridad/SLA vía `calculate_ticket_priority`.
7. Inserta el ticket (**folio lo asigna el trigger `generate_ticket_number_trigger`**).
8. Sube adjuntos (Cloudinary → fallback Supabase Storage) y registra `ticket_attachments`.
9. `slimTicketHtml` extrae imágenes inline del HTML.
10. Envía acuse de recepción (Resend) y push a admins.

### 1.4 Modelo de datos actual

**`tickets`** (30 columnas relevantes):

```
id uuid PK · ticket_number text · title · description · description_html
status ticket_status · priority ticket_priority · category_id · client_id · assigned_to
created_by · created_at · updated_at · closed_at · merged_into · merged_at · asset_id
sender_email · sender_name · channel text (default 'manual')
contact_id · branch_id · policy_tier_snapshot · calculated_priority · sla_due_at
requires_admin_clearance · incident_severity · categoria_sugerida_id
```

- `channel` es `text` con default `'manual'` → admite un canal nuevo (`'imap'`) sin migración
  de tipo (a diferencia de `status`/`priority`, que son ENUM).
- Folio: **fuente única** `public.ticket_number_seq` + trigger `generate_ticket_number_trigger`.
  No debe calcularse en la aplicación.
- **Todos los tickets actuales son `channel = 'manual'`** (10 tickets, TCK-000001…TCK-000010).
  No existe ningún ticket originado por correo en producción → **cero historial que exclusión**.

**Tablas de relación:**

| Tabla | Rol | Claves |
| :--- | :--- | :--- |
| `helpdesk_clients` | Cliente legacy del Help Desk | `id`, `full_name`, `email`, `business_unit_id` |
| `contacts` | Contacto B2B (FK `tickets.contact_id`) | `id`, `account_id`, `email`, `is_active` |
| `contact_branches` | Contacto↔Sucursal | `contact_id`, `branch_id` |
| `branches` | Sucursal (FK `tickets.branch_id`) | `id`, `name`, `operational_status` |
| `accounts` / `service_policies` | Tenant + póliza | `branch_id`, `policy_plans` |
| `ticket_comments` | Comentarios | `ticket_id`, `user_id`, `comment`, `is_internal` |
| `ticket_history` | Auditoría | `ticket_id`, `actor_tipo`, `accion`, `metadata jsonb` |
| `ticket_attachments` | Adjuntos | `ticket_id`, `file_path`, `file_name`, `file_type`, `file_size` |

**⚠ Hallazgo de inconsistencia:** `ticket_attachments` **no tiene** `storage_backend` ni
`external_url` en producción, aunque el código de `receive-ticket-email` los escribe
(líneas 1297-1298) y existen las migraciones `20260922054930_cloudinary_backend.sql` y
`20260922051053_ticket_attachments_r2_backend.sql`. La tabla está **vacía** (0 filas), así
que el bug no se ha manifesto. **El lector IMAP debe detectar y tolerar este schema real**
(no asumir las columnas) o bien se aplica la migración faltante en la Fase 2.

**Reglas de negocio heredadas** (a replicar en el lector IMAP):
- Hilo por `TCK-XXXX` en el asunto → comentario; si el ticket está cerrado hace ≤30 días,
  reabre (`cerrado → abierto`); si >30 días, crea ticket nuevo referenciando el anterior.
- Acuse de recepción al remitente, gobernado por `ticket_email_settings.envio_recepcion`.
- Notificación push a `profiles` con `role IN ('admin','owner')`.

### 1.5 Rutas de creación de tickets (tres)

| Ruta | Canal | `channel` | Folio |
| :--- | :--- | :--- | :--- |
| Frontend Help Desk | Manual | `manual` | trigger |
| Portal del cliente (`create-portal-ticket`) | Manual (autenticado) | `manual` | trigger |
| `receive-ticket-email` (webhook Resend) | `email-inbound` | `manual` *(no se asigna)* | trigger |

La tercera ruta **no asigna `channel`**, lo que deja el origen indistinguible en el dato.
El lector IMAP debe asignar `channel = 'imap'` explícitamente.

### 1.6 Sobre FreeScout

**No existe ninguna referencia a FreeScout en el repositorio** (código, migraciones,
configuración o variables). Verificado con búsqueda de texto en `src/`, `supabase/` y
`.env.example`.

La integración con FreeScout que menciona el enunciado opera **por fuera de este
repositorio**, y el elemento de configuración relevante es que **FreeScout no aparece
en la ruta de entrega de `komanda.mx`**: su buzón es `inbound.komanda.mx` (Resend),
mientras que el buzón `soporte@komanda.mx` es de Hestia. Por tanto:

- **No hay solapamiento de consumo IMAP**: leer `mail.komanda.mx` no roba correo a
  FreeScout, porque FreeScout no consume ese buzón.
- **Sí hay solapamiento de dominio de remitente** (`@komanda.mx`): ambos caminos podrían
  ver el mismo correo si un cliente responde a una dirección enrutada por Resend. Por eso
  el diseño incluye una **tabla de exclusión por Message-ID** (§4.4) y un
  **filtro de remitentes del sistema** (`SYSTEM_EMAILS`).

**Riesgo a confirmar con el usuario:** si FreeScout *también* está conectado al buzón
`soporte@komanda.mx` por una vía no visible en este repositorio, ambos consumidores
leerían el mismo mensaje. Es la única hipótesis que exigiría arbitraje de propiedad del
buzón. Se documenta en §7.

---

## 2. Arquitectura propuesta

### 2.1 Principios

1. **Un solo consumidor del buzón.** El lector IMAP es el único que abre
   `mail.komanda.mx` vía IMAP. No hay otro poller.
2. **Solo lectura absoluta.** `EXAMINE` (no `SELECT`), `BODY.PEEK[]` (no `BODY[]`),
   `LOGOUT`. Cero comandos `STORE`/`COPY`/`MOVE`/`EXPUNGE`.
3. **Idempotencia por estado, no por heurística.** La deduplicación se apoya en una
   tabla con clave primaria compuesta, no en `ILIKE` sobre texto libre.
4. **Atomicidad ticket+mensaje.** Ambos se escriben en la misma transacción de Postgres.
5. **Reutilización, no reimplementación.** El lector delega la lógica de negocio ya
   probada en `receive-ticket-email`, extrayéndola a un módulo `_shared` compartido.
6. **Fallo explícito, no silencioso.** Si una etapa del pipeline falla, el mensaje se
   registra como `error` y **el cursor no avanza**: se reintenta.

### 2.2 Componentes

```
                 ┌──────────────────────────────────────────────┐
   DNS           │  komanda.mx MX → mail.komanda.mx (Hestia)     │
                 │  inbound.komanda.mx MX → Resend (webhook)     │
                 └──────────────────────────────────────────────┘
                                    │
              ┌─────────────────────┴─────────────────────┐
              │                                           │
   [Canal A] IMAP (nuevo)                       [Canal B] Webhook (actual)
   mail.komanda.mx:993                          receive.forge.rmta.net
              │                                           │
   ┌──────────▼──────────┐                    ┌───────────▼───────────┐
   │ poll-imap-tickets   │                    │ receive-ticket-email  │
   │ (Edge Function)     │                    │ (Edge Function)       │
   └──────────┬──────────┘                    └───────────┬───────────┘
              │                                           │
              └──────────────►┬────────────────────────────┘
                              ▼
                    ┌───────────────────┐
                    │  _shared/         │
                    │  ticket-ingesta   │  ← lógica de negocio compartida
                    │  .ts              │
                    └─────────┬─────────┘
                              ▼
              ┌───────────────────────────────┐
              │  tickets · ticket_comments    │
              │  ticket_history                │
              │  ticket_attachments            │
              │  imap_sync_cursor              │
              │  imap_processed_messages       │
              └───────────────────────────────┘
```

### 2.3 Newtons de la Edge Function

| Decisión | Valor | Justificación |
| :--- | :--- | :--- |
| Nombre | `poll-imap-tickets` | Descriptivo; convive con `receive-ticket-email` |
| `verify_jwt` | `true` | Nunca exponer publicly; el rol se valida con `autorizarLlamada()` |
| Rol exigido | `service_role` **o** `admin`/`owner` | Reutiliza `supabase/functions/_shared/edge-auth.ts` |
| HTTP method | `POST` | Idempotente y sin efectos GET |
| Ejecución | Manual / Cron externo | **No se activa Cron en este trabajo** (§6) |
| IMAP secrets | Reutiliza `IMAP_HOST/PORT/USERNAME/PASSWORD` | Ya existen y funcionan; no se modifican |

**Sobre `verify_jwt = true` + `service_role`:** `autorizarLlamada()` acepta
`service_role` (invocación interna por cron) o un JWT de `admin`/`owner`validado contra
Auth (`getUser()`), y **rechaza `anon`**. Es el mismo patrón ya usado por
`send-ticket-email` y `admin-create-user`.

### 2.4 Protocolo IMAP: secuencia de comandos

```
a001 CAPABILITY                      → detectar ENABLE/UIDPLUS/QRESYNC
a002 LOGIN "user" "pass"             → autenticación
a003 EXAMINE "INBOX"                 → estado de solo lectura; leer UIDVALIDITY/UIDNEXT
a004 UID SEARCH UID <last_uid+1>:*  → conjunto de candidatos por UID
a005 UID FETCH <set> (BODY.PEEK[])   → contenido sin marcar \Seen
a006 LOGOUT                          → cierre limpio
```

**Puntos clave:**

- `EXAMINE` mantiene la sesión en modo read-only: el servidor **rechaza** `STORE`,
  `COPY`, `MOVE`, `EXPUNGE`. Es una garantía del servidor, no del cliente.
- `BODY.PEEK[]` es la forma explícita de "leer sin marcar". Equivale a
  `BODY[]` + `STORE +FLAGS (\Seen)` que se hace con `SELECT`.
- `UID SEARCH` **por UID** (no por secuencia): sobrevive a expurgaciones del buzón.
  El rango `<n+1>:*` es inclusivo y devuelve `* SEARCH` con la lista; un rango vacío
  devuelve `* SEARCH` sin UIDs.
- **No se usa `SEARCH ALL` ni `SEARCH UID 1:*`** sobre el buzón completo: con 6 829
  mensajes en INBOX, un barrido full es inviable y además traería histórico.

### 2.5 Estrategia de cursor: `UIDNEXT` + `UIDVALIDITY`

El cursor persistido por buzón tiene **dos campos con responsabilidades distintas**:

| Campo | Significado | Uso |
| :--- | :--- | :--- |
| `uidvalidity` | Generación del buzón | **Detección de reset.** Si cambia, los UIDs anteriores son inválidos. |
| `last_processed_uid` | Último UID **confirmado** | Punto de reanudación. |
| `uidnext_observed` | `UIDNEXT` seen en el `EXAMINE` | Señal de salud y de "hay algo nuevo". |

**Regla de oro: `last_processed_uid` avanza solo cuando el mensaje se ha procesado
con éxito y registrado en la misma transacción que crea el ticket.**

**Detección de reset de `UIDVALIDITY`:**

```
EXAMINE → * OK [UIDVALIDITY 1676679274] UIDs valid
         * OK [UIDNEXT 12345]
```

Si `UIDVALIDITY` del servidor ≠ `uidvalidity` guardado:

1. Se marca el buzón como **rebasado**: `uidvalidity` = nuevo valor.
2. Los UIDs antiguos son inservibles → el cursor **no se puede usar** para "continuar".
3. Estrategia de recuperación (** Fase 0, §8**): re-sincronizar con una búsqueda
   acotada por **fecha** (`SINCE`) en lugar de por UID. La fecha de corte se persiste
   como `reset_recovery_since` para que el re-barrido sea **acotado y auditable**.
4. Sin reset: se registra el evento y se continúa con `UID SEARCH` normal.

**Por qué `UIDNEXT` no basta por sí solo:** `UIDNEXT` es el "próximo UID que se
asignará" — un *hint* del servidor, no una garantía de que ese UID exista. Además, un
servidor puede reportar un `UIDNEXT` adelantado respecto a mensajes realmente visibles.
Por eso el diseño usa **`UID SEARCH <last+1>:*` como fuente de verdad** y `UIDNEXT`
solo como señal de diagnóstico. Es un trade-off deliberado: `UID SEARCH` es una
operación indexada y barata (rango acotado), mientras que una búsqueda por
`UIDNEXT` puntual podría perder un mensaje si el servidor se reinició.

---

## 3. Modelo de datos propuesto

### 3.1 `public.imap_sync_cursor` — cursor de sincronización

```sql
CREATE TABLE IF NOT EXISTS public.imap_sync_cursor (
  mailbox                text PRIMARY KEY,
  host                   text NOT NULL,
  port                   integer NOT NULL,
  username               text NOT NULL,
  uidvalidity            bigint,              -- generación actual del buzón
  last_processed_uid     bigint NOT NULL DEFAULT 0,
  uidnext_observed       bigint,
  last_examined_at       timestamptz,
  last_success_at        timestamptz,
  consecutive_errors     integer NOT NULL DEFAULT 0,
  last_error             text,
  last_error_at          timestamptz,
  reset_recovery_since   date,                -- corte del re-barrido tras reset
  reset_count            integer NOT NULL DEFAULT 0,
  updated_at             timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT imap_sync_cursor_last_uid_nonneg CHECK (last_processed_uid >= 0)
);
```

**Clave primaria = `mailbox`** (p. ej. `INBOX`). Permite tener cursores independientes
por buzón si en el futuro se abre otro (`INBOX.Soporte`, etc.).

**Índice:** PK sobre `mailbox` basta. No se indexa `last_processed_uid` porque siempre
se consulta por `mailbox` (PK).

**Semántica de `mailbox`:** identificador estable del buzón, **no** el nombre localizable.
Se recomienda la forma `INBOX` en mayúsculas, coincidente con lo que devuelve el
servidor, para que un cambio de locale del servidor no invalide la fila.

### 3.2 `public.imap_processed_messages` — registro de mensajes procesados

```sql
CREATE TABLE IF NOT EXISTS public.imap_processed_messages (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mailbox            text NOT NULL,
  uidvalidity        bigint NOT NULL,
  uid                bigint NOT NULL,
  message_id         text,                    -- header Message-ID (para trazabilidad)
  status             text NOT NULL
                       DEFAULT 'processed'
                       CHECK (status IN ('processed','skipped','error','duplicate')),
  outcome            text,                    -- 'ticket_created','comment_added','reopened','skipped_reason'
  ticket_id          uuid REFERENCES public.tickets (id) ON DELETE SET NULL,
  ticket_number      text,                    -- copia legible (el ticket puede borrarse)
  error_stage        text,
  error_message      text,
  attempts           integer NOT NULL DEFAULT 1,
  sender_email       text,
  subject            text,
  message_date       timestamptz,             -- Date del header (no del InternalDate)
  size_bytes         integer,
  processed_at       timestamptz NOT NULL DEFAULT now(),
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT imap_processed_messages_uid_uniq
    UNIQUE (mailbox, uidvalidity, uid)
);

CREATE INDEX IF NOT EXISTS imap_processed_messages_message_id_idx
  ON public.imap_processed_messages (message_id)
  WHERE message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS imap_processed_messages_ticket_idx
  ON public.imap_processed_messages (ticket_id)
  WHERE ticket_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS imap_processed_messages_status_idx
  ON public.imap_processed_messages (status, processed_at DESC);
```

**`UNIQUE (mailbox, uidvalidity, uid)` es la pieza central de idempotencia.**
`UID` solo es único dentro de una generación (`UIDVALIDITY`); por eso el triple.

**Por qué `message_id` no es la PK:** no todos los servidores lo emiten y algunos lo
duplican. `message_id` se usa como **índice de apoyo** para detectar que el mismo
mensaje llegó por otro camino (p. ej. webhook de Resend) y no duplicar el ticket.

**`status = 'error'` y `attempts`:** permiten reintentar sin reprocesar lo ya exitosa.
Un mensaje `error` se reintenta en la siguiente pasada porque `last_processed_uid`
**no avanza más allá** de un mensaje fallido.

### 3.3 `public.imap_excluded_message_ids` — arbitraje entre canales

```sql
CREATE TABLE IF NOT EXISTS public.imap_excluded_message_ids (
  message_id   text PRIMARY KEY,
  reason       text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
```

Tabla pequeña de exclusión por `Message-ID`. Permite que el pipeline de Resend registre
los `Message-ID` que ya Consumió, para que el lector IMAP no cree un segundo ticket del
mismo correo. También sirve para el sembrado inicial (§5.3).

### 3.4 `public.imap_run_log` — trazabilidad de ejecuciones

```sql
CREATE TABLE IF NOT EXISTS public.imap_run_log (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at      timestamptz NOT NULL DEFAULT now(),
  finished_at     timestamptz,
  status          text NOT NULL DEFAULT 'running'
                    CHECK (status IN ('running','ok','partial','error')),
  mailbox         text NOT NULL,
  uidvalidity     bigint,
  from_uid        bigint,
  to_uid          bigint,
  uidnext_observed bigint,
  messages_found  integer NOT NULL DEFAULT 0,
  messages_processed integer NOT NULL DEFAULT 0,
  tickets_created integer NOT NULL DEFAULT 0,
  comments_created integer NOT NULL DEFAULT 0,
  skipped         integer NOT NULL DEFAULT 0,
  errors          integer NOT NULL DEFAULT 0,
  duration_ms     integer,
  error_message   text
);

CREATE INDEX IF NOT EXISTS imap_run_log_started_at_idx
  ON public.imap_run_log (started_at DESC);
```

Cada pasada deja una fila. Es el registro que permite responder "¿este correo ya se
procesó?" sin depender de los logs de Edge Functions (que expiran).

### 3.5 Permisos y RLS

```sql
ALTER TABLE public.imap_sync_cursor        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imap_processed_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imap_excluded_message_ids ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imap_run_log            ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.imap_sync_cursor        FROM anon;
REVOKE ALL ON public.imap_processed_messages FROM anon;
REVOKE ALL ON public.imap_excluded_message_ids FROM anon;
REVOKE ALL ON public.imap_run_log            FROM anon;

GRANT SELECT ON public.imap_sync_cursor, public.imap_run_log TO authenticated;

-- Lectura de solo los admins para diagnóstico; el servicio usa service_role.
CREATE POLICY "IMAP: solo admin lee el cursor"
  ON public.imap_sync_cursor FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY "IMAP: solo admin lee el historial de corridas"
  ON public.imap_run_log FOR SELECT TO authenticated
  USING (public.is_admin());
```

`imap_processed_messages` y `imap_excluded_message_ids` **no se exponen** a
`authenticated`: solo `service_role` (la Edge Function). Se evita filtrar metadatos de
correos ajenos por la API del cliente.

### 3.6 Nueva columna en `tickets` (opcional pero recomendada)

```sql
ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS source_ref text;
```

Donde `source_ref` guarda una referencia estable al origen, p. ej.
`imap:INBOX:1676679274:12345`. Con un índice único parcial se vuelve una **garantía
de no duplicado a nivel de base de datos**:

```sql
CREATE UNIQUE INDEX IF NOT EXISTS tickets_source_ref_uniq
  ON public.tickets (source_ref)
  WHERE source_ref IS NOT NULL;
```

Esto hace la idempotencia **defensiva en dos niveles**: la tabla de mensajes procesados
(evita reintentos) y la columna en `tickets` (evita el duplicado aunque alguien inserte
el ticket por otra vía).

> Nota: `channel` ya existe como `text` con default `'manual'`. Se usará el valor
> `'imap'`. `source_ref` es un añadido **no obligatorio** — si el usuario prefiere no
> tocar `tickets`, la garantía de unicidad queda solo en
> `imap_processed_messages`.

---

## 4. Modelo de idempotencia y control de duplicados

### 4.1 Jerarquía de defensas

| Nivel | Mecanismo | Cubre |
| :--- | :--- | :--- |
| **L1 — Red de fetch** | `UID SEARCH <last+1>:*` | Nunca se reprocesa lo anterior al cursor |
| **L2 — Índice del buzón** | `UNIQUE (mailbox, uidvalidity, uid)` | Reintento del mismo UID |
| **L3 — Índice del ticket** | `UNIQUE` en `tickets.source_ref` | Inserción duplicada por otra vía |
| **L4 — Message-ID** | Índice + `imap_excluded_message_ids` | Mismo correo por otro canal (Resend) |
| **L5 — Lógica de negocio** | Hilo por `TCK-XXXX` | Respuestas a tickets existentes |
| **L6 — Filtro de remitente** | `SYSTEM_EMAILS` | Auto-notificaciones del propio sistema |

### 4.2 Flujo de idempotencia por mensaje

```
procesarMensaje(msg):
  1. INSERT INTO imap_processed_messages (mailbox, uidvalidity, uid, status='processing')
       ON CONFLICT (mailbox, uidvalidity, uid) DO NOTHING
     → si 0 filas: el mensaje ya se procesó. RETURN 'duplicate' (no tocar nada).

  2. Si message_id ∈ imap_excluded_message_ids  → UPDATE status='skipped' → RETURN

  3. ¿El mensaje tiene adjuntos huge / cuerpo > límite? → policy de skip oLb.

  4. Ejecutar pipeline de negocio (reutilizado de receive-ticket-email):
       - ¿Asunto referencia TCK-XXXX?
           → insertar comentario en ticket_comments (+ reopen ≤30d)
           → UPDATE status='processed', outcome='comment_added'/'reopened'
           → COMMIT
       - Si no:
           → INSERT en tickets (folio por trigger), ticket_comments si aplica,
             ticket_history, ticket_attachments
           → UPDATE status='processed', outcome='ticket_created'
           → COMMIT

  5. Si cualquier paso falla:
       → UPDATE status='error', error_stage, error_message, attempts=attempts+1
       → ROLLBACK del ticket (nada parcial)
       → NO avanzar last_processed_uid más allá de este UID
```

### 4.3 Atomicidad: por qué una única transacción

El patrón `INSERT processed → crear ticket → UPDATE processed` **dentro de la misma
transacción** garantiza que:

- Si el ticket se crea, el mensaje queda registrado como `processed`.
- Si el mensaje queda `processed`, el ticket existe (o la acción fue un comentario).
- **No existe el estado intermedio "ticket creado pero mensaje no registrado"**, que
  permitiría que un reintento generara un segundo ticket.

Implementación: `supabase-js` no expone transacciones multi-sesStatement directamente;
se usa una **RPC de Postgres** (SECURITY DEFINER, `service_role` only) que encapsula
la lógica, o bien el patrón `INSERT processed` como *claim* previo con estado
`processing` y reconciliación posterior. **Se recomienda la RPC** por ser atómica real.

### 4.4 Arbitraje IMAP ↔ Resend ↔ FreeScout

Los tres consumidores plausibles ven el mismo dominio `@komanda.mx`. Reglas:

1. **El lector IMAP registra** el `Message-ID` de todo mensaje que consume en
   `imap_processed_messages`.
2. **El pipeline Resend** (canal B) no se modifica en este trabajo
   (restricción explícita: *"no modificar `receive-ticket-email`"*).
3. **El punto de unión** es `imap_excluded_message_ids`: cualquier canal que consuma un
   correo lo registra ahí, y el canal IMAP lo respeta.
   - Esto exige una modificación **pequeña y opcional** en `receive-ticket-email`
     (una línea de INSERT), que está **fuera de alcance** de esta fase y se propone
     como Fase 4 opcional, sujeta a autorización.
4. **Filtro de remitentes del sistema:** se replica la lógica de `SYSTEM_EMAILS`
   (`soporte@komanda.mx`, `noreply@`, `no-reply@`) — evita que el acuse de recepción
   que el propio sistema envía a `soporte@komanda.mx` genere un ticket.
   **Este punto es crítico:** el acuse de recepción sale *de* `soporte@komanda.mx` *hacia*
   el cliente, por lo que no vuelve a INBOX; pero las notificaciones internas sí.

---

## 5. Estrategia de exclusión de correos históricos

El buzón tiene **6 829 mensajes** en INBOX. Procesarlos todos generaría un tsunami de
tickets. La exclusión tiene **cuatro capas** (defensa en profundidad).

### 5.1 Capa 1 — Arranque con cursor vacío: NO se barre el buzón

Si no existe fila en `imap_sync_cursor` para el buzón, el lector **no** empieza en UID 1.
Regla:

> **Un buzón sin cursor inicializado se considera "en frío": no se procesa nada hasta
> que un operador establezca explícitamente el punto de partida.**

Esto evita por defecto el inadvertido barrido de 6 829 mensajes. El modo "primer
arranque" queda documentado en §5.3.

### 5.2 Capa 2 — Búsqueda inicial acotada por fecha

Cuando se establece el cursor inicial, la búsqueda se acota por **fecha del header
`Date`**, no por cantidad:

```
UID SEARCH SINCE <fecha-corte>      -- p. ej. 1-Sep-2026
```

Criterio de elección de la fecha de corte:
- Posterior a la fecha de puesta en marcha del sistema.
- Suficientemente reciente para capturar el correo "vivo" que espera ser convertido en
  ticket.
- Configurable por parámetro de la invocación (`since`) o por la tabla de configuración.

**Complemento necesario:** `SINCE` filtra por `INTERNALDATE`, no por el header `Date`.
Un correo con `Date` manipulado (más antiguo) pero entregado hoy **quedaría fuera**.
Por eso, tras un `SEARCH SINCE`, se ejecuta un segundo `SEARCH` por texto en el
asunto para recuperar los casos con referencia `TCK-`:

```
UID SEARCH SINCE <fecha-corte> TEXT "TCK-"
```

Esto no introduce históricos de otros remitentes y rescata respuestas a tickets que
llegaron con fecha manipulada. Es una búsqueda de texto sobre 6 829 mensajes — **el
servidor la indexa**; el volumen es aceptable y ocurre una sola vez.

### 5.3 Capa 3 — Modos de arranque explícitos

| Modo | Parámetro | Comportamiento | Uso |
| :--- | :--- | :--- | :--- |
| `cold` (por defecto) | — | No hace nada; registra en el log que falta inicializar | Estado seguro inicial |
| `since` | `since=YYYY-MM-DD` | Siembra el cursor con `SEARCH SINCE` + `SEARCH TEXT "TCK-"` | Arranque controlado |
| `latest` | `latest=N` | Siembra con los N mensajes más recientes | Prueba de humo |
| `uid` | `from_uid=N` | Siembra a partir de un UID concreto | Recuperación dirigida |

En todos los modos, el cursor se inicializa con `last_processed_uid = 0` y
`uidvalidity = <actual>`, y **cada UID encontrado se registra** en
`imap_processed_messages` con `status='skipped'`, `outcome='excluded_historical'`.
Así el histórico queda **marcado como visto sin procesarse**, y un `UID SEARCH` posterior
no lo re-trae.

### 5.4 Capa 4 — Lista de exclusión explícita

`imap_excluded_message_ids` (Message-ID) para:
- Mensajes ya consumidos por el canal Resend.
- Mensajes de boletines/newsletter (patrón `List-Unsubscribe`).
- Mensajes deIREMOVE-VERSIÓN de solo lectura.
- Autorreportes y ruido operativo.

### 5.5 Capa 5 — Filtros de contenido (no históricos)

Descartados con registro `skipped` + `outcome`:
- Remitente en `SYSTEM_EMAILS`.
- Asunto sin参考 `TCK-` y sin cuerpo útil → en realidad **se crea ticket** (un correo
  sin referencia es una solicitud nueva legítima). El filtro aplica a:
- `Precedence: bulk` / `List-Id` → newsletter.
- Tamaño total > límite (p. ej. 25 MB) → `skipped` con motivo, no se pierde
  silenciosamente.

---

## 6. Concurrencia, reintentos, errores y recuperación

### 6.1 Concurrencia

**Riesgo:** dos ejecuciones simultáneas (p. ej. cron disparado mientras corre un
disparo manual) podrían procesar los mismos mensajes.

**Defensa en tres capas:**

**Capa 1 — Lock en Postgres (advisory lock).**
```sql
SELECT pg_try_advisory_lock(hashtext('imap-poll:' || 'INBOX'));
```
Si devuelve `false`, la ejecución aborta inmediatamente con
`{"ok": false, "reason": "ya hay una ejecución en curso"}`. Es atómico y no requiere
infraestructura extra. `pg_try_advisory_lock` (no `pg_advisory_lock`) evita esperas.

**Capa 2 — Claim atómico del mensaje.**
El `INSERT ... ON CONFLICT DO NOTHING` sobre `imap_processed_messages` actúa como
"claim": solo una ejecución gana el derecho a procesar un UID dado.

**Capa 3 — Cursor con compare-and-swap.**
```sql
UPDATE imap_sync_cursor
   SET last_processed_uid = :nuevo
 WHERE mailbox = :mbox
   AND last_processed_uid = :esperado   -- el valor leído al inicio
```
Si `rowCount = 0`, otra ejecución movió el cursor → esta ejecución no lo pisa.

### 6.2 Reintentos

**Política por tipo de fallo:**

| Tipo | Ejemplos | Acción | Reintento |
| :--- | :--- | :--- | :--- |
| **Transitorio** | TLS handshake fail, timeout, `421`/`450` IMAP, error de red, 5xx de OpenRouter | Registrar error; **no avanzar cursor** | Próxima pasada (con backoff) |
| **Permanente por mensaje** | MIME corrupto, adjunto ilegible, `Message-ID` ausente | `status='skipped'` con motivo | No reintentar |
| **Permanente de configuración** | Secret ausente, host inválido | Abortar toda la pasada | No reintentar hasta corregir |
| **Duplicado** | Ya registrado | `status='duplicate'` | No reintentar |

**Backoff exponencial** sobre `consecutive_errors` en el cursor:

```sql
-- El cálculo del delay lo hace el invocador; la BD solo persiste el contador.
delay_segundos = min(300, 2 ^ min(consecutive_errors, 8))
```
| `consecutive_errors` | Delay |
| :--- | :--- |
| 1 | 2 s |
| 2 | 4 s |
| 3 | 8 s |
| … | … |
| 8+ | 300 s (5 min) |

Un único éxito pone `consecutive_errors = 0`.

**Límite de errores consecutivos:** si supera un umbral (p. ej. 10), el cursor marca
`status='degraded'` y la ejecución devuelve un error explícito en lugar de un `ok`
engañoso. La，沿 chronicle de `imap_run_log` queda la traza.

### 6.3 Recuperación ante interrupciones

**Escenario:** la función muere a mitad del lote (timeout de la plataforma, OOM, red).

| Momento de la muerte | Estado en BD | Recuperación |
| :--- | :--- | :--- |
| Antes del `EXAMINE` | Cursor intacto | La siguiente pasada repite desde cero. Sin efectos. |
| Después del `EXAMINE`, antes del primer mensaje | Cursor intacto, `uidnext_observed` quizá escrito | Igual. |
| Con N mensajes ya procesados | Cursor avanzado hasta el último confirmado | La siguiente pasada retoma desde ahí. Los ya confirmados no se reprocesan (L2). |
| A mitad de un mensaje | `status='processing'` (claim) o nada si la transacción no llegó a commit | **Caso crítico**: el claim quedaría colgado. |

**Solución al claim colgado:** añadir `claimed_at` a `imap_processed_messages`. Un claim
con `status='processing'` y `claimed_at` más antiguo que N minutos se considera
**abandonado** y se reinsume (se reintenta el mensaje). Esto evita que un mensaje quede
bloqueado para siempre.

**Reinicio forzado del cursor:** un operador puede resetear `last_processed_uid` a un
valor anterior. Los mensajes ya registrados en `imap_processed_messages` con
`status='processed'` **no se reprocesan** (L2 los salta). Por eso el reset del cursor es
seguro: la idempotencia real está en la tabla de mensajes, no en el cursor.

### 6.4 Timeout de la plataforma

Las Edge Functions tienen un límite de ejecución. Mitigaciones:
- Lotes acotados: `MAX_MESSAGES_PER_RUN` (por defecto 50). Si hay más pendientes, el
  cursor queda listo para la siguiente pasada.
- Tope por mensaje: `MAX_MESSAGE_BYTES` (por defecto 25 MB) → `skipped` con motivo.
- `fetch` con `AbortController` y timeout (patrón `fetchWithTimeout` ya existente en el
  repo) para las llamadas a OpenRouter/Cloudinary/Resend.
- El trabajo pesado de IA se hace **después** de registrar el mensaje, y su fallo
  degrada a `keyword_fallback` (como ya hace `receive-ticket-email`), sin perder el
  ticket.

---

## 7. Riesgos

| # | Riesgo | Severidad | Prob. | Mitigación |
| :--- | :--- | :--- | :--- | :--- |
| R1 | **Duplicado de tickets** si el cursor avanza antes de confirmar | 🔴 Alta | Baja | Atomicidad ticket+mensaje (§4.3) + `UNIQUE` triple + `source_ref` |
| R2 | **Procesamiento masivo** de 6 829 correos históricos | 🔴 Alta | Media | Cursor en frío por defecto + `SINCE` + modos explícitos (§5) |
| R3 | **Modificación de flags** del buzón | 🔴 Alta | Baja | `EXAMINE` + `BODY.PEEK[]`; el servidor rechaza `STORE` en read-only |
| R4 | **Doble consumo IMAP** si FreeScout también lee `mail.komanda.mx` | 🟠 Media | Baja | Aclarar propiedad del buzón (§1.6); si aplica, `UID SEARCH` por rango y cursor coordinado |
| R5 | **Reset de `UIDVALIDITY`** (recreación del buzón) deja el cursor inservible | 🟠 Media | Baja | Detección explícita + re-barrido acotado por fecha + `reset_count` (§2.5) |
| R6 | **Correo sin `Message-ID`** → no se puede deduplicar entre canales | 🟡 Baja | Media | Deduplicación primaria por UID (siempre disponible); `Message-ID` es solo apoyo |
| R7 | **`SEARCH TEXT` costoso** sobre buzón grande | 🟡 Baja | Media | Solo en la siembra; con `TEXT "TCK-"` es acotado |
| R8 | **Adjuntos grandes o exóticos** rompen el procesamiento | 🟡 Baja | Media | Tope de tamaño; `skipped` con motivo; no se pierde el ticket por un adjunto |
| R9 | **Dos ejecuciones simultáneas** | 🟡 Baja | Media | Advisory lock + claim atómico + CAS del cursor (§6.1) |
| R10 | **Coste de IA** por cada correo | 🟡 Baja | Alta | Reutiliza el clasificador existente; los lotes acotados y el `keyword_fallback` |
| R11 | **Secretos IMAP** expuestos | 🔴 Alta | Muy baja | Solo server-side; nunca en logs ni respuestas; `quoteImap` ya sanitiza |
| R12 | **Esquema real ≠ código**: `ticket_attachments` sin `storage_backend`/`external_url` | 🟠 Media | **Cierto** | Detectar columnas en runtime; o aplicar la migración pendiente en Fase 2 |
| R13 | **Doble ticket por el mismo correo** vía Resend + IMAP | 🟠 Media | Media | `imap_excluded_message_ids` + filtro de remitentes (§4.4) |
| R14 | El buzón se usa también para correo **humano** (no todo es un ticket) | 🟠 Media | Media | Reglas de exclusión por remitente/asunto; el filtro de `SYSTEM_EMAILS` |
| R15 | **`channel='imap'` no distingue subcanales** | 🟢 Baja | Baja | `source_ref` da la trazabilidad fina |

**Sobre R4 y la integración con FreeScout:** como se verificó en §1.6, en este repositorio
**no existe ninguna referencia a FreeScout** y el DNS muestra que FreeScout/Resend
consume `inbound.komanda.mx`, no `mail.komanda.mx`. **El lector IMAP no interfiere con
FreeScout por diseño.** El único punto de contacto es el dominio de remitente, y se
resuelve con las reglas de exclusión. Este punto debe **confirmarse con el usuario**
antes de producción (ver §9, D1).

---

## 8. Plan de implementación por etapas

Cada etapa es independiente, reversible y no toca producción hasta la última.

### Fase 0 — Validación en frío (sin escribir nada)

**Objetivo:** confirmar los supuestos de IMAP sin crear ni un solo ticket.

- Crear una función de **diagnóstico de solo lectura** que:
  - ejecute `CAPABILITY` post-login y reporte `ENABLE`/`UIDPLUS`/`QRESYNC`;
  - ejecute `EXAMINE` y reporte `UIDVALIDITY`, `UIDNEXT`, `EXISTS`;
  - ejecute `UID SEARCH UID <n+1>:*` con `n` taken del cursor (o `SINCE`) y **solo
    reporte el conteo y el rango de UIDs**, sin `FETCH` de contenido;
  - mida tiempos de cada comando.
- **No se despliega** en esta fase si así se indica; puede ejecutarse en local con
  `deno run` contra el mismo secret.

**Criterio de salida:** tiempos medidos, capacidades confirmadas, y una estimation del
número de mensajes pendientes desde la fecha de corte elegida.

### Fase 1 — Esquema de datos (migración)

- Crear `imap_sync_cursor`, `imap_processed_messages`, `imap_excluded_message_ids`,
  `imap_run_log` con RLS y permisos.
- *(Decisión pendiente)* añadir `tickets.source_ref` + índice único parcial.
- *(Decisión pendiente, R12)* aplicar la migración de `ticket_attachments` que añade
  `storage_backend`/`external_url`, o bien adaptar el lector al esquema real.

**SinEdge Function.** La migración es reversible con `DROP TABLE`.

### Fase 2 — Extracción de la lógica compartida

- Crear `supabase/functions/_shared/ticket-ingesta.ts` con la lógica reutilizable
  (parseo de remitente, limpieza de HTML, hileado por `TCK-`, resolución B2B,
  clasificación, adjuntos, historial).
- `receive-ticket-email` **pasa a consumir ese módulo** sin cambiar su comportamiento.
  Esto cumple la restricción "no modificar `receive-ticket-email`" en su **comportamiento
  observable**; si la interpretación es literal (no tocar ni una línea del archivo), el
  módulo se copia y se documenta la duplicación como deuda técnica.
- Beneficio: la Fase 3 no reimplementa la lógica, y las correcciones futuras se aplican
  a los dos canales a la vez.

### Fase 3 — Lector IMAP (Edge Function)

- `supabase/functions/poll-imap-tickets/index.ts`.
- Cliente IMAP mínimo: `connectTls` + `LOGIN`/`LOGOUT` + lectura de respuestas literales
  (reutilizando el patrón de `imap-connectivity-test`, ya validado en producción).
- Parseo MIME: `Content-Type`, `Date`, `Message-ID`, `From`, `Subject`, partes
  `text/plain` + `text/html`, adjuntos (`Content-Transfer-Encoding` base64 y
  `Content-ID` para `cid:`).
- Orquestación: `EXAMINE` → `UID SEARCH` → por cada UID: `UID FETCH (BODY.PEEK[])` →
  pipeline de negocio → commit → avance del cursor.
- `verify_jwt = true` + `autorizarLlamada()`.

### Fase 4 — Endurecimiento (opcional, requiere autorización)

- Registrar en `imap_excluded_message_ids` los `Message-ID` consumidos por el canal
  Resend (modificación mínima de `receive-ticket-email`).
- Panel/diagnóstico de `imap_run_log` en la UI de Configuración.
- Modo `IDLE` para push en vez de polling (el servidor lo anuncia).

### Fase 5 — Activación

- **Fuera del alcance actual** (restricciones del enunciado): no se activa Cron, no se
  despliega, no se procesa correo.
- Propuesta para cuando se autorice: `pg_cron` → `pg_net` → `poll-imap-tickets` con la
  `service_role` del Vault (patrón **ya existente** en el proyecto: los jobs
  `send-weekly-summary` y `send-monthly-report` usan exactamente este esquema con
  `vault.decrypted_secrets`).

---

## 9. Decisiones que requieren tu autorización

| # | Decisión | Recomendación |
| :--- | :--- | :--- |
| **D1** | ¿El buzón `mail.komanda.mx` (`soporte@komanda.mx`) es **exclusivo** para el pipeline IMAP, o FreeScout también lo consume? | Confirmar antes de la Fase 3. Determina si hace falta arbitraje de consumer |
| **D2** | ¿Añadir `tickets.source_ref` con índice único? | **Sí** — da idempotencia a nivel de BD |
| **D3** | ¿Aplicar la migración pendiente de `ticket_attachments` (`storage_backend`/`external_url`)? | **Sí** — hoy el código escribe columnas que no existen |
| **D4** | Fecha de corte para la siembra inicial | Sugerencia: fecha de puesta en marcha del ITSM. Tú la defines |
| **D5** | ¿Extraer la lógica a `_shared/ticket-ingesta.ts` tocando `receive-ticket-email` (sin cambiar comportamiento) o duplicarla? | Extraer — evita divergencia entre canales |
| **D6** | Canal: ¿nuevo valor `channel='imap'`? | **Sí** — `channel` es `text`, no requiere migración de tipo |
| **D7** | Límite de tamaño de mensaje y lote | Sugeridos: 25 MB/mensaje, 50 mensajes/pasada |

---

## 10. Verificación (sin ejecutar nada)

Este documento **no ejecutó** ningún cambio. Se verificó **en solo lectura**:

- ✅ Conectividad IMAP y capacidades (`CAPABILITY`, TLS 1.3, certificado).
- ✅ DNS de `komanda.mx` / `inbound.komanda.mx` (vía DoH).
- ✅ Esquema real de `tickets`, `ticket_attachments`, `ticket_comments`,
  `ticket_history`, `helpdesk_clients` (vía `information_schema`).
- ✅ Triggers de `tickets` (`generate_ticket_number_trigger`).
- ✅ Función `public.is_admin()`.
- ✅ Contenido de `receive-ticket-email` (1455 líneas).
- ✅ Patrón `autorizarLlamada()` / `rolDelToken()`.
- ✅ Patrón de migración RLS reciente (`ticket_email_settings`).
- ✅ Existencia de `pg_cron` + `pg_net` + `vault.decrypted_secrets` para la activación futura.
- ✅ Ausencia total de referencias a FreeScout en el repositorio.

**No se hizo:** despliegues, activaciones de Cron, procesamiento de correo, cambios en
`receive-ticket-email`, cambios de DNS/MX/Hestia, ni modificaciones de datos de
producción. Sin commits ni push.

---

## Anexo A — Referencias de código

| Elemento | Ruta |
| :--- | :--- |
| Función IMAP actual (validada) | `supabase/functions/imap-connectivity-test/index.ts` |
| Pipeline de tickets por correo | `supabase/functions/receive-ticket-email/index.ts` |
| Autorización reusable | `supabase/functions/_shared/edge-auth.ts`, `jwt-role.ts` |
| Subida de adjuntos | `supabase/functions/_shared/cloudinary-upload.ts` |
| Slim de HTML inline | `supabase/functions/_shared/slim-html.ts` |
| Render de correos de ticket | `supabase/functions/_shared/ticket-email.ts` |
| Configuración de envío | `supabase/functions/_shared/ticket-email-settings.ts` |
| Patrón de migración RLS | `supabase/migrations/20261223120000_ticket_email_settings.sql` |
| Folio del ticket (fuente única) | `supabase/migrations/20261105000001_ticket_number_single_source.sql` |
| Ejemplo de cron + vault | `supabase/migrations/20261214000000_resumen_itsm_cron_vault.sql` |
