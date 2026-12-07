# Rol Owner (Propietario funcional del sistema)

Fase B del plan de roles: implementación del rol `owner` con compatibilidad total
con `admin`, `tecnico`, `read_only` y `auditor`. El **AI Playground no se ha
implementado todavía** en esta fase; solo existe su guard y un placeholder.

## 1. Definición única del rol

| Fuente         | Definición                                                                                            |
| -------------- | ----------------------------------------------------------------------------------------------------- |
| Base de datos  | `public.profiles.role`, constraint `valid_role` = `('admin','tecnico','read_only','auditor','owner')` |
| TypeScript     | `src/types/auth.ts` → `UserRole`                                                                      |
| Edge Functions | `supabase/functions/_shared/app-role.ts` → `RolApp` / `normalizarRolApp()`                            |

## 2. Archivo de migración

`supabase/migrations/20261028000000_add_owner_role.sql`

Contiene:

1. Normalización idempotente de roles inválidos a `read_only`.
2. Recreación de la constraint `valid_role` incluyendo `owner`.
3. Función helper `public.is_owner_user(uuid)` (SECURITY DEFINER, espejo de `is_admin_user`).
4. **Corrección de las políticas RLS de `profiles`**: sustituye la política permisiva
   (_"Allow authenticated users full access to profiles"_, que permitía a cualquier
   usuario autenticado modificar el Rol de cualquiera) por políticas capaces de:
   - `profiles_select_role_based` — propio perfil + todos (admin y owner).
   - `profiles_insert_own` — necesario para el signup.
   - `profiles_update_role_based` — propio perfil + admin + owner.
     4b. **Acceso del owner a la auditoría**: recrea las políticas de SELECT de
     `audit_log` y `audit_log_archive` para incluir `owner`
     (`admin`, `auditor`, `owner`). `audit_config` permanece admin-only.
5. Trigger `profiles_role_guard` (BEFORE UPDATE) con reglas:
   - Nadie cambia su propio rol.
   - Solo `admin` u `owner` cambian roles de terceros.
   - **Asignar/revocar `owner` solo puede hacerlo otro `owner`.**
   - El sistema nunca queda sin ningún owner.
   - Todo cambio de rol se registra en `audit_log` (fallback: `security_events`).
6. Los cambios manuales sin sesión (SQL Editor / service_role) quedan auditados
   con actor `system`.

### Aplicación

Aplicada en producción (proyecto **"Inventario"**, `oveqaxavcsskanbsrrzx`) el
2026-10-28 vía `supabase db push`. Durante la aplicación se detectó que
`is_admin_user()` no existía en el remoto (migraciones tempranas con nombres de
archivo no rastreables por la CLI), por lo que la migración final define sus
propios helpers (`is_admin_user`, `is_owner_user`) y elimina dinámicamente
cualquier política previa de `profiles` antes de recrearlas.

### Verificación post-migración (ejecutar en el SQL Editor del proyecto)

```sql
-- 1. Constraint vigente (debe incluir 'owner')
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'public.profiles'::regclass AND conname = 'valid_role';

-- 2. Los roles de los usuarios existentes no cambiaron
SELECT role, count(*) FROM public.profiles GROUP BY role;
-- Esperado: mismos conteos de admin/tecnico/read_only/auditor que antes; 0 owners.

-- 3. Políticas vigentes de profiles (solo las tres nuevas)
SELECT policyname, cmd FROM pg_policies WHERE tablename = 'profiles' ORDER BY policyname;
-- Esperado: profiles_insert_own, profiles_select_role_based, profiles_update_role_based

-- 4. Políticas de auditoría (deben incluir 'owner')
SELECT policyname, cmd FROM pg_policies
WHERE tablename IN ('audit_log', 'audit_log_archive') ORDER BY policyname;

-- 5. Trigger de guard vigente
SELECT tgname FROM pg_trigger
WHERE tgrelid = 'public.profiles'::regclass AND NOT tgisinternal;

-- 6. Prueba anti-escalada (debe FALLAR): empowering con usuario no privilegiado
--    (ejecutar como usuario real vía SQL Editor con su sesión no aplica; en su
--    lugar validar desde la app: admin no puede editarse su propio rol).
```

### Estado de despliegue (2026-10-28)

