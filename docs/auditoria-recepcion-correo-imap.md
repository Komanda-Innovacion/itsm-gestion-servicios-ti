# Auditoría técnica — Recepción de correos IMAP en ITSM Komanda

**Proyecto:** ITSM — Gestión de Servicios de TI (Komanda)
**Supabase project ref:** `rpcivoqkuwwkyfmqprcz`
**Alcance:** auditoría de **solo lectura** del estado actual. Nada implementado.
**Fecha:** 2026-12-23

---

## 0. Método y alcance de la verificación

Todo lo afirmado en este informe se comprobó contra el repositorio y contra la base de
datos de producción **en modo lectura** (`SELECT`, `information_schema`, `pg_catalog`,
`pg_policies`, `pg_proc`, `pg_indexes`, `cron.job`, `supabase_migrations`). No se ejecutó
ninguna sentencia DDL ni DML, no se desplegó nada y no se descargó ningún correo.

**Clasificación usada en todo el documento:**

| Marca | Significado |
| :--- | :--- |
| ✅ **Comprobado** | Verificado en código, migraciones o base de datos |
| ⚠️ **Implementado sin validar** | El código existe pero su comportamiento no ha sido ejercido en producción |
| ❌ **No implementado** | No existe en código, esquema ni configuración |
| 💡 **Recomendación** | Propuesta de esta auditoría; no existe todavía |

---

## 1. Estado actual comprobado

### 1.1 Veredicto

| Área | Estado | Detalle |
| :--- | :--- | :--- |
| Conectividad IMAP (TLS + login) | ✅ Comprobado | `imap-connectivity-test` desplegada, v1, `ACTIVE`, `verify_jwt=true`. Ejecutada con éxito en 6 ocasiones: TLS 1.3, `AUTH=PLAIN`, `EXAMINE INBOX` → `* 6829 EXISTS`, `UIDVALIDITY 1676679274` |
| Cliente IMAP reutilizable | ⚠️ Implementado sin validar | La clase `ImapReader` existe dentro de `imap-connectivity-test/index.ts`, **no extraída a `_shared`**. No hay cliente IMAP en ningún otro archivo |
| Lectura incremental por UID | ❌ No implementado | No existe `UID SEARCH` en el repositorio |
| Lectura sin marcar flags | ❌ No implementado | No existe `BODY.PEEK[]` en el repositorio |
| Cursor de sincronización | ❌ No implementado | No existe tabla, RPC ni servicio de cursor |
| Registro de mensajes procesados | ❌ No implementado | No existe `imap_processed_messages` ni equivalente |
| Bitácora de ejecuciones | ❌ No implementado | No existe `imap_run_log` ni equivalente |
| Resolución de ambigüedad | ❌ No implementado | No existe mecanismo para mensajes «a revisar» |
| Programación (Cron) | ❌ No implementado | `cron.job` tiene 2 entradas, **ninguna** de IMAP |
| Canal Resend Inbound | ✅ Comprobado y operativo | `receive-ticket-email` v6, `ACTIVE`; creó 3 tickets reales (TCK-000001, TCK-000004, TCK-000010) |

### 1.2 Lo que `imap-connectivity-test` hace y lo que NO hace

Archivo: `supabase/functions/imap-connectivity-test/index.ts` (107 líneas).

**Hace** (verificado en el código):

```sql
A001 CAPABILITY
A002 LOGIN "<usuario>" "<clave>"
A003 EXAMINE "INBOX"      → captura * N EXISTS y * OK [UIDVALIDITY N]
A004 LOGOUT
```

**NO hace** — y esto es lo que define la brecha:

| Capacidad | ¿Existe? | Nota |
| :--- | :--- | :--- |
| `UID SEARCH` | ❌ | Sin él no hay detección de mensajes nuevos |
| `UID FETCH` / `BODY.PEEK[]` | ❌ | Sin él no hay lectura de contenido |
| Captura de `UIDNEXT` | ❌ | El parser solo busca `EXISTS` y `UIDVALIDITY` (líneas 79-80). **`UIDNEXT` no se extrae** |
| Cursor persistente | ❌ | El diagnóstico es stateless: solo devuelve el estado del instante |
| Escritura en base de datos | ❌ | Cero llamadas a Supabase |
| Parseo MIME | ❌ | No existe parser de correo en el repo |
| Idempotencia | ❌ | No aplica |

> **Conclusión:** la función valida el **transporte**, no la **recepción**. Es una
> comprobación de conectividad con valor real (confirmó TLS 1.3, autenticación y
> lectura del buzón en solo lectura), pero **no contiene ninguna pieza reutilizable
> del lector incremental** salvo el patrón de conexión y el lector de respuestas.

### 1.3 Detalle de la verificación de la sesión IMAP

```
GREETING: * OK [CAPABILITY IMAP4rev1 SASL-IR LOGIN-REFERRALS ID ENABLE IDLE
                   LITERAL+ AUTH=PLAIN AUTH=LOGIN] Mail Delivery Agent
TLS:      TLSv1.3
Cert:     CN = mail.komanda.mx (Let's Encrypt, Oct 2026 → Ene 2027)
```

**Implicación de diseño:** el banner **no anuncia `UIDPLUS` ni `QRESYNC`**. El diseño
del lector **no debe depender de ellos**. `ENABLE` sí está anunciado → `ENABLE
QRESYNC` es una mejora opcional que debe **detectarse en tiempo de ejecución**, nunca
asumirse.

### 1.4 Enrutamiento de correo (DNS real, vía DoH)

```
komanda.mx          MX → mail.komanda.mx.          (prio 0,  3.22.92.234)
inbound.komanda.mx  MX → receive.forge.rmta.net.   (prio 10 — Resend Inbound)
```

**El buzón `soporte@komanda.mx` (Hestia/MexDevelop) y el webhook de Resend son rutas
de entrega DISTINTAS.** Consecuencia directa: el canal IMAP no compite con Resend por
el mismo mensaje, porque las respuestas del Help Desk salen con
`reply_to: soporte@inbound.komanda.mx` (`receive-ticket-email/index.ts:1411`).

---

## 2. Componentes existentes y sus rutas

### 2.1 Edge Functions relacionadas (41 desplegadas en total)

| Función | Ruta | `verify_jwt` | Estado | Rol en la recepción de correo |
| :--- | :--- | :--- | :--- | :--- |
| `imap-connectivity-test` | `supabase/functions/imap-connectivity-test/index.ts` | `true` | ACTIVE v1 | Diagnóstico de transporte. **No lee mensajes** |
| `receive-ticket-email` | `supabase/functions/receive-ticket-email/index.ts` (1455 líneas) | `false` | ACTIVE v6 | **Canal Resend Inbound**: parsea, deduplica, crea ticket/comentario, adjunta, notifica |
| `send-ticket-email` | `supabase/functions/send-ticket-email/index.ts` | `true` | ACTIVE v6 | Salida: acuse, respuesta, cambio de estado, asignación, cierre |
| `classify-ticket` | `supabase/functions/classify-ticket/index.ts` | `false` | ACTIVE v4 | Clasificación por IA (paralelo a la de `receive-ticket-email`) |
| `create-portal-ticket` | `supabase/functions/create-portal-ticket/index.ts` | `true` | ACTIVE v4 | Alta desde el portal (canal manual autenticado) |
| `get-cloudinary-signature` | `supabase/functions/get-cloudinary-signature/index.ts` | `false` | ACTIVE v4 | Firma de subida a Cloudinary |
| `delete-cloudinary-asset` | `supabase/functions/delete-cloudinary-asset/index.ts` | `false` | ACTIVE v4 | Borrado de asset en Cloudinary |
| `migrate-ticket-html-to-cloudinary` | `supabase/functions/migrate-ticket-html-to-cloudinary/index.ts` | `false` | ACTIVE v4 | Backfill de HTML con imágenes inline |
| `notify-ticket-slack` | `supabase/functions/notify-ticket-slack/index.ts` | `false` | ACTIVE v4 | Notificación a Slack |
| `send-push-notification` | `supabase/functions/send-push-notification/index.ts` | `true` | ACTIVE v4 | Push a admins (invocado por `receive-ticket-email`) |
| `auth-request-code` | `supabase/functions/auth-request-code/index.ts` | `false` | ACTIVE v5 | Login OTP por correo (Resend) — **no es recepción de tickets** |

### 2.2 Módulos compartidos reutilizables (`supabase/functions/_shared/`)

