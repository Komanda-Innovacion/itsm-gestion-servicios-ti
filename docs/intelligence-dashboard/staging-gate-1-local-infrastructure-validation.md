# Puerta 1 (revisión complementaria) — Identificación de staging local en servidor de desarrollo

**Proyecto:** Komanda Intelligence Dashboard
**Fase:** 3.1 — Puerta 1, revisión complementaria de infraestructura local
**Alcance:** investigación de solo lectura del servidor local de desarrollo; sin creación, modificación, inicio/detención de servicios, instalación de paquetes, SQL, despliegues ni operaciones remotas de escritura.
**Fecha y hora:** 2026-12-30 02:51 UTC (2026-12-29 19:51 MST al inicio; verificación completada dentro de la misma ventana)
**Rama:** `feature/komanda-intelligence-dashboard`
**HEAD:** `d90f011cce382a563be679e0263f504368a2ea54`
**IMAP (no modificado):** rama `feat/imap-recepcion-produccion`, HEAD `e7dad3acc01483036b7ed3e579d2de7e91201a94`
**Producción Supabase (no tocada):** `rpcivoqkuwwkyfmqprcz`

> **Regla de evidencia:** no se mostraron secretos, valores de `.env`, tokens, contraseñas, JWT ni contenido de backups. No se ejecutaron comandos de escritura, no se conectó a bases de datos, no se ejecutaron consultas SQL ni scripts auxiliares del repositorio, y no se modificó producción ni el worktree IMAP.

---

## 1. Fecha y hora

- **Inicio de verificación (UTC):** 2026-12-30 02:51 UTC (hora local 2026-12-29 19:51 MST, UTC-7).
- **Zona horaria del host:** MST (America/Mexico_City sin horario de verano en la fecha).
- **Disponibilidad del servidor:** activo; `uptime` 33 días 10 h 35 min; carga 0.29 / 0.48 / 0.58; Docker activo y 68 contenedores en ejecución al momento de la consulta.

---

## 2. Rama y HEAD

| Dato | Valor | Estado |
| --- | --- | --- |
| Rama | `feature/komanda-intelligence-dashboard` | VERIFICADO |
| HEAD | `d90f011cce382a563be679e0263f504368a2ea54` | VERIFICADO |
| Padre | `304dff12c8bdd43615f53929976678d714fbf5a9` | VERIFICADO |
| Archivos staged | 0 | VERIFICADO |
| `git diff --check` | exit 0 | VERIFICADO |
| Documentos previos Fases 3.0/3.0.1 y Puerta 1 cloud | Presentes sin cambios (8 docs modificados y 6 sin rastrear previos a este informe) | VERIFICADO |
| Worktree IMAP | `feat/imap-recepcion-produccion`, HEAD `e7dad3acc01483036b7ed3e579d2de7e91201a94`, 19 entradas de estado; intacto | VERIFICADO |

---

## 3. Identificación del servidor

| Atributo | Valor observado | Método |
| --- | --- | --- |
| Hostname | `elitetechmx` (`hostname -f` → `elitetechmx`; resuelve `127.0.1.1` en `/etc/hosts`) | `hostname`, `hostname -f`, `getent hosts` |
| Sistema operativo | Ubuntu 24.04.5 LTS (Noble Numbat) | `/etc/os-release` |
| Kernel | Linux `6.8.0-151-generic` x86_64 | `uname -a` |
| Arquitectura | `x86_64` | `uname -m` / `lscpu` |
| CPU | Intel Core i3-10100F @ 3.60 GHz; 8 hilos lógicos (4 núcleos, 2 hilos/núcleo, 1 socket) | `lscpu` |
| RAM | 46 GiB totales; 25 GiB usados; 21 GiB disponibles; 814 MiB compartidos; 18 GiB caché/buffers | `free -h` |
| Swap | 8.0 GiB totales; 8.0 GiB usados; 956 KiB libres (**presión de memoria/swap**) | `free -h` |
| Disco | `/` (ext4, `/dev/mapper/ubuntu--vg-ubuntu--lv`): 197 GiB totales, 182 GiB usados, **6.3 GiB disponibles (97 % usado)**; `/home` y `/var/lib/docker` en el mismo sistema de archivos | `df -hT` |
| Inodos | 13 107 200 totales, 3 604 656 usados (28 %) | `df -i` |
| IP privada LAN | `192.168.0.11/24` en `eno1` | `hostname -I`, `ip -4 addr` |
| IP Tailscale | `100.110.63.21/32` en `tailscale0` | `ip -4 addr` |
| Otras IP | `127.0.0.1` loopback y bridges Docker `172.17.0.1`, `172.18.0.1`, `172.19.0.1`–`172.29.0.1` | `ip -4 addr` |
| Ruta por defecto | `192.168.0.1` vía `eno1` | `ip route` |
| Disponibilidad | Activo; servidor encendido ~33 días; Docker `active`/`enabled`; stack Supabase local `Up 9 hours` | `uptime`, `systemctl is-active docker`, `docker ps` |

**Conclusión de servidor:** servidor de desarrollo activo, con capacidad de CPU/RAM base razonable para un staging pequeño, pero con **disco casi lleno (6.3 GiB libres, 97 % usado)** y swap prácticamente saturado, compitiendo con 68 contenedores de múltiples servicios. La viabilidad técnica existe, pero la capacidad de almacenamiento es una limitación importante para backups/restauración y crecimiento de staging.

---

## 4. Inventario de servicios

### 4.1 Docker

