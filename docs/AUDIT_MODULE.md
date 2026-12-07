# Módulo de Log de Auditoría Transversal

Sistema completo de registro de acciones críticas para ITSM - Gestión de Servicios de TI V3.09+.

## Arquitectura

```
┌─────────────────────┐     ┌───────────────────────────┐
│  Front-end (React)  │ ←→  │  TanStack Query / Hooks    │
└─────────┬───────────┘     └─────────┬─────────────────┘
          │                           │
          ▼                           ▼
   ┌──────────────────┐       ┌────────────────────┐
   │ AuditService     │       │ auditHelper utility │
   │ - logEvent()     │       │ - auditLog.create   │
   │ - getHistory()   │       │ - auditLog.update   │
   │ - search()       │       │ - auditLog.delete   │
   │ - exportCsv()    │       │ - auditLog.assign   │
   │ - getMetrics()   │       └────────────────────┘
   │ - notifyCritical()│              │
   └────────┬─────────┘               ▼
            │                ┌─────────────────────┐
            ▼                │  Supabase Postgres   │
   ┌──────────────────┐     │  - audit_log (inmutable)
   │ Edge Function:   │     │  - audit_config      │
   │ send-audit-alert │     │  - audit_log_archive │
   └──────────────────┘     └─────────────────────┘
```

## Componentes

### Backend

- `audit_log` tabla principal (inmutable vía trigger)
- `audit_config` tabla de configuración
- `audit_log_archive` tabla histórica
- Trigger `prevent_audit_mod()` bloquea UPDATE/DELETE
- Funciones `purge_old_audit_logs()` y `archive_old_audit_logs()`

### Servicio TypeScript

`src/services/auditService.ts`:

- `logEvent(event, ctx)` - Inserta evento, sanitiza, dispara alertas
- `notifyCritical(entry)` - Slack webhook + email + push broadcast
- `getHistory(entityType, entityId)` - Historial cronológico
- `search(filters, page, pageSize)` - Búsqueda con filtros
- `exportCsv(filters)` - Exportación CSV
- `getMetrics()` - Métricas del dashboard
- `computeDiff(old, new, ignore)` - Diff campo a campo

### Hooks

`src/hooks/useAuditLog.ts`:

- Hook React para uso desde componentes
- Helpers: `log`, `logCreate`, `logUpdate`, `logDelete`, `logAssign`, `logExport`

### Utilidad sin hook

`src/utils/auditHelper.ts`:

- Para uso directo en servicios sin componente
- Cache de perfil de usuario

## UI

### Páginas

- `/configuration/audit` - Dashboard principal (AuditDashboard.tsx)
- `/configuration/audit/settings` - Configuración (AuditSettings.tsx)

### Componentes

- `src/components/audit/AuditDetailModal.tsx` - Modal de detalle
- `src/components/audit/EntityHistoryModal.tsx` - Timeline de entidad

## Roles y Permisos

- **admin**: Acceso completo
- **auditor**: Solo lectura del log
- **tecnico**, **read_only** (etiqueta "Usuario"): Sin acceso

Rutas protegidas por `requireAuditView` en `ProtectedRoute`.

## Tipos de Eventos

`action` ∈ {CREATE, READ, UPDATE, DELETE, LOGIN, LOGOUT, LOGIN_FAILED, EXPORT, PRINT, ASSIGN, APPROVE, REJECT, RESTORE}

`severity` ∈ {INFO, LOW, MEDIUM, HIGH, CRITICAL}

`module` ∈ {inventory, purchases, toner, helpdesk, maintenance, management, configuration, auth, system}

## Detección Automática de Severidad

```ts
DELETE/REJECT/RESTORE → CRITICAL
LOGIN_FAILED/EXPORT/APPROVE/ASSIGN → HIGH
UPDATE/CREATE → MEDIUM
Otros → INFO
```

## Sanitización de Campos Sensibles

Los campos listados en `audit_config.sensitive_fields` se reemplazan automáticamente con `***REDACTED***`. Default: password, token, api_key, secret, private_key.

## Inmutabilidad

Trigger SQL impide UPDATE/DELETE directo. Solo `purge_old_audit_logs()` o `archive_old_audit_logs()` (que desactivan el trigger temporalmente) pueden modificar registros.

## Alertas CRITICAL

Cuando un evento es CRITICAL se dispara:

1. **Slack**: POST a `slack_webhook_url`
2. **Email**: Edge Function `send-audit-alert` vía Resend
3. **Push**: Broadcast por canal Supabase Realtime

## Instalación

```bash
# 1. Aplicar migración SQL
psql -h <host> -U postgres -d postgres -f supabase/migrations/20260729000000_create_audit_log.sql

# 2. Desplegar Edge Function
supabase functions deploy send-audit-alert

# 3. Configurar secrets
supabase secrets set RESEND_API_KEY=<key>
supabase secrets set ALERT_EMAIL=admin@ejemplo.com
supabase secrets set SLACK_WEBHOOK_URL=<url>

# 4. Actualizar audit_config (insertar fila inicial ya está en la migración)
```

## Uso

```tsx
import { useAuditLog } from "@/hooks/useAuditLog";

const { logCreate, logUpdate, logDelete } = useAuditLog();

// En un componente al crear un activo
await logCreate("inventory", "asset", newAsset.id, `${newAsset.brand} ${newAsset.model}`);

// Al actualizar
await logUpdate("inventory", "asset", asset.id, oldAsset, newAsset, "Edición de activo");
```

```ts
// En un servicio (sin componente)
import { auditLog } from "@/utils/auditHelper";

await auditLog.create("purchases", "purchase", purchase.id, `Factura ${purchase.invoice}`);
```

## Pruebas

```bash
npm run test
```

Tests en `tests/auditService.test.ts`.

## Mantenimiento

### Purgar logs antiguos

```sql
SELECT purge_old_audit_logs(); -- Usa retention_days de audit_config
SELECT purge_old_audit_logs(180); -- O pasar días específicos
```

### Archivar y purgar

```sql
SELECT archive_old_audit_logs();
```

Esto mueve los registros a `audit_log_archive` y los elimina de la tabla principal.
