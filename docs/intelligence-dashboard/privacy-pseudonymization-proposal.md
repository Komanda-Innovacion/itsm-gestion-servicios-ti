# Propuesta de seudonimización de nombres y direcciones para proveedores IA

**Estado:** propuesta técnica, **no implementada**.
**Fecha:** 2026-12-29
**Rama:** `feature/komanda-intelligence-dashboard` (commit base `3750195`)
**Alcance:** evaluar una capa adicional de seudonimización para nombres propios y
direcciones en el contenido que se envía a proveedores de IA. Este documento no
modifica código, migraciones, funciones ni secretos.

## 1. Situación actual

### Flujos que envían contenido a un proveedor IA

| Flujo | Qué se envía hoy | Mitigación vigente |
| --- | --- | --- |
| `process-customer-interaction` | Rol verificado (`customer`/`agent`), canal, estado del ticket, categoría redactada y cuerpo del mensaje redactado (máximo 12 000 caracteres) | `redactarContenidoParaIA`: elimina HTML/comentarios/marcadores; enmascara tokens, `Bearer`, claves, RFC/CURP, correos, teléfonos y hashes largos. No envía título, IDs ni nombres de cliente/agente/sucursal |
| `intelligence-copilot` | Pregunta redactada (máximo 2 000 caracteres), periodo, filtros agregados, métricas deterministas y filas de riesgo sin texto libre | Redacción de la pregunta; el contexto no incluye nombres, títulos, UUIDs, evidencia cruda ni texto libre de clientes/alertas |

### Límite confirmado

La prueba unitaria
`documenta el límite conocido: nombres propios y direcciones en texto libre no se redactan por patrón`
demuestra que un mensaje como
`"Juan Pérez vive en Calle Reforma 123, Col. Centro, CDMX. Correo juan.perez@cliente.mx, teléfono +52 55 1234 5678."`
llega al proveedor conservando `"Juan Pérez"` y `"Calle Reforma 123"`, aunque
correo y teléfono sí se enmascaran.

**Conclusión:** la redacción actual protege identificadores estructurados, pero
no datos personales escritos en lenguaje natural. El riesgo es real y debe
resolverse por política de datos o con una capa técnica adicional antes de
habilitar el procesamiento en producción.

## 2. Objetivo y principios de diseño

1. **Minimización:** no enviar datos personales innecesarios al proveedor IA.
2. **Utilidad técnica:** conservar el problema, síntomas, pasos, errores y
   contexto operativo que permiten clasificar sentimiento y calidad.
3. **Consistencia local:** dentro de un mismo análisis, cada mención de la misma
   entidad debe usar el mismo marcador para que el modelo pueda seguir
   referencias.
4. **Aislamiento:** la tabla de correspondencia se mantiene solo en memoria
   durante el análisis; no se guarda en base de datos, no se envía al proveedor
   y no se escribe en logs.
5. **Sin reenvío de originales:** si el proveedor devuelve un extracto con
   marcadores, se valida contra el texto seudonimizado, nunca contra el texto
   original.
6. **Comportamiento seguro:** ante fallo o duda de cobertura del detector, el
   contenido no se envía al proveedor.
7. **Trazabilidad limitada:** se registran versión del pipeline, conteos y
   decisiones, nunca el texto original ni la tabla de correspondencia.

## 3. Modelo de marcadores propuesto

Se mantienen los marcadores actuales para datos estructurados (`[correo]`,
`[teléfono]`, `[identificador]`, `[credencial]`) y se agregan marcadores
tipados y numerados para lenguaje natural:

| Entidad | Marcador propuesto | Ejemplo |
| --- | --- | --- |
| Nombre de persona | `[NOMBRE_1]`, `[NOMBRE_2]`, … | `"Hola [NOMBRE_1], no puedo entrar"` |
| Dirección postal | `[DIRECCION_1]`, `[DIRECCION_2]`, … | `"[DIRECCION_1], el módem no sincroniza"` |
| Entidad dudosa | `[DATO_PERSONAL_1]` o marcador del tipo probable | `"[DATO_PERSONAL_1] me pidió el folio"` |

Reglas propuestas:

- La numeración es determinista por orden de aparición dentro del mensaje
  analizado, no global entre tickets ni entre proveedores.
- Un mismo texto normalizado recibe el mismo marcador dentro de esa ejecución;
  un reintento o el proveedor de respaldo vuelven a calcular el mapeo desde el
  contenido original y producen un texto equivalente.
- El mapeo `[NOMBRE_1] → Juan Pérez` vive solo en memoria del proceso, con
  ámbito por interacción/análisis. No se persiste ni se registra.
- No se intenta "rehidratar" hacia el proveedor. La rehidratación para mostrar
  en la UI, si se decidiera, sería una decisión posterior y solo dentro del
  backend autorizado.
- El texto seudonimizado es el que se envía al proveedor y contra el que se
  valida la evidencia devuelta.
- Se debe **versionar el pipeline de privacidad** (por ejemplo, una versión
  propia o un incremento de `prompt_version`) para no mezclar análisis
  producidos con reglas distintas en la misma clave de idempotencia.

## 4. Alternativas técnicas

| Alternativa | Cómo detecta nombres/direcciones | Ventajas | Costos, riesgos y límites |
| --- | --- | --- | --- |
| **A. Patrones y heurísticas ampliadas** | Expresiones regulares y reglas contextuales: tratamientos (`Sr.`, `Sra.`, `Lic.`), sufijos de vía (`Calle`, `Av.`, `Col.`, `C.P.`), formatos de dirección, mayúsculas iniciales, etc. | Sin nuevas dependencias ni servicio; determinista, explicable y fácil de probar; unit test rápido | Baja cobertura de nombres escritos en minúsculas, sobrenombres, errores de dedo, direcciones sin palabra clave ("Reforma 123, Centro") o referencias implícitas ("mi casa"). Alto riesgo de falsos positivos con marcas, productos y términos técnicos capitalizados |
| **B. NER local embebido en la Edge Function** | Modelo de reconocimiento de entidades en español ejecutado en el propio runtime (por ejemplo, formato cuantizado vía WASM/ONNX) | El texto no sale de la infraestructura de Komanda; sin servicio nuevo; versionable junto al código; latencia sin salto de red | Dependencias y modelo deben caber y ejecutarse dentro de los límites de memoria, CPU y tiempo del runtime de Edge Functions; arranque en frío; actualización y licenciamiento del modelo; precisión menor que un modelo grande; empaquetado y pruebas más complejos |
| **C. Servicio privado de seudonimización (sidecar/autohospedado)** | Proceso privado (por ejemplo, Presidio o equivalente con modelo de español) al que la Edge Function llama por red interna con autenticación | Mayor precisión y recall; se puede probar, versionar y escalar por separado; memoria/CPU fuera de la Edge Function; sin terceros adicionales si es autohospedado | Nuevo componente que desplegar, monitorear, asegurar y actualizar; salto de red y latencia; disponibilidad y punto de fallo adicional; requiere infraestructura y presupuesto adicionales; debe garantizarse que el servicio no registre el texto original |
| **D. Diccionario de entidades conocidas del ticket** | Se comparan nombres del cliente, contacto y participantes del ticket (obtenidos localmente con `service_role`) contra el texto antes de enviarlo | Alta precisión para nombres ya conocidos del caso; no requiere modelo para esos nombres; detecta menciones del propio cliente que suelen aparecer en el hilo | Solo cubre entidades presentes en los metadatos del ticket; no detecta nombres de terceros ("mi esposa Ana", "el proveedor Pedro") ni direcciones; puede generar falsos positivos con nombres comunes; hay que limitar los datos leídos y no persistir el diccionario; debe combinarse con NER o patrones |
| **E. No enviar texto libre / análisis solo local** | Sustituir el envío de mensajes por características locales o usar un modelo autoalojado | Máxima reducción de exposición a proveedores externos | Pierde capacidad semántica y de evidencia textual; implica rediseñar el producto, el esquema de análisis y probablemente la infraestructura; no es incremental |
| **F. Confiar en redacción, retención cero o DPA del proveedor** | Funciones del proveedor o contrato de no entrenamiento | Puede complementar el control; contractualmente útil | No es una barrera técnica: el contenido original ya salió de Komanda; no debe usarse como control primario ni como sustituto de la minimización |

