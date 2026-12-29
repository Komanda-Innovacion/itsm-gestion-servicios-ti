# Revisión correctiva de R4 y R5 — Informe final

**Proyecto:** ITSM — Gestión de Servicios de TI (Komanda)
**Supabase project ref:** `rpcivoqkuwwkyfmqprcz`
**Estado:** migraciones corregidas y validadas. **Nada aplicado en producción.**
**Fecha:** 2026-12-23

---

## 0. Resumen de la revisión

La revisión detectó **un problema de seguridad serio** en la RPC `insert_invoice_file_metadata`
que no había considerado en la primera preparación, y varios defectos en las validaciones
de ambas migraciones. Todo está corregido y validado en un Postgres 16 local que replica
producción.

**Ajuste posterior (2026-12-23):** por decisión de negocio, el rol `auditor` **no**
puede insertar metadatos de archivo. La primera versión de la corrección usaba
`public.portal_is_support_staff()`, cuya composición real incluye al auditor. Ahora el
rol se resuelve explícitamente contra `public.profiles` (§1.5).

| Ítem de la revisión | Estado | Resultado |
| :--- | :--- | :--- |
| R4.1 Validación por privilegio individual | ✅ | 10 privilegios verificados uno a uno |
| R4.2 `ticket_attachments`: SELECT/INSERT/UPDATE/DELETE | ✅ | Verificados por par |
| R4.3 `ticket_comments`/`ticket_history`: SELECT/INSERT | ✅ | Verificados por par |
| R4.4 `contacts`/`helpdesk_clients`: SELECT | ✅ | Verificados por par |
| R4.5 Secuencias usadas por inserciones | ✅ | **Ninguna**: las 5 tablas usan `gen_random_uuid()`. La validación lo comprueba y falla si cambia |
| R4.6 `anon` sin privilegios nuevos | ✅ | Verificado sobre las 5 tablas × 4 privilegios |
| R4.7 Mínimo privilegio | ✅ | **Nueva validación**: falla si `service_role` tiene de más |
| R5.Sec Análisis de `SECURITY DEFINER` | ✅ | **Vulnerabilidad confirmada y corregida** |
| R5.1 Contar funciones antes de obtener firma | ✅ | Pre-comprobación con abort si hay >1 |
| R5.2 Comprobar dependencias antes del `DROP` | ✅ | `pg_depend` verificado; **sin CASCADE** |
| R5.3 No convertir backends desconocidos | ✅ | **Aborta** en vez de normalizar |
| R5.4 Restricciones por `conrelid` | ✅ | El CHECK debe estar en la tabla correcta |
| R5.5 Validar columnas, tipos, nulabilidad y defaults | ✅ | 4 columnas × 4 atributos |
| R5.6 Validar índices y sus columnas | ✅ | Índice + conjunto de columnas |
| R5.7 Permisos EXECUTE de la RPC | ✅ | `anon`/`PUBLIC` bloqueados; `authenticated`/`service_role` garantizados |
| **R5.8 Exclusión del rol `auditor`** | ✅ | **Ajuste de 2026-12-23**: `portal_is_support_staff()` (que incluye al auditor) **ya no se invoca**. El rol se resuelve explícitamente contra `public.profiles` |
| **R5.9 `service_role` sin `auth.uid()`** | ✅ | Se detecta por `pg_catalog.current_setting('role')`, no por el JWT |
| Pruebas de autorización (21 aserciones) | ✅ | 21 aserciones, 0 fallos |

---

## 1. Informe de seguridad — `SECURITY DEFINER`

### 1.1 Definición anterior (verificada en producción)

```sql
CREATE OR REPLACE FUNCTION public.insert_invoice_file_metadata(
  p_purchase_id UUID, p_file_path TEXT, p_file_name TEXT,
  p_file_type TEXT, p_file_size INTEGER
) RETURNS TABLE (id UUID, purchase_id UUID, file_path TEXT, file_name TEXT,
                 file_type TEXT, file_size INTEGER, uploaded_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER          -- ← sin search_path
AS $$
BEGIN
  RETURN QUERY
  INSERT INTO public.invoice_files (purchase_id, file_path, file_name, file_type, file_size)
  VALUES (p_purchase_id, p_file_path, p_file_name, p_file_type, p_file_size)
  RETURNING ...;
END;
$$
```

### 1.2 Atributos auditados

