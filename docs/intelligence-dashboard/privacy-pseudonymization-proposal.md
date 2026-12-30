# Sanitización y seudonimización para proveedores IA

**Estado:** capa determinista de sanitización **actualizada en Fases 2.2/2.4**
(`SANITIZER_VERSION = 2.0`, trabajo local en
`feature/komanda-intelligence-dashboard`). Fase 2.4 corrige nombres ante
verbos acentuados y tras “por”, homóglifos Unicode en correos, falsos
positivos técnicos (IP/de red, monitor/proceso, profesiones, ticket/error) y
endurece `sanitizarErrorParaRegistro` ante objetos hostiles. La capa NER
avanzada y el servicio privado de seudonimización descritos como alternativas
**no están implementados**. No se declara anonimización completa; los límites
residuales (nombres desconocidos aislados, apodos fuera del léxico, texto no
latino, referencias implícitas) siguen vigentes y se prueban y documentan en
`privacy-security-audit-phase-2-4.md` y `testing.md`.

**Fecha:** 2026-12-29
**Alcance autorizado:** contenido enviado a proveedores IA desde
`process-customer-interaction` (voz del cliente y respuestas de agente) y
`intelligence-copilot` (pregunta y contexto). Los demás servicios de IA
(`ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`,
`classify-ticket`, `receive-ticket-email` y `classifyWithAI`) quedan **fuera
del perímetro de esta fase** y no fueron modificados (ver delimitación P21-01).

## 1. Implementación de Fase 2.2

### Módulo compartido

`supabase/functions/_shared/sanitizacion-ia.ts` concentra la política:

- **Marcadores consistentes:** `[NOMBRE]`, `[CORREO]`, `[TELEFONO]`,
  `[DIRECCION]`, `[IDENTIFICADOR]`, `[DATO_SENSIBLE]`.
- **Sin tabla de correspondencia:** no se guarda ni se registra el valor
  original ni un mapeo a marcadores. Todos los nombres comparten `[NOMBRE]`
  (no se conserva identidad entre menciones).
- **Sin servicios externos:** todo el procesamiento es local, determinista y
  sin dependencias de red.
- **Normalización Unicode:** NFKC (convierte ancho completo y compatibilidades),
  decodificación de entidades HTML básicas (`&#64;`, `&commat;`, etc.) y
  eliminación de caracteres invisibles/controles bidireccionales (espacio de
  ancho cero, soft hyphen, marcas de dirección, selectores de variación).
- **API:** `sanitizarTextoParaIA(texto, opciones)` devuelve
  `{ ok: true, texto, marcadores }` o `{ ok: false, codigo }` con códigos
  técnicos (`entrada_invalida`, `error_interno_sanitizacion`,
  `residuo_sensible_detectado`). Nunca devuelve el texto original como
  alternativa.
- **Estructuras:** `sanitizarEstructuraParaIA(valor, maxChars)` valida que la
  entrada sea JSON compatible, sanitiza **claves y valores** de texto, detecta
  ciclos, impone profundidad máxima (12), nodos máximos (5 000), caracteres
  totales máximos (50 000) y rechaza `bigint`, `function`, `symbol`,
  `undefined`, `NaN`/`Infinity`, fechas/objetos no planos y colisiones de
  claves tras sanitizar. Todo el recorrido está dentro de `try/catch` y devuelve
  solo códigos técnicos, nunca contenido.

### Flujo de análisis de experiencia

`process-customer-interaction`:

1. Lee el ticket/comentario con `service_role` como antes.
2. Llama a `prepararAnalisisComunicacion(...)` en
   `_shared/customer-experience.ts`, que sanitiza el cuerpo del mensaje y el
   nombre de categoría con `maxChars=12000` y `maxChars=80`.
3. Si la sanitización devuelve error, lanza una exclusión técnica no
   reintentable y **no construye mensajes ni llama al proveedor**.
4. Construye el prompt según el rol de origen (`customer` o `agent`) y envía
   únicamente el texto sanitizado, categoría sanitizada y metadatos no
   personales (rol, canal, estado del ticket).
