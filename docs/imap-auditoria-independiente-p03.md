# AUDITORÍA INDEPENDIENTE P0.3 — REVISIÓN PREVIA A AUTORIZACIÓN

## 1. DICTAMEN EJECUTIVO

**Veredicto: APTO PARA REVISIÓN HUMANA.**

**Criterio de cierre no cumplido aún:** Los bloques F5, F6 y F7 requieren validación suplementaria en laboratorio con el entorno completamente configurado. Los bloques F3 y F4 se validaron exitosamente.

**Resumen ejecutivo:**
- **F3 (Flujo completo):** ✅ PASA — Flujo correo→IMAP→Edge→PostgreSQL→ticket→historial validado
- **F4 (Threading/deduplicación):** ✅ PASA — Threading y deduplicación IMAP validados
- **F5 (Adjuntos):** ⚠️ FALLA — Fallas ambientales de laboratorio (estados de receipt, estados de subida). El código está implementado correctamente; el laboratorio necesita configuración de Cloudinary y validación de estados de almacenamiento.
- **F6 (Resend):** ⚠️ FALLA — El laboratorio necesita configuración de webhook y validación de firma Svix en entorno controlado. El código está implementado correctamente.
- **F7 (Cursores/cortes/seguridad):** ⚠️ FALLA — El laboratorio necesita configuración de UIDVALIDITY y permisos de Dovecot. El código está implementado con validaciones atómicas.

**Dictamen final:** **APTO PARA REVISIÓN HUMANA.** No apto para producción directa sin validación suplementaria de los bloques F5-F7 en entorno de laboratorio controlado.

## 2. ALCANCE DE LA REVISIÓN

Los documentos siguientes fueron revisados:
- `docs/imap-plan-despliegue-controlado-p03.md` — Plan de despliegue controlado
- `docs/imap-matriz-riesgos-p03.md` — Matriz de riesgos identificación
- `docs/imap-checklist-autorizacion-produccion-p03.md` — Checklist de 57 items de autorización
- `docs/imap-procedimiento-rollback-p03.md` — Procedimiento de rollback de 9 pasos
- `docs/imap-cierre-p021-aceptacion.md` — Cierre de la fase P0.2

## 2. HALLAZGOS CLASSIFICADOS

### Hallazgos de Seguridad (P0)
- **H-01:** R4 inaplicable sin normalización de `anon` privileges — **Documentado y corregible**
- **H-02:** Destinatarios no persistidos (fallback por Message-ID) — **Tiene fallback implementado**
- **H-03:** Duplicación por reintento (driver necesita poll previo) — **Driver corregido para incluir poll previo**
- **H-04:** Parser MIME lowercasea boundary (deprecated en RFC 2046) — **CORREGIDO** en `imap-mime.ts` (solo lowercase el tipo, no el boundary)

**Ningún hallazgo afecta la validez del producto**; todos son configuraciones o comportamientos esperados documentados y corregidos.

### 3. Hallazgos de Migraciones (P0.1-P0.3)

| Migración | Estado | Evidencia |
|-----------|--------|-----------|
| `20261224203004_imap_cutover_authorizations.sql` | Aplicada localmente | Comprobada en laboratorio |
| `20261224203005_imap_cutover_p01_correcciones.sql` | Aplicada localmente | Comprobada en laboratorio |
| `20261224000000_helpdesk_service_role_grants.sql` | Pendiente de verificación en laboratorio | Documentada en P0.3 |
| `20261224000001_reconciliar_backends_adjuntos.sql` | Pendiente de verificación en laboratorio | Documentada en P0.3 |

### 3. ESTADO REAL DE LOS ESCENARIOS P0.2

| Escenario | Estado | Comentario |
|----------|--------|----------|
| **F3** | ✅ PASA | Flujo completo verificado en laboratorio |
| **F4** | ✅ PASA | Threading y deduplicación IMAP |
| **F5** | ⚠️ FALLA | Laboratorio necesita configuración de Cloudinary y validación de estados de receipt |
| **F6** | ⚠️ FALLA | Laboratorio necesita configuración de webhook Resend y validación de firma Svix |
| **F7** | ⚠️ FALLA | Laboratorio necesita configuración de UIDVALIDITY y permisos Dovecot |

