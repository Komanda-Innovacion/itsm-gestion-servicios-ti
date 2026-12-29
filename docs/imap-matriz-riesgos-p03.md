# MATRIZ DE RIESGOS P0.3

> **Fecha de actualización**: 2026-12-25
> **Estado actual P0.6**: F3/F4 ✅ PASA en laboratorio P0.2. F5 ⚠️ PASA con fallback Storage (integración real Cloudinary pendiente). F6 ✅ PASA (dedup email_id/Message-ID/`resend:<email_id>`, cross-channel IMAP/Resend un solo ticket, folio por trigger). F7 ✅ PASA (UIDVALIDITY real cambiado → 409 `uidvalidity_cambio`, lock concurrente, token de un solo uso, recovery autorizado). Estado remoto de migraciones/esquema/secrets **E — no demostrable sin token de solo lectura** (Anexo A de `docs/imap-reconciliacion-produccion-p06.md`). Riesgos R1–R8 de P0.6 (§12 del informe) complementan esta matriz.

## Objetivo

Identificar y documentar los riesgos asociados al despliegue controlado del sistema IMAP en el ITSM.

## Estructura de la Matriz

Cada riesgo debe evaluarse en dos dimensiones:
- **Probabilidad**: Alto, Medio, Bajo
- **Impacto**: Alto, Medio, Bajo
- **Riesgo Residual**: Después de aplicar controles

## 1. Deriva de Migraciones

| Riesgo | Probabilidad | Impacto | Mitigación | Responsable | Riesgo Residual |
|---|---|---|---|---|---|
| Migraciones aplicadas fuera de orden | Alto | Alto | Validación ordenada en `validate-all.sh`; documentación de dependencias | Equipo de DevOps | Medio |
| Cambio no controlado de schema | Medio | Alto | Freeze de schema durante despliegue; validaciones pre-deploy | Equipo de DevOps | Medio |
| Falta de rollback probado | Alto | Alto | Pruebas de rollback en entorno aislado antes de producción | Equipo de QA | Alto |

## 2. Permisos RLS/ACL

| Riesgo | Probabilidad | Impacto | Mitigación | Responsable | Riesgo Residual |
|---|---|---|---|---|---|
| anon con privilegios sobre tablas sensibles | Alto | Alto | Validación R4; `REVOKE ALL ON ... FROM anon` | Equipo de Seguridad | Alto |
| authenticated con escritura no autorizada | Medio | Alto | Validación de ACL por separado a RLS; `GRANT SELECT ON ... TO authenticated` | Equipo de Seguridad | Alto |
| service_role con excesos | Medio | Alto | Validación R4; revisión de `GRANT` statements | Equipo de DevOps | Medio |
| search_path no fijado en `is_admin()` | Bajo | Medio | `SET search_path = pg_catalog, public` en `is_admin()` | Equipo de Seguridad | Bajo |

## 3. UIDVALIDITY

| Riesgo | Probabilidad | Impacto | Mitigación | Responsable | Riesgo Residual |
|---|---|---|---|---|---|
| Cambio de UIDVALIDITY sin detección | Medio | Alto | Detección en `EXAMINE`; flag `requires Aprobación` en `authorize_imap_cutover` | Equipo de DevOps | Medio |
| Detección falsa positiva | Bajo | Alto | Validación cruzada con `authorizationMatches` | Equipo de QA | Bajo |
| Cambio durante polling | Medio | Alto | `uidvalidity_cambio` → 409 sin procesar; token no consumido | Equipo de DevOps | Medio |

## 4. Procesamiento Histórico Accidental

| Riesgo | Probabilidad | Impacto | Mitigación | Responsable | Riesgo Residual |
|---|---|---|---|---|---|
| Polling procesa históricos sin autorización | Bajo | Medio | `cold start` validado; `dry_run` sin escrituras | Equipo de QA | Bajo |
| Polling sin autorización válida | Bajo | Alto | `authorize_imap_cutover` exige `auth.uid()` + `is_admin()` | Equipo de Seguridad | Alto |

## 5. Duplicados entre Resend e IMAP

| Riesgo | Probabilidad | Impacto | Mitigación | Responsable | Riesgo Residual |
|---|---|---|---|---|---|
| Mismo Message-ID procesado dos veces | Medio | Alto | Validación por `inbound_message_claims` + `message_id` único | Equipo de QA | Medio |
| `message_id` idéntico, contenido distinto | Bajo | Alto | Validación de `threadClaims`; `ticketIds.length > 1` → error | Equipo de QA | Bajo |