5. Valida la respuesta contra el texto sanitizado y vuelve a sanitizar los
   campos derivados (`intent`, `topics`, `evidence`, `recommendation`) antes de
   persistirlos.
6. Si se excluye por privacidad, registra únicamente
   `excluido_por_privacidad:<codigo>` como estado técnico terminal en la cola
   (`dead_letter` + `last_error`); no guarda contenido ni nombres.
7. El análisis persiste `prompt_version`, `schema_version` y
   `sanitizer_version`.

`intelligence-copilot`:

1. Construye el contexto determinista agregado (sin texto libre de clientes).
2. `construirContextoCopilot` sanitiza recursivamente claves y valores del
   contexto; si falla, lanza `ErrorSanitizacionIA`.
3. `construirMensajeUsuarioCopiloto` sanitiza la pregunta (máximo 2000
   caracteres) y vuelve a sanitizar el contexto antes de armar el payload;
   cualquier excepción se convierte en `{ ok: false, codigo }` fail-closed.
4. Ante fallo de sanitización responde 422 con mensaje genérico y **no llama
   al proveedor**; no registra la pregunta original.

### Adaptador de proveedores

`_shared/ai-proveedores.ts` no registra payloads ni claves. Los detalles de
error HTTP o de red del proveedor se sanitizan antes de devolverlos como motivo,
para que no arrastren datos personales a logs o `last_error`. El adaptador no
impone una compuerta global de sanitización; los flujos autorizados de esta
fase aplican `sanitizacion-ia.ts` antes de llamarlo. Los flujos ajenos a
inteligencia no fueron modificados en esta fase (P21-01, alcance delimitado).

### Logs y telemetría de los dos flujos

- `process-customer-interaction` y `intelligence-copilot` capturan cualquier
  excepción no controlada antes de llegar a `conTelemetriaEdge` y registran
  solo un mensaje sanitizado con `sanitizarErrorParaRegistro`; nunca exponen
  contenido, preguntas, payloads, respuestas completas, tokens ni credenciales.
- `telemetria.ts` no fue modificado globalmente para no afectar a otros
  servicios IA; la protección se aplica en los dos flujos autorizados.

## 2. Qué detecta la capa implementada

- **Correos:** estándar y ofuscados con `(arroba)`/`(punto)`, `[arroba]`/
  `[punto]`, `at`/`dot`, `(at)`/`(dot)`, arroba/punto como palabras, `@` de
  ancho completo, entidades HTML y caracteres invisibles intercalados.
- **Teléfonos:** nacionales e internacionales con separadores, paréntesis,
  prefijo `+` y extensiones; teléfonos locales de 7, 8 y 9 dígitos con contexto
  telefónico o aislados, excluyendo fechas, IPs, versiones y números
  etiquetados como serie/folio/ticket/modelo.
- **Nombres y apellidos:**
  - honoríficos (`Sr.`, `Lic.`, `Ing.`, `Dr.`, …);
  - presentaciones explícitas (`me llamo`, `mi nombre es`, `soy`, `habla`,
    `firma:`, etc.);
  - saludos (`Hola`, `Buenos días`, `Estimado`, …);
  - iniciales con punto (`J. Pérez`, `J. M. Pérez`);
  - diccionario de nombres, apellidos comunes y apodos/diminutivos;
  - contexto de reporte/comunicación (`Brayan reportó`, `brayan reportó`,
    `Juanito solicitó`), con minúsculas y nombres poco comunes;
  - pares/tripletas de palabras capitalizadas con lista de exclusión de
    términos funcionales, técnicos, marcas, meses, días y ciudades.
- **Direcciones:** con tipo de vía + número, colonia/fraccionamiento, código
  postal y ciudades mexicanas; contexto de domicilio (`Vivo en …`) y patrón de
  nombre de calle + número + colonia/ciudad sin palabra clave de vía
  (`Reforma 123, Centro`), filtrando términos técnicos.
