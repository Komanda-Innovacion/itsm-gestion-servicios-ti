# Fase 4.23 — Preparación de liberación controlada del frontend

**Proyecto:** Komanda ITSM — Intelligence Dashboard

**Repositorio:** `Komanda-Innovacion/itsm-gestion-servicios-ti`

**Worktree:** `/home/elitetechmx/.t3/worktrees/itsm-gestion-servicios-ti/komanda-intelligence-dashboard`

**Rama local:** `feature/komanda-intelligence-dashboard`

**Documento:** diagnóstico y preparación exclusivamente; **no se ejecutó ninguna operación Git de escritura, despliegue ni cambio en producción**.

**Fecha:** 2026-12-30 (UTC)

**Dictamen final:** **GO para preparación de liberación (no autoriza despliegue)** — causa raíz identificada, build local verificado con el módulo completo y plan de integración/rollback documentado. La publicación real requiere autorización expresa posterior.

---

## 1. Resumen ejecutivo

- **Causa raíz:** la implementación del Intelligence Dashboard y del copiloto está en la rama `feature/komanda-intelligence-dashboard` (HEAD `df02d3a`), pero **no ha sido integrada a `main`**. Vercel Production Branch es `main`; el deployment de producción vigente (`dpl_5w31Hzwmx2THqfAcy16fxRzAUbL5`, alias `itsm.komanda.mx`) se construyó desde `main` en el commit `e7dad3acc01483036b7ed3e579d2de7e91201a94`, que no contiene ningún archivo de Intelligence Dashboard.
- Existe un deployment de **preview** de la rama feature (`dpl_5wLHdiNJUkgDu7X4X5ivp3hiAykC`, commit `df02d3a`), READY, pero **no es producción** (`target: null`, alias de preview distinto). No se asume equivalencia con producción.
- **Build local de producción:** `npm run build` → **PASS** (RC 0, 3.39 s). El bundle local contiene el módulo completo y el copiloto:
  - `dist/assets/Dashboard-CoDFRfZN.js`: **63,627 bytes**, SHA-256 `4a17ad420c6ebc4fb87f6ca716b4cdf19932e3a76b1f0a39708cab373f9e2f58`; contiene `Intelligence Dashboard`, `Copiloto de inteligencia`, `intelligence-copilot`, `customer_experience_overview`, `customer_experience_trends`, `customer_experience_risk_tickets`, `customer_experience_alerts_feed`, `Resumen determinista` y `Sentimiento undetermined`.
  - `dist/assets/TicketDetail-BSFw3T7y.js`: **50,456 bytes**, SHA-256 `f96e469b805e0371294a9d973023ef559c1897f6152fcd40df2c694ee0b2b256`; contiene `customer_experience_ticket_timeline`.