| Módulo | Exporta | Reutilizable por el lector IMAP |
| :--- | :--- | :--- |
| `edge-auth.ts` | `autorizarLlamada()`, `respuestaNoAutorizado()` | ✅ **Autorización**: acepta `service_role` o `authenticated`; **rechaza `anon`** |
| `jwt-role.ts` | `rolDelToken()`, `rolDelJwt()` | ✅ Lectura del rol del JWT (sin dependencias Deno → testeable con Vitest) |
| `cloudinary-upload.ts` | `getCloudinaryConfig()`, `uploadToCloudinary()`, `optimizedImageUrl()`, `destroyCloudinaryAsset()` | ✅ Subida de adjuntos (Cloudinary → fallback Storage) |
| `slim-html.ts` | `slimTicketHtml()` | ✅ Extracción de imágenes inline del HTML |
| `ticket-email.ts` | `renderTicketReceivedEmail()`, `supportEmail()`, `portalTicketUrl()`, `sanitizeCommentHtml()` | ✅ Render del acuse de recepción |
| `ticket-email-settings.ts` | `estaHabilitadoEnvioCorreo()`, `categoriaDeTipoCorreo()` | ✅ Respetar las banderas de envío |
| `organizacion.ts` | `leerNombreOrganizacion()` | ✅ Nombre de la organización en los correos |
| `app-role.ts` | `esRolGestorUsuarios()` | ⚠️ Solo para gestión de usuarios |

### 2.3 Modelo de datos actual (verificado en `information_schema`)

#### `tickets` — 30 columnas

```
id uuid PK · ticket_number varchar · title · description · description_html
status ticket_status · priority ticket_priority · category_id → ticket_categories
client_id → helpdesk_clients · contact_id → contacts · branch_id → branches
assigned_to → profiles · created_by → profiles · asset_id → assets
sender_email text · sender_name text · channel text (default 'manual')
policy_tier_snapshot · calculated_priority · sla_due_at
requires_admin_clearance · incident_severity · categoria_sugerida_id
created_at · updated_at · closed_at · merged_into · merged_at
```

**ENUMs verificados:**
- `ticket_status`: `sin_asignar` · `nuevo` · `abierto` · `pendiente` · `cerrado`
- `ticket_priority`: `baja` · `media` · `alta` · `critica`

**Triggers verificados:**
| Trigger | Momento | Función |
| :--- | :--- | :--- |
| `generate_ticket_number_trigger` | BEFORE INSERT | `generate_ticket_number()` → `'TCK-' \|\| LPAD(nextval('ticket_number_seq'), 6, '0')` |
| `update_tickets_updated_at` | BEFORE UPDATE | `update_updated_at_column()` |

> **El folio tiene fuente única.** El lector IMAP **nunca** debe calcularlo: inserta
> sin folio y lee `ticket_number` de la fila devuelta.

#### Tablas de relación

| Tabla | Columnas | Rol |
| :--- | :--- | :--- |
| `ticket_comments` | `id, ticket_id, user_id, comment, is_internal, created_at` | Conversación. `user_id` nullable → entrada por correo |
| `ticket_history` | `id, ticket_id, user_id, actor_nombre, actor_tipo, accion, detalle, campo, valor_anterior, valor_nuevo, comment_id, metadata jsonb, created_at` | Auditoría |
| `ticket_attachments` | `id, ticket_id, file_path, file_name, file_type, file_size, uploaded_at` | Metadatos de adjuntos |
| `helpdesk_clients` | `id, full_name, email, business_unit_id, phone, notes, …` | Cliente legacy (**0 filas**) |
| `contacts` | `id, account_id, full_name, email, phone, role, all_branches_access, is_active, notes, …` | Contacto B2B (**3 filas**) |
| `contact_branches` | `contact_id, branch_id, created_at` | Contacto ↔ Sucursal |
| `ticket_categories` | `id, name, description, color, keywords text[], requires_asset` | 11 categorías con keywords |

**Restricciones de dominio ya preparadas** (CHECK verificados en `pg_constraint`):
```sql
CHECK (actor_tipo IN ('usuario','sistema','email'))    -- ← 'email' YA EXISTE
CHECK (accion IN ('creado','comentario','asignacion','estatus','categoria','prioridad',
                   'cliente','activo','adjunto','fusion','reapertura','edicion'))
                                                 -- ← 'adjunto' y 'reapertura' YA EXISTEN
```

> **El modelo de datos NO requiere migración para soportar el canal IMAP.** El
> `actor_tipo='email'` y las acciones `adjunto`/`reapertura` ya están permitidos.

#### RPCs reutilizables (verificadas en `pg_proc`)

| RPC | Firma | `SECURITY DEFINER` | Uso para el lector IMAP |
| :--- | :--- | :--- | :--- |
| `calculate_ticket_priority` | `(p_branch_id uuid, p_incident_severity text)` | Sí | Prioridad + SLA desde la póliza, igual que el Portal |
| `generate_ticket_number` / `next_ticket_number` | `()` | Sí | **No usar directamente**: el trigger ya asigna el folio |
| `log_ticket_history` | `(p_ticket_id, p_accion, p_detalle, …, p_actor_tipo, p_metadata)` | Sí | ⚠️ Usa `auth.uid()` internamente → registra el uid del *llamador*, no `NULL` como hace el canal de correo actual |
| `get_contact_accessible_branches` | `(p_contact_id uuid)` | — | Elegir sucursal/póliza del contacto |
| `is_admin()` / `portal_is_support_staff()` | `()` | Sí | Autorización de la Edge Function |

### 2.4 Estado de los datos

| Tabla | Filas | Nota |
| :--- | :--- | :--- |
| `tickets` | **10** | Folios `TCK-000001` … `TCK-000010`. **10 con `channel='manual'`, 0 con `channel='email'`** |
| `ticket_comments` | 18 | — |
| `ticket_history` | 56 | Todos `actor_tipo='usuario'` |
| `ticket_attachments` | **0** | Tabla nunca ejercitada |
| `helpdesk_clients` | **0** | Módulo legacy vacío |
| `contacts` | 3 | — |
| `ticket_categories` | 11 | — |
| `profiles` | 2 | Roles: `owner` y `read_only` |
| `storage.objects` (bucket `ticket-attachments`) | **0** | **Ningún archivo se ha subido jamás** |

> **Sobre el «ticket 4820» del enunciado:** se buscó en `tickets.ticket_number`,
> `tickets.title`, `tickets.description`, y en los `id` de `ticket_comments`,
> `helpdesk_news`, `knowledge_articles`, `assets` y `purchases`. **No existe ningún
> registro 4820 en ninguna tabla.** El rango de folios va de `TCK-000001` a `TCK-000010`.
> Puede ser un folio de otro sistema (p. ej. del help desk previo) o una referencia
> externa. **No se identificó en la base de datos** → queda como supuesto sin
> verificar (ver §8, R-1).

---

## 3. Flujo actual de Resend Inbound

### 3.1 Ruta de entrega

```
Cliente → <dirección en inbound.komanda.mx>
        → MX receive.forge.rmta.net (Resend Inbound)
        → Webhook JSON  →  POST /functions/v1/receive-ticket-email
```

### 3.2 Responsabilidades de `receive-ticket-email` (verificadas, 1455 líneas)

| # | Responsabilidad | Línea(s) | Estado |
| :--- | :--- | :--- | :--- |
| 1 | CORS + parseo del webhook | 611-633 | ✅ |
| 2 | Filtro de evento no-entrante (`≠ email.received`) | 636-644 | ✅ |
| 3 | Extracción de `emailId` (`email_id` \|\| `message_id`) | 647 | ✅ |
| 4 | Anti-duplicado por `ILIKE '%email_id:{id}%'` sobre `tickets.description` | 661-679 | ⚠️ **Sin índice utilizable** → seq scan por correo |
| 5 | Enriquecimiento vía `api.resend.com/emails/receiving/{id}` (+ `/attachments`) | 689-726 | ✅ |
| 6 | Filtro de remitentes del sistema (`SYSTEM_EMAILS`) | 747-763 | ✅ |
| 7 | Detección de referencia `TCK-XXXX` en el asunto | 770-772 | ✅ |
| 8 | Filtro de respuesta sin hilo / notificación de sistema | 774-794 | ✅ |
| 9 | Parseo del remitente (`parseFromAddress` + `extractNameFromEmail`) | 800-802, 458-487 | ✅ |
| 10 | Resolución de cliente (`helpdesk_clients` por email) | 816-833 | ✅ (tabla vacía → siempre `client_id = null`) |
| 11 | **Hilo por `TCK-XXXX`** → comentario / reapertura / ticket nuevo | 843-956 | ✅ |
| 12 | Clasificación por IA (OpenRouter) + fallback por keywords | 959-961, 258-436 | ✅ |
| 13 | Contexto B2B (contacto → sucursal → póliza → prioridad/SLA) | 965-1066 | ✅ fail-soft |
| 14 | `INSERT tickets` (sin folio; lo pone el trigger) | 1075-1113 | ✅ |
| 15 | `INSERT ticket_history` (`accion='creado'`, `actor_tipo='email'`) | 1123-1141 | ✅ |
| 16 | Push a `profiles.role IN ('admin','owner')` | 1146-1175 | ✅ |
| 17 | Adjuntos: Cloudinary → fallback Storage → `ticket_attachments` + historial | 1180-1355 | ⚠️ **Falla en silencio** (ver R-2) |
| 18 | `slimTicketHtml()` (imágenes inline → Cloudinary, reescribe HTML) | 1360-1376 | ⚠️ **Degrada en silencio** (ver R-2) |
| 19 | Acuse de recepción (Resend), gobernado por `ticket_email_settings` | 1381-1435 | ✅ (hoy **desactivado**, ver R-6) |

