# Gestión de Endpoints — Operación v1 (solo lectura/monitoreo)

## Arquitectura

- **Agente** (`endpoint-agent/`, PowerShell 5.1, sin dependencias): `Invoke-EndpointReport.ps1` + módulos
  `Inventory / Health / Updates (COM Windows Update Agent API) / Transport (TLS 1.2, backoff 5s/30s/2m/10m, mutex)`.
  Scheduled Tasks: reporte c/4 h (SYSTEM) + scan WU diario 03:00. Logs rotativos en `%ProgramData%\ITSMEndpointAgent\logs`.
- **API** (Edge Functions, `verify_jwt=false` + auth propia):
  - `endpoint-enroll`: canjea token de un uso → emite `device_id + device_secret` (hash SHA-256 en `endpoint_secrets`).
  - `endpoint-report`: auth `x-device-id/x-device-secret`, valida, upsert idempotente, rate-limit 15 min, registra heartbeat.
  - `endpoint-config`: intervalos + `min_agent_version`; `allowed_commands: []` (v1 sin acciones remotas).
  - `evaluate-endpoint-rules`: exigiendo `Authorization: Bearer <SERVICE_ROLE>`; marca `comm_status`,
    abre alertas agrupadas por `(endpoint, regla)`, crea/actualiza tickets con `correlation_key`, auto-resuelve alertas.
- **DB**: migración `20261015000000_endpoints_module.sql` (11 tablas, RLS lectura para `authenticated`,
  escritura solo `service_role`) + `20261015000001_endpoint_rules_cron.sql` (pg_cron horario).
- **UI**: `/endpoints`, `/endpoints/inventario`, `/endpoints/actualizaciones`, `/endpoints/:id` (8 pestañas),
  `/endpoints/reglas` (admin), `/endpoints/auditoria` (admin). Entrada en sidebar «Endpoints».

## Conciliación de identidad

Prioridad: `agent_id` → `system_uuid` → `serial` único. Serial duplicado/ausente ⇒ `needs_review=true`

- `review_reason`; un admin concilia contra `assets` (vincular `asset_id`) o revoca.

## Reglas (7 precargadas, editables sin código)

`LOW_DISK, SEC_UPDATE_OVERDUE, INSTALL_FAIL_REPEAT, OFFLINE, REBOOT_OVERDUE, HW_CHANGE (solo alerta),
AGENT_OUTDATED`. Campos: umbrales JSON, persistencia (min), tipos de equipo, severidad/prioridad,
`auto_ticket`, `immediate_security`, `enabled`. Deduplicación por `correlation_key = endpoint:regla`;
tickets llevan `[endpoint:<id>][rule:<código>]` en la descripción + enlace a la ficha.

## Notificaciones

- Tickets automáticos reutilizan `tickets/ticket_comments` + `send-ticket-email` (Resend) existentes.
- Resumen diario: consultar `/endpoints` (dashboard) y `endpoint_alerts`; para envío programado,
  programar un pg_cron que invoque `send-ticket-email` con el agregado (no se envía un correo por reporte).

## Piloto (Win10/Win11/Server 2016+)

1. Migraciones aplicadas: `20261015000000`, `20261015000001`, `20261015000002` ✅ (remoto verificado).
2. Edge Functions desplegadas: `endpoint-enroll`, `endpoint-report`, `endpoint-config`, `evaluate-endpoint-rules` ✅.
3. **Automatización horaria** ✅ (sin `ALTER DATABASE`, el rol CLI no tiene permiso):
   la service-role vive en Vault (`endpoint_service_role_key`, creada fuera del repo) y el job
   `evaluate-endpoint-rules-hourly` la lee desde `vault.decrypted_secrets` (migración `...00004`).
   Verificado: el cuerpo del job invoca al evaluador y escribe en `endpoint_rule_executions`.
4. Tipos regenerados (`supabase gen types`) y `endpointService.ts` sin `as any` ✅. Build prod ✅.
5. Generar token (ITSM → Endpoints → Reglas → Generar token, requiere admin) → en el equipo Windows como admin:
   `.\Install.ps1 -ItsmUrl https://oveqaxavcsskanbsrrzx.supabase.co -EnrollToken <token>` → `.\Diagnose.ps1`.
6. Validar §12: un solo registro por equipo, hardware/disco correctos, uptime desde `last_boot_at`,
   pendientes ≠ instaladas, offline no figura como actualizado, sin duplicados de tickets,
   401 sin credencial, alertas según regla, recuperación tras reinicio, revocación efectiva.

## Descarga del piloto

- El ZIP se sirve desde la propia app (incluido en el build desde `public/downloads/`):
  `<URL-APP>/downloads/endpoint-agent-v1.0.0.zip` (+ `.sha256` para verificar integridad).
- **Instalador de un clic**: `<URL-APP>/downloads/Instalar-Agente-Endpoints.cmd` (doble clic,
  auto-eleva, pide el token, descarga el ZIP, verifica SHA-256, instala y envía el primer reporte).
  Fuente PowerShell: `Instalar-Agente-Endpoints.ps1` (acepta `-EnrollToken`, `-ItsmUrl`, `-AppBase`).
  También hay botón de descarga en ITSM → Endpoints (dashboard) con el comando de instalación de una línea.
- Instalación por equipo (PowerShell como administrador):
  ```powershell
  Invoke-WebRequest -Uri "<URL-APP>/downloads/endpoint-agent-v1.0.0.zip" -OutFile "$env:TEMP\endpoint-agent.zip"
  Expand-Archive -Path "$env:TEMP\endpoint-agent.zip" -DestinationPath "$env:TEMP\epagent" -Force
  cd "$env:TEMP\epagent\endpoint-agent"
  .\Install.ps1 -ItsmUrl "https://oveqaxavcsskanbsrrzx.supabase.co" -EnrollToken "<TOKEN-DE-UN-USO>"
  .\Diagnose.ps1
  ```
  Un token de enrolamiento por equipo (Endpoints → Reglas, admin). La instalación en cada equipo
  requiere sesión de administrador en ese Windows (o despliegue vía GPO/SCCM/Intune/RMM); no puede
  hacerse remotamente desde aquí.

## Seguridad

Privilegios mínimos (agente SYSTEM local, secreto por dispositivo revocable), TLS 1.2+,
sin claves admin en frontend/paquete/logs, ACL del `agent-config.json` solo SYSTEM+Admins,
datos del agente tratados como no confiables hasta validación, auditoría en
`endpoint_rule_executions` + `audit_log`.