- **Identificadores:** RFC (con o sin guiones), CURP, tarjetas, CLABE e
  identificadores personales etiquetados (empleado, cliente, cuenta, póliza,
  expediente, NSS/IMSS, pasaporte, ID).
- **Firmas de correo:** delimitador `--`, cierres de firma (`Atentamente`,
  `Saludos cordiales`, `Quedo atento`, …) con bloque de firma reconocible y
  líneas de dispositivo (`Enviado desde mi…`).
- **URLs:** con credenciales, parámetros sensibles (`token`, `email`, `session`,
  `api_key`, `code`, `código`, `invite`, `reset`, `verify`, `state`, `nonce`,
  etc.), tokens JWT, rutas con identificadores largos o rutas de
  usuario/perfil/invitación/restablecimiento/verificación.
- **Credenciales y secretos:** `Bearer`, `Authorization`, prefijos de API keys,
  JWT, asignaciones `token=`, `password:`, `api_key=`, contraseñas en primera
  persona, claves privadas PEM, hashes largos y cadenas token-like largas.
- **HTML y truncado:** comentarios, etiquetas, scripts/estilos, marcadores de
  correo entrante; truncado con `[contenido truncado]` después de sanitizar.

## 3. Política fail-closed implementada

| Situación | Comportamiento |
| --- | --- |
| Entrada no textual, `maxChars` inválido, texto vacío tras limpieza | `{ ok: false, codigo: "entrada_invalida" }`; no hay payload |
| Excepción interna del sanitizador | `{ ok: false, codigo: "error_interno_sanitizacion" }`; no hay payload |
| Residuo sensible detectable tras la sanitización (correo, RFC/CURP, teléfono, token, URL sensible, dirección, nombre reconocible, etc.) | `{ ok: false, codigo: "residuo_sensible_detectado" }`; no hay payload |
| Sospecha razonable de identidad/contacto no resuelta (`mi correo es …`, `mi RFC es …`, `mi teléfono es …`, `vivo en …`, `soy <token desconocido>`) sin marcador seguro | `{ ok: false, codigo: "residuo_sensible_detectado" }`; no hay payload |
| Estructura no JSON, ciclo, exceso de profundidad/tamaño, clave sensible irresoluble o colisión de claves | `{ ok: false, codigo }`; no se construye payload |
| Fallo en copiloto (pregunta, contexto o construcción) | Respuesta 422 genérica; no se llama a `llamadaChatIA` |
| Fallo en procesador | Trabajo terminal con `last_error = excluido_por_privacidad:<codigo>`; no se llama al proveedor ni se reintenta |
| Fallo del proveedor (distinto de privacidad) | Se conservan reintentos, backoff, fallback y dead-letter existentes; cada reintento vuelve a sanitizar desde la fuente |
| Falla el sanitizador de un campo derivado de la salida del modelo | La respuesta del modelo se rechaza; no se persiste contenido potencialmente sensible |

La creación de tickets, recepción de correos, comentarios y cálculo de SLA no
dependen de esta capa: los triggers de base de datos solo encolan y el
procesador corre desacoplado. Una exclusión de privacidad no bloquea el ITSM.

## 4. Persistencia, versionado, logs y trazabilidad

- **Sin tablas de correspondencia:** no se almacena el original ni un mapeo a
  marcadores. No se crean nuevas tablas en Fase 2.2.
- **Justificación de texto sanitizado persistido:** `customer_sentiment_analyses`
  conserva `topics` (≤8), `evidence` (≤5 extractos de ≤400 caracteres),
  `recommendation` e `intent` porque son el resultado funcional necesario para
  la UI, alertas y revisión humana. Esos campos se derivan del prompt ya
  sanitizado y se vuelven a sanitizar antes de persistirse; pueden contener
  marcadores como `[NOMBRE]`.
- **Fuente:** no se guarda el cuerpo completo del mensaje ni el texto original
  en tablas de inteligencia; el original sigue solo en `tickets.description` y
  `ticket_comments.comment`, con acceso staff por RLS. Las tablas fuente y los
  datos históricos no se modifican ni eliminan.