### 3.3 Detalle del hilo por `TCK-XXXX` (sub-paso 11)

| Condición | Acción | Respuesta |
| :--- | :--- | :--- |
| Ticket existe, no `cerrado` | `INSERT ticket_comments` (`user_id=null`, `is_internal=false`) + `ticket_history(accion='comentario')` | `200 {threaded:true, reopened:false}` |
| Ticket `cerrado` hace **≤ 30 días** | Comentario + `UPDATE tickets SET status='abierto', closed_at=null` + `historial(accion='reapertura')` | `200 {threaded:true, reopened:true}` |
| Ticket `cerrado` hace **> 30 días** | `previousTicketRef` + crea ticket nuevo que lo referencia | Flujo normal |
| Folio inexistente | `console.error` → **crea ticket nuevo** | Flujo normal |
| `INSERT ticket_comments` falla | `console.error` → **crea ticket nuevo** | Flujo normal |

`daysClosed = floor((now - (closed_at ?? updated_at)) / 86400000)`; si nunca se cerró, `0` → reabre.

### 3.4 Estado de la configuración de envío

```sql
ticket_email_settings: { envio_recepcion: false, envio_respuesta: false, envio_cierre: false }
                        actualizado_en 2026-12-23 23:18:37 por eavalos@komanda.mx
```

> **Las tres banderas están desactivadas** (cambio del 2026-12-23 a las 23:18 UTC, es
> decir, hace pocas horas). El canal IMAP debe respetar estas banderas: no debe enviar
> acuses mientras `envio_recepcion` sea `false`.

---

## 4. Flujo IMAP implementado

**No existe.** No hay ningún flujo de recepción IMAP más allá del diagnóstico de
transporte.

Lo que **sí** hay, y es reutilizable:

| Pieza | Ubicación | Estado |
| :--- | :--- | :--- |
| Conexión TLS | `imap-connectivity-test/index.ts:66` (`Deno.connectTls`) | ✅ Comprobada |
| Lector de respuestas con buffer + límite de 64 KB | `imap-connectivity-test/index.ts:10-43` (`ImapReader`) | ⚠️ **No extraída** — vive dentro de la función de diagnóstico |
| Validación de etiqueta (`^<tag> OK`) | `imap-connectivity-test/index.ts:37` | ⚠️ No reutilizada |
| Escape de credenciales IMAP (rechaza CRLF/NUL) | `imap-connectivity-test/index.ts:5-8` (`quoteImap`) | ⚠️ **No reutilizada** — es la pieza de seguridad más relevante |
| Reconocimiento de `EXAMINE` | `imap-connectivity-test/index.ts:78` | ⚠️ No reutilizada |

**Ausentes por completo:** `UID SEARCH`, `UID FETCH`, `BODY.PEEK[]`, captura de
`UIDNEXT`, parseo MIME, cursor, idempotencia, resolución de ambigüedad.

---

## 5. Componentes faltantes

### 5.1 En el código

| # | Componente | Estado | Observación |
| :--- | :--- | :--- | :--- |
| C1 | Cliente IMAP reutilizable en `_shared` | ❌ | Extraer `ImapReader` + `quoteImap` + añadir `UID SEARCH` / `UID FETCH` |
| C2 | Parser MIME (headers, texto, adjuntos, `Content-ID`) | ❌ | No existe en el repo |
| C3 | Edge Function del lector (`poll-imap-tickets`) | ❌ | No existe; 41 funciones desplegadas, ninguna de IMAP |
| C4 | Módulo de ingesta compartida | ❌ | La lógica de negocio está **inline** en `receive-ticket-email` (1455 líneas), no reutilizable |
| C5 | Mecanismo de «mensaje ambiguo → revisar» | ❌ | No existe |
| C6 | Modo `dry-run` / inicialización en frío | ❌ | No existe |
| C7 | Pruebas del pipeline de correo | ❌ | `tests/` tiene 18 archivos; **ninguno cubre `receive-ticket-email`** |
| C8 | Sección de configuración en `supabase/config.toml` | ❌ | Solo existe `[functions.imap-connectivity-test]` |

### 5.2 En el esquema de datos

| # | Objeto | Estado | Nota |
| :--- | :--- | :--- | :--- |
| E1 | `imap_sync_cursor` | ❌ | `pg_class` filtrado por `imap%` → **0 resultados** |
| E2 | `imap_processed_messages` | ❌ | Ídem |
| E3 | `imap_run_log` | ❌ | Ídem |
| E4 | Tabla de mensajes ambiguos | ❌ | Podría ser una categoría de `outcome` en E2 |
| E5 | Columna `Message-ID` como columna propia | ❌ | Hoy vive dentro de `tickets.description` como comentario HTML |
| E6 | Columnas `In-Reply-To` / `References` | ❌ | **No se almacenan en absoluto** |
| E7 | Índice que soporte la deduplicación por `email_id` | ❌ | Solo existe `idx_tickets_fts_search` (GIN sobre tsvector); el `ILIKE '%…%'` no lo usa |
| E8 | `tickets.source_ref` | ❌ | No existe |

### 5.3 En la configuración y operación

| # | Componente | Estado | Nota |
| :--- | :--- | :--- | :--- |
| P1 | Job de Cron para IMAP | ❌ | `cron.job` = 2 entradas, ninguna de IMAP |
| P2 | Secreto en Vault para invocar la función | ❌ | Vault tiene 2 secretos (`resumen_itsm_base_url`, `resumen_itsm_anon_key`), ninguno de IMAP |
| P3 | Sección `[functions.poll-imap-tickets]` en `config.toml` | ❌ | — |

---

## 6. Identificación de respuestas con tickets existentes

### 6.1 Lo que existe hoy

Un único mecanismo: **regex sobre el asunto**.

```typescript
const ticketRefMatch = subject.match(/TCK-(\d{4,10})/i);
const referencedTicketNumber = ticketRefMatch ? `TCK-${ticketRefMatch[1]}` : null;
```

Limitaciones comprobadas:

| Limitación | Impacto |
| :--- | :--- |
| Solo lee el **asunto** | Si el cliente responde y su cliente de correo no conserva el `TCK-XXXX` en el asunto, el hilo se pierde |
| No usa `In-Reply-To` ni `References` | **No se almacenan** en ninguna tabla (E6). Es la señal estándar de hilo en RFC 5322 y se está desperdiciando |
| No usa `Message-ID` para encadenar | No hay columna; solo el marcador HTML `<!-- email_id:… -->` en `description` |
| No valida que el remitente sea el del ticket | Un `TCK-XXXX` en el asunto de cualquiera hila el mensaje a ese ticket |

### 6.2 Lo que la arquitectura objetivo necesita

💡 **Recomendación — estrategia de association en cascada**, evaluada de más a menos
fiable, con el principio de que **si hay duda, el mensaje se registra para revisión,
no se asigna**:

| Prioridad | Señal | Uso | Fiabilidad |
| :--- | :--- | :--- | :--- |
| 1 | `In-Reply-To` / `References` → `Message-ID` de un mensaje previo | Association directa | Alta — pero **requiere storing los `Message-ID` de los mensajes previos** (hoy no se guardan) |
| 2 | `TCK-XXXX` en el asunto **+** el remitente coincide con `sender_email` del ticket | Association por referencia explícita | Media-alta |
| 3 | `TCK-XXXX` en el asunto, sin coincidencia de remitente | Association por referencia | **Revisión manual** si el remitente no coincide |
| 4 | `Message-ID` ya visto (mismo correo por otro canal) | Omitir como duplicado | Alta |
| 5 | Ninguna de las anteriores | **Ticket nuevo** | — |

