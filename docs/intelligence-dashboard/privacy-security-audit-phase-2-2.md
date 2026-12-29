# Corrección de privacidad — Fase 2.2

**Proyecto:** Komanda Intelligence Dashboard — Customer Experience & Communication Intelligence
**Rama:** `feature/komanda-intelligence-dashboard`
**Commit base:** `c7ae3b4` (`feat(inteligencia): sanitizar contenido IA con política fail-closed`)
**Fecha:** 2026-12-29
**Carácter:** exclusivamente local. No se ejecutaron operaciones remotas, `supabase db reset`, `db push`, migraciones, despliegues, cambios de secretos/Vault, push, merge ni PR. No se modificó la rama/worktree IMAP. No se modificaron los servicios IA excluidos. Datos sintéticos únicamente; sin llamadas reales a OpenRouter, OpenAI ni Anthropic.

---

## 1. Alcance autorizado

Corrección de privacidad exclusivamente en:

- `supabase/functions/process-customer-interaction/`
- `supabase/functions/intelligence-copilot/`
- `supabase/functions/_shared/sanitizacion-ia.ts`
- `supabase/functions/_shared/customer-experience.ts`
- funciones compartidas solo cuando fueron necesarias para proteger los dos flujos (no se modificó `telemetria.ts` ni `ai-proveedores.ts`)
- pruebas de Customer Experience y sanitización
- documentación del módulo
- migración local preparada pero **no ejecutada** para versionado/reprocesamiento

**Servicios excluidos (no modificados):** `ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket`, `receive-ticket-email`, `classifyWithAI()`, `calculate_ticket_priority` y clasificación operativa/SLA/tickets. El hallazgo P21-01 se delimita y documenta como fuera del perímetro autorizado.

## 2. Hallazgos revisados

Se revisó el informe `docs/intelligence-dashboard/privacy-security-audit-phase-2-1.md` (conservado como evidencia histórica) y los hallazgos P21-01 a P21-07:

| Hallazgo | Revisión en Fase 2.2 |
| --- | --- |
| P21-01 CRÍTICO — rutas alternativas sin sanitizar | Fuera del alcance autorizado. No se modificaron esos archivos. Se documentó explícitamente el perímetro y la exclusión en este informe y en la documentación de seguridad/arquitectura/seudonimización. |
| P21-02 ALTO — falsos negativos del sanitizador | Corregidos los casos auditados con normalización Unicode, invisibles, correos ofuscados, teléfonos locales, direcciones sin vía, RFC con guiones, iniciales, apodos/nombres en minúsculas y URLs con códigos. Se añadió fail-closed por sospecha no resuelta y se documentan límites residuales. |
| P21-03 MEDIO — versionado e idempotencia | `SANITIZER_VERSION = 2.0`; helpers de identidad lógica/vigencia; `sanitizer_version` persistido en el payload del procesador; migración local con columnas, restricción única ampliada, RPC de obsoletos y reprocesamiento controlado (no ejecutada). |
| P21-04 MEDIO — estructuras JSON y excepción en copiloto | `sanitizarEstructuraParaIA` sanitiza claves y valores, rechaza tipos no JSON/ciclos/profundidad/tamaño/colisiones y tiene `try/catch`; `construirMensajeUsuarioCopiloto` y el copiloto capturan excepciones antes de `conTelemetriaEdge`. |
| P21-05 MEDIO — información persistida | Revisado: derivados re-sanitizados antes de validar/persistir; cola sin contenido original; errores solo con códigos técnicos; sin tablas de correspondencia; tablas fuente intactas. |
| P21-06 MEDIO/BAJO — logs y telemetría | Los dos flujos autorizados capturan excepciones no controladas y registran solo errores sanitizados antes de `conTelemetriaEdge`; no se modificó globalmente `telemetria.ts`. |
| P21-07 BAJO — cobertura y documentación | Pruebas ampliadas a 99 en selección (614 totales) y documentación de alcance/limitaciones actualizada. |

## 3. Cambios realizados