- **Producción actual:** `index-X1oYlx2l.js` (221,133 bytes) y `Dashboard-BJ0uLIK7.js` (16,593 bytes, SHA-256 `07c36b8b3b734564ea4f66754ea7fd4a0da4f44e8d54b71ca88d47e3584452c8`), sin cadenas ni RPC del módulo.
- **Cambios adicionales locales sin commitear:** `src/components/intelligence-dashboard/IntelligenceCopilot.tsx` (+56 líneas) y `src/types/customerExperience.ts` (+8 líneas) forman parte del build local validado; deben commitearse para reproducir exactamente el artefacto validado. Hay además cambios backend/docs/migraciones sin commitear y archivos no rastreados que deben gestionarse con cuidado antes de integrar.
- **Dependencias/configuración:** no se requieren cambios en `package.json`, `package-lock.json`, `vite.config.ts`, `vercel.json` ni `tsconfig*.json`; el módulo usa los dos variables existentes de Vercel (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`) mediante el cliente Supabase actual. No hay variables nuevas obligatorias.

---

## 2. Causa raíz de la ausencia del módulo en producción

1. **Rama no integrada a `main`:** `main` (`e7dad3a`) y `feature/komanda-intelligence-dashboard` (`df02d3a`) comparten merge-base `cf36e3b4ec5966fdc24c9be2d235fa79def94812`.
   - `feature` está **8 commits adelante** del merge-base, incluyendo los commits de implementación del módulo (`47abc34`, `606f5e5`, `df02d3a`).
   - `main` tiene **6 commits posteriores** al merge-base (correos, SLA, contactos, tema del sistema, comentarios, etc.) y **no contiene ningún archivo** de `src/components/intelligence-dashboard/`, `src/services/customerExperienceService.ts`, `src/hooks/useCustomerExperience*`, etc. (`git ls-tree` sobre `main` = 0 archivos del módulo).
2. **Vercel publica desde `main`:** todos los deployments `target: production` listados usan `githubCommitRef: "main"`. El deployment con alias `itsm.komanda.mx` es `dpl_5w31Hzwmx2THqfAcy16fxRzAUbL5`, commit `e7dad3a` de `main`. La rama feature solo generó un deployment `target: null` (preview) desde `df02d3a`.
3. **No es un problema de build ni de exclusión de Vite/Vercel:** el build local desde el worktree genera `dist` con el módulo; no hay condiciones de exclusión en `vite.config.ts` ni en `vercel.json`; el frontend de producción simplemente fue construido desde el commit de `main` que no tiene el código.
4. **Factor adicional:** el build local validado incluye dos archivos frontend modificados sin commitear (`IntelligenceCopilot.tsx`, `types/customerExperience.ts`), por lo que ni siquiera el preview de `df02d3a` reproduce exactamente el build local actual.

---

## 3. Commit local que contiene la implementación y árbol actual

- **HEAD de trabajo:** `df02d3a437f76ecf11c41db881d736212f71d948` (`feat(intelligence): completar integración del dashboard y copiloto`), también en `origin/feature/komanda-intelligence-dashboard`.
- **Commits de feature desde el merge-base (8):**
  - `47abc34` feat(inteligencia): implementar dashboard híbrido y experiencia del cliente
  - `606f5e5` fix(inteligencia): corregir hallazgos de seguridad previos a producción
  - `3750195` fix(inteligencia): clasificar read_only por identidad y documentar validación
  - `5fab5e9` docs(inteligencia): preparar staging, runbook y propuesta de seudonimización
  - `c7ae3b4` feat(inteligencia): sanitizar contenido IA con política fail-closed
  - `304dff1` fix(inteligencia): reforzar sanitización, versionado y pruebas de privacidad
  - `d90f011` feat(intelligence): consolidate customer experience security and staging readiness
  - `df02d3a` feat(intelligence): completar integración del dashboard y copiloto
- **Cambios locales sin commitear (parte del build validado, no están en `df02d3a`):**
  - `M src/components/intelligence-dashboard/IntelligenceCopilot.tsx` (+56): tarjetas de conteos `Sentimiento undetermined` y `Evidencia insuficiente` con `No disponible` si el backend no envía el dato.
  - `M src/types/customerExperience.ts` (+8): tipos opcionales para los contadores anteriores.
- **Otros cambios locales/untracked relevantes para no arrastrar inconsistencias:**
  - Backend modificado sin commitear: `_shared/ai-proveedores.ts`, `_shared/ai-proveedores.test.ts`, `_shared/customer-experience.ts`, `_shared/sanitizacion-ia.ts`, `intelligence-copilot/index.ts`, `process-customer-interaction/index.ts`, pruebas CE y `tests/sql/.../README.md`.
  - Backend untracked: `supabase/functions/_shared/customer-interaction-processor.ts`.
  - Migraciones untracked: `20261229150000_create_ticket_sentiment.sql`, `20261229160000_endurecer_privilegios_public.sql`, `20261229170000_ajustar_siguiente_folio_tck_000020.sql`, `20261230050000_customer_experience_job_id_claim.sql`, `20261230120000_update_customer_experience_processing_versions.sql`.
  - **Duplicados no rastreados idénticos a `main`:** `supabase/migrations/20261229195602_agregar_tema_sistema_plataforma.sql` y `20261229195700_ticket_email_settings_asignacion.sql` (mismo contenido que en `main`; deben evitarse como commit duplicado/conflicto de archivo no rastreado antes de integrar).
  - Documentación de fases 4.14–4.22 y `docs/intelligence-dashboard/rollback-artifacts/` (untracked; no requeridos para el build frontend, útiles como evidencia; `tests/customerInteractionJobSelection.test.ts`, `tests/sql/customer-experience/escenarios_reclamo_job_id.sql` untracked).

---

## 4. Commit actualmente desplegado en producción y deployments Vercel

| Dato | Valor |
|---|---|
| Proyecto Vercel | `itsm-komanda` (`prj_qNXcrSira0QGruAicDIUQUBmkXw9`) |
| Deployment producción vigente | `dpl_5w31Hzwmx2THqfAcy16fxRzAUbL5` |
| Estado / target | `READY` / `production` |
| Commit producción | `e7dad3acc01483036b7ed3e579d2de7e91201a94` (`main`) |
| Mensaje | `feat(correos): agregar activación independiente del correo de asignación de tickets` |
| Creado / listo (UTC) | `2026-12-30T00:23:10Z` / `2026-12-30T00:25:55Z` |
| Alias | `itsm.komanda.mx`, `itsm-komanda.vercel.app`, `itsm-komanda-komanda10.vercel.app`, `itsm-komanda-git-main-komanda10.vercel.app` |
| Deployment preview feature | `dpl_5wLHdiNJUkgDu7X4X5ivp3hiAykC` |
| Commit preview | `df02d3a437f76ecf11c41db881d736212f71d948` (`feature/komanda-intelligence-dashboard`) |
| Preview creado / listo (UTC) | `2026-12-30T03:37:28Z` / `2026-12-30T03:38:59Z` |
| Preview target / alias | `target: null` / `itsm-komanda-git-feature-komanda-intelligence-fbbb0b-komanda10.vercel.app` (**no producción**) |

Producción verificada hoy: título `Gestión TI V3.51`; `index-X1oYlx2l.js` (221,133 B, SHA-256 `5b52002b2e3cc25a47a57d6f7642ba4f8445aa18d4243a29e61b3991b7dc6dd7`); `Dashboard-BJ0uLIK7.js` (16,593 B, SHA-256 `07c36b8b3b734564ea4f66754ea7fd4a0da4f44e8d54b71ca88d47e3584452c8`); sin cadenas del módulo.

---

## 5. Configuración Vercel encontrada

Obtenida mediante API Vercel (solo lectura) y archivos del repositorio; **no se modificó nada**. Los campos no expuestos explícitamente por la API se indican como derivados de la evidencia observable.

| Campo | Valor / evidencia |
|---|---|
| Framework Preset | `vite` (API Vercel) |
| Node Version | `26.x` (API Vercel; local `node v26.13.0`, `npm 11.20.0`, `vp v1.3.0`) |
| Production Branch | `main` — todos los deployments `target: production` tienen `githubCommitRef=main`; feature solo genera previews |
| Root Directory | Raíz del repositorio — `vercel.json`, `index.html`, `package.json` en raíz; los headers/rewrites de `vercel.json` raíz se aplican en producción; API no reporta override adicional |
| Build Command | `npm run build` (script `vp build`; preset Vite; sin override en `vercel.json`) |
| Output Directory | `dist` (salida de `vp build`; sin override en `vercel.json`) |
| Install Command | Default de Vercel con `package-lock.json`; `.npmrc` del repo define `legacy-peer-deps=true`; sin override en `vercel.json` |
| Dominios | `itsm.komanda.mx`, `itsm-komanda.vercel.app`, `itsm-komanda-komanda10.vercel.app`, `itsm-komanda-git-main-komanda10.vercel.app` |
| Protección | `passwordProtection` desactivada; `ssoProtection` activa en deployments no-dominio-custom (`all_except_custom_domains`) |
| Variables de entorno | `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`, ambos `encrypted`, targets `production` y `preview`; no se descifraron ni mostraron valores. No hay otras variables de proyecto listadas (0 ocultas en producción) |
| `vercel.json` | Rewrites SPA `/((?!api/|assets/).*)` → `/index.html`; headers CSP/seguridad; CSP `connect-src` incluye `https://rpcivoqkuwwkyfmqprcz.supabase.co`; sin `buildCommand`/`outputDirectory`/`installCommand` custom |
| Observación | No existe `vercel.json` ni override de build distinto entre `main` y `HEAD` (`git diff main..HEAD -- vercel.json` vacío) |

**Variables requeridas por el módulo:** `src/integrations/supabase/client.ts` usa únicamente `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` (ya configuradas en producción y preview). Los componentes/servicios/hooks del módulo no leen variables adicionales. No se requieren cambios de variables de entorno.

---

## 6. Resultado del build local

Comando ejecutado en el worktree (sin modificar archivos fuente; solo salida generada en `dist/`):

```bash
npm run build
```

- Inicio UTC: `2026-12-30T11:40:24Z`; fin UTC: `2026-12-30T11:40:28Z`; **RC=0**.
- Build Vite/Rolldown/PWA completado: `✓ built in 3.39s`; `push-sw.js` generado.
- Sin errores de compilación. Advertencias no bloqueantes: Browserslist desactualizado e `inlineDynamicImports option is deprecated` (Rolldown).
- Artefactos locales relevantes:
  - `dist/index.html`: 4,624 bytes, SHA-256 `3782b23ae5fc4d072e963105b0dd4161f6ea28d2470c150708a7a0cedd34c632`; referencia `/assets/index-BHOUF7Z4.js`.
  - `dist/assets/index-BHOUF7Z4.js`: 220,058 bytes, SHA-256 `5fc4cb2a28726e87391cf013f8c418d3bb65f00b3a8190a1b7f88cec759ee2fe`.
  - `dist/assets/Dashboard-CoDFRfZN.js`: 63,627 bytes, SHA-256 `4a17ad420c6ebc4fb87f6ca716b4cdf19932e3a76b1f0a39708cab373f9e2f58`.
  - `dist/assets/TicketDetail-BSFw3T7y.js`: 50,456 bytes, SHA-256 `f96e469b805e0371294a9d973023ef559c1897f6152fcd40df2c694ee0b2b256`.
  - Total de archivos JS en `dist`: **332**.
- `git status` posterior al build: sin cambios nuevos en fuentes; siguen modificados únicamente los dos archivos frontend preexistentes (`IntelligenceCopilot.tsx`, `types/customerExperience.ts`).

### Pruebas focalizadas

- `npx vitest run tests/intelligenceCopilot.test.ts tests/customerExperienceService.test.ts tests/customerExperience.test.ts tests/customerExperiencePrivacyVersioning.test.ts` → **4 archivos, 110/110 tests PASS, RC=0**.
- **Lint focalizado** (`npx vp lint` sobre 11 rutas/archivos del módulo y consumidores): **RC=0, 0 errores**, 6 advertencias preexistentes/estilísticas (p. ej. `no-explicit-any` en `types/auth.ts`, `Dashboard.tsx`, `TicketDetail.tsx`, `AuthContext.tsx`; `exhaustive-deps` en `Dashboard.tsx`).
- **TypeScript:**
  - `npx tsc -p tsconfig.app.json --noEmit` → RC=2 con **128 errores en el proyecto global**, **0 errores en los archivos involucrados en Intelligence Dashboard** (los errores están en `meetings`, `transferService`, `ticketMassService`, `supplierService`, `ticketCrudService`, `acuerdoService`, etc., fuera del alcance de esta fase).
  - No se modificó código para corregir esos errores preexistentes.

---

## 7. Evidencias de inclusión del módulo en el build local

| Activo local | Bytes | SHA-256 | Evidencia |
|---|---:|---|---|
| `dist/assets/Dashboard-CoDFRfZN.js` | 63,627 | `4a17ad420c6ebc4fb87f6ca716b4cdf19932e3a76b1f0a39708cab373f9e2f58` | Contiene `Intelligence Dashboard`, `Copiloto de inteligencia`, `intelligence-copilot`, `customer_experience_overview`, `customer_experience_trends`, `customer_experience_risk_tickets`, `customer_experience_alerts_feed`, `Resumen determinista`, `Sentimiento undetermined`, `IA de experiencia deshabilitada` |
| `dist/assets/TicketDetail-BSFw3T7y.js` | 50,456 | `f96e469b805e0371294a9d973023ef559c1897f6152fcd40df2c694ee0b2b256` | Contiene `customer_experience_ticket_timeline` (timeline de experiencia en ticket) |
| `dist/assets/index-BHOUF7Z4.js` | 220,058 | `5fc4cb2a28726e87391cf013f8c418d3bb65f00b3a8190a1b7f88cec759ee2fe` | Entrypoint local; referencia el chunk `Dashboard` en el grafo de chunks |

No se encontraron errores de compilación ni ausencia de imports del módulo. Todas las rutas ya están registradas en el código integrado del feature: `Dashboard.tsx` renderiza `<IntelligenceDashboardHome />` en `/` bajo `ProtectedRoute`; `TicketDetail.tsx` renderiza `<TicketSentimentTimeline>` en `/helpdesk/tickets/:id`; permisos `canViewIntelligence` en `AuthContext` para `admin/owner/tecnico/auditor`; el acceso a datos usa las RPC `customer_experience_*` y la Edge Function `intelligence-copilot` con `verify_jwt`; no requiere ruta nueva ni entrada en sidebar.

---

## 8. Diferencias entre frontend local y producción

| Aspecto | Producción (`itsm.komanda.mx`) | Build local validado |
|---|---|---|
| Deployment | `dpl_5w31Hzwmx2THqfAcy16fxRzAUbL5` (`READY`, production) | `dist/` generado por `npm run build` |
| Commit | `e7dad3a` (`main`) | `df02d3a` + cambios locales sin commitear (2 archivos frontend) |
| Título/versión | `Gestión TI V3.51` | `Gestión TI V3.47` (VERSION/worktree) |
| Entry JS | `index-X1oYlx2l.js` (221,133 B; SHA-256 `5b5200…`) | `index-BHOUF7Z4.js` (220,058 B; SHA-256 `5fc4cb…`) |
| Chunk Dashboard | `Dashboard-BJ0uLIK7.js` (16,593 B; SHA-256 `07c36b…`) | `Dashboard-CoDFRfZN.js` (63,627 B; SHA-256 `4a17ad…`) |
| Dashboard contiene módulo | **No** (0 coincidencias de Intelligence/copilot/RPC CE) | **Sí** (todas las cadenas/RPC verificadas) |
| Ticket timeline | No incluido en el build de producción actual | Incluido en `TicketDetail-BSFw3T7y.js` (`customer_experience_ticket_timeline`) |
| JS assets | 326 assets escaneados (Fase 4.22; sin coincidencias) | 332 archivos JS en `dist` |
| `vercel.json` / `vite.config.ts` / `package.json` | Iguales entre `main` y `HEAD` (sin diferencias) | Iguales; no hay cambios de configuración pendientes |

---

## 9. Archivos y cambios necesarios para publicar

### 9.1 Requeridos para que Vercel publique el módulo

1. **Integrar a `main` los commits de la rama feature que contienen la implementación frontend** (los 8 commits desde `cf36e3b`, en particular `47abc34`, `606f5e5`, `df02d3a`), lo que incorpora:
   - `src/components/intelligence-dashboard/` (11 archivos: `CommunicationFilters.tsx`, `CommunicationQuality.tsx`, `CustomerExperienceOverview.tsx`, `CustomerRiskList.tsx`, `ExperienceAlerts.tsx`, `IntelligenceCopilot.tsx`, `IntelligenceDashboardHome.tsx`, `InteractionEvidenceDialog.tsx`, `SentimentDistribution.tsx`, `SentimentTrendChart.tsx`, `TicketSentimentTimeline.tsx`).
   - `src/hooks/useCustomerExperienceAlerts.ts`, `useCustomerExperienceAnalytics.ts`, `useCustomerInteractionAnalysis.ts`.
   - `src/services/customerExperienceService.ts`, `src/services/customerInteractionService.ts`.
   - `src/types/customerExperience.ts`, `src/types/auth.ts`; `src/contexts/AuthContext.tsx` (`canViewIntelligence`); `src/pages/Dashboard.tsx`; `src/pages/helpdesk/TicketDetail.tsx`.
   - `src/components/settings/AiProvidersSettings.tsx`, `src/services/ai/configService.ts` (configuración de proveedores IA del feature; no requerido para renderizar el módulo, pero forma parte del diff de la rama).
   - Metadatos/versionado `VERSION`, `index.html`, `CHANGELOG.md`, `AppSidebar.tsx` (requieren resolución de conflicto, ver 9.3).
2. **Commitear los dos cambios frontend locales** para reproducir el build validado en Fase 4.23:
   - `src/components/intelligence-dashboard/IntelligenceCopilot.tsx` (+56 líneas: tarjetas `Sentimiento undetermined` y `Evidencia insuficiente`).
   - `src/types/customerExperience.ts` (+8 líneas: campos opcionales de contadores).
   - Con estos dos archivos el frontend nuevo muestra los contadores que envía el backend v5; sin ellos el módulo funciona pero la UI omite esos campos.
3. **No se requiere modificar** `package.json`, `package-lock.json`, `vite.config.ts`, `vercel.json`, `tsconfig*.json` ni variables de entorno de Vercel.
4. **Backend ya liberado:** las funciones `process-customer-interaction` v7 e `intelligence-copilot` v5 ya están en producción; no se requiere redeploy backend para publicar el frontend. El frontend consume los contratos actuales de RPC/Edge Function.

### 9.2 Cambios de backend/documentación no requeridos para el build Vercel, pero relevantes para consistencia del repositorio

El worktree contiene cambios validados que **no están commiteados** y que ya están reflejados en producción (funciones v7/v5, migraciones aplicadas). No son necesarios para compilar Vercel, pero si se integra la rama sin ellos, `main` quedaría desalineado de producción y un futuro deploy backend desde `main` podría regresar versiones:

- Modificados: `supabase/functions/_shared/{ai-proveedores.ts,ai-proveedores.test.ts,customer-experience.ts,sanitizacion-ia.ts}`, `supabase/functions/{intelligence-copilot/index.ts,process-customer-interaction/index.ts}`, `tests/customerExperience*.test.ts`, `tests/intelligenceCopilot.test.ts`, `tests/sanitizacionIA.test.ts`, `tests/sql/customer-experience/README.md`.
- Untracked nuevos: `supabase/functions/_shared/customer-interaction-processor.ts`; migraciones `20261229150000_create_ticket_sentiment.sql`, `20261229160000_endurecer_privilegios_public.sql`, `20261229170000_ajustar_siguiente_folio_tck_000020.sql`, `20261230050000_customer_experience_job_id_claim.sql`, `20261230120000_update_customer_experience_processing_versions.sql`; `tests/customerInteractionJobSelection.test.ts`; `tests/sql/customer-experience/escenarios_reclamo_job_id.sql`.
- Documentación/evidencia untracked: `docs/intelligence-dashboard/phase-4-14…` a `phase-4-22…` y `docs/intelligence-dashboard/rollback-artifacts/` (no afectan el build frontend; incluir solo con autorización).
- **Atención:** `supabase/migrations/20261229195602_agregar_tema_sistema_plataforma.sql` y `20261229195700_ticket_email_settings_asignacion.sql` ya existen en `main` y están presentes como archivos untracked **idénticos** en el worktree. Deben reconciliarse antes de la integración para evitar colisiones/duplicados (no commitearlos otra vez; verificar que el merge los tome de `main`).

### 9.3 Conflictos potenciales de integración

`git diff --name-only <merge-base>..main` (35 archivos) intersectado con `..HEAD` (80 archivos) da **4 archivos en conflicto potencial**:

| Archivo | Cambio en feature vs merge-base | Cambio en main vs merge-base | Resolución propuesta |
|---|---|---|---|
| `VERSION` | `3.45 → 3.47` | `3.45 → 3.51` | Conservar versión de `main` (`3.51`) o siguiente versión decidida por release; **no degradar** a 3.47 |
| `index.html` | título/versión a V3.47 | título/versión a V3.51 | Conservar bloque de `main` V3.51; no perder metadatos PWA/OG |
| `src/components/layout/AppSidebar.tsx` | versión `V3.45 → V3.47` | versión `V3.45 → V3.51` | Conservar `V3.51` de `main`; el feature no añade enlace de navegación del módulo allí |
| `CHANGELOG.md` | historial con bumps a 3.47 | historial con bumps hasta 3.51 y cambios nuevos | Mantener historial de `main` y anexar nota de Intelligence en `Unreleased`/versión nueva |

- No hay otros archivos modificados por ambas ramas; `Dashboard.tsx`, `AuthContext.tsx`, `TicketDetail.tsx`, `types/auth.ts`, hooks/servicios/componentes del módulo solo están en feature y no fueron tocados por `main`.
- **Riesgo semántico:** `main` modificó servicios de helpdesk y analítica (p. ej. `src/services/helpdeskAnalyticsService.ts`, `src/services/helpdeskSla.ts`, `HelpdeskQualityKPIs.tsx`) desde el merge-base; el módulo consume `calculateHelpdeskAnalytics` y `HelpdeskQualityKPIs`. Aunque no hay solapamiento de archivos, la integración debe validarse con build + pruebas + E2E para detectar incompatibilidades de firmas/comportamiento.
- **Integración sugerida:** crear una rama/PR de integración o actualizar feature con `main` mediante **merge** (no rebase destructivo ni force-push; la rama ya está publicada en origin). Resolver los 4 conflictos, reconciliar los 2 migrations untracked idénticos a main, commitear los dos archivos frontend pendientes (y, si se decide, los cambios backend/docs en commits separados), ejecutar validaciones y abrir PR a `main`. No ejecutar en esta fase.

---

## 10. Riesgos identificados

1. **Riesgo de versión/conflictos:** una resolución incorrecta de `VERSION`/`index.html`/`AppSidebar`/`CHANGELOG` podría degradar la versión de producción a V3.47 o perder cambios recientes de `main`.
2. **Desalineación de main con backend productivo:** `main` no contiene el código backend v7/v5, sanitizador 2.1, migraciones 4.21-C ni la documentación/rollback reciente; integrar solo el frontend no cambia Supabase, pero deja el repositorio sin la fuente exacta de lo que corre en producción. Conviene commitear y/o integrar esos cambios en commits separados con autorización.
3. **Archivos untracked duplicados de main:** los dos migrations `20261229195602…` y `20261229195700…` idénticos a `main` pueden provocar rechazo/confusión al cambiar de rama o mergear si no se reconcilian.
4. **Cambios locales sin commitear:** los dos archivos frontend validados no están en ningún commit; publicar solo `df02d3a` produciría un UI sin las tarjetas `undetermined`/`insufficient_evidence` y un artefacto distinto al validado.
5. **Preview no equivale a producción:** `dpl_5wLH…` es preview (`target:null`, alias distinto); no debe promoverse asumiendo que valida producción sin revisión/autorización específica.
6. **TypeScript global:** `tsc` reporta 128 errores preexistentes en módulos ajenos (0 en archivos involucrados); Vercel no ejecuta `tsc` en el build, pero si se añade verificación de tipos en CI podría bloquear. No se corrigieron.
7. **PWA/caché:** `vite-plugin-pwa` con `autoUpdate` y service worker `push-sw.js`; tras publicación/rollback puede haber clientes con caché previa; validar en sesión limpia/incógnito y recarga.
8. **SSO en previews:** los deployments preview están protegidos por SSO (`all_except_custom_domains`); las pruebas E2E de preview requieren sesión/credenciales autorizadas, no las de producción.
9. **Riesgos de integración funcional:** no hay conflictos de archivos fuera de los 4 metadatos, pero los cambios de main en helpdesk/SLA deben probarse con el módulo integrado (build, tests CE, E2E autenticado).
10. **No se modificó nada en esta fase:** cualquier commit/merge/deploy requiere autorización expresa posterior.

---

## 11. Plan de liberación propuesto (NO ejecutado)

### Fase 0 — Autorización y congelamiento
- Obtener autorización expresa para operaciones Git locales (commit/merge) y posterior publicación en Vercel.
- Confirmar ventana y responsables; no ejecutar despliegues de backend/Supabase ni cambios de IA/cron.

### Fase 1 — Preparar la rama de liberación
1. Confirmar worktree/rama `feature/komanda-intelligence-dashboard` y estado actual.
2. Commitear (con autorización) los 2 archivos frontend validados (`IntelligenceCopilot.tsx`, `types/customerExperience.ts`) en un commit atómico.
3. Decidir e incluir, en commits separados y autorizados, los cambios backend/migraciones/docs pendientes necesarios para alinear `main` con producción (al menos `customer-interaction-processor.ts`, sanitizador 2.1/customer-experience/ai-proveedores/functions y las 5 migraciones untracked nuevas; reconciliar los 2 duplicados idénticos a main sin duplicarlos).
4. Sincronizar `main` en la rama de trabajo mediante merge controlado (o crear rama de integración desde `main` y mergear feature); resolver los 4 conflictos conservando V3.51/CHANGELOG de `main`; verificar que no se cuelen archivos untracked duplicados.
5. No usar `rebase`/force-push sobre `feature` ya publicada; no tocar `main` hasta autorización.

### Fase 2 — Validación previa a main
1. `npm run build` → RC 0; verificar hashes/tamaños y que `dist/assets/Dashboard-*.js` contenga las cadenas/RPC del módulo y `TicketDetail` contenga `customer_experience_ticket_timeline`.
2. `npx vitest run tests/intelligenceCopilot.test.ts tests/customerExperienceService.test.ts tests/customerExperience.test.ts tests/customerExperiencePrivacyVersioning.test.ts` → 110/110 PASS.
3. `npx vp lint` focalizado → 0 errores; `npx tsc -p tsconfig.app.json --noEmit` → 0 errores en archivos del módulo (documentar errores globales preexistentes si persisten).
4. Revisar que el diff final a `main` solo contenga los archivos previstos y que no haya secretos (`git diff --check`, escaneo de patrones sin mostrar valores).
5. Verificar que las variables Vercel requeridas existen (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, sin descifrar) y que `vercel.json`/CSP contienen el dominio Supabase de producción.

### Fase 3 — Integración a main y despliegue Vercel
1. Abrir PR de la rama de liberación hacia `main` (revisión y aprobación humanas; sin auto-merge).
2. Merge autorizado a `main` (squash/merge commit según política del repo; conservar historial y evitar pérdida de commits de main).
3. Vercel Production Branch `main` dispara el deployment de producción; confirmar deployment `READY`, `target: production`, commit SHA exacto del merge, y que `itsm.komanda.mx` queda asignado a ese deployment.
4. No promover el preview existente como sustituto; no modificar variables ni configuración Vercel.

### Fase 4 — Validación posterior en producción (solo lectura / E2E autorizado)
1. Confirmar HTML de `itsm.komanda.mx` referencia el nuevo `index-*.js`; descargar `Dashboard-*.js` y verificar que contiene `Intelligence Dashboard`, `Copiloto de inteligencia`, `intelligence-copilot`, `customer_experience_*`; registrar tamaño/SHA-256.
2. Confirmar que la versión/título corresponde al release (p. ej. V3.52 o la definida) y que assets PWA/service worker se actualizaron.
3. E2E autenticado con sesión staff autorizada (sin exponer credenciales): carga del dashboard en `/`, widgets de resumen/distribución/tendencias/calidad/riesgo/alertas, filtros, estados vacíos/error y `TicketDetail` timeline; invocar copiloto con pregunta de prueba y confirmar `respondido_por_ia=false`, `Resumen determinista · IA deshabilitada`, cobertura/muestra reales y sin llamadas a proveedor IA.
4. Verificación de no regresión backend (solo lectura): `process-customer-interaction` v7 ACTIVE, `intelligence-copilot` v5 ACTIVE, `verify_jwt=true`, `knowledge_config` `1.2/1.1/2.1`, `ia_experiencia_habilitado=false`, cron experiencia `0`, jobs `7 completed / 9 pending / 1 dead_letter`, `0 processing`, `0 locks`; sin cambios en análisis históricos/alertas.
5. Registrar hashes, deployment id, commit, hora UTC y evidencias en nuevo informe; si algo falla, activar rollback frontend.

---

## 12. Plan de rollback del frontend

**Objetivo:** restaurar el frontend anterior sin tocar Supabase/backend.

1. **Punto de rollback identificado:** deployment de producción previo `dpl_5w31Hzwmx2THqfAcy16fxRzAUbL5` (commit `e7dad3a`, `main`), con alias `itsm.komanda.mx`, READY, y assets de referencia `index-X1oYlx2l.js` (SHA-256 `5b5200…`) / `Dashboard-BJ0uLIK7.js` (SHA-256 `07c36b…`).
2. **Procedimiento recomendado (instantáneo, autorizado):** en Vercel, ejecutar rollback/promoción del deployment de producción anterior (`dpl_5w31…`) con descripción del incidente (API/dashboard; herramienta MCP `request_rollback` o equivalga autorizado). No modificar variables ni configuración.
3. **Verificación:** confirmar que `itsm.komanda.mx` sirve el HTML anterior, que el entry JS es `index-X1oYlx2l.js`, que `Dashboard-BJ0uLIK7.js` tiene tamaño 16,593 B y SHA-256 `07c36b8b3b734564ea4f66754ea7fd4a0da4f44e8d54b71ca88d47e3584452c8`, y que no hay errores de carga; verificar backend intacto (v7/v5, versiones `1.2/1.1/2.1`, IA `false`, cron `0`).
4. **Alternativa Git:** revertir el commit de release en `main` y dejar que Vercel reconstruya producción; requiere autorización y es más lenta; no usar si el rollback instantáneo de Vercel resuelve.
5. **PWA/caché:** tras rollback, `vite-plugin-pwa`/service worker puede mantener assets en caché; validar en ventana limpia/incógnito y confirmar que el service worker actualizado no referencia assets del release fallido; documentar cualquier instrucción de recarga forzada.
6. **Sin cambios en Supabase:** no revertir funciones, migraciones, configuración, IA/cron ni datos; el backend ya está liberado y es compatible con ambos frontends mientras no se cambie configuración. No ejecutar restauración de backups.
7. **Registro:** documentar en el informe de incidente deployment restaurado, hora UTC, commit previo, evidencia de verificación y causa.

---

## 13. Dictamen final

**GO para preparación de liberación del frontend.**

Cumple criterios de aceptación:
- Causa raíz identificada con evidencia: módulo solo en `feature/komanda-intelligence-dashboard` (`df02d3a` + 2 archivos locales sin commitear), `main` no lo contiene y Vercel producción construye desde `main` (`e7dad3a`).
- Build local de producción **PASS** y contiene el módulo completo y el copiloto (evidencias de hashes/tamaños y cadenas/RPC en `dist`).
- Commit de producción actual y commit(s) de feature/árbol objetivo identificados; cambios necesarios, conflictos potenciales y archivos a integrar documentados.
- Plan de liberación y rollback documentados.

**Condiciones:** esta fase **no autoriza** commits, merge, push ni despliegue Vercel. Antes de liberar se requiere autorización expresa, resolver los archivos sin commitear y conflictos de versión, y ejecutar la validación posterior en producción con sesión staff autorizada. El backend de producción no debe modificarse.

---

## 14. Confirmación de restricciones

- No se realizaron `git add`, `git commit`, `git push`, `git merge`, `git rebase` ni cambios en `main`.
- No se desplegó a Vercel, no se promovieron deployments, no se modificaron variables de entorno.
- No se modificó Supabase, migraciones, Edge Functions, IA, cron, jobs, IMAP, SLA, prioridades ni clasificación operativa.
- No se modificaron archivos fuente durante el diagnóstico; solo se ejecutó `npm run build`, que regeneró `dist/` (salida generada).
- No se mostraron ni descifraron secretos, tokens, JWT ni credenciales; las variables Vercel se consultaron con `decrypt=false` y solo se registraron nombres.
- No se limpiaron directorios del repositorio ni se ejecutaron operaciones destructivas.