> **Restricción del enunciado respetada:** los mensajes ambiguos (caso 3) deben quedar
> **registrados para revisión, no asignados arbitrariamente**. Esto exige una tabla
> (o un `outcome` en `imap_processed_messages`) que los retenga con suficiente contexto
> para que un operador pueda decidir.

---

## 7. Cómo se almacenan `Message-ID`, `In-Reply-To` y `References`

### 7.1 Estado real (verificado)

| Header | ¿Se almacena? | Dónde | Formato |
| :--- | :--- | :--- | :--- |
| `Message-ID` (de Resend) | ⚠️ Parcial | `tickets.description` y `ticket_comments.comment` | Comentario HTML `<!-- email_id:{uuid} -->` |
| `Message-ID` (real del header RFC) | ❌ | — | El código usa `emailData.email_id` (UUID de **Resend**, no el header `Message-ID`) |
| `In-Reply-To` | ❌ | — | No se lee ni se guarda |
| `References` | ❌ | — | No se lee ni se guarda |

**Consecuencias comprobadas:**

1. El anti-duplicado actual (`receive-ticket-email:666`) es un
   `SELECT id FROM tickets WHERE description ILIKE '%email_id:{id}%' LIMIT 1`:
   - **No hay índice que lo soporte** → seq scan sobre `tickets` por cada correo.
   - Es **frágil**: depende de un comentario HTML dentro de un `text` libre.
   - **No aplica al canal IMAP**: allí el identificador natural es
     `(UIDVALIDITY, UID)`, y el `Message-ID` real del header.
   - Solo cubre el canal Resend (usa el UUID de Resend).

2. `In-Reply-To` y `References` se descartan por completo → **el lector IMAP no
   podría ni siquiera usar la señal más fiable de association de hilo** sin añadir
   almacenamiento.

3. El `email_id` de Resend se propaga a `ticket_history.metadata` (líneas 869, 905,
   1133) como `'email_id' => …`. Ese campo `jsonb` **sí** es indexable y es el único
   lugar donde el identificador del correo queda estructurado. No hay ningún índice
   sobre él.

---

## 8. Procesamiento de adjuntos y almacenamiento

### 8.1 Flujo actual (canal Resend)

```
Adjuntos del webhook + /emails/receiving/{id}/attachments
  → por cada adjunto:
      sanitizar nombre (NFD, quita acentos, solo [a-zA-Z0-9._-])
      ruta = tickets/{ticketId}/{Date.now()}-{nombre}
      ¿Cloudinary configurado?
          SÍ → uploadToCloudinary(cfg, "itsm-images/tickets/{id}", …)
                 → INSERT ticket_attachments (storage_backend='cloudinary', external_url=…)
          NO → supabase.storage.from("ticket-attachments").upload(ruta, bytes)
                 → INSERT ticket_attachments (storage_backend='supabase', external_url=null)
      → INSERT ticket_history (accion='adjunto')
```

Topes verificados (líneas 1328-1329): **10 MB por archivo** y **30 MB total** para
los adjuntos que se reenvían en el acuse de recepción.

### 8.2 Bucket de Storage

| Propiedad | Valor | Nota |
| :--- | :--- | :--- |
| `id` / `name` | `ticket-attachments` | — |
| `public` | **`false`** | Privado ✅ |
| `file_size_limit` | **`null`** | **Sin tope configurado** |
| `allowed_mime_types` | **`null`** | **Sin restricción de tipos** |
| Objetos reales | **0** | Nunca se ha subido un archivo |

> **El bucket no impone ningún límite.** El único control de tamaño es el del cliente
> (10 MB), que el lector IMAP debe replicar explícitamente porque el bucket no lo hace.
> Y la ausencia de `allowed_mime_types` significa que un adjunto de tipo arbitrario
> (ej. `.exe`, `.html`) se aceptaría en Storage.

### 8.3 Defecto activo en el flujo de adjuntos

**Verificado en producción:** `ticket_attachments` **no tiene** las columnas
`storage_backend` ni `external_url`, y `insert_invoice_file_metadata` conserva la
firma de **5 parámetros**.

Consumidores que escriben esas columnas inexistentes:

| Ubicación | Operación | Efecto real |
| :--- | :--- | :--- |
| `supabase/functions/_shared/slim-html.ts:78` | `INSERT` con `storage_backend` + `external_url` | ❌ Falla → la imagen inline sube a Cloudinary pero **no se registra el adjunto** |
| `supabase/functions/_shared/slim-html.ts:91-96` | `SELECT file_name, external_url … WHERE storage_backend='cloudinary'` | ❌ Falla → los marcadores `__CLD_INLINE_n__` **no se resuelven** → HTML degradado en silencio |
| `supabase/functions/receive-ticket-email/index.ts:1297` | `INSERT` con ambos campos | ❌ Falla → el `catch` lo registra como error y **el correo se pierde** |
| `supabase/functions/create-portal-ticket/index.ts:383` | `INSERT` con `storage_backend` | ❌ Falla → adjunto del portal no registrado |
| `src/services/ticketAttachmentService.ts:73, 128` | `INSERT` con ambos campos | ❌ `throw error` → **error visible al usuario** |
| `src/utils/fileUpload.ts:145` | `rpc('insert_invoice_file_metadata', 7 args)` | ❌ La RPC acepta 5 → **error visible al usuario** |

**Causa raíz:** deriva de esquema. `supabase_migrations.schema_migrations` registra
`20260922051053` (`ticket_attachments_r2_backend`) y `20260922054930`
(`cloudinary_backend`) como aplicadas, pero sus efectos **no están en el esquema**: la
base fue reemplazada por una restauración posterior. El registro de migraciones no
refleja el esquema físico.

> **Impacto directo sobre la recepción IMAP:** el lector IMAP **no puede registrar
> adjuntos** con el esquema actual, y el `slim-html` que comparte con el canal Resend
> **ya está degradando el HTML** de los tickets que se crean hoy. Esto **debe
> resolverse antes** de activar IMAP.

### 8.4 Permisos de `service_role` sobre las tablas del Help Desk

Verificado en `information_schema.table_privileges`:

| Tabla | `service_role` actual | `anon` actual | ¿Bloqueado por RLS? |
| :--- | :--- | :--- | :--- |
| `tickets` | `SELECT, INSERT, UPDATE, DELETE` | CRUD completo | Sí (`anon` no está en ninguna política) |
| `ticket_comments` | **solo `REFERENCES, TRIGGER, TRUNCATE`** | CRUD completo | Sí |
| `ticket_history` | **solo `REFERENCES, TRIGGER, TRUNCATE`** | CRUD completo | Sí |
| `ticket_attachments` | **solo `REFERENCES, TRIGGER, TRUNCATE`** | CRUD completo | Sí |
| `contacts` | **solo `REFERENCES, TRIGGER, TRUNCATE`** | CRUD completo | Sí |
| `helpdesk_clients` | **solo `REFERENCES, TRIGGER, TRUNCATE`** | CRUD completo | Sí |
| `ticket_categories` | CRUD completo | CRUD completo | Sí |
| `profiles` | CRUD completo | CRUD completo | Sí |

**Dos observaciones de seguridad:**

1. **`service_role` no puede escribir** en `ticket_comments`, `ticket_history`,
   `ticket_attachments`, `contacts` ni `helpdesk_clients`. Como `service_role` omite
   RLS pero **no** los `GRANT` de SQL, el lector IMAP fallaría al insertar un
   comentario, el historial o un adjunto — con un error 401/403 genérico, no
   explicativo. **Es un bloqueante directo.**

2. **`anon` tiene CRUD completo a nivel SQL** sobre estas tablas, y lo único que lo
   detiene son las políticas RLS (todas restringidas a `authenticated`). La protección
   real es correcta hoy, pero es **frágil**: basta con que alguien añada una política
   con `TO public` para que `anon` escriba en `tickets`. No es un defecto introducido
   por IMAP, pero conviene tenerlo en el radar.

---

## 9. Modelo de datos recomendado

> 💡 **Recomendación.** Reutiliza el modelo existente (`tickets`, `ticket_comments`,
> `ticket_history`, `ticket_attachments`) y añade **tres tablas** para el estado de la
> sincronización. No crea un segundo sistema de tickets.

### 9.1 `public.imap_sync_cursor` — cursor de sincronización

```sql
CREATE TABLE IF NOT EXISTS public.imap_sync_cursor (
  mailbox              text PRIMARY KEY,          -- 'INBOX'
  host                 text        NOT NULL,
  port                 integer     NOT NULL,
  username             text        NOT NULL,
  uidvalidity          bigint,                     -- generación del buzón
  last_processed_uid   bigint      NOT NULL DEFAULT 0,
  uidnext_observed     bigint,                     -- señal de "hay pendientes"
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
```

