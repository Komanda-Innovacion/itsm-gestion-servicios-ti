# Puerta 1 — Confirmación de infraestructura staging (Fase 3.1)

**Proyecto:** Komanda Intelligence Dashboard
**Fase:** 3.1 — Puerta 1 (descubrimiento, identificación y documentación; sin creación ni modificación de recursos)
**Rama:** `feature/komanda-intelligence-dashboard`
**HEAD:** `d90f011cce382a563be679e0263f504368a2ea54`
**Fecha de verificación:** 2026-12-30 02:42 UTC (2026-12-29 19:42 MST)
**Producción Supabase (excluida de pruebas):** `rpcivoqkuwwkyfmqprcz`
**Worktree IMAP (no modificado):** rama `feat/imap-recepcion-produccion`, HEAD `e7dad3acc01483036b7ed3e579d2de7e91201a94`

> **Alcance de esta puerta:** solo lectura/descubrimiento. No se crearon ni modificaron proyectos, usuarios, secretos, Vault, DNS, Auth, Storage, Edge Functions, variables, crons ni recursos Vercel/Supabase. No se ejecutó SQL, no se consultaron tablas/datos de negocio, no se realizaron pruebas de base de datos ni llamadas a proveedores IA/correo. No se tocó producción ni el worktree IMAP.

---

## 1. Resumen ejecutivo

- **No se identificó ningún proyecto Supabase dedicado a staging** en las cuentas/organizaciones accesibles mediante la sesión CLI de Supabase disponible. La consulta de solo lectura `supabase projects list` devolvió únicamente dos proyectos: el proyecto de **producción** `rpcivoqkuwwkyfmqprcz` (`ITMS-Komanda`, `us-west-2`, `ACTIVE_HEALTHY`) y un proyecto **no relacionado/no acreditado como staging** `umnqmfyndtbyhugykqvx` (`slack-clon-db`, organización `Komanda`/`vercel_icfg_...`, `us-east-1`, `INACTIVE`). Ninguno de los dos es un proyecto staging confirmado del Intelligence Dashboard.
- **No se identificó proyecto Vercel de staging ni dominio frontend staging.** La CLI de Vercel no tiene sesión iniciada (`vercel whoami` → `Logged out`), no hay `.vercel` en el worktree de Intelligence Dashboard y la documentación/configuración local solo contiene placeholders/ejemplos sintéticos y referencias a producción (`itsm.komanda.mx` como ejemplo en `.env.example`/auditorías). Una Preview no se asume como staging sin configuración comprobada.
- **No hay evidencia verificable de responsables designados** para Supabase staging, Vercel staging, infraestructura, seguridad o aprobación de despliegues; la documentación usa roles genéricos y no nombres/equipos.
- **Riesgo local relevante (solo lectura):** el worktree IMAP tiene `supabase/.temp/linked-project.json` apuntando a producción `rpcivoqkuwwkyfmqprcz`; el worktree principal `/home/elitetechmx/Documents/Desarrollo/itsm-gestion-servicios-ti` tiene un vínculo a `oveqaxavcsskanbsrrzx` (`Inventario`, organización distinta/no listada en la sesión actual). El worktree de Intelligence Dashboard **no** tiene `linked-project.json`; la consulta desde él mostró `linked:false` para ambos proyectos. Esto refuerza la prohibición de ejecutar comandos CLI sin `--project-ref` explícito.
- **Clasificación de la puerta:** **BLOCKED**. La evidencia disponible no permite confirmar la existencia/identidad de infraestructura staging independiente ni demostrar su separación de producción. No se identificó producción como staging ni coincidencia de project-ref, pero faltan el proyecto staging confirmado (si existe, puede estar en una organización/cuenta no accesible a la sesión actual), la sesión/verificación de Vercel, dominios y responsables.

**Dictamen de Puerta 1:** **BLOCKED** — no se aprueba la puerta; no iniciar Puerta 2. **Staging no desplegado ni funcional.**

---

## 2. Fecha de verificación

- **UTC:** 2026-12-30 02:42 UTC
- **Hora local del entorno:** 2026-12-29 19:42 MST (UTC-7)
- **Ventana:** consultas de solo lectura realizadas el 2026-12-30 (UTC) en el worktree `komanda-intelligence-dashboard`.

---

## 3. Rama y HEAD

