# Fase 4.15 — Calibración y criterios de readiness

**Proyecto:** Komanda ITSM / Komanda Intelligence Dashboard

**Rama:** `feature/komanda-intelligence-dashboard`

**Fecha:** 2026-12-29

**Resultado de la fase:** GO CON OBSERVACIONES para continuar preparación — **NO-GO para habilitar Customer Experience Intelligence en producción**

> **Validación humana pendiente. Esta fase define el protocolo y la muestra, pero no acredita concordancia IA-humano.** No se declara calibración estadística completada.

---

## 1. Resumen ejecutivo

Se consolidaron los resultados de las Fases 4.12, 4.13 y 4.14. La evaluación técnica local del contrato de evidencias reforzado es satisfactoria, pero **no existen condiciones para habilitar producción**:

- No hay validación humana ni `ground truth` etiquetado.
- No se ha medido concordancia, falsos positivos, falsos negativos ni calibración de `confidence`.
- La muestra histórica es pequeña y no representativa: 7 análisis, 4 tickets independientes, cobertura 41.2%, canales completamente confundidos con roles.
- Los 7 análisis históricos usan versiones `1.1 / 1.0 / 2.0` y carecen de explicaciones de evidencia; no cumplen el contrato local `1.2 / 1.1 / 2.0`.
- El código local de Fase 4.13 (`1.2 / 1.1`) no es compatible directamente con la configuración de producción (`1.1 / 1.0`) sin un plan coordinado.
- La alerta `communication_gap` existente requiere revisión humana; no debe usarse como decisión operativa automática.
- Se implementó localmente una mejora acotada en el copiloto determinista para advertir sobre muestra pequeña, cobertura baja, ausencia de análisis por rol y limitaciones de independencia/cruce rol-canal. No se desplegó.
- No se consultó ni modificó producción durante esta fase. El estado de producción se toma de lo documentado en fases previas.

---

## 2. Estado de `confidence`

### 2.1 Qué representa

`confidence` es una estimación subjetiva del modelo entre `0` y `1` sobre la solidez de su propio análisis para la interacción evaluada. Se almacena en `customer_sentiment_analyses.confidence` y se muestra en el dashboard y en el diálogo de evidencias.

### 2.2 Qué no representa

- No es una probabilidad calibrada de acierto.
- No es una certeza objetiva ni un intervalo de confianza estadístico.
- No demuestra que la evidencia sea suficiente, correcta o completa.
- No sustituye la revisión humana ni la validación contra `ground truth`.
- No convierte las salidas de `sentiment`, `experience_risk` o niveles en diagnósticos objetivos.

### 2.3 Cómo debe interpretarse

- Como una señal auxiliar de auto-reporte del modelo, útil solo en conjunto con la evidencia, la cobertura y la revisión humana.
- En los 7 análisis históricos de Fase 4.12: rango `0.20–0.90`, promedio `0.734`; 6/7 con `confidence ≥ 0.70`.
- Esos valores **no constituyen evidencia de calibración**: provienen de 7 observaciones no independientes, sin etiquetas humanas y sin medición de acierto.

### 2.4 Relación con calidad y cantidad de evidencias

- El contrato 4.13 exige explicación concreta, extracto literal con contexto mínimo y evita duplicados, pero no define una fórmula cuantitativa que convierta calidad de evidencia en `confidence`.
- No se modificó el cálculo de `confidence` en esta fase.
- Una confianza alta debe considerarse insuficiente para afirmar certeza si:
  - `insufficient_evidence=true`;
  - la evidencia es escasa (por ejemplo, una sola pieza);
  - la evidencia tiene explicación ausente, genérica o no relacionada;
  - algún extracto carece de contexto;
  - existen valores `unknown`/`null` relevantes;
  - la cobertura es parcial o la muestra está concentrada en pocos tickets;
  - no existe validación humana independiente.
- En particular, los análisis históricos `1.1 / 1.0 / 2.0` tienen explicaciones vacías; su `confidence` no tiene el respaldo explicativo del contrato nuevo.

### 2.5 Tratamiento con `insufficient_evidence`

- Cuando `insufficient_evidence=true`, `confidence` debe leerse como confianza en la **abstención** o en la limitación del contenido, no como confianza en una conclusión positiva/negativa.
- El caso histórico H-04 tiene `confidence=0.20` e `insufficient_evidence=true`, lo cual es coherente como señal de baja sustentación; no es una medición calibrada.
- El contrato 4.13 mantiene la regla de no convertir `unknown`/`null` en valores bajos, neutrales o positivos.

