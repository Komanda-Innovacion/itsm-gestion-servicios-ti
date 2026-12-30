# Fase 4.17 — Preparación y ejecución controlada de validación humana independiente

**Proyecto:** Komanda ITSM / Komanda Intelligence Dashboard

**Rama:** `feature/komanda-intelligence-dashboard`

**Fecha:** 2026-12-30

**Estado de ejecución:** Materiales preparados; **evaluación humana no ejecutada por ausencia de evaluadores humanos reales disponibles**.

> **Validación humana pendiente. Esta fase prepara el paquete ciego, el protocolo y la plantilla de consolidación, pero no acredita concordancia IA-humano ni calibración estadística.**

---

## 1. Objetivo y alcance

Preparar un paquete de evaluación humana independiente para las interacciones reales disponibles de Customer Experience Intelligence y dejar listo el procedimiento de consolidación, adjudicación y comparación posterior con IA.

Alcance realizado:

- Revisión de los protocolos y hallazgos de Fases 4.12, 4.14, 4.15 y 4.16.
- Consulta de solo lectura de los 7 análisis históricos y sus interacciones relacionadas.
- Selección y sanitización conservadora de interacciones para el paquete ciego.
- Creación del paquete XLSX para evaluadores, sin predicciones de IA.
- Creación de la plantilla XLSX separada para consolidación, adjudicación y comparación posterior.
- Creación del mapeo técnico interno para el analista, fuera del paquete del evaluador.
- Documentación de limitaciones, sesgos, criterios de aceptación de la evaluación y actividades pendientes.

No se modificó producción, no se procesaron jobs, no se invocaron proveedores IA, no se desplegó nada y no se realizaron operaciones Git de stage, commit, push o merge.

---

## 2. Revisión de fases previas

Se reutilizaron sin duplicar documentación:

- **Fase 4.12:** evaluación técnica de 7 análisis (4 customer, 3 agent), 17 evidencias, 1 alerta `communication_gap`, cobertura 7/17 (41.2%), sin ground truth humano ni explicaciones textuales en evidencias históricas.
- **Fase 4.13:** contrato local de evidencias `1.2 / 1.1 / 2.0`, explicación obligatoria, contexto mínimo, rechazo de duplicados y semántica reforzada.
- **Fase 4.14:** protocolo y matriz de evaluación humana; sin evaluación ejecutada.
- **Fase 4.15:** calibración pendiente, criterios de readiness y dependencia de validación humana.
- **Fase 4.16:** indicadores de `undetermined` e `insufficient_evidence` en resumen determinista; `undetermined` de agente no disponible en la RPC actual.

Esta fase no repitió auditorías ni modificó los contratos, versiones, prompts, sanitizadores o RPC existentes.

---

## 3. Protocolo de evaluación

### 3.1 Condición ciega

Los evaluadores reciben únicamente:

- identificador anonimizado de interacción;
- rol evaluado;
- texto de interacción sanitizado;
- contexto mínimo: canal, estado del ticket, tipo de mensaje y grupo de ticket anonimizado;
- criterios y escalas de evaluación;
- campos vacíos para registrar su evaluación y justificación.

El paquete **no incluye**:

- sentimiento, frustración, urgencia, esfuerzo, percepción de solución ni riesgo calculados por IA;
- scores, `confidence` ni `insufficient_evidence` de IA;
- recomendaciones o alertas generadas por IA;
- identificadores de análisis, interacción o ticket reales;
- contenido original sin sanitizar ni datos personales.

### 3.2 Secuencia de etapas

