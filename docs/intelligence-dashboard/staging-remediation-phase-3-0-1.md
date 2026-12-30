# Remediación documental y planificación de infraestructura staging — Fase 3.0.1

**Proyecto:** Komanda Intelligence Dashboard
**Rama:** `feature/komanda-intelligence-dashboard`
**HEAD / commit consolidado de referencia:** `d90f011cce382a563be679e0263f504368a2ea54` (`d90f011`)
**Informe Fase 3.0 base:** `docs/intelligence-dashboard/staging-discovery-phase-3-0.md` (SHA-256 `ea2dd7fff5733e581f003426aa2a453430a0dc278083e52a4a51ec5c31316b1f`, conservado sin modificar)
**Fecha:** 2026-12-30 (UTC)
**Carácter:** remediación exclusivamente documental/local. **No se ejecutaron operaciones remotas, no se desplegó, no se aplicaron migraciones, no se crearon usuarios/secretos, no se modificó producción ni el worktree IMAP, no se creó commit ni stage.**

**Dictamen:** **B. APTO CON OBSERVACIONES** — documentación preparada y consistente para preparar Fase 3.1; el entorno staging sigue **no confirmado y no desplegado**. No se declara staging funcional ni entorno listo para producción.

---

## 1. Resumen ejecutivo

- Se verificó el estado base: rama `feature/komanda-intelligence-dashboard`, HEAD `d90f011cce382a563be679e0263f504368a2ea54`, padre `304dff1`, único cambio previo `docs/intelligence-dashboard/staging-discovery-phase-3-0.md` sin rastrear con SHA-256 esperado; 0 staged; worktree IMAP intacto.
- Se actualizó la documentación de entrada de staging para reflejar que el paquete de Fases 2.4–2.8 está consolidado en `d90f011` (Fase 2.9), eliminando advertencias obsoletas de «cambios locales pendientes de commit» y aclarando que `304dff1` es solo el HEAD base histórico sin correcciones H-23/H-25.
- Se crearon tres documentos nuevos de planificación: matriz maestra de infraestructura (`staging-infrastructure-matrix.md`), plan de backup/restauración (`staging-backup-restore-plan.md`) y matriz de variables y secretos (`staging-environment-variables.md`).
- Se documentó la remediación de los 18 hallazgos H-30-01..H-30-18 de Fase 3.0 con estados honestos: solo lo estrictamente documental se marca como **RESUELTO DOCUMENTALMENTE**; los recursos remotos inexistentes/no confirmados permanecen **PENDIENTE DE INFRAESTRUCTURA / CONFIGURACIÓN / VALIDACIÓN REAL**.
- Se revisaron estáticamente scripts existentes y se documentaron guardrails y scripts peligrosos (sin modificarlos): destacan `scripts/imap-corte-activar.sh` (fija `PROJECT_REF` de producción), `scripts/imap-corte-activar.mjs` (URL de producción por defecto), `scripts/aplicar-pendientes-supabase.sh` (sin guarda anti-producción; aplica `db push` y despliega ~30 funciones), `scripts/activar-cron-imap.sql`, `scripts/setup-telegram-secrets.sh`, `scripts/setup_vapid_secrets.sh`, `scripts/setup-telegram-webhook.sh` y `scripts/exportar-esquema-inicial.sh`.
- Se actualizó el plan operativo de Fase 3.1 a 10 puertas de autorización (Puerta 1 Infraestructura → Puerta 10 Pruebas funcionales/seguridad/privacidad), cada una con precondiciones, actividades, evidencia, PASS/FAIL, riesgo y autorización requerida.
- **Estado explícito:** **BACKUP STAGING: NO CONFIRMADO. RESTAURACIÓN STAGING: NO PROBADA. STAGING: NO DESPLEGADO.** Ningún hallazgo dependiente de recursos remotos fue marcado como resuelto.

---

## 2. HEAD de referencia

| Dato | Valor |
| --- | --- |
| Rama | `feature/komanda-intelligence-dashboard` |
| HEAD | `d90f011cce382a563be679e0263f504368a2ea54` |
| Padre | `304dff12c8bdd43615f53929976678d714fbf5a9` (`304dff1`, HEAD base histórico sin correcciones Fases 2.4–2.8) |
| Commit de consolidación | `d90f011` (Fase 2.9; 34 archivos aprobados) |
| Informe Fase 3.0 | `docs/intelligence-dashboard/staging-discovery-phase-3-0.md`, SHA-256 `ea2dd7fff5733e581f003426aa2a453430a0dc278083e52a4a51ec5c31316b1f` (sin cambios) |
| Producción excluida | `rpcivoqkuwwkyfmqprcz` |
| Worktree IMAP | `feat/imap-recepcion-produccion`, HEAD `e7dad3acc01483036b7ed3e579d2de7e91201a94`, 19 entradas de estado; intacto |

**Aclaración de referencias:** en la documentación operativa se distingue:

- **HEAD base histórico (`304dff1`):** estado previo a las correcciones de Fases 2.4–2.8; se cita solo para trazabilidad; no debe desplegarse para staging.
- **Commit de consolidación (`d90f011`):** estado actual del repositorio con los 34 archivos aprobados de Fases 2.4–2.8.
- **Adiciones documentales posteriores (Fases 3.0/3.0.1):** archivos de `docs/intelligence-dashboard/` aún sin commit; no forman parte de `d90f011` y no alteran código/SQL/configuración/pruebas.
- **Staging:** no constituido/no desplegado; todas las validaciones remotas siguen pendientes.

---

## 3. Archivos creados

| Archivo | Propósito |
| --- | --- |
| `docs/intelligence-dashboard/staging-infrastructure-matrix.md` | Matriz maestra A–E (Supabase, Vercel, proveedor IA, correo/notificaciones, datos) con estado, responsable, dependencia, evidencia, riesgo y criterio de aceptación. |
| `docs/intelligence-dashboard/staging-backup-restore-plan.md` | Plan de backup y restauración (13 secciones), controles anti-producción, verificación obligatoria de project-ref y doble confirmación humana; declara **BACKUP STAGING: NO CONFIRMADO / RESTAURACIÓN STAGING: NO PROBADA**. |
| `docs/intelligence-dashboard/staging-environment-variables.md` | Matriz de variables y secretos agrupada en 9 categorías, con ejemplos solo sintéticos, fuentes, responsables, entornos y prohibición de fallback silencioso a producción. |
| `docs/intelligence-dashboard/staging-remediation-phase-3-0-1.md` | Este informe de resultados, seguimiento H-30-01..18, guardrails y plan Fase 3.1 de 10 puertas. |

---

## 4. Archivos modificados

Solo documentación dentro de `docs/intelligence-dashboard/` (sin cambios de código, SQL, scripts, configuración ni pruebas):

| Archivo | Cambio realizado |
| --- | --- |
| `docs/intelligence-dashboard/staging-requirements.md` | Fecha/estado actualizados; referencia de commit corregida a `d90f011` (con aclaración de `304dff1` histórico y adiciones documentales sin commit); enlaces a documentos 3.0/3.0.1; pie aclara staging no desplegado y backup/restauración no confirmados. Checklists en `PENDIENTE` conservados. |
| `docs/intelligence-dashboard/staging-deployment-runbook.md` | Encabezado actualizado a `d90f011`; Fase 3.0.1 y documentos de apoyo añadidos; Paso 1 actualizado (`git log` esperado `d90f011`, no `304dff1`; retirada la condición de cambios locales pendientes de commit; árbol sin cambios no autorizados de código/SQL/config/pruebas); advertencia de backup/restauración no confirmados. |
| `docs/intelligence-dashboard/staging-validation-matrix.md` | Encabezado actualizado a `d90f011`; referencias a documentos 3.0/3.0.1; nota de staging no desplegado y backup/restauración no probados; todas las filas permanecen `PENDIENTE STAGING`. |
| `docs/intelligence-dashboard/deployment.md` | Sección 0 actualizada con commit `d90f011`, estado no desplegado, backup/restauración no confirmados, migración incluida en `d90f011` pero no ejecutada y referencias a nuevos documentos; procedimientos de producción conservados sin cambios. |
| `docs/intelligence-dashboard/security-and-privacy.md` | Frase de migración actualizada: incluida en `d90f011`, no ejecutada en staging ni producción (retirado «migración local pendiente»). |
| `docs/intelligence-dashboard/architecture.md` | Referencias de migración actualizadas: incluida en `d90f011`, pendiente de aplicar en staging. Sin cambios de arquitectura/alcance. |
| `docs/intelligence-dashboard/data-model.md` | Referencias de migración y versionado actualizadas: incluida en `d90f011`, no ejecutada/pendiente de aplicar en staging. Sin cambios de esquema. |
| `docs/intelligence-dashboard/testing.md` | Nota de estado Fase 3.0.1 al inicio (commit `d90f011`, resultados históricos de Fases 2.2–2.8 conservados, sin pruebas de staging); sección de pruebas pendientes de staging actualizada con documentos nuevos y estado explícito de backup/restauración; frase de migración no ejecutada actualizada. |