| Dato | Valor | Estado |
| --- | --- | --- |
| Rama | `feature/komanda-intelligence-dashboard` | VERIFICADO |
| HEAD | `d90f011cce382a563be679e0263f504368a2ea54` | VERIFICADO |
| Padre | `304dff12c8bdd43615f53929976678d714fbf5a9` | VERIFICADO |
| Archivos staged | 0 | VERIFICADO |
| `git diff --check` | exit 0 | VERIFICADO |
| Documento Fase 3.0 | `docs/intelligence-dashboard/staging-discovery-phase-3-0.md` existe; SHA-256 `ea2dd7fff5733e581f003426aa2a453430a0dc278083e52a4a51ec5c31316b1f` | VERIFICADO |
| Documento Fase 3.0.1 | `docs/intelligence-dashboard/staging-remediation-phase-3-0-1.md` existe | VERIFICADO |
| Matriz / variables / backup | `staging-infrastructure-matrix.md`, `staging-environment-variables.md`, `staging-backup-restore-plan.md` existen | VERIFICADO |
| Cambios locales esperados | Documentación de Fase 3.0/3.0.1 sin commit (8 modificados + 5 previos sin rastrear); sin cambios de código/SQL/scripts/config/pruebas | VERIFICADO |
| Worktree IMAP | `feat/imap-recepcion-produccion`, HEAD `e7dad3acc01483036b7ed3e579d2de7e91201a94`, 19 entradas de estado; intacto | VERIFICADO |

---

## 4. Fuentes consultadas

| Fuente | Tipo | Uso | Resultado |
| --- | --- | --- | --- |
| Documentación local (`docs/intelligence-dashboard/*`, `.env.example`, `AGENTS.md`, `vercel.json`, `supabase/config.toml`) | Local, solo lectura | Buscar refs/dominios/responsables staging | Solo placeholders, requisitos pendientes y referencias a producción como exclusión; sin ref/dominio staging real |
| Variables de entorno de la sesión (solo presencia) | Local | Detectar credenciales/config staging | `STAGING_PROJECT_REF`, `STAGING_SUPABASE_PROJECT_REF`, `STAGING_SUPABASE_URL`, `VITE_SUPABASE_URL`, `ALLOWED_ORIGIN`, `APP_ENV`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `SUPABASE_ACCESS_TOKEN` (y otras): **UNSET** |
| Archivos de configuración local (`~/.supabase`, `~/.config/supabase`, `~/.local/share/com.vercel.cli`, worktrees) | Local, presencia/estructura sin leer tokens | Comprobar sesiones y vínculos | CLI Supabase con sesión funcional para GET; Vercel sin sesión; sin `linked-project.json` en worktree Intelligence; vínculos en worktrees principal e IMAP (solo lectura) |
| Supabase CLI 3.6.0 — `supabase projects list --output json` | GET de solo lectura a API de administración | Identificar proyectos accesibles | Solo 2 proyectos: producción `rpcivoqkuwwkyfmqprcz` y `umnqmfyndtbyhugykqvx` (`slack-clon-db`, inactivo) |
| Supabase CLI — `supabase orgs list --output json` | GET de solo lectura a API de administración | Identificar organizaciones accesibles | 2 organizaciones: `Komanda-Innovacion's Org` (`gmwkqowfdgirergjkhgk`) y `Komanda` (`vercel_icfg_gjdYzePWhdyYYPD6s5hzJFTL`) |
| Vercel CLI 68.7.0 — `vercel whoami` | Lectura local/API | Comprobar sesión Vercel | `Logged out` (exit 1) |
| Comando de listado de proyectos Vercel | Lectura, sin sesión | Intentar identificar proyectos | No disponible: CLI sin credenciales; inició flujo de login por dispositivo y se detuvo por timeout sin autenticar ni completar operación |
| Configuración local Vercel | Presencia | Buscar `.vercel`/config | Sin `.vercel` en trabajo Intelligence; `~/.local/share/com.vercel.cli/config.json` presente pero `whoami` confirma sin sesión; no se leyó contenido sensible |
| Documentación de dominios/readiness | Local | Buscar dominio staging | Sin dominio staging real; solo placeholders y dominio productivo de ejemplo |

**No se utilizó** el worktree IMAP para ninguna operación de escritura ni configuración; no se modificó. No se consultaron tablas/negocio de producción ni de ningún proyecto. No se ejecutaron scripts auxiliares del repositorio.

---

## 5. Identificación Supabase

