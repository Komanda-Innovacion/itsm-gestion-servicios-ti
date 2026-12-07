# Transferencia de Activos 🔄

Módulo para gestionar el movimiento de activos entre unidades de negocio de la organización, con flujo de aprobación, urgencias operativas, evidencia, auditoría y reportes.

## Workflow

```
SOLICITADA ──► PENDIENTE_APROBACION ──► APROBADA ──► EN_TRANSITO ──► COMPLETADA
                    │                      │              │
                    ├── RECHAZADA          └── CANCELADA  └── CANCELADA
                    └── ESCALADA (CRÍTICA > 24h sin aprobar)
```

### Estados

| Estado                 | Descripción                                                     |
| ---------------------- | --------------------------------------------------------------- |
| `SOLICITADA`           | Solicitud creada, no ha pasado a aprobación                     |
| `PENDIENTE_APROBACION` | En espera de aprobaciones (1/2/3 según urgencia)                |
| `APROBADA`             | Aprobaciones completas, lista para movimiento físico            |
| `RECHAZADA`            | Un aprobador rechazó (motivo obligatorio)                       |
| `EN_TRANSITO`          | Movimiento iniciado; el activo cambió de unidad/ubicación       |
| `COMPLETADA`           | Recepción confirmada con firma                                  |
| `CANCELADA`            | Cancelada por el solicitante o un admin (motivo)                |
| `ESCALADA`             | Crítica sin aprobación > 24h (detección automática en consulta) |

### Aprobaciones requeridas por urgencia

| Urgencia  | Aprobaciones |
| --------- | ------------ |
| `NORMAL`  | 1            |
| `ALTA`    | 2            |
| `CRITICA` | 3            |

Solo administradores globales aprueban (los roles ORIGEN/DESTINO/SUPER_ADMIN se cubren con el rol `admin`). Un admin no puede aprobar dos veces la misma transferencia.

## Rutas

| Ruta                           | Acceso        | Descripción                                                             |
| ------------------------------ | ------------- | ----------------------------------------------------------------------- |
| `/inventory/transfers`         | Autenticado   | Historial con filtros, búsqueda, paginación (50/pág) y export CSV/Excel |
| `/inventory/transfers/new`     | Admin/Técnico | Nueva transferencia (multi-selección de activos)                        |
| `/inventory/transfers/pending` | Admin         | Cola de aprobaciones priorizada por urgencia                            |
| `/inventory/transfers/:id`     | Autenticado   | Detalle con timeline, evidencias y acciones contextuales                |
| `/activos/:id`                 | Autenticado   | Ficha del activo con tabs Info + Historial de Transferencias            |

## Servicios

### `src/services/transferService.ts`

- `createTransfer(input)` — validaciones: activo existe, no `BAJA/INACTIVO`, `is_transferable = true`, sin transferencia pendiente activa, destino distinto al origen, custodio destino existe. Asigna folio `TRF-YYYY-####` y estado `SOLICITADA`, inserta evento y audita `TRANSFER_REQUESTED`.
- `approveTransfer(id, comments?)` / `rejectTransfer(id, reason)` — solo admin; contador de aprobaciones; al completar pasa a `APROBADA`.
- `executeTransfer(id, evidence?)` — admin/técnico; crea la ubicación destino si no existe, actualiza `assets.business_unit_id`/`location_id`, pasa a `EN_TRANSITO`.
- `confirmReception(id, signature, custodianId?)` — marca `COMPLETADA` y guarda la firma en `approval_comments`.
- `cancelTransfer(id, reason)` — cancela si no está en estado terminal.
- `getTransferHistory(filters, page, pageSize)` — filtros por estado/tipo/urgencia/unidades/fechas/búsqueda; paginación por rangos.
- `getAssetTransferHistory(assetId)` — historial de un activo.
- `getPendingApprovals()` — llama `detectEscalations()`, prioriza `ESCALADA > CRITICA > ALTA > NORMAL` y calcula `elapsed_hours`.
- `detectEscalations()` — marca `ESCALADA` las críticas con > 24h en `PENDIENTE_APROBACION`/`SOLICITADA`.
- `searchTransferableAssets(search?, limit)` — solo `status = 'Activo'` y `is_transferable = true`.
- `exportCsv(filters)` — CSV con labels en español y escapado de comillas.
- `uploadEvidence(transferId, files)` / `attachEvidence(...)` — bucket `transfer-evidence`, ruta `transfers/{id}/`.
- `TransferError` — errores tipificados con código (`FORBIDDEN`, `INVALID_STATE`, `DUPLICATE_APPROVAL`, `DB_ERROR`, etc.).