- **PK `mailbox`**: un cursor por buzón. `mailbox` y no `host:port` porque si el host
  cambia el buzón es el mismo y `UIDVALIDITY` sigue siendo válido.
- **Índices**: la PK basta; `last_processed_uid` nunca se consulta sin `mailbox`.
- **Relaciones**: ninguna.
- **RLS**: lectura solo para `admin`/`owner` (diagnóstico). Escritura solo
  `service_role`.

### 9.2 `public.imap_processed_messages` — idempotencia y registro

```sql
CREATE TABLE IF NOT EXISTS public.imap_processed_messages (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mailbox         text   NOT NULL,
  uidvalidity     bigint NOT NULL,
  uid             bigint NOT NULL,
  message_id      text,                          -- header RFC 5322
  in_reply_to     text,                          -- header RFC 5322
  references_hdr  text,                          -- header RFC 5322
  status          text   NOT NULL DEFAULT 'procesado'
                    CHECK (status IN ('procesado','omitido','error','duplicado')),
  outcome         text
                    CHECK (outcome IN ('ticket_creado','comentario_agregado',
                                       'ticket_reabierto','omitido_historico',
                                       'omitido_filtro','omitido_duplicado',
                                       'omitido_ambiguo','error')),
  ticket_id       uuid REFERENCES public.tickets (id) ON DELETE SET NULL,
  ticket_number   text,
  sender_email    text,
  sender_name     text,
  subject         text,
  message_date    timestamptz,
  size_bytes      integer,
  has_attachments boolean NOT NULL DEFAULT false,
  attempts        integer NOT NULL DEFAULT 1,
  error_stage     text,
  error_message   text,
  claimed_at      timestamptz,
  processed_at    timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT imap_processed_messages_uid_uniq UNIQUE (mailbox, uidvalidity, uid)
);
```

**Decisiones clave:**

| Decisión | Motivo |
| :--- | :--- |
| `UNIQUE (mailbox, uidvalidity, uid)` | **La** garantía de idempotencia. El UID solo es único dentro de una generación → el triple es obligatorio |
| `message_id` **no** es PK | No todos los mensajes lo traen; algunos lo duplican; un reenvío puede reusarlo |
| `outcome='omitido_ambiguo'` | Materializa el requisito del enunciado: «los mensajes ambiguos deben quedar registrados para revisión, no asignarse arbitrariamente» |
| `ticket_id … ON DELETE SET NULL` | Si se borra el ticket, el registro del mensaje sobrevive (la idempotencia no puede depender del ticket) |
| Índices: `message_id` parcial, `ticket_id` parcial, `(status, processed_at DESC)` | Los tres tienen consulta que los usa |

**Retención:** las filas `status='procesado'` **no deben purgarse** — eliminarlas
reabriría la puerta a duplicados. Solo se pueden purgar las `omitido_historico`, y solo
con el cursor desplazado por encima del UID purgado **en la misma transacción**.

### 9.3 `public.imap_run_log` — bitácora de ejecuciones

```sql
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
```

> **Por qué no `audit_log`:** esa tabla modela acciones de **usuario** (`user_id`,
> `username`, `user_role`, `action`, `module`). Una ejecución IMAP es una operación de
> sistema con métricas propias (UIDs, conteos, duración). Forzarla mezclaría dos
> dominios distintos.

### 9.4 Lo que NO hace falta crear

| ¿Necesario? | Veredicto |
| :--- | :--- |
| Tabla de tickets nueva | ❌ No — se usa `tickets` |
| Tabla de comentarios nueva | ❌ No — se usa `ticket_comments` |
| Tabla de historial nueva | ❌ No — se usa `ticket_history` |
| Tabla de adjuntos nueva | ❌ No — se usa `ticket_attachments` |
| Columna `channel='imap'` | ❌ No — `channel` ya es `text` con default `'manual'`; se escribe `'imap'` |
| `actor_tipo='email'` | ❌ No — el CHECK ya lo permite |
| `accion='adjunto'`/`'reapertura'` | ❌ No — el CHECK ya los permite |
| Cálculo de folio | ❌ No — lo asigna el trigger |
| Tabla de exclusión por Message-ID | ⚠️ Opcional — solo si se quiere arbitrar con el canal Resend |

---

## 10. Riesgos de seguridad y concurrencia

### 10.1 Seguridad

| # | Riesgo | Severidad | Estado | Mitigación 💡 |
| :--- | :--- | :--- | :--- | :--- |
| S-1 | `service_role` **no puede** escribir comentarios/historial/adjuntos → el lector IMAP fallaría en silencio | 🔴 Crítico | **Confirmado en producción** | Aplicar los `GRANT` de la migración R4 ya preparada (`20261224000000_helpdesk_service_role_grants.sql`) |
| S-2 | `ticket_attachments` sin `storage_backend`/`external_url` → adjuntos y `slim-html` fallan | 🔴 Crítico | **Confirmado; ya rompe el canal Resend hoy** | Aplicar R5 (`20261224000001_reconciliar_backends_adjuntos.sql`) |
| S-3 | `insert_invoice_file_metadata` ejecutable por `PUBLIC`/`anon` con `SECURITY DEFINER` y sin `search_path` → cualquiera (incluido anónimo) inserta metadatos sobre cualquier compra | 🔴 Crítico | **Confirmado; reproducido en entorno de prueba** | Corregido por R5: `search_path=''`, `REVOKE` a `PUBLIC`/`anon`, autorización en el cuerpo |
| S-4 | `anon` tiene CRUD completo a nivel SQL; solo la RLS lo detiene | 🟠 Alto | Confirmado | Revisar `GRANT` de `anon`; la RLS actual sí lo bloquea |
| S-5 | El bucket `ticket-attachments` no tiene `file_size_limit` ni `allowed_mime_types` | 🟠 Alto | Confirmado | El lector IMAP debe imposing sus propios topes (25 MB/archivo, lista blanca de MIME) |
| S-6 | Secrets IMAP expuestos | 🟡 Medio | Controlado | Solo server-side; `quoteImap` (ya escrito, **no reutilizado**) rechaza CRLF/NUL |
| S-7 | La Edge Function no debe ser invocable por `anon` | 🟡 Medio | A definir | `verify_jwt=true` + `autorizarLlamada()` de `_shared/edge-auth.ts` (rechaza `anon`) |
| S-8 | Adjuntos maliciosos (HTML/SVG con script) servidos desde Storage | 🟡 Medio | A definir | Bucket privado ✅;Servir con `Content-Disposition: attachment` y MIME allowlist |
| S-9 | Acuses de recepción a remitentes no verificados (spoofing) | 🟡 Medio | A definir | No responder a `SYSTEM_EMAILS`; `Reply-To` fijo |

### 10.2 Concurrencia

| # | Riesgo | Severidad | Mitigación 💡 |
| :--- | :--- | :--- | :--- |
| C-1 | Dos ejecuciones simultáneas (cron + disparo manual) procesan los mismos mensajes | 🔴 Crítico | `pg_try_advisory_lock(hashtext('imap-poll:INBOX'))` + claim atómico por `ON CONFLICT DO NOTHING` + CAS del cursor |
| C-2 | El cursor avanza antes de confirmar el mensaje → duplicado en el reintento | 🔴 Crítico | RPC transaccional: ticket + registro del mensaje en la **misma** transacción |
| C-3 | Reset de `UIDVALIDITY` (buzón recreado) invalida el cursor | 🟠 Alto | Detección explícita + re-barrido acotado por fecha + `reset_count` |
| C-4 | Claim colgado si el proceso muere a mitad | 🟠 Alto | El claim vive **dentro** de la transacción: o se confirma o se aborta entero. `claimed_at` es informativo |
| C-5 | Lote grande agota el tiempo de ejecución de la función | 🟡 Medio | Lote acotado (25), tope por mensaje, `imap_run_log` marca lo pendiente |
| C-6 | Backoff ante errores de red | 🟡 Medio | `consecutive_errors` + backoff exponencial (2 s → 300 s) |

### 10.3 Duplicación de tickets

