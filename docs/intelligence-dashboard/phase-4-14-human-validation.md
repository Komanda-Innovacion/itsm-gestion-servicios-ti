# Fase 4.14 — Validación humana estratificada

**Proyecto:** Komanda ITSM / Komanda Intelligence Dashboard

**Rama:** `feature/komanda-intelligence-dashboard`

**Fecha de preparación:** 2026-12-29

**Estado:** Protocolo y muestra preparados; evaluación humana **no ejecutada**

> **Validación humana pendiente. Esta fase define el protocolo y la muestra, pero no acredita concordancia IA-humano.**

---

## 1. Objetivo y metodología

### 1.1 Objetivo

Definir y preparar una evaluación independiente de la calidad de Customer Experience Intelligence mediante comparación entre los análisis existentes y criterios humanos, sin presentar evaluaciones automáticas como verdad humana ni inventar etiquetas.

### 1.2 Alcance de esta fase

Esta fase es **documental y de diseño de protocolo**:

- Inventaría y estratifica la muestra real disponible de Fase 4.12.
- Define la matriz de evaluación humana por rol.
- Define la metodología de comparación IA vs. humano.
- Resume la evaluación técnica de evidencias y de la alerta existente.
- Propone criterios de aceptación para futuras validaciones.
- No ejecuta evaluación humana, no procesa jobs, no invoca proveedores IA, no consulta ni modifica producción y no despliega cambios.

### 1.3 Metodología propuesta para la evaluación humana futura

1. **Preparación ciega del paquete:** entregar a cada evaluador únicamente el identificador de caso, rol, canal, estado del ticket (sin datos personales) y el contenido sanitizado disponible para evaluar.
2. **Evaluación independiente por rol:** aplicar la matriz de la sección 4 sin mostrar primero la salida de IA.
3. **Evaluación de evidencias:** revisar extractos sanitizados, categoría, contexto y, cuando aplique el contrato 1.2/1.1, la explicación textual.
4. **Comparación posterior:** contrastar la etiqueta humana con el análisis IA almacenado y calcular métricas solo si hay evaluaciones humanas reales y tamaño suficiente.
5. **Doble revisión:** una submuestra debe ser evaluada por un segundo revisor para medir acuerdo inter-evaluador; las discrepancias se documentan y resuelven antes de usarse como referencia.
6. **Agregación por ticket:** las interacciones de un mismo ticket no se tratarán como observaciones independientes en métricas inferenciales; se reportarán por separado y por clúster de ticket.
7. **Abstención permitida:** si el contenido sanitizado no permite responder un indicador, el evaluador humano debe registrar `no_evaluable` o `insuficiente`, sin completar información faltante.

### 1.4 Trazabilidad con fases previas

- **Fase 4.12** evaluó técnicamente 7 análisis existentes (4 customer, 3 agent), 17 evidencias y 1 alerta `communication_gap`.
- **Fase 4.13** actualizó localmente el contrato de evidencias (`PROMPT_VERSION 1.2`, `SCHEMA_VERSION 1.1`, `SANITIZER_VERSION 2.0`), exigiendo explicación no vacía, contexto mínimo y rechazo de duplicados.
- Los 7 análisis históricos pertenecen a `1.1 / 1.0 / 2.0` y **no cumplen** el nuevo contrato de explicaciones; no se modificaron ni se asume su cumplimiento.

---

## 2. Inventario de la muestra disponible

### 2.1 Cobertura del universo

| Ámbito | Elegibles | Analizadas | Cobertura | Sin análisis |
|---|---:|---:|---:|---:|
| Global | 17 | 7 | **41.2%** | 10 |
| Cliente | 8 | 4 | **50.0%** | 4 |
| Agente | 9 | 3 | **33.3%** | 6 |