**No modificados:** `staging-discovery-phase-3-0.md` (conserva contenido y SHA-256 de trazabilidad), `privacy-pseudonymization-proposal.md` (revisado; sin referencias obsoletas de commit; además no estaba en la lista de archivos existentes actualizables, por lo que se dejó intacto), informes históricos 2.3–2.8 y cualquier archivo fuera de `docs/intelligence-dashboard/`.

---

## 5. Hallazgos resueltos documentalmente

Se resuelven **documentalmente** únicamente los hallazgos cuyo remedio estaba dentro de esta fase documental:

- **H-30-08 (documentación desactualizada) → RESUELTO DOCUMENTALMENTE:** `staging-requirements.md`, `staging-deployment-runbook.md` y `staging-validation-matrix.md` actualizados a `d90f011`; advertencias de cambios pendientes de commit retiradas; `304dff1` conservado solo como HEAD base histórico aclarado.
- **H-30-10 (`.env.example` con valores orientados a producción e inconsistencia `VITE_SUPABASE_ANON_KEY`) → RESUELTO DOCUMENTALMENTE (guía):** documentado en `staging-environment-variables.md` que no se debe copiar `.env.example` a staging, con ejemplos sintéticos y nota de la variable legada. El archivo `.env.example` no se modificó (fuera del alcance permitido).
- **H-30-16 (evidencia local/límites de validación) → RESUELTO DOCUMENTALMENTE:** estado de validaciones y límites documentado en este informe.
- **H-30-18 (sin conexión accidental desde `src/`; referencias productivas en otros artefactos) → RESUELTO DOCUMENTALMENTE:** documentado y con guardrails propuestos; las correcciones de `index.html`/scripts productivos quedan fuera de esta fase.
- **H-30-15 (`migrations-extra` en cuarentena) → NO APLICA / DOCUMENTADO:** confirmado que el archivo permanece fuera de `supabase/migrations/`; se documenta exclusión y no se modifica.
- **Planificación de infraestructura, backup/restauración, variables y plan de 10 puertas:** creada y consistente, sin declarar confirmado ningún recurso remoto.

Ningún hallazgo dependiente de proyecto staging, credenciales, backup, IA de pruebas, dominio, Auth o validación real se marca como resuelto.

---

## 6. Hallazgos pendientes — matriz de seguimiento H-30-01..H-30-18

> Texto y evidencia de hallazgo tomados del informe original `staging-discovery-phase-3-0.md` (§14). No se inventan descripciones nuevas. Estados permitidos: `RESUELTO DOCUMENTALMENTE`, `PENDIENTE DE INFRAESTRUCTURA`, `PENDIENTE DE CONFIGURACIÓN`, `PENDIENTE DE VALIDACIÓN REAL`, `NO APLICA`.