| Atributo | Valor anterior | Evaluación |
| :--- | :--- | :--- |
| **Propietario** | `postgres` | ⚠️ `postgres` tiene `rolbypassrls = true` y `rolsuper = true` |
| **SECURITY DEFINER / INVOKER** | `SECURITY DEFINER` | 🔴 Ejecuta con los privilegios de `postgres`, saltándose la RLS de `invoice_files` |
| **search_path** | `NULL` (no fijado) | 🔴 Vector de search-path injection: un atacante puede crear un objeto en un esquema del search_path y ser ejecutado por la función |
| **EXECUTE para `PUBLIC`** | `true` | 🔴 `PUBLIC` incluye a `anon` |
| **EXECUTE para `anon`** | `true` | 🔴 Cualquier cliente anónimo puede invocarla |
| **EXECUTE para `authenticated`** | `true` | 🟡 Sin control de fila: cualquier autenticado puede insertar sobre cualquier compra |
| **EXECUTE para `service_role`** | `true` | ✅ Correcto |
| **Políticas RLS de `invoice_files`** | 5 políticas: `Authenticated users can view invoice files` (SELECT), `allow_authenticated_delete_invoice_files` (DELETE), `allow_authenticated_insert_invoice_files` (INSERT), `allow_authenticated_select_invoice_files` (SELECT), `allow_authenticated_update_invoice_files` (UPDATE). **Todas** con `USING (auth.uid() IS NOT NULL)` | 🔴 No hay control por fila: `auth.uid() IS NOT NULL` solo exige estar autenticado |
| **Modelo de ownership de `purchases`** | `purchases` **no tiene columna de propietario**. RLS: 2 políticas SELECT con `auth.uid() IS NOT NULL` (cualquier autenticado ve todo) + `admins_can_modify_purchases` con `is_admin()` | 🟡 No existe un concepto de "compra de este usuario" que la RPC pudiera validar |
| **Validación de `p_purchase_id`** | **NINGUNA** en el cuerpo de la función | 🔴 No comprueba que la compra exista ni que el llamador tenga acceso |
| **Dependencias de la firma anterior** | **Cero** (verificado con `pg_depend`) | ✅ Se puede eliminar sin `CASCADE` |
| **Consumidores reales** | `src/utils/fileUpload.ts:145` (`saveInvoiceFileMetadata`) → `src/components/common/FileUploader.tsx:74`. **Único** consumidor. `src/integrations/supabase/types.ts:7471` es solo el tipo generado | ✅ Superficie de ataque acotada a un componente de UI |

### 1.3 Vulnerabilidad — reproducida en el entorno de prueba

Con el esquema que replica producción (RLS real, roles reales, RPC con `EXECUTE` para `PUBLIC`):

```
### anon puede insertar metadatos sobre una compra existente
NOTICE:  VULNERABLE: anon insertó metadatos sobre la compra existente
         (la RPC se salta la RLS)

### search_path sin fijar
      estado_search_path
------------------------------
 SIN search_path (vulnerable)
```

**Confirmado:** `anon` (que solo tiene la anon key, pública) inserts una fila en
`invoice_files` sobre una compra arbitraria. La RLS de `invoice_files` **no se aplica**,
porque la función corre como `postgres`. La única barrera era la FK (que sí impedía
compras inexistentes), pero **no impedía compras ajenas**.

El impacto real en producción está limitado por el hecho de que `invoice_files` está
vacía y el módulo de Compras no se usa (`purchases`: 0 filas). Aun así, la vulnerabilidad
es real y está expuesta en cuanto alguien use ese módulo.

### 1.4 Corrección aplicada

```sql
CREATE OR REPLACE FUNCTION public.insert_invoice_file_metadata(
  p_purchase_id UUID, p_file_path TEXT, p_file_name TEXT,
  p_file_type TEXT, p_file_size INTEGER,
  p_storage_backend TEXT DEFAULT 'supabase',
  p_external_url TEXT DEFAULT NULL
) RETURNS TABLE (...)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''          -- ← vacío: nada sin cualificar
AS $$
DECLARE
  v_autorizado boolean;
  v_rol_usuario text;
BEGIN
  -- Autorización del llamador (criterio de negocio: admin, owner y tecnico
  -- escriben; el auditor NO; service_role opera para el backend).
  v_autorizado := false;
  v_rol_usuario := NULL;

  IF pg_catalog.current_setting('role', true) = 'service_role' THEN
    v_autorizado := true;
    v_rol_usuario := 'service_role';
  ELSE
    SELECT pr.role INTO v_rol_usuario
    FROM public.profiles AS pr
    WHERE pr.id = auth.uid()
      AND pr.is_active IS NOT FALSE;

    IF v_rol_usuario IN ('admin', 'owner', 'tecnico') THEN
      v_autorizado := true;
    END IF;
  END IF;

  IF NOT v_autorizado THEN
    RAISE EXCEPTION
      'No autorizado para registrar metadatos de archivo de compras (rol: %)',
      COALESCE(v_rol_usuario, 'sin rol asignado');
  END IF;

  -- La compra debe existir
  IF NOT EXISTS (SELECT 1 FROM public.purchases AS p WHERE p.id = p_purchase_id) THEN
    RAISE EXCEPTION 'La compra % no existe', p_purchase_id;
  END IF;

  -- El backend debe ser válido
  IF p_storage_backend IS NOT NULL
     AND p_storage_backend NOT IN ('supabase','cloudinary') THEN
    RAISE EXCEPTION 'storage_backend inválido: % (admitidos: supabase, cloudinary)',
      p_storage_backend;
  END IF;
  ...
END;
$$;
```