### 5.1 Proyectos visibles en la sesión CLI (solo lectura)

| Nombre | Project-ref | Organización | Región | Estado | URL/DB host público | Evidencia | Clasificación |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ITMS-Komanda` | `rpcivoqkuwwkyfmqprcz` | `gmwkqowfdgirergjkhgk` (`Komanda-Innovacion's Org`) | `us-west-2` | `ACTIVE_HEALTHY` | `https://rpcivoqkuwwkyfmqprcz.supabase.co` | `supabase projects list` GET, 2026-12-30 | **PRODUCCIÓN — EXCLUIDO** para staging; no usar |
| `slack-clon-db` | `umnqmfyndtbyhugykqvx` | `vercel_icfg_gjdYzePWhdyYYPD6s5hzJFTL` (`Komanda`) | `us-east-1` | `INACTIVE` | `db.umnqmfyndtbyhugykqvx.supabase.co` (host de BD reportado por CLI) | `supabase projects list` GET, 2026-12-30 | **NO VERIFICADO COMO STAGING / NO UTILIZABLE COMO STAGING** — nombre no relacionado, organización distinta de producción, estado inactivo, sin documentación/confirmación que lo vincule al proyecto; no se consultó ni se usó |

### 5.2 Evaluación de candidato staging

- **Proyecto staging dedicado identificado:** **NO DISPONIBLE / NO VERIFICADO**. No existe en las fuentes local/accesible un proyecto confirmado como staging del Komanda Intelligence Dashboard.
- **`slack-clon-db`:** se descarta como staging con la evidencia actual. No se considera staging por su nombre ni por existir en la cuenta; su nombre, organización (`Komanda` con id de integración Vercel), estado `INACTIVE` y ausencia de relación documentada con Komanda Intelligence no acreditan identidad ni aislamiento para staging. No se usó ni se consultó su base de datos/API.
- **Producción:** `rpcivoqkuwwkyfmqprcz` coincide exactamente con el ref de producción prohibido. **No se realizó ninguna prueba contra producción**; solo se obtuvo su metadata en la lista GET de proyectos.
- **Versión de motor observada:** ambos proyectos reportan PostgreSQL `17.12.0.002` (engine 17) en la metadata de la CLI. No se verificó esquema ni compatibilidad de migraciones (fuera de esta puerta y prohibido en producción).
- **Posibles proyectos fuera de la sesión:** la ausencia en `projects list` de un proyecto staging demuestra que no es visible/accesible con la sesión actual; **no prueba por sí sola la inexistencia global** de un proyecto en otra cuenta u organización no accesible. Clasificación: **NO VERIFICADO / PENDIENTE DE CONFIRMACIÓN**.
- **Vínculos locales observados (solo lectura, sin modificar):**
  - Worktree Intelligence (`komanda-intelligence-dashboard`): `supabase/.temp/linked-project.json` **AUSENTE**; `projects list` mostró `linked:false` para ambos proyectos; `supabase/config.toml` conserva `project_id = "tu-proyecto"`.
  - Worktree IMAP (`t3-ebf63ba5-669b82241fa51bd3`): `linked-project.json` **PRESENTE** con ref `rpcivoqkuwwkyfmqprcz` (`ITMS-Komanda`, producción). **Riesgo alto** si se ejecutan comandos CLI desde ese worktree sin `--project-ref`; no se modificó el archivo ni el worktree (sigue con 19 entradas de estado, HEAD `e7dad3a`).
  - Worktree principal (`/home/elitetechmx/Documents/Desarrollo/itsm-gestion-servicios-ti`): `linked-project.json` **PRESENTE** con ref `oveqaxavcsskanbsrrzx` (`Inventario`, organización `fevugtzzgeukzadnzbty`, no listada en la sesión CLI actual). Vínculo potencialmente obsoleto; no es staging; no se modificó.

### 5.3 Matriz de identificación requerida

| Atributo | Valor verificado / estado |
| --- | --- |
| Nombre staging | **NO DISPONIBLE** (ningún proyecto staging identificado) |
| Project-ref staging | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** (`STAGING_PROJECT_REF` no configurado) |
| Organización staging | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** (solo organizaciones de producción y del proyecto inactivo) |
| Región staging | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** |
| URL staging | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** |
| Estado staging | **NO VERIFICADO** |
| Responsable staging | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** |
| Entorno asignado | **NO VERIFICADO**; no hay confirmación de entorno staging para ningún proyecto |
| Fuente/método/fecha | CLI Supabase `projects list`/`orgs list` GET de solo lectura, 2026-12-30 UTC; documentación local y aislamiento local |

