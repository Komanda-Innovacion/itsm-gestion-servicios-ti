# Fase 4.18 — Fortalecimiento y validación del sanitizador de datos de experiencia del cliente

**Proyecto:** Komanda ITSM / Komanda Intelligence Dashboard

**Rama:** `feature/komanda-intelligence-dashboard`

**Fecha:** 2026-12-30

**Estado:** **APTO CON OBSERVACIONES** — correcciones locales implementadas y probadas; cambios no desplegados; sin modificaciones en producción.

> La validación humana independiente de la Fase 4.17 sigue pendiente y no forma parte de esta fase. Esta fase no procesa jobs, no invoca proveedores IA, no modifica análisis históricos y no altera el paquete ciego de evaluación humana.

---

## 1. Hallazgos de la Fase 4.17 que originaron el trabajo

La Fase 4.17 preparó un paquete ciego con interacciones reales sanitizadas. Durante los controles adicionales de privacidad se detectaron tres clases de residuos en interacciones históricas, por lo que esos casos se excluyeron del paquete:

1. **Residuo de token relacionado con el nombre del remitente** en el texto sanitizado.
2. **Identificador de remitente/nombre junto con un patrón numérico residual**.
3. **Patrón numérico de nueve dígitos no enmascarado** por el sanitizador, potencialmente identificable.

Los valores originales de esos residuos no se consultaron, no se reproducen y no se incluyeron en pruebas ni documentación. Esta fase trabajó exclusivamente con datos sintéticos y con el código local del sanitizador.

---

## 2. Causa raíz de los fallos de detección

### 2.1 Nombres de remitente de una sola palabra y encabezados

- `RE_NOMBRE_GENERAL` exige al menos **dos palabras capitalizadas**; un nombre de una sola palabra fuera de `NOMBRES_CONOCIDOS` (por ejemplo, un nombre o apodo no listado) no se enmascaraba.
- Los encabezados explícitos de remitente/contacto (`De:`, `Remitente:`, `Enviado por`, `Usuario:`, `Cita de`, etc.) no tenían un tratamiento específico; si el valor era un nombre único no listado, quedaba visible.
- `limpiarHtml()` eliminaba `<correo@dominio>` como si fuera una etiqueta HTML, dejando únicamente el nombre visible previo al correo (`Nombre <correo>`) sin el marcador de correo que permitiera reconocerlo como remitente.
- En firmas, `pareceBloqueFirma()` requería dos palabras capitalizadas, nombre conocido, rol, teléfono, correo o URL. Una firma con un nombre único desconocido tras `Atentamente,` o `Saludos,` no se eliminaba.
- La validación final `tieneResiduoSensible()` reutilizaba exactamente los mismos patrones limitados, por lo que el control fail-closed no detectaba estos residuos ni bloqueaba el texto.

### 2.2 Números de nueve dígitos con puntuación adyacente o contextos de identificador

- `RE_NUMERO_LOCAL` usaba los límites `(?<![\w+.-])\d{7,9}(?![\w.-])`. Cualquier número de 7–9 dígitos seguido de punto, guion o precedido de punto/guion/`+` quedaba fuera de detección. Ejemplos sintéticos reproducidos: `La referencia es 123456789.`, `Folio 123456789.`, `+123456789`.
- `RE_TELEFONO` no enmascaraba números locales de 7–9 dígitos sin separador interno y el prefijo `+` de un número de 9 dígitos no cumplía la condición de separador posterior.
- `esContextoDeSerie()` trataba `id`, `identificador`, `cuenta`, `contrato` y `extensión` como contextos de serie técnica, permitiendo que identificadores numéricos personales escaparan del enmascarado y de la validación final.
- La validación final repetía la misma lógica defectuosa de `RE_NUMERO_LOCAL`, de modo que el fail-closed no detectaba el número residual.

### 2.3 Salida del proveedor en el copiloto

- `process-customer-interaction` ya revalidaba y sanitizaba los campos derivados antes de persistirlos.
- `intelligence-copilot` devolvía la respuesta textual del proveedor sin una segunda pasada de sanitización/validación, por lo que un residuo generado o arrastrado por el modelo podía llegar a la respuesta HTTP.

### 2.4 Otros huecos detectados en el alcance de privacidad