| Requisito de la revisión | Cómo se cumple |
| :--- | :--- |
| `search_path` vacío | `SET search_path = ''` |
| Objetos calificados con su esquema | `public.purchases`, `public.profiles`, `pg_catalog.current_setting()` |
| Revisar el propietario | Se mantiene `postgres` (dueño de las tablas); el control real es `REVOKE` + autorización en el cuerpo |
| Revocar EXECUTE de `PUBLIC` y `anon` | `REVOKE ALL … FROM PUBLIC;` y `REVOKE ALL … FROM anon;` |
| Conceder EXECUTE solo a roles autorizados | `GRANT EXECUTE … TO authenticated, service_role;` |
| Controles de autorización compatibles con el modelo existente | El rol se resuelve explícitamente contra `public.profiles`. **No se inventa** un ownership por fila que `purchases` no tiene |
| No usar `CASCADE` al eliminar la firma anterior | `DROP FUNCTION IF EXISTS …` sin `CASCADE`, precedido de la comprobación de dependencias |

### 1.5 Ajuste de seguridad: exclusión del rol `auditor` (2026-12-23)

**Decisión de negocio aprobada:**

| Rol | Puede insertar metadatos | Notas |
| :--- | :--- | :--- |
| `admin` | ✅ Sí | Administración |
| `owner` | ✅ Sí | Administración |
| `tecnico` | ✅ Sí | Técnico de soporte |
| `auditor` | ❌ **No** | Conserva consulta y auditoría; no escribe |
| `service_role` | ✅ Sí | Operaciones internas (backend) |
| cualquier otro autenticado | ❌ No | Incluidos `read_only` y usuarios sin perfil |

**Por qué no se puede usar `public.portal_is_support_staff()`.** Su composición real en
producción (verificada con `pg_get_functiondef`) es:

```sql
CREATE OR REPLACE FUNCTION public.portal_is_support_staff()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin','owner','tecnico','auditor')
  );
$$;
```

Incluye `'auditor'`, por lo que usarlo habría permitido exactamente lo que la decisión
de negocio prohíbe. La RPC resuelve ahora el rol **explícitamente** contra
`public.profiles`, sin depender de esa función.

**Cómo se determina el rol del invocador.** El rol de negocio vive **solo** en
`public.profiles.role`:

- El frontend, al crear un usuario, solo asigna `'admin'` o `'read_only'`
  (`src/hooks/useAuthOperations.ts:26`); el rol real se ajusta después.
- El JWT **no transporta** el rol de negocio: `auth.uid()` se limita a leer el `sub`
  (`auth.uid()` → `request.jwt.claim.sub` / `request.jwt.claims->>'sub'`).

Por eso la RPC consulta `public.profiles` para el rol efectivo, en lugar de leer un
claim.

**`service_role` no depende de `auth.uid()`.** El backend no tiene un `sub` de usuario,
así que un chequeo basado en el JWT dejaría fuera las operaciones internas legítimas.
Se detecta por el **rol de la sesión**:

```sql
IF pg_catalog.current_setting('role', true) = 'service_role' THEN
```

`current_setting('role')` es independiente de `auth.uid()`: se verificó que devuelve
`service_role` con `SET ROLE service_role`, `authenticated` con `SET ROLE
authenticated` y `none` en una sesión de superusuario.

**Prueba de que la RPC no invoca las funciones excluidas.** Se comprobó
comportamentalmente, no por búsqueda de texto: si `portal_is_support_staff()` se
invocara, el auditor sería autorizado. El error se produce en la línea del `RAISE`:

```
ERROR:  No autorizado para registrar metadatos de archivo de compras (rol: auditor)
CONTEXT:  PL/pgSQL function public.insert_invoice_file_metadata(...) line 49 at RAISE
```

Una comprobación sobre el código ejecutable (eliminando comentarios de línea y de
bloque) confirma que el cuerpo **no** contiene `portal_is_support_staff`, ni
`is_admin`, ni la cadena `auditor`:

| Comprobación | Resultado |
| :--- | :--- |
| `invoca_support_staff` | `false` |
| `invoca_is_admin` | `false` |
| `auditor_en_codigo` | `false` |
| `usa_current_setting` | `true` |
| `consulta_profiles` | `true` |
| `usa_auth_uid` | `true` |

**Sobre el criterio de autorización.** `purchases` no tiene columna de propietario y su
RLS permite que cualquier autenticado vea todas las compras. La RPC no inventa un
ownership por fila: el criterio replica el que la RLS del módulo ya define (admin/owner
modifican; cualquier autenticado consulta) **más** la exclusión explícita del auditor.

**Consecuencia para `FileUploader.tsx`:** el componente lo usa el personal del módulo de
Compras, con rol `tecnico` o superior → sigue funcionando. Un `auditor` ya no puede
subir metadatos de factura, que es exactamente lo que se decidió.

---

## 2. Comparativa de versiones

### 2.1 R4 — `20261224000000_helpdesk_service_role_grants.sql`

