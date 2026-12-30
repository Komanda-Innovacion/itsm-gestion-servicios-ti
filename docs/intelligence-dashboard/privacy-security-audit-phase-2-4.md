# Correcciones de auditoría — Fase 2.4

**Proyecto:** Komanda Intelligence Dashboard — privacidad, versionado, alertas y concurrencia
**Rama:** `feature/komanda-intelligence-dashboard`
**Commit base auditado (Fase 2.3):** `304dff12c8bdd43615f53929976678d714fbf5a9` (`304dff1`)
**Fecha:** 2026-12-29
**Carácter:** corrección local de hallazgos H-23-01 a H-23-07, refuerzo de pruebas H-23-08 y documentación H-23-09/H-23-10. Sin commits, sin operaciones remotas, sin migraciones aplicadas, sin despliegues, sin cambios de secretos/Vault y sin llamadas reales a proveedores IA.

---

## 1. Resumen ejecutivo

Se corrigieron todos los hallazgos de la auditoría de Fase 2.3 dentro del perímetro autorizado:

| Hallazgo | Severidad previa | Estado Fase 2.4 | Resumen de la corrección |
| --- | --- | --- | --- |
| H-23-01 | ALTO | **Corregido en código/migración local (no ejecutada)** | Payload sin `sanitizer_version` se registra como legacy `'1.0'`, nunca como `'2.0'`; mapeo explícito de transición y orden de despliegue documentado. |
| H-23-02 | ALTO | **Corregido y verificado localmente** | Aserciones Unicode reemplazan `\b` en nombres antes de verbos acentuados y tras “por”; pruebas de regresión sin fragmentos. |
| H-23-03 | MEDIO | **Corregido y verificado localmente** | `sanitizarErrorParaRegistro` nunca lanza ni invoca `toString`/getters hostiles; códigos técnicos controlados. |
| H-23-04 | MEDIO | **Corregido y verificado localmente** | Preserva IP/direcciones de red, no confunde monitor/proceso/profesiones con nombres y no confunde ticket/error con teléfono; teléfonos reales siguen protegidos. |
| H-23-05 | MEDIO | **Corregido en migración local (no ejecutada)** | Una alerta activa por interacción+tipo se actualiza al análisis vigente con evento de trazabilidad; alertas no justificadas se resuelven automáticamente conservando historial. |
| H-23-06 | MEDIO | **Corregido en migración local (no ejecutada)** | Reproceso con bloqueo `FOR UPDATE SKIP LOCKED`, omisión de `processing`, preservación de `attempts` en `pending`, cierre de jobs huérfanos y escenarios reproducibles. |
| H-23-07 | BAJO | **Corregido/documentado** | `NOTIFY pgrst, 'reload schema'`; comentarios y documentación de ventana de bloqueo/índice/orden seguro. |
| H-23-08 | BAJO | **Reforzado con pruebas y límites documentados** | Homóglifos Unicode en correos enmascarados; pruebas de límites residuales (nombre aislado, apodo desconocido, texto no latino, referencias implícitas) y datos técnicos preservados. |
| H-23-09 | INFORMATIVO | **Documentado, RLS sin cambios** | Se explicita diseño mono-organización y ausencia de validación real en BD/staging; no se afirma aislamiento multi-tenant. |
| H-23-10 | INFORMATIVO | **Documentado, hook sin cambios** | Uso de `SKIP_VERSION_BUMP=1` para commits técnicos y advertencia sobre archivos de versión. |

**Dictamen final:** **APTO PARA CONTINUAR A VALIDACIÓN EN STAGING** (correcciones implementadas y validadas localmente), **NO APTO PARA PRODUCCIÓN** hasta ejecutar la migración y los escenarios SQL en un entorno autorizado (local efímero/staging), validar RLS/JWT reales, concurrencia y proveedor de pruebas. No se ejecutó ninguna migración ni operación remota en esta fase.

---

## 2. Fase 0 — Verificación inicial