- **Cola:** `customer_interaction_jobs` no guarda contenido original; conserva
  hash, estados, error sanitizado y versiones objetivo.
- **Versionado (Fase 2.2):**
  - `SANITIZER_VERSION = 2.0`; `PROMPT_VERSION = 1.1`;
    `SCHEMA_VERSION = 1.0`.
  - La identidad lógica del análisis incluye `interaction_id`, `content_hash`,
    `prompt_version`, `schema_version` y `sanitizer_version`.
  - Reglas de negocio en `customer-experience.ts`:
    `claveLogicaAnalisis`, `esAnalisisVigente`, `requiereReprocesamiento`.
  - Migración local **no ejecutada**
    `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`:
    agrega `sanitizer_version` a análisis y columnas de versión a trabajos,
    actualiza la restricción única, reemplaza las RPC de registro/completado/
    backfill, agrega identificación de análisis obsoletos y una RPC
    administrativa de reprocesamiento controlado. Los dead-letter no se
    reactivan automáticamente.
- **Logs:** el procesador y el copiloto registran IDs internos, estados y
  códigos (`entrada_invalida`, `residuo_sensible_detectado`, etc.). No se
  registran payloads completos, cuerpos, nombres, correos, tabla de
  correspondencia ni contenido original. Una excepción no controlada se captura
  antes de `conTelemetriaEdge` y se registra sanitizada.

## 5. Falsos positivos y falsos negativos

### Evaluación local con datos sintéticos

La suite de `tests/sanitizacionIA.test.ts` incluye 38 pruebas unitarias y de
integración con proveedor simulado (sin llamadas reales) sobre casos sintéticos:
correos estándar/ofuscados, teléfonos, nombres comunes/poco comunes/minúsculas/
apodos/iniciales, direcciones con y sin vía, RFC con guiones, URLs con códigos,
estructuras JSON, sospecha no resuelta, fail-closed, reintentos, fallback y
persistencia derivada sanitizada.

Los falsos negativos identificados en la auditoría Fase 2.1 ya se corrigen en
el corpus sintético:

| Caso antes no detectado | Estado en Fase 2.2 |
| --- | --- |
| `Brayan reportó la falla` / `brayan reportó la falla` | `[NOMBRE]` |
| `Juanito reportó la falla` / apodos conocidos | `[NOMBRE]` |
| `Atendido por J. Pérez` | `[NOMBRE]` |
| `Vivo en Reforma 123, Centro` / `Reforma 123, Centro` | `[DIRECCION]` |
| `Teléfono 12345678` / `1234567` / `123456789` | `[TELEFONO]` |
| `Mi correo es juan (arroba) cliente (punto) mx` y variantes | `[CORREO]` |
| `Mi correo es juan at cliente dot com` / `juan(at)cliente.mx` | `[CORREO]` |
| `juan＠cliente.mx` / `juan\u200B@cliente.mx` | `[CORREO]` |
| `RFC GODE-561231-GR8` | `[IDENTIFICADOR]` |
| `https://app.ejemplo.mx/invite?code=abc123` | `[DATO_SENSIBLE]` |
| Claves JSON con nombre/correo/RFC | Sanitizadas o rechazadas por colisión |
| `BigInt`, función, símbolo, `undefined`, ciclo | Rechazados fail-closed |

### Falsos negativos residuales (limitaciones)

La capa determinista **no es un motor NER ni anonimización completa**. Siguen
existiendo límites documentados:

- Nombres desconocidos aislados, sin contexto de presentación, saludo, verbo de
  reporte, honorífico, inicial ni par capitalizado (p. ej. `Zxqv` solo).
- Apodos/diminutivos no incluidos en el léxico y sin contexto.
- Nombres en otros idiomas, transliteraciones, errores de dedo o separados por
  caracteres especiales no normalizados.
- Referencias implícitas ("mi casa", "donde mi mamá") o direcciones rurales sin
  formato reconocible.
- Datos sensibles fuera del alcance de nombres/direcciones (salud, cuentas
  bancarias sin etiqueta, secretos escritos de forma no convencional).