1. **Etapa 1 — Evaluación ciega individual:** cada evaluador completa el paquete sin consultar dashboards ni resultados de IA.
2. **Etapa 2 — Segunda revisión independiente:** cuando sea viable, un segundo evaluador completa el mismo paquete sin ver las respuestas del primero.
3. **Etapa 3 — Consolidación y adjudicación humana:** se comparan las etiquetas humanas; las diferencias se resuelven por adjudicación humana documentada, nunca usando la predicción de IA como desempate.
4. **Etapa 4 — Revisión de evidencias de IA:** ya cerradas las etiquetas humanas, se revisan extractos, explicación, categoría y contexto del análisis de IA en la plantilla de consolidación.
5. **Etapa 5 — Revisión específica de la alerta `communication_gap`:** se evalúa la alerta existente frente al contenido y la etiqueta humana ya cerrada, sin modificarla.
6. **Etapa 6 — Comparación y métricas:** solo si existen etiquetas humanas reales y un tamaño mínimo suficiente, el analista registra la comparación y calcula métricas sustentables.

### 3.3 Privacidad y ética

- El texto de cada caso fue sanitizado y verificado por controles adicionales de residuos sensibles antes de incluirlo.
- No se incluyen correos, teléfonos, nombres de clientes, JWT, tokens ni secretos.
- Si un evaluador detecta un dato personal aparente, debe detenerse y reportarlo al coordinador sin compartirlo.
- La evaluación de agente evalúa únicamente la comunicación observable del mensaje; no evalúa personalidad, intención ni desempeño laboral.

---

## 4. Criterios de evaluación por rol

### 4.1 Cliente

| Campo | Valores permitidos | Definición operativa |
|---|---|---|
| `sentimiento` | `positive`, `neutral`, `negative`, `mixed`, `undetermined`, `no_evaluable` | Tono afectivo observable en el mensaje; `undetermined` si es ambiguo; `no_evaluable` si el texto no alcanza |
| `frustracion` | `low`, `medium`, `high`, `critical`, `unknown`, `no_evaluable` | Molestia o impotencia expresada textualmente; no inferir estados psicológicos ocultos |
| `urgencia` | `low`, `medium`, `high`, `critical`, `unknown`, `no_evaluable` | Premura o plazo expresado; no confundir con frustración |
| `esfuerzo_cliente` | `low`, `medium`, `high`, `critical`, `unknown`, `no_evaluable` | Intentos previos, pasos repetidos o complejidad percibida para obtener ayuda |
| `percepcion_solucion` | `confirmed`, `partial`, `not_confirmed`, `insufficient_evidence`, `no_evaluable` | Si el mensaje permite confirmar solución, solución parcial, no confirmada o evidencia insuficiente |
| `riesgo_experiencia` | `low`, `medium`, `high`, `critical`, `unknown`, `no_evaluable` | Probabilidad observable de deterioro o escalamiento según el mensaje |
| `suficiencia_evidencia` | `suficiente`, `insuficiente`, `no_evaluable` | Si el texto alcanza para sustentar la evaluación sin inventar contexto |
| `nivel_incertidumbre` | `ninguna`, `baja`, `media`, `alta` | Incertidumbre del evaluador sobre sus propias etiquetas |
| `falta_contexto` | `no`, `si_detalle_no_disponible`, `si_no_se_puede_interpretar` | Si falta contexto relevante |
| `justificacion_evidencia_textual` | texto breve | Cita o paráfrasis sanitizada que sustenta la etiqueta |

### 4.2 Agente

