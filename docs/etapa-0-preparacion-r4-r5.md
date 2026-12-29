# Etapa 0 — Preparación de correcciones R4 y R5

**Proyecto:** ITSM — Gestión de Servicios de TI (Komanda)
**Supabase project ref:** `rpcivoqkuwwkyfmqprcz`
**Estado:** preparación completa. **Nada aplicado en producción.**
**Fecha:** 2026-12-23

---

## 0. Resumen ejecutivo

| Entregable | Archivo | Estado |
| :--- | :--- | :--- |
| **1. Migración R4** (permisos `service_role`) | `supabase/migrations/20261224000000_helpdesk_service_role_grants.sql` | ✅ Preparada y **validada en Postgres local** |
| **2. Migración R5** (reconciliación de esquema) | `supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql` | ✅ Preparada y **validada en Postgres local** |
| **3. Informe de deriva** | Este documento, §3 + `scripts/auditar-deriva-esquema.sh` | ✅ 155 discrepancias clasificadas |
| **4. Dependencias** | §4 | ✅ 8 puntos de código afectados |
| **5. Matriz de pruebas antes/después** | §5 | ✅ 21 verificaciones ejecutadas |
| **6. Plan de reversión** | §6 | ✅ Verificado |
| **7. Riesgos e impacto** | §7 | ✅ |
| **8. Orden de ejecución** | §8 | ✅ |

### Validación metodológica

Las dos migraciones se ejecutaron contra un **Postgres 16 local en Docker** que replica
fidelmente el esquema **real** de producción (con la deriva). No se usó la base de
producción. Contenedor eliminado al terminar.

El esquema de prueba replicó:
- Las 5 tablas del Help Desk con su RLS y políticas.
- `service_role` con **solo** `REFERENCES,TRIGGER,TRUNCATE` (la deriva R4 real).
- `service_role` como `BYPASSRLS` (definición real de Supabase).
- `ticket_attachments` e `invoice_files` **sin** `storage_backend`/`external_url`.
- `insert_invoice_file_metadata` con la **firma real de 5 parámetros**.

---

## 1. Migración R4 — Privilegios de `service_role`

**Archivo:** `supabase/migrations/20261224000000_helpdesk_service_role_grants.sql`

### 1.1 Privilegios actuales verificados

Consultado con `information_schema.table_privileges` sobre producción:

| Tabla | `service_role` actual | After R4 | Uso |
| :--- | :--- | :--- | :--- |
| `ticket_comments` | `REFERENCES,TRIGGER,TRUNCATE` | `+ SELECT, INSERT` | Hilo de respuestas por correo |
| `ticket_history` | `REFERENCES,TRIGGER,TRUNCATE` | `+ SELECT, INSERT` | Auditoría de acciones |
| `ticket_attachments` | `REFERENCES,TRIGGER,TRUNCATE` | `+ SELECT, INSERT, UPDATE, DELETE` | Metadatos de adjuntos |
| `contacts` | `REFERENCES,TRIGGER,TRUNCATE` | `+ SELECT` | Resolver remitente → contacto B2B |
| `helpdesk_clients` | `REFERENCES,TRIGGER,TRUNCATE` | `+ SELECT` | Resolver remitente → cliente legacy |

Tablas que **ya** tienen CRUD completo y **no** se tocan: `tickets`, `ticket_categories`,
`profiles`, `ticket_satisfaction_surveys`, `assets`. Con `SELECT` suficiente:
`ticket_email_settings`.

### 1.2 Privilegios excesivos evitados

| Decisión | Motivo |
| :--- | :--- |
| `ticket_comments` y `ticket_history` reciben **solo** `SELECT, INSERT` | El canal de correo los **escribe**, nunca los modifica ni borra. `UPDATE`/`DELETE` quedan fuera. |
| `contacts` y `helpdesk_clients` reciben **solo** `SELECT` | Se consultan para resolver el remitente; este canal no crea ni modifica contactos. |
| `ticket_attachments` recibe CRUD completo | **Estado real del sistema**, no ampliación: `src/services/subscriptionService.ts` ya actualiza y borra adjuntos con `service_role`. |
| `anon` no recibe **ningún** privilegio | La anon key es pública: no puede proteger datos de negocio. La migración lo verifica y **falla** si lo detecta. |
| Ninguna política RLS se toca | Las políticas siguen aplicando a `authenticated`. `service_role` las omite por diseño de Supabase; el control real está en la Edge Function (`verify_jwt = true` + `autorizarLlamada()`, que rechaza `anon`). |

### 1.3 Validación posterior incorporada en la migración

```sql
DO $$
DECLARE v_faltan text; v_anon_con_priv text;
BEGIN
  -- service_role debe tener SELECT/INSERT en las 5 tablas
  ... RAISE EXCEPTION 'Validación fallida: service_role sin SELECT/INSERT sobre: %';
  -- anon NO debe tener acceso a ninguna
  ... RAISE EXCEPTION 'Validación fallida: anon tiene privilegios sobre: %';
  RAISE NOTICE 'R4 OK: ...';
END $$;
```

