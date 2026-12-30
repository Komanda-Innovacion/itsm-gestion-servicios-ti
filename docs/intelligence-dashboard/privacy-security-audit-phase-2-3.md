# Auditoría técnica independiente — Fase 2.3

**Proyecto:** Komanda Intelligence Dashboard — Privacidad, versionado, integridad SQL y seguridad
**Commit auditado:** `304dff12c8bdd43615f53929976678d714fbf5a9`
**Rama auditada:** `feature/komanda-intelligence-dashboard`
**Fecha:** 2026-12-29
**Carácter:** auditoría independiente, exclusivamente local y de solo lectura. No se modificó código, migraciones, configuración, secretos ni documentación existente; no se ejecutaron operaciones remotas, `db reset`, `db push`, migraciones, despliegues, llamadas reales a proveedores IA, push, merge ni PR. No se modificó la rama ni el worktree IMAP. Único archivo creado: `docs/intelligence-dashboard/privacy-security-audit-phase-2-3.md`.

---

## 1. Resumen ejecutivo

El commit `304dff1` implementa correctamente la mayor parte de la Fase 2.2 dentro del perímetro autorizado: los dos flujos de inteligencia (`process-customer-interaction` e `intelligence-copilot`) solo llaman al proveedor con mensajes sanitizados, los wrappers de telemetría capturan excepciones no controladas, el sanitizador v2.0 cubre los casos del corpus de pruebas y la migración local de versionado es coherente en su diseño general.

Sin embargo, la auditoría independiente encontró **dos hallazgos de severidad ALTA** y varios de severidad MEDIA/BAJA que impiden considerar la corrección lista para staging:

1. **H-23-01 (ALTO) — Mislabelling de versión del sanitizador por orden de despliegue:** la migración asigna `sanitizer_version = 2.0` cuando el payload no trae el campo (`COALESCE(..., v_target_sanitizer, '1.0')`), y el procedimiento documentado aplica la migración **antes** de desplegar las Edge Functions. Durante esa ventana, el procesador v1.0 (sanitizador 1.0) guarda análisis etiquetados como `2.0`, que luego se consideran vigentes y no se reprocesan. Es una inconsistencia de integridad de versionado/privacidad.
2. **H-23-02 (ALTO) — Falso negativo en el contexto de nombres con verbos acentuados:** `RE_NOMBRE_CONTEXTO_REPORTE` usa `\b` tras verbos terminados en vocal acentuada (`reportó`, `informó`, etc.). En JavaScript `ó` no es carácter de palabra, por lo que `\b` falla y nombres desconocidos antes de esos verbos quedan sin enmascarar con `ok: true`. Además `RE_NOMBRE_DESPUES_DE` enmascara parcialmente nombres acentuados (`José` → `[NOMBRE]é`). Este patrón era precisamente uno de los falsos negativos que P21-02 pretendía corregir.

También se hallaron: fallo de robustez en `sanitizarErrorParaRegistro` que puede abrir una ruta de log crudo en `conTelemetriaEdge` (MEDIO), falsos positivos y truncamiento de contenido técnico en reglas contextuales del sanitizador (MEDIO), alertas obsoletas tras reprocesar análisis con nueva versión por `dedupe_key` sin versión (MEDIO), y riesgo de carrera/reinicio de intentos en `reprocesar_customer_experience` (MEDIO).

Las validaciones locales reproducen la línea base reportada: **614 pruebas aprobadas / 2 fallos preexistentes**, build correcto, **128 errores TypeScript preexistentes** (0 en archivos auditados), **2 errores lint preexistentes** en `AuditDashboard.tsx` (0 nuevos en archivos auditados) y Deno check exit 0.

**Dictamen final: NO APTO** para avanzar a staging/producción hasta corregir H-23-01 y H-23-02 y revisar los hallazgos medios. La protección local del perímetro es buena, pero la corrección de P21-02 y la integridad del versionado P21-03 no están cerradas técnicamente.

---

## 2. Alcance y perímetro respetado

Se auditó exclusivamente el trabajo de la Fase 2.2 contenido en `304dff1`:

- `supabase/functions/_shared/sanitizacion-ia.ts`
- `supabase/functions/_shared/customer-experience.ts`
- `supabase/functions/process-customer-interaction/index.ts`
- `supabase/functions/intelligence-copilot/index.ts`
- `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`
- `tests/sanitizacionIA.test.ts`, `tests/customerExperience.test.ts`
- documentación de `docs/intelligence-dashboard/`
- `.githooks/pre-commit` y `scripts/bump-version.sh` (análisis del hook)

**Servicios excluidos no modificados:** `ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket`, `receive-ticket-email`, `classifyWithAI`, `calculate_ticket_priority`, `telemetria.ts` y `ai-proveedores.ts` (0 archivos modificados en el rango `c7ae3b4..304dff1`).

---

## 3. Commit auditado y estado del repositorio

| Comprobación | Resultado |
| --- | --- |
| Rama actual | `feature/komanda-intelligence-dashboard` |
| HEAD | `304dff12c8bdd43615f53929976678d714fbf5a9` (`304dff1`) |
| Working tree | Limpio al iniciar la auditoría (`git status` sin cambios) |
| Commits pendientes de push | 3 commits locales (`5fab5e9`, `c7ae3b4`, `304dff1`) adelante de `origin/feature/komanda-intelligence-dashboard` |
| Archivos del commit | 17 archivos (5 código/pruebas + 1 migración + 10 documentación + 1 informe 2.1) |
| Servicios excluidos en el rango | 0 cambios |
| Worktree IMAP | `feat/imap-recepcion-produccion` con cambios locales propios y HEAD `3678dec`; no fue tocado por esta auditoría |
| Archivo creado en esta auditoría | Solo `docs/intelligence-dashboard/privacy-security-audit-phase-2-3.md` |

No se ejecutaron comandos que muten el repositorio, salvo la creación de este informe y artefactos ignorados de `npm run build` (`dist/`).

---

## 4. Metodología y nivel de verificación