| Aspecto | Versión anterior | Versión corregida |
| :--- | :--- | :--- |
| Privilegios concedidos | *(sin cambios)* | *(sin cambios)* |
| Validación: granularidad | "tiene **algún** privilegio de este conjunto" | **Privilegio por privilegio**: 10 pares (tabla, privilegio) verificados individualmente |
| Detección de privilegio faltante | ❌ Una tabla con `SELECT` pero sin `INSERT` pasaba la validación | ✅ Falta cualquiera → la migración falla |
| Privilegios excesivos | ❌ No se detectaban | ✅ **Nueva validación**: falla si `service_role` tiene `UPDATE`/`DELETE` en comentarios/historial o escritura en contacts/clients |
| `anon` | Verificado sobre las 5 tablas | Verificado sobre las 5 tablas **× 4 privilegios** |
| Secuencias | ❌ No se comprobaban | ✅ **Nueva validación**: falla si alguna columna depende de `nextval(...)` |
| Tipo de la variable de iteración | `v_req text` | `v_req record` |
| Validación anidada | — | La de mínimo privilegio corre en un segundo bucle, con su propio mensaje |

### 2.2 R5 — `20261224000001_reconciliar_backends_adjuntos.sql`

| Aspecto | Versión anterior | Versión corregida |
| :--- | :--- |
| Pre-comprobación | ❌ No existía | ✅ **Nueva**: cuenta las firmas; aborta si hay >1. Comprueba `pg_depend` antes de dropear |
| `DROP FUNCTION` | Sin CASCADE | Sin CASCADE + **pre-comprobación de dependencias** |
| Creación de la RPC | `CREATE OR REPLACE` (7 params) | `CREATE OR REPLACE` (7 params) + **DROP previo de la de 5** → **idempotente** (ver §3.3) |
| `search_path` | `SET search_path = public` | **`SET search_path = ''`** (vacío) |
| Objetos en el cuerpo | `public.invoice_files`, `public.purchases` | Calificados + `pg_catalog.current_setting()` + `public.profiles` |
| Autorización del llamador | ❌ Ninguna | ✅ `service_role` \| `admin`/`owner`/`tecnico` (leídos de `public.profiles`); **auditor y el resto, rechazados** |
| Exclusión del `auditor` | — | ✅ **Ajuste de 2026-12-23**: `portal_is_support_staff()` ya no se invoca (incluía al auditor). El rol se resuelve explícitamente |
| `service_role` sin `sub` de JWT | Dependía de `auth.uid()` | ✅ Se detecta por el rol de la sesión (`current_setting('role')`), no por el JWT |
| Validación de `p_purchase_id` | Solo la FK implícita | ✅ Comprobación explícita con mensaje claro |
| Validación del backend | Solo el CHECK de la tabla | ✅ En la función (mensaje claro) **y** en el CHECK |
| Privilegios EXECUTE | `GRANT` a `authenticated, service_role` (sin revocar PUBLIC/anon) | **`REVOKE ALL` de `PUBLIC` y `anon`** + `GRANT` a `authenticated, service_role` |
| Backends desconocidos | `UPDATE … SET storage_backend='supabase'` (conversión silenciosa) | 🔴 **Aborta** con el detalle; solo se normalizan los `NULL` |
| Constraints | Por nombre | Por **`conrelid`** (cada CHECK en su tabla correcta) |
| Columnas | Tipo + default | **Tipo + nulabilidad + default**, 4 columnas |
| Índices | Por nombre | Por nombre **+ conjunto de columnas** (comparado como conjunto, no por orden físico) |
| Validación EXECUTE | ❌ No existía | ✅ `anon`/`PUBLIC` sin EXECUTE **y** `authenticated`/`service_role` con EXECUTE |
| Validación `search_path` | ❌ No existía | ✅ Verifica `search_path=""` (acepta ambas formas normalizadas por Postgres) |
| Ambigüedad por `column reference "id"` | 🔴 Presente | ✅ Corregido: `FROM public.purchases AS p WHERE p.id = …` |
| `current_setting` sin cualificar | 🔴 Rompía con `search_path=''` | ✅ `pg_catalog.current_setting(...)` |

---

## 3. Resultados de las pruebas

### 3.1 Entorno

Postgres 16 en Docker con el esquema de producción replicado: RLS real de `invoice_files`
y `purchases`, `service_role` con `BYPASSRLS`, la RPC anterior con firma de 5 y
`EXECUTE` para `PUBLIC`, las 5 tablas del Help Desk con la deriva de permisos, y los
roles reales del proyecto (`admin`, `owner`, `tecnico`, `auditor`, `read_only`) con
`auth.uid()` leyendo el `sub` del JWT, igual que en Supabase.
**Producción no se tocó.** Contenedor eliminado al terminar.

### 3.2 Matriz de autorización (21 aserciones, 0 fallos)