| Comprobación | Resultado |
| --- | --- |
| Rama | `feature/komanda-intelligence-dashboard` |
| HEAD | `304dff12c8bdd43615f53929976678d714fbf5a9` (`304dff1`) — coincide con commit base esperado |
| Estado inicial | Solo `?? docs/intelligence-dashboard/privacy-security-audit-phase-2-3.md` (informe previo intacto) |
| Commits respecto a `origin` | 3 commits locales adelante (`5fab5e9`, `c7ae3b4`, `304dff1`); no se creó ningún commit nuevo |
| Informe Fase 2.3 | Leído y mantenido sin cambios |
| Archivos de implementación | Revisados (`sanitizacion-ia.ts`, `customer-experience.ts`, processors, migración, pruebas, docs) |
| Worktree IMAP | `t3-ebf63ba5-669b82241fa51bd3` en rama `feat/imap-recepcion-produccion`; **HEAD actual `3a61d19`**, con cambios locales propios sin tocar por esta fase |

### Nota sobre el worktree IMAP

La auditoría Fase 2.3 documentó `3678dec`; una referencia anterior mencionaba `d255abf`. Al verificar el estado actual el worktree IMAP está en **`3a61d19` (`fix(estadisticas): calcular SLA real por poliza y cuenta`)**, que es el HEAD actual de esa rama y de `main`; `3678dec` y `d255abf` aparecen como commits anteriores en el historial. La discrepancia de identificador se debe a que el worktree tiene commits/cambios propios actualizados fuera de esta fase. **Esta fase no escribió, cambió de rama ni ejecutó comandos mutantes en ese worktree.**

---

## 3. Cambios realizados

### 3.1 Código

- `supabase/functions/_shared/sanitizacion-ia.ts`
  - Constante `SANITIZER_VERSION_LEGACY = "1.0"` para representar procesadores previos.
  - Correo con soporte Unicode (`\p{L}\p{N}`) para detectar homóglifos cirílicos/griegos.
  - `RE_DIRECCION_CONTEXTO` con lookahead negativo para no capturar `dirección de red/IP/MAC/web/URL/correo/memoria`.
  - `esContextoDeSerie` ampliado a `error/código/incidente/evento/id/identificador`; nueva `esContextoDeSerieParaNumero` evalúa el prefijo inmediato antes del número (`Contacto para el ticket 1234567`).
  - `PALABRAS_NO_NOMBRE` ampliado con profesiones/roles (`desarrollador`, `contador`, etc.) y términos técnicos (`monitor`, `proceso`, `agente`, etc.).
  - `RE_NOMBRE_CONTEXTO_REPORTE` y `RE_NOMBRE_DESPUES_DE` con aserciones Unicode explícitas (`(?![A-Za-zÁÉÍÓÚÑáéíóúñü])`) en lugar de `\b` final.
- `supabase/functions/_shared/customer-experience.ts`
  - Reexporta `SANITIZER_VERSION_LEGACY`.
  - `sanitizarErrorParaRegistro` endurecido: `try/catch` total, no invoca `toString/valueOf` de objetos no-Error, maneja getters `message` que lanzan, `null/undefined`, primitivos no serializables y códigos técnicos controlados.
- `supabase/functions/process-customer-interaction/index.ts` y `supabase/functions/intelligence-copilot/index.ts`
  - Sin cambios funcionales adicionales requeridos: sus wrappers seguros ya capturan excepciones y ahora `sanitizarErrorParaRegistro` garantiza no propagar excepciones.

### 3.2 Migración SQL local (NO EJECUTADA)

`supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`

- H-23-01: fallback de `sanitizer_version` ausente a `'1.0'` legacy; prompt/esquema usan versión del trabajo o `'1.0'`; comparaciones con `IS DISTINCT FROM`; DEFAULT `'1.0'` en análisis y jobs.
- H-23-05: ciclo de vida de alertas:
  - alerta activa por interacción+tipo se actualiza en sitio (`analysis_id`, severidad, título, descripción, evidencia, recomendación) y registra evento `updated` con versiones/analysis anterior y nuevo;
  - alertas activas no justificadas pasan a `resolved` con `resolved_at` y evento `motivo=alerta_obsoleta_por_reprocesamiento`;
  - alertas cerradas históricas no se borran ni reabren; si una nueva versión justifica el tipo se crea alerta activa con clave versionada por `analysis_id`; no se duplica si ya refleja el mismo análisis;
  - retorno incluye `alerts_updated` y `alerts_obsolete` además de `alerts_inserted`.
