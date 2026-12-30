# Fase 4.16 — Cierre de brechas técnicas de readiness

**Proyecto:** Komanda ITSM / Komanda Intelligence Dashboard

**Rama:** `feature/komanda-intelligence-dashboard`

**Fecha:** 2026-12-29

**Resultado:** Brecha cerrada parcialmente con datos reales disponibles — **undetermined por cliente** e **insufficient_evidence por cliente/agente y total** implementados; **undetermined por agente y total** quedan documentados como no disponibles por falta de dato en la RPC actual.

---

## 1. Diagnóstico

En Fase 4.15 se identificó que el resumen determinista del copiloto no mostraba explícitamente:

- análisis con sentimiento `undetermined`;
- análisis con `insufficient_evidence=true`.

La revisión del flujo confirmó que ambos datos existen en la respuesta de `customer_experience_overview`, pero con alcance distinto:

- `insufficient_evidence` sí está expuesto para ambos roles en `coverage.customer.insufficient_evidence` y `coverage.agent.insufficient_evidence`, por lo que su total puede calcularse de forma confiable sumando ambos roles.
- `undetermined` de sentimiento solo está expuesto para el rol `customer` en `customer_sentiment.distribution.undetermined`.
- No existe en la RPC actual una distribución de sentimiento del rol `agent`; por tanto, no es posible obtener el `undetermined` de agente ni un total global confiable sin modificar contratos/RPC o asumir cero, lo cual está prohibido.

Se implementó la parte calculable con datos reales y se dejó explícitamente como `No disponible` la parte faltante, sin asumir valores.

---

## 2. Fuente de los datos

### 2.1 Vista base y ausencia de duplicados

`public.v_customer_experience_interactions` (`supabase/migrations/20261229180000_customer_experience_intelligence.sql`) une cada interacción con **un único análisis** mediante un `LATERAL`:

- filtra `analysis_id` por `interaction_id` y `content_hash` vigente;
- ordena por `analyzed_at DESC, created_at DESC`;
- aplica `LIMIT 1`.

Esto evita que una interacción con más de un análisis histórico se cuente varias veces en el overview. `customer_experience_overview` y `customer_experience_trends` se construyen sobre `customer_experience_base`, que parte de esa vista y mantiene RLS mediante `SECURITY INVOKER`.

### 2.2 Campos utilizados de `customer_experience_overview`

| Dato | Origen exacto en la RPC | Disponibilidad |
|---|---|---|
| Análisis de cliente | `coverage.customer.analyzed` | Disponible |
| Análisis de agente | `coverage.agent.analyzed` | Disponible |
| `insufficient_evidence` de cliente | `coverage.customer.insufficient_evidence` | Disponible |
| `insufficient_evidence` de agente | `coverage.agent.insufficient_evidence` | Disponible |
| Sentimiento `undetermined` de cliente | `customer_sentiment.distribution.undetermined` | Disponible |
| Sentimiento `undetermined` de agente | No existe en la RPC de overview ni en trends | **No disponible** |

### 2.3 Qué falta para `undetermined` de agente

La consulta de `customer_experience_overview` calcula `customer_sentiment` con el filtro `speaker_role = 'customer' AND analysis_id IS NOT NULL`. `agent_communication` solo expone métricas de claridad, empatía, profesionalismo, resolución, próximos pasos y seguimiento; no expone distribución de sentimiento.

**Dato faltante:** conteo de análisis con `speaker_role = 'agent' AND analysis_id IS NOT NULL AND sentiment = 'undetermined'`, o una distribución de sentimiento por rol.

**Alternativa técnica propuesta (no implementada):** ampliar en una fase futura el JSON de `customer_experience_overview` con un bloque `agent_sentiment.distribution` (o una RPC de solo lectura de distribución por rol) calculado sobre la misma base filtrada y con RLS. No se modificó la RPC ni el contrato de base de datos en esta fase.

---

## 3. Definición de ambos conteos

### 3.1 Conteo de sentimiento: `undetermined`

- **Definición:** número de análisis persistidos cuyo campo `sentiment` es exactamente `undetermined`.
- **Cliente:** se toma de `customer_sentiment.distribution.undetermined`.
- **Agente:** no disponible en la RPC actual; se representa como `null` y la UI muestra `No disponible`.
- **Total:** suma solo si ambos roles están disponibles; como agente no está disponible, el total es `null` y se muestra `No disponible`. No se calcula un total parcial.
- **Validación de disponibilidad/consistencia:** se acepta solo un entero no negativo; si el valor es nulo, no numérico, no entero, negativo o supera el total de análisis del rol (`analyzed`), se trata como no disponible (`null`).
- **No confundir:** `unknown` en frustración, urgencia, riesgo u otro campo no incrementa este conteo. Las interacciones sin análisis no cuentan. Los campos derivados de `insufficient_evidence` no son equivalentes a `undetermined`.