### 3.1 Sanitizador (`sanitizacion-ia.ts`)

- `SANITIZER_VERSION` pasa a `"2.0"` (exportado desde el módulo y reexportado por `customer-experience.ts`).
- Normalización de entrada: NFKC, eliminación de caracteres invisibles/controles bidi/soft hyphen/selectores de variación, decodificación de entidades HTML básicas.
- Correos: patrón ampliado para `(arroba)`/`(punto)`, `[arroba]`/`[punto]`, `at`/`dot`, `(at)`/`(dot)`, palabras `arroba`/`punto`, `@` de ancho completo, invisibles y entidades HTML; soporta separadores en parte local y dominio.
- Teléfonos: regla contextual ampliada (teléfono/celular/móvil/whatsapp/llamar/contacto/número/marcar) que tolera texto intermedio; regla para números locales aislados de 7–9 dígitos; exclusión de fechas, versiones, IPs y contextos de serie/folio/ticket/modelo.
- Nombres: iniciales con punto (`J. Pérez`), contexto de reporte/comunicación (`Brayan reportó`, `brayan reportó`), apodos/diminutivos y lista ampliada de nombres frecuentes; se preservan términos técnicos por lista de exclusión.
- Direcciones: patrón sin palabra clave de vía (`Reforma 123, Centro`) y regla contextual (`Vivo en …`), con filtro de términos técnicos; `Domicilio`/`Dirección`.
- RFC con guiones (`GODE-561231-GR8`) y sin guiones.
- URLs sensibles: parámetros `code`/`código`/`invite`/`invitation`/`verification`/`verify`/`confirm`/`reset`/`recovery`/`otp`/`magic`/`state`/`nonce`/`login`/`access` y rutas de invitación/reset/verificación/login.
- Fail-closed adicional: `tieneSospechaPersonalNoResuelta` detecta declaraciones de identidad/contacto o ubicación que quedaron sin marcador seguro y devuelve `residuo_sensible_detectado`.
- `sanitizarEstructuraParaIA`: sanitiza **claves** y valores; profundidad máxima 12; 5 000 nodos; 50 000 caracteres totales; rechaza `bigint`, `function`, `symbol`, `undefined`, `NaN`/`Infinity`, objetos no planos (`Date`, `Map`, etc.), ciclos, claves peligrosas (`__proto__`, `constructor`, `prototype`) y colisiones de claves tras sanitizar; todo dentro de `try/catch`; errores solo con códigos técnicos.
- Se conservan los marcadores `[NOMBRE]`, `[CORREO]`, `[TELEFONO]`, `[DIRECCION]`, `[IDENTIFICADOR]`, `[DATO_SENSIBLE]`.

### 3.2 Contrato de experiencia (`customer-experience.ts`)

- Reexporta `SANITIZER_VERSION`.
- Nuevos helpers `VersionesProcesamiento`, `VERSIONES_ACTUALES`, `claveLogicaAnalisis`, `esAnalisisVigente`, `requiereReprocesamiento`.
- `construirMensajeUsuarioCopiloto` envuelve sanitización y `JSON.stringify` en `try/catch` fail-closed.
- Se mantienen `prepararAnalisisComunicacion`, prompts separados cliente/agente, validación semántica, re-sanitización de campos derivados y `sanitizarErrorParaRegistro`.

### 3.3 Flujos de inteligencia

- `process-customer-interaction`: incluye `sanitizer_version: SANITIZER_VERSION` en el payload de análisis; agrega `manejarProcesadorSeguro` para capturar excepciones no controladas antes de `conTelemetriaEdge` y responder 500 genérico con log sanitizado.
- `intelligence-copilot`: envuelve `construirMensajeUsuarioCopiloto` en `try/catch` fail-closed (422 sin llamada al proveedor); agrega `manejarCopilotoSeguro` antes de `conTelemetriaEdge`.
- Sin cambios en `ai-proveedores.ts`, `telemetria.ts` ni los servicios excluidos.

### 3.4 Migración local (no ejecutada)