- Nombres de empresas/clientes en texto libre que no sigan los patrones
  anteriores.
- URLs planas sin parámetros ni rutas sensibles (se conservan por utilidad
  técnica; pueden contener un nombre en el dominio o ruta no listada).
- Detección de identidad basada en heurísticas de contexto: una redacción
  atípica puede escapar o forzar una exclusión conservadora.

### Falsos positivos esperables

- Números locales aislados de 7–9 dígitos (salvo contexto de serie/folio/ticket/
  fecha/versión) pueden enmascararse como `[TELEFONO]`.
- Palabras capitalizadas antes de verbos de reporte o bloques de nombre + número
  + colonia/ciudad pueden enmascararse como `[NOMBRE]`/`[DIRECCION]`.
- Expresiones con estructura `algo at otro dot algo` pueden interpretarse como
  correo ofuscado.
- Identificadores técnicos con formato `ID: ABC123` o `cuenta: ...` se
  enmascaran como `[IDENTIFICADOR]` por seguridad aunque sean de sistema.
- Contextos de domicilio genéricos (`Vivo en …`) se sustituyen por
  `[DIRECCION]` de forma conservadora.
- La heurística de firmas puede retirar un cierre de cortesía si va seguido de
  un bloque que parece firma; se evita cortar texto que continúa una frase.

Los falsos positivos se mitigan con la lista de términos técnicos/funcionales y
se corrigen en pruebas de regresión; se siguen midiendo con corpus sintéticos
antes de ampliar reglas.

## 6. Alternativas pendientes para eliminar los falsos negativos

La capa implementada reduce el riesgo, pero no resuelve nombres desconocidos
sin contexto ni direcciones sin formato. Para una segunda iteración (no
implementada, sujeta a autorización) siguen vigentes:

| Alternativa | Ventajas | Costos / riesgos |
| --- | --- | --- |
| NER local embebido en Edge Function | Sin salida de datos; sin servicio nuevo | Límites de runtime, latencia, empaquetado y precisión limitada |
| Servicio privado autohospedado de NER | Mayor precisión/recall; pruebas y versionado propios | Infraestructura nueva, red, disponibilidad y operación; fail-closed si cae |
| Diccionario acotado de nombres del ticket | Alta precisión para nombres ya conocidos | Solo cubre entidades presentes en metadatos; no terceros; riesgo de sobrelectura |
| No enviar texto libre / modelo autoalojado | Máxima reducción de exposición | Rediseño funcional y de infraestructura, mayor costo |

Recomendación pendiente: NER privado + reglas actuales, manteniendo
fail-closed y sin proveedor NER de terceros. Antes de implementarlo se debe
aprobar política de datos, alcance, umbrales y política ante detección incierta
(mientras tanto rige el fail-closed actual sobre errores, residuos y sospechas
no resueltas).

## 7. Delimitación del perímetro y riesgos residuales

- **Perímetro cubierto:** únicamente `process-customer-interaction`,
  `intelligence-copilot`, `_shared/sanitizacion-ia.ts`,
  `_shared/customer-experience.ts` y, cuando fue necesario, detalles de error
  del adaptador compartido. Los servicios `ai-chat`, `ai-portal-chat`,
  `ai-playground-chat`, `eos-ai`, `classify-ticket`, `receive-ticket-email` y
  `classifyWithAI` quedan **fuera del alcance autorizado** de Fase 2.2; no se
  modificaron y no se presentan como cubiertos.
- La capa determinista **no es anonimización completa**; los falsos negativos
  descritos pueden llegar al proveedor si aparecen en el mensaje.
- El proveedor externo sigue recibiendo el texto sanitizado; la selección de
  proveedor y su política de retención/entrenamiento debe aprobarse por
  separado.
- Antes de producción se debe aplicar de forma controlada la migración local
  de versionado en staging, decidir si el riesgo residual de nombres
  desconocidos/direcciones sin formato es aceptable o si se exige NER antes de
  habilitar el análisis.
- No se ejecutaron pruebas remotas, migraciones ni despliegues en esta fase.