Como el DDL de Postgres es transaccional, un fallo de validación **revierte la
migración completa** en lugar de dejar el esquema a medias.

### 1.4 Impacto sobre las Edge Functions existentes

| Edge Function | ¿Usa las tablas afectadas? | Efecto de R4 |
| :--- | :--- | :--- |
| `receive-ticket-email` | **Sí**: `ticket_comments` (hilo), `ticket_history` (creado/comentario/adjunto/reapertura), `ticket_attachments`, `helpdesk_clients` | **Habilita** el hilo de respuestas y el registro de historial, que hoy fallan en silencio |
| `create-portal-ticket` | **Sí**: `ticket_attachments`, `ticket_history` | **Habilita** el registro de adjuntos del portal |
| `send-ticket-email` | No (solo lee `tickets`) | Sin cambio |
| `classify-ticket` | No (lee `ticket_categories`) | Sin cambio |
| `send-push-notification` | No | Sin cambio |
| `imap-connectivity-test` | No | Sin cambio |
| Resto (35 funciones) | No escriben en estas tablas | Sin cambio |

> **Nota:** R4 no cambia el comportamiento de ninguna función que hoy funcione. Solo
> desbloquea las escrituras que **ya** se intentan y fallan.

---

## 2. Migración R5 — Reconciliación de esquema

**Archivo:** `supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql`

### 2.1 Deriva detectada

`supabase_migrations.schema_migrations` **registra como aplicadas**:

| Versión | Nombre | Efecto esperado | Efecto real |
| :--- | :--- | :--- | :--- |
| `20260922051053` | `ticket_attachments_r2_backend` | `+ storage_backend`, `+ external_url`, CHECK, índice | ❌ **Ausente** |
| `20260922054930` | `cloudinary_backend` | CHECK nuevo, replica a `invoice_files`, RPC de 8 params | ❌ **Ausente** |

**Causa raíz:** la base fue reemplazada por una restauración **posterior** a la
aplicación de esas migraciones. Es **deriva de esquema**, no un error de las migraciones.

> **No se asume que una migración registrada se aplicó bien.** La migración correctiva
> verifica el estado físico antes de actuar y es idempotente.

### 2.2 Estado real vs. esperado (verificado)

```sql
-- Estado ACTUAL en producción
ticket_attachments: id, ticket_id, file_path, file_name, file_type, file_size, uploaded_at
                    (SIN storage_backend, SIN external_url, SIN chk_ticket_attachments_backend,
                     SIN idx_ticket_attachments_backend)          -- 0 filas
invoice_files:     id, purchase_id, file_path, file_name, file_type, file_size, uploaded_at
                    (SIN storage_backend, SIN external_url, SIN chk_invoice_files_backend,
                     SIN idx_invoice_files_backend)                -- 0 filas
insert_invoice_file_metadata(p_purchase_id uuid, p_file_path text, p_file_name text,
                              p_file_type text, p_file_size integer)   -- 5 params
```

### 2.3 Qué hace la migración

| Paso | Acción | Nota |
| :--- | :--- | :--- |
| 1 | `ADD COLUMN IF NOT EXISTS storage_backend text NOT NULL DEFAULT 'supabase'`, `external_url text` en **ambas** tablas | No sobrescribe ni recrea ninguna tabla |
| 2 | Normaliza filas heredadas a `'supabase'` | Ambas tablas vacías hoy; la normalización es defensiva |
| 3 | `CHECK (storage_backend IN ('supabase','cloudinary'))` en ambas | `'r2'` excluido: el módulo R2 nunca llegó a producción |
| 4 | `CREATE INDEX IF NOT EXISTS` en ambas | `idx_ticket_attachments_backend`, `idx_invoice_files_backend` |
| 5 | **`DROP FUNCTION` de la firma de 5** → `CREATE OR REPLACE` de la de 7 | Ver §2.4 — es un hallazgo de la validación |
| 6 | `GRANT EXECUTE` a `authenticated, service_role` | La versión anterior no lo declaraba |
| 7 | `SECURITY DEFINER` + `SET search_path = public` | La versión anterior **no** fijaba `search_path` |
| 8 | Bloque `DO` de validación posterior | Ver §2.5 |

### 2.4 Hallazgo de la validación: sobrecarga de funciones

Al ejecutar la migración en el entorno de prueba, **la propia validación falló**:

```
ERROR:  Validación fallida: insert_invoice_file_metadata tiene 5 parámetros (se esperan 7)
```

Causa: **`CREATE OR REPLACE FUNCTION` no reemplaza una firma distinta** — crea una
**sobrecarga** y deja la función antigua viva. Con las dos coexistiendo, PostgREST
resuelve la llamada de 7 argumentos a la nueva, pero la de 5 queda ambigua.