- **Revisión estática** de código TypeScript/Deno, migraciones SQL base y nueva, políticas RLS, `GRANT`/`REVOKE`, `SECURITY DEFINER`, `search_path`, documentación de despliegue y hook de Git.
- **Sondas exploratorias locales con Node** sobre el sanitizador v2.0 y `sanitizarErrorParaRegistro`, exclusivamente con cadenas sintéticas; sin datos reales y sin red.
- **Validaciones locales no destructivas:** Vitest del módulo, suite completa, build, TypeScript, lint y `deno check --no-lock` en contenedor con el repositorio montado en solo lectura.
- **No ejecutado por restricción expresa:** migración SQL (ni en PostgreSQL local/efímero), `db reset`, `db push`, SQL remoto, despliegues, JWT/RLS reales, `pg_cron`/`pg_net`, proveedores IA reales.

Niveles usados en el informe:

- **Verificado localmente:** ejecutado con evidencia reproducible en este entorno.
- **Revisado estáticamente:** inferido de código/SQL/documentación sin ejecutar la base de datos.
- **No verificable sin base de datos:** requiere PostgreSQL/Supabase real (restricciones, RLS, concurrencia, migración).
- **Pendiente de staging:** requiere proyecto independiente, credenciales y autorización.
- **Pendiente de producción:** requiere staging validado, respaldo/rollback y autorización explícita.

---

## 5. Hallazgos clasificados por criticidad

### H-23-01 — ALTO — Mislabelling de `sanitizer_version` si la migración se aplica antes de desplegar las Edge Functions

- **Nivel:** Revisado estáticamente (no ejecutado contra BD).
- **Ubicación:** `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql:354-356`; orden documentado en `docs/intelligence-dashboard/deployment.md:41-55` y `docs/intelligence-dashboard/staging-deployment-runbook.md:172-230`.
- **Descripción:** en `completar_customer_interaction_job`, si el payload no contiene `sanitizer_version` —como ocurre con la Edge Function anterior a Fase 2.2—, el SQL usa `v_target_sanitizer` (`2.0` desde `knowledge_config`) como valor por defecto:
  ```sql
  v_sanitizer_version := COALESCE(NULLIF(p_analysis->>'sanitizer_version', ''), v_target_sanitizer, '1.0');
  ```
  El procedimiento documentado aplica la migración (paso 2 / paso 4) y después despliega las funciones (paso 3 / paso 5). Durante esa ventana, trabajos procesados por el código v1.0 (sanitizador 1.0) quedan guardados como `sanitizer_version = '2.0'`. El registro de interacciones (`registrar_customer_interaction`, líneas 223-230) considera vigente cualquier análisis con las versiones objetivo, por lo que esos análisis no se volverán a reprocesar y quedarán falsamente certificados como producidos con el sanitizador v2.0.
- **Escenario:** despliegue real siguiendo `deployment.md` o el runbook de staging; mensajes capturados en la ventana migración→funciones (o si el despliegue de funciones falla y queda la versión antigua activa) contienen PII que el sanitizador v1.0 no detecta y quedan etiquetados como v2.0.
- **Evidencia estática:** el fallback usa la versión objetivo en lugar de una versión legacy explícita (`'1.0'`) o rechazo; las funciones viejas envían `prompt_version`/`schema_version` pero no `sanitizer_version` (ver `c7ae3b4:supabase/functions/process-customer-interaction/index.ts`).
- **Recomendación:** cambiar el fallback de `sanitizer_version` a `'1.0'` (versión legacy) o exigir el campo en payloads nuevos, y documentar/ordenar el despliegue para eliminar la ventana (por ejemplo, desplegar primero las funciones nuevas o pausar el procesamiento durante la migración; validar ambos órdenes en staging).

### H-23-02 — ALTO — Falso negativo y enmascarado parcial de nombres con verbos acentuados (`\b` Unicode)

- **Nivel:** Verificado localmente con sondas sintéticas.
- **Ubicación:** `supabase/functions/_shared/sanitizacion-ia.ts:340-351`.
- **Descripción:** `RE_NOMBRE_CONTEXTO_REPORTE` construye `...${VERBOS_REPORTE}\\b` con flag `u`. En JavaScript `\w`/`\b` son ASCII: una vocal acentuada como `ó` no es carácter de palabra, por lo que `\b` tras `reportó`, `informó`, `solicitó`, `pidió`, `llamó`, `contactó`, `respondió`, `confirmó`, `mencionó`, `manifestó`, `expresó`, `reclamó`, `envió` o `firmó` no encuentra límite. El contexto de reporte no se aplica y el nombre desconocido queda sin enmascarar con `ok: true`.
  `RE_NOMBRE_DESPUES_DE` (`...por\\s+([A-Z...][a-z...]+)\\b`) tiene el mismo problema y además retrocede el último carácter acentuado, produciendo un enmascarado parcial.
- **Evidencia local (sondas sintéticas):**
  ```text
  "Zulema reportó la falla"      => ok:true, "Zulema reportó la falla"   (sin [NOMBRE])
  "zulema reportó la falla"      => ok:true, "zulema reportó la falla"   (sin [NOMBRE])
  "Zulema informó el problema"   => ok:true, "Zulema informó el problema"
  "Zulema reporta la falla"      => ok:true, "[NOMBRE] reporta la falla" (solo variante sin acento)
  "Reportado por José"           => ok:true, "Reportado por [NOMBRE]é"   (parcial)
  "Registrado por José reportado por Zulema" => "Registrado por [NOMBRE]é reportado por [NOMBRE]"
  ```
- **Impacto:** nombres poco comunes o desconocidos en construcción frecuente en español (“X reportó…”, “X informó…”) llegan sin sanitizar al proveedor. Las pruebas añadidas en Fase 2.2 no lo detectaron porque usaban nombres ya incluidos en el diccionario (`Brayan`, `Juanito`, `Pepe`, `Lupita`), que se enmascaran por la lista y no por el contexto.
- **Recomendación:** sustituir `\b` final por una aserción Unicode negativa (`(?![A-Za-zÁÉÍÓÚÑáéíóúñü])`) en `RE_NOMBRE_CONTEXTO_REPORTE` y `RE_NOMBRE_DESPUES_DE`, y añadir pruebas con nombres desconocidos (`Zulema`, `Ximena` no listados, `José` acentuado) antes de verbos con y sin acento.