### `src/services/transferStatsService.ts`

- `fetchMonthlyStats(dateRange?)` — total + % vs periodo anterior + desglose por urgencia.
- `fetchRecentTransfers(limit)` — últimas transferencias con relación `asset`.
- `fetchDashboardAlerts()` — pendientes, escaladas, críticas > 24h.
- `fetchTransfersByUnit()` — entradas/salidas por unidad.
- `fetchAssetsMostTransferred(limit)` — ranking de activos.
- `fetchTransfersByTypeUrgency()` — distribución por tipo y urgencia.
- `fetchAvgTimes()` — horas promedio de aprobación/ejecución por urgencia.

## Base de datos

Migración: `supabase/migrations/20260805000000_asset_transfers.sql`

- Enums: `transfer_type`, `transfer_status`, `urgency_level`, `approval_role`, `approval_decision`.
- Tablas: `asset_transfers`, `asset_transfer_approvals`, `asset_transfer_events`, `transfer_number_sequences`.
- Columna `assets.is_transferable BOOLEAN NOT NULL DEFAULT true`.
- Constraint `audit_log.chk_audit_action` ampliada con `TRANSFER_REQUESTED`, `TRANSFER_APPROVED`, `TRANSFER_REJECTED`, `TRANSFER_EXECUTED`, `TRANSFER_COMPLETED`, `TRANSFER_CANCELLED`.
- Bucket `transfer-evidence` (público) con políticas de lectura autenticada.
- RLS: SELECT autenticado; INSERT/UPDATE para `is_technician_or_admin`.
- Folio atómico `TRF-YYYY-####` por año vía `generate_transfer_number()`.

> ⚠️ La migración debe aplicarse a Supabase antes de usar el módulo:
> `supabase migration up` (o aplicar el SQL manualmente).

## Auditoría

| Acción               | Severidad |
| -------------------- | --------- |
| `TRANSFER_REQUESTED` | MEDIUM    |
| `TRANSFER_APPROVED`  | HIGH      |
| `TRANSFER_REJECTED`  | HIGH      |
| `TRANSFER_EXECUTED`  | HIGH      |
| `TRANSFER_COMPLETED` | HIGH      |
| `TRANSFER_CANCELLED` | MEDIUM    |

`additional_data` incluye el objeto completo de la transferencia y el actor.

## Notificaciones

`notificationService` envía notificaciones (in-app + push + email) a todos los admins en:

- Nueva solicitud, aprobación, rechazo, ejecución, recepción y cancelación.

## Dashboard y Reportes

- **Alerta**: transferencias pendientes/escaladas/críticas > 24h (`TransferAlertsWidget`).
- **KPI**: "Transferencias del Periodo" (total, % vs anterior) en StatCards.
- **Widget**: "Transferencias Recientes" (últimas 8).
- **Reportes** en `/estadisticas` → pestaña **Transferencias**: movimientos por unidad (entrada/salida), distribución por tipo y urgencia, tiempos promedio de gestión, activos con más transferencias, export CSV/Excel (jszip).

## Pruebas

`tests/transferService.test.ts` cubre:

- `requiredApprovalsForUrgency` (1/2/3).
- Filtros de `searchTransferableAssets` (Activo + transferible).
- Formato CSV (headers, labels en español, escapado de comillas).
- Priorización de pendientes (ESCALADA sobre CRÍTICA) y cálculo de `elapsed_hours`.

Ejecutar: `npx vitest run tests/transferService.test.ts`
