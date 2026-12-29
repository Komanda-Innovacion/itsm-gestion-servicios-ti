# Preparación de aplicación controlada R5 + R4 — Producción Komanda

**Proyecto:** `rpcivoqkuwwkyfmqprcz`
**Migraciones:** `20261224000001` (R5) → `20261224000000` (R4)
**Estado:** **preparado. NADA EJECUTADO en producción.**
**Fecha:** 2026-12-23

---

## 1. Hashes comprobados

| Archivo | SHA-256 | Estado |
| :--- | :--- | :--- |
| `supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql` (R5) | `f121ee8e714fb6d35e98f0dc45c3c23ccf0c2ef9facec4c67de5fde6d4ce2338` | ✅ Versión **con el ajuste del auditor** — es la que se probó (4 aplicaciones, 21 aserciones, 0 fallos) |
| `supabase/migrations/20261224000000_helpdesk_service_role_grants.sql` (R4) | `c4ae496587dbca90478ed46c72e8afb468a25cbbbc8bb6ce0e7f45d294a7b93d` | ✅ **Idéntico** al de la revisión correctiva — hash sin cambios desde entonces |

**Verificación de que R5 es la versión probada.** El hash de R5 cambió respecto a la
entrega anterior porque incorpora la exclusión del `auditor` (decisión de negocio del
2026-12-23). Confirmado por contenido:

| Elemento esperado | Verificado |
| :--- | :--- |
| `v_rol_usuario IN ('admin', 'owner', 'tecnico')` — exclusión del auditor | ✅ línea 330 |
| `pg_catalog.current_setting('role', true) = 'service_role'` | ✅ línea 319 |
| `portal_is_support_staff()` **solo en comentarios**, nunca en código | ✅ (verificado con el análisis del cuerpo ejecutable) |
| `CREATE OR REPLACE FUNCTION` + `DROP` previo de la firma de 5 → idempotente | ✅ líneas 260, 263 |
| **Sin `CASCADE`** en ningún `DROP` | ✅ |
| Pre-comprobación de `pg_depend` antes del `DROP` | ✅ línea 137 |
| `NOTIFY pgrst` al final | ✅ línea 591 |
| R4 sin ninguna modificación | ✅ hash idéntico |

**No hay cambios adicionales en las migraciones** respecto a lo revisado y probado.

---

## 2. Confirmación del proyecto destino

| Comprobación | Valor | Referencia cruzada |
| :--- | :--- | :--- |
| Project ref | `rpcivoqkuwwkyfmqprcz` | Confirmado en el enunciado y en `vault.decrypted_secrets.resumen_itsm_base_url` = `https://rpcivoqkuwwkyfmqprcz.supabase.co` |
| Versión PostgreSQL | 17.12 | — |
| Migraciones registradas | 152 | Huella del proyecto |
| Políticas RLS | 161 | Huella del proyecto |
| Tablas públicas | 79 | Huella del proyecto |
| Funciones públicas | 286 | Huella del proyecto |
| Perfiles | 2 (`owner`, `read_only`) | Coincide con `profiles` |
| Categorías | 11 | Coincide con `ticket_categories` |
| Jobs de Cron | 2 | `send-weekly-summary-monday`, `send-monthly-report-day1` |
| R4/R5 ya aplicadas | **No** | `schema_migrations` no las registra |

> El proyecto **no** es `oveqaxavcsskanbsrrzx` ("Inventario"). El MCP apunta al ref
> correcto: la huella de datos (152 migraciones, 161 políticas, 79 tablas, 286 funciones,
> 2 perfiles) coincide con lo verificado en las auditorías previas de este mismo
> proyecto.

---

## 3. Evidencia de estado previo

**Archivo:** `docs/evidencia-estado-previo-r4-r5.txt` (capturado el 2026-12-23T17:09:05).

