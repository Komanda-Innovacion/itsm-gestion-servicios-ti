# Fase 4.19 — Validación integral de privacidad y compatibilidad del sanitizador 2.1

**Proyecto:** Komanda ITSM / Komanda Intelligence Dashboard

**Rama:** `feature/komanda-intelligence-dashboard`

**Fecha:** 2026-12-30

**Dictamen:** **APTO CON OBSERVACIONES** — código y flujos locales de privacidad validados con `SANITIZER_VERSION = 2.1`; pendiente una dependencia de configuración para la futura liberación controlada.

> Esta fase fue exclusivamente local. No se consultó ni modificó producción, no se invocaron proveedores IA, no se procesaron jobs, no se ejecutaron migraciones ni despliegues y no se realizaron operaciones Git de stage, commit, push o merge.

---

## 1. Objetivo y alcance

Validar de extremo a extremo, con pruebas locales y datos sintéticos, que:

- los flujos de Customer Experience Intelligence aplican sanitización fail-closed antes de invocar al proveedor y vuelven a validar/sanitizar la salida antes de persistirla;
- el Intelligence Copilot sanitiza la pregunta y el contexto antes del proveedor, valida la respuesta textual con `sanitizarRespuestaCopilotoIA()` y no devuelve parcialmente respuestas inseguras;
- no existen rutas alternativas que permitan devolver, persistir o registrar información sensible sin pasar por los controles compartidos;
- la versión `2.1` del sanitizador es consistente en los componentes involucrados y conserva compatibilidad con los contratos existentes.

Alcance revisado:

- `supabase/functions/_shared/sanitizacion-ia.ts`
- `supabase/functions/_shared/customer-experience.ts`
- `supabase/functions/_shared/customer-interaction-processor.ts`
- `supabase/functions/process-customer-interaction/index.ts`
- `supabase/functions/intelligence-copilot/index.ts`
- `supabase/functions/_shared/ai-proveedores.ts` (revisión de rutas de error y logging; sin cambios)
- pruebas focales de sanitización, Customer Experience, versionado/privacidad y copiloto
- documentación de las fases 4.14 a 4.18 como referencia; sin modificar documentación histórica

No se modificaron clasificación operativa de tickets, categorías, prioridades, SLA, estados, `classifyWithAI()`, `calculate_ticket_priority`, RPC, tablas, políticas RLS, contrato de evidencias, lógica de confianza ni comportamiento determinista del copiloto con IA deshabilitada.

---

## 2. Componentes revisados y puntos de control

### 2.1 Sanitización compartida

`sanitizacion-ia.ts` es la única implementación del sanitizador y expone:

- `sanitizarTextoParaIA(texto, { maxChars })`: normaliza, sanitiza y ejecuta una validación final de residuos; devuelve éxito solo con texto saneado.
- `sanitizarEstructuraParaIA(estructura, maxChars)`: recorre recursivamente valores y claves de texto; falla cerrado ante tipos no JSON, ciclos, exceso de tamaño/profundidad, claves colisionadas o PII irresoluble.
- Códigos de exclusión estables: `entrada_invalida`, `error_interno_sanitizacion`, `residuo_sensible_detectado`. Los errores no contienen el texto original.

### 2.2 Customer Experience

Flujo revisado:

1. `process-customer-interaction` lee la interacción fuente y la categoría.
2. `prepararAnalisisComunicacion()` sanitiza contenido y categoría antes de construir los mensajes del proveedor. Si falla, devuelve `{ ok: false, codigo }` sin construir payload.
3. `process-customer-interaction` verifica `preparado.ok`; en caso negativo lanza `ErrorExclusionPrivacidad` terminal y no llama al proveedor.
4. `llamadaChatIA()` recibe solo los mensajes preparados y sanitizados. Los detalles HTTP de error pasan por `detalleErrorProveedorSeguro` (sanitizado) y no exponen claves ni contenido.
5. La respuesta del proveedor se parsea, se normaliza con `normalizarSalidaAnalisisBruta()` y Zod; `validarAnalisisComunicacion()` verifica evidencia y coherencia de rol.
6. `sanitizarAnalisisDerivado()` aplica una segunda barrera de `sanitizarTextoParaIA()` a `intent`, `recommendation`, `topics`, `excerpt`, `category` y `explanation` antes de devolver el resultado persistible.
7. Solo el resultado validado y sanitizado se envía a `completar_customer_interaction_job`, con `sanitizer_version: SANITIZER_VERSION` (`2.1`).
8. Los errores se registran con `sanitizarErrorParaRegistro()` o solo con el código técnico de privacidad.

