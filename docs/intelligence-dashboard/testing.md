# Pruebas

> **Referencia de estado (actualización Fase 3.0.1, 2026-12-30):** el paquete
> aprobado de Fases 2.4–2.8 está consolidado en el commit
> `d90f011cce382a563be679e0263f504368a2ea54` (`d90f011`, Fase 2.9). Los
> resultados históricos de este documento (Fases 2.2–2.8) se conservan como
> antecedentes; las validaciones locales registradas en Fase 2.8/2.9 fueron:
> 100/100 focalizadas PASS, build exit 0, suite completa 645 PASS / 2 fallos
> preexistentes, 128 errores TypeScript preexistentes, 2 errores lint
> preexistentes y Deno check exit 0 en los 8 módulos auditados. **No se ha
> ejecutado ninguna prueba de staging**; staging no está desplegado y backup /
> restauración de staging no están confirmados. Ver
> `staging-discovery-phase-3-0.md`, `staging-remediation-phase-3-0-1.md` y
> `staging-validation-matrix.md`.

## Ejecutadas tras Fase 2.4 de corrección de hallazgos (2026-12-29, rama `feature/komanda-intelligence-dashboard`)

Validaciones exclusivamente locales, con datos sintéticos, sin operaciones
remotas, sin aplicar migraciones y sin llamadas reales a proveedores IA.

```bash
npx vitest run tests/sanitizacionIA.test.ts tests/customerExperience.test.ts tests/customerExperiencePrivacyVersioning.test.ts
# 3 archivos, 86 pruebas pasaron.

npx vitest run
# 631 pasaron, 2 fallos preexistentes ajenos al cambio (633 total):
# tests/ticketEmailTemplates.test.ts (URL base) y tests/transferService.test.ts (orden).

npm run build
# Exitoso.

npx tsc -p tsconfig.app.json --noEmit
# 0 errores en archivos auditados; persisten 128 errores preexistentes en otros módulos.

npm run lint
# 0 errores nuevos en archivos auditados; persisten 2 errores preexistentes en AuditDashboard.tsx
# (líneas 486 y 520) y warnings preexistentes.

docker run --rm -v "$PWD":/work:ro -w /work denoland/deno:latest \
  deno check --no-lock supabase/functions/_shared/sanitizacion-ia.ts \
  supabase/functions/_shared/customer-experience.ts \
  supabase/functions/_shared/ai-proveedores.ts \
  supabase/functions/process-customer-interaction/index.ts \
  supabase/functions/intelligence-copilot/index.ts
# exit 0.
```

### Cobertura nueva Fase 2.4

- **H-23-01:** contrato SQL/TS de versionado (`tests/customerExperiencePrivacyVersioning.test.ts`):
  payload sin `sanitizer_version` → legacy `'1.0'` (nunca `'2.0'`), payload
  `1.0`/`2.0`, registro histórico sin versión, detección de obsoletos,
  idempotencia/UPSERT y migración aplicada antes de actualizar Edge Functions.
  Escenarios SQL reproducibles en
  `tests/sql/customer-experience/escenarios_versionado_h23_01.sql` (no
  ejecutados).
- **H-23-02:** nombres antes de verbos acentuados (`Zulema reportó`, `José
  reportó`, `María informó`) y tras “por” (`Reportado por José`, `reportado
  por Ángel`) sin fragmentos residuales.
- **H-23-03:** `sanitizarErrorParaRegistro` con `Error`, string, `null`,
  `undefined`, símbolo, función, `BigInt`, objeto con `toString/valueOf` que
  lanza, `Error` con getter `message` que lanza y objeto sin prototipo; nunca
  lanza ni filtra contenido.
- **H-23-04:** preserva IP/de red, `monitor`/`proceso` no son nombres,
  profesiones tras “soy” (`desarrollador`, `contador`), número de ticket y
  código de error no se confunden con teléfono; teléfonos reales siguen
  protegidos.
- **H-23-05/06/07:** contrato SQL de alertas activas actualizadas/resueltas con
  trazabilidad, bloqueo `FOR UPDATE SKIP LOCKED`, omisión de `processing`,
  preservación de `attempts` en `pending`, cierre de trabajos huérfanos y
  `NOTIFY pgrst`. Escenarios de concurrencia reproducibles en
  `tests/sql/customer-experience/escenarios_concurrencia_h23_06.sql` (no
  ejecutados).
- **H-23-08:** homóglifos Unicode en correos (`[CORREO]`), nombres aislados y
  apodos desconocidos (límite documentado), nombres en minúsculas con contexto,
  referencias implícitas, IPv4/IPv6 y datos técnicos preservados. No se
  promete anonimización completa.