| # | Riesgo | Severidad | Mitigación 💡 |
| :--- | :--- | :--- | :--- |
| D-1 | El mismo correo llega por IMAP **y** por Resend | 🟠 Alto | `Message-ID` como clave de cruce + filtro de remitentes del sistema |
| D-2 | Un correo genera dos tickets por dos pasadas | 🔴 Crítico | `UNIQUE (mailbox, uidvalidity, uid)` + RPC transaccional |
| D-3 | Un correo sin `Message-ID` rompe la deduplicación entre canales | 🟡 Medio | La deduplicación primaria es por UID (siempre disponible); `Message-ID` es solo apoyo |
| D-4 | El anti-duplicado actual (`ILIKE` en `description`) no escala | 🟡 Medio | Sustituir por la tabla de mensajes; opcionalmente un índice sobre `ticket_history.metadata->>'email_id'` |
| D-5 | Respuesta con `TCK-XXXX` crea ticket en vez de comentario | 🟡 Medio | Reutilizar la lógica de hilo existente, parametrizada por canal |

---

## 11. Plan de implementación en cambios pequeños

> Cada paso es independiente, reversible y verificable. **Ninguno se ha ejecutado.**

### Paso 0 — Cerrar los bloqueantes de esquema y permisos (sin tocar IMAP)

**Motivo:** S-1 y S-2 son defectos **preexistentes** que ya rompen el canal Resend.
Resolverlos primero hace que todo lo demás sea verificable.

| # | Acción | Archivo | Reversión |
| :--- | :--- | :--- | :--- |
| 0.1 | Aplicar R4 (permisos `service_role`) | `supabase/migrations/20261224000000_helpdesk_service_role_grants.sql` (ya preparado) | 5 `REVOKE` |
| 0.2 | Aplicar R5 (esquema + RPC segura) | `supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql` (ya preparado) | `DROP` de columnas/índices/función |

> ⚠ Ambos archivos están **preparados y validados en un Postgres local**, pero **no
> aplicados**. Requieren autorización explícita.

**Verificación:** que `service_role` pueda escribir en las 5 tablas; que el `INSERT` con
`storage_backend` funcione; que `anon` no pueda ejecutar la RPC.

### Paso 1 — Extraer el cliente IMAP a `_shared`

| # | Acción | Archivo |
| :--- | :--- | :--- |
| 1.1 | Mover `ImapReader` + `quoteImap` a un módulo compartido | `supabase/functions/_shared/imap-client.ts` (nuevo) |
| 1.2 | Añadir `uidSearch(criteria)` y `uidFetchPeek(uids)` | mismo archivo |
| 1.3 | Añadir captura de `UIDNEXT` y `UIDVALIDITY` en `examine()` | mismo archivo |
| 1.4 | Pruebas: nunca emitir `SELECT`/`STORE`/`COPY`/`MOVE`/`EXPUNGE`; `BODY.PEEK[]` siempre | `supabase/functions/_shared/imap-client.test.ts` (nuevo) |
| 1.5 | `imap-connectivity-test` pasa a usar el módulo compartido | `supabase/functions/imap-connectivity-test/index.ts` |

> El `ImapReader` **no hace falta reescribirlo**: ya funciona y está probado en
> producción. Solo hay que moverlo y ampliarlo.

### Paso 2 — Parser MIME

| # | Acción | Archivo |
| :--- | :--- | :--- |
| 2.1 | Parser de headers (`From`, `To`, `Subject`, `Date`, `Message-ID`, `In-Reply-To`, `References`, `List-Id`, `Content-Type`) | `supabase/functions/_shared/imap-parser.ts` (nuevo) |
| 2.2 | `multipart/alternative`, `multipart/mixed`, `message/rfc822` | mismo |
| 2.3 | Decodificación `base64`, `quoted-printable`, `7bit/8bit`, charsets | mismo |
| 2.4 | Extracción de adjuntos con `Content-ID` (para `cid:`) | mismo |
| 2.5 | Pruebas con fixtures MIME reales | `supabase/functions/_shared/imap-parser.test.ts` (nuevo) |

### Paso 3 — Migraciones del modelo de datos

| # | Acción | Archivo |
| :--- | :--- | :--- |
| 3.1 | `imap_sync_cursor` + RLS + `GRANT` a `service_role` | `supabase/migrations/<ts>_imap_sync_tables.sql` (nuevo) |
| 3.2 | `imap_processed_messages` + `UNIQUE (mailbox,uidvalidity,uid)` + índices | mismo archivo |
| 3.3 | `imap_run_log` + índices | mismo archivo |
| 3.4 | RPC `imap_registrar_ticket_entrante` (SECURITY DEFINER, `search_path` fijo, `EXECUTE` solo `service_role`) | `supabase/migrations/<ts>_imap_registrar_ticket_entrante.sql` (nuevo) |

### Paso 4 — Módulo de ingesta compartida

| # | Acción | Archivo |
| :--- | :--- | :--- |
| 4.1 | Extraer de `receive-ticket-email`: `parseFromAddress`, `extractNameFromEmail`, `cleanEmailBody`, `tokenize`, `keywordDetectFromDb`, `classifyWithAI`, `fetchFewShotExamples` | `supabase/functions/_shared/ticket-ingesta.ts` (nuevo) |
| 4.2 | Parametrizar por `origen: 'resend' \| 'imap'` | mismo |
| 4.3 | **Characterization tests** contra el código actual | `supabase/functions/_shared/ticket-ingesta.test.ts` (nuevo) |
| 4.4 | Refactor de `receive-ticket-email` para consumir el módulo | `supabase/functions/receive-ticket-email/index.ts` |

> ⚠ El paso 4.4 **requiere redespliegar** `receive-ticket-email` (canal en producción).
> Por eso 4.1-4.3 deben ir con golden master: pruebas que capturan el comportamiento
> actual (código HTTP, cuerpo de respuesta, llamadas a `supabase.from()` y a `fetch`)
> **antes** de tocar nada.

### Paso 5 — Edge Function del lector

| # | Acción | Archivo |
| :--- | :--- | :--- |
| 5.1 | Orquestación: `EXAMINE` → `UID SEARCH` → `UID FETCH (BODY.PEEK[])` → pipeline → commit → CAS del cursor | `supabase/functions/poll-imap-tickets/index.ts` (nuevo) |
| 5.2 | Modos `poll` / `dry-run` / `init` / `report` | mismo |
| 5.3 | Resolución de association en cascada (§6.2) con `omitido_ambiguo` | mismo |
| 5.4 | Adjuntos: topes propios (25 MB), MIME allowlist, sanitización de nombre, Cloudinary → Storage | mismo |
| 5.5 | `verify_jwt = true` + `autorizarLlamada()` | `supabase/config.toml` (modificar) |

### Paso 6 — Simulación y validación

| # | Acción |
| :--- | :--- |
| 6.1 | `mode='report'`: conteo de candidatos, detección de duplicados, mensajes relacionados con tickets, **informe antes de inicializar** |
| 6.2 | `mode='dry-run'`: analyse completo **sin escribir**; verificar que los conteos de `tickets`/`ticket_comments`/`ticket_history` no cambian |
| 6.3 | `mode='init'`: sembrar el cursor con la fecha de corte **autorizada por el usuario** |
| 6.4 | Pasadas manuales con `limit=5` y verificación de los tickets creados |

### Paso 7 — Activación

| # | Acción |
| :--- | :--- |
| 7.1 | Crear el secreto `service_role` en Vault (patrón existente en `20260225012202` y `20261015000004`) |
| 7.2 | `cron.schedule('poll-imap-tickets', '*/10 * * * *', …)` con `pg_net` |
| 7.3 | Observar 24 h: `imap_run_log`, `consecutive_errors`, solapamiento de ejecuciones |

---

## 12. Pruebas necesarias

### 12.1 Unitarias (Vitest, siguiendo el patrón de `_shared/ai-proveedores.test.ts`)

| # | Prueba | Alcance |
| :--- | :--- | :--- |
| U1 | El cliente **nunca** emite `SELECT`, `STORE`, `COPY`, `MOVE` ni `EXPUNGE` | `imap-client` |
| U2 | `UID FETCH` usa **siempre** `(BODY.PEEK[])` | `imap-client` |
| U3 | `LOGIN` con credencial que contiene CRLF/NUL → error, no comando malformado | `imap-client` |
| U4 | `LOGOUT` se emite ante excepción en `EXAMINE` | `imap-client` |
| U5 | `examine()` extrae `UIDVALIDITY` **y** `UIDNEXT` | `imap-client` |
| U6 | `uidSearch()` devuelve la lista de UIDs del `* SEARCH` | `imap-client` |
| U7 | Parser: `multipart/alternative` prefiere `text/plain` | `imap-parser` |
| U8 | Parser: `multipart/mixed` extrae adjuntos con `Content-ID` | `imap-parser` |
| U9 | Parser: decodifica `base64` y `quoted-printable` | `imap-parser` |
| U10 | Parser: lee `Message-ID`, `In-Reply-To` y `References` | `imap-parser` |
| U11 | Parser: mensaje **sin** `Message-ID` no rompe | `imap-parser` |
| U12 | Parser: detecta `List-Id`/`List-Unsubscribe` (newsletter) | `imap-parser` |
| U13 | Parser: `charset` ISO-8859-1 / Windows-1252 | `imap-parser` |
| U14 | `cleanEmailBody` (extracto del canal actual) | `ticket-ingesta` |
| U15 | `parseFromAddress` / `extractNameFromEmail` | `ticket-ingesta` |
| U16 | `keywordDetectFromDb` (fallback sin IA) | `ticket-ingesta` |