1. ✅ Migración aplicada en producción (proyecto "Inventario").
2. ✅ Edge Functions desplegadas y activas: `admin-create-user` (v4),
   `admin-update-user-email` (v3), `admin-change-password` (v176).
   Prueba de humo: `POST /functions/v1/admin-create-user` con token anónimo →
   **401 `{"error":"Unauthorized"}`** (ruta de validación operativa).
3. ✅ Owner inicial asignado: **eavalos@towerpizza.net** (migraciones
   `20261028000001_assign_initial_owner.sql` + parche del guard
   `20261028000002_fix_guard_system_actor.sql`; ver §4).
4. ✅ **Paridad owner = admin + AI Playground** (decisión del propietario,
   2026-10-28): migración `20261028000003_owner_admin_parity.sql` redefine
   `is_admin_user()` e incluye `owner` en todas las políticas admin-only del
   esquema public (18 políticas reescritas, verificación automática: 0
   literales `role = 'admin'` restantes de 230 políticas); además
   `portal_analytics_summary()` valida por helper. Frontend: `isAdmin` de
   AuthContext incluye owner. Edge Functions que seleccionan admins
   (`create-portal-ticket` v2, `send-monthly-report` v3,
   `send-weekly-summary` v8, `receive-ticket-email` v193) incluyen owner.
   La verificación se leyó vía función RPC temporal
   (`20261028000004…` / `20261028000005…`, retirada).
   De esta paridad también quedó corregido un fragmento duplicado (parseo
   inválido) en `_shared/ticket-email.ts` y en `receive-ticket-email`,
   desbloqueando su prueba unitaria y el lint.
5. ✅ **Corrección del bug "owner no ve tickets"** (2026-10-29,
   migraciones `20261029000006` + diagnóstico `20261029000000-05/07-08`
   ya retirados): las políticas del Help Desk no usan literales sino
   helpers SECURITY DEFINER (`is_admin`, `is_technician_or_admin`,
   `portal_is_support_staff`) que fueron redefinidos para incluir owner;
   19 políticas con listas `ANY(ARRAY['admin','tecnico'…])` (actas de
   juntas, acuerdos, `endpoint_alerts`) incorporan owner. Verificado:
   4/4 helpers con owner, 0 políticas/funciones restantes con `'admin'`
   sin owner.

## 3. Matriz de permisos

Owner tiene todos los permisos de admin, más el AI Playground exclusivo.
Las diferencias de owner (vía AuthContext/Settings de todos modos presentes
en DB) son únicamente de traza y condición del rol.

| Capacidad                                     | admin | tecnico | read_only | auditor           | owner                             |
| --------------------------------------------- | ----- | ------- | --------- | ----------------- | --------------------------------- |
| Lectura de módulos operativos                 | ✅    | ✅      | ✅        | ✅                | ✅ (paridad con admin)            |
| Escritura en módulos operativos               | ✅    | ✅      | ❌        | ❌                | ✅                                |
| Consultar audit_log / Configuración→Auditoría | ✅    | ❌      | ❌        | ✅                | ✅                                |
| Pestaña Usuarios (Configuración)              | ✅    | ❌      | —         | ✅ (solo lectura) | ✅                                |
| Cambiar roles admin/tecnico/read_only/auditor | ✅    | ❌      | ❌        | ❌                | ✅ (paridad con admin)            |
| Asignar / revocar `owner`                     | ❌    | ❌      | ❌        | ❌                | ✅ (a terceros; jamás a sí mismo) |
| Crear usuarios (`admin-create-user`)          | ✅    | ❌      | ❌        | ❌                | ✅                                |
| Cambiar email (`admin-update-user-email`)     | ✅    | ❌      | ❌        | ❌                | ✅                                |
| Cambiar contraseña (`admin-change-password`)  | ✅    | ❌      | ❌        | ❌                | ✅                                |
| Configuración de auditoría (`audit_config`)   | ✅    | ❌      | ❌        | ❌                | ✅ (paridad con admin)            |
| Ruta `/ai-playground` (guard `requireOwner`)  | ❌    | ❌      | ❌        | ❌                | ✅                                |
| Ruta `/monitoreo` (guard `requireOwner`)        | ❌    | ❌      | ❌        | ❌                | ✅                                |

Definición única de "roles gestores de usuarios" en Edge Functions: `esRolGestorUsuarios()` en
`supabase/functions/_shared/app-role.ts` (`admin` + `owner`); usada por las tres funciones
`admin-create-user`, `admin-update-user-email` y `admin-change-password`.
La EF `admin-create-user` no permite crear un usuario con rol `owner` (su lista
`validRoles` sigue sin incluirlo): el rol owner se asigna únicamente por el
procedimiento del SQL Editor o otro owner desde la pestaña Usuarios.