---

## 6. Identificación Vercel

| Dato | Resultado | Estado |
| --- | --- | --- |
| Sesión CLI Vercel | `vercel whoami` → `Logged out`; sin credenciales de sesión; listado de proyectos no completado | **NO DISPONIBLE / BLOQUEADO para verificación** |
| Proyecto Vercel staging | No identificado en fuentes locales ni CLI | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** |
| ID de proyecto | No disponible | **NO DISPONIBLE** |
| Equipo/organización Vercel | No disponible | **NO DISPONIBLE** |
| Dominio asignado / personalizado | No disponible (solo referencias productivas/ejemplos en docs) | **NO DISPONIBLE** |
| Configuración de entornos | No verificable sin sesión; `vercel.json` versionado corresponde a producción (CSP con host productivo) | **NO VERIFICADO** |
| Preview/staging | No se identificó preview ni entorno staging; no se asume una Preview como staging | **NO APLICA / NO VERIFICADO** |
| URL de frontend staging | No disponible | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** |
| Responsable Vercel | No documentado | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** |

**Nota:** la ejecución de un comando de listado de proyectos sin sesión intentó iniciar flujo de login por dispositivo y fue detenida por timeout; **no se completó autenticación ni se ejecutó operación alguna de escritura/deploy/link**. No se descargaron ni imprimieron secretos. No hay `.vercel` en el worktree Intelligence.

---

## 7. Dominios

| Dominio | Evidencia | Relación producción/staging | HTTPS | Documentado | Estado |
| --- | --- | --- | --- | --- | --- |
| `rpcivoqkuwwkyfmqprcz.supabase.co` | Config/docs/producción | **Producción — prohibido para staging** | Sí (URL pública) | Sí como prohibido | **VERIFICADO como producción; EXCLUIDO** |
| `itsm.komanda.mx` | `.env.example` (`PUBLIC_SITE_URL`/`APP_URL`), `staging-readiness-audit-phase-2-7.md` (ejemplo productivo) | Referencia productiva/ejemplo; no se asumió como staging ni se modificó DNS | No verificado en esta puerta (fuera de alcance) | Documentado como ejemplo productivo | **NO APLICA para staging / NO VERIFICADO como staging** |
| `STAGING_PROJECT_REF.supabase.co`, `staging-frontend.example.invalid`, `staging-demo.example.com`, `preview-staging.example.invalid` | Documentación/matriz/ejemplos sintéticos | Placeholders/ejemplos de documentación, no recursos reales | No aplica | Documentado como sintético | **NO APLICA** |
| Dominio frontend staging real | No hallado | — | — | No | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** |

- **No se modificó DNS, CSP, CORS ni Vercel.**
- No se asumió que un subdominio sea staging por su nombre; no hay dominio staging verificable.
- No se consultó información pública de dominios porque no existía candidato staging identificado; el único dominio productivo de ejemplo quedó excluido.

---

## 8. Organización y región

### 8.1 Organizaciones Supabase accesibles (solo lectura)

| Organización (nombre) | ID | Proyectos visibles | Región(es) vistas | Observación |
| --- | --- | --- | --- | --- |
| `Komanda-Innovacion's Org` | `gmwkqowfdgirergjkhgk` | `ITMS-Komanda` (`rpcivoqkuwwkyfmqprcz`) | `us-west-2` | Organización de producción; no usar para staging |
| `Komanda` | `vercel_icfg_gjdYzePWhdyYYPD6s5hzJFTL` | `slack-clon-db` (`umnqmfyndtbyhugykqvx`) | `us-east-1` | Organización con id de integración Vercel; proyecto inactivo/no acreditado como staging |

- **Organización staging:** **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN**. No existe una organización dedicada a staging identificada.
- **Región staging:** **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN**.
- **Nota:** la metadata de la CLI reporta PostgreSQL 17.12 en ambos proyectos; no se verificó compatibilidad del esquema ni migraciones en esta puerta.

---

## 9. Responsables