| # | Prueba | Resultado |
| :--- | :--- | :--- |
| S1 | Atributos de la RPC tras migrar | `postgres` · `SECURITY DEFINER` · `search_path=""` · **7 params** · **1 firma** · `PUBLIC=f` · `anon=f` · `authenticated=t` · `service_role=t` |
| **S2** | **Administrador** (`role=admin`) | ✅ Pudo insertar |
| **S3** | **Owner** (`role=owner`) | ✅ Pudo insertar |
| **S4** | **Técnico** (`role=tecnico`) | ✅ Pudo insertar |
| **S5** | **Auditor** (`role=auditor`) | ✅ **Rechazado**: `No autorizado para registrar metadatos de archivo de compras (rol: auditor)` |
| **S6** | **Autenticado sin rol autorizado** (`role=read_only`) | ✅ Rechazado: `(rol: read_only)` |
| **S7** | **Autenticado sin perfil** (uid inexistente) | ✅ Rechazado: `(rol: sin rol asignado)` |
| **S8** | **`service_role`** | ✅ Pudo insertar |
| **S9** | **`service_role` sin `sub` de JWT** (backend real) | ✅ Pudo insertar — no depende de `auth.uid()` |
| **S10** | **Usuario `anon`** | ✅ `permission denied for function insert_invoice_file_metadata` |
| **S11** | Compra inexistente | ✅ `La compra ffffffff-... no existe` |
| **S12** | `storage_backend='r2'` | ✅ `storage_backend inválido: r2 (admitidos: supabase, cloudinary)` |
| **S13** | Llamada RPC con **5** argumentos | ✅ Funciona (compatibilidad) |
| **S14** | Llamada RPC con **7** argumentos | ✅ Funciona |
| S15 | Filas dejadas por el auditor | ✅ **0** — el rechazo no deja rastro |
| S16 | El auditor **conserva la consulta** | ✅ 2 `purchases` y 7 `invoice_files` visibles; solo pierde la escritura |
| S17 | El código ejecutable invoca `portal_is_support_staff` / `is_admin` / menciona `auditor` | ✅ `false` / `false` / `false` |
| S18 | `service_role` tiene los 10 privilegios de R4 | ✅ Intactos (no alterados por este ajuste) |
| S19 | `anon` sin privilegios en las 5 tablas del Help Desk | ✅ 0 |
| S20 | Resto de correcciones R5 (columnas, CHECKs, índices) | ✅ Intactas |
| S21 | Idempotencia | ✅ **4 aplicaciones** consecutivas sin error: 1 firma RPC, sin duplicar filas |

**Comparación antes/después del caso S2 (el que importa):**

| | Antes | Después |
| :--- | :--- | :--- |
| `anon` inserta sobre una compra ajena | 🔴 **VULNERABLE — lo consiguió** | ✅ `permission denied for function` |
| `search_path` | 🔴 Sin fijar | ✅ `search_path=""` |
| `EXECUTE` para `PUBLIC`/`anon` | 🔴 `true` | ✅ `false` |
| `auditor` inserta metadatos | 🔴 **Sí** (`portal_is_support_staff` lo incluía) | ✅ **Rechazado** |

**Prueba de que `portal_is_support_staff()` no se invoca.** Comportamental, no textual:
si se invocara, el auditor estaría autorizado. El error se produce en el `RAISE`:

```
ERROR:  No autorizado para registrar metadatos de archivo de compras (rol: auditor)
CONTEXT:  PL/pgSQL function public.insert_invoice_file_metadata(...) line 49 at RAISE
```

### 3.3 Defectos que las pruebas destaparon y que se corrigieron

| # | Defecto | Cómo se detectó | Corrección |
| :--- | :--- | :--- | :--- |
| 1 | `v_req text` no soporta `v_req.tabla` | Error de la validación en R4 | `v_req record` |
| 2 | `AS t(constraint, tabla)` — `constraint` es palabra reservada | `syntax error at or near "constraint"` | Renombrado a `constraint_nombre` |
| 3 | La comparación de columnas del índice exigía un orden físico concreto | `el índice cubre (storage_backend,ticket_id), se esperaba (ticket_id,storage_backend)` | Comparación como **conjunto** ordenado alfabéticamente |
| 4 | `search_path=''` rompe `current_setting` sin cualificar | `function public.current_setting(unknown, boolean) does not exist` | `pg_catalog.current_setting(...)` |
| 5 | `column reference "id" is ambiguous` (la función declara `RETURNS TABLE(id …)`) | Error en la validación de compra inexistente | `FROM public.purchases AS p WHERE p.id = …` |
| 6 | `CREATE FUNCTION` (7 params) falla al re-aplicar | `function already exists with same argument types` | `CREATE OR REPLACE` + `DROP` previo de la de 5 |
| 7 | `portal_is_support_staff()` **incluye al auditor**, que por decisión de negocio no debe escribir | Comprobación de su composición real con `pg_get_functiondef` | El rol se resuelve explícitamente contra `public.profiles` (`admin`/`owner`/`tecnico`) |
| 8 | `service_role` sin `sub` de JWT quedaba fuera si la autorización dependía de `auth.uid()` | Diseño: el backend no tiene `sub` de usuario | Se detecta por `pg_catalog.current_setting('role')` |

> Los ocho defectos se encontraron **gracias al entorno de prueba**, no por revisión
> visual. La revisión estática no los habría detectado.

### 3.4 Reversión verificada