## 4. Procedimiento de asignación inicial del owner

Requisito del plan: explícito, auditable y reversible. Se ejecuta una sola vez por
el operador autorizado en el **SQL Editor de Supabase**, sustituyendo
`<email-del-propietario>` por el correo real del propietario autorizado:

```sql
-- 1. Localizar el usuario (no se aceptan ids inventados)
SELECT id, username, full_name, role
FROM public.profiles
WHERE username = '<email-del-propietario>';

-- 2. Asignar el rol (queda auditado automáticamente por profiles_role_guard
--    con actor 'system')
UPDATE public.profiles
SET role = 'owner'
WHERE username = '<email-del-propietario>'
  AND is_active = TRUE;

-- 3. Verificación
SELECT id, username, role FROM public.profiles WHERE role = 'owner';
SELECT * FROM audit_log WHERE entity_type = 'profiles.role' ORDER BY "timestamp" DESC LIMIT 5;
```

**Reversión controlada** (estando ya activo otro owner):

```sql
UPDATE public.profiles
SET role = 'admin'
WHERE username = '<email-del-propietario>';
```

El trigger impide revocar al **último** owner; para relevar al propietario se
asigna primero el rol al nuevo owner y después se revoca al anterior.

> Precedemos de forma segura: la primera asignación debe hacerse desde
> Supabase (SQL Editor), no desde la aplicación, para que quede trazada con
> actor `system` y no dependa de la sesión del frontend.

## 5. Archivos creados y modificados

**Nuevos**

- `supabase/migrations/20261028000000_add_owner_role.sql`
- `supabase/functions/_shared/app-role.ts`
- `tests/ownerRole.test.ts`
- `src/pages/AiPlayground.tsx` (placeholder, sin IA)
- `docs/owner-role.md` (este documento)

**Modificados**

- `src/types/auth.ts` — `UserRole` incluye `owner`; `AuthContextType` expone `isOwner` y `canManageUsers`.
- `src/contexts/AuthContext.tsx` — deriva `isOwner` y `canManageUsers` de `profile.role`; `canViewAudit` incluye a owner (admin/auditor/owner consultan auditoría).
- `src/components/auth/ProtectedRoute.tsx` — nueva prop `requireOwner` y `allowOwner` (el backend es la validación definitiva).
- `src/App.tsx` — ruta `/configuracion` en grupo propio `requireAdmin + allowOwner`; rutas `/ai-playground` y `/monitoreo` protegidas con `requireOwner`.
- `src/components/layout/AppSidebar.tsx` — ítems "AI Playground" y "Monitoreo de latencia" solo para owner; footer "Propietario".
- `src/pages/Settings.tsx` — pestañas Usuarios y Auditoría visibles para owner; crear usuarios/cambiar email/contraseña habilitados para owner en la UI con bloqueos anti-escalada.
- `supabase/functions/admin-create-user/index.ts`, `admin-update-user-email/index.ts`, `admin-change-password/index.ts` — autenticación vía `esRolGestorUsuarios()` (admin u owner).

**Sin cambios (por diseño)**

- `handle_new_user()` (nadie nace owner).
- `ProfileRepository.determineRole()` con `VITE_ADMIN_EMAILS` (solo entrega `admin`/`read_only`).
- `src/types/database.ts` (generado por Supabase; **no se modificó por regla del repo**).
- `audit_config` (retención y configuración del log): solo admin.

## 6. Limitaciones conocidas

- `src/types/database.ts` mantiene un tipo `UserRole` obsoleto (`"admin" | "read_only"`)
  porque es un archivo generado; la fuente TypeScript vigente es `src/types/auth.ts`.
- La validación server-side de "denegación de backend para operaciones owner"
  (caso de prueba 6) requiere desplegar un endpoint owner-exclusivo; el helper
  `app-role.ts` ya está listo y testeado para cuando se construya el AI Playground.
- A partir de la corrección RLS, los admins ya no pueden cambiar su propio rol
  (antes tampoco lo usaban, pero la capa DB lo permitía de facto).
- No hay infraestructura E2E (Playwright está configurado sin carpeta `e2e/`);
  los casos 6–10 se validan con unit tests + scripts SQL en staging.