- **H-25-01/02 (Fase 2.6):** idempotencia de alertas en reintentos (sin
  `UPDATE`/evento si no cambia `analysis_id` o campos relevantes), cambio real
  con un solo evento, resolución automática/manual respetada, concurrencia y
  contrato de permisos de `registrar_customer_interaction` (owner `postgres`
  únicamente). Escenarios SQL reproducibles en
  `tests/sql/customer-experience/escenarios_alertas_h25_01.sql` y
  `escenarios_permisos_h25_02.sql`, validados en PostgreSQL 16 local efímero
  según `privacy-security-audit-phase-2-6.md`.
- **Fase 2.8 (consolidación):** pruebas nuevas `tests/cors.test.ts`
  (`_shared/cors.ts`: compatibilidad producción/local, orígenes explícitos y
  múltiples sin comodines, staging estricto `APP_ENV=staging` con rechazo de
  `*`/vacío/origen ajeno, sin credenciales CORS) y
  `tests/vercelCspStaging.test.ts` (`scripts/vercel-csp-staging.mjs`: CSP de
  staging sin el host de producción, sin mutar `vercel.json` y rechazo de
  producción/placeholders/HTTP). Resultados Fase 2.8: focalizadas 100/100;
  suite completa 645 PASS / 2 fallos preexistentes; build PASS; 128 errores
  TypeScript preexistentes; 2 errores lint preexistentes; Deno check exit 0 en
  módulos modificados y dependencias. Sin operaciones remotas ni commits.

## Ejecutadas tras Fase 2.2 de privacidad (2026-12-29, rama `feature/komanda-intelligence-dashboard`)

Todas las validaciones fueron locales, con datos sintéticos y sin operaciones
remotas, sin aplicar migraciones y sin llamadas reales a OpenRouter, OpenAI ni
Anthropic.

```bash
npx vitest run tests/sanitizacionIA.test.ts tests/customerExperience.test.ts supabase/functions/_shared/ai-proveedores.test.ts tests/portal.test.ts tests/jwtRole.test.ts
# 5 archivos, 99 pruebas pasaron.

npx vitest run
# 614 pasaron, 2 fallos preexistentes ajenos al cambio (616 total):
# tests/ticketEmailTemplates.test.ts (URL base) y tests/transferService.test.ts (orden).

npm run build
# Exitoso.

npx tsc -p tsconfig.app.json --noEmit
# 0 errores en archivos tocados; persisten 128 errores preexistentes en otros módulos.

npm run lint
# 0 errores nuevos en archivos tocados; persisten 2 errores preexistentes en AuditDashboard.tsx
# y warnings preexistentes.

docker run --rm -v "$PWD":/work:ro -w /work denoland/deno:latest \
  deno check --no-lock supabase/functions/_shared/sanitizacion-ia.ts \
  supabase/functions/_shared/customer-experience.ts \
  supabase/functions/_shared/ai-proveedores.ts \
  supabase/functions/process-customer-interaction/index.ts \
  supabase/functions/intelligence-copilot/index.ts
# exit 0.
```

**Migración no ejecutada:** se creó
`supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`
(incluida en el commit consolidado `d90f011`), pero por restricción explícita
de la fase no se aplicó (ni con `db push` ni `db reset` ni en PostgreSQL
efímero) y no se ejecutó SQL remoto. Su validación funcional en staging queda
pendiente de autorización.

### Cobertura nueva de Fase 2.2

`tests/sanitizacionIA.test.ts` (38 pruebas) y
`tests/customerExperience.test.ts` (31 pruebas) incluyen:

- Nombres comunes y poco comunes, minúsculas, apodos/diminutivos e iniciales
  (`Brayan reportó`, `brayan reportó`, `Juanito`, `Pepe`, `Lupita`, `J. Pérez`).
- Direcciones con vía y sin vía (`Vivo en Reforma 123, Centro`,
  `Reforma 123, Centro`) preservando términos técnicos.
- Teléfonos locales de 7, 8 y 9 dígitos con contexto y aislados; números de
  serie (`Número de serie 12345678`) no enmascarados.
- RFC con guiones y CURP.
- Correos ofuscados: `(arroba)/(punto)`, `[arroba]/[punto]`, `at/dot`,
  `(at)`, ancho completo `＠`, espacio de ancho cero y entidades HTML.
- URLs con `?code=abc123`, invitación, reset y login; URLs técnicas preservadas.
- Fail-closed ante sospecha no resuelta (`Mi RFC es pendiente de captura`,
  etc.) y límites residuales documentados (`Zxqv` aislado).