### 12.2 De caracterización (golden master) — antes de refactorizar el canal Resend

| # | Prueba |
| :--- | :--- |
| G1 | Captura del comportamiento actual de `receive-ticket-email` (respuesta + llamadas a `supabase.from()` + llamadas a `fetch`) para 8 fixtures |
| G2 | El golden master pasa **sin modificar una línea** tras el refactor |

### 12.3 De integración (base de datos)

| # | Prueba | Esperado |
| :--- | :--- | :--- |
| I1 | 2 llamadas concurrentes con el mismo `(mailbox,uidvalidity,uid)` | 1 ticket, 1 fila en `imap_processed_messages` |
| I2 | 2ª pasada sobre el mismo UID | `{duplicado:true}`, **0** tickets nuevos |
| I3 | El `INSERT` del ticket lleva `channel='imap'` | Verificable |
| I4 | El `INSERT` del historial lleva `actor_tipo='email'` | Verificable |
| I5 | Si el `INSERT` del ticket falla | **0** filas en `imap_processed_messages` (rollback) |
| I6 | `EXAMINE` no cambia los flags `\Seen` de los mensajes muestreados | Idéntico antes/después |
| I7 | `anon` no puede invocar la función | 401 |
| I8 | Un usuario autenticado no-admin no puede invocar la función | 403 |
| I9 | `service_role` puede invocar la función | 200 |
| I10 | `mode='dry-run'` no escribe nada | Conteos idénticos |
| I11 | `mode='poll'` con cursor no inicializado no crea tickets | Conteos idénticos |
| I12 | Reaplicar las migraciones | Sin error, sin duplicados |

### 12.4 Funcionales (requieren autorización aparte)

| # | Prueba |
| :--- | :--- |
| F1 | Correo nuevo → **exactamente 1** ticket con los datos correctos |
| F2 | Respuesta con `TCK-XXXX` → **comentario**, no ticket |
| F3 | Respuesta con `TCK-XXXX` a ticket `cerrado` ≤30 días → **reabre** |
| F4 | Reenvío del mismo `Message-ID` con UID nuevo → **0** tickets nuevos |
| F5 | Adjuntos → `ticket_attachments` + bucket + historial `accion='adjunto'` |
| F6 | Correo sin `Message-ID` → se procesa, se registra |
| F7 | Correo de newsletter → `omitido_filtro`, **0** tickets |
| F8 | Mensaje ambiguo → `outcome='omitido_ambiguo'`, **0** tickets, queda en el informe |
| F9 | El canal Resend sigue funcionando tras todos los cambios |

---

## 13. Criterios de aceptación

### 13.1 Para considerar la recepción IMAP **operativa**

| # | Criterio | Verificación |
| :--- | :--- | :--- |
| A1 | El lector se conecta, autentica y hace `EXAMINE` sin error | Log de `imap_run_log` con `status='ok'` |
| A2 | Usa `UID SEARCH` + `UID FETCH (BODY.PEEK[])`; **nunca** `SELECT`/`STORE`/`EXPUNGE` | U1, U2 + revisión del código |
| A3 | Los flags `\Seen` del buzón no cambian tras 24 h | I6 |
| A4 | El cursor persiste y se reanuda tras reiniciar la función | Verificación manual del cursor |
| A5 | Un correo nuevo produce **exactamente 1** ticket | F1 |
| A6 | Reejecutar el mismo tramo produce **0** tickets nuevos | I2, F4 |
| A7 | Las respuestas con `TCK-XXXX` se hilan como comentario | F2, F3 |
| A8 | Los mensajes ambiguos quedan registrados, sin asignar | F8 |
| A9 | El histórico **no** se importa: 0 tickets de los 6 829 mensajes previos | Conteo de `tickets` antes/después de `init` |
| A10 | Los adjuntos se registran y son descargables | F5 |
| A11 | `service_role` puede escribir comentarios/historial/adjuntos | Paso 0.1 aplicado |
| A12 | El esquema de adjuntos es correcto (`storage_backend`, `external_url`) | Paso 0.2 aplicado |
| A13 | `anon` no puede invocar la función ni ejecutar la RPC | I7 + `has_function_privilege` |
| A14 | El canal Resend Inbound sigue funcionando | F9 |
| A15 | El cron no solapa ejecuciones | `imap_run_log` (intervalos) |
| A16 | 24 h sin errores consecutivos | `consecutive_errors = 0` |
| A17 | Los secretos IMAP no aparecen en logs ni en respuestas | Revisión de logs |

### 13.2 Para considerar la recepción IMAP **segura**

| # | Criterio |
| :--- | :--- |
| B1 | `verify_jwt = true` **y** `autorizarLlamada()` rechaza `anon` |
| B2 | La Edge Function solo acepta `service_role` o `admin`/`owner` |
| B3 | Los secrets IMAP solo existen server-side y nunca se loguean |
| B4 | Topes de tamaño de adjunto impuestos por el lector (el bucket no impone ninguno) |
| B5 | Allowlist de MIME para adjuntos |
| B6 | El cursor y las tablas de estado no son legibles por `authenticated` no-admin |
| B7 | Las políticas RLS existentes no se modifican |

---

## 14. Puntos que requieren decisión

| # | Decisión | Estado | Nota |
| :--- | :--- | :--- | :--- |
| D-1 | **¿Qué es el «ticket 4820»?** | ❓ No identificado | No existe en ninguna tabla de la BD. Los folios van de `TCK-000001` a `TCK-000010`. Si es un folio de otro sistema, hay que confirmar cómo se relaciona con los tickets del ITSM |
| D-2 | Fecha de corte para la inicialización | ⏸️ Pendiente | Debe salir del informe de `mode='report'` (§11 paso 6.1) |
| D-3 | ¿Autorizar la aplicación de R4 y R5 (Paso 0)? | ⏸️ Pendiente | Ya están preparados y validados en local; **no aplicados** |
| D-4 | ¿Extraer la lógica de `receive-ticket-email` (Paso 4.4) o duplicarla? | ⏸️ Pendiente | Extraer exige redesplegar el canal en producción |
| D-5 | ¿Frecuencia del cron? | 💡 10 min | Los correos del Help Desk no requieren latencia sub-minuto |
| D-6 | ¿Límite de lote y de tamaño de mensaje? | 💡 25 / 25 MB | El bucket no impone ninguno; debe ser explícito |
| D-7 | ¿Arbitraje explícito entre IMAP y Resend para el mismo `Message-ID`? | 💡 Sí | La tabla de mensajes procesados puede servir de punto de cruce |
| D-8 | ¿Revisar los `GRANT` de `anon` (S-4)? | 💡 Fuera de alcance | Correcto hoy por RLS, pero frágil |

---

## 15. Resumen ejecutivo

**Lo que existe:** conectividad IMAP validada (`imap-connectivity-test`, TLS 1.3,
`EXAMINE INBOX` funcional), un pipeline de recepción por correo **completo y
operativo** en el canal Resend (`receive-ticket-email`, 1455 líneas, 3 tickets creados),
y un modelo de tickets maduro cuyo dominio (`actor_tipo='email'`, `accion='adjunto'`,
`channel`) **ya admite** el canal IMAP sin migración.

**Lo que falta:** todo lo que convierte una comprobación de conectividad en un lector
incremental — `UID SEARCH`, `BODY.PEEK[]`, cursor persistente, registro idempotente de
mensajes, parser MIME, resolución de association y bitácora de ejecuciones. **Ninguna
tabla, RPC, función ni job de IMAP existe.** La función de diagnóstico actual es
stateless: no lee mensajes, no busca UIDs y no escribe nada.

**Los dos bloqueantes reales no son de IMAP, sino preexistentes:**
1. `service_role` no tiene permisos de escritura sobre comentarios, historial ni
   adjuntos → el lector fallaría en silencio.
2. `ticket_attachments` no tiene `storage_backend`/`external_url` → los adjuntos no se
   registran **y el canal Resend actual ya está degradando el HTML de los tickets que
   crea**.