| Rol | Evidencia local/CLI | Estado |
| --- | --- | --- |
| Responsable proyecto Supabase staging | No hay persona/equipo designado en documentación ni fuentes accesibles; solo nombres de organizaciones | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** |
| Responsable proyecto Vercel staging | Sin proyecto Vercel identificado ni documentación de responsable | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** |
| Responsable de infraestructura | No hay designación nominal; documentos usan rol genérico «Responsable de infraestructura» | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** |
| Responsable de seguridad | No hay designación nominal en fuentes | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** |
| Responsable de aprobación de despliegues | No hay designación formal documentada; la autorización de esta puerta proviene del usuario solicitante sin nombre/rol documentado en el repositorio | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** |

No se inventaron nombres ni asignaciones. No se infirió responsabilidad a partir del autor de commits ni de correos de ejemplo del repositorio.

---

## 10. Comparación con producción

| Criterio | Producción | Candidato staging / resultado | Estado |
| --- | --- | --- | --- |
| Project-ref | `rpcivoqkuwwkyfmqprcz` | Ningún ref staging confirmado; `umnqmfyndtbyhugykqvx` no acreditado como staging | **NO VERIFICADO / PENDIENTE** |
| Nombre | `ITMS-Komanda` | `slack-clon-db` (no relacionado/inactivo) | **NO VERIFICADO** |
| Organización | `Komanda-Innovacion's Org` (`gmwkqowfdgirergjkhgk`) | Proyecto no acreditado en org `Komanda` (`vercel_icfg_...`); sin staging confirmado | **NO DISPONIBLE** |
| Región | `us-west-2` | `us-east-1` solo en proyecto no acreditado | **NO APLICA / NO VERIFICADO** |
| Estado | `ACTIVE_HEALTHY` | `INACTIVE` en proyecto no acreditado | **NO VERIFICADO** |
| URL backend staging | Producción `https://rpcivoqkuwwkyfmqprcz.supabase.co` | Sin URL staging | **NO DISPONIBLE** |
| Coincidencia ref con producción | — | No hay candidato staging con ref coincidente; **no se identificó producción como staging** | **VERIFICADO que producción no es staging** |
| Dominio frontend staging | Ejemplo productivo `itsm.komanda.mx` (no verificado aquí) | Sin dominio staging | **NO DISPONIBLE** |
| Enlaces locales CLI | Worktree IMAP enlazado a producción | Worktree Intelligence sin vínculo; worktree principal enlazado a `Inventario` | **VERIFICADO (solo lectura); riesgo operativo** |

**Conclusión:** producción permanece identificada y excluida; no se confundió producción con staging; tampoco existe aún evidencia de un staging independiente válido. La mera diferencia de ref de un proyecto no acreditado (`slack-clon-db`) no demuestra aislamiento ni identidad de staging.

---

## 11. Evidencias

- **Salida resumida de `supabase projects list --output json` (GET, solo lectura):**
  - `rpcivoqkuwwkyfmqprcz` — nombre `ITMS-Komanda`, org `gmwkqowfdgirergjkhgk`, región `us-west-2`, estado `ACTIVE_HEALTHY`, PostgreSQL `17.12.0.002`, `linked:false` al consultar desde el worktree Intelligence.
  - `umnqmfyndtbyhugykqvx` — nombre `slack-clon-db`, org `vercel_icfg_gjdYzePWhdyYYPD6s5hzJFTL`, región `us-east-1`, estado `INACTIVE`, PostgreSQL `17.12.0.002`, `linked:false` desde el worktree Intelligence.
- **Salida resumida de `supabase orgs list --output json` (GET, solo lectura):**
  - `gmwkqowfdgirergjkhgk` — `Komanda-Innovacion's Org`.
  - `vercel_icfg_gjdYzePWhdyYYPD6s5hzJFTL` — `Komanda`.