Tras ejecutar el script de reversión: las 5 tablas vuelven a
`REFERENCES,TRIGGER,TRUNCATE`; las columnas de backend desaparecen; la RPC vuelve a
firma de 5; **los datos sobreviven** (15 `invoice_files`, 3 `ticket_attachments`,
3 `ticket_comments`).

> **Nota sobre el ajuste del auditor:** la reversión de R5 devuelve la RPC a la
> definición de 5 parámetros (la original, con `SECURITY DEFINER` sin `search_path` y
> `EXECUTE` para `PUBLIC`/`anon`). Es exactamente el estado actual de producción, pero
> reabre la vulnerabilidad y **revierte también la exclusión del auditor**. Por eso lo
> correcto es dejar R5 aplicada.

---

## 4. Dependencias de la RPC anterior

| Dependencia | Tipo | Estado | Acción |
| :--- | :--- | :--- | :--- |
| `pg_depend` (vistas, triggers, constraints) | Interna | **Cero** | Verificado antes del `DROP`; no se necesita `CASCADE` |
| `src/utils/fileUpload.ts:145` | Código | **Único consumidor** | La firma de 7 es compatible: los 5 originales conservan su posición y los 2 nuevos tienen `DEFAULT` |
| `src/components/common/FileUploader.tsx:74` | Código | Indirecto (via `fileUpload.ts`) | Sin cambios |
| `src/integrations/supabase/types.ts:7471` | Tipo generado | Desactualizado respecto a la BD | Se regenerará con `supabase gen types`; **no bloquea** (usa `as never`) |
| `purchaseService` / Compras | Tabla | `purchases` existe, 0 filas | Sin cambios |

**Sobre `types.ts`:** el tipo generado declara la RPC con la firma de 5, mientras la BD
tendrá la de 7. El código ya compila porque `fileUpload.ts` usa `rpcArgs as never`. Es
una deuda menor que conviene resolver en la Etapa 1 con `supabase gen types`.

---

## 5. Orden de ejecución recomendado

```
   ┌────────────────────────────────────────────────────────────────┐
   │  1. Verificación previa (sin tocar nada)                       │
   │     DATABASE_URL=… bash scripts/auditar-deriva-esquema.sh      │
   │     → guardar el informe como línea base                       │
   └──────────────────────────────┬─────────────────────────────────┘
                                  ▼
   ┌────────────────────────────────────────────────────────────────┐
   │  2. R5 — 20261224000001_reconciliar_backends_adjuntos.sql      │
   │     · Cierra la VULNERABILIDAD (SECURITY DEFINER + EXECUTE)    │
   │     · Valida 4 columnas, 2 CHECKs, 2 índices, RPC(7)          │
   │     · Sin filas afectadas → lock instantáneo                   │
   └──────────────────────────────┬─────────────────────────────────┘
                                  ▼
   ┌────────────────────────────────────────────────────────────────┐
   │  3. R4 — 20261224000000_helpdesk_service_role_grants.sql       │
   │     · Solo GRANT → sin lock de tabla                           │
   │     · Valida 10 privilegios uno a uno + mínimo privilegio     │
   └──────────────────────────────┬─────────────────────────────────┘
                                  ▼
   ┌────────────────────────────────────────────────────────────────┐
   │  4. Verificación posterior                                       │
   │     · Re-ejecutar el informe de deriva                         │
   │     · Confirmar que R4/R5 ya no aparecen                       │
   │     · Confirmar: anon NO puede ejecutar la RPC                 │
   └──────────────────────────────┬─────────────────────────────────┘
                                  ▼
   ┌────────────────────────────────────────────────────────────────┐
   │  5. Prueba funcional controlada (requiere autorización aparte) │
   │     · Adjuntar 1 archivo a un ticket de prueba                 │
   │     · Subir 1 factura con FileUploader                         │
   │     · Verificar slim-html con 1 imagen inline                  │
   └────────────────────────────────────────────────────────────────┘
```

**Atomicidad total en un paso (alternativa):**

```bash
psql "$DATABASE_URL" -1 -v ON_ERROR_STOP=1 \
  -f supabase/migrations/20261224000000_helpdesk_service_role_grants.sql \
  -f supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql
```

> Con `-1` todo va en una transacción: o se aplican ambas o ninguna. **Recomendado**
> para producción: si la R5 falla su validación, la R4 tampoco se aplica y no queda
> el estado intermedio (permisos concedidos con el esquema sin columnas).

**Verificación de seguridad post-aplicación (para correr en producción):**

```sql
-- Debe devolver false
SELECT has_function_privilege('anon', oid, 'EXECUTE')
FROM pg_proc
WHERE pronamespace='public'::regnamespace AND proname='insert_invoice_file_metadata';

-- Debe devolver 1 y search_path vacío
SELECT count(*), min(proconfig::text)
FROM pg_proc
WHERE pronamespace='public'::regnamespace AND proname='insert_invoice_file_metadata';
```

---

## 6. Procedimiento de reversión

