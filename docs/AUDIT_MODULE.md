# Módulo de Log de Auditoría Transversal

Sistema de registro de acciones del ITSM - Gestión de Servicios de TI V3.09+.
La auditoría se consulta desde **Configuración → Auditoría** (`/configuracion`,
pestaña «Auditoría») y cubre los módulos del sistema, todos los submódulos de
Configuración, la configuración de auditoría y la recepción automática de correo IMAP.

## Arquitectura

```
┌──────────────────────────┐
│ Front-end (React)        │
│  · useAuditLog           │
│  · auditLog (servicios)  │
│  · AuditService          │
└────────────┬─────────────┘
             │ RPC log_audit_event(jsonb)
             ▼
┌───────────────────────────────────────────┐
│ Supabase Postgres (rpcivoqkuwwkyfmqprcz)  │
│  · log_audit_event (SECURITY DEFINER)     │
│      - deriva el actor desde auth.uid()   │
│      - calcula severidad y redacta        │
│      - respeta track_reads                │
│  · audit_log (inmutable por defecto)      │
│  · audit_config (webhook no expuesto)     │
│  · audit_log_archive                      │
│  · triggers de tablas de Configuración    │
│  · guard_profile_role_change()            │
│  · obtener_auditoria_imap()               │
└────────────┬──────────────────────────────┘
             │ evento CRITICAL
             ▼
┌──────────────────────────┐
│ Edge Function            │
│ send-audit-alert         │
│  · lee evento y config   │
│    con service_role      │
│  · envía Slack y correo  │
└──────────────────────────┘
```

## Captura centralizada

### RPC `log_audit_event(p_event jsonb)`

- `SECURITY DEFINER`; `anon` no puede ejecutarla. Se concede a `authenticated` y
  `service_role`.
- Con sesión de usuario, el nombre, rol y sesión se derivan del perfil de
  `auth.uid()`; los datos de actor enviados por el navegador se ignoran.
- Sin sesión (`service_role`, cron, triggers del sistema) se aceptan
  `actor_username` / `actor_role`; por defecto queda como «Sistema» / `system`.
- `audit_log.user_id` se conserva entero y se escribe `0`; el actor real queda en
  `username`, `user_role` y `session_id`.
- Valida la acción contra el catálogo permitido.
- Calcula la severidad automática cuando no viene informada:
  - `DELETE`, `REJECT`, `RESTORE` → `CRITICAL`.
  - `LOGIN_FAILED`, `EXPORT`, `APPROVE`, `ASSIGN`, transferencias aprobadas o
    ejecutadas, secretos (`REVEAL`/`COPY`/`SHARE`), fallos IMAP y mensajes
    rechazados o con error → `HIGH`.
  - `UPDATE`, `CREATE`, transferencia solicitada o cancelada, `IMAP_SYNC`,
    `IMAP_CONNECTIVITY_TEST` → `MEDIUM`.
  - Resto → `INFO`.
- Respeta `audit_config.track_reads`: si está desactivado, los eventos `READ`
  no se insertan.
- Redacta recursivamente valores, objetos y `additional_data` según
  `audit_config.sensitive_fields` y marca `is_sensitive = TRUE` cuando aplica.
- No existen políticas ni permisos de INSERT/UPDATE/DELETE directos en
  `audit_log` para `anon`/`authenticated`; toda escritura pasa por la RPC o por
  `service_role`.

### Identificadores

`audit_log.entity_id` y `audit_log_archive.entity_id` son `TEXT`: admiten UUID,
folios y números sin conversiones. `audit_config.updated_by` también es `TEXT`.

`AuditService.getHistory` y `auditHelper.normalizarEntityId` convierten el
identificador a texto y conservan UUID y folios.

### Tablas de Configuración cubiertas por trigger

El trigger genérico `trg_audit_config_change` (función
`audit_config_table_change`) registra alta, edición y baja en:

- Identidad de la plataforma, módulos, correos de tickets, tipos de equipo,
  unidades de negocio, proveedores y contactos de proveedor.
- Plantillas y elementos de mantenimiento, plantillas y elementos de reportes
  diarios.
- Usuarios (`profiles`): los cambios de rol los registra además
  `guard_profile_role_change` con reglas de autorización; el trigger genérico
  omite el campo `role` para no duplicar.