| Elemento | Valor |
| --- | --- |
| Docker Engine | versión `29.9.3` (build `5457199`), activo/enabled |
| Docker Compose | `v5.7.0` |
| Contenedores | **68 totales, 68 en ejecución, 0 detenidos, 0 pausados** |
| Imágenes | 64 imágenes locales (~34.64 GB; 0 B reclamables reportados) |
| Volúmenes | 30 volúmenes locales (~903.4 MB; 15 activos; ~408.1 MB reclamables) |
| Redes | 19 redes (bridge/overlay/host/local), incluida `supabase_network_komanda-local-validation` |
| Almacenamiento Docker | driver `overlay2`, `DockerRootDir=/var/lib/docker`, cgroup `systemd` |
| Proyectos Compose visibles | 18 proyectos en ejecución (adguard-home, autoclip, bazarr, big-bear-homelable, big-bear-immich, elitetechmx-n8n-amfxzl, jellyfin, jellyseerr, myspeed, nod-a6f05c02e7f9a654, opengym, prowlarr, qbittorrent, radarr, readarr, sonarr, successful_silasak, uptimekuma, además del stack Supabase CLI) |

**Servicios de otros proyectos presentes (no relacionados con staging CE):** EasyPanel/Traefik, n8n (2), Evolution API/WAHA, Home Assistant, Immich, Jellyfin, Sonarr/Radarr/Prowlarr/Readarr/Bazarr, qBittorrent, AdGuard, Uptime Kuma, OpenGym, Nod, lab-p02 (IMAP/PostgREST/Edge/Postgres de pruebas), `itsm-r4test` (PostgreSQL 16 de pruebas), entre otros. **No hay un contenedor frontend ITSM ni un contenedor staging dedicado** identificado.

### 4.2 Stack Supabase local activo (`komanda-local-validation`)

12 contenedores, todos en la red `supabase_network_komanda-local-validation` y con estado `Up 9 hours` (saludables donde aplica):

| Contenedor | Imagen | Puertos publicados (host → contenedor) | Estado |
| --- | --- | --- | --- |
| `supabase_db_komanda-local-validation` | `public.ecr.aws/supabase/postgres:17.12.0.006` | `0.0.0.0:54322->5432/tcp` (y `[::]`) | healthy |
| `supabase_kong_komanda-local-validation` | `ghcr.io/supabase/kong:2.8.1` | `0.0.0.0:54321->8000/tcp` (y `[::]`) | healthy |
| `supabase_studio_komanda-local-validation` | `public.ecr.aws/supabase/studio:2026.12.07-sha-9140cc7` | `0.0.0.0:54323->3000/tcp` (y `[::]`) | healthy |
| `supabase_inbucket_komanda-local-validation` | `ghcr.io/supabase/mailpit:v1.31.3` | `0.0.0.0:54324->8025/tcp` (y `[::]`) | healthy |
| `supabase_analytics_komanda-local-validation` | `ghcr.io/supabase/logflare:1.50.15` | `0.0.0.0:54327->4000/tcp` (y `[::]`) | healthy |
| `supabase_auth_komanda-local-validation` | `public.ecr.aws/supabase/gotrue:v2.199.0` | interno `9999/tcp` | healthy |
| `supabase_rest_komanda-local-validation` | `public.ecr.aws/supabase/postgrest:v16.7` | interno `3000/tcp` | Up |
| `supabase_storage_komanda-local-validation` | `ghcr.io/supabase/storage-api:v1.106.5` | interno `5000/tcp` | healthy |
| `supabase_realtime_komanda-local-validation` | `public.ecr.aws/supabase/realtime:v2.190.3` | interno `4000/tcp` | healthy |
| `supabase_edge_runtime_komanda-local-validation` | `public.ecr.aws/supabase/edge-runtime:v1.81.0` | interno | Up |
| `supabase_pg_meta_komanda-local-validation` | `public.ecr.aws/supabase/postgres-meta:v1.1.1` | interno `8080/tcp` | healthy |
| `supabase_vector_komanda-local-validation` | `public.ecr.aws/supabase/vector:0.58.0-alpine` | interno | healthy |

**Montajes/volúmenes relevantes:** `supabase_db_komanda-local-validation` → `/var/lib/postgresql/data` (volumen persistente, ~168.5 MB); `supabase_edge_runtime_komanda-local-validation` → bind de funciones en `/tmp/opencode/komanda-local-validation/supabase/functions`; `supabase_storage_komanda-local-validation` → volumen de storage activo (0 B reportado); `vector` monta `/var/run/docker.sock` (comportamiento estándar de Supabase CLI para logs; implica acceso al socket de Docker dentro de ese contenedor, a considerar en seguridad). El resto de contenedores Supabase no publica puertos al host.

### 4.3 Otros PostgreSQL/Redis/Edge/proxy en el host

- **PostgreSQL independientes en contenedores:** `labp02-pg` (`postgres:16-alpine`, red `labp02-net`, puerto interno 5432; sin publicación host), `itsm-r4test` (`postgres:16-alpine`, `0.0.0.0:55437->5432`, Up 6 days), `nod-...-postgres-1` (`postgres:17-alpine`, interno), `immich-postgres`, `elitetechmx_evolution-api-db` (`postgres:17`), `elitetechmx_quackback-db` (`pgvector/pgvector:pg17`). Ninguno es el staging de Intelligence Dashboard.
- **Redis:** `elitetechmx_evolution-api-redis`, `elitetechmx_quackback-redis`, `immich-redis` (todos internos, sin puerto host). No hay `redis-server` instalado en host.
- **PostgreSQL host:** cliente `psql 16.16` instalado; no hay servidor PostgreSQL host (`/usr/lib/postgresql/16` solo cliente/herramientas; `postgres`/`pg_ctl` no en PATH).
- **PostgREST independiente:** `labp02-pgrst` (`postgrest/postgrest:v12.2.3`, `127.0.0.1:13000->3000`), parte del laboratorio `labp02`, no de staging CE.
- **Edge Runtime:** `supabase_edge_runtime_komanda-local-validation` activo (imagen `edge-runtime:v1.81.0`); `labp02-edge` (`denoland/deno:latest`, `127.0.0.1:18000->8000`) del laboratorio labp02. No hay binario `deno` en host.
- **Frontend/Node:** Node y npm disponibles vía `mise` (`~/.local/share/mise/installs/node/lts/bin/node`); no hay proceso servidor Vite/ITSM de staging identificado en los puertos esperados (`5173`/`8080`/`4173`), aunque el puerto `3000`, `8000` u otros pertenecen a servicios ajenos (EasyPanel, Autoclip, etc.). No se identificó contenedor frontend ITSM.
- **Proxy:** `easypanel-traefik` (Traefik 3.6.7, `0.0.0.0:80/443`), `nod-...-https-1` (Caddy 2.11.7, `0.0.0.0:10443`), `cloudflare-tunnel`/`cloudflared` (túneles para opengym). Ninguno con ruta identificada para Supabase local ni para frontend ITSM staging.