| ID | Hallazgo (descripción original) | Severidad | Estado | Evidencia (Fase 3.0.1) | Acción |
| --- | --- | --- | --- | --- | --- |
| **H-30-01** | No existe proyecto/entorno staging confirmado ni evidencia de aislamiento respecto de producción (sin `STAGING_*`, sin `.env`/`.vercel`/`linked-project`, `config.toml` placeholder, requisitos PENDIENTE). | CRÍTICO | **PENDIENTE DE INFRAESTRUCTURA** | `staging-infrastructure-matrix.md` §A y §B; `staging-environment-variables.md`; verificación local Fase 3.0.1 confirma ausencia de staging. | Responsable debe crear/confirmar proyecto Supabase staging independiente y documentar ref/URL/org/región/responsable; verificar `!= rpcivoqkuwwkyfmqprcz`. |
| **H-30-02** | No hay respaldo de staging ni restauración probada (`staging-requirements.md` §4 PENDIENTE; no existe staging; no se generó/descargó backup). | CRÍTICO | **PENDIENTE DE INFRAESTRUCTURA** | `staging-backup-restore-plan.md` (estado explícito **BACKUP STAGING: NO CONFIRMADO / RESTAURACIÓN STAGING: NO PROBADA**). | Tomar snapshot/`pg_dump` con checksum, probar restauración en instancia desechable y registrar evidencia; no continuar sin ello. |
| **H-30-03** | Faltan credenciales dedicadas de staging y usuarios sintéticos (env/credenciales UNSET, sin `.env`, requisitos §2/§7 PENDIENTE, sin usuarios Auth staging). | CRÍTICO | **PENDIENTE DE CONFIGURACIÓN** | `staging-environment-variables.md` §2–§3 y §9; matriz de infraestructura Auth/secretos; Fase 3.0.1 sin credenciales configuradas. | Entregar credenciales staging por gestor seguro y crear usuarios sintéticos de staging con perfiles por rol; verificar ausencia de credenciales productivas. |
| **H-30-04** | CORS de staging depende de configuración no presente y tiene arista de precedencia (`estricto` solo si `APP_ENV ?? ENVIRONMENT ?? SUPABASE_ENV` es staging/stage; sin `APP_ENV=staging` conserva fallback `*`; `APP_ENV` no-staging anula `ENVIRONMENT=staging`). | ALTO | **PENDIENTE DE CONFIGURACIÓN** (código/pruebas locales verificados en Fase 2.8/3.0; falta configurar staging y validar; posible mejora de precedencia es cambio de código no autorizado en 3.0.1) | `staging-environment-variables.md` §3–§4; `staging-infrastructure-matrix.md` §A (Edge/Auth) y §B; este informe §10. | Fijar en staging `APP_ENV=staging` sin contradicción y `ALLOWED_ORIGIN` exacto; probar INF-11; proponer refuerzo de precedencia en fase autorizada de código. |
| **H-30-05** | CSP staging no aplicada y `index.html` contiene `<link rel="preconnect" href="https://rpcivoqkuwwkyfmqprcz.supabase.co" />`; `vercel.json` CSP producción intacta; sin dominio staging. | ALTO | **PENDIENTE DE CONFIGURACIÓN** (script/pruebas locales OK; falta URL real/dominio/flujo deploy y corrección de `index.html` que es cambio de código fuera de alcance 3.0.1) | `staging-infrastructure-matrix.md` §B (CSP/connect-src/WebSocket); `staging-environment-variables.md` §1 y reglas; Fase 3.0.1 no modificó código/`vercel.json`. | Definir dominio/URL staging; generar CSP staging con `scripts/vercel-csp-staging.mjs`; en fase autorizada eliminar/parametrizar preconnect de producción en `index.html`; verificar CSP servida. |
| **H-30-06** | Configuración IA de staging no definida; default OpenRouter `tencent/hy3:free`; `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` solo clasificación operativa; sin proveedor/cuota/claves de pruebas; riesgo de herencia/default no autorizado. | ALTO | **PENDIENTE DE CONFIGURACIÓN** | `staging-infrastructure-matrix.md` §C; `staging-environment-variables.md` §5; estado IA `false` documentado; no se asume disponibilidad de modelos. | Elegir proveedor/modelo/fallback de pruebas con cuenta aislada, cuota/límite, DPA/retención y clave exclusiva; fijar `ia_experiencia_proveedor`/modelos en staging; mantener `habilitado=false` hasta autorización. |
| **H-30-07** | Riesgo de activar cron/integraciones ajenas al reproducir las 195 migraciones base y scripts auxiliares con producción por defecto (`imap-corte-activar.sh/.mjs`, `AGENTS.md`, etc.). | ALTO | **PENDIENTE DE INFRAESTRUCTURA / PENDIENTE DE VALIDACIÓN REAL** (documentado y con guardrails propuestos; scripts/código no modificados) | `staging-infrastructure-matrix.md` §D y §A; `staging-environment-variables.md` §7 y §9; este informe §10 (revisión estática de scripts); `staging-backup-restore-plan.md` §10.1. | Baseline aprobado; no importar dump producción; auditar `cron.job`/Vault/funciones; desprogramar jobs ajenos; no ejecutar scripts IMAP/productivos; no desplegar funciones excluidas; corregir guardas de scripts en fase de código autorizada. |
| **H-30-08** | Documentación de entrada desactualizada respecto del commit consolidado `d90f011` (`staging-requirements.md`, `staging-deployment-runbook.md`, `staging-validation-matrix.md` citaban `304dff1` y cambios locales pendientes). | ALTO | **RESUELTO DOCUMENTALMENTE** | `staging-requirements.md` encabezado/pie; `staging-deployment-runbook.md` encabezado y Paso 1; `staging-validation-matrix.md` encabezado; `deployment.md` §0; `testing.md` nota de estado; verificación de referencias en §13. | Referencias actualizadas a `d90f011`; `304dff1` conservado solo como HEAD base histórico aclarado; mantener actualizado si se crea commit posterior aprobado. |
| **H-30-09** | Configuración de Auth/OTP, dominio frontend y variables `VITE_*` de staging ausente (`config.toml` `project_id` placeholder, sin `site_url`/redirects, sin `.env`, fallback placeholder cliente; `VITE_SUPABASE_ANON_KEY` legada no documentada). | ALTO | **PENDIENTE DE CONFIGURACIÓN** | `staging-infrastructure-matrix.md` §A Auth y §B; `staging-environment-variables.md` §1–§2 y §6; `staging-requirements.md` §1/§3/§7 siguen PENDIENTE. | Configurar Auth staging (site_url/redirects/OTP/sink), usuarios sintéticos, dominio y variables `VITE_*` staging; documentar/unificar variable legada en fase autorizada; probar login sin correos reales. |
| **H-30-10** | `.env.example` contiene valores no secretos orientados a producción que staging no debe heredar (`FROM_EMAIL`/`REPLY_TO_EMAIL`/`SYSTEM_EMAILS`/`PUBLIC_SITE_URL`/`APP_URL` con `komanda.mx`/`itsm.komanda.mx`) e inconsistencia `VITE_SUPABASE_ANON_KEY` usada en dos páginas no documentada. | MEDIO | **RESUELTO DOCUMENTALMENTE** (guía y matriz; `.env.example` intacto por alcance) | `staging-environment-variables.md` §1 y §6 con ejemplos sintéticos y advertencia de no copiar `.env.example`; este informe §13. | No copiar `.env.example`; crear configuración staging fuera del repo con dominio sintético; en fase autorizada unificar/documentar variable legada. |
| **H-30-11** | Prioridad de claves IA en BD (`ia_api_key_*`) sobre entorno y posible arrastre si staging se crea desde dump; RLS de `knowledge_config` restringe lectura a admin. | MEDIO | **PENDIENTE DE CONFIGURACIÓN** (documentado; decisión de fuente canónica pendiente) | `staging-environment-variables.md` §5 y reglas; `staging-infrastructure-matrix.md` §C; `staging-backup-restore-plan.md` §8. | Proyecto staging limpio sin importar dump; elegir una única fuente canónica (Edge secrets o `knowledge_config`), documentarla y verificar por nombre sin imprimir valores; no copiar claves productivas. |
| **H-30-12** | Sanitización heurística no es anonimización completa; la respuesta final del copiloto no se re-sanitiza (pregunta/contexto sí); pruebas locales 100/100 pero falta validación real. | MEDIO | **PENDIENTE DE VALIDACIÓN REAL** | `staging-validation-matrix.md` PRIV-01..12/PRIV-07; `staging-infrastructure-matrix.md` §C/§E; `staging-remediation-phase-3-0-1.md` §11 Puerta 10. | Ejecutar PRIV-01..12 con payload simulado en staging; documentar aceptación de riesgo o capa posterior (cambio de código no autorizado aquí) antes de producción; no habilitar IA sin estas pruebas. |
| **H-30-13** | Triggers síncronos de captura y bloqueo de migración `DROP/ADD CONSTRAINT` (antecedente local ~3.59 s con 3 000 filas y lector de 4 s; no validado en staging). | MEDIO | **PENDIENTE DE VALIDACIÓN REAL** | `staging-infrastructure-matrix.md` §A (base de datos); `staging-backup-restore-plan.md`; runbook Paso 4; matriz PERF-01/PERF-02 y REG-01..04. | Medir en staging con volumen sintético representativo, fijar `lock_timeout`/ventana, monitorear locks y ejecutar regresión; si hay regresión, detener y aplicar rollback. |
| **H-30-14** | `supabase/config.toml` contiene ~49 secciones de funciones, 29 con `verify_jwt=false` fuera de CE y `project_id` placeholder; riesgo de `config push`/despliegue masivo. | MEDIO | **PENDIENTE DE VALIDACIÓN REAL / CONFIGURACIÓN** | `staging-environment-variables.md` §2–§3; runbook Paso 5; `staging-infrastructure-matrix.md` §A Edge Functions; guardrails §10. | Comandos con `--project-ref "$STAGING_PROJECT_REF"` explícito; desplegar solo las 2 CE; revisar diff antes de cualquier `config push`; validar `verify_jwt` tras desplegar; no copiar configuración de excluidas. |
| **H-30-15** | Archivo en cuarentena `supabase/migrations-extra/20261223120000_agregar_nvidia_nim.sql` fuera de `supabase/migrations/` (evita colisión de timestamp; añade configuración NVIDIA y redefine RPC admin). | BAJO | **NO APLICA / DOCUMENTADO** (excluido del perímetro; archivo no modificado) | `staging-discovery-phase-3-0.md` §7/§14; este informe §4 y §13. | Mantener fuera de `supabase/migrations/`; no aplicar en staging sin decisión expresa y fuera de esta iniciativa; documentar en baseline aprobado. |
| **H-30-16** | Evidencia local de validaciones y límites del alcance (Fase 3.0: focalizadas 100/100 PASS, build exit 0, `git diff --check` OK, prueba CSP sintética OK; sin re-ejecutar suite completa/tsc/lint/Deno; antecedente 2.9). | INFORMATIVO | **RESUELTO DOCUMENTALMENTE** | `staging-discovery-phase-3-0.md` §3; este informe §13; `testing.md` nota de estado. | Mantener línea base; repetir validaciones cuando cambie código o antes de cerrar staging; no ejecutar build en 3.0.1 (solo documentación). |
| **H-30-17** | El generador CSP exige URL HTTPS válida pero no verifica propiedad del dominio más allá de rechazar producción/placeholder; prueba local sintética OK; `vercel.json` hash sin cambios. | INFORMATIVO | **PENDIENTE DE CONFIGURACIÓN** | `staging-infrastructure-matrix.md` §B; `staging-environment-variables.md` §1 y reglas; Fase 3.0.1 no modificó script. | Usar solo URL real de staging confirmada por responsable; verificar dominio y CSP servida en Fase 3.1 (INF-10). |
| **H-30-18** | Sin conexión accidental local demostrada en `src/` (solo placeholders `TU_PROYECTO`/`TU_ANON_KEY`); referencias productivas en `index.html`/`vercel.json`/`AGENTS.md` y scripts auxiliares. | INFORMATIVO | **RESUELTO DOCUMENTALMENTE** (documentado; correcciones de artefactos fuera de alcance documental) | `staging-discovery-phase-3-0.md` §11/§14; `staging-environment-variables.md` reglas; guardrails §10; `vercel.json` y `index.html` intactos. | Mantener variables staging en build; verificar bundle final sin host producción; resolver H-30-05/H-30-07 en fase autorizada de código/config. |

**Resumen de estados:** resueltos documentalmente 4 (H-30-08, H-30-10 guía, H-30-16, H-30-18); no aplica/documentado 1 (H-30-15); pendientes de infraestructura 2 (H-30-01, H-30-02); pendientes de configuración 7 (H-30-03, H-30-04, H-30-05, H-30-06, H-30-09, H-30-11, H-30-17); pendientes de validación real o mixtos 4 (H-30-07, H-30-12, H-30-13, H-30-14). **Ningún hallazgo remoto se declara resuelto.**