- **CLI Supabase:** `3.6.0`; sesión disponible para consultas GET de administración; token **no** fue leído ni impreso. `supabase projects list` desde el worktree Intelligence confirmó `linked:false` para ambos proyectos; no se ejecutó `supabase link`.
- **CLI Vercel:** `68.7.0`; `vercel whoami` → `Logged out`; sin sesión disponible; listado de proyectos no completado; no se ejecutó `vercel link`/deploy/env/dominios/alias.
- **Configuración local:** sin `.env` real; solo `.env.example`; sin `.vercel`; `supabase/config.toml` con `project_id = "tu-proyecto"`; `supabase/.temp` en worktree Intelligence solo contiene `cli-latest`; `linked-project.json` ausente en worktree Intelligence.
- **Vínculos locales (lectura):** IMAP `linked-project.json` → `rpcivo…` producción; principal → `oveqaxavcsskanbsrrzx` (`Inventario`, org `fevugtzzgeukzadnzbty`). No modificados.
- **Variables de entorno de sesión:** todas las de staging/Supabase/Vercel/`APP_ENV`/`ALLOWED_ORIGIN` ausentes (`UNSET`); comprobación solo de presencia, sin imprimir valores.
- **Documentación:** docs de Fase 3.0/3.0.1 consultados; sin ref/URL/dominio staging real; solo placeholders y requisitos PENDIENTE.
- **Verificación de no escritura:** el repositorio mantiene exactamente el conjunto de documentos de 3.0/3.0.1 (8 modificados, 5 sin rastrear previos) más este informe; 0 staged; `git diff --check` exit 0; worktree IMAP con 19 entradas de estado y HEAD `e7dad3a` sin cambios.

---

## 12. Información no disponible

1. Proyecto Supabase dedicado a staging (nombre, project-ref, organización, región, URL, estado). Posible existencia en cuenta/organización no accesible con la sesión CLI actual.
2. Confirmación de que `slack-clon-db` (`umnqmfyndtbyhugykqvx`) no es staging o, si lo fuera, autorización/evidencia de su propósito (actualmente no acreditado, inactivo y no utilizable como staging).
3. Sesión/credenciales de solo lectura de Vercel o confirmación de que no existe proyecto Vercel staging.
4. Proyecto Vercel staging: nombre, ID, equipo/organización, dominios, configuración de entornos y URL de frontend.
5. Dominio frontend staging real, certificado/HTTPS verificado y asociación a proyecto staging.
6. Responsables designados (Supabase, Vercel, infraestructura, seguridad, aprobación de despliegues).
7. Credenciales dedicadas de staging (por gestor seguro, no solicitadas en chat), `STAGING_PROJECT_REF`/`STAGING_SUPABASE_URL` y confirmación de independencia.
8. Configuración de staging en `supabase/config.toml`/entorno (hoy placeholder) y variables `VITE_*` staging.

---

## 13. Hallazgos

| ID | Hallazgo | Evidencia | Estado / severidad |
| --- | --- | --- | --- |
| G1-01 | No se identifica proyecto Supabase staging en la cuenta/organización accesible; solo producción y un proyecto inactivo no relacionado. | `supabase projects list`/`orgs list` GET 2026-12-30; docs sin staging confirmado. | **NO VERIFICADO / PENDIENTE DE CONFIRMACIÓN** — bloqueo de puerta (CRÍTICO para staging) |
| G1-02 | `slack-clon-db` (`umnqmfyndtbyhugykqvx`) no puede considerarse staging: nombre no relacionado, organización distinta (`vercel_icfg_...`), estado `INACTIVE`, sin documentación/responsable que lo acredite. | Salida `projects list`/`orgs list`. | **NO VERIFICADO / NO UTILIZABLE como staging** |
| G1-03 | Vercel CLI sin sesión (`Logged out`); no se pudo verificar proyecto/dominio staging; no hay `.vercel` ni dominio staging real en repo/docs. | `vercel whoami`; búsqueda local; `vercel.json` solo producción. | **NO DISPONIBLE / BLOQUEADO para verificación** |
| G1-04 | No hay responsables designados documentados para staging (Supabase, Vercel, infraestructura, seguridad, aprobación). | Documentación solo con roles genéricos; orgs sin responsable nominal. | **NO DISPONIBLE / PENDIENTE DE CONFIRMACIÓN** |
| G1-05 | Worktree IMAP tiene `linked-project.json` apuntando a producción `rpcivoqkuwwkyfmqprcz`; worktree principal apunta a `Inventario` (`oveqaxavcsskanbsrrzx`). | Lectura de refs en `supabase/.temp/linked-project.json`; CLI `linked:true` desde cwd IMAP y `linked:false` desde Intelligence. | **VERIFICADO (solo lectura) — RIESGO ALTO de operación accidental sobre producción/otro proyecto si se omite `--project-ref`; no modificado** |
| G1-06 | Worktree Intelligence sin vínculo local a producción y `project_id` placeholder; `supabase projects list` desde él marca `linked:false`. | `supabase/.temp` solo `cli-latest`; `config.toml` `tu-proyecto`; salida CLI. | **VERIFICADO — BUENA PRÁCTICA** (mantener sin `link` a producción) |
| G1-07 | No existe dominio frontend staging real; solo placeholders y ejemplo productivo `itsm.komanda.mx`. | Búsqueda en docs/`.env.example`/`vercel.json`. | **NO DISPONIBLE / NO APLICA para placeholders** |
| G1-08 | Proyectos accesibles reportan PostgreSQL 17.12; documentación previa asumía compatibilidad PG16 para validaciones locales. | Metadata `projects list`. | **VERIFICADO como dato de metadata; NO VERIFICADO compatibilidad de migraciones en staging (fuera de puerta)** |
| G1-09 | La ausencia de sesión Vercel/confirmación de responsables impide determinar si staging existe en otra cuenta/organización no accesible. | `projects list` limita a organizaciones accesibles; Vercel logged out; docs sin confirmación. | **BLOQUEADO / PENDIENTE DE CONFIRMACIÓN** |
| G1-10 | Documentación 3.0/3.0.1 y estado Git íntegros; sin cambios inesperados ni archivos staged. | `git status`, `git diff --check`, hash informe 3.0. | **VERIFICADO** |