| Campo | Valores permitidos | Definición operativa |
|---|---|---|
| `claridad_0_100` | entero `0–100`, `unknown`, `no_evaluable` | Facilidad de comprensión de la respuesta; comunicación observable |
| `empatia_0_100` | entero `0–100`, `unknown`, `no_evaluable` | Reconocimiento explícito de la situación o molestia del cliente |
| `profesionalismo_0_100` | entero `0–100`, `unknown`, `no_evaluable` | Trato respetuoso y adecuado en la comunicación observable |
| `reconocimiento_problema` | `si`, `no`, `parcial`, `unknown`, `no_evaluable` | Si la respuesta identifica explícitamente el problema planteado |
| `orientacion_solucion_0_100` | entero `0–100`, `unknown`, `no_evaluable` | Grado en que propone o ejecuta acciones concretas de solución |
| `claridad_proximos_pasos_0_100` | entero `0–100`, `unknown`, `no_evaluable` | Existencia y precisión de siguiente paso, responsable o plazo |
| `compromiso_seguimiento` | `true`, `false`, `null`, `no_evaluable` | Compromiso explícito de seguimiento; `null` si no aplica o no se menciona |
| `suficiencia_evidencia` | `suficiente`, `insuficiente`, `no_evaluable` | Si el texto alcanza para evaluar la respuesta |
| `nivel_incertidumbre` | `ninguna`, `baja`, `media`, `alta` | Incertidumbre del evaluador sobre sus propias etiquetas |
| `falta_contexto` | `no`, `si_detalle_no_disponible`, `si_no_se_puede_interpretar` | Si falta contexto relevante |
| `justificacion_evidencia_textual` | texto breve | Cita o paráfrasis sanitizada que sustenta la etiqueta |

---

## 5. Método de selección de muestra y anonimización

### 5.1 Universo y fuente

Se consultaron mediante **solo lectura** los 7 análisis históricos existentes y sus interacciones relacionadas en producción:

- 7 análisis totales: 4 de cliente y 3 de agente.
- Interacciones asociadas: 4 de cliente (canal `email`) y 3 de agente (canal `ticket_comment`).
- Análisis concentrados en 4 tickets: dos tickets contienen 5 de los 7 análisis.

### 5.2 Criterios de inclusión y verificación

Para cada análisis se verificó:

1. Contenido fuente existente para el `source_type` de la interacción.
2. Coincidencia del hash del análisis con el hash de la interacción y con el hash calculado del contenido fuente actual.
3. Sanitización con el sanitizador local de la versión `2.0` (`sanitizarTextoParaIA`, política fail-closed).
4. Verificación adicional conservadora de residuos:
   - coincidencia de identificadores conocidos del ticket/cliente/contacto/agente/cuenta/sucursal;
   - tokens de nombres de personas relacionadas;
   - correos, URLs, patrones telefónicos, RFC/CURP y cadenas numéricas largas.
5. Ausencia de predicciones de IA en el paquete final.

No se rellenaron ni inventaron contenidos faltantes.

### 5.3 Resultado de selección

- **Análisis evaluados para inclusión:** 7.
- **Interacciones incluidas en el paquete:** **4**.
- **Interacciones excluidas:** **3**.

#### Casos incluidos

| Caso | Rol | Grupo de ticket anonimizado | Canal | Estado ticket | Tipo de mensaje | Longitud texto sanitizado | Marcadores de sanitización |
|---|---|---|---|---:|---:|---|
| EV-01 | Agente | G1 | Comentario en ticket | abierto | Comentario de agente | 75 | sin marcadores |
| EV-02 | Cliente | G2 | Correo electrónico | abierto | Descripción inicial del ticket | 235 | nombre, correo, dato sensible |
| EV-03 | Agente | G1 | Comentario en ticket | abierto | Comentario de agente | 101 | sin marcadores |
| EV-04 | Agente | G3 | Comentario en ticket | cerrado | Comentario de agente | 25 | sin marcadores |

**Distribución incluida:**

- Cliente: **1** caso (EV-02).
- Agente: **3** casos (EV-01, EV-03, EV-04).
- Grupos de ticket independientes: **3** (G1, G2, G3).
- Concentración: **EV-01 y EV-03 pertenecen al mismo grupo G1**, por lo que no son observaciones independientes.

#### Casos excluidos

No se revela contenido ni valores sensibles; solo identificador técnico del análisis y motivo de exclusión.