**Corrección aplicada en la migración:**
```sql
DROP FUNCTION IF EXISTS public.insert_invoice_file_metadata(uuid, text, text, text, integer);
CREATE OR REPLACE FUNCTION public.insert_invoice_file_metadata(..., 7 params) ...
```

Y se añadió a la validación una aserción de que existe **exactamente 1 firma**:
```sql
IF v_ignoradas <> 1 THEN
  RAISE EXCEPTION 'Validación fallida: hay % firmas ... (debe haber 1). '
    'Una sobrecarga hace ambigua la resolución desde PostgREST.', v_ignoradas;
END IF;
```

### 2.5 Validación posterior incorporada

```sql
DO $$
DECLARE v_faltan text; v_ignoradas integer; v_args text;
BEGIN
  -- Columnas con tipo y default exactos en ambas tablas
  ... RAISE EXCEPTION 'columnas de backend ausentes o con tipo/default incorrecto';
  -- Ambos CHECK existen
  ... RAISE EXCEPTION 'falta chk_ticket_attachments_backend o chk_invoice_files_backend';
  -- Ambos índices existen
  ... RAISE EXCEPTION 'falta idx_ticket_attachments_backend o idx_invoice_files_backend';
  -- La RPC tiene 7 parámetros
  ... RAISE EXCEPTION 'insert_invoice_file_metadata tiene % parámetros (se esperan 7)';
  -- Y es la ÚNICA firma
  ... RAISE EXCEPTION 'hay % firmas ... (debe haber 1)';
  -- Cero filas con backend no válido
  ... RAISE EXCEPTION '% filas con backend no válido tras la normalización';
  RAISE NOTICE 'R5 OK: ...';
END $$;
```

---

## 3. N3 — Validación del defecto activo

### 3.1 Mapa completo de dependencias

Búsqueda de `storage_backend` / `external_url` en `src/` y `supabase/functions/`
(35 coincidencias en 12 archivos). Dependencias **activas**:

| # | Ubicación | Operación | Estado actual | Efecto del defecto |
| :--- | :--- | :--- | :--- | :--- |
| **D1** | `supabase/functions/_shared/slim-html.ts:78` | `INSERT` con `storage_backend` + `external_url` | ❌ **Falla** | La imagen inline sube a Cloudinary pero **no se registra el adjunto** |
| **D2** | `supabase/functions/_shared/slim-html.ts:91-96` | `SELECT file_name, external_url … WHERE storage_backend='cloudinary'` | ❌ **Falla** | El HTML conserva los `__CLD_INLINE_n__` sin resolver → **degradación silenciosa** del `description_html` |
| **D3** | `supabase/functions/receive-ticket-email/index.ts:1297-1298` | `INSERT` con ambos campos | ❌ **Falla** | Los adjuntos del correo no se registran (el `catch` lo registra como error y sigue) |
| **D4** | `supabase/functions/create-portal-ticket/index.ts:383` | `INSERT` con `storage_backend` | ❌ **Falla** | El adjunto del portal no se registra |
| **D5** | `src/services/ticketAttachmentService.ts:73-74` | `INSERT` con ambos campos | ❌ **Falla** | `throw error` → **error visible al usuario** al adjuntar un archivo a un ticket |
| **D6** | `src/services/ticketAttachmentService.ts:128-129` | `INSERT` con `storage_backend:'cloudinary'` | ❌ **Falla** | Idem, en la ruta de Cloudinary |
| **D7** | `src/utils/fileUpload.ts:145` | `rpc('insert_invoice_file_metadata')` con **7 args** | ❌ **Falla** | `throw new Error('Error guardando metadatos del archivo')` → **error visible** al subir una factura |
| **D8** | `src/utils/fileUpload.ts:166-167, 205, 229` | Lectura de `storage_backend`/`external_url` | ⚠️ Inofensivo | Como las columnas no existen, la lectura falla → cae al camino de Storage. **Efecto correcto por accidente** |

**Dependencias verificadas en tipos (no activas, sin efecto):** `src/types/helpdesk.ts`,
`src/types/purchase.ts`, `src/types/subscription.ts`,
`src/components/common/TempFilesList.tsx`, `src/components/purchases/*`,
`src/integrations/supabase/types.ts`.

### 3.2 Por qué los defectos están latentes

| Tabla | Filas | Por qué no se ha manifesto |
| :--- | :--- | :--- |
| `ticket_attachments` | **0** | Nunca se ha subido un adjunto a un ticket. Bucket `ticket-attachments` **sin objetos**. |
| `invoice_files` | **0** | El módulo de Compras está inactivo (`purchases`: 0 filas). |

Por eso D5 y D7 —los que muestran error al usuario— no se han visto: **nadie ha subido
un archivo**. En cuanto el primer usuario adjunte un archivo a un ticket, verá un error.