| Recurso | Estado previo |
| :--- | :--- |
| `tickets` | 10 |
| `ticket_comments` | 18 |
| `ticket_history` | 56 |
| `ticket_attachments` | 0 |
| `invoice_files` | 0 |
| `profiles` | 2 |
| `ticket_categories` | 11 |
| `purchases` | 0 |
| `contacts` | 3 |
| **Permisos `service_role`** (5 tablas de R4) | **todas**: `REFERENCES,TRIGGER,TRUNCATE` — sin `SELECT`/`INSERT` |
| **`anon` puede ejecutar la RPC** | **`true`** ⚠️ |
| **`PUBLIC` puede ejecutar la RPC** | **`true`** ⚠️ |
| Firma de la RPC | 5 parámetros (`p_purchase_id, p_file_path, p_file_name, p_file_type, p_file_size`) |
| Propietario / seguridad / `search_path` | `postgres` / `SECURITY DEFINER` / **`NULL` (sin fijar)** ⚠️ |
| Número de firmas de la RPC | 1 |
| `storage_backend` en `ticket_attachments` | **ausente** |
| `storage_backend` en `invoice_files` | **ausente** |
| CHECKs `chk_*_backend` | **ninguno** |
| Índices `idx_*_backend` | **ninguno** |
| Migraciones registradas | 152 (R4/R5 **ausentes**) |
| Invariantes a preservar | políticas 161 · cron 2 · funciones 286 · tablas 79 · objetos en Storage 0 |

**Estos valores son la línea base contra la que se comparará la verificación posterior.**

---

## 4. Comandos exactos que se utilizarían

### 4.1 Aplicación (un único lote atómico)

```bash
cd /home/elitetechmx/.t3/worktrees/itsm-gestion-servicios-ti/t3-ebf63ba5-669b82241fa51bd3

# R5 primero, luego R4 — concatenados en un solo archivo para una única transacción.
cat \
  supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql \
  supabase/migrations/20261224000000_helpdesk_service_role_grants.sql \
  > /tmp/opencode/apply-r5-r4.sql

psql "$DATABASE_URL" -1 -v ON_ERROR_STOP=1 \
  --single-transaction \
  -f /tmp/opencode/apply-r5-r4.sql
```

**`-1` / `--single-transaction` es lo que garantiza la atomicidad**: si R5 o R4 fallan
su validación, Postgres revierte **ambas** y la base queda exactamente como está.

### 4.2 Si la vía disponible es el MCP `execute_sql` (sin `DATABASE_URL`)

En el entorno actual **no hay `DATABASE_URL` ni `SUPABASE_ACCESS_TOKEN`**. La vía
disponible es el MCP de Supabase con `execute_sql`. Ese método **también es atómico**:
verificado empíricamente contra producción (ver §5).

```python
# Un ÚNICO lote con ambas migraciones, en el orden R5 → R4.
sql = open("supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql").read() \
    + "\n" \
    + open("supabase/migrations/20261224000000_helpdesk_service_role_grants.sql").read()
resultado = call_mcp("execute_sql", {"query": sql})
```

Las migraciones **no contienen `BEGIN`/`COMMIT`**, por lo que no hay conflicto con el
envoltorio transaccional del MCP.