- Estructuras JSON: claves y valores con PII, `BigInt`, función, símbolo,
  `undefined`, fecha, `Map`, `NaN`, ciclo, getter que lanza, colisión de claves,
  `__proto__`, profundidad y límites de nodos/caracteres.
- Integración con proveedor simulado (`fetch` mock): análisis de cliente y
  agente, reintento HTTP 500→200, fallback OpenAI→Anthropic, error de
  sanitización que impide llamadas, salida del modelo re-sanitizada antes de
  persistir, reprocesamiento e idempotencia por versión.
- Versionado: `SANITIZER_VERSION`, `claveLogicaAnalisis`, `esAnalisisVigente` y
  `requiereReprocesamiento` con análisis de versión anterior/no vigentes.
- Logs: `sanitizarErrorParaRegistro` devuelve código técnico cuando el error no
  puede sanitizarse.

### Evidencia de payloads (proveedores simulados)

Las pruebas de integración interceptan `fetch` y verifican que los cuerpos HTTP
de cliente, agente, reintento y fallback:

- no contienen las cadenas sintéticas originales sembradas (`Brayan`,
  `Reforma 123`, `brayan(at)cliente.mx`, `juan@cliente.mx`, `12345678`,
  `J. Pérez`, `ana.agente@komanda.mx`);
- contienen los marcadores `[NOMBRE]`, `[DIRECCION]`, `[CORREO]` y
  `[TELEFONO]` cuando corresponde;
- no se invoca `fetch` si la sanitización falla;
- las respuestas del modelo con PII en `intent`, `topics`, `evidence` y
  `recommendation` se sanitizan antes de devolver el objeto validado que se
  persiste;
- los errores HTTP del proveedor devueltos como `motivo` no contienen la PII
  sintética.

## Ejecutadas tras Fase 2 de privacidad (histórico, 2026-12-29, rama `feature/komanda-intelligence-dashboard`)

```bash
npx vitest run tests/sanitizacionIA.test.ts tests/customerExperience.test.ts supabase/functions/_shared/ai-proveedores.test.ts tests/portal.test.ts tests/jwtRole.test.ts
# 5 archivos, 76 pruebas pasaron (incluye sanitización, fail-closed, proveedor simulado,
# separación cliente/agente, read_only, proveedores IA, portal y JWT de selección).

npx vitest run
# 591 pasaron, 2 fallos preexistentes ajenos al cambio (593 total):
# tests/ticketEmailTemplates.test.ts (URL base) y tests/transferService.test.ts (orden).

npm run build
# Exitoso.

npx tsc -p tsconfig.app.json --noEmit
# 0 errores en archivos tocados; persisten 128 errores preexistentes en otros módulos.

npm run lint
# Sin errores nuevos en archivos tocados; persisten 2 errores preexistentes en AuditDashboard.tsx
# y warnings preexistentes (incluidos no-explicit-any en ai-proveedores.ts).

docker run --rm -v "$PWD":/work -w /work denoland/deno:latest \
  deno check supabase/functions/_shared/sanitizacion-ia.ts \
  supabase/functions/_shared/customer-experience.ts \
  supabase/functions/_shared/ai-proveedores.ts \
  supabase/functions/process-customer-interaction/index.ts \
  supabase/functions/intelligence-copilot/index.ts
# exit 0.

# Pruebas de integración SQL en PostgreSQL 16 efímero (sin producción):
# - migración aplicada con ON_ERROR_STOP=1 (exit 0);
# - permisos EXECUTE/search_path de funciones internas;
# - clasificación de roles (incluido auditor y read_only interno vs portal por identidad/contexto), RLS por rol, filtros de alertas;
# - actualización de alertas por columnas, activación/desactivación admin, cola/reintentos/dead-letter.
# Resultado: AUDIT_FIX_SQL_OK y AUDIT_FIX_SQL2_OK.
```

Pendiente en Supabase hosting/staging con JWT reales, `verify_jwt` desplegado,
`pg_cron`/`pg_net` reales y proveedor IA real. No se declara prueba real de
producción.

## Pruebas pendientes de staging (no ejecutadas)

La lista de requisitos y el procedimiento están en:

- `staging-requirements.md`: proyecto independiente, credenciales dedicadas,
  separación, respaldo/restauración verificable, proveedor IA de pruebas,
  `pg_cron`/`pg_net` y data fixtures.
- `staging-deployment-runbook.md`: 10 pasos con criterios de éxito y reversión,
  incluida la matriz JWT/RLS real, cron/procesamiento, Dashboard/copiloto y
  regresión de correo/tickets/SLA.