> **Nota de nomenclatura:** la instrucción de Fase 3.0.1 menciona «H-30-08 Scripts auxiliares con producción por defecto» y «H-30-09 Referencias documentales desactualizadas»; en el informe original Fase 3.0 (cuya trazabilidad se conserva sin modificar) la descripción de scripts/cron corresponde a **H-30-07** y la documentación desactualizada a **H-30-08**. Esta matriz usa los IDs y textos originales; no se renumeran hallazgos.

---

## 7. Matriz de infraestructura

Resumen por dominio (detalle completo en `staging-infrastructure-matrix.md`):

| Dominio | Elementos documentados | Estado actual | Evidencia / dependencia clave |
| --- | --- | --- | --- |
| **A. Supabase** | Proyecto independiente, organización, región, project-ref, URL, BD, Auth, Storage, Edge Functions, PostgREST, `pg_cron`, `pg_net`, Vault, políticas de respaldo | **PENDIENTE DE CONFIRMACIÓN** (ninguno confirmado; PostgREST/migraciones pendientes de validación real) | Matriz A con criterios de aceptación; verificación local: sin `STAGING_*`, sin `.env`/`.vercel`/`linked-project`, `config.toml` placeholder |
| **B. Vercel** | Proyecto exclusivo staging, dominio staging, variables `VITE_*`, CSP, `connect-src`, WebSocket, configuración build, separación variables producción | **PENDIENTE DE CONFIRMACIÓN / CONFIGURACIÓN** | Matriz B; `vercel.json` productivo intacto; script CSP local y pruebas existen pero falta URL/dominio staging |
| **C. Proveedor IA** | Proveedor, modelo principal, modelo fallback, clave exclusiva staging, límite gasto, cuota, retención, tratamiento datos, DPA | **PENDIENTE DE CONFIGURACIÓN**; IA debe permanecer deshabilitada por defecto | Matriz C; `ia_experiencia_habilitado=false` default; no asumir modelos; `nvidia/nemotron...` solo clasificación operativa |
| **D. Correo y notificaciones** | Sink, SMTP, Resend, OTP, webhooks, Slack, Telegram, VAPID, GoTo, Cloudinary, IMAP | **PENDIENTE DE CONFIGURACIÓN / DESHABILITADO** | Matriz D; solo sink/SMTP de pruebas aislado si se autoriza; resto deshabilitado sin credenciales productivas; GoTo no implementado |
| **E. Datos** | Usuarios, tickets, comentarios, interacciones, datos personales ficticios, limpieza, retención; prohibición de importar reales | **PENDIENTE DE CONFIGURACIÓN**; prohibición de datos reales vigente como regla | Matriz E; 12 escenarios sintéticos de `staging-discovery-phase-3-0.md` §12.2; sin datos remotos creados |

---

## 8. Plan de backup y restauración

Documento completo: `staging-backup-restore-plan.md`.

- **Declaración obligatoria:** **BACKUP STAGING: NO CONFIRMADO. RESTAURACIÓN STAGING: NO PROBADA.** No se ejecutó ni descargó ningún respaldo ni se restauró nada.
- **Alcance:** Base de datos staging (esquema, datos sintéticos, funciones, triggers, RLS, grants, extensiones, `schema_migrations`), configuración Supabase/Auth/Storage/Edge/Vault/cron, usuarios sintéticos, funciones CE desde commit `d90f011`, secretos por nombre/gestor (nunca valores en repo), configuración Vercel staging y evidencia operativa.
- **Controles anti-producción:** verificación obligatoria del project-ref antes de cualquier operación de restauración (dos veces, `STAGING_PROJECT_REF` no vacío y `!= rpcivoqkuwwkyfmqprcz`), validación de URL/host staging, prohibición de `db reset`, prohibición de fuente/destino producción, doble confirmación humana (operador + revisor) antes de cualquier procedimiento destructivo o restauración, ventana sin integraciones/IA/cron activos y respaldo previo del estado actual si aplica.
- **Procedimiento:** respaldo (snapshot/PITR si aplica + `pg_dump` con checksum/tamaño, almacenamiento restringido fuera del repo) → validación de integridad → ensayo de restauración obligatorio en instancia desechable → validación posterior (esquema/migraciones/catálogo/conteos/RLS/aislamiento) → solo entonces eventual restauración real de staging con autorización explícita.
- **Rollback:** contención (IA/cron off), evaluación de alcance, restauración del respaldo verificado en staging con guardas, rollback funcional de funciones/frontend/secretos solo staging, validación posterior y cierre documentado.

---

## 9. Matriz de variables

Documento completo: `staging-environment-variables.md`.

- **Agrupación:** 1 Frontend (`VITE_*`, `STAGING_SUPABASE_URL`); 2 Supabase (CLI, ref, DB URL, Edge runtime, Vault); 3 Edge Functions (`SUPABASE_*`, claves IA, `APP_ENV`/`ALLOWED_ORIGIN`); 4 CORS (`APP_ENV`, `ENVIRONMENT`, `SUPABASE_ENV`, `ALLOWED_ORIGIN`); 5 IA (`ia_experiencia_*`, `ia_api_key_*`, versiones); 6 Correo (`RESEND_*`, `FROM_EMAIL`, `REPLY_TO_EMAIL`, `SYSTEM_EMAILS`, `SMTP_*`, `PUBLIC_SITE_URL`, `APP_URL`); 7 Integraciones (Slack, Telegram, VAPID, Cloudinary, RustDesk, IMAP, GoTo); 8 Telemetría (`VITE_OTEL_*`, `slow_requests`); 9 Cron/Vault (`resumen_itsm_base_url`, `intelligence_cron_service_key`, `cron.job`).
- **Campos por variable:** nombre, componente, propósito, obligatoria/opcional/prohibida, ejemplo sintético seguro, fuente de configuración, responsable, entorno.
- **Sin valores reales:** todos los secretos usan `[SET_IN_SECRET_MANAGER]` o se declaran ausentes; no se incluyeron claves ni tokens.
- **Producción vs staging vs local:** producción solo se documenta como exclusión (p. ej. dominio `itsm.komanda.mx`, remitentes `komanda.mx`, host `rpcivoqkuwwkyfmqprcz.supabase.co` **prohibidos** en staging); staging usa valores exclusivos de staging; local no usa recursos productivos.
- **Prohibición de fallback silencioso a producción:** documentada expresamente; el cliente usa placeholders `TU_PROYECTO`/`TU_ANON_KEY` (configuración incompleta, no producción), CORS sin `APP_ENV=staging` caería al fallback histórico `*` (prohibido en staging) y las claves IA en BD tienen prioridad sobre entorno (elegir fuente canónica y no importar dump).

---

## 10. Guardrails y revisión estática de scripts

### 10.1 Controles requeridos (documentados; no todos implementados en código)

| Control | Requisito documentado | Estado actual en repositorio | Validación futura |
| --- | --- | --- | --- |
| Validación de `STAGING_PROJECT_REF` | No vacío y `!= rpcivoqkuwwkyfmqprcz`, doble verificación antes de cada comando | Runbook/plan lo exigen; **no hay guarda centralizada en scripts** | Verificar en cada comando y revisar scripts antes de usar (propuesta §10.2) |
| Validación de `SUPABASE_URL` | Debe corresponder a `https://<STAGING_PROJECT_REF>.supabase.co` | Documentado en env var doc; sin guarda automática en todos los scripts | Verificar host antes de comandos/restauración |
| Validación de `VITE_SUPABASE_URL` | Debe ser URL staging HTTPS; el cliente cae a placeholder si falta (no producción) | Código cliente sin fallback a producción; sin validación de build staging | Inspeccionar bundle staging y variables antes de desplegar |
| Validación de dominios | Dominio frontend staging propio; Auth site_url/redirects staging; sin dominios productivos | No hay `.vercel`/dominio configurado; documentado en matriz B | Confirmar dominio y redirects en Fase 3.1 |
| Validación de `ALLOWED_ORIGIN` | Origen exacto(es) HTTPS staging; sin `*`, sin vacío, sin rutas/query/credenciales | `_shared/cors.ts` valida formato; pruebas locales 6/6 PASS; valor staging ausente | Configurar y probar INF-11 en staging |
| `APP_ENV=staging` / `ENVIRONMENT=staging` | Activar modo estricto; evitar contradicción `APP_ENV` no-staging | Código implementado; precedencia `APP_ENV ?? ENVIRONMENT ?? SUPABASE_ENV` (H-30-04); valores ausentes | Configurar ambos consistentes; validar |
| CSP exclusiva | CSP staging generada con `STAGING_SUPABASE_URL`; sin host producción/`*` | `scripts/vercel-csp-staging.mjs` + 4 pruebas; `vercel.json` intacto; `index.html` preconnect producción pendiente (código) | Generar y verificar CSP servida |
| Bloqueo de fallback a producción | Sin variables/secretos productivos; sin fallback silencioso | Documentado; scripts peligrosos existen (ver §10.2); `src/` solo placeholders | Revisión/checklist de entorno y corrección de scripts en fase autorizada |
| Identidad separada proveedores IA | Cuenta/clave de pruebas exclusiva, cuota, retención/DPA | Documentado; sin credenciales | Configurar y validar en Puerta 8 |
| Sink de correo | Único destino de correos staging; SMTP/sink de pruebas | Documentado; sin configuración | Configurar y validar en Puerta 10 |
| Cron desactivado | IA `false`; sin cron `process-customer-interaction`; auditar/desprogramar `cron.job` ajeno | Migración no crea cron; código `configurar_procesamiento_experiencia(false)`; staging no existe | Auditar `cron.job` en staging tras baseline |
| Integraciones productivas desactivadas | Sin Resend/Slack/Telegram/VAPID/Cloudinary/IMAP/GoTo productivos; funciones excluidas no desplegadas | Documentado; 29 funciones con `verify_jwt=false` en `config.toml`; scripts productivos existen | Checklist y revisión de secretos/funciones desplegadas |