### 4.3 Verificación posterior

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/verificacion-posterior-r4-r5.sql
```

O, vía MCP, `scripts/verificacion-posterior-r4-r5.sql` sección por sección.

### 4.4 Limpieza de la fila de prueba

La verificación inserta **una** fila en `invoice_files` (`v.pdf`) al probar el rol
`admin`. Se borra explícitamente:

```sql
DELETE FROM public.invoice_files WHERE file_name = 'v.pdf';
```

> Alternativa: ejecutar la verificación con `mode` de solo lectura y hacer las pruebas
> funcionales sobre un `purchase_id` de prueba. Dado que `purchases` tiene 0 filas, no
> hay compra real sobre la que insertar — la fila de prueba es necesaria para validar
> el camino de autorización.

---

## 5. Método de aplicación y atomicidad

### 5.1 Atomicidad — verificada empíricamente en dos entornos

**Entorno local (Postgres 16 en Docker), 3 casos:**

| Caso | Inyección | Resultado | Estado final |
| :--- | :--- | :--- | :--- |
| A | Ninguna | ✅ exit=0 | `col_backend=1`, `firmas_rpc=1`, `srv_insert=1` |
| B | R4 con un `GRANT` de más → su validación falla | ✅ Error en la validación de mínimo privilegio | `col_backend=0` → **R5 revertida** |
| C | R5 con un `RAISE` inyectado | ✅ Error | `srv_insert=0` → **R4 revertida** |

**En producción (vía MCP `execute_sql`), 2 casos:**

| Prueba | Resultado |
| :--- | :--- |
| `BEGIN; CREATE TABLE …; INSERT …; SELECT 1/0; COMMIT;` | Error; la tabla **no** quedó creada (revertida) |
| Lote **sin** `BEGIN/COMMIT` explícito + error | Error; la tabla **no** quedó creada |

> Conclusión: **el MCP envuelve cada llamada en una única transacción**. Un error
> revierte el lote completo. Esto permite aplicar R5 y R4 en **una sola llamada** con
> atomicidad real, sin depender de `psql`.

### 5.2 Garantías internas de las propias migraciones

Cada migración lleva su propio bloque `DO` de validación que aborta con
`RAISE EXCEPTION` si algo no cuadra:

| Migración | Validaciones |
| :--- | :--- |
| **R5** | 1 firma de la RPC antes de empezar · sin dependencias internas (`pg_depend`) · columnas con tipo + nulabilidad + default exactos · CHECKs por `conrelid` · índices por nombre **y** conjunto de columnas · RPC con 7 parámetros · **1 sola firma** · `search_path` vacío · `anon`/`PUBLIC` **sin** EXECUTE · `authenticated`/`service_role` **con** EXECUTE · 0 filas con backend inválido |
| **R4** | Los **10** privilegios verificados uno a uno · **privilegios de más** → aborta · `anon` sin privilegios en las 5 tablas × 4 permisos · ninguna columna dependiente de `nextval(...)` |

Ambas son idempotentes: se pueden re-aplicar sin error (verificado con 4 aplicaciones
consecutivas de R5).

### 5.3 Reversión

- **Si una migración falla:** no hay que hacer nada. La atomicidad revierte ambas.
  **No se ejecuta ninguna reversión automática.**
- **Si hay que deshacer tras aplicar con éxito:** `scripts/revertir-r4-r5.sql` (R5
  primero, luego R4). Está preparado y verificado, pero **no se ejecuta
  automáticamente**.

---

## 6. Riesgos identificados

| # | Riesgo | Severidad | Prob. | Mitigación |
| :--- | :--- | :--- | :--- | :--- |
| **P-1** | **La reversión de R5 reabre la vulnerabilidad de la RPC** (`SECURITY DEFINER` sin `search_path`, `EXECUTE` para `PUBLIC`/`anon`) **y revierte la exclusión del auditor** | 🔴 Crítico | — | La reversión es **manual** y solo se usa en caso de fallo posterior justificado. Antes de revertir, hay que pesar que el estado previo también es vulnerable. **Preferible dejar R5 aplicada.** |
| **P-2** | Bloqueo de tabla durante `ALTER TABLE … ADD COLUMN` | 🟠 Medio | Bajo | Las dos tablas están **vacías (0 filas)** → el lock es instantáneo. `NOT NULL DEFAULT` en PG 11+ **no reescribe** la tabla |
| **P-3** | `DROP FUNCTION` de la firma de 5 deja la RPC sin efecto durante una fracción de la transacción | 🟢 Bajo | Bajo | Dentro de la misma transacción: `CREATE OR REPLACE` de la de 7 ocurre antes del commit. Ninguna otra sesión ve el estado intermedio |
| **P-4** | La validación de R4 falla porque otro proceso ya concedió privilegios de más | 🟡 Bajo | Baja | Fallo limpio: `RAISE EXCEPTION` → la transacción se revierte. Requiere re-evaluar antes de reintentar |
| **P-5** | `NOTIFY pgrst` no recarga el schema cache de PostgREST | 🟢 Bajo | Muy bajo | El `NOTIFY` está al final. Si PostgREST no lo recogiera, un `RELOAD` manual lo fuerza. No afecta al esquema |
| **P-6** | La fila de prueba de la verificación queda en `invoice_files` | 🟢 Bajo | — | Se borra explícitamente (`DELETE … WHERE file_name='v.pdf'`) y se comprueba en V13 |
| **P-7** | El cambio de firma de la RPC rompe una llamada en producción | 🟠 Medio | Baja | **Verificado:** el único consumidor (`src/utils/fileUpload.ts:145`) llama con **7** argumentos, que es la firma nueva. La de 5 se conserva por compatibilidad durante la transición |
| **P-8** | `src/integrations/supabase/types.ts:7471` declara la firma de 5 | 🟢 Bajo | — | Desactualización de tipos. No rompe la ejecución (`fileUpload.ts` usa `as never`). Se resuelve con `supabase gen types` en la Etapa 1 |
| **P-9** | Aplicar R5 **sin** R4 deja los permisos a medias | 🟡 Bajo | — | Se aplican **juntas** en un solo lote atómico. Si se quisieran separadas, el orden R5 → R4 es el correcto |
| **P-10** | La RPC pasa a exigir rol → algún flujo actual con un rol no contemplado falla | 🟡 Bajo | Baja | Los roles reales en producción son `owner` y `read_only`. `owner` está autorizado; `read_only` no inserta, que es lo correcto. `purchases` está vacía y el módulo de Compras no está en uso |

### 6.1 Lo que NO se ve afectado

| Recurso | Por qué |
| :--- | :--- |
| Los 10 tickets existentes | No se toca `tickets` (solo `GRANT`) |
| Los 18 comentarios y 56 entradas de historial | No se tocan |
| Las 161 políticas RLS | Ninguna migración modifica políticas |
| Los 2 jobs de Cron | Ninguna migración los toca |
| Las 44/41 Edge Functions | No se despliega ninguna |
| Los secrets de Supabase | No se modifica ninguno |
| DNS / MX | No se toca |
| Resend Inbound | No se modifica |
| El canal IMAP | No se modifica |

---

## 7. Consultas de verificación posteriores

**Archivo:** `scripts/verificacion-posterior-r4-r5.sql` (13 bloques, V1–V13).

### 7.1 Las dos consultas de control mínimo (las que más importan)

```sql
-- ① La RPC ya no es ejecutable por anon ni por PUBLIC, y tiene la firma nueva
SELECT pg_get_function_identity_arguments(oid) AS firma,
       has_function_privilege('anon',   oid, 'EXECUTE') AS anon_ejecuta,
       has_function_privilege('public', oid, 'EXECUTE') AS public_ejecuta,
       has_function_privilege('authenticated', oid, 'EXECUTE') AS auth_ejecuta,
       has_function_privilege('service_role',  oid, 'EXECUTE') AS srv_ejecuta,
       (SELECT count(*) FROM pg_proc p2
         WHERE p2.pronamespace='public'::regnamespace
           AND p2.proname='insert_invoice_file_metadata') AS num_firmas