- `staging-infrastructure-matrix.md`, `staging-backup-restore-plan.md` y
  `staging-environment-variables.md` (matrices y plan Fase 3.0.1).
- `staging-validation-matrix.md`: casos, resultados esperados y evidencia
  (todas las filas `PENDIENTE STAGING`).

**Estado:** ninguno de esos pasos se ejecutó en esta fase; el staging sigue
bloqueado hasta recibir project-ref confirmado, credenciales dedicadas,
respaldo restaurable y autorización explícita. **BACKUP STAGING: NO CONFIRMADO.
RESTAURACIÓN STAGING: NO PROBADA.** El commit consolidado es `d90f011`
(Fases 2.4–2.8 incorporadas en Fase 2.9). La capa determinista de
sanitización de Fase 2 está implementada y probada solo localmente (Vitest);
la capa NER avanzada descrita como alternativa en
`privacy-pseudonymization-proposal.md` no está implementada. Las pruebas con
proveedor real, `pg_cron`/`pg_net`, JWT reales y RLS remota siguen pendientes
de staging.

## Cobertura de sanitización Fase 2 (`tests/sanitizacionIA.test.ts`)

Pruebas unitarias y de integración de contrato con `fetch` simulado (todas con
datos sintéticos):

1. Correos estándar y ofuscados (`[at]`/`[dot]`).
2. Teléfonos nacionales, internacionales, separadores y extensiones.
3. Nombres y apellidos en saludos, presentaciones, honoríficos, diccionario y
   partículas (`María de la Cruz Pérez`).
4. Direcciones con vía/número/colonia/CP/ciudad.
5. RFC y CURP.
6. Firmas de correo (`--`, cierres y bloque de firma) sin cortar texto normal.
7. Tokens, credenciales, JWT, claves privadas y URLs sensibles.
8. Mensaje combinado con múltiples datos personales.
9. Información técnica legítima preservada (`Windows Server`, VPN, `TCK-…`,
   IP, fechas, rutas, `Active Directory`, `SQL Server`).
10. Falsos positivos en saludos, marcas, productos, fechas y frases de riesgo.
11. Fallos del sanitizador: entrada inválida, `maxChars` inválido, estructura
    demasiado profunda y error `ErrorSanitizacionIA` sin contenido original.
12. Reintentos/reprocesamiento y doble sanitización: salida idempotente y sin
    original.
13. Proveedor simulado (`llamadaChatIA` + `fetch` mock): el cuerpo HTTP no
    contiene PII original para cliente ni para agente; tampoco el copiloto;
    los errores HTTP del proveedor se devuelven sanitizados.
14. Logs/errores: `sanitizarErrorParaRegistro` elimina PII antes de registrar.
15. Separación cliente/agente: prompts distintos, rol preservado, atributos
    incompatibles rechazados/limpiados y aviso de que el análisis del agente
    es orientativo y no es evaluación laboral automática.
16. Campos derivados (`intent`, `topics`, `evidence`, `recommendation`) se
    re-sanitizan antes de persistir.
17. Límites conocidos documentados (apodos, nombres poco comunes, direcciones
    sin palabra clave).

### Métricas de evaluación sintética local

Corpus sintético de **59 casos sensibles (79 elementos etiquetados)** y
**20 mensajes técnicos benignos**:

- Elementos sensibles eliminados: **75/79 (94.9%)**.
- Casos sensibles completos: **55/59 (93.2%)**.
- Falsos positivos: **0/20 (0%)**.

Los 4 falsos negativos conocidos son apodo (`Juanito`), nombre poco común sin
contexto (`Brayan`/`brayan`) y dirección sin palabra clave (`Reforma 123`).
No es anonimización completa; ver `privacy-pseudonymization-proposal.md`.

## Cobertura unitaria nueva (`tests/customerExperience.test.ts`)

### Validación y clasificación del análisis

- Mensaje de cliente con sentimiento positivo, neutral, negativo y mixto.
- Evidencia verificable aceptada; extracto inventado rechazado.
- Insuficiencia de evidencia normalizada a `undetermined` / `unknown`.
- Score fuera de rango (0–100) y confianza fuera de rango (0–1) rechazados.
- Sarcasmo/ambigüedad: se cubre con la regla de `insufficient_evidence` y
  validación estricta.
- Respuesta incompleta sin campos obligatorios rechazada.
- Atributos incompatibles con el rol limpiados (cliente sin scores de agente;
  agente sin frustración/esfuerzo/percepción de cliente).

### Calidad de análisis