## 6. Adjuntos Incompletos

| Riesgo | Probabilidad | Impacto | Mitigación | Responsable | Riesgo Residual |
|---|---|---|---|---|---|
| Fallo de subida deja receipt en `error` | Medio | Medio | Validación de `status` antes de marcar ticket como procesado; cursor no avanza si receipts no `metadata_saved` | Equipo de DevOps | Bajo |
| Reintento fallido deja estado inconsistente | Bajo | Alto | Rollback a estado previo; validación de `attachments_processed` | Equipo de DevOps | Alto |

## 7. Fallos de Cloudinary

| Riesgo | Probabilidad | Impacto | Mitigación | Responsable | Riesgo Residual |
|---|---|---|---|---|---|
| Cloudinary no disponible | Bajo | Medio | Fallback a Supabase Storage; validación de `cldCfg` | Equipo de DevOps | Bajo |
| Exceso de quota | Bajo | Medio | Límite de 10MB por adjunto; 30MB total por mensaje | Equipo de DevOps | Bajo |

## 8. Errores de Threading

| Riesgo | Probabilidad | Impacto | Mitigación | Responsable | Riesgo Residual |
|---|---|---|---|---|---|
| `In-Reply-To` o `References` ambiguos | Medio | Alto | Validación de `threadClaims`; `ticketIds.length > 1` → error | Equipo de QA | Medio |
| Threading incorrecto (mensaje ajeno al sistema) | Bajo | Alto | Validación de `message_id` contra `inbound_message_claims` | Equipo de QA | Bajo |

## 9. Reintentos

| Riesgo | Probabilidad | Impacto | Mitigación | Responsable | Riesgo Residual |
|---|---|---|---|---|---|
| Reintento sin validar estado previo | Medio | Alto | Verificación de `consumed_at` antes de reintentar; `apply_imap_cutover` es atómico | Equipo de DevOps | Medio |
| Reintento con token consumido | Bajo | Alto | `consume_imap_cutover` es atómico; `apply_imap_cutover` combina lock + discrepancia + consumo | Equipo de DevOps | Bajo |

## 10. Tokens y Autorizaciones

| Riesgo | Probabilidad | Impacto | Mitigación | Responsable | Riesgo Residual |
|---|---|---|---|---|---|
| Token consumido fuera de autorización | Bajo | Alto | `consume_imap_cutover` es atómico; `apply_imap_cutover` combina lock + discrepancia + consumo | Equipo de DevOps | Bajo |
| Token consumido y reutilizado | Bajo | Alto | `consumed_at IS NULL` check en `UPDATE`; `RETURNING` solo una vez | Equipo de QA | Bajo |
| Token en logs o errores | Bajo | Medio | `sanitizeForLog()` redige UUIDs y hex strings antes de persistir | Equipo de DevOps | Bajo |

## 11. Indisponibilidad IMAP

| Riesgo | Probabilidad | Impacto | Mitigación | Responsable | Riesgo Residual |
|---|---|---|---|---|---|
| Caída IMAP durante polling | Medio | Alto | `try/catch` en polling loop; fallback a `status: "error"` en `run_log`; reintento después | Equipo de DevOps | Medio |
| Caída prolongada (> 1h) | Bajo | Alto | Alertas after 1h; operador manual; `dry_run` para pruebas sin conexión | Equipo de Operaciones | Bajo |

---

## FORMATO DE LA MATRIZ

Cada riesgo debe documentarse con:
- **Código de riesgo** (R001, R002, etc.)
- **Descripción completa**
- **Acciones de mitigación propuestas**
- **Fecha de evaluación**
- **Responsable asignado**

## CRITERIO DE PRIORIZACIÓN

- **Riesgo Alto + Alto = Prioridad 1** (atender inmediatamente)
- **Riesgo Alto + Medio = Prioridad 2** (planificar en próxima ventana)
- **Riesgo Medio + Alto = Prioridad 2** (revisar controles)
- **Riesgo Bajo + Alto = Prioridad 2** (revisar si la mitigación es suficiente)
- **Riesgo Bajo + Bajo = Prioridad 3** (documentar y monitorear)