### 2.3 Intelligence Copilot

Flujo revisado:

1. La pregunta se recorta en longitud y se valida el cuerpo/filtros; los datos de sesión se validan por JWT/rol.
2. Se consultan las RPC con el JWT del usuario (RLS activa).
3. Si la IA de experiencia está deshabilitada, la función devuelve `construirRespuestaCopilotoSinIA()` sin invocar proveedores ni cambiar el comportamiento determinista.
4. Si está habilitada, `construirContextoCopiloto()` excluye nombres, títulos, IDs internos y evidencia cruda y aplica `sanitizarEstructuraParaIA()` al contexto.
5. `construirMensajeUsuarioCopiloto()` sanitiza la pregunta con `sanitizarTextoParaIA()` y vuelve a sanitizar el contexto antes de armar el mensaje.
6. El proveedor recibe el prompt del sistema y el mensaje de usuario ya sanitizados.
7. La respuesta textual del proveedor pasa por `sanitizarRespuestaCopilotoIA()`; si falla, se responde `502` genérico, se registra solo el código técnico y no se entrega texto parcial.
8. La evidencia devuelta a la UI en el copiloto proviene de campos estructurados de las RPC (`risk_reasons` de valores controlados por SQL y folios `TCK-...`), no de texto libre de interacciones ni del modelo.

---

## 3. Hallazgos e inconsistencias encontradas

### 3.1 Residuos parcialmente ocultos que evadían la sanitización

Se detectó que identificadores parcialmente ocultos con máscaras no se enmascaraban ni bloqueaban:

- correos parciales del tipo `bre***@ejemplo.invalid` o `brenda@ejemplo.***`;
- teléfonos parciales del tipo `+52 55 **** 5678`, especialmente cuando no había declaración personal explícita;
- identificadores parciales del tipo `ID ****1234` o `cuenta: ****5678`.

**Riesgo:** podían conservar dominio, parte del usuario o últimos dígitos en el texto enviado al proveedor o en una respuesta.

**Corrección:** se añadieron patrones específicos de correo parcial, teléfono parcial e identificador parcial, con sustitución por marcadores y verificación residual fail-closed.

### 3.2 Falso positivo de `RE_TELEFONO` sobre importes/decimales concatenados

La validación integral detectó que la expresión de teléfono anterior podía capturar de forma codiciosa varios números separados por espacios, puntos y paréntesis dentro de una misma coincidencia. Ejemplo sintético reproducido: una línea con `$1,234,567.89 (1234567.89)` terminaba enmascarando parte de una cantidad legítima como `[TELEFONO]` fuera de contexto telefónico.

**Riesgo:** pérdida de información legítima y alteración innecesaria de contenido operativo.

**Corrección:** `RE_TELEFONO` se reestructuró para reconocer un teléfono con prefijo opcional, área opcional entre paréntesis y grupos de dígitos separados por un único separador; la comprobación de cantidades decimales se mantiene y se añadieron pruebas de importes, porcentajes, decimales y fechas.

### 3.3 Nombres en minúsculas tras saludo con separador explícito

Un vocativo en minúsculas con coma/separador explícito después del saludo (`Hola, brenda, ...`) no era detectado por la regla de saludo, que solo reconocía nombres capitalizados o del léxico.

**Riesgo:** nombre de una sola palabra en minúsculas podía escapar al proveedor.

**Corrección:** se agregó reconocimiento de vocativo en minúsculas con separador explícito y prueba sintética asociada.

### 3.4 Nombres de usuario tras verbos de contacto

Un nombre de usuario con punto (`Contactar a brenda.salgado`) podía dejar el nombre o parte de él sin enmascarar porque la expresión de introducción no aceptaba tokens con punto y el verbo no estaba en la lista de alta confianza.

**Corrección:** la expresión de introducción acepta tokens con punto/guion/guion bajo y los verbos de contacto (`llamar a`, `contactar a`, `escribir a`, `avisar a`, `responder a`) se reconocen como contexto de alta confianza. Se añadió prueba de extremo a extremo sobre la recomendación del análisis.

### 3.5 Conservación demasiado amplia de etiquetas con `@`

`limpiarHtml()` conservaba cualquier etiqueta `<...>` que contuviera `@` para no perder correos entre ángulos. Eso podía conservar marcado HTML con atributos que contuvieran un correo.

**Corrección:** solo se conserva una etiqueta que tenga exactamente forma de correo simple entre ángulos; cualquier otra etiqueta HTML se elimina. Se conserva la sanitización del correo y del nombre visible asociado.