- H-23-06:
  - `registrar_customer_interaction` cierra jobs `pending/error` huérfanos cuando ya existe análisis vigente (`Análisis vigente ya disponible`), sin tocar `processing` ni `dead_letter`.
  - `reprocesar_customer_experience`: selecciona candidatos, bloquea primero el job con `FOR UPDATE SKIP LOCKED` (mismo orden que completar/fallar), luego la interacción; omite `processing`; en `pending` conserva `attempts`; reinicia `attempts=0` solo al reencolar `completed/error/dead_letter` explícitamente y con bloqueo; `ON CONFLICT` tiene guarda `status <> 'processing'`; devuelve `omitidos_ocupados`.
- H-23-07: `NOTIFY pgrst, 'reload schema';` al final; comentarios de cabecera sobre transición de versiones, ventana controlada por `DROP/ADD CONSTRAINT` y estrategia de índices (la restricción única crea el índice nuevo; no se agregan índices redundantes).
- RLS/privilegios: sin cambios de diseño.

### 3.3 Pruebas

- `tests/sanitizacionIA.test.ts`: bloque nuevo Fase 2.4 con H-23-02, H-23-03, H-23-04 y H-23-08.
- `tests/customerExperiencePrivacyVersioning.test.ts` (nuevo): contrato SQL/TS de H-23-01 (escenarios A–G), H-23-05, H-23-06 y H-23-07.
- `tests/sql/customer-experience/`:
  - `README.md`
  - `escenarios_versionado_h23_01.sql`
  - `escenarios_concurrencia_h23_06.sql`
  - Escenarios reproducibles para local efímero/staging; **no ejecutados** en esta fase.

### 3.4 Documentación actualizada

- `docs/intelligence-dashboard/deployment.md`
- `docs/intelligence-dashboard/staging-deployment-runbook.md`
- `docs/intelligence-dashboard/data-model.md`
- `docs/intelligence-dashboard/architecture.md`
- `docs/intelligence-dashboard/security-and-privacy.md`
- `docs/intelligence-dashboard/testing.md`
- `docs/intelligence-dashboard/privacy-pseudonymization-proposal.md`
- **Nuevo:** `docs/intelligence-dashboard/privacy-security-audit-phase-2-4.md` (este informe)
- `docs/intelligence-dashboard/privacy-security-audit-phase-2-3.md` permanece intacto.

---

## 4. Detalle por hallazgo

### H-23-01 — Integridad del versionado

- **Problema:** fallback SQL certificaba `sanitizer_version='2.0'` para payload antiguo sin el campo.
- **Solución:** fallback explícito a legacy `'1.0'`; nunca se usa `v_target_sanitizer` como sustituto de una versión no declarada. El histórico pre-migración queda con DEFAULT `'1.0'`; un análisis `'1.0'` o sin versión no es vigente para la versión objetivo `'2.0'` y queda listado por `customer_experience_analyses_obsoletas`.
- **Compatibilidad gradual:** Edge nueva + esquema viejo es compatible (campo extra ignorado; al migrar, análisis producidos con sanitizador 2.0 antes de migrar quedarán `'1.0'` por DEFAULT y se reprocesarán de más, coste no fuga). Edge vieja + esquema nuevo queda `'1.0'` legacy y reprocesable. Orden seguro documentado en `deployment.md`/runbook: pausar IA, desplegar funciones nuevas, aplicar migración, reactivar.
- **Pruebas A–G:** cubiertas en `tests/customerExperiencePrivacyVersioning.test.ts` (contrato SQL/TS) y escenarios SQL en `escenarios_versionado_h23_01.sql`.
- **Limitación:** la migración no se ejecutó; el comportamiento dinámico de PostgreSQL queda pendiente de staging/local efímero.

### H-23-02 — Regex y nombres con acentos

- `RE_NOMBRE_CONTEXTO_REPORTE` y `RE_NOMBRE_DESPUES_DE` usan lookarounds Unicode explícitos.
- Casos verificados: `"Zulema reportó la falla"`, `"Reportado por José"`, `"José reportó el problema"`, `"María informó la incidencia"`, `"El problema fue reportado por Ángel"`, además de minúsculas (`"zulema informó..."`). Todos enmascaran a `[NOMBRE]` sin fragmentos residuales (`expect(salida).not.toMatch(/\[NOMBRE\][A-Za-z...]/)`).