Archivo: `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`.

- Configura versiones objetivo en `knowledge_config`: prompt `1.1`, esquema `1.0`, sanitizador `2.0`.
- Helper interno `customer_experience_processing_versions()`.
- Agrega `sanitizer_version` a `customer_sentiment_analyses` (default `'1.0'` para histórico) y reemplaza la restricción única por `(interaction_id, content_hash, prompt_version, schema_version, sanitizer_version)`.
- Agrega `prompt_version`, `schema_version`, `sanitizer_version` a `customer_interaction_jobs`.
- Reemplaza `registrar_customer_interaction`: reutiliza análisis solo si coincide la versión de sanitizador/prompt/esquema; reencola trabajos completados/error o pendientes de versión anterior; **no reactiva `dead_letter` automáticamente**.
- Reemplaza `completar_customer_interaction_job`: persiste `sanitizer_version` y actualiza versiones del trabajo.
- Reemplaza `encolar_interacciones_historicas`: backfill manual versionado, omite `dead_letter`.
- Agrega `customer_experience_analyses_obsoletas(p_limite)` (solo admin/owner o `service_role`) y `reprocesar_customer_experience(p_limite, p_solo_obsoletos, p_incluir_dead_letter)` (por defecto no incluye `dead_letter`; no borra análisis previos).
- Revoca privilegios de ejecución de funciones internas/nuevas según patrón existente.

**Impacto:** cambios de esquema aditivos y reemplazo de funciones RPC; sin tablas de correspondencia ni borrado de datos. No se aplicó ni ejecutó SQL local/remoto en esta fase.

## 4. Archivos creados y modificados

### Código y pruebas

- Modificado: `supabase/functions/_shared/sanitizacion-ia.ts`
- Modificado: `supabase/functions/_shared/customer-experience.ts`
- Modificado: `supabase/functions/process-customer-interaction/index.ts`
- Modificado: `supabase/functions/intelligence-copilot/index.ts`
- Modificado: `tests/sanitizacionIA.test.ts`
- Modificado: `tests/customerExperience.test.ts`

### Base de datos (archivo local, no aplicado)

- Creado: `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`

### Documentación

- Creado: `docs/intelligence-dashboard/privacy-security-audit-phase-2-2.md`
- Modificado: `docs/intelligence-dashboard/privacy-pseudonymization-proposal.md`
- Modificado: `docs/intelligence-dashboard/security-and-privacy.md`
- Modificado: `docs/intelligence-dashboard/testing.md`
- Modificado: `docs/intelligence-dashboard/pre-deployment-security-audit.md`
- Modificado: `docs/intelligence-dashboard/architecture.md`
- Modificado: `docs/intelligence-dashboard/data-model.md`
- Modificado: `docs/intelligence-dashboard/deployment.md`
- Modificado: `docs/intelligence-dashboard/staging-deployment-runbook.md`
- Conservado sin modificar: `docs/intelligence-dashboard/privacy-security-audit-phase-2-1.md`

No se modificaron archivos de `ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket`, `receive-ticket-email`, `classifyWithAI`, `calculate_ticket_priority`, `telemetria.ts`, `ai-proveedores.ts`, la rama IMAP ni el worktree IMAP.

## 5. Pruebas realizadas

Todas las pruebas fueron locales, con datos sintéticos y sin operaciones remotas.