### 10.2 Scripts revisados estáticamente y riesgos (no modificados)

| Script / ruta | Comportamiento observado | Riesgo | Propuesta de corrección (futura, no aplicada) |
| --- | --- | --- | --- |
| `scripts/imap-corte-activar.sh` | Fija `PROJECT_REF="rpcivoqkuwwkyfmqprcz"` en código, exporta `SUPABASE_URL` de producción si falta y obtiene `service_role`/`anon` vía CLI si no hay variables; ejecuta `node scripts/imap-corte-activar.mjs` con flujo OTP/email y efecto real sobre IMAP | **ALTO/CRÍTICO fuera de alcance CE**: ejecución accidental opera sobre producción y worktree IMAP | No ejecutar en Fase 3.1; en fase autorizada exigir `STAGING_*`/`--project-ref` explícito, rechazar producción por defecto, eliminar credenciales/valores productivos embebidos y mover a rama/worktree IMAP con controles propios |
| `scripts/imap-corte-activar.mjs` | `URL_BASE` usa `process.env.SUPABASE_URL || "https://rpcivoqkuwwkyfmqprcz.supabase.co"`; ejecuta flujo real de corte IMAP (observación, autorización RPC, aplicación) | **ALTO/CRÍTICO fuera de alcance CE**: fallback silencioso a producción | Igual: eliminar fallback productivo, exigir URL staging explícita validada, guarda `!=` producción, confirmación interactiva; no ejecutar en staging CE |
| `scripts/aplicar-pendientes-supabase.sh` | Recibe `<PROJECT_REF>` por argumento, **no** valida que sea distinto de `rpcivoqkuwwkyfmqprcz`; ejecuta `supabase db push --linked --project-ref` y despliega ~30 Edge Functions (incluidas excluidas) con `--yes`; `secrets list` y curls de verificación | **ALTO**: fácil de apuntar a producción; aplica todas las migraciones pendientes y funciones masivamente, contradice alcance CE (solo 2 funciones) | No usar en Fase 3.1; en fase autorizada añadir guarda explícita anti-producción, lista blanca de migraciones/funciones CE, confirmación humana y `--project-ref` obligatorio verificado; no usar `--yes` automático |
| `scripts/activar-cron-imap.sql` | Crea/reprograma `poll-imap-tickets-every-minute` vía `cron.schedule` + `net.http_post` usando Vault `resumen_itsm_base_url`/`imap_service_role_key` | **ALTO**: contaminaría staging con poller IMAP productivo/destino equivocado | No ejecutar en staging; mantener exclusivo de operación IMAP autorizada fuera de CE |
| `scripts/exportar-esquema-inicial.sh` | Exige `supabase/config.toml` con `project_id` (placeholder actual) y ejecuta `supabase link --project-ref "${PROJECT_ID}"` + `supabase db dump --linked` | **MEDIO/ALTO**: `link` vincula el repo/worktree al proyecto indicado; si se configurara producción, exportaría producción | No ejecutar con `config.toml` productivo; para staging usar copia/config controlada y guarda `!=` producción; no versionar `project_id` productivo |
| `scripts/setup-telegram-secrets.sh` | Recibe token por argumento y ejecuta `supabase secrets set TELEGRAM_BOT_TOKEN=...` **sin `--project-ref`** (depende de proyecto vinculado/CLI) | **MEDIO/ALTO**: puede escribir secreto en proyecto activo equivocado (potencial producción) | No ejecutar en staging; añadir `--project-ref "$STAGING_PROJECT_REF"` validado y guarda anti-producción; evitar token en argv/historial |
| `scripts/setup_vapid_secrets.sh` | Toma claves VAPID de entorno y ejecuta `supabase secrets set ...` **sin `--project-ref`** | **MEDIO/ALTO**: destino ambiguo/producción | Igual: exigir `--project-ref` staging verificado; no ejecutar en staging (push deshabilitado) |
| `scripts/setup-telegram-webhook.sh` | Obtiene `PROJECT_ID` de `supabase status` o `supabase/config.toml`, arma URL y configura webhook Telegram con token | **MEDIO**: puede apuntar a proyecto equivocado o webhook productivo | No ejecutar en staging; usar solo con proyecto validado y configuración de pruebas aislada |
| `scripts/estado-previo-r4-r5.sql` | Evidencia de estado previo con comentario «Proyecto: rpcivoqkuwwkyfmqprcz»; consultas de solo lectura, pero no tiene guarda de ref | **BAJO/MEDIO**: ejecutable por error contra producción/staging con expectativa equivocada | No ejecutar en staging CE; en fase autorizada parametrizar/etiquetar y validar contra ref esperado |
| `scripts/auditar-deriva-esquema.sh` | Script de solo lectura que requiere `DATABASE_URL` y ejecuta `psql` con consultas de auditoría (no modifica) | **BAJO**: solo lectura, pero podría apuntar a producción si se pasa su URL; no imprime credenciales | No ejecutar sin autorización; validar que `DATABASE_URL` sea staging y no productiva |
| `scripts/test-adjuntos-aislado.sh`, `scripts/test-imap-cutover-isolated.sh` | Usan contenedor Docker `postgres:16-alpine` efímero sin puertos, con migraciones/stubs locales y `trap` de limpieza; documentan cero conexión a producción | **BAJO**: local/aislado (no ejecutados en 3.0.1) | Mantener uso solo local; no conectar a servicios externos |
| `scripts/vercel-csp-staging.mjs` | Valida `STAGING_SUPABASE_URL` HTTPS, rechaza producción/placeholders/credenciales/query/ruta, sustituye solo `connect-src` y no muta `vercel.json`; pruebas 4/4 PASS (Fase 3.0/2.9) | **BAJO** (herramienta segura por diseño; no verifica propiedad del dominio) | Usar solo con URL staging real confirmada; validar CSP servida en Fase 3.1 |
| `scripts/apply-fix.mjs` | Cliente Supabase con URL/anon placeholder `TU_PROYECTO`/`TU_ANON_KEY_PUBLICABLE` y `fetch` a `/rest/v1/rpc/` (script antiguo sin efecto real con placeholders) | **BAJO/INFORMATIVO**: código muerto/placeholder; si se editara podría apuntar a entorno real | No usar; en fase autorizada eliminar o marcar obsoleto |

**Conclusión de guardrails:** no se modificó ningún script. Los scripts de riesgo existen fuera del perímetro CE (IMAP/producción/provisioning) y deben quedar prohibidos en Fase 3.1 salvo autorización específica con guardas implementadas; las guardas actuales son documentales/manuales, no automáticas, por lo que el runbook exige verificación explícita de project-ref/URL y prohibición de `link`/scripts auxiliares.

---

## 11. Plan operativo Fase 3.1 — 10 puertas de autorización

> **No se ejecutó ninguna puerta ni operación remota en Fase 3.0.1.** Cada puerta requiere autorización explícita del usuario para su alcance concreto y evidencia sanitizada. Si una puerta devuelve FAIL o hay duda de identidad/aislamiento, **STOP**. No tocar producción `rpcivoqkuwwkyfmqprcz`, no tocar worktree IMAP, no hacer push/merge/PR.