### H-23-03 — Sanitización de errores

- `sanitizarErrorParaRegistro` captura toda excepción, no convierte objetos arbitrarios a string y devuelve códigos controlados:
  - objeto con `toString/valueOf` que lanza u objeto sin prototipo → `error_sanitizado:valor_no_soportado`;
  - `Error` con getter `message` que lanza → `error_sanitizado:error_interno_sanitizacion`;
  - `null`/`undefined`/símbolo/función/`BigInt` → `error_sanitizado:sin_detalle`;
  - string/`Error` estándar se sanitizan y truncan; nunca se propaga excepción.
- Los wrappers de ambas Edge Functions quedan cubiertos por esta garantía.

### H-23-04 — Falsos positivos y texto técnico

- `"La dirección de red es 192.168.1.10"` preserva IP sin `[DIRECCION]`.
- `"El monitor reporta una falla"` y `"El proceso reporta un error"` preservan texto sin `[NOMBRE]`.
- `"Soy desarrollador..."` y `"Soy contador..."` no disparan fail-closed ni se marcan como nombre.
- `"Contacto para el ticket 1234567"` y `"El error 1234567 aparece en el log"` preservan número sin `[TELEFONO]`.
- Teléfonos reales de 7–9 dígitos con contexto (`"Mi teléfono es 5512345678"`, `"Llámame al 1234567"`) siguen enmascarados.
- No hubo regresiones en las pruebas previas de PII.

### H-23-05 — Alertas obsoletas

- Modelo: una alerta activa por interacción + tipo; `dedupe_key` base único se mantiene para la vida activa. La alerta activa se actualiza al análisis vigente y los eventos registran `analysis_id_anterior/nuevo` y versiones anterior/nueva. Las alertas activas que dejan de estar justificadas se resuelven automáticamente con evento y motivo. Las cerradas históricas se conservan; si una versión nueva justifica nuevamente el tipo, se crea una alerta activa con clave versionada por `analysis_id`, evitando duplicados para el mismo análisis. El feed ya no muestra evidencia vieja en una alerta activa.
- **Pruebas:** contrato SQL en `customerExperiencePrivacyVersioning.test.ts` y escenario v1→v2→v3 en `escenarios_versionado_h23_01.sql`; comportamiento transaccional pendiente de ejecución real en staging/local efímero.

### H-23-06 — Concurrencia y reprocesamiento

- Se resuelve la carrera de `reprocesar_customer_experience`: orden de bloqueo consistente (job → interacción), `FOR UPDATE SKIP LOCKED`, omisión de `processing`, no reset de `attempts` en `pending`, guardas en `ON CONFLICT`, cierre de jobs huérfanos en `registrar_customer_interaction`, sin tocar `dead_letter` salvo petición explícita.
- **Escenarios A–F:** documentados en `tests/sql/customer-experience/escenarios_concurrencia_h23_06.sql` (worker vs admin, dos reprocesos, dos workers, reintento bloqueado, dead-letter, fallo transaccional). Contrato SQL verificado estáticamente en pruebas; ejecución concurrente real pendiente de Postgres local efímero/staging.

### H-23-07 — Migración y recarga de esquema

- `NOTIFY pgrst, 'reload schema'` agregado al final de la migración.
- Documentado el bloqueo de `DROP/ADD CONSTRAINT` y la necesidad de ventana controlada; la restricción única crea el índice único nuevo sin índices redundantes; verificación de duración/bloqueo y recarga de PostgREST queda para staging.

### H-23-08 — Pruebas de límites residuales

- Correos con homóglifos Unicode en dominio/local ahora se enmascaran completos como `[CORREO]`.
- Pruebas sintéticas documentan límites residuales aceptados: nombre desconocido aislado (`Zxqv`), apodo desconocido aislado (`Tito`), texto no latino (`Иван`), referencias implícitas (`El usuario reportó...`) no son identificadas como nombre; nombres en minúsculas con contexto sí se enmascaran; IPv4/IPv6, error 500, ticket, versión, puerto y ruta se preservan.
- Se documenta explícitamente que **no hay anonimización completa**.