| Validación | Comando | Resultado |
| --- | --- | --- |
| Selección unitaria/contrato | `npx vitest run tests/sanitizacionIA.test.ts tests/customerExperience.test.ts supabase/functions/_shared/ai-proveedores.test.ts tests/portal.test.ts tests/jwtRole.test.ts` | **99/99 pasaron** (5 archivos) |
| Suite completa | `npx vitest run` | **614 pasaron / 2 fallos preexistentes** (616 total): `tests/ticketEmailTemplates.test.ts` (URL base) y `tests/transferService.test.ts` (orden) |
| Build | `npm run build` | **Exitoso** |
| TypeScript | `npx tsc -p tsconfig.app.json --noEmit` | **0 errores en archivos tocados**; persisten 128 preexistentes en otros módulos |
| Lint | `npm run lint` | **0 errores nuevos en archivos tocados**; persisten 2 preexistentes en `AuditDashboard.tsx` y warnings preexistentes |
| Deno check | `docker run --rm -v "$PWD":/work:ro -w /work denoland/deno:latest deno check --no-lock supabase/functions/_shared/sanitizacion-ia.ts supabase/functions/_shared/customer-experience.ts supabase/functions/_shared/ai-proveedores.ts supabase/functions/process-customer-interaction/index.ts supabase/functions/intelligence-copilot/index.ts` | **exit 0** |
| Evidencia de payloads | Script local con `fetch` simulado (sin red) usando módulos compartidos | `piiInBodiesPrincipales=false`, reintento 2 llamadas `piiInBodies=false`, fallback 2 proveedores `piiInBodies=false`, derivados sin PII |

**Comparación contra línea base anterior:** 591 pruebas aprobadas + 23 nuevas = 614; 2 fallos preexistentes intactos; build correcto; 0 errores TypeScript/lint nuevos en archivos auditados; Deno check correcto.

**Pruebas de integración cubiertas:** análisis de sentimiento de cliente, análisis de agente, copiloto (pregunta/contexto/estructura), reintentos HTTP 500→200, fallback multi-proveedor OpenAI→Anthropic, persistencia/validación de resultado y evidencia derivada sanitizada, manejo de errores de sanitización que impide llamadas, reprocesamiento/idempotencia por versión y claves JSON.

**No ejecutado por restricción de fase:** migración local (ni en PostgreSQL efímero), SQL remoto, staging, JWT/RLS reales, `pg_cron`/`pg_net`, proveedor real.

## 6. Falsos positivos

- Números locales aislados de 7–9 dígitos (salvo serie/folio/ticket/fecha/versión) pueden enmascararse como `[TELEFONO]`.
- Palabras capitalizadas antes de verbos de reporte o patrones de nombre + número + colonia/ciudad pueden enmascararse como `[NOMBRE]`/`[DIRECCION]`.
- Expresiones tipo `algo at otro dot algo` pueden interpretarse como correo ofuscado.
- Contextos de domicilio genéricos (`Vivo en …`) se sustituyen conservadoramente por `[DIRECCION]`.
- Identificadores técnicos `ID: …`/`cuenta: …` se enmascaran como `[IDENTIFICADOR]` por seguridad.
- La heurística de firmas puede retirar un cierre de cortesía seguido de un bloque tipo firma.

Se preservaron términos técnicos verificados por prueba (`Windows Server 2022, Enterprise`, `error 500`, `TCK-900001`, VPN, Active Directory, SQL Server, IPs, fechas, rutas y URLs técnicas sin parámetros sensibles).

## 7. Falsos negativos

**Corregidos en el corpus auditado:** nombres poco comunes y minúsculas (`Brayan`/`brayan`), apodo (`Juanito`), iniciales (`J. Pérez`), dirección sin palabra clave (`Reforma 123, Centro`), teléfonos locales de 7, 8 y 9 dígitos, RFC con guiones, correos ofuscados (`(arroba)/(punto)`, `[arroba]/[punto]`, `at/dot`, `(at)`, ancho completo, invisibles, entidades HTML), URL con código corto (`?code=abc123`), claves JSON con PII, estructuras no JSON.

**Límites residuales documentados (no anonimización completa):**

- Nombre desconocido completamente aislado, sin contexto de presentación, saludo, verbo de reporte, honorífico, inicial, apodo conocido ni par capitalizado (caso de prueba `Zxqv`).
- Apodos/diminutivos fuera del léxico y sin contexto.
- Nombres en otros idiomas, transliteraciones, errores de dedo o separadores no normalizados.
- Referencias implícitas ("mi casa", "donde mi mamá") y direcciones rurales sin formato reconocible.
- Datos sensibles fuera de los patrones (salud, cuentas sin etiqueta, secretos no convencionales, nombres de empresas en texto libre).
- URLs planas sin parámetros/rutas sensibles (se conservan por utilidad técnica).
- Redacciones atípicas que pueden escapar o forzar una exclusión conservadora.