### 3.6 Dependencia de versión en la configuración SQL histórica

El código TypeScript y las Edge Functions usan correctamente `SANITIZER_VERSION = "2.1"`, `PROMPT_VERSION = "1.2"` y `SCHEMA_VERSION = "1.1"`. Sin embargo, la migración histórica `20261229210000_customer_experience_privacy_versioning.sql` define valores objetivo por defecto `1.1 / 1.0 / 2.0` en `knowledge_config` (`ia_experiencia_prompt_version`, `ia_experiencia_schema_version`, `ia_experiencia_sanitizer_version`).

**Impacto:** una futura liberación controlada debe actualizar coordinadamente la configuración de versiones objetivo a `1.2 / 1.1 / 2.1` mediante el procedimiento autorizado correspondiente. Esta fase **no** editó migraciones, tablas, RPC ni configuración remota por estar fuera de autorización.

### 3.7 Verificación de rutas alternativas

Se revisaron los consumidores de `sanitizarTextoParaIA`, `sanitizarEstructuraParaIA`, `sanitizarRespuestaCopilotoIA` y `llamadaChatIA` en el repositorio:

- `process-customer-interaction`: sanitización previa antes de `analizarConFallback`/`llamadaChatIA`, validación/segunda sanitización antes de `completar_customer_interaction_job`.
- `intelligence-copilot`: construcción de contexto y mensaje sanitizados antes de la llamada al proveedor; respuesta del proveedor sanitizada antes de responder; camino determinista con IA deshabilitada no invoca proveedor.
- Otros consumidores de `llamadaChatIA`/streaming (`ai-chat`, `ai-playground-chat`, `ai-portal-chat`, `eos-ai`, etc.) están fuera del alcance de Customer Experience/Copilot de esta fase y no se modificaron; no se identificó una ruta alternativa dentro de los flujos validados.

---

## 4. Flujo de datos validado

### 4.1 Customer Experience Intelligence

```
interacción (ticket/comentario/correo)
  -> prepararAnalisisComunicacion()
       -> sanitizarTextoParaIA(contenido)
       -> sanitizarTextoParaIA(categoría)
       -> si falla: { ok:false, codigo } -> job excluido, SIN proveedor
  -> mensajes sanitizados
       -> llamadaChatIA() [proveedor]
  -> respuesta cruda
       -> normalizarSalidaAnalisisBruta()
       -> Zod
       -> validarAnalisisComunicacion()
            -> coherencia de rol/rangos/evidencia
            -> sanitizarAnalisisDerivado()
                 -> sanitizarTextoParaIA() por cada campo textual
            -> si falla: rechazo sin persistir
  -> completar_customer_interaction_job()
       -> sanitizer_version = 2.1
```

### 4.2 Intelligence Copilot

```
pregunta + filtros + JWT
  -> consultas RPC con RLS
  -> si ia_experiencia_habilitado=false:
       -> construirRespuestaCopilotoSinIA() [sin proveedor]
  -> construirContextoCopiloto()
       -> exclusión de campos sensibles
       -> sanitizarEstructuraParaIA()
  -> construirMensajeUsuarioCopiloto()
       -> sanitizarTextoParaIA(pregunta)
       -> sanitizarEstructuraParaIA(contexto)
  -> llamadaChatIA() [proveedor]
  -> sanitizarRespuestaCopilotoIA(respuesta)
       -> si falla: 502 genérico + log solo con código
  -> respuesta HTTP sanitizada
```

---

## 5. Resultados de las pruebas de privacidad

Se añadieron **12 pruebas sintéticas nuevas** (6 en `tests/sanitizacionIA.test.ts`, 3 en `tests/customerExperience.test.ts` y 3 en `tests/intelligenceCopilot.test.ts`), además de las pruebas preexistentes de las fases anteriores.

Cobertura nueva:

- **A. Identidad y contacto:** nombres de una sola palabra, nombres desconocidos, encabezados `De`, `Remitente`, `Enviado por`, firmas, nombres junto a correos, correos entre ángulos, correos parcialmente ocultos, teléfonos y teléfonos parcialmente ocultos, saludos con vocativo en minúsculas.
- **B. Identificadores:** secuencias de nueve dígitos con punto/coma/`+`, UUID, identificadores personales, cuentas y contratos, identificadores parcialmente ocultos y preservación de referencias operativas legítimas de 7 y 8 dígitos (`TCK-...`, ticket/error/serie/modelo/orden).
- **C. Contenido técnico:** URLs con y sin esquema, dominios con ruta sensible, `www.`, prefijos `sk-`, `ghp_`, `glpat-`, `npm_`, `sbp_`, `sb_secret_`, `AKIA`, JWT sintético, `Bearer`, clave privada sintética, `api_key=...` y hex largo; URLs técnicas públicas preservadas.
- **D. Casos legítimos:** fechas, montos con separadores de miles, decimales, porcentajes, tickets, folios, series, modelos, órdenes, IP, versión y puerto; se comprobó que no se convierten en marcadores de teléfono/identificador.
- **E. Casos ambiguos y mixtos:** texto con PII y datos técnicos combinados, entradas con contexto personal ambiguo y fail-closed sin contenido en el resultado. Se documentan como límites residuales los nombres desconocidos aislados y el texto no latino.

También se validó la sanitización de errores con los nuevos patrones (`De:`, referencia numérica, correo parcial) sin exponer contenido.

---

## 6. Resultados de pruebas de integración

- **Customer Experience:**
  - contrato estático de `process-customer-interaction`: preparación sanitaria antes del proveedor, validación/segunda barrera antes de persistir, versión `SANITIZER_VERSION`, logs sin contenido;
  - simulación de análisis completo: entrada con PII y datos técnicos, salida del modelo con PII en `intent`, `topics`, `evidence`, `recommendation`; ningún dato sintético sensible llegó al payload ni al resultado validado; los marcadores y referencias legítimas permanecieron;
  - bloqueo de entrada y salida no sanitizables sin exponer originales;
  - clave lógica con `1.2 / 1.1 / 2.1`; análisis históricos `1.0`/`2.0` no vigentes para reutilización, sin modificarlos.
- **Intelligence Copilot:**
  - contexto con PII en `risk_reasons` queda enmascarado y conserva folio/métricas;
  - pregunta y contexto sanitizados antes del proveedor; metadatos numéricos y `TCK-...` preservados;
  - contexto o pregunta no sanitizables bloquean sin devolver contenido;
  - `sanitizarRespuestaCopilotoIA()` enmascara la respuesta y bloquea respuestas inseguras sin parciales;
  - contrato estático: camino determinista sin IA antes del bucle de proveedores; respuesta del proveedor sanitizada antes de la respuesta HTTP; sin ruta que devuelva `contenidoRespuesta` crudo;
  - comportamiento determinista con IA deshabilitada sin llamadas a proveedor conservado (pruebas existentes).

---

## 7. Resultados de pruebas, lint, TypeScript, build y Deno

- **Pruebas focalizadas** (`sanitizacionIA`, `customerExperience`, `customerExperiencePrivacyVersioning`, `intelligenceCopilot`): **160/160 PASS**.
- **Suite completa Vitest:** **741 PASS, 2 fallos preexistentes ajenos al alcance**:
  - `tests/ticketEmailTemplates.test.ts` (URL de portal esperada distinta, preexistente);
  - `tests/transferService.test.ts` (`items[0]` indefinido en prueba de aprobaciones, preexistente).
- **Oxlint sobre archivos modificados:** **0 errores**; advertencias preexistentes de variables/catch no usados, sin advertencias nuevas atribuibles a esta fase.
- **TypeScript focalizado (`--strict`)** sobre `sanitizacion-ia.ts` y `customer-experience.ts`: **PASS**.
- **TypeScript app (`tsc -p tsconfig.app.json --noEmit`)**: errores preexistentes en `src/services/transferService.ts` y `src/services/transferStatsService.ts`, fuera del alcance; no aparecen errores en los archivos de esta fase.
- **Build de producción (`npm run build`)**: **PASS**.
- **Deno check** de `supabase/functions/process-customer-interaction/index.ts` y `supabase/functions/intelligence-copilot/index.ts`: **PASS** con Deno 2.9.10.
- **`git diff --check`:** **PASS**.
- **Revisión de residuos sensibles en archivos modificados y documentación:** solo datos sintéticos en pruebas; sin secretos ni valores reales.

---

## 8. Compatibilidad con versiones anteriores y versionado

### Versiones

| Componente | Valor validado |
|---|---|
| `SANITIZER_VERSION` | `2.1` |
| `PROMPT_VERSION` | `1.2` |
| `SCHEMA_VERSION` | `1.1` |
| `SANITIZER_VERSION_LEGACY` | `1.0` |
| `VERSIONES_ACTUALES` | `1.2 / 1.1 / 2.1` |