| Análisis excluido | Rol | Motivo de exclusión |
|---|---|---|
| `1946bedc-0d18-491f-9002-25e199152b0d` | Cliente | Residuo de token de nombre del remitente en el texto sanitizado |
| `507595b0-9e89-4c2e-94eb-90bbbe6f569d` | Cliente | Identificador de remitente/nombre y patrón numérico residual detectado por controles adicionales |
| `2e80d913-827f-4abd-a744-8825818e9a67` | Cliente | Patrón numérico de 9 dígitos no enmascarado por el sanitizador, potencialmente identificable |

Los tres casos excluidos son de cliente y provienen del mismo ticket de origen. Se excluyeron porque no fue posible garantizar anonimización con los controles disponibles. El sanitizador pasó su propio control fail-closed en al menos dos de estos casos, pero la verificación adicional conservadora detectó residuos; no se modificó el sanitizador en esta fase.

### 5.4 Archivos preparados

- **Paquete ciego para evaluadores:** `docs/intelligence-dashboard/phase-4-17-human-evaluation-package.xlsx`
  - Hojas: `Instrucciones`, `Escalas`, `Evaluacion_Cliente`, `Evaluacion_Agente`.
  - Contiene únicamente datos anonimizados, texto sanitizado, contexto mínimo y campos vacíos para evaluación.
  - Verificado sin IDs de análisis/interacción, sin números de ticket reales y sin predicciones de IA.
- **Plantilla separada de consolidación:** `docs/intelligence-dashboard/phase-4-17-human-validation-results-template.xlsx`
  - Hojas: `Instrucciones_Consolidacion`, `Consolidacion_Cliente`, `Consolidacion_Agente`, `Revision_Evidencias_IA`, `Revision_Alerta`, `Comparacion_IA`, `Metricas_Pendientes`.
  - Sin etiquetas humanas ni predicciones de IA precargadas; métricas marcadas como `PENDIENTE`.
- **Mapeo técnico interno:** `docs/intelligence-dashboard/phase-4-17-internal-case-mapping.csv`
  - Contiene `case_id`, `analysis_id`, `interaction_id`, `ticket_group`, `role`, `channel`.
  - **No debe entregarse a evaluadores.** No contiene predicciones de IA ni datos personales.

---

## 6. Limitaciones y sesgos identificados

1. **Muestra incluida muy pequeña y exploratoria:** 4 interacciones incluidas de 7; no permite conclusiones estadísticas ni calibración.
2. **Cobertura de cliente severamente reducida:** solo 1 caso de cliente incluido de los 4 originales; los 3 excluidos eran de cliente.
3. **Concentración por ticket:** EV-01 y EV-03 comparten G1; solo hay 3 grupos de ticket independientes y 4 interacciones incluidas.
4. **Confusión rol–canal:** el único caso de cliente es de correo; los 3 de agente son comentarios de ticket. No se puede separar el efecto rol del efecto canal.
5. **Estado del ticket:** el único caso de ticket cerrado es de agente (EV-04); no hay caso de cliente en ticket cerrado.
6. **Exclusiones por seguridad:** las exclusiones reducen la representatividad y podrían introducir sesgo de selección; no se completaron datos ni se sustituyeron casos.
7. **Hallazgo de sanitización:** los controles adicionales detectaron residuos que el control fail-closed del sanitizador no había rechazado; debe revisarse en una fase técnica futura, sin modificar sanitizadores aquí.
8. **Sin etiquetas humanas reales:** no hay evaluadores asignados, respuestas humanas, adjudicaciones ni ground truth.
9. **No representatividad general:** la muestra no debe presentarse como representativa de la operación ni del desempeño de Komanda.

---

## 7. Procedimiento de evaluación independiente

