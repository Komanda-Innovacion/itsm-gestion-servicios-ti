# Sanitización y seudonimización para proveedores IA

**Estado:** capa determinista de sanitización **implementada** en Fase 2
(commit de trabajo en `feature/komanda-intelligence-dashboard`). La capa NER
avanzada y el servicio privado de seudonimización descritos como alternativas
**no están implementados**. No se declara anonimización completa.

**Fecha:** 2026-12-29
**Alcance:** contenido enviado a proveedores IA desde
`process-customer-interaction` (voz del cliente y respuestas de agente) y
`intelligence-copilot` (pregunta y contexto).

## 1. Implementación de Fase 2

### Módulo compartido

`supabase/functions/_shared/sanitizacion-ia.ts` concentra la política:

- **Marcadores consistentes:** `[NOMBRE]`, `[CORREO]`, `[TELEFONO]`,
  `[DIRECCION]`, `[IDENTIFICADOR]`, `[DATO_SENSIBLE]`.
- **Sin tabla de correspondencia:** no se guarda ni se registra el valor
  original ni un mapeo a marcadores. Todos los nombres comparten `[NOMBRE]`
  (no se conserva identidad entre menciones).
- **Sin servicios externos:** todo el procesamiento es local, determinista y
  sin dependencias de red.
- **API:** `sanitizarTextoParaIA(texto, opciones)` devuelve
  `{ ok: true, texto, marcadores }` o `{ ok: false, codigo }` con códigos
  técnicos (`entrada_invalida`, `error_interno_sanitizacion`,
  `residuo_sensible_detectado`). Nunca devuelve el texto original como
  alternativa.
- **Estructuras:** `sanitizarEstructuraParaIA` recorre objetos/arreglos y
  sanitiza todos los valores de texto antes de construir el payload.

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

`intelligence-copilot`:

1. Construye el contexto determinista agregado (sin texto libre de clientes).
2. `construirContextoCopilot` sanitiza recursivamente todos los valores de
   texto del contexto; si falla, lanza `ErrorSanitizacionIA`.
3. `construirMensajeUsuarioCopiloto` sanitiza la pregunta (máximo 2000
   caracteres) y vuelve a sanitizar el contexto antes de armar el payload.
4. Ante fallo de sanitización responde 422 con mensaje genérico y **no llama
   al proveedor**; no registra la pregunta original.

### Adaptador de proveedores

`_shared/ai-proveedores.ts` no registra payloads ni claves. Además, los
detalles de error HTTP o de red del proveedor se sanitizan antes de devolverlos
como motivo, para que no arrastren datos personales a logs o `last_error`.
Los flujos ajenos a inteligencia (`classifyWithAI`, recepción de correo,
asistente general) no se modificaron en esta fase por compatibilidad.

## 2. Qué detecta la capa implementada

- Correos electrónicos estándar y ofuscados (`[at]`/`arroba`, `[dot]`/`punto`).
- Teléfonos nacionales e internacionales con separadores, paréntesis,
  prefijo `+` y extensiones; excluye fechas, IPs y versiones comunes.
- Nombres y apellidos mediante heurísticas deterministas:
  - honoríficos (`Sr.`, `Lic.`, `Ing.`, `Dr.`, …);
  - presentaciones explícitas (`me llamo`, `mi nombre es`, `soy`, `habla`,
    `firma:`, etc.);
  - saludos (`Hola`, `Buenos días`, `Estimado`, …);
  - diccionario de nombres y apellidos comunes en español;
  - pares/tripletas de palabras capitalizadas con lista de exclusión de
    términos funcionales, técnicos, marcas, meses, días y ciudades.
- Direcciones físicas con tipo de vía + número, colonia/fraccionamiento,
  código postal y ciudades mexicanas frecuentes.
- RFC, CURP, tarjetas, CLABE e identificadores personales etiquetados
  (empleado, cliente, cuenta, póliza, expediente, NSS/IMSS, pasaporte, ID).
- Firmas de correo: delimitador `--`, cierres de firma (`Atentamente`,
  `Saludos cordiales`, `Quedo atento`, …) con bloque de firma reconocible y
  líneas de dispositivo (`Enviado desde mi…`).