---

## 14. Riesgos

| ID | Riesgo | Severidad | Mitigación / acción |
| --- | --- | --- | --- |
| RG1-01 | Confundir el proyecto inactivo `slack-clon-db` o producción con staging y ejecutar operaciones sobre el entorno equivocado. | **CRÍTICO** | No usar `umnqmfyndtbyhugykqvx` ni `rpcivo…`; exigir confirmación explícita de proyecto staging independiente antes de cualquier operación; guardas de Puerta 1/2. |
| RG1-02 | Ejecutar CLI Supabase desde el worktree IMAP (vinculado a producción) o principal (vinculado a Inventario) sin `--project-ref`, afectando producción u otro proyecto. | **ALTO** | Trabajar solo desde el worktree Intelligence (sin vínculo); usar siempre `--project-ref` staging explícito; no ejecutar comandos en worktree IMAP; no modificar vínculos ajenos. |
| RG1-03 | Asumir ausencia definitiva de staging cuando solo se consultó la sesión/organizaciones accesibles; o asumir existencia por Preview/nombre. | **ALTO** | Tratar como **BLOCKED/PENDIENTE DE CONFIRMACIÓN**; solicitar confirmación del responsable y acceso de solo lectura a Vercel/Supabase staging si existe en otra cuenta. |
| RG1-04 | Vercel sin sesión impide verificar proyecto/dominio staging; un comando de listado sin sesión puede iniciar flujo de login no deseado. | **MEDIO** | No ejecutar comandos Vercel interactivos; solicitar confirmación/gestor seguro o variable de solo lectura autorizada para Fase 3.1; no completar login sin autorización. |
| RG1-05 | Falta de responsables designados impide aprobar cambios o resolver incidentes de staging. | **ALTO** | El usuario debe designar responsables por rol antes de Puerta 2; documentar en registro de entorno. |
| RG1-06 | Posible incompatibilidad de migraciones con PostgreSQL 17.12 (proyectos visibles) frente a antecedente PG16; no verificada. | **MEDIO** | No asumir compatibilidad; validar en staging/Puerta 4 con autorización; no tocar producción. |
| RG1-07 | El proyecto staging podría existir en una organización no accesible por la sesión CLI actual o requerir creación autorizada. | **ALTO** | Usuario debe confirmar si existe (y en qué organización) o autorizar creación futura de proyecto staging independiente; no crear en esta fase. |

---

## 15. Criterios PASS/FAIL

| Criterio de aceptación Puerta 1 | Resultado | Evidencia |
| --- | --- | --- |
| 1. Proyecto Supabase dedicado a staging | **NO VERIFICADO / NO DISPONIBLE** | Solo producción y `slack-clon-db` inactivo/no acreditado en `projects list` GET |
| 2. Project-ref diferente del productivo | **PENDIENTE DE CONFIRMACIÓN** (no hay ref staging confirmado) | Sin `STAGING_PROJECT_REF`; `umnqmfyndtbyhugykqvx` distinto pero no acreditado como staging; no se usó |
| 3. Organización y región de staging identificadas | **NO DISPONIBLE** | Orgs accesibles solo producción y org del proyecto inactivo; sin región staging confirmada |
| 4. URL de staging identificada | **NO DISPONIBLE** | Sin URL staging en docs/config/CLI |
| 5. Proyecto Vercel staging identificado | **NO DISPONIBLE / BLOQUEADO** | Vercel CLI `Logged out`; sin `.vercel` ni docs de proyecto staging |
| 6. Dominio frontend staging identificado | **NO DISPONIBLE** | Solo placeholders y dominio productivo de ejemplo |
| 7. Responsables identificados | **NO DISPONIBLE** | Sin designación nominal en fuentes |
| 8. Evidencia suficiente para confirmar identidad de recursos | **NO VERIFICADO** | Evidencia solo de producción y proyecto inactivo no relacionado |

