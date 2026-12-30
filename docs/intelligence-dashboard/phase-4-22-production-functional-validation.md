# Fase 4.22 — Validación funcional en producción del Intelligence Dashboard y copiloto

**Proyecto:** Komanda ITSM — Intelligence Dashboard

**Rama local:** `feature/komanda-intelligence-dashboard`

**Worktree:** `/home/elitetechmx/.t3/worktrees/itsm-gestion-servicios-ti/komanda-intelligence-dashboard`

**Supabase producción:** `rpcivoqkuwwkyfmqprcz` (ITMS-Komanda, `us-west-2`, PostgreSQL `17.12`)

**Frontend producción verificado:** `https://itsm.komanda.mx`

**Fecha de validación:** 2026-12-30 (UTC)

**Dictamen final:** **NO-GO**

> **Alcance de la ejecución:** solo consultas de lectura, descargas públicas del frontend y pruebas locales sin modificar datos. No se activó IA, no se creó cron, no se invocó `process-customer-interaction`, no se procesaron jobs, no se modificó configuración ni datos, no se desplegó nada y no se realizaron operaciones Git.

---

## 1. Resumen ejecutivo

El **backend y la base de datos de producción están correctos**: funciones `process-customer-interaction` v7 e `intelligence-copilot` v5 ACTIVE con `verify_jwt=true`, migración de versionado aplicada (`1.2 / 1.1 / 2.1`), IA `false`, cron de experiencia `0`, RLS y permisos correctamente definidos, y datos reales disponibles (7 análisis, 17 interacciones, 1 alerta).

Sin embargo, el **frontend que sirve producción (`https://itsm.komanda.mx`) no contiene el código del Intelligence Dashboard ni del copiloto**. Se descargaron y escanearon los **326 assets JavaScript** referenciados por el build de producción y **ninguno** contiene los componentes, servicios ni RPC del módulo. El chunk `Dashboard` de producción pesa **16,593 bytes** y no incluye el módulo; el build local del worktree pesa **63,627 bytes** y sí lo incluye.

Consecuencia: el módulo no es funcionalmente visible para usuarios de producción y no es posible ejecutar la validación E2E autenticada de UI/copilot contra producción. La validación autenticada de RPC/copilot también queda **BLOCKED** por no disponer de una sesión staff existente sin exponer credenciales (el rol read-only de consulta no tiene `EXECUTE` sobre las RPC de aplicación, por diseño).

---

## 2. Resultado por prueba