### 4.4 Volúmenes Supabase remanentes (inactivos, sin contenedores activos)

Además de los volúmenes activos de `komanda-local-validation`, existen volúmenes de stacks Supabase anteriores/no activos: `supabase_db_komanda-bootstrap-validation` (~164 MB), `supabase_db_tu-proyecto` (~71.6 MB), `supabase_db_oveqaxavcsskanbsrrzx` (~80.7 MB), `supabase_edge_runtime_...` de varios proyectos (`deployed`, `deployed-conn`, `deployed-recv`, `oveqax...`, `tu-proyecto`, `unon...`, `woxpr...`, `komanda-bootstrap-validation`), entre otros. No tienen contenedores en ejecución y no constituyen staging confirmado; son residuos/validaciones previas.

---

## 5. Evidencia de Supabase/PostgreSQL

| Aspecto | Evidencia observada | Estado |
| --- | --- | --- |
| Supabase self-hosted/CLI local | Stack Supabase CLI local completo (`komanda-local-validation`) con 12 servicios activos: DB, Kong, Auth/GoTrue, PostgREST, Storage, Realtime, Edge Runtime, Studio, Mailpit/Inbucket, Analytics/Logflare, Vector, Postgres-Meta | **VERIFICADO (existe stack local activo)** |
| Proyecto/origen del stack | Directorio origen `/tmp/opencode/komanda-local-validation` (2.6 MB en repo temporal); `project_id = "komanda-local-validation"`; `src` es un symlink a `/home/elitetechmx/.t3/worktrees/itsm-gestion-servicios-ti/t3-ebf63ba5-669b82241fa51bd3/src` (worktree IMAP). `supabase/.temp` solo contiene `cli-latest` (sin `linked-project.json`). | **VERIFICADO — stack de validación local vinculado por symlink al worktree IMAP; NO es staging dedicado de Intelligence Dashboard** |
| Supabase CLI local | CLI 3.6.0 instalada; config del repo Intelligence `project_id = "tu-proyecto"` (placeholder); sin `supabase/.temp/linked-project.json` en worktree Intelligence | **VERIFICADO** |
| PostgreSQL del stack | `public.ecr.aws/supabase/postgres:17.12.0.006` (PostgreSQL 17.12), volumen persistente `supabase_db_komanda-local-validation` (~168.5 MB), puerto `54322` | **VERIFICADO** |
| Endpoint/API local | Kong Gateway en `http://0.0.0.0:54321` (HTTP); PostgREST interno `3000`; Auth interno `9999`; DB `54322`; Studio `54323`; Mailpit `54324`; Analytics `54327` | **VERIFICADO (puertos en escucha)** |
| Persistencia | Volumen Docker `supabase_db_komanda-local-validation` presente y activo; sin embargo, el directorio de configuración/funciones vive en `/tmp/opencode/...` (temporal) y no se verificó política de respaldo/restauración | **VERIFICADO volumen; persistencia de configuración/backups NO VERIFICADA** |
| Migraciones/funciones CE en el stack local | `supabase/migrations` del stack tiene 189 archivos y **ninguna migración `customer_experience*`**; `supabase/functions` tiene ~48 directorios y **no contiene** `process-customer-interaction` ni `intelligence-copilot` | **VERIFICADO — el stack activo no contiene el paquete Intelligence Dashboard** |
| Otros PostgreSQL | `itsm-r4test` (PG16, puerto 55437 expuesto 0.0.0.0), `labp02-pg` (PG16 interno), otros de proyectos ajenos | **VERIFICADO — no son Supabase completo ni staging CE; no usar** |
| Conexión a producción | No se conectó ni consultó producción; no hay `STAGING_*`/credenciales productivas en el entorno de la sesión (UNSET); stack local usa contenedores/volúmenes locales | **VERIFICADO (sin conexión de esta revisión)** |

**Precisión importante:** el servidor sí dispone de un **stack Supabase local completo y funcional** (no es solo PostgreSQL independiente), pero el stack actual es `komanda-local-validation`, creado para validación local, ubicado en `/tmp/opencode`, con `src` enlazado al worktree IMAP y **sin** las migraciones/funciones de Customer Experience Intelligence. No puede considerarse "staging dedicado" sin reconfiguración/creación de un stack propio desde el commit `d90f011` en una ruta persistente y separada.

---

## 6. Infraestructura frontend/backend