- Tokens con prefijos de credenciales no cubiertos (`sbp_`, `sb_secret_`, `glpat-`, `npm_`, `pypi-`, `whsec_`, `dop_v1_`, entre otros).
- UUID internos no enmascarados.
- URLs sin esquema (`www.` o dominio desnudo con ruta/query sensible) no evaluadas por `sanitizarUrls`.
- Declaraciones personales sanitizadas entre comillas (`Mi correo es "[CORREO]"`) se marcaban como sospechosas por el chequeo de marcador al inicio, provocando un bloqueo innecesario en lugar de continuar con el texto ya saneado.
- Cantidades decimales con 7–9 dígitos enteros (`1234567.89`) se convertían en `[TELEFONO]` por la regla anterior.

---

## 3. Componentes revisados

- `supabase/functions/_shared/sanitizacion-ia.ts`
- `supabase/functions/_shared/customer-experience.ts`
- `supabase/functions/process-customer-interaction/index.ts` (revisado; sin cambios en esta fase)
- `supabase/functions/intelligence-copilot/index.ts` (se añadió validación de salida)
- `tests/sanitizacionIA.test.ts`
- `tests/customerExperience.test.ts`
- `tests/customerExperiencePrivacyVersioning.test.ts`
- `tests/intelligenceCopilot.test.ts`
- `docs/intelligence-dashboard/phase-4-17-human-validation-execution.md` (referencia de hallazgos; no modificado)

No se revisó ni modificó clasificación operativa, SLA, categorías, prioridades, estados, RPC, tablas, políticas RLS, migraciones, `classifyWithAI()`, `calculate_ticket_priority`, ni el modelo de datos de experiencia.

---

## 4. Cambios realizados

### 4.1 Encabezados, remitentes, citas y firmas

- Nuevo patrón de encabezados explícitos de persona/remitente (`De`, `From`, `Remitente`, `Enviado por`, `Enviada por`, `Autor/Autora`, `Firmado por`, `Firma`, `Usuario`, `Usuario remitente`, `Sender`, `Nombre`, `Contacto`, `Cliente`, `Solicitante`) con soporte para negritas markdown y para nombres de una sola palabra o usuarios con punto/guion/dígito.
- Se amplió el reconocimiento de introducciones (`respuesta de`, `mensaje de`, `correo de`, `enviado por`, `enviada por`, `firmado por`, `de parte de`, `cita de`, `llamar a`, `contactar a`, `escribir a`, `avisar a`, `responder a`, `autor:`, `remitente:`).
- Se conservan los correos entre ángulos (`Nombre <correo@dominio>`) durante `limpiarHtml()` para que pasen por la sanitización de correo y se detecte el nombre visible asociado.
- Se añadió detección de nombre inmediatamente antes de `[CORREO]` (con o sin `<...>`), excluyendo términos técnicos y palabras funcionales para no generar falsos positivos.
- En firmas, se reconoce como bloque de firma un nombre de una a cuatro palabras capitalizadas tras el cierre (`Atentamente,`, `Saludos,`, etc.), incluyendo nombres únicos fuera del léxico.

### 4.2 Números e identificadores

- `RE_NUMERO_LOCAL` ahora usa límites de letra/dígito (`\p{L}`, `\p{N}`, `_`) en lugar de excluir `.`, `-` o `+` adyacentes. Así se detectan `123456789.`, `123456789,`, `+123456789` y variantes equivalentes.
- Se distingue explícitamente:
  - **Fechas/versiones/IP/horas:** se conservan según `esFechaHoraOVersion`.
  - **Cantidades decimales legítimas:** `esCantidadDecimalEnTexto` evita enmascarar importes/mediciones como `1234567.89`.
  - **Referencias operativas:** solo números de 7–8 dígitos en contextos explícitos (`serie`, `serial`, `modelo`, `folio`, `ticket`, `orden`, `pedido`, `factura`, `versión`, `error`, `código`, `incidente`, `evento`) se conservan; los de 9 dígitos ya no se consideran referencia operativa permitida.
  - **Contextos de identificador personal:** `id`, `identificador`, `cuenta`, `contrato` ya no eximen del enmascarado.
- `RE_ID_PERSONAL` cubre también `ID`/`identificador`/`cuenta`/`contrato` seguidos de un valor alfanumérico con dígitos (aunque no haya `:` o `=`).
- Nuevo `RE_UUID` enmascara UUID internos como `[IDENTIFICADOR]`.
- El sanity check de residuos usa la misma función de decisión numérica que la fase de enmascarado, para que no exista divergencia entre sanitización y fail-closed.