1. El coordinador asigna identificadores anónimos a los evaluadores (por ejemplo `E-01`, `E-02`) y entrega únicamente el paquete ciego XLSX.
2. Cada evaluador completa una copia individual del paquete sin ver respuestas de otros evaluadores y sin consultar producción, dashboards ni predicciones de IA.
3. Se recomienda que **al menos dos personas** evalúen cada caso cuando sea viable. Si no es viable, se documenta explícitamente la limitación y se registra un solo evaluador sin presentarlo como doble revisión.
4. Cada evaluador registra `revisor_id` anónimo, fecha, etiquetas por indicador, nivel de incertidumbre, falta de contexto, justificación textual y comentarios.
5. Si un caso no puede evaluarse por falta de contexto o contenido, se registra `no_evaluable` o `suficiente/insuficiente` según corresponda y se explica sin inventar información.
6. Los archivos completados se reciben y bloquean (fecha de cierre) antes de abrir la consolidación o la comparación con IA.
7. La revisión de evidencias de IA y de la alerta `communication_gap` se realiza **después** de cerrar las etiquetas humanas ciegas.

---

## 8. Procedimiento de adjudicación

1. El analista traslada los resultados de cada evaluador a la plantilla de consolidación, sin consultar todavía las predicciones de IA.
2. Para cada caso e indicador se compara `r1_*` y `r2_*`.
3. Si coinciden, el valor final humano es el acuerdo de ambos.
4. Si difieren:
   - se marca `requiere_adjudicacion=si`;
   - un adjudicador humano revisa el texto sanitizado y las justificaciones;
   - registra `valor_final` y justificación propia;
   - la predicción de IA **no** participa en la adjudicación.
5. Se conservan las etiquetas originales de ambos evaluadores y la decisión final; no se borran discrepancias.
6. **Separación de conceptos:**
   - **Desacuerdo humano:** diferencia entre evaluadores antes de la adjudicación.
   - **Error atribuible al modelo:** diferencia entre el valor humano final ya adjudicado y la predicción de IA.
   - Solo el valor humano final, una vez cerrado y justificado, se usa como referencia para comparar IA.
7. Si no se alcanza acuerdo o falta contexto, el caso se marca como no evaluable/indeterminado; no se fuerza una etiqueta.

---

## 9. Estado real de ejecución

- **Materiales preparados:** sí (documento, paquete ciego, plantilla de consolidación y mapeo interno).
- **Evaluadores humanos disponibles:** **no**.
- **Evaluaciones humanas recibidas:** **0**.
- **Etiquetas humanas registradas:** **ninguna**.
- **Adjudicaciones:** **ninguna**.
- **Evaluación de evidencias IA por humanos:** **pendiente**.
- **Evaluación de alerta `communication_gap`:** **pendiente**.
- **Métricas de acuerdo, concordancia, matriz de confusión, precisión, recall, F1, falsos positivos/negativos:** **no calculadas**; no hay datos humanos.
- **Comparación IA vs humano:** **no ejecutada**.

La ejecución se detuvo en la preparación porque no existen evaluadores humanos reales disponibles. No se simularon evaluadores ni etiquetas.

### Validación de los entregables

Se validó programáticamente que:

- el paquete ciego contiene 4 filas de casos (1 cliente y 3 agente);
- los campos de evaluación están vacíos;
- los textos del paquete coinciden con los textos sanitizados verificados;
- no hay IDs de análisis/interacción, números de ticket reales, correos, JWT ni predicciones de IA en el paquete ciego;
- la plantilla de consolidación contiene las hojas y columnas esperadas, sin etiquetas humanas ni predicciones IA precargadas;
- las métricas están marcadas como pendientes;
- el mapeo interno contiene solo identificadores técnicos y no predicciones de IA.

Resultado: **47/47 verificaciones de estructura y privacidad PASS**.

---

## 10. Actividades pendientes por participación humana