### Puerta 1 — Confirmación de infraestructura
- **Precondiciones:** H-30-01 resuelto; responsable designado; documentación `staging-infrastructure-matrix.md` revisada.
- **Actividades:** confirmar proyecto Supabase staging independiente (organización, región, project-ref, URL); confirmar dominio/proyecto Vercel staging; revisar `git status`/rama/HEAD `d90f011`; validar `STAGING_PROJECT_REF != rpcivoqkuwwkyfmqprcz`; verificar ausencia de `linked-project.json`/vínculo productivo; verificar HTTPS y que URL/ref coinciden.
- **Evidencia:** registro de entorno sanitizado (ref/URL/org/región/responsable/fecha), salida de comprobaciones de guarda sin secretos, hash de commit.
- **Criterio PASS:** ref/URL/dominio staging confirmados, distintos de producción, documentados y con guardas activas.
- **Criterio FAIL:** cualquier referencia a producción, ref vacío/no confirmado, dominio compartido o duda de identidad → STOP.
- **Riesgo:** confusión de proyecto/entorno; operar sobre producción.
- **Autorización requerida:** explícita para consultar/registrar infraestructura staging (sin ejecutar despliegue aún).

### Puerta 2 — Credenciales y secretos de staging
- **Precondiciones:** Puerta 1 PASS; gestor de secretos acordado; responsable de infraestructura/seguridad.
- **Actividades:** recibir por gestor seguro token CLI, contraseña BD, `anon`/publishable, `service_role`, claves IA de pruebas y credenciales de usuarios sintéticos; confirmar que la sesión no contiene credenciales productivas; configurar/verificar por nombre `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_ENV=staging`, `ALLOWED_ORIGIN`, Vault staging; verificar fuentes canónicas IA (no duplicar).
- **Evidencia:** lista de nombres/existencia y responsables (sin valores), declaración de ausencia de credenciales productivas, inventario de fuentes.
- **Criterio PASS:** todas las credenciales obligatorias de staging disponibles y verificadas por nombre; cero credenciales productivas en la sesión/entorno.
- **Criterio FAIL:** falta una credencial obligatoria, aparece una productiva o hay secretos en repo/logs/argv → STOP y rotar si corresponde.
- **Riesgo:** fuga/exposición de secretos; uso de credenciales productivas.
- **Autorización requerida:** explícita para entregar/configurar secretos de staging (sin imprimir valores).

### Puerta 3 — Backup y restauración verificados
- **Precondiciones:** Puertas 1–2 PASS; staging inicial identificado; autorización para operaciones de respaldo/restauración en desechable; `staging-backup-restore-plan.md` revisado.
- **Actividades:** verificar project-ref dos veces; tomar snapshot/`pg_dump` de staging con checksum/tamaño y almacenamiento fuera del repo con permisos restringidos; validar integridad; ejecutar ensayo de restauración en instancia desechable; comparar `schema_migrations`/catálogo/conteos/extensiones/RLS; documentar rollback; **no** usar `db reset` ni producción; doble confirmación humana antes de cualquier operación destructiva/restauración.
- **Evidencia:** checksum, tamaño, ubicación segura, log sanitizado de restauración, comparación de catálogo/conteos, documento de rollback aprobado.
- **Criterio PASS:** respaldo íntegro + restauración de ensayo sin errores con paridad verificada y rollback documentado; estado cambia de NO CONFIRMADO/NO PROBADA solo con esta evidencia real.
- **Criterio FAIL:** respaldo ausente/ilegible/checksum no coincide, restauración falla o difiere, duda de destino → STOP; no aplicar migraciones.
- **Riesgo:** pérdida de datos/rollback imposible; restauración accidental sobre producción.
- **Autorización requerida:** explícita y separada para respaldo/restauración (con confirmación humana doble para operación destructiva).

### Puerta 4 — Validación de migraciones
- **Precondiciones:** Puertas 1–3 PASS; baseline de migraciones aprobado; autorización para lectura de staging; migraciones revisadas (`20261229180000`, `20261229210000`).
- **Actividades:** `supabase migration list --project-ref "$STAGING_PROJECT_REF"`; `supabase db push --dry-run --include-all --project-ref "$STAGING_PROJECT_REF"`; revisar plan, deriva, historial y esquema base; confirmar extensiones `pg_cron`/`pg_net`/`vault`; auditar `cron.job`/Vault (solo nombres) y plan de desprogramación de jobs ajenos; confirmar `ia_experiencia_habilitado=false`; confirmar `migrations-extra` excluido; documentar ventana/`lock_timeout`/medición.
- **Evidencia:** salida sanitizada de `migration list` y `dry-run`, plan firmado/revisado, estado de extensiones/cron/Vault, plan de ventana y rollback.
- **Criterio PASS:** el plan contiene únicamente migraciones aprobadas en orden correcto, sin deriva inesperada ni objetos no revisados; staging base compatible; cron ajeno identificado.
- **Criterio FAIL:** deriva, migraciones no esperadas, esquema base incompatible, extensiones/Vault/Vault-productivo o cualquier duda → STOP y reconciliar.
- **Riesgo:** aplicar cambios no revisados o romper esquema; confusión de proyecto.
- **Autorización requerida:** explícita para comandos de solo lectura contra staging.

### Puerta 5 — Aplicación autorizada de migraciones
- **Precondiciones:** Puertas 1–4 PASS; respaldo verificado; autorización explícita para `db push` en staging; ventana controlada; `IA=false`; responsable presente.
- **Actividades:** confirmar destino y guardas; ejecutar solo migraciones aprobadas con `--project-ref "$STAGING_PROJECT_REF"` explícito (sin `--yes` no autorizado ni `db reset`); medir duración/locks; verificar `NOTIFY pgrst`; comprobar 5 tablas/vista/funciones/triggers/RLS/grants/privilegios, `ia_experiencia_habilitado=false`, ausencia de cron CE y estado de cron ajeno; desprogramar jobs ajenos si corresponde con autorización.
- **Evidencia:** log sanitizado de aplicación, consultas de catálogo/permisos/RLS, tiempos/locks, estado de `cron.job`/Vault (nombres).
- **Criterio PASS:** exit 0, solo migraciones aprobadas aplicadas, objetos/privilegios correctos, IA false, sin cron CE.
- **Criterio FAIL:** error/parcial/deriva, privilegios incorrectos, cron/IA inesperados → STOP y evaluar rollback.
- **Riesgo:** bloqueo por constraint, migración parcial, contaminación de datos.
- **Autorización requerida:** explícita para ejecutar `db push` aprobado en staging (solo proyecto staging).

### Puerta 6 — Despliegue autorizado de Edge Functions CE
- **Precondiciones:** Puertas 1–5 PASS; autorización explícita para deploy; secretos staging (al menos `SUPABASE_*`, `APP_ENV=staging`, `ALLOWED_ORIGIN`) configurados; no deploy de funciones excluidas.
- **Actividades:** desplegar únicamente `process-customer-interaction` e `intelligence-copilot` con `--project-ref "$STAGING_PROJECT_REF"`; verificar `verify_jwt=true` en configuración desplegada; probar rechazo sin JWT y permisos (`service_role` en procesador; staff/no staff en copiloto); revisar que no se despliegan funciones excluidas; revisar logs/respuestas sin secretos; no hacer `config push` masivo.
- **Evidencia:** salida sanitizada de deploy, lista/configuración de funciones, respuestas HTTP de rol/rechazo, extractos de logs sin secretos.
- **Criterio PASS:** solo las 2 CE activas en staging, `verify_jwt=true`, comportamiento de roles correcto y sin secretos expuestos.
- **Criterio FAIL:** función excluida desplegada, JWT ausente/incorrecto, secreto en log/respuesta o deploy fuera de proyecto staging → STOP y retirar/revertir con autorización.
- **Riesgo:** exposicion de endpoints sin JWT, contaminación con funciones excluidas.
- **Autorización requerida:** explícita para desplegar las dos funciones CE en staging.