## 8. Riesgos residuales

- **P21-01 abierto globalmente:** los servicios IA fuera del perímetro (`ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket`, `receive-ticket-email`, `classifyWithAI`) no fueron modificados ni están cubiertos por esta capa. Requieren decisión de alcance/aceptación formal antes de producción.
- **Sanitización heurística:** no es anonimización completa; persisten los falsos negativos listados. Se recomienda NER privado antes de habilitar producción si el riesgo residual no se acepta.
- **Migración pendiente:** el versionado en base de datos no está aplicado ni validado en PostgreSQL/staging; hasta aplicarlo, la persistencia de `sanitizer_version` y la unicidad ampliada no existen en la base. El código del procesador ya envía `sanitizer_version`, y la función SQL antigua ignora el campo adicional (compatible en lectura) hasta migrar.
- **Rutas alternativas/telemétricas:** `telemetria.ts` sigue registrando `error.message` crudo para excepciones no capturadas en otros servicios; en los dos flujos autorizados se mitigó con wrappers locales.
- **Persistencia local:** `tickets.description` y `ticket_comments.comment` conservan el original por diseño; los derivados re-sanitizados pueden conservar marcadores o fragmentos residuales si un falso negativo escapara.
- **Proveedor externo:** el texto sanitizado se envía a un tercero; falta aprobación de política de retención/entrenamiento y pruebas reales en staging.

## 9. Limitaciones

- No se ejecutaron operaciones remotas, migraciones, despliegues, cambios de secretos/Vault ni pruebas contra Supabase hosting/staging; no se asume staging existente.
- No se probaron JWT/RLS reales, `verify_jwt` desplegado, `pg_cron`/`pg_net`, proveedor real ni regresión E2E en navegador.
- La migración SQL local no se ejecutó ni se validó en motor PostgreSQL; su corrección sintáctica/funcional deberá comprobarse en staging con respaldo y autorización.
- Las pruebas de integración se ejecutaron a nivel de módulos compartidos con `fetch` simulado; los handlers Deno de las Edge Functions no se levantaron localmente (sí se verificaron tipos con `deno check`).
- No se afirma anonimización completa ni cobertura de rutas IA excluidas.
- No se modificaron datos históricos ni la rama/worktree IMAP.

## 10. Evidencia de protección de payloads

Pruebas automatizadas (`tests/sanitizacionIA.test.ts`) con `fetch` simulado y el script local de evidencia interceptaron todas las solicitudes HTTP. Resultado del script local (sin red):

```json
{
  "okCliente": true,
  "okAgente": true,
  "okCopiloto": true,
  "payloadsPrincipales": 3,
  "piiInBodiesPrincipales": false,
  "marcadoresPresentes": true,
  "reintentoHttp": {
    "llamadas": 2,
    "ok": true,
    "piiInBodies": false,
    "marcadoresPresentes": true
  },
  "fallbackMultiProveedor": {
    "llamadas": 2,
    "okPrimero": false,
    "motivoPrimero": "HTTP 400: {\"error\":\"[NOMBRE] [CORREO]\"}",
    "okSegundo": true,
    "piiInBodies": false
  },
  "salidaModeloAntesDePersistir": {
    "validado": true,
    "piiEnDerivados": false,
    "marcadoresEnDerivados": true
  }
}
```

Cadenas sintéticas sembradas y verificadas como ausentes en cuerpos HTTP y derivados: `Brayan`, `Reforma 123`, `brayan(at)cliente.mx`, `juan@cliente.mx`, `12345678`, `J. Pérez`, `ana.agente@komanda.mx`. Los marcadores `[NOMBRE]`, `[DIRECCION]`, `[CORREO]`, `[TELEFONO]` aparecen cuando corresponde. Los errores de sanitización impiden llamadas (prueba explícita con `fetch` que falla si se invoca) y la salida del modelo con PII en `intent`, `topics`, `evidence` y `recommendation` se re-sanitiza antes de considerarse persistible.