| Componente | Evidencia | Estado / reutilización |
| --- | --- | --- |
| Frontend (repo Intelligence) | Código React 18 + TypeScript + Vite+ en worktree `komanda-intelligence-dashboard`; Node/npm disponibles; no hay contenedor frontend ITSM ni proceso Vite de staging activo identificado | **PUEDE EJECUTARSE LOCALMENTE** en una fase autorizada (build/dev sobre Node); no hay despliegue staging actual |
| Proxy inverso para frontend staging | Existen Traefik (EasyPanel, 80/443) y Caddy (Nod, 10443) para otros servicios; no se encontró configuración/ruta ni dominio para ITSM staging | **NO DISPONIBLE para staging** (habría que definir ruta/dominio/HTTPS; no se modificó nada) |
| Backend Edge Functions | Runtime Edge local activo (`supabase_edge_runtime_komanda-local-validation`, v1.81.0) con bind a `/tmp/opencode/komanda-local-validation/supabase/functions`; pero faltan las funciones CE (`process-customer-interaction`, `intelligence-copilot`) | **INFRAESTRUCTURA DE RUNTIME PRESENTE; funciones CE AUSENTES** en el stack actual (se desplegarían/validarían en fases posteriores si se autoriza) |
| Base de datos/API local | PostgreSQL 17.12 local (`54322`), PostgREST local (Kong `54321`), Auth local (GoTrue), Storage local, Realtime local, Studio `54323`, Mailpit `54324`, Analytics `54327` | **DISPONIBLE en stack local**; no contiene CE ni staging dedicado |
| Correo local | `supabase_inbucket_komanda-local-validation` (Mailpit `54324`) permite sink local de correo para Auth/OTP si se configura sin SMTP externo | **REUTILIZABLE como sink aislado** en fase autorizada; actualmente no verificada configuración de Auth/OTP del stack |
| Servicios ajenos | Multiple contenedores de otros proyectos (n8n, Immich, Evolution, WAHA, etc.) y `itsm-r4test`/`labp02` comparten host/Docker | **NO reutilizables** para staging CE; compiten por CPU/RAM/disco |
| Ejecución backend | No hay backend de aplicación desplegado localmente para ITSM staging; el backend lógico serían Supabase local (PostgREST/Edge Runtime/Auth) y el frontend Vite | **Parcial**: infraestructura base existe; falta provisión dedicada de staging |
| Dominios/hostnames locales | `/etc/hosts` solo `localhost` y `elitetechmx`; no hay dominio staging local definido; documentación solo contiene placeholders `staging-*.example.invalid` | **NO DISPONIBLE** |
| Puertos/rutas expuestas | Supabase local en `0.0.0.0:54321, 54322, 54323, 54324, 54327` (IPv4 e IPv6); otros servicios del host en múltiples puertos `0.0.0.0`; proxies globales en 80/443/10443 | **EXPOSICIÓN DE RED A REVISAR** (ver secciones 7 y 9) |

---

## 7. Proxy y accesibilidad

- **Redes del host:** `eno1` LAN `192.168.0.11/24`; `tailscale0` `100.110.63.21/32`; múltiples bridges Docker.
- **Proxy existen pero no enrutan staging:** Traefik `easypanel-traefik` ocupa `0.0.0.0:80` y `0.0.0.0:443`; Caddy `nod-...-https-1` ocupa `0.0.0.0:10443`; `cloudflared`/`cloudflare-tunnel` activos para túneles de opengym. No se observaron labels/rutas de Traefik/Caddy ni hosts asociados a Supabase local o frontend ITSM staging.
- **Supabase local accesible por red:** los puertos `54321` (Kong/API), `54322` (PostgreSQL), `54323` (Studio), `54324` (Mailpit) y `54327` (Analytics) están enlazados a `0.0.0.0` y `[::]` (no solo `127.0.0.1`), por lo que son alcanzables desde LAN/Tailscale salvo que exista un firewall no verificable sin privilegios (`sudo -n ufw status` requirió contraseña; no se ejecutó con elevación). Es un riesgo de exposición si el host no está aislado por red.
- **Sin HTTPS local para Supabase/Kong:** Kong local escucha HTTP en `54321` (no se observó terminación TLS para el stack; puertos internos 8443-8444 listados por Docker no están publicados al host).
- **Sin dominio staging:** no hay resolución DNS interna (`/etc/hosts` limitado a localhost/elitetechmx) ni dominio asignado; la documentación contiene solo ejemplos sintéticos (`staging-frontend.example.invalid`, `staging-demo.example.com`). No se modificó DNS/CSP/CORS.
- **Acceso interno:** Tailscale y LAN disponibles para administración; para staging sería recomendable bind a loopback/Tailscale o proxy con TLS y autenticación, a definir en fase autorizada.
- **Edge Functions local:** el runtime no publica puerto al host; Kong lo expone vía API gateway `54321` según configuración estándar; no se hicieron llamadas HTTP remotas ni locales con credenciales.

---

## 8. Aislamiento respecto a producción

| Ámbito | Observación | Estado |
| --- | --- | --- |
| Producción Supabase (`rpcivoqkuwwkyfmqprcz`) | Producción es un proyecto Supabase Cloud independiente; el stack local usa contenedores/volúmenes/red local (`supabase_network_komanda-local-validation`). No hay variables/credenciales productivas en la sesión (UNSET) ni conexión desde esta revisión a producción. | **SEPARADO en lo verificado; sin conexión de staging a producción demostrada** |
| Producción ITSM | Producción ITSM es un despliegue externo (Vercel/Supabase Cloud); no hay contenedor/app ITSM productiva local identificada. Sin embargo, el host contiene backups cifrados de Komanda (`/home/elitetechmx/backups/komanda/production/...` y `/home/elitetechmx/.config/komanda-backups/{backup.env,backup.key}`) que **no deben usarse para staging**; no se leyó su contenido. | **SEPARADO en red; riesgo de confusión/importación de backups productivos en el mismo host** |
| Worktree IMAP | El stack local `komanda-local-validation` tiene `/tmp/opencode/komanda-local-validation/src` como symlink al `src` del worktree IMAP `t3-ebf63ba5...`; su carpeta `functions` es copia antigua sin CE. El worktree IMAP conserva `linked-project.json` de producción en su `supabase/.temp`. | **NO AISLADO respecto del worktree IMAP** si se reutiliza este stack tal cual; se requiere stack dedicado separado |
| Otros stacks/volúmenes locales | Existen volúmenes Supabase inactivos de validaciones previas (`komanda-bootstrap-validation`, `tu-proyecto`, `oveqax...`, `deployed`, etc.) y contenedores de otros proyectos; todos comparten Docker/host y disco. | **RIESGO de residuos/confusión**; no son staging CE |
| Correo | El stack local tiene Mailpit (`inbucket`, puerto 54324) como sink de correo local; no se verificó configuración de Auth/OTP ni envío; no hay integración de correo productivo configurada en el stack local observado. `/home/elitetechmx/.env.example` y backups no se usaron. | **Potencialmente aislable con Mailpit**; configuración de correo de staging **PENDIENTE** |
| Cron e integraciones | No hay evidencia de cron jobs ni integraciones de producción ejecutándose en el stack local; no se ejecutó SQL para verificar `cron.job`. El host tiene `cron.service` activo y muchos servicios ajenos (n8n, Evolution, etc.) que no son parte de staging. | **NO VERIFICADO dentro del stack** (requiere inspección autorizada en fase posterior; no se asumió ausencia) |
| Datos reales de clientes | No se consultaron datos ni se verificó contenido de la BD local; no se sabe si el volumen `komanda-local-validation` contiene solo fixtures o datos productivos. Existen backups productivos en el host; prohibido importarlos a staging. | **NO VERIFICADO / PENDIENTE DE CONFIRMACIÓN**; debe asumirse riesgo hasta demostrar datos sintéticos |
| Secretos/credenciales | `.config/komanda-backups/backup.env` y `backup.key` existen con permisos 0600 (no leídos); el stack Supabase local seguramente usa claves locales generadas, no verificadas. No hay credenciales productivas en variables de sesión. | **NO VERIFICADO** (no se leyeron secretos); gestión de secretos de staging pendiente |
| Acceso accidental a producción | Worktree IMAP tiene vínculo CLI a producción; worktree principal a `Inventario`; worktree Intelligence sin vínculo. Ejecutar CLI desde el worktree IMAP o principal sin `--project-ref` es riesgo alto. | **RIESGO ALTO operativo**; no se modificaron vínculos |