### H-23-03 — MEDIO — `sanitizarErrorParaRegistro` puede lanzar y permitir que `conTelemetriaEdge` registre un mensaje crudo

- **Nivel:** Verificado localmente con sonda sintética.
- **Ubicación:** `supabase/functions/_shared/customer-experience.ts:775-782`; wrappers en `process-customer-interaction/index.ts:504-515` e `intelligence-copilot/index.ts:374-385`.
- **Descripción:** `sanitizarErrorParaRegistro` hace `error instanceof Error ? error.message : String(error ?? "")` sin `try/catch`. Un valor no-Error con `toString` que lance (o con prototipo nulo) hace lanzar la función. En el `catch` de `manejarProcesadorSeguro`/`manejarCopilotoSeguro`, esa nueva excepción escaparía del wrapper hacia `conTelemetriaEdge`, cuyo `catch` registra `error.message` crudo en el evento `edge_function_error`.
- **Evidencia local:**
  ```text
  sanitizarErrorParaRegistro({ toString() { throw new Error("PII secreta"); } })
  => THREW: PII secreta
  ```
- **Impacto:** ruta degradada de fail-open en logs si un error inesperado no es `Error` estándar o si un getter falla; el mensaje de la excepción podría contener PII y llegar a logs/telemetría. En la práctica las fuentes habituales lanzan `Error`/`TypeError`, por lo que la explotación es limitada, pero contradice el requisito de fail-closed en logging.
- **Recomendación:** envolver la extracción de texto en `try/catch` y devolver un código genérico (`error_sanitizado:error_interno_sanitizacion`) si falla; añadir prueba con `toString` que lanza y con `Object.create(null)`.

### H-23-04 — MEDIO — Falsos positivos y truncamiento de contenido técnico en reglas contextuales del sanitizador

- **Nivel:** Verificado localmente con sondas sintéticas.
- **Ubicaciones:** `sanitizacion-ia.ts:102-105` (`RE_TELEFONO_CONTEXTO`), `:159-160` (`RE_DIRECCION_CONTEXTO`), `:633-652` (`sanitizarTelefonos`), `:793-817` (`tieneSospechaPersonalNoResuelta`).
- **Evidencia:**
  - `"La dirección de red es 192.168.1.10"` → `"La dirección [DIRECCION].168.1.10"` (el regex contextual corta en el primer punto y deja la IP truncada/inconsistente).
  - `"El monitor reporta error 500"` → `"El [NOMBRE] reporta error 500"`; `"El proceso reporta lentitud"` → `"El [NOMBRE] reporta lentitud"`; `"El agente reporta error"` → `"El [NOMBRE] reporta error"` (la lista de exclusión no cubre `monitor`, `proceso`, `dispositivo`, `agente`).
  - `"El error 1234567 aparece en el log"` → `"El error [TELEFONO] aparece en el log"` (identificador técnico de 7–9 dígitos enmascarado como teléfono).
  - `"Contacto para el ticket 1234567 del cliente"` → `"Contacto para el ticket [TELEFONO] del cliente"`: el callback de `RE_TELEFONO_CONTEXTO` evalúa `esContextoDeSerie(antes)` sobre el texto anterior al inicio de toda la coincidencia (la palabra clave), no sobre el texto inmediatamente anterior al número; por eso no detecta `ticket` intermedio.
  - `"Soy desarrollador y necesito acceso"` y `"Soy contador y requiero soporte"` → `{ ok: false, codigo: "residuo_sensible_detectado" }` (fail-closed excesivo por `tieneSospechaPersonalNoResuelta`: cualquier token desconocido tras `soy` se considera identidad no resuelta).
  - `"Mi teléfono es por definir"` → `residuo_sensible_detectado` (decisión conservadora, pero afecta mensajes legítimos).
- **Impacto:** degradación de utilidad, pérdida de contexto técnico y exclusiones innecesarias de interacciones; el truncado de la IP deja una salida inconsistente. No es fuga de PII, pero afecta calidad de análisis y puede aumentar falsos positivos en producción.
- **Recomendación:** acotar la regla de `dirección` para no capturar direcciones técnicas/IP (o excluir `red`, `IP`, `correo electrónico`), evaluar `esContextoDeSerie` antes del número (no antes de la coincidencia completa), ampliar la lista de términos no-nombre (`monitor`, `proceso`, `dispositivo`, `agente`) y permitir roles tras `soy` sin activar fail-closed salvo contexto de identidad explícito.

### H-23-05 — MEDIO — Alertas obsoletas tras reprocesar una nueva versión del análisis

- **Nivel:** Revisado estáticamente (no verificable sin base de datos).
- **Ubicación:** migración `20261229210000_...sql:437-464`; `customer_experience_alerts_feed` en migración base `20261229180000_...sql:2015-2050`.
- **Descripción:** al reprocesar una interacción con `sanitizer_version` nueva se inserta otro registro en `customer_sentiment_analyses` (clave única ampliada), pero las alertas usan `dedupe_key = interaction:<id>:<tipo>` sin versión. `INSERT ... ON CONFLICT (dedupe_key) DO NOTHING` no crea ni actualiza la alerta existente, que conserva `analysis_id`, `evidence` y `recommendation` de la versión anterior. El feed de alertas hace `JOIN customer_sentiment_analyses sa ON sa.id = a.analysis_id` y filtra por `sa.sentiment`/`sa.experience_risk`, por lo que puede mostrar evidencia de la versión antigua (potencialmente con PII residual de sanitizador 1.0) y no reflejar el análisis v2.0.
- **Recomendación:** definir política de versionado de alertas (crear alerta nueva con clave que incluya versión, actualizar la existente solo si no fue gestionada por humanos o mantener referencia separada), y documentar que los análisis/alertas históricos no se borran por diseño. Validar en staging con una interacción v1.0 reprocesada.

### H-23-06 — MEDIO — `reprocesar_customer_experience` sin bloqueo de fila: carrera con workers y reinicio de intentos