```sql
-- ── R5 ────────────────────────────────────────────────────────────────────
DROP FUNCTION IF EXISTS public.insert_invoice_file_metadata(uuid, text, text, text, integer, text, text);
DROP FUNCTION IF EXISTS public.insert_invoice_file_metadata(uuid, text, text, text, integer);
ALTER TABLE public.invoice_files
  DROP COLUMN IF EXISTS storage_backend, DROP COLUMN IF EXISTS external_url;
ALTER TABLE public.ticket_attachments
  DROP COLUMN IF EXISTS storage_backend, DROP COLUMN IF EXISTS external_url;
DROP INDEX IF EXISTS public.idx_ticket_attachments_backend;
DROP INDEX IF EXISTS public.idx_invoice_files_backend;

-- ── R4 ────────────────────────────────────────────────────────────────────
REVOKE SELECT, INSERT ON public.ticket_comments    FROM service_role;
REVOKE SELECT, INSERT ON public.ticket_history     FROM service_role;
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.ticket_attachments FROM service_role;
REVOKE SELECT ON public.contacts       FROM service_role;
REVOKE SELECT ON public.helpdesk_clients FROM service_role;
```

**Orden de reversión:** R5 primero, luego R4. Al revertir R5, los inserts con
`storage_backend` vuelven a fallar por la columna ausente (no por el permiso), lo que
coincide con el estado previo.

> ⚠ **La reversión de R5 reabre la vulnerabilidad**: la RPC de 5 parámetros vuelve a
> quedar con `SECURITY DEFINER` sin `search_path` y con `EXECUTE` para `PUBLIC`/`anon`
> (si existiera). Es aceptable como estado de emergencia porque coincide con
> producción hoy, pero lo correcto es dejarla corregida.

**Verificado:** tras el script de reversión, el esquema vuelve exactamente al estado
previo y los datos sobreviven.

---

## 7. Archivos fuente de las migraciones

El SQL de las dos migraciones **no vive en este documento**. Vive exclusivamente en
los archivos fuente del proyecto:

| Migración | Archivo fuente |
| :--- | :--- |
| **R4** — privilegios de `service_role` | `supabase/migrations/20261224000000_helpdesk_service_role_grants.sql` |
| **R5** — reconciliación de backends | `supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql` |

> **Nota importante.** Cualquier revisión, corrección o modificación del SQL debe
> realizarse **exclusivamente** en esos dos archivos fuente. Este documento es
> únicamente el análisis y el registro de la revisión: si el SQL cambia, cambia en
> su archivo, y este documento debe actualizarse para reflejarlo.

Para revisar el SQL, ábrelo directamente:

```bash
cat supabase/migrations/20261224000000_helpdesk_service_role_grants.sql
cat supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql
```

---

## 8. Estado de Git y confirmación de no-modificación

### Archivos modificados en esta revisión (2, ambos ya existentes de la entrega anterior)

```
 M supabase/migrations/20261224000000_helpdesk_service_role_grants.sql
 M supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql
```

> Aparecen como modificados porque en la entrega anterior ya existían como archivos
> **nuevos**; ahora Git los registra como modificados respecto a su primer estado.
> Ninguna otra fuente de información del proyecto fue alterada.

### Archivos nuevos (sin seguimiento)

```
?? docs/etapa-0-preparacion-r4-r5.md
?? docs/imap-plan-implementacion.md
?? docs/imap-recepcion-incremental.md
?? docs/imap-recepcion-nativa-itsm.md
?? scripts/auditar-deriva-esquema.sh
?? supabase/migrations/20261224000000_helpdesk_service_role_grants.sql
?? supabase/migrations/20261224000001_reconciliar_backends_adjuntos.sql
```

### Modificados preexistentes (ajenos, portabilidad a Rust)

```
 M e2e/statistics-helpdesk-animation.e2e.ts
 M rust/HANDOFF.md, rust/MAP.md, rust/app/src/…, rust/app/target/…
```

### Estado de la rama

```
Rama:    feature/imap-connectivity-test
HEAD:    c2eefcb  merge: integrar diagnostico de conectividad IMAP en main
Staging: vacío
Commits nuevos: ninguno
Push:    ninguno
```

### Confirmación de no-modificación de producción

| Recurso | Verificado | Resultado |
| :--- | :--- | :--- |
| Tablas IMAP creadas | `pg_class` | **0** |
| `tickets` / `ticket_comments` / `ticket_history` | conteos | **10 / 18 / 56** (sin cambios) |
| `ticket_attachments` / `invoice_files` | conteos | **0 / 0** (sin cambios) |
| Columnas `storage_backend` en `ticket_attachments` | `information_schema` | **0** (sigue ausente) |
| Privilegios de `service_role` | `table_privileges` | Sin cambios |
| Políticas RLS | `pg_policies` | **161**, sin cambios |
| Firma de la RPC | `pg_proc` | **5 parámetros** (sin cambios) |
| `anon` puede ejecutar la RPC | `has_function_privilege` | **`true`** — la vulnerabilidad sigue abierta hasta aplicar R5 |
| Edge Functions | `list_edge_functions` | **41**, sin despliegues |
| Jobs de `pg_cron` | `cron.job` | **2**, sin cambios |
| Migraciones registradas | `schema_migrations` | **152**, sin cambios |
| Correos / tickets | — | **0 / 0** |
| Contenedor Docker de pruebas | `docker rm -f` | **Eliminado** |