### 2.6 Procedimiento futuro de calibración

La calibración cuantitativa queda **pendiente** y deberá realizarse con:

1. Evaluaciones humanas independientes y ciegas, usando la matriz de Fase 4.14.
2. Muestra suficiente y estratificada por rol y canal, con tickets independientes.
3. Separación de resultados `customer` y `agent`.
4. Comparación por indicador, no solo por una métrica global.
5. Medición de concordancia exacta y adyacente, errores, falsos positivos, falsos negativos y casos indeterminados.
6. Análisis de fiabilidad inter-evaluador antes de usar etiquetas humanas como referencia.
7. Calibración de `confidence` solo después de disponer de etiquetas humanas reales y tamaño mínimo acordado.
8. Revisión separada de `insufficient_evidence` como abstención, no como error de clasificación.

No se define una escala calibrada usando los 7 análisis históricos.

---

## 3. Tratamiento de `insufficient_evidence`

### 3.1 Comportamiento esperado

Cuando una interacción no tiene contenido suficiente para sustentar conclusiones, el contrato debe:

- Marcar `insufficient_evidence=true`.
- No emitir sentimiento positivo, negativo o neutral como conclusión fuerte.
- Forzar `sentiment='undetermined'`, `sentiment_score=null` y `experience_risk='unknown'` según la semántica del contrato.
- Mantener campos de agente o cliente en `null` cuando no aplican al rol.
- Dejar `recommendation=null`.
- No generar alertas de experiencia a partir de una conclusión insuficiente.
- Aceptar `evidence=[]` cuando `insufficient_evidence=true`, sin inventar evidencia.
- Hacer visible el estado indeterminado en la interfaz y en el copiloto.

### 3.2 Revisión del código y hallazgos

- `validarAnalisisComunicacion` en `supabase/functions/_shared/customer-experience.ts` contiene la rama `insufficient` y normaliza sentimiento, score, riesgo, solución y recomendación.
- El contrato 4.13 añade que un análisis con `insufficient_evidence=false` sin evidencia verificable sea rechazado; la insuficiencia explícita sigue siendo aceptada con evidencia vacía.
- `derivarAlertasExperiencia` no genera alertas cuando `insufficient_evidence` es verdadero.
- `customer_experience_overview` expone `insufficient_evidence` dentro de la cobertura por rol; el dashboard puede mostrar cobertura y estados.
- **Hallazgo pendiente (sin cambio de producción):** el resumen determinista del copiloto no imprime explícitamente el conteo de sentimiento `undetermined` ni el conteo de `insufficient_evidence` de la cobertura, aunque esos datos existen en la RPC. Debe mejorarse en una iteración futura de la UI/copiloto.
- **Observación:** en la rama `insufficient`, el código actual conserva `intent` y `topics` si el modelo los envía; no son conclusiones de sentimiento/riesgo, pero conviene decidir si deben suprimirse en una versión futura del contrato.
- No se modificó el comportamiento de producción ni se reprocesaron los análisis históricos.

---

## 4. Análisis de alertas

### 4.1 Condiciones actuales de `communication_gap`

En `derivarAlertasExperiencia` (`supabase/functions/_shared/customer-experience.ts`), la alerta `communication_gap` se genera cuando:

- `speaker_role === 'agent'`;
- `insufficient_evidence === false`;
- se cumple al menos una condición:
  - `next_steps_clarity_score < 60`;
  - `clarity_score < 60`;
  - `experience_risk` es `high` o `critical`.

La evidencia y la recomendación de la alerta se heredan del análisis. La clave de deduplicación es `interaction:<uuid>:communication_gap`.

### 4.2 Severidad

- La severidad es `high` únicamente si `experience_risk === 'critical'`.
- En cualquier otro caso se asigna `medium`.
- No existe graduación actual por magnitud de la brecha (por ejemplo, próximos pasos muy bajos o múltiples indicadores bajos).
- No se modificaron estos umbrales.

### 4.3 Alerta histórica existente