- **Nivel:** Revisado estáticamente (no verificable sin base de datos).
- **Ubicación:** migración `20261229210000_...sql:721-777`; claim en migración base `20261229180000_...sql:780-819`.
- **Descripción:** la RPC administrativa itera interacciones sin `FOR UPDATE` y hace `ON CONFLICT ... DO UPDATE SET status='pending', attempts=0, locked_at=null, locked_by=null`. Aunque excluye `processing_status='processing'`, dos administradores concurrentes o un administrador frente a un worker que acaba de reclamar pueden competir: el segundo `UPDATE` puede resetear `attempts=0`/lock de un trabajo recién marcado `processing` o volver a encolarlo mientras se procesa. También `registrar_customer_interaction` (líneas 232-240) deja trabajos `pending` antiguos sin cerrar cuando ya existe análisis vigente, lo que puede dejar trabajos huérfanos que no cumplen la condición de claim (`i.processing_status IN ('pending','error')`).
- **Impacto:** posibles llamadas duplicadas al proveedor, pérdida del presupuesto de reintentos o trabajos pendientes invisibles; no hay corrupción de datos por la clave única, pero sí consumo y trazabilidad anómalos.
- **Recomendación:** `SELECT ... FOR UPDATE SKIP LOCKED` en la RPC, no tocar trabajos `processing` (`WHERE status <> 'processing'`), y cerrar trabajos pendientes obsoletos cuando ya existe análisis vigente; probar concurrencia en PostgreSQL local/staging.

### H-23-07 — BAJO — Operational: migración sin `NOTIFY pgrst` y con `DROP/ADD CONSTRAINT` bloqueante

- **Nivel:** Revisado estáticamente.
- **Ubicación:** migración `20261229210000_...sql:76-89` y final del archivo (`:807`); comparar con la migración base que sí termina con `NOTIFY pgrst, 'reload schema';` (`20261229180000_...sql:2320`).
- **Observación:** la nueva migración agrega columnas/funciones pero no solicita recarga de caché de esquema PostgREST. Según la configuración de Supabase/PostgREST puede recargarse por evento DDL o requerir recarga explícita; conviene incluir `NOTIFY pgrst, 'reload schema'` o verificarlo en staging. `DROP CONSTRAINT`/`ADD CONSTRAINT` sobre `customer_sentiment_analyses` y la creación del nuevo índice único pueden bloquear la tabla el tiempo de la migración; validar duración y bloqueo con datos representativos en staging.

### H-23-08 — BAJO — Límites residuales del sanitizador confirmados y cobertura de pruebas incompleta

- **Nivel:** Verificado localmente con sondas sintéticas.
- **Evidencia:**
  - Homoglifo cirílico: `"Mi correo es juan@сliente.mx"` → `"Mi correo es [NOMBRE]@сliente.mx"` (dominio con `с` cirílica no reconocido; queda `@` y dominio parcial).
  - Nombre desconocido aislado: `"Zxqv"` → `"Zxqv"` con `ok: true` (límite ya documentado).
  - `"Vivo en reforma 123, centro"` → `"Vivo [DIRECCION]"` (correcto por contexto, aunque el patrón sin vía en minúsculas no aplicaría sin introductor).
  - Las pruebas actuales no cubren los casos H-23-02 (verbos acentuados), H-23-03 (`sanitizarErrorParaRegistro` con `toString` que lanza), H-23-04 (falsos positivos/truncamiento técnico) ni homoglifos no latinos.
- **Recomendación:** añadir casos sintéticos adversarios y mantener documentado el límite de homoglifos/NFKC (no normaliza cirílico a latino).

### H-23-09 — INFORMATIVO — RLS, aislamiento y privilegios: revisión estática

- **Nivel:** Revisado estáticamente; no verificable sin base de datos.
- **Observaciones:**
  - El esquema no tiene `organization_id` ni tabla de organizaciones (diseño de una sola organización ya documentado). No es posible verificar “separación por organización” porque el modelo no la implementa; el aislamiento real es staff de soporte vs clientes del Portal mediante RLS. Si se requiere multi-organización, hace falta rediseño.
  - Las cinco tablas de inteligencia tienen RLS habilitada; `SELECT` solo para `authenticated` con `portal_is_support_staff()`; `customer_experience_alerts` permite `UPDATE` solo a columnas de seguimiento por `is_technician_or_admin()`; `anon` no tiene privilegios de tabla; `service_role` tiene CRUD. No se modificaron estas políticas en Fase 2.2.
  - Las funciones nuevas `customer_experience_processing_versions` (solo `service_role`, revocada de `PUBLIC/anon/authenticated`), `customer_experience_analyses_obsoletas` y `reprocesar_customer_experience` (`authenticated`/`service_role`, con guarda `is_admin()`), `encolar_interacciones_historicas` (manual admin/owner), `completar_customer_interaction_job` (solo `service_role`) usan `SECURITY DEFINER` con `SET search_path = pg_catalog, public`. `registrar_customer_interaction` quedó revocada de `PUBLIC/anon/authenticated`.
  - Patrón existente: las guardas usan `auth.uid() IS NULL` como proxy de `service_role`; funciona con el modelo JWT de Supabase, pero conviene mantenerlo verificado en staging y no otorgar `EXECUTE` a `anon` (ya revocado). No se encontró una exposición nueva a `anon` en las funciones de Fase 2.2.
  - `v_customer_experience_interactions` y RPCs de métricas existentes son `SECURITY INVOKER` y respetan RLS; no se modificaron. La vista no expone `sanitizer_version` (la trazabilidad queda en la tabla base y en la RPC de obsoletos).
  - Aspecto preexistente fuera de Fase 2.2: `portal_is_support_staff()` de migraciones anteriores no fija `search_path` en su definición histórica; usa referencias calificadas `public.profiles` y `auth.uid()`. Verificar endurecimiento en staging sin mezclarlo con este commit.

### H-23-10 — INFORMATIVO — Hook `pre-commit` que auto-incrementa versión