- Canal `email`: 8 elegibles, 4 analizadas (50.0%), 4 sin análisis.
- Canal `ticket_comment`: 9 elegibles, 3 analizadas (33.3%), 6 sin análisis.
- **Todos** los análisis de cliente son de `email`; **todos** los de agente son de `ticket_comment`.
- La muestra no es probabilística ni representativa de la operación general.

### 2.2 Casos disponibles para evaluación humana

Se asignan códigos técnicos `H-01` a `H-07` para el protocolo. No se incluyen contenidos ni datos personales.

| Caso | Análisis UUID | Rol | Canal / fuente | Ticket | Estado ticket | Sentimiento / score | Nivel clave | Confianza | Evidencias | `insufficient_evidence` |
|---|---|---|---|---|---|---|---:|---:|---|
| H-01 | `dd6379c8-5eb9-4813-8060-002629f8e51b` | customer | email / `ticket_description` | TCK-000001 | abierto | positive / 78 | frustración `low`, urgencia `low`, esfuerzo `low`, riesgo `low`, solución `not_confirmed` | 0.86 | 3 | `false` |
| H-02 | `1946bedc-0d18-491f-9002-25e199152b0d` | customer | email / `ticket_comment` | TCK-000023 | abierto | neutral / 55 | frustración `low`, urgencia `low`, esfuerzo `low`, riesgo `low`, solución `not_confirmed` | 0.82 | 3 | `false` |
| H-03 | `507595b0-9e89-4c2e-94eb-90bbbe6f569d` | customer | email / `ticket_comment` | TCK-000023 | abierto | neutral / 50 | frustración `low`, urgencia `low`, esfuerzo `low`, riesgo `low`, solución `not_confirmed` | 0.90 | 4 | `false` |
| H-04 | `1ba0feb8-5e29-4cdb-a35c-e41e74690ae7` | agent | ticket_comment / `ticket_comment` | TCK-000021 | cerrado | undetermined / `null` | riesgo `unknown`; campos de cliente `null`; scores de agente `null` | 0.20 | 1 | `true` |
| H-05 | `d537e366-835e-4971-851b-fa4d065bcd1b` | agent | ticket_comment / `ticket_comment` | TCK-000002 | abierto | neutral / 50 | riesgo `medium`; claridad 65, empatía 55, profesionalismo 75, resolución 45, próximos pasos 35, seguimiento `false` | 0.72 | 1 | `false` |
| H-06 | `322a22ba-9928-48cc-9b63-9ce8a93d44bb` | agent | ticket_comment / `ticket_comment` | TCK-000002 | abierto | neutral / 55 | riesgo `medium`; claridad 72, empatía 35, profesionalismo 78, resolución 65, próximos pasos 70, seguimiento `true` | 0.78 | 2 | `false` |
| H-07 | `2e80d913-827f-4abd-a744-8825818e9a67` | customer | email / `ticket_description` | TCK-000023 | abierto | neutral / 50 | frustración `unknown`, urgencia `unknown`, esfuerzo `low`, riesgo `low`, solución `not_confirmed` | 0.86 | 3 | `false` |

**Versiones de los 7 casos:** prompt `1.1`, schema `1.0`, sanitizer `2.0`.

**Proveedor/modelo:** `openrouter/deepseek/deepseek-v4.1-flash-1214`.

### 2.3 Casos con evidencia suficiente / insuficiente

- `insufficient_evidence=false`: **6 casos** (H-01, H-02, H-03, H-05, H-06, H-07).
- `insufficient_evidence=true`: **1 caso** (H-04, agente, ticket cerrado, confianza 0.20).
- La suficiencia anterior es la declarada por el modelo; la suficiencia real está **pendiente de revisión humana**.
- No existe evaluación humana previa ni `ground truth` etiquetado.

---

## 3. Estratificación por rol, ticket y canal

### 3.1 Por rol