### Puerta 7 — Validación Auth, RLS y PostgREST
- **Precondiciones:** Puertas 1–6 PASS; Auth staging configurado con sink/OTP de pruebas; usuarios/perfiles sintéticos creados; fixtures sintéticos mínimos; autorización de pruebas en staging.
- **Actividades:** crear/confirmar usuarios sintéticos por rol y perfiles; obtener JWT reales de staging (no productivos, no guardar tokens en repo/evidencia); ejecutar SEC-01..18 (anon/authenticated/read_only/portal/agente/admin/owner/auditor/service_role), incluyendo `registrar_customer_interaction` denegado a `service_role` y por trigger; validar recarga PostgREST/columnas/vista/RPCs y errores; validar `verify_jwt` y `getUser()`/revocación; revisar acceso a `knowledge_config` (claves enmascaradas).
- **Evidencia:** matriz de respuestas sanitizadas por rol/endpoint/código/conteos, `has_function_privilege`, salida de catálogo/PostgREST, constancia de no uso de tokens productivos.
- **Criterio PASS:** toda la matriz coincide; 0 filas para no autorizados; triggers funcionan; PostgREST actualizado; sin accesos cruzados.
- **Criterio FAIL:** cualquier acceso no autorizado, fuga de datos/credenciales, RLS inefectiva, error de PostgREST crítico → STOP, contener y corregir.
- **Riesgo:** fuga de datos entre roles; uso de identidades/tokens productivos.
- **Autorización requerida:** explícita para crear usuarios/fixtures de staging y ejecutar pruebas de Auth/RLS.

### Puerta 8 — Configuración IA autorizada
- **Precondiciones:** Puertas 1–7 PASS; proveedor/modelo/clave/cuota/límite/DPA/retención de pruebas definidos (H-30-06); `ia_experiencia_habilitado=false`; `pg_cron`/`pg_net`/Vault staging verificados (o bloqueo aceptado); autorización específica.
- **Actividades:** fijar `ia_experiencia_proveedor` y modelo(s) de pruebas en `knowledge_config`; verificar fuente canónica de clave; con IA off crear interacción sintética (skipped, sin job/llamada); activar vía `configurar_procesamiento_experiencia(true)` solo como admin/owner y verificar cron/motivo; procesar lote manual pequeño con `service_role` contra proveedor simulado/pruebas; capturar payload y verificar sanitización sin PII; provocar error/timeout/cuota/respuesta inválida/fallback; desactivar y verificar cron eliminado; no dejar IA activa al cerrar.
- **Evidencia:** valores de configuración no secretos, respuestas sanitizadas, payload capturado sin PII, estado `knowledge_config`/`cron.job`, logs sanitizados.
- **Criterio PASS:** flujo completo correcto, payload sanitizado, errores controlados y cierre con IA off/cron ausente; proveedor/modelo de pruebas confirmado y cuota respetada.
- **Criterio FAIL:** hay envío de datos crudos/PII, se usa proveedor/clave productiva, IA/cron queda activo o falla recuperación → STOP, desactivar y corregir.
- **Riesgo:** costo/cuota, fuga de datos al proveedor, activación no deseada.
- **Autorización requerida:** explícita para configurar/activar IA de experiencia en staging con cuenta de pruebas y para ejecutar el procesamiento controlado.

### Puerta 9 — Validación frontend, CORS y CSP
- **Precondiciones:** Puertas 1–8 PASS; dominio/proyecto Vercel staging y variables `VITE_*` configurados; CSP staging generada con URL real; `ALLOWED_ORIGIN`/`APP_ENV=staging` configurados; Auth/sink operativo; autorización de despliegue/verificación frontend staging.
- **Actividades:** generar `vercel.json` staging fuera del repo con `scripts/vercel-csp-staging.mjs` (sin producción/`*`); desplegar frontend en dominio staging aislado; verificar encabezado CSP servido (`connect-src`/`wss` staging, sin `rpcivo...`), `vercel.json` versionado intacto; ejecutar INF-11 CORS (`OPTIONS`/`POST` origen permitido → 204/200 con ACAO exacto/Vary sin credenciales; origen ajeno → 403 sin ACAO; backend sin Origin permitido; config vacía/`*`/inválida → 503); validar frontend por rol (admin/owner/tecnico/auditor/read_only/portal/anon), rutas/protección, Network/bundle sin secretos ni llamadas a producción.
- **Evidencia:** configuración CSP generada, encabezado CSP capturado, respuestas CORS sanitizadas, resultados por rol, capturas/Network sanitizados.
- **Criterio PASS:** CSP servida solo staging sin producción/`*`, CORS estricto funciona, UI/roles correctos y sin secretos/PII/conexiones a producción.
- **Criterio FAIL:** CSP con producción/`*` o ausente, CORS abierto/bloqueo incorrecto, fuga en bundle/UI o conexión a producción → STOP y corregir (cambios de código/config solo si autorizados).
- **Riesgo:** apertura CORS/CSP, bloqueo de frontend legítimo, fuga de secretos/PII.
- **Autorización requerida:** explícita para desplegar frontend/config Vercel staging y ejecutar pruebas de navegador/CORS/CSP.

### Puerta 10 — Pruebas funcionales, seguridad y privacidad
- **Precondiciones:** Puertas 1–9 PASS; integraciones productivas desactivadas; sink de correo de pruebas; datos sintéticos (12 escenarios) y usuarios listos; autorización para ejecutar matriz de pruebas y limpieza/rollback en staging.
- **Actividades:** ejecutar matriz `staging-validation-matrix.md`: PRIV-01..12/PRIV-07 (sanitización, payload simulado, fail-closed, versionado/idempotencia), FUN-01..16 (IA off/on, cola, reintentos, dead-letter, lock, backfill, dashboard, alertas, timeline, copiloto), CONC-01..08, PERF-01..06 (migración/volumen, `EXPLAIN`, latencia, timeout), REG-01..08 (tickets, comentarios, correo solo sink, SLA/prioridad, módulos base, servicios excluidos sin desplegar, notificaciones desactivadas, cron ajeno desprogramado); revisar logs/Postgres/proveedor sin PII/secretos; validar alertas/eventos/idempotencia H-25-01, permisos H-25-02, `sanitizer_version` 2.0/legacy 1.0/obsoletas/reproceso; ejecutar limpieza/rollback documentado si corresponde; revisar evidencia sanitizada y cerrar staging solo si todo PASS.
- **Evidencia:** matriz completa con estado PASS/FAIL/BLOQUEADO y evidencia sanitizada por fila; payloads simulados; estados de cola/alertas/eventos; capturas de logs; acta de cierre/rollback.
- **Criterio PASS:** toda la matriz ejecutada/justificada con PASS, sin hallazgos críticos/altos abiertos, sin PII/secretos, IA off al cierre, cron ajeno ausente/desprogramado, sin contacto productivo.
- **Criterio FAIL:** cualquier fallo de seguridad/privacidad/RLS, PII/secretos en payload/logs/BD, duplicación de eventos/análisis, regresión de tickets/correo/SLA, contacto productivo o cron inesperado → STOP, contener, desactivar IA/cron y aplicar rollback; no avanzar.
- **Riesgo:** fuga de PII/secretos, regresión operativa, costo IA, corrupción de datos.
- **Autorización requerida:** explícita y acotada para la matriz de pruebas de staging, limpieza/rollback y (si se decide) cierre de staging; cualquier paso adicional/producción/merge requiere autorización separada.

---

## 12. Riesgos

