@echo off
REM Instalador de un clic del agente ITSM Endpoints.
REM 1. Doble clic (pide elevacion automaticamente).
REM 2. Pega el token de ITSM ^> Endpoints ^> Reglas ^> Generar token (uno por equipo).
REM 3. El script hace el resto: descarga, verifica SHA-256, instala y reporta.
setlocal
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Solicitando permisos de administrador...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process '%~f0' -Verb RunAs"
  exit /b
)
set /p TOKEN=Token de enrolamiento (ITSM ^> Endpoints ^> Reglas): 
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri 'https://sistemas.grupohorizonte.mx/downloads/Instalar-Agente-Endpoints.ps1' -OutFile \"$env:TEMP\Instalar-Agente-Endpoints.ps1\"; & \"$env:TEMP\Instalar-Agente-Endpoints.ps1\" -EnrollToken '%TOKEN%'"
echo.
pause