- Alerta `c7b1ada3-231e-4908-b2a0-b07d61a89c41`, tipo `communication_gap`, severidad `medium`, estado `new`, sin asignar.
- Análisis vinculado: `d537e366-835e-4971-851b-fa4d065bcd1b` (H-05).
- Evidencia: 1 elemento estructurado, sanitizado y coincidente con el análisis vinculado.
- `next_steps_clarity_score=35`, `clarity_score=65`, `experience_risk=medium`, `follow_up_commitment=false`.
- La regla automática justifica la alerta y la severidad `medium` coincide con la regla vigente.
- **Riesgo de falso positivo: moderado**, por una sola evidencia, ausencia de explicación en el contrato histórico y dependencia de scores del modelo.
- **Revisión humana obligatoria** antes de cualquier acción operativa. No se modificó la alerta ni se crearon alertas nuevas.

### 4.4 Matriz de decisión propuesta (documental, sin cambiar reglas actuales)

| Categoría | Señal observable | Tratamiento propuesto | Severidad / acción propuesta |
|---|---|---|---|
| Información insuficiente | `insufficient_evidence=true` o contenido no evaluable | No generar conclusión fuerte; mostrar estado indeterminado | Sin alerta automática; revisión humana solo si se requiere contexto |
| Señal débil | Un indicador limítrofe aislado, evidencia única o explicación débil | Marca de revisión no urgente; solicitar más evidencia | Baja / observación propuesta; no acción automática |
| Señal moderada | Indicador claramente bajo o dos señales moderadas coherentes | Revisión humana estándar | Media propuesta; confirmar antes de actuar |
| Señal fuerte | Múltiples indicadores críticos o riesgo alto/crítico con evidencia suficiente | Revisión humana prioritaria | Alta/crítica propuesta; revisión obligatoria |
| Evidencia contradictoria | Indicadores o extractos en direcciones opuestas | No concluir; marcar para revisión y ampliar contexto | Sin alerta automática fuerte; revisión humana |

Estas categorías son una propuesta de diseño; no son umbrales productivos ni resultados de calibración.

### 4.5 Escalamiento, cierre y descarte

- **Escalamiento propuesto:** aumentar severidad solo con evidencia suficiente, múltiples señales convergentes o riesgo crítico; mantener revisión humana obligatoria.
- **Cierre:** el estado debe cambiarlo una persona tras revisar evidencia y contexto; no se cierra automáticamente una alerta de calidad por un modelo.
- **Descarte:** debe registrar motivo y responsable; idealmente conservar trazabilidad mediante el historial de eventos existente.
- **Resolución automática:** el sistema SQL puede resolver alertas obsoletas cuando un análisis vigente ya no las justifica tras reprocesamiento; no debe confundirse con validación humana de la alerta.
- No se modificó ningún estado ni umbral en esta fase.

---

## 5. Revisión del copiloto y mejora local implementada

### 5.1 Comportamiento actual con IA deshabilitada

- `intelligence-copilot` rama `if (!configIA.habilitado)` devuelve `construirRespuestaCopilotoSinIA` antes de invocar proveedores.
- Consume únicamente RPC de experiencia con JWT/RLS del usuario: `customer_experience_overview`, `customer_experience_trends`, `customer_experience_risk_tickets` y `customer_experience_alerts_feed`.
- No usa métricas operativas de helpdesk.
- Ya informaba cobertura por rol, cobertura parcial, IA deshabilitada y asociaciones descriptivas no causales.

### 5.2 Mejora local acotada

En `construirRespuestaCopilotoSinIA` (`supabase/functions/_shared/customer-experience.ts`) se añadieron advertencias en `limitaciones`, usando exclusivamente métricas reales ya disponibles:

- **Muestra insuficiente o pequeña:** cuando `interacciones_analizadas < 20`, con el número real disponible. El umbral de 20 es una advertencia operativa de producto, no un criterio estadístico calibrado.
- **Cobertura baja:** cuando la cobertura de cliente o agente es menor a 50%, mostrando los porcentajes reales o `sin dato`.
- **Ausencia de análisis por rol:** cuando hay elegibles de un rol pero cero análisis de ese rol.
- **Concentración y cruce rol-canal no verificables:** advertencia explícita de que las métricas actuales no exponen el conteo de tickets independientes ni el cruce rol-canal, por lo que no puede descartarse concentración ni confusión.
- **Sin etiquetas humanas:** advertencia de que no existen etiquetas humanas de referencia y la respuesta no acredita concordancia IA-humano.
- Se conservan las advertencias previas de IA deshabilitada, cobertura parcial y asociaciones no causales.