### 4.3 URLs, dominios y tokens

- `RE_URL` cubre URLs con `http(s)`, `www.` y dominios desnudos con ruta/query. Se sigue aplicando `urlSensible` (`urlSensible` conserva URLs técnicas públicas como `https://docs.ejemplo.mx/guia/instalacion`).
- Se amplían prefijos de credenciales en `RE_LLAVE_PREFIJO` (`sbp_`, `sb_secret_`, `sb_publishable_`, `glpat-`, `npm_`, `pypi-`, `whsec_`, `dop_v1_`).
- La validación final revisa **todas** las URLs del texto, no solo la primera coincidencia.

### 4.4 Salida del copiloto

- Se añadió `sanitizarRespuestaCopilotoIA()` en `customer-experience.ts` y se aplica antes de devolver la respuesta en `intelligence-copilot/index.ts`.
- Si la respuesta del modelo contiene residuos o no puede sanitizarse, la función devuelve un error genérico `502` y registra únicamente el código técnico (`residuo_sensible_detectado`, etc.), sin contenido ni PII.

### 4.5 Declaraciones entre comillas

- `tieneSospechaPersonalNoResuelta()` acepta comillas o paréntesis alrededor del marcador ya sanitizado, evitando bloquear innecesariamente textos correctamente anonimizados como `Mi correo es "[CORREO]"`.

### 4.6 Archivos modificados en esta fase

- `supabase/functions/_shared/sanitizacion-ia.ts`
- `supabase/functions/_shared/customer-experience.ts`
- `supabase/functions/intelligence-copilot/index.ts`
- `tests/sanitizacionIA.test.ts`
- `tests/customerExperience.test.ts`
- `tests/customerExperiencePrivacyVersioning.test.ts`
- `docs/intelligence-dashboard/phase-4-18-sanitizer-hardening.md`

No se modificaron los paquetes de evaluación de la Fase 4.17 ni archivos de producción.

---

## 5. Comportamiento fail-closed

| Situación | Comportamiento |
|---|---|
| Entrada no es texto, `maxChars` inválido | `{ ok: false, codigo: "entrada_invalida" }`; no se construye prompt ni se llama al proveedor |
| Error interno de sanitización | `{ ok: false, codigo: "error_interno_sanitizacion" }`; no se incluye contenido en el error |
| Residuo sensible detectable tras sanitizar | `{ ok: false, codigo: "residuo_sensible_detectado" }`; no se devuelve el texto original |
| Preparación de análisis de interacción falla | `prepararAnalisisComunicacion` devuelve `{ ok:false, codigo }`; `process-customer-interaction` no invoca al proveedor y registra el fallo técnico terminal |
| Estructura JSON del copiloto con PII, ciclo, tipo no JSON o exceso de tamaño | `sanitizarEstructuraParaIA` devuelve error; no se construye el payload ni se llama al proveedor; el copiloto responde con error genérico |
| Salida del análisis de experiencia con residuos no sanitizables | `validarAnalisisComunicacion` rechaza con `Salida IA no sanitizable con seguridad`; no se persiste |
| Respuesta textual del copiloto con residuos no sanitizables o vacía | `sanitizarRespuestaCopilotoIA` falla; `intelligence-copilot` responde `502` genérico y registra solo el código |
| Logs/errores | Solo códigos técnicos o texto sanitizado; nunca contenido original, nombres, correos, teléfonos, tokens ni payloads |

No se cambió el contrato de códigos de exclusión existente (`entrada_invalida`, `error_interno_sanitizacion`, `residuo_sensible_detectado`).

---

## 6. Casos de prueba incorporados

Se añadieron **11 pruebas nuevas** en `tests/sanitizacionIA.test.ts` (además de actualizar las aserciones de versión en las pruebas existentes), todas con datos sintéticos:

1. Reproducción sintética de las tres clases de residuos de la Fase 4.17:
   - Nombre de remitente único (`De: Brenda`).
   - Identificador/usuario de remitente + identificador numérico (`Remitente: brenda.salgado` + `ID 123456789`).
   - Número de nueve dígitos con punto o en contexto de folio.