---

## 9. Seguridad

| Control | Situación observada | Estado / riesgo |
| --- | --- | --- |
| Gestión de secretos | Secretos locales del stack no fueron inspeccionados; existen `~/.config/komanda-backups/backup.env` y `backup.key` con permisos `0600` (no leídos). No hay secretos de staging dedicados definidos; `/tmp/opencode/komanda-local-validation` contiene configuración local en directorio temporal compartido con otros artefactos. | **NO VERIFICADO / PENDIENTE**; no asumir separación de secretos productivos |
| Autenticación / JWT | Stack local incluye GoTrue (`auth`) y Kong; no se probaron credenciales ni se inspeccionaron claves JWT. La app usa Supabase Auth; Auth staging (usuarios sintéticos, `site_url`/redirects, OTP/sink) no está configurado confirmadamente. | **INFRAESTRUCTURA PRESENTE; CONFIGURACIÓN NO VERIFICADA** |
| RLS | RLS y permisos están documentados en repo y validados localmente en fases previas, pero no se verificó en el stack actual (prohibido SQL/consultas de negocio en esta puerta). El stack local no tiene migraciones CE aplicadas. | **NO VERIFICADO en el stack local** |
| HTTPS | Kong/Supabase local escucha HTTP en `54321`; Studio/Mailpit/Analytics HTTP; no hay certificado/terminación TLS para staging local identificada. Proxies globales Traefik/Caddy tienen TLS para otros servicios, no para staging ITSM. | **NO DISPONIBLE para staging local** (requiere proxy/TLS o acceso privado controlado) |
| Acceso de red / exposición pública | Puertos Supabase `54321`, `54322`, `54323`, `54324`, `54327` en `0.0.0.0` y `[::]` (LAN `192.168.0.11` y potencialmente Tailscale); no se pudo verificar firewall (`sudo -n ufw status` pidió contraseña). Exposición pública a Internet no verificada; hay Cloudflare tunnels activos para otros servicios. | **RIESGO MEDIO/ALTO de exposición en red**; restringir bindings/firewall antes de staging |
| Backups existentes | Se encontraron `backups/komanda/local/daily/2026-12-29/backup.tar.gz.gpg` (~105 KB), `backups/komanda/production/daily/2026-12-29/backup.tar.gz.gpg` (~303 KB) con `.sha256`; `.config/komanda-backups` con `backup.env`/`backup.key`. No se verificó su alcance ni que respalden el stack Supabase local; parecen pequeños para una BD completa. No se probó restauración. | **NO CONFIRMADO para staging; restauración NO PROBADA** |
| Volumen/socket | El contenedor `vector` del stack monta `/var/run/docker.sock` (comportamiento de Supabase CLI); implica privilegio efectivo sobre Docker si se compromete. | **RIESGO DE SEGURIDAD a considerar en diseño de staging** |
| Aislamiento de contenedores | Contenedores Supabase comparten la red `supabase_network_komanda-local-validation`; están separados de otras redes Docker, pero comparten kernel/host/Docker daemon con 68 contenedores y muchos servicios ajenos. | **AISLAMIENTO PARCIAL** (red propia; host compartido) |

---

## 10. Recursos disponibles

| Recurso | Disponible | Evaluación |
| --- | --- | --- |
| CPU | 8 hilos Intel i3-10100F; carga baja (~0.29–0.58) | **SUFICIENTE** para staging de pruebas pequeño |
| RAM | 46 GiB total, ~25 GiB usados, ~21 GiB disponibles | **SUFICIENTE en RAM**, aunque swap 8 GiB al 100 % usado indica presión y riesgo de degradación |
| Disco | 197 GiB total, **6.3 GiB libres (97 % usado)** en el mismo FS de `/home` y `/var/lib/docker` | **LIMITADO / CRÍTICO para staging con backups**; requiere liberar espacio o ampliar volumen antes de Puerta 3 |
| Docker | Engine 29.9.3 + Compose 5.7.0 activos; 64 imágenes (~34.6 GB) ya descargadas, incluidas todas las imágenes Supabase locales | **SUFICIENTE** (sin instalar paquetes; imágenes presentes) |
| Stack Supabase | Stack local completo corriendo (`komanda-local-validation`) con 12 servicios; PG 17.12; volumen DB 168.5 MB | **REUTILIZABLE COMO BASE TECNOLÓGICA**, pero el stack actual no es staging dedicado (ver aislamiento y componentes) |
| Node/npm | Instalados vía `mise` | **SUFICIENTE** para build/dev frontend futuro |
| Denominación/dominios | Sin dominio staging local ni ruta TLS | **FALTANTE** |
| Backups/restauración | Existen backups cifrados de Komanda local/producción, pero no verificados para Supabase local; sin prueba de restauración | **NO CONFIRMADO / RESTAURACIÓN NO PROBADA** |