La mejora se muestra en la UI existente porque `IntelligenceCopilot.tsx` ya renderiza `respuesta.limitaciones`. No se modificaron RPC, esquema SQL, RLS, proveedores, umbrales de alertas, métricas operativas ni el camino con IA habilitada.

### 5.3 Estado de despliegue

- Producción conocida: `intelligence-copilot` v4 ACTIVE, sin esta mejora local.
- El cambio local no se desplegó.
- `process-customer-interaction` v6 ACTIVE tampoco contiene los cambios locales de Fases 4.13/4.15.

### 5.4 Limitaciones pendientes del copiloto

- Para advertir con datos exactos sobre concentración en pocos tickets se requiere exponer un conteo de tickets independientes en la RPC de overview, sin inventarlo en el cliente.
- Para advertir sobre canales confundidos con roles se requiere una distribución por canal y rol desde la RPC.
- El resumen determinista debería mostrar explícitamente `undetermined` e `insufficient_evidence` en una iteración futura.
- La rama con IA habilitada tiene sus propias limitaciones y no fue modificada en esta fase.

### 5.5 Pruebas de la mejora

Se agregaron pruebas en `tests/intelligenceCopilot.test.ts` para:

- muestra pequeña y cobertura baja con valores reales;
- ausencia de análisis por rol;
- advertencias de concentración no verificable y falta de etiquetas humanas;
- ausencia de advertencias de muestra pequeña/cobertura baja cuando el volumen y cobertura son suficientes;
- comportamiento determinista (`respondido_por_ia=false`) sin valores `NaN`/`undefined`.

Resultado: **156/156 pruebas focalizadas PASS** en los 6 archivos de Customer Experience/Copiloto;

---

## 6. Compatibilidad de versiones

### 6.1 Versiones actuales

| Ámbito | Prompt | Schema | Sanitizer |
|---|---:|---:|---:|
| Producción conocida / 7 análisis históricos | `1.1` | `1.0` | `2.0` |
| Código local Fase 4.13/4.15 | `1.2` | `1.1` | `2.0` |

### 6.2 Archivos y mecanismos que definen las versiones

- `supabase/functions/_shared/customer-experience.ts`
  - `PROMPT_VERSION = "1.2"`
  - `SCHEMA_VERSION = "1.1"`
  - `VERSIONES_ACTUALES`
  - `claveLogicaAnalisis`, `esAnalisisVigente`, `requiereReprocesamiento`
- `supabase/functions/_shared/sanitizacion-ia.ts`
  - `SANITIZER_VERSION = "2.0"`
  - `SANITIZER_VERSION_LEGACY = "1.0"`
- `supabase/functions/process-customer-interaction/index.ts`
  - escribe en el payload `prompt_version`, `schema_version` y `sanitizer_version` desde las constantes.
- `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`
  - siembra en `knowledge_config`:
    - `ia_experiencia_prompt_version = '1.1'`
    - `ia_experiencia_schema_version = '1.0'`
    - `ia_experiencia_sanitizer_version = '2.0'`
  - define `customer_experience_processing_versions()` que lee esos valores.
  - `registrar_customer_interaction`, `completar_customer_interaction_job` y `encolar_interacciones_historicas` usan las versiones objetivo para reutilizar, reencolar o marcar análisis obsoletos.
- Los análisis persistidos guardan las tres versiones y el dashboard/consultas las muestran; la clave lógica incluye interacción, hash y las tres versiones.

### 6.3 Dependencias entre prompt, schema y sanitizer

- Un cambio de prompt cambia el contrato de instrucciones y debe versionarse junto con schema cuando cambia la forma/validación de salida.
- El sanitizer permanece `2.0`: no cambió su política de sanitización en 4.13.
- Las tres versiones deben considerarse una unidad contractual al comparar análisis vigentes; un desfase produce análisis marcados como obsoletos o reprocesamientos inesperados.

### 6.4 Efectos sobre nuevos análisis

- Si se despliega el código local y se usa el payload `1.2 / 1.1 / 2.0`, los nuevos análisis quedarán registrados con esas versiones.
- Mientras la configuración SQL siga en `1.1 / 1.0 / 2.0`, los triggers/funciones SQL pueden considerar esos nuevos análisis no vigentes y reencolar/tratar como obsoletos jobs o interacciones.
- Los nuevos análisis sí incluirán explicaciones obligatorias y controles de extracto del contrato 4.13.