### H-23-09 — RLS

- No se modificó RLS, políticas ni privilegios.
- Documentado en `security-and-privacy.md` y `architecture.md`: diseño mono-organización sin `organization_id`/tabla de organizaciones; no existe aislamiento multi-tenant; no hubo validación real en base de datos/staging (solo revisión estática).

### H-23-10 — Hook pre-commit

- No se ejecutó ni modificó el hook.
- Documentado en `deployment.md`: `SKIP_VERSION_BUMP=1 git commit ...` para commits técnicos evita que `bump-version.sh minor` añada `VERSION`, `index.html`, `src/components/layout/AppSidebar.tsx` y `CHANGELOG.md`; revisar staged antes de commitear. No se crearon commits en esta fase.

---

## 5. Validaciones locales y comparación con Fase 2.3

### 5.1 Resultados exactos Fase 2.4

| Validación | Comando | Resultado |
| --- | --- | --- |
| Módulos específicos + contrato | `npx vitest run tests/sanitizacionIA.test.ts tests/customerExperience.test.ts tests/customerExperiencePrivacyVersioning.test.ts` | **86/86 pasaron** (3 archivos) |
| Suite completa | `npx vitest run` | **631 pasaron / 2 fallos preexistentes** (633 total): `tests/ticketEmailTemplates.test.ts` (URL base) y `tests/transferService.test.ts` (orden) |
| Build | `npm run build` | **Exitoso** |
| TypeScript | `npx tsc -p tsconfig.app.json --noEmit` | **128 errores preexistentes**, **0 en archivos auditados**; exit 2 por errores ajenos |
| Lint | `npm run lint` | **2 errores preexistentes** en `src/pages/AuditDashboard.tsx:486,520`; **0 errores/warnings nuevos en archivos modificados/nuevos**; exit 1 por errores ajenos |
| Deno check | `deno check --no-lock` sobre `sanitizacion-ia.ts`, `customer-experience.ts`, `ai-proveedores.ts`, procesador y copiloto (contenedor con repo `:ro`) | **exit 0** |

No se ocultaron ni corrigieron los 2 fallos preexistentes ni los 128 errores TypeScript / 2 errores lint ajenos al perímetro.

### 5.2 Comparación con la línea base Fase 2.3

| Métrica | Fase 2.3 | Fase 2.4 | Diferencia |
| --- | --- | --- | --- |
| Pruebas aprobadas | 614 | **631** | +17 nuevas |
| Fallos preexistentes | 2 | 2 | Sin cambio |
| Total pruebas | 616 | 633 | +17 |
| TypeScript | 128 errores (0 auditados) | 128 (0 auditados) | Sin cambio |
| Lint errores | 2 (AuditDashboard) | 2 (AuditDashboard) | Sin cambio |
| Build | Exitoso | Exitoso | Sin cambio |
| Deno check | exit 0 | exit 0 | Sin cambio |

Las 17 pruebas nuevas corresponden a 4 pruebas en `tests/sanitizacionIA.test.ts` y 13 en `tests/customerExperiencePrivacyVersioning.test.ts`.

---

## 6. Diseño de versionado, alertas y concurrencia (resumen)

### 6.1 Transición de versiones

- Versión objetivo configurada: `2.0` (`knowledge_config` + `SANITIZER_VERSION`).
- Versión legacy: `'1.0'` (`SANITIZER_VERSION_LEGACY`).
- Histórico y payload sin `sanitizer_version` → `'1.0'` (nunca `'2.0'`).
- Un análisis solo es vigente si coinciden prompt, esquema y sanitizador objetivos.
- Orden seguro: pausar IA → desplegar Edge Functions nuevas → aplicar migración → verificar → reactivar IA. Si se migra primero, mantener IA pausada y verificar que los análisis de la ventana quedaron `'1.0'`.
- Reproceso explícito: `customer_experience_analyses_obsoletas` detecta; `reprocesar_customer_experience` reencola controlado; `dead_letter` solo con bandera explícita.

### 6.2 Alertas

