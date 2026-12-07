# Validación del modelo OpenRouter para el AI Playground

Fecha: 2026-10-29 · Método: llamadas reales a la API con la clave del proyecto
(la clave nunca salió del backend; las pruebas corrieron en una Edge Function
temporal protegida por rol owner, ya eliminada).

## Objetivo

Elegir un modelo que cumpla tres requisitos del AI Playground:

1. **Tool-calling**: debe invocar herramientas con argumentos JSON válidos.
2. **Disciplina**: no debe invocar herramientas cuando la pregunta no lo requiere.
3. **Disponibilidad y coste**: tasa de error baja y tier gratuito.

## Resultados

### Ronda 1 — catálogo y tool-calling

| Modelo                                 | Tool-calling | Args JSON                    | Latencia   | Observaciones                          |
| -------------------------------------- | ------------ | ---------------------------- | ---------- | -------------------------------------- |
| poolside/laguna-xs-2.1:free            | ✅           | ✅                           | 186–401 ms |                                        |
| cohere/north-mini-code:free            | ✅           | ✅                           | 192–246 ms | Menor consumo de tokens de entrada     |
| nvidia/nemotron-3-ultra-550b-a55b:free | ✅           | ✅                           | 277 ms     | Latencia variable (5.6 s en una ronda) |
| recursive/flint-v1.0:free              | ✅           | ⚠️ parcial (omitió `estado`) | 292 ms     | Argumentos incompletos                 |
| typesafe/jev-router                    | ✅           | ✅                           | 557 ms     | Ruta meta, no modelo concreto          |
| openrouter/auto-beta                   | ✅           | ✅                           | 963 ms     | Ruta meta                              |
| openrouter/pareto-code                 | ✅           | ✅                           | 2 289 ms   | Ruta meta                              |
| openrouter/auto                        | ✅           | ✅                           | 2 608 ms   | Ruta meta                              |

### Ronda 2 — modelos gratuitos más recientes + prueba de disciplina

| Modelo                                             | Tool-calling                    | Disciplina | Veredicto   |
| -------------------------------------------------- | ------------------------------- | ---------- | ----------- |
| **nvidia/nemotron-3.5-super-vl:free** (ctx 1 M)    | ✅ args completos               | ✅         | **Elegido** |
| cohere/north-mini-code:free                        | ✅                              | ✅         | Fallback 1  |
| poolside/laguna-xs-2.1:free                        | ✅                              | —          | Fallback 2  |
| nvidia/nemotron-3-ultra-550b-a55b:free             | ✅                              | ✅         | Fallback 3  |
| poolside/laguna-s-2.1:free                         | ✅                              | —          | Alternativa |
| google/gemma-4-31b-it:free                         | ❌ 429 (rate limit upstream)    | —          | Descartado  |
| xingchen-agi/xing4.0-29b-a4b:free                  | ❌ 429                          | —          | Descartado  |
| thinkingmachines/inkling:free · inkling-small:free | ❌ 403 (solo agentic harnesses) | —          | Descartado  |

## Decisión

- **Modelo principal**: `nvidia/nemotron-3.5-super-vl:free`
- **Fallbacks**: `cohere/north-mini-code:free` → `poolside/laguna-xs-2.1:free`
- **Configuración**: `knowledge_config.playground_modelo_openrouter`
  (cambiable sin redesplegar la Edge Function; valor inicial insertado por la
  migración `20261029000010_fix_ticket_summary_agregados_y_modelo.sql`).

## Hallazgos colaterales

1. **`tencent/hy3:free`** —modelo configurado en `knowledge_config.modelo_openrouter`
   para el asistente `ai-chat`— **ya no declara soporte de tools** y desaparece
   del catálogo de modelos gratuitos con `supported_parameters = ["tools"]`.
   No afecta al Playground (usa su propia clave de configuración), pero conviene
   revisarlo si el asistente de base de conocimiento crece.
2. Los modelos `:free` pueden devolver **429 transitorios del proveedor
   upstream**. Por eso la Edge Function encadena modelo → fallback con espera
   breve, y solo reintenta errores reintentables (429/5xx).
3. La clave de `X-Title` de OpenRouter debe ser **ASCII**: un guion largo (—)
   provoca `Failed to construct 'Request': 'headers' ... is not a valid
   ByteString` en el runtime de Deno. Documentado en el código de la EF.

## Coste

Con el tier gratuito, el coste directo es **$0** por consulta. El control de
consumo se aplica en el backend (máximo de rondas de herramienta, `max_tokens`,
longitud de la pregunta y tiempo de espera por llamada). Cuando se opte por un
modelo de pago, el costo por respuesta debe estimarse con el pricing del
catálogo: los candidatos de pago testados rondan 0.1–0.6 USD por millón de
tokens de entrada.