## 11. Estado de cada hallazgo P21

| Hallazgo | Severidad | Estado Fase 2.2 | Corrección / evidencia |
| --- | --- | --- | --- |
| P21-01 | CRÍTICO | **Abierto fuera del perímetro / delimitado** | No se modificaron servicios excluidos por instrucción expresa. Documentado en este informe, `security-and-privacy.md`, `architecture.md` y `privacy-pseudonymization-proposal.md`. No se presenta como cubierto. |
| P21-02 | ALTO | **Corregido en el corpus auditado con límites residuales** | `sanitizacion-ia.ts` v2.0: normalización NFKC/invisibles, correos ofuscados, teléfonos 7–9, direcciones sin vía, RFC con guiones, iniciales, apodos/minúsculas, URLs con códigos, sospecha fail-closed. Evidencia: pruebas P21-02 y payloads con `piiInBodies=false`. |
| P21-03 | MEDIO | **Implementado en código/diseño; migración local no ejecutada** | `SANITIZER_VERSION=2.0`, helpers de identidad/vigencia, payload con `sanitizer_version`; migración `20261229210000_...sql` preparada con columnas, unicidad, RPC de obsoletos y reprocesamiento controlado sin reactivar dead-letter. Validación real en BD pendiente. |
| P21-04 | MEDIO | **Corregido** | `sanitizarEstructuraParaIA` sanitiza claves/valores, rechaza no JSON, ciclos, profundidad, nodos, caracteres, claves peligrosas y colisiones; `try/catch` sin contenido; copiloto y `construirMensajeUsuarioCopiloto` fail-closed. Pruebas P21-04. |
| P21-05 | MEDIO | **Revisado / mitigado en el perímetro** | Derivados re-sanitizados antes de validar/persistir; cola y errores sin contenido; sin tablas de correspondencia; datos históricos intactos. Persisten riesgos residuales de tablas fuente y falsos negativos. |
| P21-06 | MEDIO/BAJO | **Mitigado en los dos flujos autorizados; rutas alternativas fuera de alcance** | Wrappers `manejarProcesadorSeguro` y `manejarCopilotoSeguro` capturan excepciones antes de `conTelemetriaEdge`; logs solo sanitizados; no se modificó `telemetria.ts` globalmente. |
| P21-07 | BAJO | **Corregido en lo autorizado** | Documentación de alcance/límites y pruebas ampliadas (99 en selección, 614 totales). |

## 12. Dictamen final

# **APTO CON OBSERVACIONES**

**Justificación:** para el perímetro autorizado de corrección de privacidad (Customer Experience & Communication Intelligence: `process-customer-interaction` e `intelligence-copilot`), los hallazgos P21-02, P21-04 y P21-06 fueron corregidos y verificados localmente; P21-03 quedó implementado en código/contrato con migración local preparada; P21-05 fue revisado con mitigaciones en derivados/cola/logs; P21-07 fue cubierto con pruebas y documentación. Las pruebas con proveedor simulado demuestran ausencia de PII original en payloads, reintentos, fallback y derivados persistibles, con bloqueo de llamadas ante fallos de sanitización.

No se otorga **APTO** pleno ni autorización de producción/staging porque:

1. P21-01 permanece abierto para el objetivo global de proveedores IA (servicios excluidos por instrucción expresa, no modificados).
2. La sanitización es heurística y no es anonimización completa; quedan falsos negativos documentados.
3. La migración local de versionado no se ejecutó ni validó contra base de datos y no existe autorización de staging.
4. No se ejecutaron pruebas remotas (JWT/RLS reales, `verify_jwt` desplegado, `pg_cron`/`pg_net`, proveedor real, E2E).

Se espera autorización explícita para cualquier fase posterior. No se realizó ninguna operación remota, push, merge, PR ni despliegue.