2. Nombres de remitente, encabezados markdown, citas, firmas, usuarios y nombre junto a correo entre ángulos.
3. Correos ofuscados/entre comillas, teléfonos nacionales/internacionales con separadores y variantes de nueve dígitos (`123456789`, `+123456789`, `123456789.`, `123456789,`).
4. Preservación de información legítima: importes decimales, fechas, versiones, IPs, puertos, rutas técnicas, número de serie de 8 dígitos, ticket/error de 7 dígitos y `TCK-900001`.
5. Identificadores numéricos, UUID y referencias internas sensibles.
6. URLs sensibles con/sin esquema, `www.`, tokens `sbp_` y URLs técnicas públicas preservadas.
7. Entradas ambiguas con fail-closed y verificación de que el resultado de error no contiene el texto original.
8. Evidencias y campos derivados de IA sanitizados; salida no sanitizable rechazada.
9. Respuesta del copiloto sanitizada y rechazo fail-closed de respuestas no seguras.
10. Bloqueo de invocación al proveedor (fetch simulado no llamado) cuando falla la preparación de entrada.
11. Alineación de versión `SANITIZER_VERSION = 2.1` con `VERSIONES_ACTUALES`.

Además se actualizaron las pruebas de versionado para reflejar que la versión vigente es `2.1` y que los análisis históricos `2.0` se conservan pero quedan marcados como no vigentes para reutilización.

---

## 7. Resultados de pruebas, lint, TypeScript y build

- **Pruebas focales** (`tests/sanitizacionIA.test.ts`, `tests/customerExperience.test.ts`, `tests/customerExperiencePrivacyVersioning.test.ts`, `tests/intelligenceCopilot.test.ts`): **148/148 PASS**.
- **Suite completa Vitest:** **729 PASS, 2 fallos preexistentes ajenos al alcance**:
  - `tests/ticketEmailTemplates.test.ts` (URL de portal esperada distinta).
  - `tests/transferService.test.ts` (datos de prueba de aprobaciones).
- **Lint focalizado (`oxlint`)** sobre archivos afectados: **0 errores**; advertencias existentes de importaciones/catch no usados en archivos previos, sin advertencias nuevas introducidas por los cambios de esta fase.
- **TypeScript focalizado** sobre `sanitizacion-ia.ts` y `customer-experience.ts` con `--strict`: **PASS**.
- **TypeScript app completo (`tsc -p tsconfig.app.json --noEmit`)**: errores preexistentes en `src/services/transferService.ts` y `src/services/transferStatsService.ts` (fuera del alcance); sin errores asociados a los archivos de esta fase.
- **Build (`npm run build`)**: **PASS**.
- **`git diff --check`**: **PASS**.
- **Revisión de secretos/PII en pruebas y documentación**: datos sintéticos exclusivamente; sin valores originales de la Fase 4.17 ni credenciales.

---

## 8. Versionado del sanitizador

- `SANITIZER_VERSION`: **`2.0` → `2.1`**.
- `SANITIZER_VERSION_LEGACY`: sin cambios (`1.0`).
- `PROMPT_VERSION`: sin cambios (`1.2`). No se requirió modificar el prompt porque la semántica de análisis y el contrato de evidencia no cambian.
- `SCHEMA_VERSION`: sin cambios (`1.1`). La forma persistida del análisis no cambia.
- Justificación del incremento: cambian patrones y controles de privacidad que pueden producir textos sanitizados distintos y rechazos fail-closed adicionales; los nuevos análisis deben distinguirse de los generados con `2.0`.
- El incremento es compatible con el versionado existente: no requiere migración nueva porque `sanitizer_version` ya es una columna textual versionada en el contrato SQL. En una fase de despliegue autorizada se deberá coordinar la configuración (`ia_experiencia_sanitizer_version` / `knowledge_config`) conforme al plan de Fase 4.15.

---

## 9. Compatibilidad con análisis históricos