| Rol | Casos | Tickets distintos | Canales | Evidencias | Casos insuficientes |
|---|---:|---:|---|---:|---:|
| Customer | 4 (H-01 a H-03, H-07) | 2 (TCK-000001, TCK-000023) | 100% email | 13 | 0 |
| Agent | 3 (H-04 a H-06) | 2 (TCK-000002, TCK-000021) | 100% ticket_comment | 4 | 1 |
| **Total** | **7** | **4** | — | **17** | **1** |

### 3.2 Concentración por ticket

| Ticket | Casos | Roles | Observación |
|---|---:|---|---|
| TCK-000023 | 3 (H-02, H-03, H-07) | customer | 3 interacciones del mismo ticket |
| TCK-000002 | 2 (H-05, H-06) | agent | 2 interacciones del mismo ticket |
| TCK-000001 | 1 (H-01) | customer | ticket independiente |
| TCK-000021 | 1 (H-04) | agent | ticket independiente |

- **5 de 7 análisis** provienen de solo **2 tickets**.
- Solo hay **4 tickets independientes** en total.
- No deben tratarse las 7 interacciones como 7 observaciones independientes para estimaciones de concordancia o generalización.

### 3.3 Por canal y estado

- Email: 4 casos, todos customer.
- `ticket_comment`: 3 casos, todos agent.
- Tickets abiertos: 6 casos (H-01, H-02, H-03, H-05, H-06, H-07).
- Ticket cerrado: 1 caso (H-04, agente, `insufficient_evidence=true`).
- No hay análisis de cliente en ticket cerrado, por lo que no es posible evaluar con esta muestra el caso de cierre sin confirmación.

### 3.4 Limitaciones de representatividad

- Muestra pequeña (**n=7**, 4 tickets independientes).
- Rol y canal están completamente confundidos: no permite separar efecto de rol vs. canal.
- Concentración en dos tickets reduce independencia.
- Ausencia de sentimientos negativos, frustración alta, urgencia alta y riesgo alto/crítico en la muestra.
- Un único caso cerrado y un único `insufficient_evidence=true`.
- La muestra proviene de jobs históricos procesados, no de un muestreo aleatorio o estratificado diseñado.
- **No debe presentarse como representativa del desempeño general de Komanda.**

---

## 4. Matriz de evaluación humana

Las siguientes matrices son plantillas para futuras evaluaciones reales. **No contienen etiquetas humanas diligenciadas.**

### 4.1 Metadatos comunes por caso

| Campo | Tipo / valores |
|---|---|
| `caso_id` | H-01…H-07 (o nuevo ID) |
| `analysis_id` | UUID técnico del análisis |
| `rol` | `customer` / `agent` |
| `canal` | `email` / `ticket_comment` / `phone` |
| `ticket_cluster` | Folio técnico del ticket |
| `revisor_id` | Identificador anónimo del evaluador |
| `fecha_revision` | ISO-8601 |
| `evaluacion_independiente` | `ciega` / `con_apoyo` |
| `suficiencia_evidencia` | `suficiente` / `insuficiente` / `no_evaluable` |
| `calidad_evidencia` | `valida` / `debil` / `insuficiente` / `incorrectamente_interpretada` |
| `notas_justificacion` | Texto breve sanitizado; sin PII ni contenido sensible |

### 4.2 Matriz CUSTOMER

Escalas alineadas al contrato actual, más opciones de abstención cuando el contenido no permita concluir:

| Indicador | Valores permitidos para evaluación humana | Definición operativa |
|---|---|---|
| Sentimiento percibido | `positive` / `neutral` / `negative` / `mixed` / `undetermined` / `no_evaluable` | Tono afectivo observable en el mensaje; `undetermined` si hay ambigüedad; `no_evaluable` si falta contenido |
| Frustración | `low` / `medium` / `high` / `critical` / `unknown` / `no_evaluable` | Intensidad de molestia o impotencia expresada textualmente; no inferir estados psicológicos ocultos |
| Urgencia percibida | `low` / `medium` / `high` / `critical` / `unknown` / `no_evaluable` | Grado de premura o plazo expresado; no confundir con frustración |
| Esfuerzo del cliente | `low` / `medium` / `high` / `critical` / `unknown` / `no_evaluable` | Evidencia de intentos previos, pasos repetidos o complejidad percibida para obtener ayuda |
| Percepción de solución | `confirmed` / `partial` / `not_confirmed` / `insufficient_evidence` / `no_evaluable` | Si el mensaje permite confirmar que el problema quedó resuelto, parcialmente o no |
| Riesgo de experiencia | `low` / `medium` / `high` / `critical` / `unknown` / `no_evaluable` | Probabilidad observable de deterioro o escalamiento según el mensaje |
| Suficiencia de evidencia | `suficiente` / `insuficiente` / `no_evaluable` | Si el contenido alcanza para sustentar los indicadores sin inventar contexto |
| Evidencia revisada | `valida` / `debil` / `insuficiente` / `incorrectamente_interpretada` / `no_aplica` | Evaluación de extracto y explicación asociados |
| Justificación | Texto breve sanitizado | Motivo concreto de la etiqueta humana |

### 4.3 Matriz AGENT

| Indicador | Valores permitidos para evaluación humana | Definición operativa |
|---|---|---|
| Claridad | `0–100` / `unknown` / `no_evaluable` | Facilidad para comprender la respuesta; evaluar comunicación observable, no personalidad |
| Empatía | `0–100` / `unknown` / `no_evaluable` | Reconocimiento explícito de la situación o molestia del cliente |
| Profesionalismo | `0–100` / `unknown` / `no_evaluable` | Trato respetuoso y adecuado en la comunicación observable |
| Reconocimiento del problema | `si` / `no` / `parcial` / `unknown` / `no_evaluable` | Si la respuesta identifica explícitamente el problema planteado por el cliente |
| Orientación a solución | `0–100` / `unknown` / `no_evaluable` | Grado en que la respuesta propone o ejecuta acciones concretas de solución |
| Claridad de próximos pasos | `0–100` / `unknown` / `no_evaluable` | Existencia y precisión de siguiente paso, responsable o plazo |
| Compromiso de seguimiento | `true` / `false` / `null` / `no_evaluable` | Si existe compromiso explícito de seguimiento; `null` si no aplica o no se menciona |
| Suficiencia de evidencia | `suficiente` / `insuficiente` / `no_evaluable` | Si el contenido permite evaluar la respuesta |
| Evidencia revisada | `valida` / `debil` / `insuficiente` / `incorrectamente_interpretada` / `no_aplica` | Evaluación de extracto y explicación asociados |
| Justificación | Texto breve sanitizado | Motivo concreto de la etiqueta humana |

> **Restricción ética:** la evaluación de agente es sobre la comunicación observable de la interacción, no sobre el empleado, su personalidad, su intención ni su desempeño laboral.

### 4.4 Plantilla CUSTOMER (vacía)

| Caso | Sentimiento | Frustración | Urgencia | Esfuerzo | Solución | Riesgo | Suficiencia | Evidencia | Justificación | Revisor | Fecha |
|---|---|---|---|---|---|---|---|---|---|---|---|
| H-01 |  |  |  |  |  |  |  |  |  |  |  |
| H-02 |  |  |  |  |  |  |  |  |  |  |  |
| H-03 |  |  |  |  |  |  |  |  |  |  |  |
| H-07 |  |  |  |  |  |  |  |  |  |  |  |

### 4.5 Plantilla AGENT (vacía)

| Caso | Claridad | Empatía | Profesionalismo | Reconocimiento problema | Orientación solución | Próximos pasos | Seguimiento | Suficiencia | Evidencia | Justificación | Revisor | Fecha |
|---|---:|---:|---:|---|---:|---:|---|---|---|---|---|---|
| H-04 |  |  |  |  |  |  |  |  |  |  |  |  |
| H-05 |  |  |  |  |  |  |  |  |  |  |  |  |
| H-06 |  |  |  |  |  |  |  |  |  |  |  |  |