- Activa: `new`, `acknowledged`, `in_progress`. Se actualiza al análisis vigente y registra evento con versiones anterior/nueva.
- No justificada por el análisis vigente: pasa a `resolved` con `resolved_at` y evento de auditoría.
- Histórica cerrada (`resolved`, `dismissed`): se conserva; si nueva versión vuelve a justificar, se crea alerta activa con clave versionada por análisis; no se duplica para el mismo análisis.
- No se borran alertas/eventos; no se conserva evidencia obsoleta en una alerta activa.

### 6.3 Concurrencia

- Claim de workers existente con `FOR UPDATE SKIP LOCKED` no se modificó.
- Reproceso administrativo bloquea job y luego interacción, omite `processing`, respeta locks, conserva intentos de `pending` y evita dobles reprocesos simultáneos.
- `registrar_customer_interaction` cierra jobs pendientes/error cuando ya existe análisis vigente.
- Ejecución concurrente real queda pendiente de PostgreSQL local efímero/staging.

---

## 7. Servicios excluidos y estado Git

- **Servicios excluidos sin cambios:** `ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket`, `receive-ticket-email`, `classifyWithAI`, `calculate_ticket_priority`, `telemetria.ts` y `ai-proveedores.ts`.
- **Sin cambios operativos:** clasificación, prioridades, categorías, SLA, estados o recepción de correo.
- **Git:** rama `feature/komanda-intelligence-dashboard` en `304dff1`; **sin commits nuevos**; 3 commits adelante de `origin`; working tree con modificaciones locales y archivos nuevos de esta fase sin stage/commit.
- **Sin operaciones remotas:** no `git push`, no merge, no PR, no `db reset`, no `db push`, no migración/SQL remoto, no despliegue de Edge Functions, no secretos/Vault, no proveedores reales.
- **Worktree IMAP:** verificado en `3a61d19` con sus cambios locales propios intactos; esta fase no lo modificó.

---

## 8. Riesgos residuales y pendientes

1. **Migración SQL no ejecutada:** todo el comportamiento transaccional de versionado, alertas y concurrencia está verificado estáticamente y por contrato de texto; falta ejecutarlo en PostgreSQL local efímero o staging con fixtures y probar concurrencia real (sesiones simultáneas), planes de bloqueo y `NOTIFY pgrst`.
2. **RLS sin validación real:** no se ejecutaron pruebas con JWT/roles reales; el diseño es mono-organización y no multi-tenant. Requiere validación en staging.
3. **Límites del sanitizador:** nombres desconocidos aislados sin contexto, apodos fuera del léxico, texto no latino, referencias implícitas y patrones no convencionales pueden no detectarse; la capa es heurística, no anonimización completa ni NER.
4. **Alertas:** el comportamiento transaccional ante reprocesamiento de versiones y cierres humanos debe validarse en base real; el conteo `alerts_inserted` puede ser 0 en actualizaciones de alerta activa (los campos nuevos informan `alerts_updated`/`alerts_obsolete`).
5. **Proveedores IA:** sin llamadas reales; timeout/fallback/concurrencia de proveedor pendientes de staging.
6. **Preexistentes fuera de alcance:** 2 fallos Vitest (`ticketEmailTemplates.test.ts`, `transferService.test.ts`), 128 errores TypeScript y 2 errores lint en `AuditDashboard.tsx` se mantienen sin tocar.
7. **P21-01:** servicios IA excluidos siguen sin cobertura de sanitización de esta capa por restricción de alcance.

---

## 9. Dictamen final

# **APTO PARA STAGING (NO APTO PARA PRODUCCIÓN AÚN)**

Las correcciones de H-23-01 a H-23-07 están implementadas localmente y las pruebas H-23-08/09/10 están reforzadas/documentadas; las validaciones locales reproducen y mejoran la línea base sin nuevos errores en archivos auditados. La aprobación para producción queda condicionada a ejecutar la migración y los escenarios SQL en un entorno autorizado (local efímero/staging), validar concurrencia, RLS/JWT reales, recarga PostgREST y un proveedor IA de pruebas con autorización explícita.

Fin de la Fase 2.4. No se inició staging ni producción; se espera autorización explícita para cualquier fase posterior.