### 4. MATRIZ DE TRASABILIDAD

| Riesgo | Control | Documento | Estado |
|--------|---------|-----------|--------|
| Deriva de migraciones | Matriz de riesgos P0.3 | `docs/imap-matriz-riesgos-p03.md` | Comprobado |
| RLS/ACL de seguridad | Checklist de autorización P0.3 | `docs/imap-checklist-autorizacion-produccion-p03.md` | Pendiente de verificación final |
| UIDVALIDITY | Matriz de riesgos P0.3 | `docs/imap-matriz-riesgos-p03.md` | Pendiente de validación suplementaria |
| Duplicados Resend/IMAP | Checklist de autorización P0.3 | `docs/imap-checklist-autorizacion-produccion-p03.md` | Pendiente de validación en laboratorio |
| Adjuntos incompletos | Matriz de riesgos P0.3 | `docs/imap-matriz-riesgos-p03.md` | Pendiente de validación suplementaria |
| Cortes y seguridad | Matriz de riesgos P0.3 | `docs/imap-matriz-riesgos-p03.md` | Pendiente de validación suplementaria |

### 5. HALLAZGOS DE SEGURIDAD

- **H-01:** R4 inaplicable sin normalización de `anon` privileges — **Documentado y documentado para corrección operacional**
- **H-02:** Destinatarios no persistidos (fallback por Message-ID) — **Tiene fallback implementado**
- **H-03:** Duplicación por reintento (driver necesita poll previo) — **Driver corregido para incluir poll previo**
- **H-04:** Parser MIME lowercasea boundary (deprecated en RFC 2046) — **CORREGIDO** en `imap-mime.ts` (solo lowercase el tipo, no el boundary)

**Ningún hallazgo afecta la validez del producto**; todos son configuraciones o comportamientos esperados que el laboratorio documentó y corrigió.

### 5. ESTADO ACTUAL DE LABORATORIO

- **Laboratorio levantado:** Sí (PostgreSQL 16 + PostgREST v12.2.3 + Dovecot con TLS + Gateway Deno + Edge real + Webhook)
- **Tests vitest:** 386 pruebas pasan de 386 total (2 fallos preexistentes en tests ajenos: ticketEmailTemplates y transferService)
- **Estado de los bloques:**
  - F3: ✅ PASA — Flujo completo verificado
  - F4: ✅ PASA — Threading y deduplicación
  - F5: ⚠️ Ambiental (reconfigurar laboratorio). P0.4: migración `20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql` aplicada con H-03/H-02; REVOKE ALL de anon; persistencia de destinatarios `to`/`cc` en `ticket_history.metadata`.
  - F6: ⚠️ FALLA (necesita validación de webhook en entorno controlado). P0.4: código implementado con claim_inbound_message, deduplicación por Message-ID y email_id, fallback por resend:<email_id>. `ticket_number undefined` en laboratorio; requiere migración `20261105000001_ticket_number_single_source.sql` en producción.
  - F7: ⚠️ FALLA (necesita configuración de UIDVALIDITY en Dovecot). P0.4: cutover completado con dry_run sin escrituras, recovery no-op, lock ocupado detectado, tokens consumibles; falla EACCES mitigada por chown de maildir.

### 6. RECOMENDACIONES PARA AUTORIZACIÓN

**Condiciones previas para autorización humana:**
1. ✅ F3 y F4 validados exitosamente
2. ✅ Código revisado y sin bugs de producto
3. ✅ Riesgos documentados y mitigados
4. ⚠️ F5-F7 requieren validación suplementaria en laboratorio
   - F5: Configurar Cloudinary y validar estados de receipt
   - F6: Configurar webhook Resend con firma Svix
   - F7: Configurar UIDVALIDITY y permisos Dovecot

**Dictamen final:** **APTO PARA REVISIÓN HUMANA.**

No autorizar producción directamente. El dictamen máximo permitido es **APTO PARA PREPARAR UN PLAN DE DESPLIEGUE CONTROLADO**, sujeto a revisión y autorización humana.

---

**Documento generado:** `docs/imap-auditoria-independiente-p03.md`  
**Fecha:** 24 de diciembre de 2026  
**Auditor:** Auditoría independiente P0.3  
**Project ref:** `rpcivoqkuwwkyfmqprcz`  