---

## 5. Comparación IA vs. humano

### 5.1 Estado actual

**No existen evaluaciones humanas reales disponibles para los 7 casos.**

Por tanto:

- No se calcula concordancia por indicador.
- No se calcula concordancia de sentimiento ni de riesgo.
- No se calculan tasas de falsos positivos, falsos negativos ni valor predictivo.
- No se calculan kappas ni intervalos de confianza.
- Ningún resultado automático se presenta como verdad humana.

**Validación humana pendiente. Esta fase define el protocolo y la muestra, pero no acredita concordancia IA-humano.**

### 5.2 Métricas a calcular cuando existan etiquetas humanas reales

| Métrica | Definición propuesta | Requisito |
|---|---|---|
| Concordancia exacta | Porcentaje de casos evaluables donde etiqueta IA = etiqueta humana | Por indicador, rol y global |
| Concordancia adyacente | Para escalas ordinales, porcentaje con diferencia ≤ 1 nivel | Frustración, urgencia, esfuerzo, riesgo |
| Kappa de Cohen | Acuerdo ajustado por azar entre IA y humano | Solo con volumen suficiente; reportar n |
| MAE / error dentro de ±15 | Diferencia media absoluta y proporción dentro de margen en escalas 0–100 | Campos de agente |
| Falsos positivos | Caso donde IA señala alerta/riesgo/sentimiento y humano no lo respalda | Requiere etiqueta humana y regla documentada |
| Falsos negativos | Caso donde humano identifica señal y IA no la señala | Requiere etiqueta humana y regla documentada |
| Casos indeterminados | Casos con `unknown`/`undetermined`/`no_evaluable` | Reportar numerador y denominador por separado |
| Evidencia suficiente | Casos donde humano considera evidencia suficiente | Reportar por rol y por caso |

### 5.3 Tratamiento de casos indeterminados o insuficientes

- Los casos `insufficient_evidence=true` o `no_evaluable` no deben mezclarse silenciosamente con aciertos/errores.
- Se reportarán:
  1. total de casos,
  2. casos evaluables,
  3. casos indeterminados,
  4. casos con evidencia insuficiente.
- Las métricas de concordancia se calcularán sobre casos con etiqueta humana determinable y se reportará explícitamente el denominador.
- Un `insufficient_evidence` correctamente justificado no es un falso negativo de sentimiento; es una abstención que debe evaluarse como tal.

---

## 6. Evaluación técnica de evidencias (Fase 4.12)

> Esta sección resume la revisión técnica de evidencias existentes. **No constituye evaluación humana ni `ground truth`.**

### 6.1 Resultado técnico agregado

| Verificación | Resultado |
|---|---:|
| Evidencias totales | 17 |
| Evidencias estructuralmente válidas | 17/17 |
| Evidencias verificables contra contenido sanitizado | 17/17 |
| Evidencias con campos sanitizados sin residuos | 17/17 |
| Evidencias con explicación no vacía | **0/17** |
| Categorías distintas por análisis | 1 en cada uno de los 7 |
| Evidencias duplicadas | 0 |
| Superposición alta entre evidencias del mismo análisis | 0 |
| Análisis con algún extracto < 15 caracteres | 3 (H-02, H-03, H-07) |
| Extractos con longitud mínima observada | 7, 13 y 13 caracteres en esos 3 casos |

### 6.2 Clasificación técnica actual

| Categoría | Casos / evidencias | Interpretación |
|---|---|---|
| Evidencia válida estructuralmente | 17/17 evidencias | Extracto literal verificable en contenido sanitizado; sin residuos detectados; no duplicada |
| Evidencia débil | 3 casos con extracto corto (<15) y 17 evidencias sin explicación | Falta contexto o justificación textual; no permite auditar por qué respalda el indicador |
| Evidencia insuficiente | H-04 (declarada `insufficient_evidence=true`, 1 evidencia) | Abstención del modelo; pendiente confirmar si la insuficiencia es apropiada |
| Evidencia incorrectamente interpretada | **Pendiente de revisión humana** | No puede determinarse solo con validación estructural |