---

## 11. Componentes faltantes

1. **Stack staging dedicado e independiente:** no existe un stack Supabase staging propio de Intelligence Dashboard; el activo es `komanda-local-validation`, en `/tmp/opencode`, con `src` enlazado al worktree IMAP y sin CE.
2. **Migraciones CE en el stack local:** faltan `20261229180000_customer_experience_intelligence.sql` y `20261229210000_customer_experience_privacy_versioning.sql` (no presentes en `/tmp/opencode/komanda-local-validation/supabase/migrations`).
3. **Edge Functions CE en el stack local:** faltan `process-customer-interaction` e `intelligence-copilot` en `/tmp/opencode/komanda-local-validation/supabase/functions`.
4. **Configuración/credenciales dedicadas de staging:** secretos locales del stack no verificados ni separados formalmente; sin usuarios sintéticos verificados; sin `STAGING_PROJECT_REF`/`STAGING_SUPABASE_URL` en el flujo local.
5. **Dominio/HTTPS/proxy de staging:** sin dominio local definido ni ruta en Traefik/Caddy; Supabase local solo HTTP y puertos publicados en `0.0.0.0`.
6. **Backup y restauración del staging local:** sin respaldo verificado del stack local ni prueba de restauración; backups cifrados existentes son de alcance no confirmado (y uno es de producción, no debe usarse para staging).
7. **Capacidad de disco:** solo 6.3 GiB libres (97 % usado); hace falta liberar/ampliar almacenamiento antes de respaldos y pruebas.
8. **Responsables y registro de entorno:** sin responsable asignado documentado para staging local, seguridad, backups o aprobación; sin registro de entorno local (ruta definitiva, proyecto, responsables).
9. **Política de datos sintéticos y limpieza del stack local:** no verificada; no se sabe si la BD local tiene datos de prueba o datos reales; no se deben usar datos reales.
10. **Aislamiento de correo/IA/cron:** Mailpit local disponible, pero sin verificación de configuración de Auth/OTP ni de que no existan secretos/integraciones productivas o crons; IA deshabilitada por defecto en migración CE, aún no aplicada localmente.

---

## 12. Riesgos

| ID | Riesgo | Severidad | Evidencia | Acción requerida |
| --- | --- | --- | --- | --- |
| LP1-01 | Reutilizar `komanda-local-validation` como staging sin separarlo del worktree IMAP: su `src` es symlink al worktree IMAP y su carpeta de funciones/migraciones es una copia antigua sin CE. | **ALTO** | `readlink -f /tmp/opencode/komanda-local-validation/src` → worktree IMAP; funciones/migraciones CE ausentes. | Crear/provisionar en fase autorizada un stack staging dedicado desde commit `d90f011`, en ruta persistente, sin symlinks al worktree IMAP; no reutilizar el actual tal cual. |
| LP1-02 | Disco casi lleno (6.3 GiB libres, 97 % usado) en el mismo FS de `/home` y `/var/lib/docker`; backups/migraciones/volúmenes podrían agotar disco y afectar servicios del host. | **ALTO** | `df -hT / /home /var/lib/docker`. | Liberar espacio o ampliar volumen (fuera de esta fase) antes de Puerta 3; monitorear crecimiento; no ejecutar backups/restauración sin espacio verificado. |
| LP1-03 | Puertos Supabase local en `0.0.0.0`/`[::]` (54321–54324, 54327) y sin HTTPS; posible exposición a LAN/Tailscale/otros dispositivos; firewall no verificable sin privilegios. | **ALTO** | `docker ps`, `ss -tln`, `ip -4 addr`; `ufw` requirió contraseña. | Restringir bindings a loopback/Tailscale o firewall; añadir proxy TLS/dominio staging en fase autorizada; no exponer Studio/Mailpit/DB innecesariamente. |
| LP1-04 | Coexistencia en el host de backups cifrados de Komanda local y producción (`/home/elitetechmx/backups/komanda/{local,production}`) y `~/.config/komanda-backups/{backup.env,backup.key}`; riesgo de importar datos/secretos productivos a staging o confundir respaldos. | **ALTO** | Listado de nombres/tamaños; contenido no leído; permisos 0600 en config. | No usar backups productivos para staging; definir almacenamiento/gestor de secretos separado para staging; no leer/copiar `backup.env`/`backup.key` a staging. |
| LP1-05 | Stack de staging en `/tmp/opencode` (directorio temporal) y configuración/funciones fuera de ruta persistente; riesgo de pérdida tras reinicio/limpieza. | **MEDIO/ALTO** | Directorio indicado en montajes Docker y listado de `/tmp/opencode/komanda-local-validation`. | Definir ruta persistente fuera de `/tmp` para stack staging en provisión autorizada; respaldar configuración. |
| LP1-06 | Swap 8 GiB prácticamente saturado y 68 contenedores compitiendo en el host; riesgo de degradación de rendimiento/timeouts en staging. | **MEDIO** | `free -h` (swap 8.0Gi usado/956Ki libre); `uptime` load bajo; Docker 68 running. | Monitorear memoria/swap; no añadir cargas pesadas sin evaluación; considerar límites de recursos para staging. |
| LP1-07 | Ausencia de backup/restauración verificada del stack staging local; backups de Komanda existentes no confirmados como respaldo de Supabase y restauración no probada. | **ALTO** | Backups solo de alcance desconocido (~105 KB local, ~303 KB producción, cifrados); sin prueba de restauración; sin política específica de Supabase local. | Diseñar y probar backup/restauración del stack staging dedicado en Puerta 3 (con guardas anti-producción y doble confirmación); hasta entonces NO CONFIRMADO. |
| LP1-08 | Posible contenido no verificado en el volumen de BD local (`komanda-local-validation`): no se sabe si es solo sintético o contiene datos reales; no se ejecutaron consultas. | **ALTO** | No se realizó SQL; volumen activo ~168.5 MB; origen validation/IMAP. | Tratar como no verificado; no usar datos reales; en provisión autorizada usar stack limpio/fixtures sintéticos y verificar; no importar backups productivos. |
| LP1-09 | Vínculos CLI ajenos: worktree IMAP con `linked-project.json` a producción y principal a `Inventario`; ejecutar CLI allí sin `--project-ref` podría operar sobre producción/otro proyecto. | **ALTO** | Lectura de `linked-project.json` en worktrees IMAP/principal (Puerta 1 cloud) y worktree Intelligence sin vínculo. | No ejecutar CLI en worktrees IMAP/principal; usar solo worktree Intelligence y `--project-ref` explícito; no modificar vínculos en esta fase. |
| LP1-10 | Contenedor `supabase_vector` monta `/var/run/docker.sock`; compromiso del stack/local implicaría acceso al daemon Docker del host con múltiples servicios. | **MEDIO** | `docker inspect` de mounts del stack (solo lectura). | Evaluar en fase autorizada si se acepta el socket (comportamiento de Supabase CLI) o se restringe; limitar accesos a Docker del host. |
| LP1-11 | Sin responsables asignados ni registro de entorno local; sin dominio/URL staging definido. | **ALTO** | No hay documentación de responsables staging ni dominio local; solo placeholders. | Designar responsables y registrar ruta, stack, dominio/URL, política de secretos y datos antes de Puerta 2. |
| LP1-12 | Stack actual no contiene migraciones/funciones CE; intentar usarlo sin desplegarlas daría falso negativo o estado incorrecto. | **MEDIO** | `migrations` sin `customer_experience*`; `functions` sin CE. | Provisionar stack dedicado y aplicar/desplegar solo en Puertas 4–6 con autorización; no asumir estado CE del stack actual. |