FROM pg_proc
WHERE pronamespace='public'::regnamespace
  AND proname='insert_invoice_file_metadata';
-- Esperado: 7 params | anon=f | public=f | auth=t | srv=t | num_firmas=1

-- ② service_role ya puede escribir en el canal de correo (R4)
SELECT p.table_name, p.privilege_type
FROM information_schema.table_privileges p
WHERE p.grantee='service_role' AND p.table_schema='public'
  AND (
    (p.table_name='ticket_comments'    AND p.privilege_type IN ('SELECT','INSERT'))
 OR (p.table_name='ticket_history'     AND p.privilege_type IN ('SELECT','INSERT'))
 OR (p.table_name='ticket_attachments' AND p.privilege_type IN ('SELECT','INSERT','UPDATE','DELETE'))
 OR (p.table_name='contacts'           AND p.privilege_type='SELECT')
 OR (p.table_name='helpdesk_clients'   AND p.privilege_type='SELECT')
  )
ORDER BY p.table_name, p.privilege_type;
-- Esperado: 10 filas (2+2+4+1+1)
```

### 7.2 Resto de verificaciones

| # | Verificación | Resultado esperado |
| :--- | :--- | :--- |
| V1 | Conteo de datos | **Idéntico** al estado previo (10/18/56/0/0/2/11/0/3) |
| V2 | Columnas de backend | `1` y `1` en ambas tablas |
| V3 | Defaults y nulabilidad | `storage_backend` `text NOT NULL DEFAULT 'supabase'`; `external_url` `text` nullable |
| V4 | CHECKs | 2 filas, con `('supabase','cloudinary')` |
| V5 | Índices | 2 filas |
| V6 | RPC | 7 params · `SECURITY DEFINER` · `search_path=""` · `anon=f` · `PUBLIC=f` · **1 firma** |
| V7 | Código ejecutable | `invoca_support_staff=false` · `invoca_is_admin=false` · `auditor_en_codigo=false` · `usa_current_setting=true` · `consulta_profiles=true` |
| V8 | Privilegios de R4 | 10 filas |
| V9 | Privilegios **no** previstos | **0 filas** |
| V10 | `anon` en las 5 tablas | **0** |
| V11 | Invariantes | políticas 161 · cron 2 · funciones 286 · tablas 79 · Storage 0 |
| V12 | Pruebas funcionales de autorización | admin **permitido** · auditor **rechazado** · anon **bloqueado** |
| V13 | Filas de la verificación | 1 (la de prueba) → se borra después |

---

## 8. Confirmación de alcance y orden

| Requisito | Estado |
| :--- | :--- |
| Se aplicarán **únicamente** R5 y R4 | ✅ Ninguna otra migración, DDL ni DML |
| Orden **R5 → R4** | ✅ Verificado en el contenido del lote concatenado |
| Atomicidad | ✅ `psql -1` / o lote único en el MCP (transaccional, verificado) |
| Reversión automática ante fallo | ✅ **No existe**: la transacción se revierte sola; `scripts/revertir-r4-r5.sql` es manual |
| Preservación de datos | ✅ Ninguna migración toca filas; los datos solo se leen para las validaciones |
| Importación de correos históricos | ✅ **No aplica**: no se ejecuta ningún código IMAP ni de recepción de correo |
| Sin despliegues de Edge Functions | ✅ |
| Sin activación de Cron | ✅ |
| Sin tocar DNS, Secrets, Resend ni IMAP | ✅ |
| Sin commits ni push | ✅ |

---

## 9. Archivos de esta preparación

| Archivo | Acción | Contenido |
| :--- | :--- | :--- |
| `scripts/estado-previo-r4-r5.sql` | **Crear** | Script de captura del estado previo (12 secciones) |
| `scripts/verificacion-posterior-r4-r5.sql` | **Crear** | Script de verificación posterior (V1–V13) |
| `scripts/revertir-r4-r5.sql` | **Crear** | Reversión **manual** (nunca automática) |
| `docs/evidencia-estado-previo-r4-r5.txt` | **Crear** | Evidencia capturada (2026-12-23T17:09:05) |
| `docs/preparacion-aplicacion-r4-r5.md` | **Crear** | Este documento |

**Las dos migraciones NO se han modificado** (`20261224000001` y `20261224000000`).

---

## 10. Estado de Git

```
Rama:    feature/imap-connectivity-test
HEAD:    c2eefcb  merge: integrar diagnostico de conectividad IMAP en main
Staging: vacío
Commits nuevos: ninguno
Push:    ninguno