### 3.2 `insufficient_evidence`

- **Definición:** número de análisis persistidos cuyo booleano `insufficient_evidence` es `true`.
- **Cliente:** `coverage.customer.insufficient_evidence`.
- **Agente:** `coverage.agent.insufficient_evidence`.
- **Total:** suma de ambos roles solo cuando ambos valores son enteros válidos. Si falta uno, el total es `null` y se muestra `No disponible`.
- **Validación de disponibilidad/consistencia:** entero no negativo y no mayor que `analyzed` del rol correspondiente; de lo contrario se trata como no disponible.
- **No inferir:** no se calcula a partir de `confidence` baja, ausencia de categorías de evidencia, jobs pendientes o jobs fallidos. Solo usa el indicador persistido del análisis.

### 3.3 Representación de ausencia de dato

- `null` = información no disponible o inconsistente; la UI muestra `No disponible`.
- `0` = cero análisis confirmados con esa condición; la UI muestra `0`.
- No se convierte ausencia en cero ni se calcula un porcentaje cuando el denominador no es válido.

---

## 4. Archivos modificados

- `supabase/functions/_shared/customer-experience.ts`
- `src/types/customerExperience.ts`
- `src/components/intelligence-dashboard/IntelligenceCopilot.tsx`
- `tests/intelligenceCopilot.test.ts`
- `docs/intelligence-dashboard/phase-4-16-readiness-gap-closure.md` (nuevo)

No se modificó `supabase/functions/intelligence-copilot/index.ts`: la función ya pasa el `overview` real a `construirRespuestaCopilotoSinIA`, por lo que los campos nuevos se propagan sin cambiar RPC ni contratos de base de datos.

---

## 5. Cambios implementados

### 5.1 Resumen determinista (`customer-experience.ts`)

- Se añadieron helpers para validar enteros no negativos, comparar contra el total de análisis del rol y sumar solo cuando ambos componentes están disponibles.
- Se agregaron dos líneas explícitas al texto de `construirRespuestaCopilotoSinIA`:
  - `Análisis con sentimiento undetermined: cliente <valor>, agente <valor>, total <valor>. Undetermined no equivale a insufficient_evidence.`
  - `Análisis con insufficient_evidence=true: cliente <valor>, agente <valor>, total <valor>.`
- Se añadieron a `registros_utilizados`:
  - `analisis_undetermined_cliente`
  - `analisis_undetermined_agente`
  - `analisis_undetermined_total`
  - `analisis_insufficient_evidence_cliente`
  - `analisis_insufficient_evidence_agente`
  - `analisis_insufficient_evidence_total`
- Se añadieron limitaciones explícitas cuando falta el conteo de agente de `undetermined` o cuando no puede formarse el total de `insufficient_evidence`, indicando que no se asume cero ni se calcula un total parcial.
- Se conservó el comportamiento con IA deshabilitada: la función es pura y no importa ni invoca `fetch`, proveedores ni Edge Functions.
- Se conservaron íntegras las advertencias de muestra pequeña, cobertura baja, ausencia de análisis por rol, concentración no verificable, falta de etiquetas humanas y asociaciones no causales.

### 5.2 Tipos (`customerExperience.ts`)

Se añadieron opcionalmente los seis campos al tipo `CustomerExperienceCopilotResponse["registros_utilizados"]` para mantener compatibilidad con respuestas de versiones anteriores del copiloto. Si una respuesta antigua no incluye los campos, la UI los trata como `No disponible`.

### 5.3 Interfaz (`IntelligenceCopilot.tsx`)

- Se añadió un bloque `<dl>` responsive (`grid gap-2 sm:grid-cols-2`) después de las badges de cobertura y antes de la evidencia.
- Se muestran dos tarjetas diferenciadas:
  - **Sentimiento undetermined:** explica que es un análisis cuyo sentimiento no pudo determinarse y que no equivale a evidencia insuficiente.
  - **Evidencia insuficiente:** explica que son análisis marcados con `insufficient_evidence=true` y que no incluye jobs pendientes ni fallidos.
- Cada tarjeta muestra el total y el desglose `Cliente · Agente`.
- `null`/`undefined` se muestra como `No disponible`; el valor `0` se muestra como `0`.
- No se mezclan estos indicadores con SLA, prioridades, tickets abiertos ni métricas operativas.
- Se mantiene la identidad visual mediante los componentes y clases existentes.