---

## 13. Evidencias y comandos de solo lectura

Todos los comandos fueron de solo lectura/local; no se instalaron paquetes, no se iniciaron/detuvieron/reiniciaron contenedores, no se crearon recursos, no se modificó ningún archivo de servicio/configuración/`.env`/secretos, no se ejecutó SQL ni despliegue ni operación remota de escritura.

**Repositorio:**
- `git branch --show-current`, `git rev-parse HEAD`, `git rev-parse HEAD^`, `git status --short`, `git diff --cached --name-only`, `git diff --check`, `git ls-files --others --exclude-standard`.
- Observación de worktrees IMAP y principal solo para verificar estado/vínculos; no modificados.

**Servidor:**
- `hostname`, `hostname -f`, `hostname -I`, `/etc/os-release`, `uname -a`, `uptime`, `lscpu`, `free -h`, `df -hT / /home /var/lib/docker`, `df -i`.
- `ip -4 addr show`, `ip route`, `cat /etc/hosts`, `getent hosts elitetechmx`.
- `systemctl is-active docker`, `systemctl is-enabled docker`, `systemctl list-units ...` (servicios relevantes), `ss -tlnp`, `ss -ulnp`, `ss -tln`.
- `command -v` para `supabase`, `psql`, `postgres`, `pg_ctl`, `redis-server`, `nginx`, `caddy`, `traefik`, `node`, `npm`, `deno`, `docker`; `psql --version`.

**Docker / Supabase local (solo lectura):**
- `docker --version`, `docker compose version`, `docker info --format ...`.
- `docker ps -a --format ...`, `docker ps --filter "name=supabase_" ...`, `docker images --format ...`, `docker network ls`, `docker volume ls`, `docker compose ls -a`, `docker system df`, `docker system df -v`.
- `docker inspect --format ...` limitado a nombres, labels de proyecto, redes, puertos y montajes; **sin** `.Config.Env` ni secretos.
- Listado de `/tmp/opencode/komanda-local-validation` y su `supabase/` (nombres de archivos/funciones/migraciones), `readlink -f .../src`, extracción de solo `project_id` y claves no secretas de `config.toml`, presencia de `.temp`.
- `ls`/`find` de nombres, tamaños y fechas de `/home/elitetechmx/backups/komanda` y `~/.config/komanda-backups`; **sin leer contenido** de archivos `.gpg`, `.sha256`, `backup.env` ni `backup.key`.
- `ls -la ~/.supabase` / `~/.config/supabase` / `~/.local/share/com.vercel.cli` para presencia; sin leer tokens.

**Resultados clave:**
- 68 contenedores activos; 12 de ellos Supabase local `komanda-local-validation`.
- PostgreSQL local `17.12.0.006`; endpoint `54322`; Kong `54321`; Studio `54323`; Mailpit `54324`; Analytics `54327`; todos escuchando en `0.0.0.0`/`[::]`.
- Stack local sin migraciones/funciones CE; `src` symlink al worktree IMAP; config local en `/tmp/opencode/...`.
- Disco 6.3 GiB libres (97 % usado); swap 8 GiB casi saturado; RAM 21 GiB disponible.
- Backups cifrados de Komanda local/producción presentes (105 KB / 303 KB) pero alcance no confirmado; no leídos.
- Sin dominio staging local; proxies existentes para otros servicios; sin `.vercel`/`.env` local de staging.
- `git diff --check` exit 0; HEAD `d90f011`; 0 staged; worktree IMAP intacto (19 entradas de estado, HEAD `e7dad3a`).

**No realizado:** conexiones a PostgreSQL/Supabase, consultas SQL, llamadas a Auth/PostgREST/Storage/Edge, pruebas de login, lectura de `.env`/secretos/backups, cambios de configuración, instalación de paquetes, inicio/detención/reinicio de contenedores, despliegues, operaciones remotas de escritura.

---