### Alternativa recomendada (sujeta a aprobación)

**Híbrido A + C + D opcional**, con C como mecanismo principal de detección en
lenguaje natural y D limitado a nombres conocidos del ticket cuando aporte
cobertura sin sobrelectura. Si no se aprueba infraestructura para C, **B
(NER local embebido) es la alternativa intermedia** aceptable solo si supera
las pruebas de precisión/recall y los límites operativos del runtime.

No se recomienda depender de un servicio NER de terceros: trasladaría el
problema de privacidad a un nuevo proveedor. Tampoco se recomienda usar solo A
porque deja un riesgo residual demasiado alto para nombres y direcciones.

## 5. Impacto por componente (si se aprueba implementar)

### `process-customer-interaction`

1. Leer el contenido original con `service_role` como hoy.
2. Ejecutar la redacción determinista actual.
3. Ejecutar la nueva capa de seudonimización sobre el resultado redactado.
4. Si la capa falla o no puede garantizar cobertura, **no llamar al proveedor**.
5. Construir el prompt con el texto seudonimizado y la versión de pipeline
   correspondiente.
6. Validar la respuesta y la evidencia contra el texto seudonimizado.
7. Guardar el análisis con evidencia basada en marcadores y la versión del
   pipeline. No guardar la tabla de correspondencia ni el texto original.

### `intelligence-copilot`

- Aplicar la misma seudonimización a la pregunta del personal antes de enviarla
  al proveedor, porque un usuario podría pegar nombres o direcciones en su
  consulta.
- El contexto estructurado no debe relajarse: sigue sin nombres, títulos, UUIDs
  ni texto libre de clientes.
- Si el pipeline de privacidad no está disponible, la función debe rechazar la
  consulta con un error genérico sin registrar ni enviar el texto.

### Base de datos y contratos

- Posible migración incremental para registrar la versión del pipeline de
  privacidad y, si se decide, un estado/motivo no reintentable de exclusión por
  privacidad. No debe guardarse el mapeo de marcadores.
- La clave de idempotencia debe incluir la versión de privacidad/prompt para
  evitar reutilizar un análisis antiguo sobre contenido no seudonimizado.
- Los extractos de evidencia almacenados quedarán con marcadores. La UI debe
  mostrar el extracto seudonimizado y, si se requiere rehidratación visual, debe
  resolverse en backend autorizado contra la fuente sin persistir el texto
  rehidratado en el análisis ni enviarlo de nuevo al proveedor.
- `content_hash` puede seguir calculándose sobre el contenido fuente para
  detectar ediciones; la versión del pipeline diferencia el tratamiento.

### Logs y observabilidad

- Prohibido registrar contenido original, texto seudonimizado completo, tabla
  de correspondencia o payload completo del proveedor.
- Solo métricas agregadas: conteo de entidades por tipo, banda de confianza,
  duración, versión del detector, código de decisión (`enviado`,
  `excluido_por_privacidad`, `detector_no_disponible`) y IDs internos de
  interacción/trabajo.
- Los errores del detector y del proveedor se sanitizan con el mecanismo
  existente; nunca deben incluir fragmentos del mensaje.

### Pruebas y operación

- Corpus sintético en español (sin PII real) con nombres, direcciones,
  variantes, ruido técnico y casos límite.
- Pruebas de contrato con proveedor simulado que capture el cuerpo exacto
  enviado y verifique ausencia de PII original.
- Pruebas de fallo del detector, timeout, salida inválida y texto ambiguo.
- Pruebas de que logs y errores no contienen el contenido original.
- Medición de latencia y consumo dentro de los límites del runtime de staging.

## 6. Falsos positivos y falsos negativos

### Falsos positivos esperables