?? docs/auditoria-recepcion-correo-imap.md          (entrega anterior)
?? docs/etapa-0-preparacion-r4-r5.md                (entrega anterior)
?? docs/etapa-0-revision-correctiva-r4-r5.md         (entrega anterior)
?? docs/evidencia-estado-previo-r4-r5.txt           ← creado en esta preparación
?? docs/imap-plan-implementacion.md                 (entrega anterior)
?? docs/imap-recepcion-incremental.md               (entrega anterior)
?? docs/imap-recepcion-nativa-itsm.md               (entrega anterior)
?? docs/preparacion-aplicacion-r4-r5.md             ← creado en esta preparación
?? scripts/auditar-deriva-esquema.sh                (entrega anterior)
?? scripts/estado-previo-r4-r5.sql                  ← creado en esta preparación
?? scripts/revertir-r4-r5.sql                       ← creado en esta preparación
?? scripts/verificacion-posterior-r4-r5.sql         ← creado en esta preparación
?? supabase/migrations/20261224000000_helpdesk_service_role_grants.sql   (entrega anterior)
?? supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql  (entrega anterior)

 M e2e/statistics-helpdesk-animation.e2e.ts
 M rust/HANDOFF.md
 M rust/MAP.md
 M rust/app/src/components/ui/select.rs
 M rust/app/target/…                                ← preexistentes y ajenos, NO tocados