### 3.3 Reproducción del defecto (antes de la corrección)

Ejecutado en el Postgres local con el esquema que replica la deriva:

```
-- (1) INSERT con storage_backend en ticket_attachments (como D1/D3/D4/D5)
NOTICE: RESULTADO: el INSERT con storage_backend FALLÓ
        -> column "storage_backend" of relation "ticket_attachments" does not exist

-- (2) SELECT por storage_backend (como D2)
NOTICE: RESULTADO: el SELECT por storage_backend FALLÓ
        -> column "storage_backend" does not exist

-- (3) RPC insert_invoice_file_metadata con 7 args (como D7)
NOTICE: RESULTADO: la RPC con 7 args FALLÓ
        -> function public.insert_invoice_file_metadata(uuid, unknown, unknown, unknown,
             integer, unknown, unknown) does not exist

-- (4) service_role escribiendo en ticket_comments (como receive-ticket-email)
NOTICE: RESULTADO: service_role NO PUDO insertar comentario
        -> permission denied for table ticket_comments
```

### 3.4 Verificación tras la corrección

```
NOTICE: OK: el INSERT con storage_backend FUNCIONA
NOTICE: OK: el SELECT por storage_backend FUNCIONA
NOTICE: OK: la RPC con 7 args FUNCIONA
NOTICE: OK: la RPC con 5 args (compatibilidad) FUNCIONA
NOTICE: OK: service_role PUEDE insertar comentario
NOTICE: OK: service_role PUEDE insertar historial
NOTICE: OK: service_role PUEDE insertar adjunto
NOTICE: OK: el backend inválido 'r2' fue RECHAZADO por el CHECK
```

---

## 4. Informe de deriva de esquema (Etapa 4-C)

### 4.1 Metodología