**Resultado:** no se cumple ninguno de los criterios PASS. No se identificó producción como staging ni coincidencia de project-ref (no se dispara FAIL por contaminación demostrada); faltan datos, permisos (Vercel) y confirmaciones (existencia/identidad staging y responsables) → **BLOCKED**.

---

## 16. Dictamen de Puerta 1

# **BLOCKED**

**Evidencia:** la consulta de solo lectura a Supabase CLI mostró únicamente el proyecto de producción `rpcivoqkuwwkyfmqprcz` (`ITMS-Komanda`, `us-west-2`, `ACTIVE_HEALTHY`) y un proyecto inactivo/no acreditado (`umnqmfyndtbyhugykqvx`, `slack-clon-db`, org Vercel integration, `us-east-1`, `INACTIVE`). No hay proyecto Supabase staging confirmado, no hay proyecto/dominio Vercel staging verificable (CLI sin sesión), no hay responsables designados y no hay URL/ref staging en documentación ni variables locales. La ausencia de evidencia en la sesión accesible no permite afirmar inexistencia global, y no se identificó producción como staging; por ello la puerta queda **BLOCKED** (faltan confirmaciones/permisos/datos), no aprobada.

No se declara staging desplegado ni funcional. No se crearon ni modificaron recursos.

---

## 17. Requisitos para Puerta 2

La Puerta 2 (credenciales y secretos de staging) **no puede iniciarse** hasta resolver los bloqueos de Puerta 1 y obtener autorización expresa:

1. **Confirmar/definir infraestructura staging Supabase:** si existe un proyecto staging independiente, aportar nombre, project-ref, organización, región, URL y responsable por canal seguro/confirmación del usuario (sin pegar credenciales en el chat); si no existe, autorizar explícitamente su creación en una fase específica (fuera de Puerta 1) y documentar la organización/región.
2. **Demostrar independencia de producción:** proyecto staging propio (no `rpcivoqkuwwkyfmqprcz` ni reutilización de producción; no asumir `slack-clon-db` como staging sin evidencia); idealmente organización/proyecto separado con acceso restringido.
3. **Verificar Vercel staging:** facilitar sesión/credenciales de solo lectura por gestor seguro o confirmación documentada del proyecto Vercel staging, equipo/organización, dominios y configuración de entornos; distinguir Preview de staging dedicado.
4. **Identificar dominio frontend staging** real con HTTPS y evidencia de asociación al proyecto staging; definir/validar separación de `itsm.komanda.mx`.
5. **Designar responsables:** proyecto Supabase staging, proyecto Vercel staging, infraestructura, seguridad y aprobador de despliegues (nombres/roles/contacto por canal seguro).
6. **Confirmar ausencia de vínculos peligrosos en el flujo de trabajo:** no ejecutar CLI en worktrees IMAP/principal con `linked-project` ajeno; mantener worktree Intelligence sin `supabase link` a producción; usar `--project-ref` explícito en todos los comandos.
7. **Preparar Puerta 2 solo tras PASS de Puerta 1:** credenciales dedicadas de staging (token CLI, contraseña BD, `anon`/publishable, `service_role`, usuarios sintéticos, IA de pruebas) por gestor seguro, sin solicitar/pedir valores en chat; y autorización explícita para iniciar Puerta 2.

**Estado final:** informe de Puerta 1 creado exclusivamente en `docs/intelligence-dashboard/staging-gate-1-infrastructure-validation.md`; HEAD `d90f011` sin cambios; 0 staged; sin cambios de código/SQL/scripts/configuración; sin operaciones remotas de escritura; producción `rpcivoqkuwwkyfmqprcz` intacta y no consultada para datos de negocio; worktree IMAP intacto (`feat/imap-recepcion-produccion`, `e7dad3a`, 19 entradas de estado). Puerta 1 detenida; esperar autorización expresa.