| # | Prueba | Resultado | Evidencia resumida |
|---|---|---|---|
| 1 | Rutas, componentes y dependencias del dashboard (código local) | **PASS** | `Dashboard.tsx` renderiza `IntelligenceDashboardHome`; ruta `/` protegida; `TicketDetail` integra `TicketSentimentTimeline`; componentes/hook/servicio/CE conectados; gating por rol |
| 2 | El frontend de producción sirve el módulo Intelligence Dashboard | **FAIL** | 326 assets JS de `https://itsm.komanda.mx` sin coincidencias de Intelligence/copilot/RPC CE; chunk Dashboard producción 16,593 B vs local 63,627 B |
| 3 | Ruta protegida y login en producción sin autenticación | **PASS** | `/` redirige a `/auth`; título `Gestión TI V3.51`; formulario de login presente; 0 errores de consola |
| 4 | Endpoint `intelligence-copilot` sin autenticación | **PASS** | POST/GET sin `Authorization` → HTTP 401 `UNAUTHORIZED_NO_AUTH_HEADER`; no ejecuta lógica de negocio |
| 5 | Métricas y estados de interfaz en producción autenticada | **BLOCKED** | Requiere sesión staff existente; además el build de producción no contiene el módulo (prueba #2 FAIL) |
| 6 | Definiciones, ACL y seguridad de RPC de experiencia | **PASS** | 5 RPC existen, `SECURITY INVOKER`, `search_path=pg_catalog, public`, `EXECUTE` solo `authenticated`/`service_role`; `anon=false` |
| 7 | Ejecución real de RPC como usuario autenticado en producción | **BLOCKED** | Rol de consulta CLI `supabase_read_only_user` sin `EXECUTE`; no se dispone de sesión staff sin exponer credenciales |
| 8 | RLS, aislamiento por organización y permisos (definiciones/ACL) | **PASS** | 5 tablas CE con RLS; políticas staff; vista `security_invoker=true`; arquitectura monoorganización sin tablas/columnas tenant; `anon` sin `SELECT` en tablas CE; UPDATE de alertas limitado a columnas de seguimiento |
| 9 | Prueba en vivo de matriz de roles/aislamiento | **BLOCKED** | Producción solo tiene 2 perfiles `owner`; no existen usuarios `admin`, `tecnico`, `auditor`, `read_only` ni portal para probar denegaciones en vivo |
| 10 | Copiloto con IA deshabilitada (lógica y contrato) | **PASS** | `ia_experiencia_habilitado=false`; rama determinista sin llamada a proveedor; `respondido_por_ia=false`; pruebas unitarias 110/110 PASS |
| 11 | Invocación real del copiloto con sesión staff en producción | **BLOCKED** | Requiere sesión autenticada; además el frontend de producción no contiene la UI del copiloto |
| 12 | Respuestas deterministas con datos reales | **PASS** | RPC/consultas directas sobre tablas reales: 7 análisis, 17 interacciones, cobertura cliente 4/8 (50%), agente 3/9 (33.3%), 1 alerta `communication_gap`; sin mocks/fixtures en la lógica CE |
| 13 | Estados vacíos, errores y ausencia de información | **PASS con observaciones** | Estados loading/empty/error+retry en Overview, RiskList, Alerts y Timeline; 2 brechas menores de error (ver §5) |
| 14 | Ausencia de métricas ficticias presentadas como reales | **PASS** | Sin datos demo/mock en componentes/servicios/función; nulos se muestran `—`/`No disponible`/estados vacíos; pruebas cubren valores ausentes/no numéricos |
| 15 | Pruebas unitarias focalizadas | **PASS** | 4 archivos, **110/110** pruebas PASS (copilot, service, experience, privacy/versioning) |
| 16 | Estado backend de producción (funciones/migración/config) | **PASS** | `process-customer-interaction` v7 ACTIVE, `intelligence-copilot` v5 ACTIVE, `verify_jwt=true`; migración `20261230120000` aplicada; versiones `1.2/1.1/2.1`; IA `false`; cron experiencia `0`; jobs `7 completed / 9 pending / 1 dead_letter`, `0 processing`, `0 locks`; 7 análisis; 1 alerta `new` |

---

## 3. Evidencias detalladas

### 3.1 Estado backend de producción (solo lectura)

- **Funciones:**
  - `process-customer-interaction`: v7, `ACTIVE`, `verify_jwt=true`, `ezbr_sha256=c651fea75eda602bec088c228a5b2c0f0725146a868552ce4915a3bb0176d06e`.
  - `intelligence-copilot`: v5, `ACTIVE`, `verify_jwt=true`, `ezbr_sha256=cbbc5f47dc5e84205ed1734842e8291c520d158ed6f24f591d5d94f513fd2791`.
- **Configuración:** `ia_experiencia_habilitado=false`; `prompt_version=1.2`, `schema_version=1.1`, `sanitizer_version=2.1`; migración `20261230120000` registrada (`migration_applied=1`).
- **Operación:** cron de experiencia `0`; 11 crons ajenos; `0 processing`, `0 locks`; jobs `7 completed / 9 pending / 1 dead_letter`; sin cambios durante la validación.
- **Datos CE:** 17 interacciones (8 cliente, 9 agente), 7 análisis, 1 alerta `new` (`communication_gap`, severidad `medium`, con evidencia), 5 tickets con interacciones.

### 3.2 Frontend producción — hallazgo crítico

- `GET https://itsm.komanda.mx/` → HTTP 200; HTML carga `/assets/index-X1oYlx2l.js` (221,133 bytes; SHA-256 `5b52002b2e3cc25a47a57d6f7642ba4f8445aa18d4243a29e61b3991b7dc6dd7`).
- Se descubrieron recursivamente y descargaron **326 assets JS** del sitio de producción.
- Búsqueda en todos los assets de términos del módulo: `Intelligence Dashboard`, `intelligence-copilot`, `customer_experience_overview`, `customer_sentiment_analyses`, `Copiloto`, `Inteligencia`, `Komanda Intelligence`, `Resumen determinista`, `ExperienceAlerts`, `IntelligenceDashboardHome` → **0 coincidencias**.
- Chunk de producción `assets/Dashboard-BJ0uLIK7.js`: **16,593 bytes**, SHA-256 `07c36b8b3b734564ea4f66754ea7fd4a0da4f44e8d54b71ca88d47e3584452c8`; no contiene `Intelligence Dashboard`, `customer_experience_overview`, `intelligence-copilot` ni `Copiloto de inteligencia`.
- Build local existente en `dist/` (Fase 4.21-A): `assets/Dashboard-CoDFRfZN.js` **63,627 bytes**, SHA-256 `4a17ad420c6ebc4fb87f6ca716b4cdf19932e3a76b1f0a39708cab373f9e2f58`; sí contiene `Intelligence Dashboard`, `customer_experience_overview`, `intelligence-copilot`, `Copiloto de inteligencia`, `Resumen determinista` y `Sentimiento undetermined`.
- **Conclusión:** el build servido en producción no incluye el módulo Intelligence Dashboard ni el copiloto. No se modificó ni desplegó el frontend.

### 3.3 Navegación y autenticación en producción (sin sesión)

- Playwright sobre `https://itsm.komanda.mx/`: tras cargar, URL final `https://itsm.komanda.mx/auth`, HTTP 200, título `Gestión TI V3.51`, formulario de login presente (`input[type=email]`), sin errores de consola registrados.
- `https://itsm.komanda.mx/auth`: HTTP 200, mismo título, formulario de login presente.
- `POST`/`GET https://rpcivoqkuwwkyfmqprcz.supabase.co/functions/v1/intelligence-copilot` sin `Authorization` → HTTP 401 `UNAUTHORIZED_NO_AUTH_HEADER`.

### 3.4 RLS, permisos y aislamiento por organización

- **Modelo:** arquitectura monoorganización; no existen tablas `organizations`/tenant ni columnas `organization_id`/`tenant`/`org_id` en esquemas de aplicación (solo metadato `platform_identity.nombre_organizacion`). El aislamiento se define entre personal de soporte y clientes del portal / roles no staff.
- **Tablas CE con RLS activo (5/5):**
  - `customer_interactions`: política `ci_select_staff` (`SELECT`, `authenticated`, `portal_is_support_staff()`).
  - `customer_sentiment_analyses`: `csa_select_staff` (`SELECT`, `authenticated`, `portal_is_support_staff()`).
  - `customer_experience_alerts`: `cea_select_staff` (`portal_is_support_staff()`) y `cea_update_staff` (`UPDATE`, `is_technician_or_admin()`).
  - `customer_experience_alert_events`: `ceae_select_staff` (`portal_is_support_staff()`).
  - `customer_interaction_jobs`: `cij_select_staff` (`portal_is_support_staff()`).
- **Helpers de rol verificados en producción:**
  - `portal_is_support_staff()` → `admin`, `owner`, `tecnico`, `auditor`.
  - `is_technician_or_admin()` → `admin`, `owner`, `tecnico`.
- **Privilegios de tablas:** `anon` sin `SELECT` en las 5 tablas CE; `authenticated` solo `SELECT` (y `UPDATE` columnas de seguimiento en alertas: `status`, `assigned_to`, `acknowledged_by`, `acknowledged_at`, `resolved_at`); `UPDATE` denegado para `evidence`/`description`/etc.; escritura de análisis/jobs vía `service_role`.
- **Vista:** `v_customer_experience_interactions` con `security_invoker=true`; `anon` sin `SELECT`; `authenticated`/`service_role` con `SELECT`.
- **RPC de experiencia (5):** `customer_experience_overview`, `customer_experience_trends`, `customer_experience_risk_tickets`, `customer_experience_alerts_feed`, `customer_experience_ticket_timeline`: todas `SECURITY INVOKER` (`prosecdef=false`), `search_path=pg_catalog, public`, `EXECUTE` solo `authenticated`/`service_role` (`anon=false`).
- **RPC de versionado:** `customer_experience_processing_versions()` `SECURITY DEFINER`, `search_path=pg_catalog, public`, `EXECUTE` solo `service_role`; `authenticated=false`, `anon=false`.
- **Perfiles en producción:** 2 perfiles, ambos `owner`; no hay usuarios con otros roles para matriz en vivo.
- **Opciones de filtro:** `helpdesk_clients=0` (filtro Cliente vacío por ausencia de clientes), `branches=4`, `staff_profiles=2`; `module_settings.helpdesk.habilitado=true`.

### 3.5 Datos reales y métricas esperadas del dashboard

Consulta directa de solo lectura sobre `v_customer_experience_interactions` y tablas CE (sin ejecutar las RPC por restricción de privilegios del rol de consulta):

| Métrica | Valor real |
|---|---|
| Interacciones totales | 17 (cliente 8, agente 9) |
| Interacciones con análisis | 7 (cliente 4, agente 3) |
| Cobertura cliente | 4/8 = 50% |
| Cobertura agente | 3/9 = 33.3% |
| Sentimiento cliente | positivo 1, neutral 3 |
| Score promedio cliente | 58.3 |
| Frustración alta/crítica cliente | 0 |
| Sentimiento agente | neutral 2, undetermined 1 |
| Promedios agente | claridad 68.5, empatía 45, profesionalismo 76.5, orientación solución 55, próximos pasos 52.5 |
| `insufficient_evidence` | agente 1, cliente 0 |
| Alertas | 1 (`communication_gap`, `medium`, `new`, con evidencia) |
| Tickets con interacciones | 5 |
| Rango de interacciones | 2026-12-29 18:36 UTC a 2026-12-30 01:55 UTC (incluido en periodo por defecto de 30 días) |

Estos valores confirman que existen datos reales y que el dashboard, de estar desplegado el frontend, mostraría cobertura parcial y muestra pequeña (7 análisis), sin inventar métricas. El copiloto determinista con IA deshabilitada usa esas mismas RPC y advierte cobertura parcial/muestra pequeña según las pruebas unitarias y el código revisado.

### 3.6 Copiloto con IA deshabilitada (lógica revisada y pruebas)

- `intelligence-copilot/index.ts`: si `configIA.habilitado` es falso, retorna `construirRespuestaCopilotoSinIA(...)` con `respondido_por_ia: false`; no llama a proveedores IA.
- `construirRespuestaCopilotoSinIA` solo resume campos numéricos de `overview`, `ticketsRiesgo`, `alertas` y `evidencia`; no inventa valores, no convierte nulos en ceros y expone limitaciones de cobertura/muestra; `undetermined` por agente se reporta como no disponible en lugar de asumir cero.
- `sanitizarRespuestaCopilotoIA` y `construirContextoCopiloto` aplican validación fail-closed para la ruta con IA (no ejecutada en producción).
- Pruebas unitarias: `tests/intelligenceCopilot.test.ts`, `tests/customerExperienceService.test.ts`, `tests/customerExperience.test.ts`, `tests/customerExperiencePrivacyVersioning.test.ts` → **110/110 PASS**.

### 3.7 Estados de interfaz y ausencia de datos ficticios

- Revisión estática de componentes: `CustomerExperienceOverview`, `CustomerRiskList`, `ExperienceAlerts` y `TicketSentimentTimeline` implementan `loading`, `error` con botón `Reintentar` y estados vacíos explícitos; `SentimentDistribution`, `CommunicationQuality` y `SentimentTrendChart` manejan `analyzed=0`/sin serie con mensajes de ausencia de datos; `IntelligenceCopilot` muestra `error`, badge `Resumen determinista · IA deshabilitada` cuando `respondido_por_ia=false`, y `No disponible` ante contadores nulos.
- Búsqueda de `mock|fixture|demo|ficticio|hardcoded|sample data|lorem` en componentes/servicios/lógica CE: sin datos de prueba ni métricas simuladas (solo placeholders de inputs y textos de prompt).
- **Observaciones menores:**
  1. `customerExperienceService.fetchFilterOptions()` ejecuta 3 consultas y no verifica `error`: si fallan (RLS/red) devuelve listas vacías silenciosamente, sin estado de error de filtros.
  2. `IntelligenceDashboardHome` no pasa `trendsQuery.error` a `SentimentTrendChart`; ante fallo de tendencias, el gráfico muestra “Sin serie para graficar” en lugar de un error/reintento. Asimismo `SentimentDistribution` recibe ceros por defecto mientras `overview` falla (aunque la tarjeta de overview sí muestra el error).

---

## 4. Problemas encontrados

| ID | Severidad | Estado | Descripción |
|---|---|---|---|
| P1 | **Crítica** | **FAIL** | El frontend de producción (`itsm.komanda.mx`) no contiene el módulo Intelligence Dashboard ni el copiloto (0 coincidencias en 326 assets JS; chunk Dashboard de 16,593 B sin módulo vs 63,627 B con módulo en build local). El módulo no está disponible para usuarios en producción. |
| P2 | Alta | **BLOCKED** | No fue posible ejecutar validación autenticada en vivo de UI, RPC de aplicación ni `intelligence-copilot` en producción: no hay sesión staff existente utilizada y el rol de consulta read-only carece de `EXECUTE`; además P1 impide la UI. |
| P3 | Baja | Observación | `fetchFilterOptions()` ignora errores de red/RLS y devuelve filtros vacíos sin indicar error. |
| P4 | Baja | Observación | `SentimentTrendChart` no recibe el error de `trendsQuery` y muestra estado vacío ante fallo; `SentimentDistribution` muestra estado vacío durante error de overview (el error principal sí se muestra en la tarjeta de resumen). |
| P5 | Baja | Riesgo de cobertura | Producción solo tiene 2 perfiles `owner`; no existen usuarios `admin`, `tecnico`, `auditor`, `read_only` ni portal para probar en vivo el aislamiento por rol. La matriz se validó estáticamente en políticas/ACL. |
| P6 | Baja | Riesgo preexistente | Los helpers `portal_is_support_staff()` e `is_technician_or_admin()` son `SECURITY DEFINER` sin `SET search_path` visible en `pg_proc.proconfig`; usan referencias calificadas (`public.profiles`, `auth.uid()`), por lo que no se identificó bypass, pero conviene endurecerlos en una fase de seguridad separada. |

---

## 5. Riesgos pendientes

1. **Módulo no visible en producción:** hasta que se despliegue un build de frontend autorizado que incluya el Intelligence Dashboard y el copiloto, los usuarios de `itsm.komanda.mx` no pueden consumir el backend ya liberado (v7/v5 y versionado `1.2/1.1/2.1`).
2. **Cobertura parcial y cola pendiente:** IA permanece `false` y hay 9 jobs `pending` + 1 `dead_letter`; los análisis nuevos no se generarán automáticamente. El dashboard debe seguir mostrando cobertura parcial/sin análisis; no debe interpretarse como evaluación completa.
3. **Monoorganización:** el aislamiento es staff vs portal/no staff; los filtros de cliente/sucursal/agente no son límites de autorización. Cualquier requisito futuro multi-organización requeriría rediseño de RLS.
4. **Endurecimiento de helpers:** revisar `search_path` explícito en helpers `SECURITY DEFINER` preexistentes.
5. **Validación autenticada pendiente:** tras desplegar frontend (con autorización) se requiere repetir E2E autenticado con una sesión staff autorizada: carga de dashboard, RPC reales, filtros, estados vacíos/error, copiloto determinista con IA `false`, y matriz de roles/RLS.

---

## 6. Pruebas ejecutadas (resumen)

- Revisión estática de rutas/componentes/hooks/servicios/tipos del módulo y de la Edge Function `intelligence-copilot` + `_shared/customer-experience.ts`.
- Pruebas unitarias Vitest focalizadas: 4 archivos, 110/110 PASS.
- `supabase functions list --remote=rpcivoqkuwwkyfmqprcz --output-format json` (solo lectura): estado/versión/verify_jwt/hashes.
- `supabase db query --read-only --remote=rpcivoqkuwwkyfmqprcz` para: estado de configuración/migración/cron/jobs/alertas/análisis; catálogo de tablas/vistas/RLS/políticas/privilegios/RPC/helpers; consulta directa de `v_customer_experience_interactions` para métricas reales; ausencia de tablas/columnas tenant; distribución de perfiles.
- `curl` de solo lectura a `https://itsm.komanda.mx/` y assets públicos JS (326 archivos descubiertos recursivamente) para verificar presencia del módulo.
- Playwright sin autenticación sobre `https://itsm.komanda.mx/` y `/auth`: redirección a `/auth`, formulario presente, 0 errores de consola.
- `curl` sin credenciales al endpoint `intelligence-copilot`: HTTP 401 `UNAUTHORIZED_NO_AUTH_HEADER`.

---

## 7. Dictamen final

**NO-GO**

- **Backend/Supabase producción:** **APTO** — funciones v7/v5 ACTIVE con `verify_jwt=true`, migración aplicada, versiones `1.2/1.1/2.1`, IA `false`, cron `0`, RLS/ACL correctos y datos reales coherentes.
- **Frontend producción:** **FAIL crítico** — el build servido en `https://itsm.komanda.mx` no contiene el Intelligence Dashboard ni el copiloto; el módulo no es funcionalmente accesible en producción.
- **Validación autenticada en vivo:** **BLOCKED** — sin sesión staff autorizada y sin UI del módulo en producción.

No se corrigieron automáticamente los problemas encontrados. Para reevaluar a GO se requiere, con autorización expresa y fuera de esta fase: desplegar el frontend validado que incluye el módulo y repetir la validación funcional autenticada en producción (UI, RPC, copiloto determinista con IA `false`, errores/estados vacíos y matriz de roles/RLS).

---

## 8. Confirmación de restricciones

- No se modificó producción ni ningún dato de Supabase.
- No se activó IA ni se creó cron; no se procesaron jobs ni se invocó `process-customer-interaction`.
- No se modificaron SLA, prioridades, clasificación operativa, IMAP ni configuración de proveedores.
- No se desplegaron funciones, migraciones ni frontend/Vercel.
- No se realizaron operaciones Git (stage, commit, push, merge).
- No se mostraron ni manipularon secretos, tokens, JWT ni claves; las pruebas de producción fueron de solo lectura y las no autenticadas no obtuvieron acceso.
- No se corrigió ningún problema encontrado.