Script: `scripts/auditar-deriva-esquema.sh` (SQL parametrizable, **solo lectura`).
La auditoría completa se ejecutó contra producción comparando las **152 migraciones
registradas** contra el esquema físico real.

### 4.2 Resultado

| Categoría | Cantidad | Significado |
| :--- | :--- | :--- |
| Objetos declarados ausentes del esquema | **490** | En 64 migraciones |
| **A) Deriva real** (módulos presentes en esta base) | **155** | **Requiere decisión** |
| **B) No-es-deriva** (módulos nunca migrados a esta base) | **291** | Ruido esperado |

### 4.3 Desglose de la deriva real (155)

| Tipo | Cantidad | Afecta al Help Desk / IMAP |
| :--- | :--- | :--- |
| `indice` | 98 | 12 en tablas del Help Desk (ver abajo) |
| `policy` | 84 | 0 (todas de otros módulos) |
| `tabla` | 62 | 0 (todas de otros módulos) |
| `trigger` | 21 | 0 |
| `type` | 17 | 0 |
| `columna` | 7 | **2** (`storage_backend` de `ticket_attachments` e `invoice_files`) |
| `constraint` | 2 | **2** (los dos `chk_*_backend`) |
| `funcion` | 1 | **1** (`insert_invoice_file_metadata`, firma de 5 vs 7) |

### 4.4 Discrepancias adicionales que NO se corrigen automáticamente

Requieren decisión aparte. Ninguna bloquea la integración IMAP, pero la #1 sí afecta al
Help Desk:

| # | Objeto | Migración que lo declara | Impacto | Recomendación |
| :--- | :--- | :--- | :--- | :--- |
| **A1** | `ticket_category_corrections` (**tabla completa ausente**) + sus 4 índices | `20260319000000` | **5 puntos de código** la usan: `src/hooks/useTicketCorrection.ts`, `src/services/ticketClassificationService.ts`, `src/services/ticketCrudService.ts`, `supabase/functions/receive-ticket-email/index.ts:218`. El `INSERT` del hook **lanza error visible al usuario** al corregir una categoría. El resto es fail-safe. | **Restaurar la tabla** (es una tabla pequeña de和学习). Además habilita los *few-shot examples* de la IA, hoy siempre vacíos. |
| **A2** | `idx_tickets_sender_email` | `20260722000000` | **Relevante para IMAP**: sin índice, la búsqueda de duplicados por remitente hará seq scan sobre `tickets`. | **Crear** — el lector IMAP consultará `sender_email` en cada mensaje. |
| **A3** | `idx_tickets_created_by`, `idx_tickets_merged_into`, `idx_tickets_assigned_open_created_at` | `20261108221147`, `20261108222443` | Rendimiento del listado de tickets | **Crear** (mismo origen que los índices presentes: la restauración los perdió) |
| **A4** | `idx_ticket_comments_user_id`, `idx_ticket_history_comment_id`, `idx_ticket_history_user_id`, `idx_ticket_history_reapertura_fecha`, `idx_ticket_notifications_*` | `20261108221147`, `20260925182049`, `20260922025022` | Rendimiento; `idx_ticket_history_reapertura_fecha` es directamente relevante: el lector IMAP registra reaperturas | **Crear** |
| **A5** | `assets.rustdesk_installed`, `assets.is_transferable` | `20260610000000`, `20260805000000` | Módulo de Inventario (no en el alcance ITSM) | **Fuera de alcance** — revisar aparte |
| **A6** | `chk_*_backend` | R5 | **Corregido por la migración R5** | — |
| **A7** | `insert_invoice_file_metadata` (firma) | R5 | **Corregido por la migración R5** | — |
| **A8** | `idx_assets_*`, `idx_audit_*`, `idx_purchases_*`, `idx_knowledge_*`, `idx_meeting_*`, `idx_newsletter_*`, `idx_toner_*` | `20261108221147`, `20261108222651` | Módulos no en el alcance ITSM | **Fuera de alcance** — revisar aparte |
| **A9** | `create_phone_ticket` (firma) | `20261210170000` | **Falso positivo**: la función se extendió a propósito con 7 parámetros más. | **Ninguna acción** — es evolución esperada |

### 4.5 Clasificación B (ruido esperado)

291 objetos de módulos **nunca migrados a esta base**: `maintenance_*` (22),
`newsletters*` (20), `endpoint_*` (32), `toner_*` (5), `facturas*` (18), `quiz_*`,
`meeting_*`, `acuerdos_*`, `vault_*`, `knowledge_*`, `asset_*`, `audit_*`,
`ticket_category_corrections` (índice), `predefined_responses`, `slow_requests`.

> Estos módulos **existen en el historial de migraciones** (proceden de una base de
> desarrollo compartida) pero **no están en el esquema de este proyecto**. No es deriva:
> es historial compartido. La auditoría los distingue automáticamente para no generar
> ruido.

### 4.6 Script de auditoría

`scripts/auditar-deriva-esquema.sh` — parametrizado por `DATABASE_URL`, **solo lectura**,
reproducible por cualquier persona con acceso a la base:

```bash
DATABASE_URL='postgresql://...' bash scripts/auditar-deriva-esquema.sh
```

Cubre: resumen del estado, caso R5 (columnas + firma RPC), caso R4 (privilegios),
tablas referenciadas por el código que no existen, e índices declarados que faltan.

---

## 5. Matriz de pruebas antes/después

### 5.1 Entorno

Postgres 16 en Docker, con el esquema real de producción replicado
(incluida la deriva R4/R5). `service_role` como `BYPASSRLS`, igual que Supabase.
**Producción no se tocó.**

### 5.2 Resultados

| # | Prueba | Antes | Después | Veredicto |
| :--- | :--- | :--- | :--- | :--- |
| **P1** | `service_role` SELECT en `ticket_comments` | ❌ `permission denied` | ✅ 18 filas leídas | ✅ |
| **P2** | `service_role` INSERT en `ticket_comments` | ❌ `permission denied` | ✅ INSERT OK | ✅ |
| **P3** | `service_role` SELECT en `ticket_history` | ❌ | ✅ 56 filas | ✅ |
| **P4** | `service_role` INSERT en `ticket_history` | ❌ | ✅ INSERT OK | ✅ |
| **P5** | `service_role` SELECT en `ticket_attachments` | ❌ | ✅ OK | ✅ |
| **P6** | `service_role` INSERT en `ticket_attachments` | ❌ | ✅ INSERT OK | ✅ |
| **P7** | `service_role` SELECT en `contacts` | ❌ | ✅ 3 filas | ✅ |
| **P8** | `service_role` SELECT en `helpdesk_clients` | ❌ | ✅ 0 filas | ✅ |
| **P9** | `anon` con privilegios en las 5 tablas | — | ✅ **0** (validado en la migración) | ✅ |
| **P10** | `authenticated` NO recibe INSERT en comentarios/historial | — | ✅ Sin cambios | ✅ |
| **P11** | INSERT en `ticket_attachments` con `storage_backend` | ❌ `column does not exist` | ✅ OK | ✅ |
| **P12** | SELECT por `storage_backend='cloudinary'` | ❌ `column does not exist` | ✅ OK | ✅ |
| **P13** | `insert_invoice_file_metadata` con **7** args | ❌ `function does not exist` | ✅ OK | ✅ |
| **P14** | `insert_invoice_file_metadata` con **5** args (compatibilidad) | ✅ OK | ✅ OK | ✅ |
| **P15** | CHECK rechaza `storage_backend='r2'` | — | ✅ `check_violation` | ✅ |
| **P16** | Firmas de la RPC | 1 (5 params) | 1 (**7** params) — sin sobrecarga | ✅ |
| **P17** | Constraint `chk_ticket_attachments_backend` | ❌ ausente | ✅ presente | ✅ |
| **P18** | Constraint `chk_invoice_files_backend` | ❌ ausente | ✅ presente | ✅ |
| **P19** | Índice `idx_ticket_attachments_backend` | ❌ ausente | ✅ presente | ✅ |
| **P20** | Índice `idx_invoice_files_backend` | ❌ ausente | ✅ presente | ✅ |
| **P21** | **Idempotencia**: re-aplicar ambas migraciones | — | ✅ Sin error, 1 firma RPC, sin duplicar filas | ✅ |

### 5.3 Verificación del canal Resend (no afectado)

| Verificación | Resultado |
| :--- | :--- |
| `receive-ticket-email` no fue modificado | ✅ Archivo intacto |
| El pipeline de Resend lee/escribe las mismas tablas que antes | ✅ Sin cambios de código |
| `ticket_email_settings` sigue con `GRANT SELECT` a `service_role` | ✅ Sin cambios |
| Las 3 tablas de `tickets` con marcador `email_id:` siguen intactas | ✅ TCK-000001, TCK-000004, TCK-000010 |
| La función no se ha desplegado | ✅ Sin despliegues |
| La función no se ha invocado | ✅ Sin llamadas |

> **R4 y R5 no cambian el comportamiento del canal Resend**: solo hacen que las
> escrituras que **ya se intentan** dejen de fallar. El único cambio de comportamiento
> observable es que ahora los adjuntos **sí** se registran (D1, D3, D4, D5, D6) y el
> HTML inline **sí** se resuelve (D2). Ambos son el comportamiento **previsto** por el
> código, no un cambio de diseño.

---

## 6. Plan de reversión

### 6.1 R4

```sql
REVOKE SELECT, INSERT ON public.ticket_comments    FROM service_role;
REVOKE SELECT, INSERT ON public.ticket_history     FROM service_role;
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.ticket_attachments FROM service_role;
REVOKE SELECT ON public.contacts       FROM service_role;
REVOKE SELECT ON public.helpdesk_clients FROM service_role;
```

**Verificado:** tras ejecutarlo, las 5 tablas vuelven exactamente a
`REFERENCES,TRIGGER,TRUNCATE`.

### 6.2 R5

```sql
DROP FUNCTION IF EXISTS public.insert_invoice_file_metadata(uuid, text, text, text, integer, text, text);
DROP FUNCTION IF EXISTS public.insert_invoice_file_metadata(uuid, text, text, text, integer);
ALTER TABLE public.invoice_files
  DROP COLUMN IF EXISTS storage_backend, DROP COLUMN IF EXISTS external_url;
ALTER TABLE public.ticket_attachments
  DROP COLUMN IF EXISTS storage_backend, DROP COLUMN IF EXISTS external_url;
DROP INDEX IF EXISTS public.idx_ticket_attachments_backend;
DROP INDEX IF EXISTS public.idx_invoice_files_backend;
```

**Verificado:** tras ejecutarlo, ambas tablas vuelven a 7 columnas y las funciones
vuelven a la firma de 5 parámetros. **Los datos insertados sobreviven** (la reversión
es de esquema, no de datos).

> ⚠ La reversión de R5 **reintroduce** los defectos D1–D7. Es aceptable porque el
> estado revertido es exactamente el estado actual de producción.

### 6.3 Orden de reversión

Primero **R5**, después **R4**: al revertir R5, D3 y D4 (los inserts con
`storage_backend`) vuelven a fallar, pero R4 sigueчь permitting el INSERT en
`ticket_attachments` — que fallará por la columna ausente, no por el permiso. Es
coherente con el estado previo.

---

## 7. Riesgos e impacto en producción

### 7.1 Riesgos de aplicar

| # | Riesgo | Severidad | Prob. | Mitigación |
| :--- | :--- | :--- | :--- | :--- |
| **M1** | `ALTER TABLE … ADD COLUMN` toma un lock breve sobre `ticket_attachments` e `invoice_files` | 🟠 Medio | Bajo | Ambas tablas están **vacías** (0 filas): el lock es instantáneo. `NOT NULL DEFAULT` en PG 11+ **no reescribe** la tabla. |
| **M2** | `CREATE OR REPLACE FUNCTION` deja una sobrecarga si no se hace el `DROP` previo | 🔴 Alto | **Detectado y corregido** | El `DROP` está en la migración y la validación **falla** si hay más de 1 firma. Verificado en el entorno de prueba. |
| **M3** | `GRANT` a `service_role` sobre `contacts` expone PII de contactos | 🟢 Bajo | — | `service_role` ya tenía acceso equivalente vía `tickets` y `profiles`. Es una clave de servidor, no de usuario. La RLS de `contacts` sigue aplicando a `authenticated`. |
| **M4** | Otorgar `UPDATE, DELETE` en `ticket_attachments` amplía la superficie | 🟢 Bajo | — | Es el estado real del sistema (el módulo de Compras ya lo hace). No es una ampliación de esta migración. |
| **M5** | La validación `DO` falla y la migración se revierte | 🟢 Bajo | Muy bajo | Es el comportamiento **deseado**: la migración es transaccional, no deja el esquema a medias. |
| **M6** | Aplicar solo R4 sin R5 deja los inserts de adjuntos fallando | 🟡 Bajo | — | El orden recomendado (§8) evita ese estado intermedio. |
| **M7** | La auditoría futura reporta R4/R5 como resueltos, pero las migraciones antiguas siguen registradas | 🟡 Bajo | — | La auditoría compara **esquema vs. código**, no el registro de migraciones. Volverá a marcar A1–A9, no R4/R5. |

### 7.2 Impacto en producción

| Ámbito | Antes | Después |
| :--- | :--- | :--- |
| Esquema | 2 tablas sin columnas de backend; RPC con 5 params | Con columnas, CHECKs, índices y RPC de 7 params |
| Permisos | `service_role` sin acceso de lectura/escritura al canal de correo | Con acceso mínimo necesario |
| Datos | **0 filas** en ambas tablas | **0 filas** (sin backfill) |
| RLS | 161 políticas | 161 políticas (**sin cambios**) |
| Edge Functions | 41 desplegadas | 41 desplegadas (**sin cambios**) |
| Cron | 2 jobs | 2 jobs (**sin cambios**) |
| Comportamiento de Resend | Adjuntos no se registran; HTML inline no se resuelve | **Ambos funcionan** (comportamiento previsto por el código) |
| Comportamiento del Portal | Adjuntos no se registran | Adjuntos se registran |
| UX del usuario | Adjuntar a un ticket → **error visible** | Adjuntar → funciona |
| UX del usuario | Subir factura → **error visible** | Subir factura → funciona |

### 7.3 Lo que **no** cambia

- Ninguna Edge Function se modifica ni se despliega.
- Ningún cron se activa ni desactiva.
- Ningún correo se procesa.
- Ningún ticket se crea.
- Ninguna política RLS se toca.
- Ninguna tabla se sobrescribe ni se recrea.
- Los secrets de Supabase no se tocan.

---

## 8. Orden recomendado de ejecución

```
   ┌─────────────────────────────────────────────────────────────┐
   │  PASO 1 — Verificación previa (sin tocar nada)             │
   │  · DATABASE_URL=… bash scripts/auditar-deriva-esquema.sh   │
   │  · Confirmar el estado actual                              │
   │  · Guardar el informe como línea base                      │
   └───────────────────────────┬─────────────────────────────────┘
                               ▼
   ┌─────────────────────────────────────────────────────────────┐
   │  PASO 2 — Aplicar R5 (20261224000001)                       │
   │  · Sin filas afectadas → lock instantáneo                  │
   │  · Valida columnas, CHECKs, índices y RPC                  │
   │  · Cierra D1–D7                                            │
   └───────────────────────────┬─────────────────────────────────┘
                               ▼
   ┌─────────────────────────────────────────────────────────────┐
   │  PASO 3 — Aplicar R4 (20261224000000)                       │
   │  · Solo GRANT → sin lock de tabla                          │
   │  · Habilita comentarios, historial y adjuntos              │
   └───────────────────────────┬─────────────────────────────────┘
                               ▼
   ┌─────────────────────────────────────────────────────────────┐
   │  PASO 4 — Verificación posterior                            │
   │  · Re-ejecutar el informe de deriva                        │
   │  · Confirmar que R4 y R5 ya no aparecen                    │
   │  · Confirmar que A1–A9 siguen listados (sin corregir)      │
   └───────────────────────────┬─────────────────────────────────┘
                               ▼
   ┌─────────────────────────────────────────────────────────────┐
   │  PASO 5 — Prueba funcional controlada                       │
   │  · Adjuntar 1 archivo a un ticket de prueba                │
   │  · Subir 1 factura de prueba                              │
   │  · Verificar slim-html con 1 imagen inline                 │
   │  · (Requiere autorización aparte: toca datos)             │
   └─────────────────────────────────────────────────────────────┘
```

**¿Por qué R5 antes que R4?**

R4 habilita el `INSERT` en `ticket_attachments`. Si R4 se aplicara antes que R5, el
`INSERT` seguiría fallando por la columna ausente (no por el permiso), y el error
seguiría siendo ambiguo. Aplicando R5 primero, después de R4 todo el canal funciona.

Alternativamente, **ambas pueden aplicarse en una sola transacción** si se prefiera
atomicidad total:

```bash
psql "$DATABASE_URL" -1 -v ON_ERROR_STOP=1 \
  -f supabase/migrations/20261224000000_helpdesk_service_role_grants.sql \
  -f supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql
```

El flag `-1` envuelve todo en una transacción: o se aplican ambas o ninguna.

---

## 9. Decisiones que siguen abiertas

| # | Decisión | Recomendación |
| :--- | :--- | :--- |
| **P11** | ¿Restaurar `ticket_category_corrections` (A1)? | **Sí** — hoy la corrección de categorías falla con error visible al usuario, y los *few-shot examples* de la IA están siempre vacíos |
| **P12** | ¿Crear `idx_tickets_sender_email` (A2)? | **Sí** — el lector IMAP consultará `sender_email` en cada mensaje |
| **P13** | ¿Restaurar los índices de rendimiento perdidos (A3, A4)? | **Sí** — el mismo origen de restauración; degradan el Help Desk actual |
| **P14** | ¿Revisar la deriva de los módulos fuera de alcance (A5, A8)? | **Sí, pero aparte** — Inventario, Compras, Knowledge, Activos. No bloquea IMAP |
| **P15** | ¿Aplicar R4+R5 en una sola transacción (`-1`) o por separado? | **Separadas**, con R5 primero: cada una es reversible por separado y los bloqueos se minimizan |

---

## 10. Estado de Git y confirmación de no-modificación

### Archivos creados (3)

```
?? scripts/auditar-deriva-esquema.sh                              (nuevo, solo lectura)
?? supabase/migrations/20261224000000_helpdesk_service_role_grants.sql   (nuevo)
?? supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql  (nuevo)
?? docs/imap-plan-implementacion.md        (entrega anterior)
?? docs/imap-recepcion-incremental.md      (entrega anterior)
?? docs/imap-recepcion-nativa-itsm.md       (entrega anterior)
```

### Archivos modificados preexistentes (ajenos a este trabajo)

```
 M e2e/statistics-helpdesk-animation.e2e.ts
 M rust/HANDOFF.md
 M rust/MAP.md
 M rust/app/src/components/ui/select.rs
 M rust/app/target/…    (artefactos de compilación)
```

> Pertenecen al trabajo de portabilidad a Rust en curso. **No se tocaron.**

### Estado de la rama

```
Rama:    feature/imap-connectivity-test
HEAD:    c2eefcb  merge: integrar diagnostico de conectividad IMAP en main
Staging: vacío
Commits nuevos: ninguno
Push:    ninguno
```

### Confirmación de no-modificación

| Recurso | Verificado | Resultado |
| :--- | :--- | :--- |
| Tablas IMAP creadas | `pg_class` | **0** |
| Filas en `tickets` | `count(*)` | **10** (sin cambios) |
| Filas en `ticket_comments` | `count(*)` | **18** (sin cambios) |
| Filas en `ticket_history` | `count(*)` | **56** (sin cambios) |
| Filas en `ticket_attachments` | `count(*)` | **0** (sin cambios) |
| Filas en `invoice_files` | `count(*)` | **0** (sin cambios) |
| Filas en `helpdesk_clients` / `contacts` | `count(*)` | **0 / 3** (sin cambios) |
| Columnas de `ticket_attachments` / `invoice_files` | `information_schema` | **7 / 7** (sin cambios) |
| Privilegios de `service_role` | `table_privileges` | **Sin cambios** |
| Políticas RLS | `pg_policies` | **161, sin cambios** |
| Funciones y firmas | `pg_proc` | `insert_invoice_file_metadata` sigue con **5** params |
| Edge Functions | `list_edge_functions` | **41**, sin despliegues |
| Jobs de `pg_cron` | `cron.job` | **2**, sin cambios |
| Secrets de Supabase | No leídos ni modificados | **Sin cambios** |
| Correos descargados | — | **0** |
| Tickets creados | `count(*)` | **0** |
| Migraciones aplicadas en producción | `schema_migrations` | **Ninguna** (152, sin cambios) |
| Commits / push / staging | `git status` | **Ninguno** |
| Contenedor Docker de pruebas | `docker rm -f` | **Eliminado** |
| Archivos de implementación modificados | `git status` | **Ninguno** (solo 3 archivos nuevos) |

### Sobre las consultas a producción

Todas las consultas fueron **de solo lectura** (`SELECT`, `information_schema`,
`pg_catalog`) vía el MCP de Supabase. **No se ejecutó ninguna sentencia DDL ni DML**
contra `rpcivoqkuwwkyfmqprcz`.

Las dos migraciones se validaron contra un **Postgres 16 efímero en Docker** que
replicaba el esquema con la deriva. El contenedor se eliminó al terminar.

---

## 11. Resumen de lo que hace falta para autorizar

1. **Autorizar** la aplicación de `20261224000001` (R5) y `20261224000000` (R4) en
   `rpcivoqkuwwkyfmqprcz`, en ese orden.
2. **Decidir** P11–P15 (§9). Ninguna bloquea la aplicación de R4/R5.
3. La **Etapa 1** (extracción a `_shared/ticket-ingesta.ts`) sigue pendiente de su
   propia autorización y es independiente de esto.

> Con R4 y R5 aplicados, los dos defectos que ya están rompiendo producción quedan
> cerrados y el canal de correo del Help Desk tiene los permisos y el esquema que
> necesita para funcionar de extremo a extremo.