### 6.3 Relación con el contrato de Fase 4.13

Los 7 análisis existentes conservan `prompt_version 1.1`, `schema_version 1.0`, `sanitizer_version 2.0`. Bajo el contrato local 1.2/1.1:

- Las 17 evidencias históricas **no cumplen** el requisito de explicación obligatoria.
- Los 3 extractos menores a 15 caracteres **no cumplirían** el mínimo de contexto.
- No se modificaron ni se recalcularon; la validación humana debe considerar esta limitación.

### 6.4 Confianza reportada

- Confianza global: rango 0.20–0.90, promedio 0.734; 6/7 casos con confianza ≥0.70.
- Customer: confianza 0.82–0.90.
- Agent: 0.20 (insuficiente), 0.72 y 0.78.
- La confianza es una estimación subjetiva del modelo, no una probabilidad calibrada; la revisión humana deberá registrar si la confianza declarada se justifica con la evidencia disponible.

---

## 7. Evaluación de la alerta `communication_gap`

### 7.1 Datos de la alerta

| Campo | Valor |
|---|---|
| Alerta UUID | `c7b1ada3-231e-4908-b2a0-b07d61a89c41` |
| Tipo | `communication_gap` |
| Severidad | `medium` |
| Estado | `new` |
| Asignación | Sin asignar |
| Análisis vinculado | `d537e366-835e-4971-851b-fa4d065bcd1b` (H-05) |
| Interacción vinculada | `e1dbab3d-8678-42d0-94d1-00d2ac3f7b99` |
| Ticket | TCK-000002 |
| Evidencias | 1, estructurada, verificable, sanitizada y coincidente con la del análisis vinculado |
| Duplicidad | Sin duplicados; clave de deduplicación única |

### 7.2 Coherencia con la regla actual

- H-05: agente, `next_steps_clarity_score=35` (<60), `clarity_score=65`, `experience_risk=medium`, `follow_up_commitment=false`.
- La regla de derivación emite `communication_gap` por próximos pasos <60.
- La severidad `medium` coincide con la regla vigente (no hay riesgo `critical`).

### 7.3 Riesgo de falso positivo y revisión humana

- **No es un falso positivo demostrable** bajo la regla automática actual.
- **Riesgo moderado de falso positivo** porque:
  - se sustenta en una sola evidencia;
  - la evidencia histórica no tiene explicación textual;
  - la severidad depende de un umbral agregado y no de una revisión humana del contenido.
- La alerta **requiere revisión humana obligatoria** antes de cualquier acción operativa.
- Estado de validación humana: **PENDIENTE**.
- No se modificó la alerta ni se generaron alertas nuevas.

---

## 8. Estratificación y sesgos

| Sesgo / limitación | Evidencia en la muestra | Impacto |
|---|---|---|
| Muestra pequeña | 7 análisis, 4 tickets independientes | No permite estimaciones estables ni generalización |
| Concentración por ticket | 5/7 casos en TCK-000002 y TCK-000023 | Observaciones no independientes |
| Confusión rol–canal | Customer = email; agent = ticket_comment | No separable el efecto rol vs. canal |
| Ausencia de extremos | Sin sentimiento negativo, sin frustración/urgencia altas, sin riesgo alto/crítico | No evalúa capacidad discriminativa en casos severos |
| Ticket cerrado único | 1 caso (H-04), agente, insuficiente | No permite evaluar cierre de cliente ni alerta de cierre sin confirmación |
| Evidencia histórica sin explicación | 0/17 explicaciones | Auditoría limitada de conclusiones |
| Cobertura incompleta | 7/17 (41.2%); 4 tickets | Sesgo de selección por disponibilidad de jobs procesados |
| Confianza no calibrada | 0.20–0.90 sin ground truth | No debe interpretarse como probabilidad objetiva |