### 6.5 Tratamiento de análisis históricos

- Los 7 análisis existentes (`1.1 / 1.0 / 2.0`) no se reescriben ni se recalcularon.
- No cumplen el requisito de explicación de evidencia del contrato `1.2 / 1.1`.
- Debe decidirse explícitamente en una fase de liberación si se mantienen como históricos consultables, si se reprocesan con autorización y presupuesto, o si se segregan por versión; no debe asumirse que el nuevo contrato los valida.

### 6.6 Riesgos de un despliegue descoordinado

| Escenario | Riesgo |
|---|---|
| Desplegar Edge `1.2 / 1.1` sin actualizar `knowledge_config`/SQL | Análisis nuevos marcados obsoletos o reencolados por el target SQL `1.1 / 1.0`; cobertura inconsistente |
| Actualizar `knowledge_config` a `1.2 / 1.1` sin desplegar Edge compatible | Edge v6 sigue escribiendo `1.1 / 1.0`; nuevos análisis quedan obsoletos; posibles reprocesamientos repetidos |
| Desplegar sin coordinar `intelligence-copilot` | El copiloto seguiría en v4 sin las advertencias locales; no afecta versionado de análisis pero sí la experiencia de interpretación |
| Cambiar versiones con jobs pendientes y sin IA/cron en cero | Reclamación/reencolado involuntario o análisis huérfanos |
| Rollback incompleto de configuración/función | Desfase persistente de versiones y análisis marcados obsoletos |

### 6.7 Procedimiento coordinado propuesto (no ejecutado)

1. Aprobar el cambio contractual y la política de análisis históricos.
2. Preparar una migración/configuración que actualice las tres claves de `knowledge_config` al target `1.2 / 1.1 / 2.0` y revise las funciones SQL de versionado/reprocesamiento; no ejecutarla aún.
3. Congelar procesamiento: IA `false`, cron `0`, locks `0`, sin jobs `processing`; verificar con autorización explícita.
4. Desplegar individualmente `process-customer-interaction` y `intelligence-copilot` (sin `--all`) y verificar versión ACTIVE, `verify_jwt=true`, hash/contenido y target SQL en la misma ventana controlada.
5. Verificar que no se procesen jobs entre la actualización de configuración y el despliegue.
6. Ejecutar prueba controlada de un solo job con autorización explícita y con IA temporalmente habilitada.
7. Restaurar IA `false`, cron `0`, confirmar locks/processing `0`.
8. Validar análisis, versiones, evidencia, sanitización, integridad de tickets/comentarios y ausencia de job adicional procesado.
9. Someter la evidencia a revisión humana antes de ampliar procesamiento.
10. Si algo falla, ejecutar rollback documentado y detenerse.

---

## 7. Matriz de readiness

Estado basado en evidencia documentada de fases previas y validaciones locales de esta fase. **No se consultó producción en esta fase.**

### A. Calidad

| Requisito | Estado | Evidencia disponible | Dependencia | Acción necesaria |
|---|---|---|---|---|
| Contrato de evidencias validado | Parcial | Contrato `1.2/1.1` local y pruebas 4.13; producción sigue en `1.1/1.0` | Despliegue coordinado | Validar en prueba controlada y aprobar cambios |
| Explicaciones verificables | Pendiente en producción | 0/17 evidencias históricas con explicación; contrato local exige explicación y tiene pruebas | Versión 1.2/1.1 desplegada | Procesar muestra piloto y revisar explicaciones humanamente |
| Sanitización | Cumplido con evidencia previa | 17/17 evidencias históricas sanitizadas; pruebas de sanitización y contrato 4.13 | Mantener pruebas de regresión | Repetir validación en muestra posdespliegue |
| Casos `insufficient_evidence` | Parcial | Contrato local y prueba de evidencia vacía/insuficiente; 1 caso histórico H-04; copiloto no explicita conteo | Revisión humana y mejora de resumen | Auditar casos insuficientes y mostrar conteo en UI/copiloto |
| Duplicados | Parcial | Rechazo local y pruebas 4.13; producción histórica no se reprocesó | Despliegue | Verificar ausencia de duplicados en muestra piloto |
| Pruebas automatizadas | Cumplido local | 156/156 focalizadas PASS; suite previa con 2 fallos preexistentes ajenos; build PASS | Nuevas pruebas posdespliegue | Agregar pruebas E2E/controladas cuando se autorice |