1. Designar coordinador de evaluación y al menos dos evaluadores humanos independientes cuando sea viable.
2. Asignar identificadores anónimos de evaluador y registrar acuerdo de confidencialidad/independencia.
3. Distribuir únicamente `phase-4-17-human-evaluation-package.xlsx` a los evaluadores.
4. Recibir y cerrar las copias completas de todos los evaluadores antes de mostrar resultados de IA.
5. Consolidar respuestas humanas en `phase-4-17-human-validation-results-template.xlsx`.
6. Adjudicar discrepancias humanas con justificación documentada.
7. Revisar posteriormente las evidencias de IA y la alerta `communication_gap` con la hoja correspondiente.
8. Calcular únicamente las métricas exploratorias sustentables y reportar limitaciones; no presentar calibración estadística con n=4 ni 3 tickets.
9. Si se requiere calibración estadística, ampliar la muestra con nuevos casos autorizados y muestreo estratificado, sin reutilizar los 7 históricos como ground truth.

---

## 11. Criterios para declarar GO o NO-GO

### 11.1 Para completar la validación humana exploratoria de esta muestra

**GO si:**

- Existen al menos dos evaluadores humanos reales e independientes para los casos disponibles (o justificación documentada cuando no sea viable la doble revisión).
- Todos los casos incluidos tienen etiquetas humanas, justificación textual y estado de cierre.
- Las discrepancias humanas fueron adjudicadas por una persona con justificación; no se usó IA como desempate.
- La revisión de evidencias de IA y de la alerta `communication_gap` quedó registrada después de cerrar las etiquetas ciegas.
- No hubo fuga de predicciones de IA ni de datos personales al evaluador.
- Se documentan limitaciones y no se generalizan resultados.

**GO CON OBSERVACIONES si:**

- Hay etiquetas humanas reales, pero la doble revisión no fue viable en todos los casos y se documenta.
- La muestra sigue siendo insuficiente para conclusiones estadísticas, por lo que solo se reportan resultados descriptivos/exploratorios.

**NO-GO si:**

- No existen evaluadores humanos reales o no hay etiquetas humanas (estado actual).
- Los evaluadores recibieron predicciones de IA antes de cerrar su evaluación.
- Hay etiquetas inventadas, simuladas o casos faltantes sin justificar.
- Existen discrepancias sin adjudicar o se usó la salida de IA para resolverlas.
- Se intenta presentar la muestra de 4 casos/3 tickets como calibración estadística o representativa de la operación.

### 11.2 Para declarar calibración estadística o habilitar producción

**NO-GO con el estado y la muestra actuales.** Aun completando las evaluaciones humanas de los 4 casos incluidos, el tamaño (n=4; 1 cliente; 3 grupos de ticket) no permite calibrar el modelo ni sustentar precisión, recall, F1 o tasas de error generalizables. Se requiere el plan de ampliación y los criterios de Fase 4.15.

---

## 12. Resultado de la fase y archivos

**Resultado:** **APTO CON OBSERVACIONES** — paquete de evaluación humana independiente preparado y verificado; ejecución humana **pendiente** por ausencia de evaluadores reales; no se declara concordancia ni calibración.

### Archivos creados en esta fase

- `docs/intelligence-dashboard/phase-4-17-human-validation-execution.md`
- `docs/intelligence-dashboard/phase-4-17-human-evaluation-package.xlsx`
- `docs/intelligence-dashboard/phase-4-17-human-validation-results-template.xlsx`
- `docs/intelligence-dashboard/phase-4-17-internal-case-mapping.csv`

No se modificaron archivos de aplicación, código, prompts, schemas, sanitizadores, RPC, migraciones, configuraciones ni datos de producción.

### Validaciones

- Consultas de producción exclusivamente de solo lectura.
- Verificación de hashes de análisis, interacción y contenido fuente.
- Sanitización y controles conservadores de residuos; 3 casos excluidos y documentados.
- Validación de paquetes XLSX/CSV: **47/47 PASS**.
- Revisión de PII/secretos en documentos y archivos generados: sin hallazgos.
- `git diff --check`: **PASS**.
- Sin operaciones remotas de escritura, sin jobs, sin proveedores IA, sin despliegues, sin migraciones y sin operaciones Git de stage/commit/push/merge.

**Fin del informe. Fase 4.17 detenida. No se inició Fase 4.18.**