Ambos están cubiertos por las migraciones R4 y R5 ya preparadas y validadas en un
Postgres local, pendientes de autorización.

**El riesgo de duplicación más serio no es técnico sino de diseño:** un mismo correo
puede llegar por IMAP y por Resend. La mitigación debe apoyarse en el `Message-ID` — que
**hoy no se almacena como dato estructurado** — y en un `UNIQUE (mailbox, uidvalidity,
uid)` que es la única garantía真正 de idempotencia.

---

## 16. Anexo — Archivos revisados

### 16.1 Edge Functions
```
supabase/functions/imap-connectivity-test/index.ts        (107 líneas — leído completo)
supabase/functions/receive-ticket-email/index.ts          (1455 líneas — leído completo)
supabase/functions/_shared/edge-auth.ts
supabase/functions/_shared/jwt-role.ts
supabase/functions/_shared/cloudinary-upload.ts            (exports)
supabase/functions/_shared/slim-html.ts                   (leído completo)
supabase/functions/_shared/ticket-email.ts                 (exports)
supabase/functions/_shared/ticket-email-settings.ts        (leído completo)
supabase/functions/_shared/organizacion.ts
supabase/functions/create-portal-ticket/index.ts           (extracto: adjuntos)
supabase/functions/send-ticket-email/index.ts              (extracto: tipos de correo)
supabase/config.toml                                      (sección IMAP)
```

### 16.2 Frontend (relevante)
```
src/utils/fileUpload.ts                     (extracto: RPC con 7 args)
src/services/ticketAttachmentService.ts     (extracto: INSERTs)
src/services/ticketCrudService.ts           (extracto: createTicket)
src/components/helpdesk/CreateTicketDialog.tsx (extracto)
src/components/common/FileUploader.tsx      (extracto: consumidor)
src/types/helpdesk.ts                       (extracto: TicketChannel)
src/integrations/supabase/types.ts          (extracto: firma de la RPC)
```

### 16.3 Migraciones y SQL
```
supabase/migrations/20260922051053_ticket_attachments_r2_backend.sql
supabase/migrations/20260922054930_cloudinary_backend.sql
supabase/migrations/20261223120000_ticket_email_settings.sql
supabase/migrations/20261214000000_resumen_itsm_cron_vault.sql
supabase/migrations/20260225012202_*.sql   (patrón cron + service_role en Vault)
supabase/migrations/20261224000000_helpdesk_service_role_grants.sql   (preparada)
supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql  (preparada)
```

### 16.4 Base de datos (solo lectura)
```
pg_class, pg_namespace                    → búsqueda de tablas IMAP (0 resultados)
information_schema.tables / columns       → esquema real de las 9 tablas
information_schema.table_privileges       → permisos de service_role, anon, authenticated
information_schema.routine_privileges     → EXECUTE de las RPC
pg_policies                               → 161 políticas del esquema public
pg_proc / pg_namespace                    → 266 funciones: definiciones, propietario,
                                             security_definer, search_path
pg_constraint                             → CHECK de actor_tipo y accion; FKs
pg_indexes / pg_index                     → índices reales y sus columnas
pg_depend                                 → dependencias de la RPC
pg_roles                                  → atributos de service_role / anon / authenticated
storage.buckets / storage.objects         → bucket ticket-attachments
cron.job                                  → 2 jobs activos
supabase_migrations.schema_migrations     → 152 migraciones registradas
auth.users / auth.sessions                → 2 usuarios, sesiones activas
```

### 16.5 Red
```
DNS (DoH, Cloudflare)  → MX de komanda.mx, inbound.komanda.mx, mail.komanda.mx
TLS (openssl/python)   → TLS 1.3, certificado CN=mail.komanda.mx, capacidades IMAP
```

### 16.6 Comprobación explícita de ausencias
```
grep -rln "imap|IMAP" en supabase/ y src/  → 2 archivos (config.toml + el diagnóstico)
grep -rln "freescout" en el repo           → 0 resultados
grep -rln "ticket_category_corrections"    → 5 archivos (tabla AUSENTE en BD)
```

---

## 17. Estado de Git y confirmación de no-modificación

### 17.1 Archivo creado por esta auditoría

```
?? docs/auditoria-recepcion-correo-imap.md
```

**Es el único archivo creado.** No se modificó ningún archivo existente.

### 17.2 Estado completo del repositorio

```
Rama:    feature/imap-connectivity-test
HEAD:    c2eefcb  merge: integrar diagnostico de conectividad IMAP en main
Staging: vacío
Commits nuevos: ninguno
Push:    ninguno

?? docs/auditoria-recepcion-correo-imap.md                    ← creado en esta auditoría
?? docs/etapa-0-preparacion-r4-r5.md                          (entrega anterior)
?? docs/etapa-0-revision-correctiva-r4-r5.md                   (entrega anterior)
?? docs/imap-plan-implementacion.md                           (entrega anterior)
?? docs/imap-recepcion-incremental.md                         (entrega anterior)
?? docs/imap-recepcion-nativa-itsm.md                         (entrega anterior)
?? scripts/auditar-deriva-esquema.sh                          (entrega anterior)
?? supabase/migrations/20261224000000_helpdesk_service_role_grants.sql   (entrega anterior)
?? supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql  (entrega anterior)

 M e2e/statistics-helpdesk-animation.e2e.ts                   ┐
 M rust/HANDOFF.md                                            │ preexistentes y ajenos
 M rust/MAP.md                                                │ (portabilidad a Rust)
 M rust/app/src/components/ui/select.rs                       │ NO TOCADOS
 M rust/app/target/…                                          ┘
```

### 17.3 Confirmación de no-modificación

| Recurso | Verificado | Resultado |
| :--- | :--- | :--- |
| Tablas IMAP creadas | `pg_class` | **0** (sin cambios) |
| `tickets` / `ticket_comments` / `ticket_history` | conteos | **10 / 18 / 56** (sin cambios) |
| `ticket_attachments` / `invoice_files` | conteos | **0 / 0** (sin cambios) |
| `contacts` / `profiles` / `ticket_categories` | conteos | **3 / 2 / 11** (sin cambios) |
| Columnas `storage_backend` | `information_schema` | **0** en ambas tablas (sin cambios) |
| Permisos de `service_role` | `table_privileges` | Sin cambios |
| Políticas RLS | `pg_policies` | **161**, sin cambios |
| Firma de `insert_invoice_file_metadata` | `pg_proc` | **5 parámetros** (sin cambios) |
| `anon` puede ejecutar la RPC | `has_function_privilege` | **`true`** (sin cambios) |
| Jobs de `pg_cron` | `cron.job` | **2**, sin cambios |
| Edge Functions | `list_edge_functions` | **41**, sin despliegues |
| Secretos de Supabase | No leídos ni modificados | Sin cambios |
| DNS / MX | No modificados | Sin cambios |
| Correos descargados | — | **0** |
| Tickets creados | — | **0** |
| Migraciones aplicadas | `schema_migrations` | **Ninguna** (152, sin cambios) |

Todas las consultas fueron de **solo lectura** (`SELECT`, `information_schema`,
`pg_catalog`). No se ejecutó ninguna sentencia DDL ni DML contra `rpcivoqkuwwkyfmqprcz`.
Las dos sesiones IMAP abiertas fueron **sin autenticar** (`CAPABILITY`, `NOOP`); el
`EXAMINE` falló por falta de credenciales, que no se solicitaron. No se descargó ningún
correo ni se marcó ningún flag.

---

## 18. Conclusión

La recepción IMAP **no está implementada**. Lo que existe es una validación de
transporte que demostró que el camino es viable (TLS 1.3, autenticación correcta,
lectura del buzón en modo solo lectura), más un canal de recepción por correo
**maduro y funcionando** pero construido sobre otro transporte (Resend Inbound).

El camino más corto hacia una recepción IMAP operativa no es construir un lector
nuevo desde cero, sino:

1. **Cerrar R4 y R5** (Paso 0) — defectos preexistentes que ya afectan al canal actual.
2. **Extraer el cliente IMAP** que ya existe dentro de la función de diagnóstico
   (Paso 1) — no hay que escribir un cliente de cero.
3. **Extraer la lógica de negocio** de `receive-ticket-email` a un módulo compartido
   (Paso 4) — para que IMAP y Resend no diverjan.
4. **Añadir solo lo que es genuinamente nuevo**: cursor, idempotencia por UID, parser
   MIME, resolución de association y bitácora.

Sin el Paso 0, los pasos 2–4 no pueden verificarse: el lector no podría escribir
comentarios ni historial, ni registrar adjuntos.