### B. Calidad del modelo

| Requisito | Estado | Evidencia disponible | Dependencia | Acción necesaria |
|---|---|---|---|---|
| Validación humana | Pendiente | Protocolo Fase 4.14; sin etiquetas humanas reales | Reclutamiento de revisores y paquete ciego | Ejecutar evaluación humana real |
| Concordancia IA-humano | Pendiente | No calculable sin etiquetas humanas | Validación humana | Calcular por indicador y rol con muestra suficiente |
| Falsos positivos | Pendiente | No hay métricas humanas; alerta H-05 sin revisión humana | Validación humana | Definir verdades humanas y medir tasa |
| Falsos negativos | Pendiente | No calculable sin `ground truth` | Validación humana | Medir con muestra estratificada |
| Calibración de `confidence` | Pendiente | `confidence` subjetiva; sin análisis de calibración | Etiquetas humanas y muestra | Diseñar y ejecutar calibración posterior |
| Validación independiente por rol | Pendiente | 4 customer / 3 agent; sin evaluadores humanos | Muestra y revisores | Validar customer y agent por separado |

### C. Operación

| Requisito | Estado | Evidencia disponible | Dependencia | Acción necesaria |
|---|---|---|---|---|
| Procesamiento asíncrono | Cumplido con evidencia previa | Jobs durables, claim atómico, v6 desplegada en fase previa | Mantener compatibilidad | Verificar en prueba controlada posdespliegue |
| Control de jobs | Cumplido con evidencia previa | `reclamar_customer_interaction_job`, attempts, locks, RPC probada en fases previas | Cambios de versión | Repetir verificación en piloto |
| Idempotencia | Cumplido con evidencia previa | Claves únicas por interacción/hash/versiones y pruebas | Cambio de versión | Verificar convivencia de versiones |
| Manejo de errores | Parcial | Fallos de proveedor, `dead_letter`, fallback y cierre seguro documentados | Monitoreo operativo | Definir alertas operativas y revisión de `dead_letter` |
| Observabilidad | Parcial | Telemetría de Edge y logs sanitizados; sin tablero operativo verificado en esta fase | Plan de monitoreo | Definir métricas, alertas y revisión periódica |
| Recuperación ante fallos | Parcial | Recuperación de locks expirados y estados de error en diseño/pruebas; rollback no ejecutado | Plan de rollback | Probar rollback en entorno autorizado |

### D. Seguridad

| Requisito | Estado | Evidencia disponible | Dependencia | Acción necesaria |
|---|---|---|---|---|
| RLS | Cumplido con evidencia previa; no re-auditado | Políticas y pruebas documentadas en fases previas | Cambios de versión no modifican RLS | Verificar nuevamente antes de liberar |
| Aislamiento por organización | No verificado en esta fase | Evidencia previa de auditorías; sin consulta remota actual | Validación de seguridad | Revisión de seguridad previa al despliegue |
| Protección de datos sensibles | Cumplido localmente | Sanitización y 17 evidencias históricas sin residuos; pruebas 4.13 | Mantener pruebas | Repetir en muestra piloto |
| `verify_jwt=true` | Cumplido local/con evidencia previa | `supabase/config.toml` true para ambas funciones; producción conocida v6/v4 true | Despliegue | Verificar tras desplegar |
| IA deshabilitada por defecto | Cumplido en estado conocido | `ia_experiencia_habilitado=false`; fallback de configuración apagado | Ninguna | Mantener apagada hasta aprobación |
| Sin cambios a clasificación operativa | Cumplido con evidencia previa | Fases 4.11/4.12 verificaron firmas de tickets/comentarios/categorías; cambios 4.13/4.15 no tocan clasificación | Ninguna | Repetir verificación en prueba controlada |

### E. Liberación

| Requisito | Estado | Evidencia disponible | Dependencia | Acción necesaria |
|---|---|---|---|---|
| Compatibilidad de versiones | Pendiente | Desfase confirmado `1.2/1.1` local vs `1.1/1.0` producción | Migración/configuración coordinada | Aprobar y ejecutar procedimiento coordinado |
| Plan de despliegue | Parcial | Plan documentado en este informe; no aprobado ni ejecutado | Aprobación | Revisar y autorizar paso a paso |
| Prueba controlada | Pendiente | No ejecutada para el contrato nuevo | Despliegue y autorización | Procesar un único job autorizado |
| Rollback | Pendiente | Procedimiento a documentar/ensayar; no ejecutado | Aprobación y prueba | Ensayar rollback antes de ampliar |
| Monitoreo posterior | Pendiente | Sin plan operativo aprobado | Definición de métricas | Aprobar monitoreo y revisión humana |