- JSON válido, con fences, con texto alrededor.
- JSON inválido / vacío rechazado.
- Prompt específico por rol, anti prompt-injection, delimitadores de contenido.
- Redacción de correos, teléfonos, tokens, `Bearer` y HTML.
- Truncado de contenido largo.
- Sanitización de errores (sin correos, tokens ni URLs).

### Alertas y proveedores

- Frustración alta con dedupe y evidencia.
- Sentimiento negativo con baja confianza no alerta.
- Deterioro de experiencia y cierre sin confirmación.
- Brecha comunicativa de agente por próximos pasos bajos.
- Evidencia insuficiente no genera alertas.
- Configuración de experiencia: habilitado/deshabilitado, herencia del
  asistente, proveedor/modelo independiente, fallback explícito, límites.

## Validación SQL ejecutada en PostgreSQL 16 efímero

La migración completa se aplicó con `ON_ERROR_STOP=1` sobre un contenedor
`postgres:16-alpine` con un esquema mínimo equivalente (tablas base, roles
`anon`/`authenticated`/`service_role`, helpers RLS) y se probó funcionalmente:

- Clasificación: descripción de correo → `customer`; nota interna de agente →
  `internal` (sin trabajo); respuesta pública de agente → `agent`; comentario
  de cliente de portal → `customer`; respuesta de correo del remitente del
  ticket → `customer` con `email_id`; remitente desconocido → `unknown`;
  actualización automática interna → `system`.
- Cola: claim atómico con `attempts`, recuperación tras bloqueo expirado
  (intentos 2, 3 y 4), paso a `dead_letter` e interacción en `dead_letter`.
- Completar trabajo: guardado de análisis, alerta y evento de auditoría;
  `overview`, `trends`, `risk_tickets` y `timeline` devolvieron datos reales.
- Edición de comentario: nuevo hash y nuevo trabajo; trabajo anterior
  superado; exclusión al marcar interno; borrado en cascada de la interacción.
- Fallo de trabajo: backoff calculado y estado pendiente.

No se probó aún contra Supabase real/hosting (RLS con JWT reales ni cron de
pg_cron), pendiente de autorización de despliegue.

## Escenarios de integración/seguridad a validar tras aplicar migración

Estos requieren base de datos real o local (no se declaran ejecutados en este
entorno sin base):

### Seguridad y RLS

1. Usuario sin sesión → 401 en `intelligence-copilot` y sin acceso a tablas.
2. Cliente del portal / `read_only` → 0 filas en interacciones, análisis,
   alertas y timeline; 403 en copiloto.
3. Técnico, admin y owner → lectura permitida; técnico/admin/owner pueden
   actualizar estado de alerta; auditor solo lectura.
4. `process-customer-interaction` invocado por usuario autenticado → 403;
   solo `service_role` procesa.
5. Intento de alterar `organization_id`/usuario en body → ignorado (el esquema
   no usa organization_id; identidad del JWT).
6. Evidencia y timeline protegidos por RLS y por chequeo explícito de staff.
7. `SERVICE_ROLE_KEY` no aparece en frontend ni respuestas.

### Integridad e idempotencia

1. Webhook/correo duplicado: la deduplicación existente evita segundo
   comentario; el trigger único evita segunda interacción.
2. Reintento del mismo trabajo: UPSERT por `(interaction_id, content_hash,
   prompt_version, schema_version)` no duplica análisis.
3. Edición de comentario: nuevo hash, trabajo anterior superado, nueva
   interacción analizada sin perder histórico.
4. Fallo del proveedor: estado `error`/reintento con backoff y eventual
   `dead_letter`; el ticket/correo no se bloquea.
5. Interacción de sistema/interna/desconocida: `skipped`, sin trabajo.
6. Comentario interno excluido de métricas de cliente/agente.

### Dashboard

1. Filtros de periodo, cliente, sucursal, agente, canal, sentimiento y riesgo.
2. Sin datos: estados vacíos claros y sin llamada IA en copiloto.
3. Cobertura parcial visible con denominadores separados cliente/agente.
4. Navegación a ticket desde listas y alertas.
5. Acceso condicionado por rol (`canViewIntelligence`).
6. Responsive en móvil/escritorio.

## Recomendación de pruebas SQL

Añadir a `docs/portal_rls_test.sql` o un nuevo `docs/intelligence_rls_test.sql`
con transacciones locales usando `set local role authenticated` y
`request.jwt.claims` para cliente, read_only, tecnico, auditor, admin y owner.
No ejecutar contra producción sin autorización.

Para staging, usar JWT reales emitidos por Auth de staging y la matriz del paso
7 de `staging-deployment-runbook.md`; no usar el `service_role` ni el project-ref
`rpcivoqkuwwkyfmqprcz`.