## 14. Dictamen

# **BLOCKED**

**Fundamento:** el servidor local **sí cuenta con infraestructura técnica aprovechable** — Docker activo, stack Supabase local completo funcionando con PostgreSQL 17.12, Auth, PostgREST, Storage, Realtime, Edge Runtime, Studio, Mailpit, Analytics, Kong, además de Node/npm y CPU/RAM suficientes — y **no se demostró conexión ni recurso compartido con producción Supabase** en el stack local. Sin embargo, **no existe un staging dedicado de Intelligence Dashboard confirmado**: el único stack activo es `komanda-local-validation`, ubicado en `/tmp/opencode` (temporal), con `src` enlazado por symlink al worktree IMAP, sin migraciones ni Edge Functions CE, con puertos expuestos en `0.0.0.0` sin HTTPS, disco casi lleno (6.3 GiB libres, 97 % usado), swap saturado, sin backups/restauración verificados del stack local, sin responsables designados y sin dominio/URL staging definidos. Reutilizar ese stack tal cual contravendría el aislamiento respecto del worktree IMAP y no cumple los requisitos para PASS; no se identificó un recurso crítico compartido con producción que justifique FAIL. Se requiere confirmación/decisión y autorización para provisionar un stack staging local dedicado (o reconfigurar uno separado) y resolver los faltantes antes de poder declarar PASS.

No se declara staging desplegado ni funcional. No se creó ni modificó infraestructura.

### Qué infraestructura existe realmente

- Host Ubuntu 24.04.5, 8 hilos, 46 GiB RAM (21 disponibles), disco 197 GiB casi lleno (6.3 GiB libres), LAN `192.168.0.11`, Tailscale `100.110.63.21`.
- Docker 29.9.3 / Compose 5.7.0; 68 contenedores activos, 64 imágenes, 30 volúmenes.
- Stack Supabase local completo `komanda-local-validation` (12 contenedores, PG 17.12, Kong, Auth, PostgREST, Storage, Realtime, Edge Runtime, Studio, Mailpit, Analytics, Vector, Postgres-Meta), en red bridge propia, con volúmenes locales; puertos 54321–54324, 54327 en `0.0.0.0`.
- Node/npm disponibles; proxies Traefik/Caddy/Cloudflare para otros servicios; no hay frontend ITSM ni ruta staging configurada.
- Volúmenes residuales de validaciones Supabase anteriores; backups cifrados de Komanda local/producción en el host (alcance no confirmado).

### Qué puede reutilizarse

- **Plataforma base:** Docker/Compose, imágenes Supabase ya descargadas, hardware CPU/RAM, Node/npm, cliente Supabase CLI, Mailpit local como sink de correo aislado (si se configura).
- **Tecnología Supabase local:** el patrón de stack local es viable para staging **solo si se provisiona como un stack dedicado independiente** (nombres/volúmenes/red/ruta propios, sin symlink al worktree IMAP, desde el commit `d90f011`).
- No reutilizar tal cual `komanda-local-validation` (origen IMAP, `/tmp`, sin CE) ni `itsm-r4test`/`labp02` ni datos/backups productivos.

### Qué falta

- Stack staging dedicado y persistente (no en `/tmp`) creado o autorizado a partir de `d90f011`, sin vínculo al worktree IMAP ni a producción.
- Migraciones CE (`20261229180000`, `20261229210000`) y Edge Functions CE (`process-customer-interaction`, `intelligence-copilot`) en ese stack (se aplicarán/desplegarán en Puertas 4–6, no ahora).
- Capacidad de disco (liberar/ampliar; hoy 97 % usado), control de swap/memoria y límites de recursos.
- Bindings de red restringidos (loopback/Tailscale o firewall) y proxy/HTTPS/dominio staging.
- Backups y restauración del stack staging local verificados (no confundir con backups de producción existentes).
- Secretos dedicados de staging, Auth/OTP con Mailpit/sink, usuarios sintéticos y datos sintéticos verificados.
- Responsables designados y registro formal del entorno local.

### Qué riesgos deben resolverse

- **Alto:** reutilizar stack enlazado al worktree IMAP; disco casi lleno; puertos `0.0.0.0` sin HTTPS; coexistencia de backups/secretos productivos en el mismo host; ausencia de backup/restauración del staging local; datos locales no verificados; vínculos CLI ajenos en otros worktrees.
- **Medio:** `/tmp` efímero; swap saturado/presión de memoria; `vector` con socket Docker; sin responsables/dominio; stack actual sin CE.

### Qué se necesita para Puerta 2

1. Confirmación del usuario de que el staging será un **stack Supabase local dedicado** en este servidor (y si se autoriza provisionarlo/reconfigurarlo en fase posterior; en esta puerta no se crea nada) o indicación de si existe otro entorno local/ruta que deba inspeccionarse.
2. Definición de ruta persistente, nombres/red/volúmenes dedicados y separación estricta del worktree IMAP y de producción.
3. Resolución de capacidad de disco (liberación/ampliación) y política de memoria/swap.
4. Definición de dominio/URL staging local, proxy/TLS y restricción de puertos (loopback/Tailscale/firewall).
5. Responsables designados (infraestructura, staging/Supabase, seguridad, backups/aprobación).
6. Autorización para Puerta 2 con credenciales/secretos de staging entregados por gestor seguro (no en chat), y plan de backup/restauración que se ejecutará en Puerta 3.
7. Hasta entonces, **Backup no confirmado / Restauración no probada** para staging local y **Puerta 2 no iniciada**.

**Estado final:** único archivo nuevo `docs/intelligence-dashboard/staging-gate-1-local-infrastructure-validation.md`; HEAD `d90f011` sin cambios; 0 staged; sin cambios de código/SQL/scripts/configuración/pruebas; sin operaciones remotas de escritura; producción `rpcivoqkuwwkyfmqprcz` intacta; worktree IMAP intacto (`feat/imap-recepcion-produccion`, `e7dad3a`, 19 entradas de estado).