- Mesa de ayuda y B2B: categorías de tickets, cuentas, sucursales, contactos,
  contactos por sucursal, pólizas, planes de póliza y clientes de mesa de ayuda.
- Destinatarios de facturas, resumen semanal y reporte mensual, configuración
  de conocimiento de IA, configuración de auditoría.
- Servicios y suscripciones: configuración, destinatarios, remitentes,
  categorías, proveedores, reglas y plantillas de notificación.
- Reglas y pesos de riesgo de endpoints, plantillas de minutas, ubicaciones y
  respuestas predefinidas.

Las tablas inexistentes en el entorno se omiten con `to_regclass`. Los triggers
y la RPC son tolerantes a fallos: un error de auditoría emite un `WARNING` y no
rompe la operación de negocio.

## Configuración de auditoría

La pestaña **Configuración** (y el visor) residen en
`src/components/settings/AuditSettingsView.tsx` con tres pestañas:

1. **Registro de auditoría** (`src/pages/AuditDashboard.tsx`): métricas, filtros
   en español (persona, rol, módulo, submódulo, acción, resultado y severidad),
   búsqueda, paginación y exportación CSV. La exportación queda auditada con
   acción `EXPORT`.
2. **Correo IMAP** (`src/components/audit/AuditImapPanel.tsx`): frecuencia del
   cron, buzón, cursor y últimas 50 ejecuciones. La frecuencia solo se consulta
   aquí; no se edita desde Auditoría.
3. **Configuración** (`src/pages/AuditSettings.tsx`): retención, inmutabilidad,
   registro de consultas, tiempo real, alertas, webhook de Slack y campos
   sensibles.

`audit_config` se lee por columnas seguras: `slack_webhook_url` no se expone
por SELECT ni por la RPC. La escritura se hace mediante
`update_audit_config(jsonb)`, que exige rol `admin` u `owner`, valida rangos y
tipos y devuelve la configuración sin el webhook. El webhook puede escribirse o
limpiarse (queda «solo escritura»).

La opción de exportación automática se retiró de la interfaz; la exportación
manual a CSV se hace desde el visor.

### Opciones efectivas

- `retention_days`: usada por `run_retention_cleanup()` al invocar
  `purge_old_audit_logs(NULL)`.
- `is_immutable`: `prevent_audit_mod()` permite UPDATE/DELETE en `audit_log`
  solo cuando está en `false`; el valor por defecto es `true`.
- `track_reads`: aplicada por `log_audit_event`.
- `enable_real_time`: controla la suscripción Realtime y el refresco del visor.

## Redacción de campos sensibles

Campos por defecto: `password`, `token`, `api_key`, `secret`, `private_key`,
`webhook`, `authorization`. La coincidencia es por subcadena, sin distinguir
mayúsculas, y se aplica de forma recursiva a objetos, arreglos, cadenas JSON y
arreglos de cambios (`{ field, old, new }`). Los valores redactados se muestran
como `***REDACTED***`.

## Roles y permisos

| Rol | Ver auditoría | Configurar auditoría |
| --- | --- | --- |
| `admin` | Sí | Sí |
| `owner` | Sí | Sí |
| `auditor` | Sí (solo lectura) | No |
| `tecnico` | No | No |
| `read_only` | No | No |

- `canViewAudit` en `AuthContext`: `admin`, `auditor` u `owner`.
- `canManageAudit`: `admin` u `owner`; la UI de configuración queda en solo
  lectura para `auditor`.
- RLS de `audit_log` y `audit_log_archive`: SELECT para `admin`, `auditor` y
  `owner`. RLS de `audit_config`: SELECT para los mismos roles, por columnas.
- La limpieza de retención y la RPC de IMAP exigen permisos de servicio o rol
  autorizado según corresponda.

## Alertas CRITICAL

Cuando `logEvent` recibe un evento con severidad `CRITICAL`, invoca la Edge
Function `send-audit-alert` con `{ entryId }`. La función:

1. Autoriza la llamada (sesión válida o `service_role`) mediante
   `_shared/edge-auth.ts`.
2. Lee el evento desde `audit_log` con `service_role` (no confía en el payload
   del navegador).