- `process-customer-interaction` escribe `sanitizer_version: SANITIZER_VERSION` en el payload del análisis.
- `customer-experience.ts` mantiene la clave lógica y el contrato de vigencia con `VERSIONES_ACTUALES`.
- `SANITIZER_VERSION = 2.1` es consistente en código y pruebas.
- **Pendiente de liberación:** la configuración SQL histórica de `knowledge_config` mantiene valores objetivo `1.1 / 1.0 / 2.0`; debe actualizarse a `1.2 / 1.1 / 2.1` en la fase de liberación autorizada, sin editar migraciones aplicadas en esta fase.
- No se modificaron los análisis históricos existentes (7 análisis con versiones anteriores); no se ejecutaron reprocesamientos.

### Compatibilidad de contratos

Sin cambios en:

- clasificación operativa, categorías, prioridades, SLA ni estados;
- `classifyWithAI()`, `calculate_ticket_priority`;
- RPC, tablas, RLS, migraciones o configuración remota;
- contrato de evidencias `1.2 / 1.1` y lógica de confianza;
- semántica de `insufficient_evidence`, `undetermined` y sentimiento;
- respuesta determinista del copiloto con IA deshabilitada.

---

## 9. Riesgos y limitaciones pendientes

1. **Capa heurística determinista, no NER:** nombres desconocidos aislados sin contexto, alias fuera del léxico y texto no latino pueden escapar; se recomienda NER privado antes de ampliar automatización o muestra.
2. **Nombres en minúsculas sin contexto:** un nombre desconocido en minúsculas en texto corrido sin saludo/encabezado/firma/verbo de reporte sigue siendo ambiguo; se cubrieron los contextos explícitos y se documenta el límite.
3. **Dominios desnudos sin ruta/query:** no se enmascaran si no son sensibles según `urlSensible`, para preservar referencias técnicas legítimas.
4. **Históricos `2.0`:** los textos ya almacenados no se reescriben retroactivamente; un reprocesamiento o re-saneamiento requerirá fase autorizada.
5. **Dependencia de configuración:** actualizar `knowledge_config` a `1.2 / 1.1 / 2.1` es requisito para que la liberación controlada de `SANITIZER_VERSION 2.1` sea coherente con la versión objetivo de la base.
6. **Formatos exóticos:** la regex estructurada de teléfono cubre los formatos sintéticos validados; formatos inusuales o números partidos por caracteres arbitrarios pueden requerir revisión futura.
7. **Validación humana:** la muestra de evaluación humana de Fase 4.17 sigue pendiente de evaluadores reales; no forma parte de esta validación técnica.

---

## 10. Hallazgos pendientes

- Coordinar en la fase de liberación la actualización de `knowledge_config` y, si aplica, la migración de versiones objetivo `1.2 / 1.1 / 2.1`, sin reutilizar la migración histórica como si ya estuviera aplicada.
- Decidir si se requiere re-saneamiento de evidencias históricas generadas con `2.0`; esta fase no lo hizo.
- Mantener las restricciones de no usar datos reales en pruebas y de no exponer tokens/secretos en documentación.
- Evaluar la incorporación de NER privado y ampliación controlada de muestra cuando exista autorización y recursos humanos.

---

## 11. Dictamen técnico final

**APTO CON OBSERVACIONES.**

La versión `2.1` del sanitizador está técnicamente validada en los flujos locales de Customer Experience Intelligence e Intelligence Copilot: las validaciones ocurren antes y después del proveedor, los casos ambiguos aplican fail-closed, no se encontraron rutas alternativas en los componentes revisados, las pruebas focalizadas pasan y no se introdujeron regresiones atribuibles a esta fase. La **observación** principal es la actualización coordinada pendiente de la configuración de versiones objetivo en `knowledge_config` (`2.0` configurado frente a `2.1` en código) durante la futura liberación controlada.

No se autoriza ni ejecuta liberación en esta fase. No se inicia la Fase 4.20.

---

## 12. Confirmación de integridad de alcance

- **Producción:** no consultada ni modificada.
- **Proveedores IA:** no invocados.
- **Jobs:** no procesados, reclamados, reintentados ni modificados.
- **IA/cron:** no habilitados.
- **Migraciones/despliegues/RPC/tablas/RLS:** sin cambios ni ejecución.
- **Análisis históricos:** sin modificar ni recalcular.
- **Paquetes de evaluación humana Fase 4.17:** sin modificar.
- **Git:** sin stage, commit, push ni merge; cambios locales preexistentes preservados.
- **Fase 4.20:** no iniciada.