- **Archivo:** `.githooks/pre-commit`; configuración `core.hooksPath=.githooks`; script invocado `scripts/bump-version.sh minor`.
- **Comportamiento:** en cada commit, salvo `SKIP_VERSION_BUMP=1` o durante rebase/merge/cherry-pick, si hay algo en stage ejecuta `bump-version.sh minor`, modifica `VERSION`, `index.html`, `src/components/layout/AppSidebar.tsx` y `CHANGELOG.md`, y los añade con `git add --` al mismo commit. Fue exactamente lo que ocurrió al crear `ae6acf1` y hubo que revertir con un amend.
- **Riesgos:** commits con archivos no autorizados, bumps de versión accidentales, conflictos en serie si varios commits; el script depende de patrones `sed` en `index.html`/`AppSidebar.tsx` (cambios de estructura pueden romperlo) y de Python/`date`; en entornos sin hook path configurado el comportamiento cambia.
- **Forma segura de evitarlo sin modificar configuración:** usar `SKIP_VERSION_BUMP=1 git commit ...` para commits técnicos sin bump; reservar el hook para commits de versión deliberados. `--no-verify` evita el hook pero también omite cualquier otro hook de pre-commit; usarlo solo con conocimiento. Esta auditoría no ejecutó el hook ni modificó la configuración.

---

## 6. Auditoría de la migración SQL (revisión estática)

### 6.1 Esquema, columnas y compatibilidad histórica