3. Lee `alert_email` y `slack_webhook_url` de `audit_config` con
   `service_role`.
4. Envía la notificación a Slack y/o por correo con Resend si están
   configurados.

## Auditoría de correo IMAP

`supabase/functions/poll-imap-tickets/index.ts` registra en `audit_log` con
acción de módulo `imap`:

- Cada ejecución completa (`IMAP_SYNC` o `IMAP_SYNC_FAILED`) con duración,
  modo, disparador, cursor antes/después, contadores de mensajes, tickets,
  comentarios, omitidos, errores y adjuntos.
- Fallos previos de validación, autorización o configuración.
- Cortes históricos: lock ocupado, cambio de UIDVALIDITY, recuperación,
  aplicación del corte, token inválido o lock vencido.
- Omisión por lock, cursor sin inicializar y ejecuciones `dry_run` normales.
- Mensajes con adjuntos bloqueados (`IMAP_MESSAGE_REJECTED`) y errores por
  mensaje (`IMAP_MESSAGE_ERROR`).
- La ruta histórica `dry_run` conserva su invariante de cero escrituras y no se
  audita.

Las acciones administrativas y de configuración IMAP quedan soportadas en el
catálogo (`IMAP_CONNECTIVITY_TEST`, etc.).

La RPC `obtener_auditoria_imap()` devuelve cursor, últimas 50 corridas, job de
cron y última ejecución programada, tolerando que las tablas IMAP o el cron aún
no existan. `imap_sync_cursor.lock_token` nunca se expone.

El cron se activa de forma deliberada con `scripts/activar-cron-imap.sql`
(frecuencia cada minuto) una vez desplegada la función y guardados los secretos
de Vault. El módulo de Auditoría solo lo consulta y audita.

## Pruebas

```bash
npx vitest run tests/auditCatalog.test.ts tests/auditService.test.ts tests/auditHelper.test.ts
```

Cobertura de las pruebas:

- `tests/auditCatalog.test.ts`: etiquetas en español, valores, cambios,
  detalles legibles, detección de fallos, filtros de resultado, cron y duración.
- `tests/auditService.test.ts`: `computeDiff`, registro vía RPC, alerta crítica
  vía Edge Function, filtros, paginación, configuración y estado IMAP.
- `tests/auditHelper.test.ts`: normalización de identificadores textuales y
  envío a la RPC.

## Operación

### Aplicar la migración

La migración principal es
`supabase/migrations/20261229120000_auditoria_integral.sql`. Antes de aplicarla
en producción se debe revisar el dry-run contra el proyecto
`rpcivoqkuwwkyfmqprcz` y coordinar las migraciones pendientes del worktree.

### Desplegar funciones

```bash
supabase functions deploy send-audit-alert --project-ref rpcivoqkuwwkyfmqprcz
supabase functions deploy poll-imap-tickets --project-ref rpcivoqkuwwkyfmqprcz
```

Secretos relevantes: `RESEND_API_KEY`, opcionalmente `AUDIT_ALERT_FROM` o
`EMAIL_FROM`. El webhook de Slack y el correo de alertas se configuran en
Auditoría → Configuración.

### Cron IMAP

El cron `poll-imap-tickets-every-minute` está activo en producción desde el
2026-12-28 (job de `pg_cron`, cada minuto). `poll-imap-tickets` está desplegada
con `verify_jwt = true` y registra `IMAP_SYNC` / `IMAP_SYNC_FAILED` en
`audit_log`. Para operación, pausa, reactivación y retención consultar
`docs/imap-operacion-produccion.md`.

Para reactivar tras una pausa: confirmar los secretos de Vault
`resumen_itsm_base_url` e `imap_service_role_key` y ejecutar
`scripts/activar-cron-imap.sql` (idempotente). No repetir el corte con el
cursor ya inicializado.

### Retención y mantenimiento

`run_retention_cleanup()` (solo `service_role`) ejecuta
`purge_old_audit_logs(NULL)` respetando `retention_days`, limpia archivos
antiguos y el resto de tablas de telemetría. `purge_old_audit_logs(días)` y
`archive_old_audit_logs()` continúan disponibles para tareas manuales
autorizadas.