| ID | Riesgo | Severidad | Estado / mitigación documental |
| --- | --- | --- | --- |
| R-30-01 | Staging no existe/no confirmado; tentación de usar producción | CRÍTICO | Matriz A/B y guardrails §10; gate Puerta 1; no ejecutar nada remoto sin confirmación. |
| R-30-02 | Scripts auxiliares operan sobre producción por defecto (`imap-corte-activar.*`, `aplicar-pendientes-supabase.sh`, secretos sin `--project-ref`, `exportar-esquema-inicial.sh`) | ALTO | Documentado en §10.2 con propuestas; prohibido ejecutarlos en Fase 3.1; corrección de código pendiente de autorización futura. |
| R-30-03 | Backup/restauración no verificados; riesgo de pérdida o restauración sobre producción | CRÍTICO | `staging-backup-restore-plan.md` con guardas de ref, doble confirmación humana y declaración de no confirmado/no probado; gate Puerta 3. |
| R-30-04 | CORS abierto (`*`) si staging no define `APP_ENV=staging`/`ALLOWED_ORIGIN`, o bloqueo 503 por configuración inválida; precedencia `APP_ENV` vs `ENVIRONMENT` | ALTO | Documentado en env vars §4 y H-30-04; configurar consistente y probar INF-11; posible refuerzo de código en fase autorizada. |
| R-30-05 | CSP productiva/preconnect de producción en build staging | ALTO | CSP generator + matriz B; `index.html` preconnect pendiente de cambio de código autorizado; verificar CSP servida y bundle en Puerta 9. |
| R-30-06 | Cron/integraciones heredadas de 195 migraciones y secretos productivos filtrados | ALTO | Matriz D/A, env vars §7/§9, plan de auditoría `cron.job`/Vault/funciones y desprogramación en Puertas 4–5; no importar dump de producción. |
| R-30-07 | IA de pruebas sin definir; uso de claves/modelo productivo o default no disponible | ALTO | Matriz C, env vars §5, IA `false` por defecto, Puerta 8; fijar proveedor/modelo/clave/cuota y no asumir modelos gratuitos. |
| R-30-08 | Documentación desactualizada o interpretada como staging funcional | MEDIO | Referencias actualizadas a `d90f011`; estado no desplegado/no confirmado repetido en todos los documentos; este informe. |
| R-30-09 | Sanitización heurística incompleta / respuesta final copiloto no re-sanitizada | MEDIO | Documentado H-30-12; pruebas PRIV-01..12 y decisión formal de aceptación/capa NER antes de producción (cambio de código fuera de 3.0.1). |
| R-30-10 | Bloqueo de migración `DROP/ADD CONSTRAINT` y triggers síncronos en tickets/comentarios | MEDIO | H-30-13; Puertas 4–5 y 10 (PERF-01/REG-01..04); ventana, `lock_timeout`, medición y rollback verificado. |
| R-30-11 | `config.toml` con 29 funciones `verify_jwt=false` y `project_id` placeholder; `config push`/deploy masivo accidental | MEDIO | H-30-14; guardrails §10; solo desplegar 2 CE con `--project-ref` explícito; no usar scripts de despliegue masivo. |
| R-30-12 | Datos reales importados a staging o secretos impresos en evidencia | CRÍTICO | Matriz E y reglas de env vars; prohibición de importar PII real; evidencia sanitizada; limpieza/rollback; STOP ante hallazgo. |
| R-30-13 | Confusión de entornos por falta de guardas automáticas en scripts/CLI | ALTO | Runbook/plan exigen verificación explícita; propuesta de guardas de código en fase autorizada; no hay guarda automática universal hoy. |
| R-30-14 | Hallazgos de Fase 3.0 tratados como resueltos sin evidencia real | MEDIO | Matriz §6 reserva «RESUELTO DOCUMENTALMENTE» solo para aspectos documentales; todos los remotos siguen pendientes. |

---

## 13. Pruebas y validaciones realizadas

Validaciones exclusivamente locales/documentales (sin build, sin tests de aplicación ejecutados en esta fase, sin operaciones remotas):

- Comprobación inicial: rama `feature/komanda-intelligence-dashboard`, HEAD `d90f011cce382a563be679e0263f504368a2ea54`, padre `304dff1`, 0 staged, único cambio previo informe Fase 3.0 con SHA-256 `ea2dd7fff5733e581f003426aa2a453430a0dc278083e52a4a51ec5c31316b1f` (preservado).
- Revisión de referencias obsoletas a `304dff1` en documentos listados; actualización solo en los documentos operativos que describían el estado consolidado; `304dff1` conservado solo como HEAD base histórico aclarado en `staging-requirements.md`, `staging-deployment-runbook.md` y `staging-validation-matrix.md`; informes históricos 2.3–2.8, manifiesto/auditoría 2.8, auditoría 2.7 y Fase 3.0 no alterados.
- Revisión de frases de «cambios locales pendientes de commit» en documentos operativos: retiradas/actualizadas a commit consolidado `d90f011`; documentación posterior a Fase 2.9 identificada como adiciones locales sin commit.
- Coherencia de estados: staging no desplegado; todos los checklists/rows de staging en `PENDIENTE`/`PENDIENTE STAGING`; **BACKUP STAGING: NO CONFIRMADO** y **RESTAURACIÓN STAGING: NO PROBADA** presentes en requirements, runbook, validation matrix, deployment, infra matrix, backup plan, env vars, testing, remediation.
- Modelos IA: verificado que la documentación mantiene `tencent/hy3:free` como default OpenRouter del adaptador, `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` como clasificación operativa y no default de experiencia, y IA deshabilitada por defecto.
- Revisión estática de scripts: inventario y riesgos documentados en §10; ningún script modificado.
- Verificación de ausencia de secretos/valores reales en documentos nuevos/modificados (escaneo de patrones de claves/tokens/JWT; sin coincidencias reales).
- Validación final de Git: `git diff --check` exit 0; `git status --short` solo documentación permitida dentro de `docs/intelligence-dashboard/`; 0 staged; sin cambios en código (`src/`, `supabase/functions/`), SQL (`supabase/migrations/`), configuración (`vercel.json`, `supabase/config.toml`, `package.json`, `.env.example`), scripts ni pruebas; HEAD continúa en `d90f011`; worktree IMAP intacto.
- No se ejecutó `npm run build` ni despliegues ni comandos remotos (conforme a Fase 3.0.1). Los resultados de pruebas de Fases 2.8/2.9 se conservan como antecedente documentado en `testing.md`; no se atribuyen pruebas reales a validaciones estáticas.

---

## 14. Estado Git

- Rama: `feature/komanda-intelligence-dashboard`.
- HEAD: `d90f011cce382a563be679e0263f504368a2ea54` (sin commits nuevos en esta fase).
- Sin archivos staged (`git diff --cached --name-only` vacío).
- Sin cambios en código, SQL, scripts, configuración ni pruebas.
- Cambios locales esperados: modificaciones documentales dentro de `docs/intelligence-dashboard/` (ver §4) y archivos nuevos de documentación (`staging-infrastructure-matrix.md`, `staging-backup-restore-plan.md`, `staging-environment-variables.md`, `staging-remediation-phase-3-0-1.md`), además del informe de Fase 3.0 preexistente sin rastrear y sin modificar.
- `staging-discovery-phase-3-0.md`: intacto (SHA-256 esperado conservado).
- Worktree IMAP `t3-ebf63ba5-669b82241fa51bd3`: rama `feat/imap-recepcion-produccion`, HEAD `e7dad3acc01483036b7ed3e579d2de7e91201a94`, 19 entradas de estado; no modificado.

---

## 15. Confirmación de ausencia de operaciones remotas

- No se realizaron operaciones Git de escritura remota (no commit, no stage, no push, no merge, no rebase, no PR).
- No se ejecutó ninguna operación Supabase remota (`link`, `db push`, `db reset`, `migration up`, `functions deploy`, `secrets set`, `projects create`, `db pull`, SQL remoto, Vault, `config push`).
- No se ejecutó ninguna operación Vercel remota ni DNS.
- No se crearon proyectos, usuarios, secretos ni recursos; no se modificaron integraciones externas.
- No se ejecutaron llamadas HTTP/IA/Auth remotas ni envíos de correo.
- No se ejecutó build ni despliegue.
- **Producción `rpcivoqkuwwkyfmqprcz` permanece intacta.**
- **Worktree IMAP permanece intacto.**
- No se modificaron servicios IA excluidos, clasificación operativa, prioridades/categorías/SLA/estados/asignaciones ni recepción de correo.

---

## 16. Dictamen

# **B. APTO CON OBSERVACIONES**

**Fundamento:** la documentación de staging quedó remediada y alineada al commit consolidado `d90f011`; se crearon matriz de infraestructura, plan de backup/restauración con controles anti-producción y doble confirmación humana, matriz de variables/secretos con ejemplos solo sintéticos, y plan de 10 puertas para Fase 3.1. Los hallazgos estrictamente documentales quedaron resueltos; sin embargo, **el entorno staging no está confirmado ni desplegado**, y los hallazgos H-30-01/02/03 (proyecto, backup/restauración, credenciales/usuarios), configuración IA/CORS/CSP/Auth/dominio, aislamiento de cron/integraciones y validación real permanecen pendientes y bloquean cualquier operación remota. **No se declara staging funcional ni entorno listo para producción.** Se requiere autorización explícita para iniciar la Puerta 1 de Fase 3.1.

**Estado de este informe:** documento local creado; sin commit/stage; producción intacta; IMAP intacto; sin operaciones remotas.