- Los 7 análisis históricos existentes generados con `sanitizer_version = "2.0"` **no se modificaron, no se recalcularon y no se borraron**.
- Los registros históricos siguen siendo legibles y conservan sus versiones `1.1 / 1.0 / 2.0`.
- Bajo el contrato de versionado vigente, un análisis `2.0` deja de ser vigente frente a `2.1` y queda sujeto a reprocesamiento controlado cuando se apruebe una fase de liberación; esta fase no ejecutó ningún reprocesamiento.
- No se alteraron:
  - clasificación operativa de tickets, categorías, prioridades, SLA ni estados;
  - `classifyWithAI()` ni cálculo de prioridad;
  - modelo de datos de experiencia, RPC ni políticas RLS;
  - lógica de confianza, análisis insuficiente ni reglas de sentimiento;
  - contratos de evidencias `1.2/1.1`.
- Las interacciones excluidas en Fase 4.17 no se reprocesaron ni se incluyeron en el paquete ciego.

---

## 10. Limitaciones conocidas y riesgos pendientes

1. **Capa determinista, no NER:** un nombre desconocido aislado en el cuerpo del mensaje, sin contexto de saludo, presentación, verbo de reporte, encabezado, firma o correo asociado, puede seguir sin detectarse (límite documentado desde fases previas). Se recomienda evaluación con un componente NER privado antes de ampliar muestras o automatizar plenamente.
2. **Nombres en minúsculas sin contexto explícito:** si un remitente escribe un nombre desconocido en minúsculas en texto corrido sin etiqueta, no siempre es distinguible de una palabra común. Los encabezados y contextos de firma sí se cubren.
3. **Idiomas/escrituras no latinas y alias fuera de léxico:** siguen siendo un límite de la heurística.
4. **Falsos positivos posibles:** un encabezado `De:` seguido de una frase corta en minúsculas podría tratarse como nombre y enmascararse; se prefiere el comportamiento conservador de privacidad.
5. **Números de 9 dígitos:** ahora se enmascaran incluso en contextos de folio/referencia; si negocio requiere conservar referencias numéricas de 9 dígitos, deberá definirse un formato/etiqueta explícito y una política aprobada.
6. **Dominios desnudos sin ruta/query:** no se enmascaran si no son sensibles según `urlSensible`; los dominios con ruta/query sensible sí se cubren.
7. **Salidas de proveedor:** el copiloto ya valida la respuesta final; cualquier cambio futuro en otros consumidores de `llamadaChatIA` debe mantener la misma disciplina de sanitización previa y posterior.
8. **Históricos con `2.0`:** los textos históricos ya almacenados no se corrigen retroactivamente. Si se requiere reemplazo o re-saneamiento de evidencias históricas, debe hacerse en una fase autorizada específica, sin alterar análisis ni auditoría.

---

## 11. Recomendaciones para una futura ampliación de muestra

1. Antes de ampliar la muestra de validación humana, ejecutar en un entorno aislado una prueba de regresión con casos sintéticos y con copias sanitizadas de interacciones autorizadas, verificando que el nuevo `2.1` no genere bloqueos excesivos ni residuos residuales.
2. Definir una política formal de referencias numéricas permitidas (series, folios, tickets) para distinguir de forma explícita lo operativo de lo personal.
3. Incorporar evaluación de NER privado para nombres desconocidos aislados y textos no latinos, sin enviar contenido a servicios externos no aprobados.
4. Cuando exista autorización de despliegue, coordinar la migración de configuración a `sanitizer_version 2.1` junto con el contrato de versionado y el reprocesamiento controlado que se decida.
5. Repetir la selección del paquete de validación humana de Fase 4.17 en una fase posterior autorizada para verificar si los casos antes excluidos pueden anonimizarse con el sanitizador `2.1`, sin modificar los archivos del paquete ya preparado.
6. Mantener el principio de no usar datos reales en pruebas y de no incluir valores originales de residuos en documentación.

---

## 12. Confirmaciones de alcance

- **Producción:** no consultada ni modificada.
- **Jobs:** no procesados, reclamados, reintentados ni modificados.
- **Proveedores IA:** no invocados.
- **IA/cron:** no habilitados; permanecen en el estado previo (`ia_experiencia_habilitado=false`, cron en cero, según estado de producción de la fase anterior; no se realizó ninguna escritura).
- **Despliegues/migraciones:** no ejecutados.
- **RPC, tablas, políticas RLS:** sin cambios.
- **Paquetes de evaluación humana Fase 4.17:** sin cambios.
- **Análisis históricos:** sin cambios.
- **Git:** sin stage, commit, push ni merge; se conservaron todos los cambios locales preexistentes.
- **Fase 4.19:** no iniciada.