---

## 8. Criterios GO / GO CON OBSERVACIONES / NO-GO

### 8.1 Readiness técnico

- **Estado actual:** GO CON OBSERVACIONES para preparación; **NO-GO para habilitar producción**.
- Motivos: cambio contractual local no desplegado, desfase de versiones y ausencia de prueba controlada/rollback verificado.

### 8.2 Readiness de calidad del modelo

- **Estado actual:** **NO-GO**.
- Motivos: no existe validación humana, concordancia, medición de falsos positivos/negativos ni calibración de `confidence`; la muestra es pequeña, no independiente y no representativa.
- La falta de validación humana impide declarar calibración completada.

### 8.3 Readiness operativo

- **Estado actual:** GO CON OBSERVACIONES para preparación; **NO-GO para producción**.
- Motivos: operación asíncrona y control de jobs tienen evidencia previa, pero monitoreo operativo, recuperación/rollback y prueba controlada del nuevo contrato están pendientes.

### 8.4 Readiness de seguridad

- **Estado actual:** GO CON OBSERVACIONES.
- Motivos: sanitización, `verify_jwt` y estado de IA apagada tienen evidencia; no se re-auditó producción en esta fase y se requiere verificación de seguridad antes del despliegue.

### 8.5 Criterios explícitos

**GO para prueba controlada requiere:**

- Todos los requisitos técnicos y de seguridad en estado Cumplido o excepciones aprobadas formalmente.
- Versiones alineadas y plan de rollback probado/documentado.
- Validación humana planificada o ejecutada según el alcance.
- Autorización explícita para un único job piloto con IA temporalmente habilitada.
- Cierre obligatorio con IA apagada, cron cero, locks cero y verificación de integridad.
- Revisión humana de la evidencia del piloto antes de ampliar.

**GO CON OBSERVACIONES aplica cuando:**

- Puede continuarse la preparación y validación local.
- Existen bloqueos pendientes identificados que impiden producción.
- No se ha completado validación humana ni calibración.
- No hay riesgo crítico de seguridad abierto.

**NO-GO aplica cuando:**

- Falta validación humana y se pretende declarar calidad/calibración del modelo o habilitar producción.
- Existe desfase de versiones sin plan coordinado.
- No hay prueba controlada/rollback o hay riesgo de modificar clasificación operativa.
- Hay hallazgos críticos de seguridad, integridad o pérdida de datos.
- Se pretende usar alertas como decisiones automáticas de desempeño sin revisión humana.

---

## 9. Plan de liberación futura (documental, no ejecutado)

1. **Aprobación formal:** aprobar contrato de evidencias `1.2/1.1/2.0`, política de análisis históricos, criterios de aceptación y este plan.
2. **Prevalidación local:** ejecutar pruebas focalizadas, TypeScript estricto focalizado, lint focalizado, build y `git diff --check`; revisar que no haya cambios inesperados.
3. **Revisión de seguridad:** verificar RLS, aislamiento, sanitización, `verify_jwt`, ausencia de cambios en clasificación operativa y que IA/cron estén apagados.
4. **Congelar estado:** confirmar solo lectura IA `false`, cron `0`, jobs `processing=0`, locks `0`, sin jobs concurrentes.
5. **Respaldar y planear migración:** preparar el cambio coordinado de `knowledge_config` y funciones SQL de versionado, con rollback definido; no ejecutarlo hasta autorización separada.
6. **Despliegue individual:** desplegar exclusivamente las funciones autorizadas (empezando por `process-customer-interaction`; `intelligence-copilot` de forma individual si se aprueba), sin `--all`, manteniendo `verify_jwt=true`.
7. **Verificación de despliegue:** confirmar versión ACTIVE, que el código desplegado contiene la corrección aprobada y que las versiones objetivo SQL coinciden con las constantes de la función.
8. **Prueba controlada de un job:** con autorización explícita de UUID, habilitar IA temporalmente, invocar una sola vez con `job_id`, sin `batch_size`, sin reintentos ni sustituciones; si falla, detenerse.
9. **Cierre inmediato:** restaurar IA `false`, confirmar cron `0`, locks `0`, processing `0` y que solo el job autorizado cambió.
10. **Validación de resultados:** comprobar estado/attempts, análisis, correspondencia interacción-ticket, explicaciones de evidencia, sanitización, versiones, hashes, ausencia de duplicados e integridad de tickets/comentarios/categorías/SLA/estado.
11. **Revisión humana:** aplicar matriz Fase 4.14 al análisis piloto y a la alerta si existe; registrar evaluación real sin inventar etiquetas.
12. **Decisión explícita:** con evidencia del piloto y revisión humana, decidir si se amplía procesamiento de forma limitada o se corrige antes; no ampliar automáticamente.
13. **Monitoreo posterior:** observar tasas de error, `insufficient_evidence`, evidencia débil, alertas y costos; mantener revisión humana de alertas.
14. **Rollback documentado:** si hay fallo, detener procesamiento, restaurar IA `false`/cron `0`, restaurar la función a la versión estable y revertir la configuración de versiones según el procedimiento aprobado; conservar datos para auditoría y no borrar análisis sin autorización.