---

## 9. Criterios propuestos de aceptación

Los siguientes criterios son **propuestas metodológicas pendientes de aprobación**. No son resultados obtenidos, no se calcularon métricas y no deben presentarse como validados empíricamente.

| Criterio | Propuesta inicial (pendiente de aprobación) |
|---|---|
| Concordancia de sentimiento | ≥70% de concordancia exacta y kappa ≥0.40 en casos evaluables; reportar n y casos indeterminados |
| Concordancia de riesgo | ≥70% de concordancia exacta; sensibilidad para riesgo medio/alto ≥80% y especificidad ≥70% |
| Frustración y urgencia | ≥65% de concordancia exacta o ≥85% dentro de ±1 nivel |
| Indicadores de agente | MAE ≤15 puntos en escalas 0–100; ≥70% de casos dentro de ±15 puntos |
| Falsos positivos | ≤10% de falsos positivos sobre casos evaluables para alertas/riesgo, con revisión humana |
| Falsos negativos | ≤15% de falsos negativos sobre casos evaluables con señal humana |
| Calidad de evidencias | 100% de evidencias válidas con explicación no vacía y sin duplicados; 0 interpretaciones críticas incorrectas; ≤5% de evidencias débiles justificadas |
| Casos indeterminados | Reportar tasa por rol; auditar humanamente el 100% de `insufficient_evidence` en el piloto; si supera 20% en un rol, revisar contrato antes de ampliar |
| Cobertura mínima | Cobertura global ≥60% y por rol ≥50% antes de conclusiones agregadas |
| Tickets independientes | Al menos 20 tickets independientes y ≥10 observaciones evaluables por rol para métricas inferenciales; debajo de eso, solo reporte descriptivo |
| Revisión de alertas | 100% de alertas `new`, `acknowledged` o `in_progress` revisadas por humano antes de acción operativa; medir tasa de confirmación/falso positivo |
| Doble revisión | ≥20% de la muestra evaluada por segundo revisor; resolver discrepancias antes de comparar con IA |

**Estado actual frente a estos criterios:** no evaluable porque no existe validación humana ni tamaño/cobertura suficientes. La cobertura actual (41.2%, 4 tickets independientes) queda por debajo de los mínimos propuestos.

---

## 10. Resultado final de la fase

### APTO CON OBSERVACIONES

- El protocolo, la estratificación de la muestra y la matriz de evaluación humana están definidos.
- La muestra real disponible está identificada sin exponer contenido sensible.
- **No se acredita concordancia IA-humano** porque no existen evaluaciones humanas reales.
- Los 7 análisis históricos no cumplen el contrato de evidencias 1.2/1.1 y no deben considerarse validados bajo ese contrato.
- La alerta existente no debe usarse como decisión operativa sin revisión humana.
- No se modificó producción, no se procesaron jobs, no se invocaron proveedores IA ni Edge Functions.

---

## 11. Actividades pendientes

1. Aprobar la matriz de evaluación humana y los criterios propuestos de aceptación.
2. Generar un paquete sanitizado y ciego de las interacciones seleccionadas.
3. Obtener evaluaciones humanas reales independientes para los casos disponibles y una submuestra de doble revisión.
4. Registrar `insufficient_evidence` y `no_evaluable` humanos sin completar información faltante.
5. Revisar humanamente la alerta `communication_gap` `c7b1ada3-231e-4908-b2a0-b07d61a89c41`.
6. Calcular métricas de concordancia solo cuando existan etiquetas humanas reales y tamaño mínimo suficiente.
7. Planificar una fase posterior de validación de los nuevos análisis generados con contrato 1.2/1.1, incluyendo explicaciones textuales.
8. Mantener la muestra actual como evidencia limitada y no representativa; no ampliar conclusiones a toda la operación.

---

**Fin del informe. Fase 4.14 detenida. No se inició Fase 4.15.**