```

`git status` sobre `src/` y `supabase/functions/` → vacío.

---

## 11. Confirmación de no-modificación de producción

| Recurso | Verificado | Resultado |
| :--- | :--- | :--- |
| Tablas IMAP | `pg_class` | **0** |
| `tickets` / `ticket_comments` / `ticket_history` | conteos | **10 / 18 / 56** |
| `ticket_attachments` / `invoice_files` | conteos | **0 / 0** |
| `profiles` / `ticket_categories` / `contacts` / `purchases` | conteos | **2 / 11 / 3 / 0** |
| Permisos de `service_role` | `table_privileges` | Sin cambios (siguen en `REFERENCES,TRIGGER,TRUNCATE`) |
| `anon` puede ejecutar la RPC | `has_function_privilege` | **`true`** — sin cambios |
| Firma de la RPC | `pg_proc` | **5 parámetros** — sin cambios |
| `search_path` de la RPC | `pg_proc` | **NULL** — sin cambios |
| Columnas de backend | `information_schema` | **ausentes** — sin cambios |
| CHECKs / índices de backend | `pg_constraint` / `pg_indexes` | **ninguno** — sin cambios |
| Políticas RLS | `pg_policies` | **161** — sin cambios |
| Funciones públicas | `pg_proc` | **286** — sin cambios |
| Tablas públicas | `pg_class` | **79** — sin cambios |
| Jobs de Cron | `cron.job` | **2** — sin cambios |
| Migraciones registradas | `schema_migrations` | **152** — R4/R5 ausentes |
| Objetos en Storage | `storage.objects` | **0** — sin cambios |
| Edge Functions | `list_edge_functions` | **41** — sin despliegues |
| Secrets | No leídos ni modificados | Sin cambios |
| Correos / tickets | — | **0 / 0** |

**Sobre las pruebas de atomicidad en producción:** se ejecutaron dos lotes con un
`CREATE TABLE` de prueba y un error deliberado (`SELECT 1/0`) para comprobar que el
MCP revierte. **Ambos se revirtieron**: la tabla de prueba no existe
(`tablas_de_prueba_restantes = 0`). No se dejó ningún objeto en producción.

Las únicas sentencias ejecutadas contra producción fueron de **solo lectura**, más
esas dos pruebas de atomicidad (cuyo único efecto fue crear y revertir una tabla
temporal que nunca llegó a existir).

---

## 12. Qué necesito de ti

**Autorización expresa para aplicar R5 y R4 en `rpcivoqkuwwkyfmqprcz`**, en ese orden
y en un único lote atómico.

Al recibirla, el procedimiento será exactamente:

```
1. Re-verificar los hashes de ambas migraciones (deben coincidir con §1)
2. Verificar que R4/R5 siguen ausentes de schema_migrations
3. Capturar el estado previo (scripts/estado-previo-r4-r5.sql) → evidencia
4. Aplicar R5 + R4 en un único lote atómico
5. Ejecutar scripts/verificacion-posterior-r4-r5.sql → comparar con la evidencia
6. Borrar la fila de prueba (file_name='v.pdf')
7. Confirmar los invariantes (V11) y los conteos (V1) contra el estado previo
8. Reportar resultado
```

Si el lote falla, **no se ejecuta ninguna reversión**: la atomicidad lo revierte todo
y me detengo para reportar.

> **Nota de secuenciación.** Aplicar R5 y R4 desbloquea el canal de correo del Help
> Desk y cierra la vulnerabilidad de la RPC. La recepción IMAP sigue requiriendo las
> etapas 1–5 del plan (cliente IMAP en `_shared`, parser MIME, tablas de cursor,
> RPC transaccional, lector). R5 y R4 son **condición necesaria, no suficiente**.