---

## 6. Pruebas y resultados

Se ampliaron las pruebas de `tests/intelligenceCopilot.test.ts` con casos sintéticos que cubren:

- conteo correcto de `undetermined` disponible por cliente y no disponibilidad de agente/total;
- conteo correcto de `insufficient_evidence` por rol y total;
- análisis que cumple ambas condiciones sin asumir equivalencia;
- análisis que no cumple ninguna condición (`0` explícito);
- interacciones sin análisis que no se cuentan como `undetermined` ni `insufficient_evidence`;
- datos vacíos (`overview {}`) con salida `No disponible`, no cero;
- valores nulos, no numéricos o inconsistentes (por ejemplo conteo mayor al total de análisis) tratados como no disponibles;
- consistencia con el total de análisis y ausencia de doble conteo;
- comportamiento determinista con IA deshabilitada;
- confirmación de que no se llama a `fetch`/proveedor;
- conservación de las advertencias de muestra pequeña.

### Resultados

| Validación | Resultado |
|---|---|
| `tests/intelligenceCopilot.test.ts` | **12/12 PASS** |
| Pruebas focalizadas Customer Experience + Copilot (6 archivos) | **162/162 PASS** |
| TypeScript estricto focalizado | **PASS**, exit 0 |
| TypeScript de aplicación filtrado a archivos modificados | Sin errores nuevos en los archivos de esta fase; se conservan errores preexistentes ajenos al alcance |
| Lint de archivos modificados | **PASS**, exit 0 |
| Build de producción | **PASS**, exit 0 |
| `git diff --check` | **PASS** |

Las pruebas usan exclusivamente fixtures sintéticos; no se usaron datos reales de producción para aparentar resultados.

---

## 7. Limitaciones

1. **`undetermined` de agente no disponible:** la RPC actual no expone distribución de sentimiento para agentes. No se puede calcular su conteo ni el total global sin modificar la RPC/contrato en una fase futura. La UI y el texto lo muestran como `No disponible`.
2. **Total de `undetermined` no determinado:** no se suma parcialmente solo el cliente; se evita presentar un total engañoso.
3. **`insufficient_evidence` es auto-reportado por el modelo:** el conteo refleja el booleano persistido, no una validación humana de que realmente falte evidencia.
4. **Cobertura por filtros/periodo:** los conteos respetan el periodo y filtros de la consulta y el aislamiento RLS de la sesión; no son totales históricos globales fuera de ese alcance.
5. **Detección de duplicados:** la vista base selecciona un único análisis por interacción; el copiloto no vuelve a agregar ni duplicar registros. Si la RPC devolviera un conteo inconsistente mayor al total de análisis, se descarta como no disponible.
6. **Camino con IA habilitada:** esta mejora cubre el resumen determinista con IA deshabilitada; el camino generativo con IA habilitada no fue modificado.
7. **Producción no actualizada:** el copiloto desplegado en producción (v4 conocido) no contiene esta mejora local.

---

## 8. Confirmaciones

- **IA permanece deshabilitada:** no se modificó `knowledge_config`, no se habilitó `ia_experiencia_habilitado`, no se tocó cron ni proveedores.
- **Producción no fue modificada:** no se consultó Supabase remoto, no se ejecutaron migraciones, despliegues, jobs ni cambios de datos.
- **Sin proveedores:** no se invocó ningún proveedor IA ni Edge Function.
- **Sin cambios prohibidos:** no se modificó `classifyWithAI()`, prioridades, SLA, categorías, estados, alertas, confidence, umbrales ni versiones de prompt/schema/sanitizer.
- **Sin Git remoto:** no se realizó stage, commit, push ni merge.

---

## 9. Estado final de Git

- Rama: `feature/komanda-intelligence-dashboard`.
- Archivos modificados en esta fase: `supabase/functions/_shared/customer-experience.ts`, `src/types/customerExperience.ts`, `src/components/intelligence-dashboard/IntelligenceCopilot.tsx`, `tests/intelligenceCopilot.test.ts`.
- Archivo nuevo: `docs/intelligence-dashboard/phase-4-16-readiness-gap-closure.md`.
- Se conservan los cambios locales preexistentes de fases anteriores, sin stage.
- `git diff --check`: sin errores.
- Sin operaciones remotas ni cambios en `deno.lock`.

**Fin del informe. Fase 4.16 detenida. No se inició Fase 4.17.**