Todas las consultas fueron de solo lectura (`SELECT`, `information_schema`, `pg_catalog`).
**No se ejecutó ninguna sentencia DDL ni DML** contra `rpcivoqkuwwkyfmqprcz`. Las
migraciones se validaron exclusivamente contra un Postgres 16 efímero en Docker que
replica el esquema con la deriva.

---

## 9. Qué queda pendiente de tu autorización

1. **Aplicar** `20261224000001` (R5) y `20261224000000` (R4) en `rpcivoqkuwwkyfmqprcz`,
   en ese orden — idealmente con `psql -1` para atomicidad.
2. **Verificar** tras aplicar, con las dos consultas de la §5.
3. **Decisión pendiente ya identificada:** `src/integrations/supabase/types.ts:7471` declara
   la RPC con la firma de 5; conviene regenerar los tipos (`supabase gen types`) en la
   Etapa 1. No bloquea la aplicación.

> Con R5 aplicada, la RPC deja de ser ejecutable por `anon` y por `PUBLIC`, deja de
> correr con `search_path` sin fijar y valida que el llamador esté autorizado sobre la
> compra. Con R4 aplicada, el canal de correo del Help Desk por fin puede escribir
> comentarios, historial y adjuntos sin fallar en silencio.

---

## 10. Riesgos y limitaciones pendientes

| # | Riesgo o limitación | Severidad | Estado | Nota |
| :--- | :--- | :--- | :--- | :--- |
| L-1 | **R5 no está aplicada en producción.** La RPC sigue con 5 parámetros, `EXECUTE` para `PUBLIC`/`anon` y sin `search_path` fijado | 🔴 Crítico | **Vigente** | La migración está preparada y validada en local (4 aplicaciones, 21 aserciones, 0 fallos), pero **no se ha ejecutado** |
| L-2 | El rol `auditor` **sigue** pudiendo insertar metadatos hasta que se aplique R5 | 🟠 Alto | **Vigente** | Consecuencia directa de L-1 |
| L-3 | `service_role` sigue sin permisos de escritura sobre comentarios/historial/adjuntos | 🔴 Crítico | **Vigente** | Se corrige con R4 (`20261224000000`) |
| L-4 | La reversión de R5 reabre la vulnerabilidad **y** la exclusión del auditor | 🟠 Alto | Documentado | La reversión devuelve exactamente el estado actual de producción. Preferible dejar R5 aplicada |
| L-5 | `anon` conserva CRUD a nivel SQL sobre las tablas del Help Desk; solo la RLS lo bloquea | 🟠 Alto | Preexistente | Fuera del alcance de R4/R5. No introducido por este trabajo |
| L-6 | La RPC consulta `public.profiles` en cada invocación | 🟢 Bajo | Aceptado | Es un índice por PK sobre 2 filas en producción. No es un cuello de botella |
| L-7 | `profiles.is_active` se comprueba con `IS NOT FALSE` | 🟢 Bajo | Aceptado | Trata `NULL` como activo (coherente con el `DEFAULT true` del esquema). Un perfil inactivo (`false`) queda fuera |
| L-8 | El rol de negocio solo existe en `profiles.role`, no en el JWT | 🟡 Medio | Preexistente | El frontend solo asigna `admin`/`read_only` al crear usuarios. Si en el futuro el rol viajara en el JWT, esta RPC debería reevaluarse |
| L-9 | `types.ts` declara la RPC con la firma de 5 | 🟢 Bajo | Pendiente | Se resuelve con `supabase gen types` en la Etapa 1. No bloquea |
| L-10 | No se probó el comportamiento bajo carga ni con buzones reales de IMAP | 🟡 Medio | Fuera de alcance | Las pruebas son de autorización y esquema, no de carga |

### 10.1 Lo que sí se comprobó en esta iteración

| Comprobación | Resultado |
| :--- | :--- |
| Los 10 privilegios de R4 intactos tras aplicar R5 | ✅ |
| `anon` sin privilegios en las 5 tablas del Help Desk | ✅ 0 |
| Columnas, CHECKs e índices de R5 intactos | ✅ |
| `search_path=''` y `SECURITY DEFINER` en la RPC | ✅ |
| `EXECUTE`: `PUBLIC=f`, `anon=f`, `authenticated=t`, `service_role=t` | ✅ |
| 1 sola firma de la RPC (sin sobrecarga ambigua) | ✅ |
| Idempotencia con 4 aplicaciones consecutivas | ✅ 0 errores, sin duplicar filas |
| El auditor conserva la lectura (2 compras, 7 archivos visibles) | ✅ |
| El auditor no deja filas al ser rechazado | ✅ 0 |
| `service_role` opera sin `sub` de JWT | ✅ |
| El código ejecutable no invoca `portal_is_support_staff` ni `is_admin` | ✅ `false` / `false` |