---

## 10. Riesgos y dependencias

| Riesgo / dependencia | Impacto | Mitigación / estado |
|---|---|---|
| Sin validación humana | No se puede afirmar calidad ni calibración | Ejecutar Fase 4.14 con revisores reales |
| Desfase de versiones `1.2/1.1` vs `1.1/1.0` | Análisis nuevos marcados obsoletos o reprocesamiento incorrecto | Procedimiento coordinado antes de desplegar |
| Evidencias históricas sin explicación | Baja auditabilidad de 7 análisis existentes | No asumir cumplimiento; decidir tratamiento futuro |
| Muestra pequeña/concentrada | Conclusiones no representativas | Advertencias en copiloto; no generalizar |
| Falta de métricas de tickets independientes y cruce rol-canal en RPC | No se puede advertir con cifras exactas | Advertencia explícita actual; ampliar RPC en fase futura |
| `confidence` sin calibrar | Riesgo de sobreinterpretación | Tratar como señal subjetiva; calibrar con humanos |
| Alerta sin revisión humana | Falso positivo con impacto operativo | Revisión humana obligatoria; no acción automática |
| Rollback no probado | Recuperación incierta | Ensayar y documentar en fase autorizada |
| Producción no consultada en esta fase | Estado puede variar respecto a lo documentado | Revalidar solo lectura antes de cualquier operación autorizada |

---

## 11. Resultado final

### Resultado de Fase 4.15: GO CON OBSERVACIONES

- Preparación técnica y documental puede continuar.
- **NO-GO para habilitar Customer Experience Intelligence en producción o ampliar procesamiento histórico.**
- No se declara calibración estadística completada.
- **Validación humana pendiente. Esta fase define el protocolo y la muestra, pero no acredita concordancia IA-humano.**
- No se modificó producción, no se consultó Supabase remoto, no se procesaron jobs, no se invocaron proveedores IA, no se desplegaron funciones ni se ejecutaron migraciones.

---

## 12. Acciones pendientes

1. Aprobar los criterios de aceptación propuestos y la matriz de evaluación humana.
2. Ejecutar evaluación humana real estratificada con revisores independientes y doble revisión parcial.
3. Aprobar y ejecutar el procedimiento coordinado de versiones (`1.2/1.1/2.0`) en una fase de liberación autorizada.
4. Desplegar la mejora local del copiloto y el contrato de evidencias en una ventana controlada, verificando versiones y `verify_jwt`.
5. Realizar una prueba controlada de un único job y cerrar con IA/cron apagados.
6. Revisar humanamente evidencias, confianza y alertas del piloto.
7. Medir concordancia, falsos positivos, falsos negativos y calibración de `confidence` solo con etiquetas humanas reales y muestra suficiente.
8. Evaluar la ampliación de métricas de overview para tickets independientes y cruce rol-canal.
9. Mejorar la visibilidad de `undetermined` e `insufficient_evidence` en el resumen determinista del copiloto.
10. Documentar y ensayar rollback antes de ampliar cobertura.

**Fin del informe. Fase 4.15 detenida. No se inició ninguna fase posterior.**