| Caso | Ejemplo | Efecto | Mitigación propuesta |
| --- | --- | --- | --- |
| Términos técnicos capitalizados o marcas | "Windows Server", "MariaDB", "Reforma" como nombre de servidor | Se enmascara contexto útil y baja la calidad del análisis | Etiquetas tipadas, umbral de confianza, lista técnica muy acotada y revisada; no usar listas amplias que puedan reintroducir nombres reales |
| Nombres comunes usados como palabras | "Esperanza", "Consuelo", "Fe", "Rosa" en lenguaje cotidiano | Se pierde parte del mensaje | Reglas contextuales (tratamiento, posición, mayúsculas) y umbral conservador para nombres ambiguos |
| Direcciones que también son rutas o comandos | "Calle 8", rutas de red, `C:\Users\...` | Se enmascara un dato técnico | Detectar primero rutas/URLs/estructuras técnicas y no tratarlas como direcciones postales |
| Nombres de instituciones o productos | "Banco Azteca", "Office 365" | Se oculta una marca relevante | Distinguir organización de persona; si hay duda, enmascarar y registrar métrica de incertidumbre |

### Falsos negativos esperables

| Caso | Ejemplo | Riesgo | Mitigación propuesta |
| --- | --- | --- | --- |
| Nombres informales, diminutivos o con errores | "Juanito", "Lupita", "Ximena" mal escrita, apodos | El nombre llega al proveedor | NER + revisión de corpus; aceptar y documentar residual |
| Nombres en minúsculas o sin tratamiento | "hola ana, necesito ayuda" | El detector puede no reconocerlo | Reglas contextuales + NER; umbral conservador |
| Direcciones sin palabra clave | "Reforma 123, Centro", "vivo frente al parque" | Puede no detectarse como dirección | Patrones de número + colonia/ciudad + NER; documentar que referencias relativas no son detectables con fiabilidad |
| Datos personales de terceros | "mi hija María", "el contador Pérez" | NER puede fallar en relaciones familiares | NER entrenado en español y pruebas específicas; residual documentado |
| Otros datos sensibles no cubiertos | Cuentas bancarias, números de empleado, datos de salud escritos libremente | La capa de nombres/direcciones no los cubre | Definir política de datos y detectores adicionales si el negocio lo requiere; no prometer cobertura total |
| Inyección de instrucciones para evadir detección | Texto que intenta disfrazar nombres como código | Evasión deliberada | Tratar todo como dato no confiable; pruebas adversas; no enviar si el detector queda incierto |

**Conclusión:** ninguna alternativa elimina el 100% de falsos negativos. La
aceptación debe basarse en un corpus representativo, métricas acordadas y una
decisión explícita sobre el riesgo residual, no en una afirmación de cobertura
total.

## 7. Comportamiento seguro ante detección incierta

Propuesta de política, a validar antes de implementar:

| Situación | Decisión propuesta | Efecto en el trabajo |
| --- | --- | --- |
| Coincidencia estructurada de alta confianza (correo, teléfono, RFC/CURP, token) | Enmascarar siempre | Continúa el análisis si el resto es utilizable |
| Entidad detectada con confianza alta o media | Sustituir por marcador consistente | Continúa |
| Entidad candidata en banda de duda | **Enmascarar de forma conservadora** con marcador genérico o del tipo probable y registrar solo el conteo/banda | Continúa si el texto conserva suficiente contexto técnico; si queda casi vacío o demasiado corto, excluir sin enviar |
| Detector no disponible, timeout, error de red o salida inválida | **Fail-closed:** no llamar al proveedor | Reintento acotado con backoff si es fallo de infraestructura; tras el límite, dead-letter con motivo sanitizado y alerta operativa |
| Cobertura dudosa del texto completo (segmentación fallida, error interno, modelo no cargado) | **Fail-closed:** no llamar al proveedor | Reintento acotado o exclusión no reintentable según la causa |
| Texto con ambigüedad que no se puede resolver sin perder el sentido técnico | No enviar; dejar para revisión humana | Estado/motivo de exclusión por privacidad, sin reintentos infinitos |
| Falla repetida de privacidad | No degradar a "enviar sin seudonimizar" | Bloquear el envío, alertar y conservar el ticket para atención humana |

Principio rector: **ante duda razonable, no se envía el contenido original ni
una versión con posibles datos personales sin tratar**. Degradar a "enviar sin
máscara" está prohibido.

## 8. Riesgos de la propuesta

