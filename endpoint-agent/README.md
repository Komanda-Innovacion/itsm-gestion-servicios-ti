# Agente Endpoint ITSM v1.0.0 (PowerShell 5.1, solo lectura)

## Requisitos

- Windows 10 1809+ / Windows 11 / Windows Server 2016+ (PowerShell 5.1 incluido).
- Permiso de administrador local para instalar. Sin dominio requerido.
- Salida HTTPS (443) hacia `https://<proyecto>.supabase.co`.

## Instalación manual (equipos aislados)

1. En el ITSM: **Endpoints > Nuevo token** (requiere admin) → copiar token de un uso.
2. En el equipo, como administrador:
   `.\Install.ps1 -ItsmUrl https://oveqaxavcsskanbsrrzx.supabase.co -EnrollToken <token>`
3. Verificar: `.\Diagnose.ps1` y revisar que el equipo aparezca en **Endpoints > Inventario**.

## Despliegue centralizado (si hay herramienta administrativa)

- Copiar la carpeta `endpoint-agent/` vía GPO/SCCM/Intune/RMM y ejecutar `Install.ps1` con el token como variable.
- Un token por equipo (un solo uso, expira en 7 días). No reutilizar tokens.

## Operación

- Reporte cada 4 h (SYSTEM), scan de Windows Update 1×/día 03:00. Reintentos con backoff 5s/30s/2m/10m.
- Logs rotativos en `%ProgramData%\ITSMEndpointAgent\logs\agent.log` (sin secretos).
- Actualización del agente: publicar `endpoint_agent_releases`, distribuir nuevos scripts, el agente reporta `agent_version` y la regla `AGENT_OUTDATED` marca desactualizados.

## Revocación y baja

1. Desinstalar: `Uninstall.ps1` (admin).
2. En ITSM: ficha del endpoint → `agent_status = revoked` + revocar en `endpoint_secrets`. El agente deja de poder reportar (403).

## Limitaciones v1

- Solo lectura: no instala updates ni reinicia. `allowed_commands` vacío por diseño.
- La severidad/clasificación es la que reporta Windows Update; no se infiere criticidad por antigüedad.
- `serial`/`uuid` pueden faltar en VMs/clones → el endpoint queda en `needs_review` para conciliación manual.