- `customer_sentiment_analyses.sanitizer_version text NOT NULL DEFAULT '1.0'` (`:76-77`): aditivo, no destructivo; en PostgreSQL moderno `ADD COLUMN ... DEFAULT` no reescribe datos; los análisis históricos quedan correctamente marcados como `1.0` legacy. `customer_interaction_jobs` agrega `prompt_version`, `schema_version`, `sanitizer_version` con default `'1.0'` (`:86-89`); los trabajos históricos quedan versionados `1.0`.
- Restricción única: se elimina `customer_sentiment_analyses_version_unique` y se recrea con `sanitizer_version` (`:79-84`). Los datos históricos tienen todos `sanitizer_version='1.0'` y ya cumplían la unicidad anterior, por lo que no hay colisión esperada. La operación `DROP/ADD CONSTRAINT` no es “sin bloqueo”; requiere ventana controlada. No se agregaron índices adicionales para las columnas de versión; la unicidad nueva funciona como índice.
- Valores `NULL`: las columnas son `NOT NULL`; el payload se normaliza con `COALESCE`/`NULLIF`, aunque el fallback de `sanitizer_version` a la versión objetivo presenta H-23-01. `p_analysis` no pasa por una validación de formato de versión (confianza en `service_role`).
- Idempotencia: `ADD COLUMN IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, `DROP CONSTRAINT IF EXISTS`, `INSERT ... ON CONFLICT DO UPDATE` permiten re-ejecución razonable; la re-ejecución de `DROP/ADD CONSTRAINT` vuelve a bloquear/validar.
- No crea tablas de correspondencia ni modifica datos de tickets/comentarios; no borra análisis previos.

### 6.2 Funciones reemplazadas/nuevas

- `customer_experience_processing_versions()` (`:43-71`): `SECURITY DEFINER`, `STABLE`, `search_path` seguro, devuelve versiones desde `knowledge_config` con fallback; `EXECUTE` solo `service_role` y dueño de funciones. Correcto estáticamente.
- `registrar_customer_interaction` (`:94-289`): mantiene firma, validaciones de parámetros, `search_path`; consulta análisis vigente por las cinco componentes de identidad; no reactiva `dead_letter`; reencola completados/error o pendientes con versión anterior; deja en `pending` interacciones `skipped` si la IA está habilitada. Riesgos/observaciones: H-23-06 (trabajos pendientes huérfanos cuando ya hay análisis vigente), y el supuesto anterior a actualización de versión (si se cambia `knowledge_config` sin desplegar código, se encolarán reprocesamientos que el código viejo ejecutará con sanitizador viejo). No verificado en ejecución.
- `completar_customer_interaction_job` (`:294-496`): mantiene firma y retorno esperado más `sanitizer_version`; UPSERT con clave única ampliada; actualiza versiones del job; conserva alertas con `ON CONFLICT DO NOTHING` (H-23-05). No valida que el `prompt_version`/`sanitizer_version` del payload coincida con el job objetivo; confía en `service_role`. H-23-01 en fallback.
- `encolar_interacciones_historicas` (`:501-626`): re-incluye interacciones existentes sin análisis vigente y excluye `dead_letter`; manual admin/owner; `search_path` y permisos adecuados. Sin ejecución real; rendimiento de `OR EXISTS`/`NOT EXISTS` a medir con volumen.
- `customer_experience_analyses_obsoletas` (`:631-685`): solo devuelve metadatos de versiones, sin contenido; admin/owner o `service_role`; `SECURITY DEFINER` con `search_path`; consulta `LANGUAGE sql STABLE`. Correcto estáticamente; no verificado con datos reales.
- `reprocesar_customer_experience` (`:694-796`): límite 1–2000, default no incluye `dead_letter`, no borra análisis; guarda admin/owner; `search_path`. H-23-06 por ausencia de bloqueo/condición de estado `processing` en el `ON CONFLICT`.
- Privilegios: `PUBLIC`/`anon` revocados en funciones nuevas; `authenticated` solo en RPC con guarda admin; `service_role` en RPC backend; `registrar` reafirmada revocada. No se detectó elevación accidental de privilegios en revisión estática.

### 6.3 RLS y organización

No hay `organization_id` en el esquema; no se puede verificar separación multi-organización porque no existe. No se modificaron políticas RLS en Fase 2.2; se mantienen las de la migración base (staff vs portal, `service_role` backend). Validación con JWT/RLS reales queda pendiente de staging.

---

## 7. Compatibilidad Edge Functions / SQL

| Combinación | Comportamiento esperado | Resultado de auditoría |
| --- | --- | --- |
| Edge nueva (`304dff1`) + esquema anterior (sin migración) | `p_analysis` lleva `sanitizer_version` extra; la RPC SQL anterior ignora claves JSON desconocidas; `completar` antiguo guarda con la restricción antigua; el procesador no depende de columnas nuevas | **Compatible estáticamente**; los análisis producidos con sanitizador 2.0 antes de migrar quedarán con `sanitizer_version='1.0'` por default al migrar (se marcarán obsoletos y se reprocesarán de más; coste, no fuga). |
| Edge antigua (`c7ae3b4`) + esquema nuevo (`304dff1`) | El payload antiguo no envía `sanitizer_version`; SQL nuevo usa fallback `v_target_sanitizer` (`2.0`) | **Incompatible semánticamente (H-23-01)**: análisis de sanitizador 1.0 etiquetados como 2.0 y considerados vigentes. |
| Edge nueva + esquema nuevo | `completar` nuevo persiste versión y retorna `{ok, analysis_id, alerts_inserted, sanitizer_version, obsoleto?}`; el procesador lee `analysis_id/alerts_inserted/obsoleto`; `reclamar`/`fallar` sin cambios | **Compatible estáticamente**; contratos de nombres y tipos coinciden. |
| Copiloto con módulos compartidos | `construirContextoCopilot`/`construirMensajeUsuarioCopiloto` devuelven/fallan cerrado; no usa RPC nuevas | **Compatible**; `ErrorSanitizacionIA` capturado; RPC de métricas sin cambios. |
| Respuestas/errores SQL | `completar` lanza P0002 si job/interacción no existe; `procesarTrabajo` convierte error en excepción y el flujo llama `fallar_customer_interaction_job` | **Compatible**; el error se sanitiza antes de log/persistir (salvo H-23-03 con valores no-Error). |

No se encontró una segunda ruta de proveedor dentro de `process-customer-interaction` ni `intelligence-copilot`: grep de `llamadaChatIA`/`fetch` en ambos flujos muestra una sola llamada por flujo, siempre con mensajes construidos por `prepararAnalisisComunicacion` o `construirMensajeUsuarioCopiloto`.

---

## 8. Matriz de escenarios de versionado (A–G)

Evaluación estática del SQL nuevo + código `customer-experience`/procesador; no ejecutada contra base de datos.

| Escenario | Resultado esperado | Evaluación | Observaciones |
| --- | --- | --- | --- |
| **A. Misma interacción y misma versión** | No duplicar análisis ni llamar de nuevo si ya está analizada; reintento upsert | **Correcto estáticamente** | `registrar` comprueba análisis vigente por 5 campos y marca `completed`; `completar` upsert por clave única ampliada. No verificado en BD. |
| **B. Misma interacción y nueva versión del sanitizador** | No reutilizar análisis anterior; reprocesar de forma controlada; conservar histórico | **Parcialmente correcto** | `registrar`/`reprocesar` detectan versión distinta y crean nueva fila; el análisis anterior se conserva. No hay reproceso automático al cambiar solo `knowledge_config` (requiere evento/backfill/RPC, documentado). **Riesgo H-23-01** si el análisis nuevo lo produjo la Edge antigua durante la ventana de despliegue; **H-23-05** deja alertas viejas. |
| **C. Misma interacción con contenido modificado** | Job viejo superado; nuevo hash genera nuevo job y nuevo análisis; sin duplicados | **Correcto estáticamente** | `registrar` marca jobs con `content_hash <> v_hash` como completados; `completar` verifica `v_job.content_hash <> v_interaction.content_hash` y devuelve `obsoleto`; clave única incluye hash. Conserva análisis anteriores. No verificado en BD. |
| **D. Reintento de procesamiento** | Reclamar de nuevo, reintentar con backoff, re-sanitizar desde fuente, upsert sin duplicar | **Correcto estáticamente** | `reclamar` incrementa `attempts` con `SKIP LOCKED`; el procesador vuelve a leer original y sanitizar; `fallar` calcula backoff; `completar` upsert. Salvedad H-23-03 en sanitización de error de log; límites de sanitizador H-23-02. |
| **E. Registro `dead_letter`** | No reactivación automática; solo reproceso explícito; sin reintentos infinitos | **Correcto estáticamente** | `registrar` retorna sin tocar `dead_letter`; `encolar_interacciones_historicas` excluye `dead_letter`; `reprocesar_customer_experience` solo con `p_incluir_dead_letter=true`. |
| **F. Dos workers procesando simultáneamente** | Un solo claim por trabajo; sin análisis duplicado ni doble llamada al proveedor | **Correcto en claim normal; riesgo en reproceso manual** | Claim atómico con `FOR UPDATE SKIP LOCKED` y `status='pending'` evita doble claim del mismo job; `UNIQUE(interaction_id, content_hash)` evita job duplicado; UPSERT evita análisis duplicado. **H-23-06**: `reprocesar_customer_experience` no bloquea filas y puede resetear `locked_at/attempts` de un job recién reclamado; `registrar` puede dejar pendientes huérfanos. No verificado con concurrencia real. |
| **G. Reprocesamiento de registros históricos** | Reencolar manualmente faltantes de versión vigente sin reactivar dead-letter; idempotente; conservar histórico | **Parcialmente correcto** | `encolar_interacciones_historicas` ahora incluye existentes sin análisis vigente y omite `dead_letter`; `reprocesar_customer_experience` permite control explícito; análisis previos se conservan. **H-23-05** (alertas no se actualizan), **H-23-06** (carrera), **H-23-01** si conviven versiones. No ejecutado en BD. |

---

## 9. Sanitizador v2.0 — resultados de auditoría

### 9.1 Comprobado correctamente (verificado localmente)

- Normalización NFKC, eliminación de invisibles, entidades HTML y caracteres de ancho completo.
- Correos estándar y ofuscados (`(arroba)/(punto)`, `[arroba]/[punto]`, `at/dot`, `(at)`, `＠`, zero-width, entidades, `<span>@</span>`).
- Teléfonos nacionales/internacionales, locales 7–9 dígitos con contexto y aislados (salvo falsos positivos H-23-04); `"Número de serie 12345678"` y `"Folio 12345678"` se conservan.
- RFC con guiones (`GODE-561231-GR8`), RFC sin guiones, CURP; iniciales (`J. Pérez`); direcciones con vía y contexto (`Vivo en …`), dirección sin vía `Reforma 123, Centro`.
- URLs con códigos cortos/rutas sensibles (`?code=abc123`, `/invite`, `/reset`, `/login?state=`) y URL técnica simple preservada.
- Claves y valores JSON con PII; colisión de claves, `BigInt`, función, símbolo, `undefined`, `Date`, `NaN`, ciclo, getter que lanza, profundidad/nodos/caracteres; fail-closed en entrada inválida; marcadores e idempotencia con `[NOMBRE] reportó`.
- No se modificó el sanitizador durante la auditoría.

### 9.2 Debilidades comprobadas

- **H-23-02 (ALTO):** falsos negativos por `\b` tras verbos acentuados y enmascarado parcial `José` → `[NOMBRE]é`.
- **H-23-04 (MEDIO):** falsos positivos/truncamiento técnico descritos.
- **H-23-08 (BAJO):** homoglifos no latinos (`juan@сliente.mx` deja `@сliente.mx`), nombre aislado desconocido (`Zxqv`), límites de cobertura no cubiertos por tests.
- La expresión regular de contexto de teléfono evalúa `esContextoDeSerie` en la posición equivocada (inicio de coincidencia en lugar de número), por lo que `Contacto ... ticket 1234567` se marca como `[TELEFONO]`.

### 9.3 Fail-closed

- Entrada inválida, `maxChars` inválido, excepción interna, estructura inválida/cíclica/profunda, residuo reconocido y sospecha de identidad/contacto no resuelta devuelven `ok: false` con código técnico, salvo los falsos negativos H-23-02/H-23-08 que devuelven `ok: true` porque el detector no los reconoce. No se encontró retorno de texto original ante error.
- `sanitizarEstructuraParaIA` es fail-closed ante tipos no JSON y excepciones; la excepción no capturada de H-23-03 está en `sanitizarErrorParaRegistro`, no en el sanitizador de estructuras.

---

## 10. Retries, fallback y proveedores

- `llamadaChatIA` construye el cuerpo una sola vez y lo reutiliza en el reintento HTTP (mismo arreglo de mensajes sanitizados); no hay rama que recupere texto original. Timeouts con `AbortController`; 429/5xx con un reintento; errores HTTP/red pasan por `detalleErrorProveedorSeguro` → `sanitizarTextoParaIA`.
- `process-customer-interaction.analizarConFallback` reutiliza `preparado.mensajes` para proveedor principal y fallback; log de fallo pasa por `sanitizarErrorParaRegistro`; el `last_error` persistido es sanitizado/truncado.
- `intelligence-copilot` llama una sola vez con `mensajeUsuario.contenido` sanitizado; fallo de sanitización devuelve 422 sin llamada; error de proveedor se registra sanitizado y responde 502 genérico.
- Respuestas incompletas/JSON inválido: `extraerJsonDeRespuesta` y Zod rechazan; el fallback se intenta antes de persistir; `validarAnalisisComunicacion` re-sanitiza `intent`, `topics`, `evidence` y `recommendation` antes de devolver el objeto a persistir. Evidencia de pruebas con `fetch` simulado en la línea base (payloads sin PII, marcadores presentes, reintento y fallback sin PII; respuestas derivadas re-sanitizadas).
- **Limitación de auditoría:** no se ejecutaron llamadas reales; los timeouts/fallbacks reales y el comportamiento de proveedores quedan pendientes de staging. Las pruebas de integración existentes son a nivel de módulos compartidos, no levantan los handlers Deno completos.

---

## 11. Telemetría y logs

- `manejarProcesadorSeguro` y `manejarCopilotoSeguro` envuelven el manejador completo y capturan excepciones antes de `conTelemetriaEdge`; responden 500 genérico y registran solo `sanitizarErrorParaRegistro(error)`.
- Dentro de los flujos, los logs usan `sanitizarErrorParaRegistro` o códigos técnicos (`excluido_por_privacidad:<codigo>`, `consulta excluida por privacidad: <codigo>`); no se encontró impresión de contenido, pregunta original, payload ni respuesta completa en los dos flujos.
- `conTelemetriaEdge` (`_shared/telemetria.ts`) sigue registrando `error.message` crudo si una excepción escapa de la operación; en los dos flujos autorizados se mitigó con los wrappers locales. `telemetria.ts` no se modificó y su comportamiento permanece para otros servicios (riesgo fuera de perímetro).
- **H-23-03:** si `sanitizarErrorParaRegistro` lanza (valor con `toString`/getter problemático) dentro del `catch` del wrapper, la excepción puede escapar a `conTelemetriaEdge` y registrarse cruda. No se encontró otro camino de contenido original en logs de los dos flujos. No se registran stack traces completos en el código auditado; `console.error`/`warn` imprimen mensajes/objetos, pero los objetos de error propios se convierten a texto sanitizado salvo la excepción H-23-03.

---

## 12. Resultados exactos de validaciones locales

| Validación | Comando | Resultado |
| --- | --- | --- |
| Módulo específico | `npx vitest run tests/sanitizacionIA.test.ts tests/customerExperience.test.ts` | **69/69 pasaron** (2 archivos) |
| Suite completa | `npx vitest run` | **614 pasaron / 2 fallos preexistentes** (616 total): `tests/ticketEmailTemplates.test.ts` (URL base) y `tests/transferService.test.ts` (orden) |
| Build | `npm run build` | **Exitoso** (`BUILD_EXIT=0`) |
| TypeScript | `npx tsc -p tsconfig.app.json --noEmit` | **128 errores preexistentes**, **0 en archivos auditados**; exit 2 por errores ajenos |
| Lint | `npm run lint` | **2 errores preexistentes** en `src/pages/AuditDashboard.tsx:486,520`, **0 nuevos en archivos auditados**; exit 1 por esos errores ajenos |
| Deno check | `deno check --no-lock` sobre sanitizador, `customer-experience`, `ai-proveedores`, procesador y copiloto (contenedor con repo `:ro`) | **exit 0** |
| Sondas sintéticas | Node con sanitizador v2.0 y `sanitizarErrorParaRegistro` | Hallazgos H-23-02, H-23-03, H-23-04, H-23-08 confirmados |

Los resultados coinciden con la línea base reportada (614 aprobadas, 2 fallos preexistentes, 128 errores TypeScript preexistentes, 2 errores lint preexistentes). No se modificaron pruebas ni código para mejorar los resultados.

---

## 13. Servicios excluidos y perímetro IMAP

- `git diff --name-only c7ae3b4..304dff1` no incluye `ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket`, `receive-ticket-email`, `classifyWithAI`, `calculate_ticket_priority`, `telemetria.ts` ni `ai-proveedores.ts` (0 cambios).
- No se modificó la rama `feat/imap-recepcion-produccion` ni su worktree (`t3-ebf63ba5-669b82241fa51bd3`); se observó con cambios locales propios y HEAD `3678dec`, sin operaciones de escritura de esta auditoría.
- No se ejecutaron operaciones remotas, migraciones, despliegues, cambios de secretos/Vault ni llamadas a proveedores.

---

## 14. Riesgos residuales y pendientes de verificación

### Verificado localmente

- Pruebas unitarias/integración simuladas, build, TypeScript en archivos auditados, lint en archivos auditados, Deno check, sondas sintéticas del sanitizador.
- Flujos de proveedor simulado: no PII original en payloads de cliente/agente/copiloto, reintento/fallback y derivados; fallos de sanitización bloquean llamadas.

### Revisado estáticamente

- Integridad de la migración SQL, restricciones, funciones, `SECURITY DEFINER`, `search_path`, `GRANT`/`REVOKE`, RLS base, contratos Edge/SQL, matrices de versionado, hook pre-commit, orden de despliegue.

### No verificable sin base de datos

- Ejecución real de la migración, sintaxis/plan de ejecución PostgreSQL, bloqueos de `DROP/ADD CONSTRAINT`, idempotencia real, RLS con JWT reales, `auth.uid()` en PostgREST, concurrencia real de workers/reprocesamiento, recarga de esquema PostgREST, rendimiento de backfill.

### Pendiente de staging

- Aplicar migraciones con respaldo, desplegar Edge Functions, verificar `verify_jwt`, RLS por roles, `pg_cron`/`pg_net`, proveedor de pruebas con límite de gasto, reprocesamiento y alertas tras nueva versión.

### Pendiente de producción

- Todo lo anterior con autorización explícita, respaldo restaurable verificado, plan de rollback y decisión sobre riesgos residuales de sanitización (NER o aceptación).

### Riesgos residuales principales

- Falsos negativos del sanitizador heurístico (H-23-02, homoglifos, nombres aislados, apodos no listados, direcciones no reconocidas) pueden llegar al proveedor como `ok: true`.
- P21-01 sigue abierto para los servicios IA excluidos por instrucción de alcance; esta auditoría confirma que no fueron modificados y no están cubiertos.
- H-23-01 puede certificar como sanitizador 2.0 análisis producidos por 1.0 si se respeta el orden de despliegue documentado.
- H-23-05 puede dejar evidencia/alertas de versión anterior visibles en el feed de alertas tras reprocesar.
- H-23-06 puede ocasionar reprocesamientos duplicados o pérdida de intentos en condiciones de concurrencia administrativa.
- El proveedor externo recibe texto sanitizado; su política de retención/entrenamiento queda pendiente de aprobación.

---

## 15. Recomendaciones priorizadas

1. **Antes de staging (bloqueantes):**
   - Corregir H-23-01: fallback de `sanitizer_version` legacy `'1.0'` o exigir el campo en `p_analysis`, y ajustar orden/ventana de despliegue en `deployment.md` y `staging-deployment-runbook.md` (desplegar funciones antes de migrar o pausar procesamiento; validar ambos órdenes en staging).
   - Corregir H-23-02: reemplazar `\b` final por aserción Unicode en `RE_NOMBRE_CONTEXTO_REPORTE` y `RE_NOMBRE_DESPUES_DE`; añadir pruebas con nombres desconocidos y verbos acentuados (`Zulema reportó`, `José`).
2. **Antes de staging (recomendado):**
   - Corregir H-23-03 (`try/catch` en `sanitizarErrorParaRegistro` con fallback a código técnico).
   - Revisar H-23-04 (regla de dirección técnica/IP, posición de `esContextoDeSerie`, lista de no-nombre, regla `soy`).
   - Definir tratamiento de alertas al reprocesar (H-23-05) y añadir `FOR UPDATE`/guardas de estado a `reprocesar_customer_experience` (H-23-06).
   - Añadir `NOTIFY pgrst, 'reload schema'` o verificar recarga en staging (H-23-07).
3. **Pruebas a añadir:** casos H-23-02/H-23-03/H-23-04/H-23-08; prueba de contrato con Edge antigua + SQL nueva y Edge nueva + SQL antigua; prueba de reprocesamiento con alerta existente; prueba de concurrencia de reprocesamiento.
4. **Proceso:** usar `SKIP_VERSION_BUMP=1 git commit ...` para commits técnicos y evitar que el hook añada archivos no autorizados.
5. **Staging:** ejecutar migración y validaciones reales con respaldo y autorización; no avanzar a producción hasta cerrar bloqueantes y aceptar riesgos residuales.

---

## 16. Dictamen final

# **NO APTO**

**Fundamento:** aunque las validaciones locales pasan y la protección de los dos flujos de inteligencia es consistente en el camino normal, la auditoría independiente encontró:

- **H-23-01 (ALTO):** el fallback SQL etiqueta como `sanitizer_version = 2.0` análisis producidos por la Edge Function 1.0 durante la ventana del orden de despliegue documentado, impidiendo su reprocesamiento y falseando la trazabilidad de privacidad.
- **H-23-02 (ALTO):** el contexto de nombres con verbos acentuados queda sin enmascarar (`Zulema reportó…` con `ok: true`) y produce enmascarado parcial (`José` → `[NOMBRE]é`), dejando abierto P21-02 en un patrón común.
- Hallazgos **MEDIOS** de logging fail-open (H-23-03), falsos positivos/truncamiento técnico (H-23-04), alertas obsoletas al reprocesar (H-23-05) y carrera/reinicio de intentos en reprocesamiento (H-23-06), además de observaciones operativas y límites residuales.

No se autoriza avanzar a staging ni producción hasta corregir los bloqueantes y repetir la validación. No se realizaron operaciones remotas, migraciones, despliegues, push, merge ni PR; el árbol queda limpio salvo este informe nuevo. Se espera autorización explícita para cualquier fase posterior.