- URLs con credenciales, parámetros sensibles (`token`, `email`, `session`,
  `api_key`, etc.), tokens JWT, rutas con identificadores largos o rutas de
  usuario/perfil/restablecimiento.
- Credenciales y secretos: `Bearer`, `Authorization`, prefijos de API keys,
  JWT, asignaciones `token=`, `password:`, `api_key=`, contraseñas en primera
  persona, claves privadas PEM, hashes largos y cadenas token-like largas.
- HTML, comentarios, etiquetas, scripts/estilos y marcadores de correo
  entrante; truncado con `[contenido truncado]`.

## 3. Política fail-closed implementada

| Situación | Comportamiento |
| --- | --- |
| Entrada no textual, `maxChars` inválido, texto vacío tras limpieza | `{ ok: false, codigo: "entrada_invalida" }`; no hay payload |
| Excepción interna del sanitizador | `{ ok: false, codigo: "error_interno_sanitizacion" }`; no hay payload |
| Residuo sensible detectable tras la sanitización (correo, RFC/CURP, teléfono, token, URL sensible, dirección, nombre explícito reconocible, etc.) | `{ ok: false, codigo: "residuo_sensible_detectado" }`; no hay payload |
| Fallo en copiloto | Respuesta 422 genérica; no se llama a `llamadaChatIA` |
| Fallo en procesador | Trabajo terminal con `last_error = excluido_por_privacidad:<codigo>`; no se llama al proveedor ni se reintenta |
| Fallo del proveedor (distinto de privacidad) | Se conservan reintentos, backoff, fallback y dead-letter existentes; cada reintento vuelve a sanitizar desde la fuente |
| Falla el sanitizador de un campo derivado de la salida del modelo | La respuesta del modelo se rechaza; no se persiste contenido potencialmente sensible |

La creación de tickets, recepción de correos, comentarios y cálculo de SLA no
dependen de esta capa: los triggers de base de datos solo encolan y el
procesador corre desacoplado. Una exclusión de privacidad no bloquea el ITSM.

## 4. Persistencia, logs y trazabilidad

- No se crean tablas ni columnas nuevas; no se almacena tabla de
  correspondencia.
- **Justificación de texto sanitizado persistido:** `customer_sentiment_analyses`
  conserva `topics` (≤8), `evidence` (≤5 extractos de ≤400 caracteres),
  `recommendation` e `intent` porque son el resultado funcional necesario para
  la UI, alertas y revisión humana. Esos campos se derivan del prompt ya
  sanitizado y se vuelven a sanitizar antes de persistirse; pueden contener
  marcadores como `[NOMBRE]`.
- No se guarda el cuerpo completo del mensaje ni el texto original en tablas
  de inteligencia; el original sigue solo en `tickets.description` y
  `ticket_comments.comment`, con acceso staff por RLS.
- `customer_interactions` conserva referencia, hash y metadatos mínimos.
- `last_error` guarda solo código técnico/error sanitizado y truncado.
- Logs: el procesador y el copiloto registran IDs internos, estados y códigos
  (`entrada_invalida`, `residuo_sensible_detectado`, etc.). No se registran
  payloads completos, cuerpos, nombres, correos, tabla de correspondencia ni
  contenido original.
- `PROMPT_VERSION` se incrementó a `1.1`; `SANITIZER_VERSION = 1.0`. El hash de
  idempotencia de la cola sigue siendo el del contenido fuente; la unicidad de
  análisis incluye `prompt_version`. Los análisis históricos previos a esta
  política no se reutilizan como si fueran sanitizados.

## 5. Falsos positivos y falsos negativos medidos

### Evaluación local con datos sintéticos

Se evaluó el sanitizador localmente sobre un corpus sintético de **59 casos
sensibles (79 elementos etiquetados)** y **20 mensajes técnicos benignos**:

- Elementos sensibles eliminados: **75/79 (94.9%)**.
- Casos sensibles completos (sin elementos originales y con marcador
  esperado): **55/59 (93.2%)**.
- Falsos positivos en los 20 mensajes benignos: **0/20 (0%)**.

Estas cifras son solo de ese corpus sintético, no de tráfico real y no
constituyen una garantía de anonimización. Los 4 elementos no detectados
corresponden a falsos negativos conocidos:

| Falso negativo conocido | Ejemplo | Motivo |
| --- | --- | --- |
| Apodo o diminutivo | `Juanito reportó la falla` | No está en el diccionario ni en un patrón de nombre explícito |
| Nombre poco común aislado | `Brayan reportó la falla` | No está en el diccionario y no forma par capitalizado |
| Nombre poco común en minúsculas sin contexto | `brayan reportó la falla` | Requiere contexto explícito o diccionario |
| Dirección sin palabra clave de vía | `Vivo en Reforma 123, Centro` | Sin `Calle`/`Av.`/`Col.`/`C.P.` no se reconoce como dirección |

Otros límites no cubiertos por el corpus:

- Nombres en otros idiomas, transliteraciones, nombres con errores de dedo o
  separados por caracteres especiales.
- Referencias implícitas ("mi casa", "donde mi mamá") o direcciones rurales sin
  formato reconocible.
- Datos sensibles fuera del alcance de nombres/direcciones (salud, cuentas
  bancarias sin etiqueta, secretos escritos de forma no convencional).
- Teléfonos locales de 7–9 dígitos sin separadores ni prefijo.
- Nombres de empresas/clientes en texto libre que no sigan los patrones
  anteriores.
- URLs planas sin parámetros ni rutas sensibles (se conservan por utilidad
  técnica; pueden contener un nombre en el dominio o ruta no listada).

### Falsos positivos esperables

- Identificadores técnicos con formato `ID: ABC123` o `cuenta: ...` se
  enmascaran como `[IDENTIFICADOR]` por seguridad aunque sean de sistema.
- Frases de dos palabras capitalizadas fuera de la lista de exclusión pueden
  enmascararse como `[NOMBRE]` (por ejemplo, un nombre de producto poco común o
  una combinación técnico-comercial).
- Apellidos que también son palabras comunes pueden enmascararse cuando se
  escriben capitalizados.
- La heurística de firmas puede retirar un cierre de cortesía si va seguido de
  un bloque que parece firma; se evita cortar texto que continúa una frase.

Los falsos positivos se mitigan con la lista de términos técnicos/funcionales y
se corrigen en pruebas de regresión; se siguen midiendo con corpus sintéticos
antes de ampliar reglas.

## 6. Alternativas pendientes para eliminar los falsos negativos

La capa implementada reduce el riesgo, pero no resuelve nombres desconocidos
ni direcciones sin formato. Para una segunda iteración (no implementada, sujeta
a autorización) siguen vigentes:

| Alternativa | Ventajas | Costos / riesgos |
| --- | --- | --- |
| NER local embebido en Edge Function | Sin salida de datos; sin servicio nuevo | Límites de runtime, latencia, empaquetado y precisión limitada |
| Servicio privado autohospedado de NER | Mayor precisión/recall; pruebas y versionado propios | Infraestructura nueva, red, disponibilidad y operación; fail-closed si cae |
| Diccionario acotado de nombres del ticket | Alta precisión para nombres ya conocidos | Solo cubre entidades presentes en metadatos; no terceros; riesgo de sobrelectura |
| No enviar texto libre / modelo autoalojado | Máxima reducción de exposición | Rediseño funcional y de infraestructura, mayor costo |

Recomendación pendiente: NER privado + reglas actuales, manteniendo
fail-closed y sin proveedor NER de terceros. Antes de implementarlo se debe
aprobar política de datos, alcance, umbrales y política ante detección incierta
(mientras tanto rige el fail-closed actual sobre errores y residuos
detectables).

## 7. Riesgos residuales y dictamen de privacidad

- La capa determinista **no es anonimización completa**; los falsos negativos
  descritos pueden llegar al proveedor si aparecen en el mensaje.
- El proveedor externo sigue recibiendo el texto sanitizado; la selección de
  proveedor y su política de retención/entrenamiento debe aprobarse por
  separado.
- Antes de producción se debe decidir si el riesgo residual de nombres
  desconocidos/direcciones sin formato es aceptable o si se exige NER antes de
  habilitar el análisis.
- No se ejecutaron pruebas remotas, migraciones ni despliegues en esta fase.