| Riesgo | Impacto | Mitigación / decisión requerida |
| --- | --- | --- |
| Falsos negativos de NER | PII llega al proveedor | Corpus de evaluación, umbral conservador, política de datos y aceptación explícita del residual; considerar no habilitar producción si el riesgo no es aceptable |
| Falsos positivos | Pérdida de contexto técnico, análisis pobres | Etiquetas tipadas, pruebas con vocabulario técnico, umbrales ajustados y posibilidad de revisión humana |
| Dependencia de un nuevo servicio | Indisponibilidad bloquea análisis | Fail-closed, reintentos acotados, health check y alertas; no degradar a envío sin tratar |
| Latencia y costo adicional | Trabajos más lentos o más caros | Medir en staging; presupuesto de tiempo; almacenar en caché solo resultados de modelo permitidos, nunca texto original |
| Cambio en evidencia y UI | Extractos con marcadores poco legibles | Definir si se muestra el marcador o se rehidrata en backend autorizado; probar con usuarios |
| Versionado e idempotencia | Mezcla de análisis con y sin seudonimización | Incluir versión de privacidad/prompt en la clave de idempotencia y en migración |
| Fuga por logs o errores | Exposición fuera del proveedor | Prohibición de registrar contenido/mapeo; pruebas de captura de logs; revisión de código |
| Complejidad operativa | Más superficie de fallo | Runbook, monitoreo, alertas y criterios de rollback antes de habilitar |

## 9. Criterios de aceptación propuestos (para una futura implementación)

No son resultados medidos; son umbrales propuestos a aprobar antes de
implementar:

1. **Cobertura estructurada:** todos los casos existentes de correo, teléfono,
   RFC/CURP, tokens, HTML y hashes siguen pasando las pruebas actuales.
2. **Corpus sintético:** 100% de los casos etiquetados como nombre o dirección
   en un corpus de evaluación acordado quedan enmascarados, o cualquier fallo
   queda justificado y aceptado por política.
3. **Falsos positivos:** tasa de enmascaramiento de términos técnicos dentro del
   umbral acordado en el corpus de evaluación; no se envían análisis sin revisar
   si el texto queda inutilizable.
4. **Fuga cero en pruebas:** en las pruebas con proveedor simulado, el cuerpo
   enviado no contiene ninguno de los valores originales del corpus, ni en
   texto plano ni en logs de la función o del detector.
5. **Fail-closed:** pruebas de timeout, excepción, salida inválida y banda de
   duda demuestran que no se llama al proveedor cuando corresponde y que no se
   registra contenido.
6. **Consistencia:** repeticiones de la misma entidad usan el mismo marcador
   dentro de un análisis y el mapeo no sale del proceso.
7. **Evidencia:** la validación de extractos funciona con marcadores y no
   introduce texto original en el análisis guardado.
8. **Operación:** latencia y consumo medidos en staging dentro de los límites
   aceptados; versión del pipeline registrada y pruebas de reintento sin
   duplicados.
9. **Documentación:** falsos positivos/negativos, política de datos y
   comportamiento incierto documentados y aprobados por el responsable de
   privacidad/negocio.

## 10. Decisiones pendientes del usuario

Antes de implementar esta capa se requiere definir:

1. **Alternativa:** híbrido con servicio privado (C) o NER embebido (B).
2. **Alcance:** nombres y direcciones en `process-customer-interaction` y también
   en la pregunta del `intelligence-copilot`.
3. **Política ante duda:** enmascaramiento conservador de candidatos dudosos
   (recomendado) o bloqueo total ante cualquier duda; en ambos casos fail-closed
   si falla el detector.
4. **Evidencia en UI:** aceptar marcadores visibles o autorizar rehidratación
   solo en backend autorizado.
5. **Migración/versionado:** aprobar el cambio de versión de pipeline y el
   posible estado/motivo de exclusión por privacidad.
6. **Política de datos:** aceptar el riesgo residual de falsos negativos que no
   se puedan eliminar, o decidir no enviar texto libre a proveedores externos.

**Estado de implementación:** ninguna de estas alternativas está implementada.
El sistema mantiene el comportamiento actual descrito en
`security-and-privacy.md`.
