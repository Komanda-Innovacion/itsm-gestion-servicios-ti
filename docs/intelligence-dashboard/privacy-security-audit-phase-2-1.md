# Auditoría técnica de privacidad y sanitización — Fase 2.1

**Proyecto:** Komanda Intelligence Dashboard
**Commit auditado:** `c7ae3b4` (`feat(inteligencia): sanitizar contenido IA con política fail-closed`)
**Rama auditada:** `feature/komanda-intelligence-dashboard`
**Fecha:** 2026-12-29
**Carácter:** auditoría independiente, exclusivamente local y de solo lectura. No se modificó código, migraciones, configuraciones, secretos ni rama IMAP; no se crearon commits, no se hizo push/merge/PR y no se ejecutaron operaciones remotas ni llamadas reales a proveedores IA.

---

## 1. Resumen ejecutivo

La capa implementada en `c7ae3b4` **sí protege los dos flujos propios de inteligencia** (`process-customer-interaction` e `intelligence-copilot`) antes de construir el payload del proveedor:

- El contenido de cliente/agente se sanitiza antes de armar los mensajes de análisis; si el sanitizador devuelve error, el trabajo se excluye y no se llama al proveedor.
- El copiloto sanitiza la pregunta y el contexto agregado antes de llamar al proveedor; un fallo devuelve 422 sin llamada.
- En pruebas locales con `fetch` simulado, los flujos de cliente, agente y copiloto no enviaron los datos sintéticos sembrados; los reintentos HTTP y el fallback de proveedor reutilizaron únicamente los mensajes sanitizados.
- No se encontró una ruta alternativa **dentro de esos dos flujos** de inteligencia que envíe el texto original a OpenRouter, OpenAI o Anthropic.

Sin embargo, la auditoría **no puede dar un dictamen favorable al objetivo global de “ningún mensaje con datos personales llega sin sanitizar a un proveedor”**:

1. **Hallazgo crítico (P21-01):** existen rutas de IA fuera del módulo de inteligencia que envían texto original a proveedores sin pasar por `sanitizarTextoParaIA`: `ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket` y `receive-ticket-email` (estas dos últimas llaman directamente a OpenRouter). El adaptador compartido `ai-proveedores.ts` tampoco impone sanitización: confía en que cada llamador la haya aplicado.
2. **Hallazgo alto (P21-02):** la capa determinista tiene falsos negativos significativos y el “fail-closed” solo se activa ante errores mecánicos o residuos que sus propias reglas reconocen. Nombres poco comunes, apodos sin saludo, direcciones sin palabra clave, teléfonos locales de 7–8 dígitos, correos ofuscados con `(arroba)`/`at`/`@` de ancho completo/espacio de ancho cero y RFC con guiones pasan como `ok: true` y llegan al proveedor.
3. **Hallazgo medio (P21-03):** `SANITIZER_VERSION` se declara pero no se usa ni persiste; no hay invalidación/reprocesamiento automático cuando cambie el sanitizador. `registrar_customer_interaction` reutiliza análisis existentes por `content_hash` sin considerar versión de sanitizador o `prompt_version`, y el backfill omite interacciones ya existentes.
4. **Hallazgos medios adicionales:** `sanitizarEstructuraParaIA` no sanitiza claves de objetos y no valida tipos JSON; existe persistencia local de texto original fuera del perímetro de inteligencia y telemetría/errores heredados sin sanitizar en varias rutas.

**Protección comprobada localmente:** los flujos de análisis de cliente, agente y copiloto aplican sanitización antes del proveedor y fallan cerrado ante errores de entrada/estructura/residuo reconocido; la separación cliente/agente está respaldada por prompt, validación y restricciones SQL.

**Protección parcial:** la sanitización es heurística y deja pasar datos personales no reconocidos; no es anonimización completa.

**No verificado localmente:** JWT/RLS reales, `verify_jwt` desplegado, `pg_cron`/`pg_net`, proveedor real y estado de producción/staging. No se ejecutaron operaciones remotas.

**Dictamen final:** **NO APTO** para el objetivo global declarado, por el hallazgo crítico de rutas alternativas sin sanitización y los hallazgos altos de cobertura y trazabilidad. El perímetro estricto de los dos flujos de inteligencia tiene protección parcial verificada, pero no es suficiente para autorizar producción.

---

## 2. Estado de la rama y commit auditado

| Comprobación | Resultado |
| --- | --- |
| Rama actual | `feature/komanda-intelligence-dashboard` |
| HEAD | `c7ae3b4fee975aa829ae00787486892e6645be62` |
| Commit `c7ae3b4` presente | Sí, `git cat-file -t c7ae3b4` = `commit` |
| Estado del repositorio al iniciar | Limpio (`git status --short` sin cambios) |
| Relación con `origin` | Rama local 2 commits adelante; no se hizo push en esta fase |
| Cambios locales posteriores al commit | Ninguno al iniciar la auditoría |
| Rama/worktree IMAP | `feat/imap-recepcion-produccion` en `d255abf`; worktree asociado conserva sus cambios locales propios; esta auditoría no lo modificó |
| Archivos nuevos de esta fase | Solo este informe (`docs/intelligence-dashboard/privacy-security-audit-phase-2-1.md`) |

No se ejecutaron `supabase db reset`, `db push`, despliegues, cambios de secretos/Vault ni conexiones remotas. Las pruebas se ejecutaron localmente con Vitest y Deno en contenedor con el repositorio montado en solo lectura.

---

## 3. Archivos inspeccionados

### Código de inteligencia

- `supabase/functions/_shared/sanitizacion-ia.ts`
- `supabase/functions/_shared/customer-experience.ts`
- `supabase/functions/process-customer-interaction/index.ts`
- `supabase/functions/intelligence-copilot/index.ts`
- `supabase/functions/_shared/ai-proveedores.ts`
- `supabase/functions/_shared/telemetria.ts`
- `supabase/migrations/20261229180000_customer_experience_intelligence.sql`

### Rutas alternativas de IA / módulos relacionados

- `supabase/functions/ai-chat/index.ts`
- `supabase/functions/ai-portal-chat/index.ts`
- `supabase/functions/ai-playground-chat/index.ts`
- `supabase/functions/eos-ai/index.ts`
- `supabase/functions/classify-ticket/index.ts`
- `supabase/functions/receive-ticket-email/index.ts`
- `supabase/functions/ai-provider-test/index.ts` (revisión de alcance; prueba estática “OK”)
- `supabase/config.toml` (declaraciones `verify_jwt` y funciones expuestas)

### Pruebas y documentación existentes

- `tests/sanitizacionIA.test.ts`
- `tests/customerExperience.test.ts`
- `supabase/functions/_shared/ai-proveedores.test.ts`
- `tests/portal.test.ts`
- `tests/jwtRole.test.ts`
- `docs/intelligence-dashboard/privacy-pseudonymization-proposal.md`
- `docs/intelligence-dashboard/security-and-privacy.md`
- `docs/intelligence-dashboard/testing.md`
- `docs/intelligence-dashboard/pre-deployment-security-audit.md`

No se modificó ninguno de estos archivos.

---

## 4. Recorrido de los datos

### 4.1 Análisis de experiencia (proceso asíncrono)

```text
tickets.description / ticket_comments.comment (texto original en tablas fuente)
        │  triggers SQL leen el texto para clasificar autor y calcular hash/longitud
        ▼
customer_interactions  ── solo metadatos + hash + content_length (sin copia del texto)
        │
        ▼
customer_interaction_jobs (outbox/cola durable, sin contenido)
        │  claim atómico; reintentos con backoff; lock 15 min
        ▼
process-customer-interaction (service_role)
  1. lee texto fuente desde tickets/ticket_comments con service_role
  2. prepararAnalisisComunicacion()
       ├─ sanitizarTextoParaIA(contenido, max 12000)
       ├─ sanitizarTextoParaIA(categoría, max 80)
       └─ si falla: ErrorExclusionPrivacidad (terminal, sin provider)
  3. construye system/user prompt con SOLO versión sanitizada + rol/canal/estado/categoría
  4. analizarConFallback() → intentarConProveedor() → llamadaChatIA()
       ├─ OpenAI/OpenRouter: chat/completions
       └─ Anthropic: messages (system separado)
       └─ reintento HTTP sobre el MISMO cuerpo; fallback con los MISMOS mensajes
  5. extrae JSON + Zod + validarAnalisisComunicacion() contra contenido sanitizado
  6. sanitizarAnalisisDerivado() sobre intent/topics/evidence/recommendation
  7. completar_customer_interaction_job() persiste análisis + alertas + evento
```

Puntos de entrada cubiertos por este camino:

- Comentarios públicos de cliente/agente (incluidas respuestas por correo con `user_id` null y remitente verificado).
- Descripciones iniciales de tickets (incluido correo entrante).
- Reprocesamiento/backfill (`encolar_interacciones_historicas`): vuelve a leer la fuente y cada trabajo pasa por `prepararAnalisisComunicacion`.
- Reintentos: cada intento vuelve a llamar al procesador y a `prepararAnalisisComunicacion` desde la fuente; no hay caché de texto original.

### 4.2 Copiloto

```text
Pregunta del staff + RPCs deterministas (overview/trends/risk/alerts con JWT + RLS)
        │
        ▼
construirContextoCopilot()
  ├─ elimina overview.filters
  ├─ arma únicamente métricas agregadas, folios, motivos de riesgo y alertas compactas
  ├─ sanitiza motivos de riesgo
  └─ sanitizarEstructuraParaIA(contexto, 2000)  [fail-closed]
construirMensajeUsuarioCopiloto(pregunta, contexto)
  ├─ sanitizarTextoParaIA(pregunta, 2000)
  └─ sanitizarEstructuraParaIA(contexto, 2000)
        │  si falla: HTTP 422, sin llamada al proveedor, sin log de la pregunta
        ▼
llamadaChatIA(cfg experiencia, mensajes sanitizados)
        │
        ▼
Respuesta al staff + evidencia de UI armada en backend (no enviada al modelo)
```

### 4.3 Rutas alternativas detectadas (fuera del perímetro de los dos flujos anteriores)

```text
ai-chat ───────────► llamadaChatIAStreaming (OpenAI/Anthropic/OpenRouter)
   contexto: fragmentos de conocimiento + tickets (título, descripción, comentarios)
   + pregunta del usuario SIN sanitizador de Fase 2
ai-portal-chat ────► llamadaChatIA (asistente)
   contexto: chunks de conocimiento + últimos 12 turnos + pregunta del portal SIN sanitizador
ai-playground-chat ─► llamadaChatIA (owner)
   pregunta del owner SIN sanitizador; herramientas pueden devolver datos operativos
eos-ai ────────────► llamadaChatIA (asistente)
   contexto de minutas/reuniones SIN sanitizador
classify-ticket ───► fetch directo a OpenRouter
   prompt recibido del cliente de la función SIN sanitizador
receive-ticket-email ─► fetch directo a OpenRouter
   asunto + body del correo + ejemplos few-shot SIN sanitizador
```

El adaptador `_shared/ai-proveedores.ts` **no aplica sanitización** en `construirCuerpoChat`, `llamadaChatIA` ni `llamadaChatIAStreaming`; solo los llamadores del perímetro de inteligencia la aplican antes. Por tanto, cualquier llamador puede enviar texto original directamente.

---

## 5. Resultados de la auditoría de sanitización

### 5.1 Lo que sí funciona

- `sanitizarTextoParaIA` valida `typeof texto === "string"` y `maxChars` finito positivo; devuelve `{ ok: false, codigo: "entrada_invalida" }` sin contenido.
- Todo el procesamiento está dentro de `try/catch`; una excepción devuelve `{ ok: false, codigo: "error_interno_sanitizacion" }`.
- `tieneResiduoSensible` vuelve a comprobar correos, CURP/RFC, tokens, URLs sensibles, direcciones, teléfonos (≥10 dígitos), introducciones, saludos, honoríficos y pares capitalizados; si detecta un residuo que sus reglas conocen, devuelve `residuo_sensible_detectado`.
- El truncado se hace **después** de sanitizar; el sufijo `[contenido truncado]` no reintroduce texto original.
- Salida vacía después de limpieza devuelve `entrada_invalida`.
- `sanitizarEstructuraParaIA` recorre arrays/objetos, tiene límite de profundidad 12 y devuelve error en ciclo por profundidad.
- `process-customer-interaction` no llama al proveedor si `prepararAnalisisComunicacion` falla; convierte el fallo en exclusión terminal (`dead_letter` + `last_error = excluido_por_privacidad:<codigo>`).
- `intelligence-copilot` no llama al proveedor si falla la sanitización de contexto o pregunta (422).
- `validarAnalisisComunicacion` vuelve a sanitizar los campos derivados antes de que se persistan; si falla, rechaza la salida.
- `ai-proveedores.ts` sanitiza los detalles de error HTTP/red antes de devolverlos como `motivo`; no registra payloads ni claves.

### 5.2 Brechas y debilidades observadas

Se ejecutaron pruebas sintéticas locales con `deno eval` (sin archivos nuevos y sin llamadas reales). Resultados relevantes del sanitizador:

| Entrada sintética | Salida observada | Evaluación |
| --- | --- | --- |
| `Brayan reportó la falla` | sin cambios | nombre poco común no detectado |
| `brayan reportó la falla` | sin cambios | nombre en minúsculas no detectado |
| `Vivo en Reforma 123, Centro` | sin cambios | dirección sin palabra clave de vía no detectada |
| `Teléfono 12345678` | sin cambios | teléfono local de 8 dígitos sin separadores no detectado |
| `Teléfono 1234567` | sin cambios | teléfono local de 7 dígitos no detectado |
| `Mi correo es juan (arroba) cliente (punto) mx` | `Mi correo es [NOMBRE] (arroba) cliente (punto) mx` | correo ofuscado parcialmente sin enmascarar |
| `Mi correo es juan [arroba] cliente [punto] mx` | `Mi correo es [NOMBRE] [arroba] cliente [punto] mx` | variante ofuscada no detectada |
| `Mi correo es juan at cliente dot com` | `Mi correo es [NOMBRE] at cliente dot com` | variante en inglés no detectada |
| `Mi correo es juan(at)cliente.mx` | `Mi correo es [NOMBRE](at)cliente.mx` | `(at)` sin espacio no detectado |
| `Mi correo es juan＠cliente.mx` | `Mi correo es [NOMBRE]＠cliente.mx` | `@` de ancho completo no detectado |
| `Mi correo es juan\u200B@cliente.mx` | `Mi correo es [NOMBRE]\u200B@cliente.mx` | espacio de ancho cero evade el patrón |
| `RFC GODE-561231-GR8` | sin cambios | RFC con guiones no detectado |
| `Atendido por J. Pérez` | `Atendido por J. [NOMBRE]` | inicial del nombre no detectada |
| `https://app.ejemplo.mx/invite?code=abc123` | sin cambios | URL con código corto de invitación conservada |
| `{"nombre":"Juan Pérez", ...}` | valores sanitizados | correcto en valores |
| `{"Juan Pérez":"dato técnico"}` sanitizado como estructura | clave `Juan Pérez` conservada | claves de objeto no se sanitizan |
| `J. Pérez\nAcme Corp\n+52 55 1234 5678` (sin cierre de firma) | `J. [NOMBRE]\n...` | inicial y organigrama parcialmente expuestos |

Además, `sanitizarTextoParaIA` procesa la cadena completa antes de truncarla; un texto excesivamente largo puede consumir CPU en las expresiones regulares antes de ser recortado (riesgo de disponibilidad, no de fuga).

### 5.3 Evaluación del fail-closed

El fail-closed **funciona para los errores que la propia función puede detectar**:

- tipo de entrada inválido / `maxChars` inválido → `ok:false`;
- excepción interna → `ok:false`;
- residuo que coincide con sus reglas → `ok:false`;
- estructura demasiado profunda o cíclica → `ok:false`.

Pero **no es un fail-closed semántico frente a datos personales desconocidos**: si una heurística no reconoce el nombre, la dirección, el teléfono o el correo ofuscado, la función devuelve `ok: true` y el llamador considera válido el envío. Es decir, el sistema falla cerrado ante fallos del motor, pero **falla abierto ante falsos negativos del detector**. Esto es coherente con que no sea un mecanismo de anonimización completa, pero contradice cualquier lectura literal de “ningún mensaje con datos personales detectables llega al proveedor” si se considera que el conjunto de datos personales no se limita a los patrones implementados.

### 5.4 Orden de reglas

El orden (HTML → firmas → URLs → credenciales → correos → identificadores → teléfonos → direcciones → nombres → colapso de espacios → residuo → truncado) es razonable para los casos cubiertos. No obstante:

- Al ejecutarse `sanitizarFirmas` antes de credenciales, un bloque de firma con un formato no reconocido no se elimina como bloque y depende de las reglas posteriores; si contiene un nombre no reconocido, se filtra.
- El strip de HTML convierte etiquetas en espacios; variantes como `juan<span>@</span>cliente.mx` pueden romper el patrón de correo; no hay decodificación de entidades HTML ni normalización Unicode de caracteres invisibles.
- `RE_NOMBRE_GENERAL` excluye bloques con cualquier palabra de la lista de términos técnicos; esto reduce falsos positivos, pero permite que nombres combinados con una palabra común queden sin enmascarar.
- `RE_EMAIL_OFUSCADO` no cubre `(arroba)`/`(punto)`, `[arroba]`/`[punto]`, `at`/`dot`, `(at)` sin espacios, `@` de ancho completo ni caracteres invisibles.

---

## 6. Resultados de la auditoría de proveedores

### OpenAI, Anthropic y OpenRouter dentro de inteligencia

- `process-customer-interaction` entrega a `llamadaChatIA` únicamente `preparado.mensajes`; `construirCuerpoChat` traduce los mismos mensajes para Anthropic (`system` separado) o deja el formato OpenAI/OpenRouter. El contenido sanitizado es el único texto de mensaje.
- `analizarConFallback` usa el mismo arreglo `mensajes` para proveedor principal y fallback. Un fallo del primero no reconstruye ni reintroduce texto original.
- `llamadaChatIA` construye el cuerpo una vez y lo reutiliza en el reintento HTTP 429/5xx; no existe una rama que reemplace el cuerpo por el original.
- Prueba local con `fetch` simulado (Deno): dos llamadas a proveedores distintas (OpenAI y Anthropic) con un mensaje sanitizado de cliente; se registraron 3 cuerpos HTTP (un reintento 500 + dos proveedores), todos con marcadores y **sin** `Juan Pérez`, correo, teléfono ni dirección sintéticos (`piiInBodies:false`).
- Los errores HTTP/red se pasan por `detalleErrorProveedorSeguro`; no se registran payloads ni claves.
- `intelligence-copilot` también usa `llamadaChatIA` con mensajes ya sanitizados.

### Brecha estructural del adaptador

`construirCuerpoChat`, `llamadaChatIA` y `llamadaChatIAStreaming` son exportados y aceptan `mensajes` arbitrarios. **No existe una compuerta central que exija texto sanitizado ni una comprobación de residuo en el adaptador.** Los flujos de inteligencia cumplen por disciplina del llamador; las rutas listadas en P21-01 no cumplen.

### Rutas alternativas verificadas por inspección estática

| Función | Evidencia técnica | Contenido enviado |
| --- | --- | --- |
| `ai-chat/index.ts` (`manejarAiChat`) | líneas 164–185 construyen contexto con fragmentos y tickets (`t.titulo`, `t.descripcion`, `t.comentarios`); líneas 245–249 envían `contexto + Pregunta del usuario: ${question}` por `llamadaChatIAStreaming` | conocimiento, título/descripción/comentarios de tickets y pregunta crudos |
| `ai-portal-chat/index.ts` (`serve`/`chatCompletion`) | líneas 275–277 concatenan contexto, últimos 12 turnos y `question`; líneas 304–307 lo envían por `chatCompletion` → `llamadaChatIA` | pregunta del portal, historial y chunks de conocimiento crudos |
| `ai-playground-chat/index.ts` (`serve`) | líneas 230–247 construyen `messages` con `pregunta` y llaman `llamadaChatIA` | pregunta del owner cruda; resultados de herramientas de solo lectura podrían incluir datos operativos |
| `eos-ai/index.ts` | `cargarContextoL10` lee minuta/asistentes/acciones/issues y `ejecutarModelo` llama `llamadaChatIA` | contenido de minutas/reuniones sin sanitizador de Fase 2 |
| `classify-ticket/index.ts` (`manejarClasificacion`) | líneas 40–60 envían `prompt` recibido del cuerpo directamente a `OPENROUTER_API_URL` | prompt crudo (ticket/clasificación) |
| `receive-ticket-email/index.ts` (`classifyWithAI`) | líneas 306–339 construyen `Título del ticket: ${subject}` y `Descripción: ${body...}` y lo envían a OpenRouter | asunto y cuerpo de correo crudos (primeros 1000 chars) |

Ninguna de estas rutas fue llamada realmente a un proveedor durante esta auditoría; la evidencia es de código y de los contratos públicos. Todas usan credenciales de proveedor configuradas en el proyecto y están expuestas según `supabase/config.toml` (varias con `verify_jwt = false`, lo que además amplía la superficie de invocación).

---

## 7. Resultados de la auditoría del copiloto

| Verificación | Resultado |
| --- | --- |
| Pregunta sanitizada antes de prompt | **Sí**: `construirMensajeUsuarioCopiloto` llama `sanitizarTextoParaIA(pregunta, max 2000)` y no continúa si `!ok` |
| Contexto sanitizado recursivamente | **Sí** para valores: `construirContextoCopilot` usa `sanitizarEstructuraParaIA(contexto, 2000)` y luego `construirMensajeUsuarioCopiloto` vuelve a sanitizar el contexto |
| Se eliminan nombres, títulos, correos, teléfonos, direcciones e identificadores | **Parcial**: no se incluyen deliberadamente nombres, títulos, UUIDs, evidencia ni texto libre; los pocos textos derivados (`risk_reasons`, folios y notas) pasan por el sanitizador, que tiene los falsos negativos de P21-02 |
| Métricas deterministas | **Sí**: overview/trends/risk/alerts vienen de RPCs SQL; `construirContextoCopilot` no inventa métricas |
| Contexto no incorpora texto original de tickets | **Sí en el constructor**: solo toma `ticket_number`, estado, riesgo, motivos, clasificaciones y `alertas` compactas; `last_evidence`, `last_recommendation`, títulos, nombres y IDs se excluyen del contexto enviado |
| Errores no revelan contenido sensible | **Parcial**: errores del copiloto se registran con `sanitizarErrorParaRegistro`; si un error no controlado escapa a `conTelemetriaEdge`, el wrapper común registra `error.message` sin sanitizar (P21-06) |
| Fallo de sanitización impide llamada al proveedor | **Sí**: el `try/catch` de contexto y el chequeo `mensajeUsuario.ok` devuelven 422 antes de `llamadaChatIA` |
| Ruta alternativa para construir contexto sin sanitización | **No dentro de `intelligence-copilot`**: el único punto que arma el payload usa `mensajeUsuario.contenido`; no se encontró una segunda llamada a `llamadaChatIA` en ese archivo |
| Evidencia de UI | Se construye en backend con datos autorizados por RLS (IDs, folio, `risk_reasons`, título de alerta) y no se envía al modelo; `risk_reasons` y títulos no contienen texto libre de cliente |

Debilidad de estructura: `construirMensajeUsuarioCopiloto` está fuera de un `try/catch` en el manejador; aunque sus entradas actuales son JSON simples, una excepción no controlada de `sanitizarEstructuraParaIA` o de `JSON.stringify` (por ejemplo, un valor no serializable si el contrato cambia) llegaría a `conTelemetriaEdge` y se registraría sin pasar por `sanitizarErrorParaRegistro` (ver P21-04/P21-06).

---

## 8. Resultados de persistencia y logs

### Tablas de inteligencia

| Tabla/campo | ¿Contiene texto original? | Observación |
| --- | --- | --- |
| `customer_interactions` | No | Solo `content_hash`, `content_length`, referencia fuente, rol, `last_error`; no copia cuerpo |
| `customer_interaction_jobs` | No | `content_hash`, estados, `last_error`; no cuerpo |
| `customer_sentiment_analyses` | No copia el fuente completo; **parcialmente sí derivados** | `evidence`, `topics`, `intent`, `recommendation` provienen del modelo y se re-sanitizan; con falsos negativos de P21-02 pueden conservar fragmentos con PII no detectada. `content_hash` es hash SHA-256 del texto normalizado |
| `customer_experience_alerts` | Derivado | `title`/`description` son textos estáticos de reglas; `evidence`/`recommendation` se copian del análisis sanitizado (con posible PII residual no detectada); `dedupe_key` contiene UUID de interacción |
| `customer_experience_alert_events` | No | Solo estados, actor/assignment UUID y metadatos de severidad/tipo |
| `last_error` (interacciones/jobs) | No en el flujo de inteligencia | `process-customer-interaction` sanea excepciones y usa códigos de exclusión; `fallar_customer_interaction_job` solo trunca a 500, confiando en el llamador `service_role` |

### Tablas fuente y persistencia local fuera de la capa de IA

- `tickets.description` y `ticket_comments.comment` conservan el texto original por diseño del ITSM; no es una copia nueva de inteligencia, pero sigue siendo dato personal local con acceso por RLS. La sanitización del payload no protege estas tablas.
- `ai-portal-chat` persiste `portal_chat_messages.contenido` con la pregunta original del colaborador y la respuesta (líneas 288–290 y 327–338); `ai-chat` persiste `knowledge_queries.pregunta/respuesta` (líneas ~205–220) sin sanitizar. Son rutas fuera de inteligencia, pero relevantes para la persistencia local de PII.
- `receive-ticket-email` guarda en logs `errorText` de OpenRouter (línea 344) y `classify-ticket` también (línea 67), sin sanitizar; `ai-chat` registra `lastErrorText` del proveedor (líneas 280–285) sin sanitizar. Si el proveedor devuelve un eco del prompt o un error con contenido, podría quedar en logs.
- No se crearon tablas de auditoría nuevas en Fase 2 ni se almacenan tablas de correspondencia de marcadores.

### Colas, reintentos y logs de inteligencia

- Reintentos de proveedor: `process-customer-interaction` vuelve a ejecutar `procesarTrabajo`, lee la fuente de nuevo y pasa por `prepararAnalisisComunicacion`; no hay texto original cacheado en la cola.
- Los fallos de sanitización quedan terminales (`dead_letter`) y no reintentan; los fallos de proveedor mantienen reintentos/backoff y `dead_letter` tras `max_attempts`.
- Logs del procesador: `console.warn` de exclusión solo incluye `job_id` y código; `console.error` de fallo usa `sanitizarErrorParaRegistro`; no se encontró impresión de contenido ni payload.
- Logs del copiloto: errores de overview/alertas/proveedor/contexto usan `sanitizarErrorParaRegistro`; advertencias de privacidad solo usan código. No se registra la pregunta original.
- **Excepción:** `conTelemetriaEdge` registra `error.message` crudo si una excepción no controlada escapa de la función (P21-06). En el flujo normal de inteligencia las excepciones relevantes están capturadas, pero la protección no es total ante errores inesperados.
- No se encontró persistencia de payloads completos ni de claves de proveedor en tablas de inteligencia.

---

## 9. Evaluación de falsos positivos y negativos

### Falsos negativos medidos en la implementación y en sondas adicionales

| Caso | Por qué no se detecta | Riesgo | Mitigación posible | ¿Requiere NER? | ¿Heurística local? | Impacto en falsos positivos |
| --- | --- | --- | --- | --- | --- | --- |
| `Juanito` | El diccionario contiene `juan` pero no el diminutivo; en texto sin saludo no hay par capitalizado disponible | Nombre de pila identificable en proveedor | Lista de diminutivos/apodos o detector de nombres con contexto | Ayuda NER; puede mitigarse con diccionario | Sí, léxico de apodos + reglas de contexto | Bajo si se limita a apodos conocidos; alto si se enmascaran todos los diminutivos |
| `Brayan` (`Brayan reportó...`) | Nombre poco común ausente del diccionario y sin honorífico/saludo/presentación; no forma par capitalizado | Nombre propio al proveedor | NER de nombres o diccionario ampliado; aceptar riesgo residual | **Sí**, NER recomendable para cobertura general | Parcial: ampliar diccionario no escala | Ampliar diccionario puede aumentar FP con marcas/palabras extranjeras |
| `brayan` (`brayan reportó...`) | Igual que el anterior, además en minúsculas y sin contexto explícito; las reglas exigen mayúscula o diccionario | Nombre propio al proveedor | NER + normalización de contexto; fallar cerrado ante tokens tras verbos de identificación | **Sí** para cobertura robusta | Solo si se amplía léxico o se acepta sobreenmascarar | Alto si se enmascaran minúsculas comunes |
| `Reforma 123, Centro` | No hay palabra clave de vía (`Calle`, `Av.`, `Col.`, `C.P.`); el patrón exige vía + número o colonia/CP | Dirección parcial al proveedor | Patrones de número + colonia/ciudad, NER de direcciones o política de exclusión | **Sí** para direcciones sin formato | Parcial: detectar `número + colonia/CP` con reglas más amplias | Medio: puede confundir números de versión/folios con direcciones |
| `Teléfono 12345678` / `1234567` | `sanitizarTelefonos` exige ≥10 dígitos o ≥8 con separador; no usa la palabra contextual `Teléfono` | Teléfono local al proveedor | Regla contextual: `teléfono|tel|cel|llamar|contacto` + 7–9 dígitos; o enmascarar 7–9 dígitos con contexto | No necesariamente | **Sí** | Medio: años/folios de 7–9 dígitos sin contexto podrían marcarse; limitar a contexto telefónico |
| Correos ofuscados `(arroba)`/`(punto)`, `[arroba]`, `at/dot`, `(at)` sin espacio, `＠` ancho completo, espacio de ancho cero | Regex solo reconoce `[at]`, `(at)` con espacio y palabras `arroba`/`punto` en formas concretas; no normaliza Unicode ni variantes | Correo reconstruible/parcial al proveedor | Normalizar Unicode y espacios invisibles; ampliar patrones de ofuscación comunes; detectar combinaciones local+dominio | No necesariamente | **Sí** | Bajo/medio: patrones más amplios pueden capturar texto técnico con “at”/“dot”, requieren contexto |
| `RFC GODE-561231-GR8` | Regex RFC espera 3–4 letras + 6 dígitos + 3 alfanuméricos sin guiones | RFC parcial/identificador al proveedor | Permitir guiones/espacios internos y validar normalizado | No | **Sí** | Bajo |
| `J. Pérez` / firma sin cierre | Inicial con punto no coincide con palabra capitalizada; firma no se reconoce si no hay cierre/delimitador ni bloque con rol | Inicial + apellido; firma parcial | Detectar iniciales con punto y bloques de firma por líneas cortas/contacto | Parcial | **Sí** | Medio: iniciales pueden ser siglas técnicas |
| URL con código corto (`?code=abc123`) | Lista de parámetros sensibles no incluye `code` y el valor corto no supera el umbral de 16; no hay patrón para “invite/reset” salvo en ruta | Token de invitación/restablecimiento al proveedor | Ampliar parámetros sensibles (`code`, `invite`, `verification`, etc.) y considerar rutas de reset/invite sin importar longitud | No | **Sí** | Bajo/medio: puede ocultar URLs técnicas legítimas |
| Firma sin cierre (`J. Pérez\nAcme Corp\n...`) | No hay línea de cierre ni delimitador; solo se eliminan datos que las reglas individuales reconocen | Nombre/organización parcial | Detección de bloque de firma por estructura de líneas y contacto | Parcial | **Sí**, con reglas de bloque | Medio: puede retirar texto legítimo si se amplía demasiado |

### Falsos positivos conocidos y observados

- **Términos técnicos/marcas:** la lista de exclusión cubre `Windows Server`, `SQL Server`, `Active Directory`, `Microsoft Teams`, `Office 365`, `Google Chrome`, `Mesa de Ayuda`, etc.; en el corpus sintético de 20 mensajes benignos se midió 0/20 falsos positivos, pero términos capitalizados fuera de la lista pueden marcarse como `[NOMBRE]`.
- **Identificadores técnicos:** `ID: ABC12345`, `cuenta: 1234567890`, `C.P. 06600` o `Calle 8` pueden marcarse aunque sean referencias técnicas; se acepta por seguridad.
- **Firmas:** la heurística puede retirar un cierre de cortesía y el bloque siguiente si se parece a una firma; con un mensaje real de cierre seguido de una frase de firma no identificada puede perder contexto (bajo impacto de privacidad, impacto de utilidad).
- **Datos con caracteres especiales:** el texto con NUL u otros controles se conserva; no es PII por sí mismo, pero puede afectar logs/consumo.
- **Evaluación de corpus:** la cifra del commit (75/79 elementos, 55/59 casos, 94.9%/93.2% en un corpus sintético de 79 elementos; 0/20 FP) **no incluye** los casos adicionales de esta auditoría (ofuscaciones `(arroba)`, `at/dot`, RFC con guiones, teléfono local, URL con `code`, claves JSON); por tanto no debe presentarse como cobertura general.

---

## 10. Hallazgos clasificados por severidad

### P21-01 — CRÍTICO — Rutas alternativas de IA envían texto original a proveedores sin sanitización

- **Severidad:** CRÍTICO (fuera del perímetro de los dos flujos de inteligencia, pero dentro del objetivo global de proveedores IA).
- **Archivo/función:**
  - `supabase/functions/ai-chat/index.ts` → `manejarAiChat` (líneas ~164–185, 245–249 y llamada a `llamadaChatIAStreaming`).
  - `supabase/functions/ai-portal-chat/index.ts` → handler/`chatCompletion` (líneas ~275–307 y ~74–82).
  - `supabase/functions/ai-playground-chat/index.ts` → handler (líneas ~230–247).
  - `supabase/functions/eos-ai/index.ts` → `cargarContextoL10`/`manejarEosIa`/`ejecutarModelo`.
  - `supabase/functions/classify-ticket/index.ts` → `manejarClasificacion` (líneas ~39–63).
  - `supabase/functions/receive-ticket-email/index.ts` → `classifyWithAI` (líneas ~306–340).
  - `supabase/functions/_shared/ai-proveedores.ts` → `construirCuerpoChat` / `llamadaChatIA` / `llamadaChatIAStreaming`.
- **Descripción:** existen llamadores de OpenRouter, OpenAI y Anthropic que envían mensajes construidos con contenido original (preguntas de usuarios/portal, título/descripción/comentarios de tickets, asunto/cuerpo de correos, minutas) sin invocar la capa `sanitizacion-ia.ts`. El adaptador común no impone sanitización ni rechaza mensajes sin marcar.
- **Evidencia técnica:** `ai-chat` concatena `t.titulo`, `t.descripcion`, `t.comentarios` y `question` en `mensajeUsuario` y llama a `llamadaChatIAStreaming`; `ai-portal-chat` concatena `history` y `question` y llama a `chatCompletion`→`llamadaChatIA`; `classify-ticket` hace `fetch` a OpenRouter con `messages:[{role:"user", content: prompt}]`; `receive-ticket-email` incluye `${subject}` y `${body.substring(0,1000)}` en el prompt que envía a OpenRouter. No se llamó a proveedores reales; la evidencia es estática y contractual.
- **Escenario de riesgo:** un cliente escribe su nombre, correo o dirección en el Portal o en un correo; el flujo de asistente/clasificación de correo envía ese texto original al proveedor externo, fuera del perímetro auditado de Fase 2. También puede persistirse en `portal_chat_messages`/`knowledge_queries` (ver P21-05).
- **Recomendación:** aplicar `sanitizarTextoParaIA`/`sanitizarEstructuraParaIA` con fail-closed en todos los constructores de prompts de IA, o imponer una compuerta en el adaptador que exija mensajes ya sanitizados (con opt-in explícito y auditado para flujos que no puedan migrarse). Si estos flujos quedan deliberadamente fuera de alcance por requisito de compatibilidad, documentarlo como excepción formal y obtener aceptación de riesgo antes de producción; no presentarlos como cubiertos por `c7ae3b4`.
- **Prueba necesaria para cerrar:** pruebas de contrato con `fetch` simulado para cada ruta (portal, chat, playground, eos, classify-ticket, receive-ticket-email) que siembren PII sintética y asserten ausencia en el body HTTP; pruebas de regresión de clasificación/categorías/SLA; prueba de que `verify_jwt`/validación no permite invocaciones no autorizadas cuando aplique.

### P21-02 — ALTO — Cobertura insuficiente del sanitizador; falsos negativos llegan al proveedor como `ok:true`

- **Severidad:** ALTO.
- **Archivo/función:** `supabase/functions/_shared/sanitizacion-ia.ts` → `sanitizarTextoParaIA`, reglas `RE_*`, `tieneResiduoSensible`; `supabase/functions/_shared/customer-experience.ts` → `prepararAnalisisComunicacion`, `sanitizarAnalisisDerivado`.
- **Descripción:** la detección es determinista y basada en reglas/diccionario; los falsos negativos no activan el fail-closed. Varias categorías solicitadas (nombres desconocidos, direcciones sin palabra clave, teléfonos locales, correos ofuscados, RFC con guiones, iniciales, ciertas URLs) sobreviven y se envían al proveedor; también pueden persistirse en `evidence`/`recommendation` re-sanitizados con la misma debilidad.
- **Evidencia técnica:** salidas de `deno eval` listadas en la sección 5.2: `Brayan reportó la falla` y `brayan reportó la falla` permanecen; `Vivo en Reforma 123, Centro` permanece; `Teléfono 12345678` permanece; `Mi correo es juan (arroba) cliente (punto) mx` deja `(arroba) cliente (punto) mx`; `juan at cliente dot com`, `juan(at)cliente.mx`, `juan＠cliente.mx`, `juan\u200B@cliente.mx` dejan dominio/`@`; `RFC GODE-561231-GR8` permanece. La prueba existente del corpus solo reporta 75/79 y no incluye estas variantes.
- **Escenario de riesgo:** un cliente con nombre poco común o apodo, dirección informal o teléfono local envía un mensaje; `sanitizarTextoParaIA` devuelve `ok:true`; `process-customer-interaction` construye el prompt y `llamadaChatIA` envía el dato original a OpenAI/Anthropic/OpenRouter. El proveedor puede retenerlo según su política y la evidencia derivada puede guardar el fragmento.
- **Recomendación:** ampliar normalización Unicode/espacios invisibles y patrones de ofuscación; añadir reglas contextuales para teléfonos locales (palabras clave + 7–9 dígitos), iniciales y RFC con separadores; incorporar NER privado (o servicio autohospedado) para nombres desconocidos/direcciones sin formato; definir política fail-closed para entradas con contexto explícito de identidad no resoluble (por ejemplo `mi nombre es <token desconocido>`, `vivo en <texto sin vía>`); mantener el riesgo residual documentado y no afirmar anonimización completa.
- **Prueba necesaria para cerrar:** ampliar `tests/sanitizacionIA.test.ts` con casos de la tabla 9 y de la sección 5.2 incluyendo los cuerpos HTTP simulados; medir recall/precisión en corpus etiquetado; pruebas de que ningún caso etiquetado queda en el body del proveedor ni en campos derivados; prueba de comportamiento fail-closed para `mi nombre es` con token desconocido.

### P21-03 — MEDIO — Versionado e idempotencia no invalidan ni reprocesan análisis al cambiar sanitizador/prompt

- **Severidad:** MEDIO (requiere corrección antes de producción si se prevén cambios de reglas o análisis históricos).
- **Archivo/función:**
  - `supabase/functions/_shared/customer-experience.ts` → `SANITIZER_VERSION = "1.0"` (línea 27; no se importa en ningún otro archivo).
  - `supabase/functions/process-customer-interaction/index.ts` → payload guarda `prompt_version: PROMPT_VERSION` y `schema_version`, no `sanitizer_version`.
  - `supabase/migrations/20261229180000_customer_experience_intelligence.sql` → `registrar_customer_interaction` líneas 538–561; `encolar_interacciones_historicas` líneas 2144–2180; unicidad de análisis líneas 128–130.
- **Descripción:** la unicidad de `customer_sentiment_analyses` incluye `prompt_version` y `schema_version`, pero no una versión de sanitizador. El chequeo de reutilización en `registrar_customer_interaction` busca cualquier análisis por `interaction_id`/`content_hash` sin considerar versiones; el backfill omite interacciones ya existentes. `SANITIZER_VERSION` se declara pero no se persiste ni se compara. Un cambio futuro en las reglas de sanitización sin incrementar `prompt_version` reutiliza/sobrescribe el análisis con la misma clave; si se incrementa `prompt_version`, las interacciones existentes no se re-en colocan automáticamente y el backfill tampoco las reprocesa. Las interacciones en `dead_letter` por privacidad no se reintentan al mejorar el sanitizador.
- **Evidencia técnica:** revisión de líneas citadas; `grep` de `SANITIZER_VERSION` solo encuentra la declaración; la vista `v_customer_experience_interactions` selecciona el análisis más reciente por `analyzed_at`, por lo que análisis antiguos podrían seguir siendo vigentes si no se reprocesa.
- **Escenario de riesgo:** se corrige un falso negativo de nombres en `sanitizarTextoParaIA`; los tickets existentes continúan mostrando análisis generados con la versión anterior o no se vuelven a procesar; un mensaje antes excluido por privacidad queda en `dead_letter` sin reevaluación; no hay trazabilidad de qué versión de sanitizador generó cada análisis.
- **Recomendación:** persistir `sanitizer_version` (columna en análisis y, si aplica, en jobs), incluirla en la clave única y en la condición de reutilización; exponer una RPC administrativa explícita para invalidar/re-encolar interacciones cuando cambie la versión (manejando `pending`, `error`, `dead_letter` y `completed` de forma segura); versionar conjuntamente `PROMPT_VERSION` y `SANITIZER_VERSION` con regla de invalidación; documentar política de reprocesamiento y no reutilizar análisis de versión anterior.
- **Prueba necesaria para cerrar:** SQL local con una interacción/análisis de versión antigua y una nueva versión: verificar que no se reutiliza el análisis anterior, que se encola el nuevo trabajo y que el dead-letter de privacidad puede reprocesarse solo por acción explícita; prueba de idempotencia misma versión sin duplicados; prueba de que `prompt_version`/`sanitizer_version` quedan persistidos y visibles en timeline/auditoría.

### P21-04 — MEDIO — `sanitizarEstructuraParaIA` no cubre claves ni tipos no JSON y falla fuera de try/catch

- **Severidad:** MEDIO (defensa en profundidad/contrato; no explotable en el contexto actual de copiloto con claves fijas y JSON de PostgREST).
- **Archivo/función:** `supabase/functions/_shared/sanitizacion-ia.ts` → `sanitizarEstructuraParaIA` líneas 686–716; `supabase/functions/_shared/customer-experience.ts` → `construirContextoCopilot`/`construirMensajeUsuarioCopiloto`; `supabase/functions/intelligence-copilot/index.ts` líneas 264–272.
- **Descripción:** `sanitizarEstructuraParaIA` sanitiza solo valores `string`; las claves de objeto se copian tal cual. No valida que la estructura sea JSON (deja pasar `BigInt`, funciones, etc.) y no tiene `try/catch`; una excepción en `Object.entries`/getter o un `JSON.stringify` posterior con un valor no serializable puede escapar. `construirMensajeUsuarioCopiloto` se invoca fuera de `try/catch` en el copiloto; un error escapa a `conTelemetriaEdge` que registra el mensaje crudo.
- **Evidencia técnica:** sonda `sanitizarEstructuraParaIA({"Juan Pérez":"dato técnico"})` devolvió la clave `"Juan Pérez"` intacta; `sanitizarEstructuraParaIA(10n)` devolvió `ok:true` con BigInt (y un `JSON.stringify` posterior lanza `Do not know how to serialize a BigInt`); el ciclo devolvió `error_interno_sanitizacion` por profundidad, correctamente.
- **Escenario de riesgo:** si en el futuro un RPC/overview agrega un mapa dinámico con identificadores como claves, o si se reutiliza la función en otro flujo con datos no JSON, PII en claves llegaría al payload; un error no capturado podría registrar el mensaje de excepción sin sanitizar y romper la respuesta.
- **Recomendación:** sanitizar claves o rechazar claves no permitidas; rechazar tipos no serializables (`bigint`, `function`, `symbol`, `undefined` en arrays/objetos) con `ok:false`; envolver el recorrido en `try/catch`; envolver la construcción de mensajes del copiloto en `try/catch` para devolver 422/500 genérico sin log de contenido; añadir pruebas de claves PII, tipos no JSON, claves dinámicas y ciclos.
- **Prueba necesaria para cerrar:** pruebas unitarias de `sanitizarEstructuraParaIA` con claves sensibles, BigInt/function/ciclo/getter y de `construirMensajeUsuarioCopiloto` con estructura inválida; prueba de copiloto con `fetch` mock verificando que no se llama al proveedor y no se registra contenido.

### P21-05 — MEDIO — Persistencia local de texto original fuera de la capa de IA y PII residual en campos derivados

- **Severidad:** MEDIO (riesgo de privacidad/almacenamiento; no es fuga directa al proveedor por sí mismo, salvo por las rutas de P21-01/P21-02).
- **Archivo/función:**
  - `supabase/migrations/20261229180000_customer_experience_intelligence.sql` (`customer_sentiment_analyses.evidence`, `customer_experience_alerts.evidence/recommendation`; tablas fuente `tickets`/`ticket_comments` no copiadas a inteligencia).
  - `supabase/functions/ai-chat/index.ts` (persistencia de `knowledge_queries.pregunta/respuesta`).
  - `supabase/functions/ai-portal-chat/index.ts` líneas 288–290 y 327–338 (persistencia de `portal_chat_messages.contenido` con pregunta/respuesta originales).
- **Descripción:** las tablas fuente del ITSM y los historiales de chat conservan texto original localmente; la sanitización del payload de IA no protege esas copias. En inteligencia, `evidence`/`recommendation`/`topics` se guardan derivados del modelo sanitizado, pero los falsos negativos de P21-02 pueden dejar fragmentos de PII en ellos y en las alertas. No existe tabla de correspondencia de marcadores (correcto).
- **Evidencia técnica:** lectura de `ai-portal-chat` inserta `contenido: question` y respuestas; `ai-chat` inserta `pregunta`/`respuesta` en `knowledge_queries`; `tickets`/`ticket_comments` son origen de `customer_interactions`; `customer_sentiment_analyses` incluye `evidence`/`recommendation` y `customer_experience_alerts` los copia.
- **Escenario de riesgo:** acceso indebido o retención prolongada de tablas fuente/chats expone PII local; una evidencia derivada con un nombre no detectado queda almacenada y visible en UI/alertas aunque el payload de IA estuviera parcialmente protegido.
- **Recomendación:** definir y aplicar política de retención/RLS para tablas fuente y chats; evaluar si `knowledge_queries`/`portal_chat_messages` requieren seudonimización o no persistencia; usar la versión mejorada del sanitizador/NER en la salida antes de persistir evidencia; documentar qué texto original se conserva por diseño.
- **Prueba necesaria para cerrar:** pruebas de integración local con datos sintéticos que verifiquen qué campos de inteligencia reproducen PII y cuáles no; revisión de RLS/retensión de tablas fuente/chats; prueba de re-sanitización de salida con casos de falsos negativos.

### P21-06 — MEDIO/BAJO — Logs y telemetría con contenido potencialmente sensible fuera del camino controlado

- **Severidad:** MEDIO para rutas alternativas; BAJO para los dos flujos de inteligencia en su camino normal (donde las excepciones están capturadas).
- **Archivo/función:**
  - `supabase/functions/_shared/telemetria.ts` líneas 123–136: `console.error` de `error.message`/`String(error)` sin sanitizar en `conTelemetriaEdge`.
  - `supabase/functions/ai-chat/index.ts` líneas 280–285: registra `lastErrorText` del proveedor; líneas 302–304 incluye su prefijo en `Error`.
  - `supabase/functions/ai-portal-chat/index.ts` línea 355: `console.error("ai-portal-chat error:", e)` crudo.
  - `supabase/functions/classify-ticket/index.ts` línea 67 y `receive-ticket-email/index.ts` línea 344: registran `errorText` de OpenRouter sin sanitizar.
- **Descripción:** el wrapper de telemetría, usado por todas las Edge Functions, puede persistir en logs mensajes de excepción no saneados. Varias rutas alternativas registran el cuerpo de error del proveedor tal cual. En inteligencia los errores conocidos pasan por `sanitizarErrorParaRegistro`, pero una excepción no controlada (por ejemplo, futura modificación de estructura/JSON) llegaría al wrapper sin sanitizar.
- **Escenario de riesgo:** un proveedor devuelve un error que incluye parte del prompt o un identificador; el log de la función lo almacena; un error no controlado en el copiloto incluye datos técnicos o personales en `error.message`.
- **Recomendación:** centralizar el saneamiento de errores en `telemetria.ts` usando `sanitizarErrorParaRegistro` antes de cualquier `console.error`/persistencia; eliminar el registro de cuerpos de error de proveedor o sanitizarlos en todas las rutas; envolver los manejadores en `try/catch` con error genérico; añadir pruebas de captura de logs con PII sintética.
- **Prueba necesaria para cerrar:** test unitario del wrapper con error que contenga PII; tests de las rutas alternativas simulando error HTTP con PII y verificando logs capturados; revisión de `slow_requests`/logs de staging.

### P21-07 — BAJO — Cobertura de pruebas y documentación de alcance

- **Severidad:** BAJO.
- **Archivo/función:** `tests/sanitizacionIA.test.ts`, `tests/customerExperience.test.ts`, `docs/intelligence-dashboard/*.md`.
- **Descripción:** las pruebas existentes validan bien el camino de inteligencia, pero no incluyen las variantes que fallaron en esta auditoría (correos con `(arroba)`/`[arroba]`/`at/dot`/ancho completo/zero-width, RFC con guiones, teléfonos locales 7–8 dígitos, claves JSON, iniciales); tampoco existen pruebas de las rutas alternativas. La documentación declara los límites de anonimización, pero el resumen de “fail-closed” puede interpretarse como cobertura amplia cuando solo aplica a errores reconocidos.
- **Recomendación:** incorporar los casos de esta auditoría a la matriz de pruebas de sanitización; documentar explícitamente el inventario de rutas de proveedores cubiertas y no cubiertas; añadir una prueba de contrato que falle si un nuevo llamador de `llamadaChatIA`/`llamadaChatIAStreaming` no pasa por sanitización (o lista blanca auditada).
- **Prueba necesaria para cerrar:** suite ampliada con todos los casos de la tabla 9/5.2 y prueba estática/arquitectura que enumere los llamadores de proveedores y su control de sanitización.

---

## 11. Recomendaciones de corrección (sin implementar en esta fase)

Prioridad antes de cualquier habilitación productiva:

1. **Cerrar P21-01 (crítico):** decidir explícitamente si las rutas `ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket` y `receive-ticket-email` entran en el perímetro de sanitización. Si sí, aplicar sanitización fail-closed en cada constructor de prompt y pruebas con mocks; si no, documentar excepción y aceptación de riesgo formal. Evaluar una compuerta en `ai-proveedores.ts` que rechace mensajes no certificados como sanitizados para nuevos llamadores.
2. **Cerrar P21-02 (alto):** ampliar el sanitizador con normalización Unicode/espacios invisibles, variantes de correo ofuscado, RFC con separadores, teléfonos locales contextualizados, iniciales y URL con códigos cortos; incorporar NER privado o servicio autohospedado para nombres desconocidos/direcciones sin formato; definir política fail-closed para contexto explícito de identidad no resuelta. Repetir evaluación con corpus adversario y actualizar la afirmación de cobertura.
3. **Cerrar P21-03 (medio):** versionar `sanitizer_version` en el contrato y la base de datos, incluirla en la unicidad/reutilización de análisis, añadir RPC administrativa de invalidación/re-procesamiento y probar el ciclo con SQL local. No reutilizar análisis de versión anterior.
4. **Cerrar P21-04 (medio):** sanitizar o rechazar claves de estructura, rechazar tipos no JSON, envolver recorrido/`JSON.stringify`/constructor de mensajes en fail-closed y pruebas de estructuras anómalas.
5. **Cerrar P21-05/P21-06 (medios):** definir retención/RLS y no persistencia innecesaria de chats; sanitizar errores en `telemetria.ts` y en todas las rutas que registren respuestas de proveedor; pruebas de captura de logs con PII.
6. **Cerrar P21-07 (bajo):** actualizar matriz de pruebas y documentación de alcance/certificación de rutas.

Ninguna corrección fue aplicada durante esta auditoría.

---

## 12. Matriz de pruebas realizadas

Todas las pruebas fueron locales, con datos sintéticos y sin operaciones remotas.

| Prueba | Comando/entorno | Resultado |
| --- | --- | --- |
| Verificación de rama/commit/estado | `git branch`, `git log`, `git status`, `git cat-file` | Rama correcta; HEAD `c7ae3b4`; árbol limpio al inicio; IMAP sin cambios |
| Selección unitaria/contrato | `npx vitest run tests/sanitizacionIA.test.ts tests/customerExperience.test.ts supabase/functions/_shared/ai-proveedores.test.ts tests/portal.test.ts tests/jwtRole.test.ts` | **76/76 pasaron** (5 archivos) |
| Suite completa | `npx vitest run` | **591 pasaron / 2 fallos preexistentes** (`ticketEmailTemplates.test.ts`, `transferService.test.ts`), 593 total |
| Sondas sintéticas de sanitizador | `deno eval` en contenedor con repo `:ro`, casos nombres/apodos/direcciones/teléfonos/correos ofuscados/RFC/URL/firmas/JSON/estructuras | Resultados en sección 5.2; falsos negativos confirmados |
| Estructura JSON/claves/tipos | `deno eval` con `sanitizarEstructuraParaIA` sobre claves PII, BigInt, ciclo | Clave PII conservada; ciclo devuelve `error_interno_sanitizacion`; BigInt no rechazado |
| Proveedor simulado cliente/agente/copiloto | `tests/sanitizacionIA.test.ts` (mock `fetch`) | Cuerpos HTTP sin PII sembrada; marcadores presentes |
| Multi-proveedor + reintento + fallback | `deno eval` con `prepararAnalisisComunicacion` + dos `llamadaChatIA` (OpenAI/Anthropic) y `fetch` simulado 500→200 | 3 cuerpos HTTP; `ok1=true`, `ok2=true`, `piiInBodies=false`, marcadores presentes |
| Fallo del sanitizador / fail-closed | Pruebas unitarias existentes: entrada inválida, `maxChars` inválido, profundidad, `ErrorSanitizacionIA` | 422/exclusión sin payload; código técnico sin contenido |
| TypeScript | `npx tsc -p tsconfig.app.json --noEmit` | 128 errores preexistentes; **0 en archivos auditados** |
| Lint | `npm run lint` | 2 errores preexistentes en `AuditDashboard.tsx`; sin errores nuevos en archivos auditados |
| Deno check | `deno check --no-lock` sobre sanitizador, `customer-experience`, `ai-proveedores`, procesador y copiloto | **exit 0** |
| Revisión de rutas alternativas | Inspección estática de líneas citadas | Rutas con contenido crudo confirmadas; no se llamaron proveedores reales |
| Revisión de persistencia/RLS/versionado | Lectura de migración, SQL y handlers | Evidencia para P21-03/P21-05/P21-06; sin pruebas remotas |
| Build de producción | No ejecutado en esta auditoría para mantener el árbol sin artefactos | Pendiente de validación en fase de ejecución autorizada |

No se ejecutaron pruebas contra Supabase staging/hosting, JWT reales, `verify_jwt` desplegado, `pg_cron`/`pg_net` ni proveedores reales.

---

## 13. Riesgos residuales y no verificables

### Riesgos residuales locales

- **Privacidad:** los falsos negativos de P21-02 pueden enviar PII a proveedores y persistirla en evidencia derivada/alertas; la única protección real para esos casos es añadir NER/reglas o no habilitar producción.
- **Alcance:** P21-01 deja expuestas rutas de IA existentes fuera de Fase 2; hasta decidir su tratamiento, el sistema global no cumple “exclusivamente contenido sanitizado”.
- **Versionado:** sin invalidación por versión de sanitizador, cambios futuros pueden dejar análisis antiguos vigentes (P21-03).
- **Estructuras/errores:** claves dinámicas, tipos no JSON y telemetría sin sanitizar son riesgos de mantenimiento/evolución (P21-04/P21-06).
- **Persistencia:** tablas fuente y chats conservan originales; requieren política de retención/RLS y aceptación de diseño (P21-05).
- **Falsos positivos:** la heurística de nombres/direcciones/firmas puede degradar utilidad del análisis; monitorizar y ajustar con corpus sin debilitar cobertura.

### Aspectos no verificables localmente / pendientes de staging

1. Matriz RLS/PostgREST con JWT reales para todos los roles y verificación de `verify_jwt` desplegado.
2. Comportamiento real de `process-customer-interaction` y `intelligence-copilot` con OpenAI/Anthropic/OpenRouter reales (payload, logs, retención, fallback).
3. `pg_cron`/`pg_net`, Vault y ejecución real de reintentos/dead-letter con la cola durable.
4. Verificación de que otros servicios/Edge Functions no crean rutas nuevas hacia proveedores sin sanitización ni de que el frontend/portal no invoca directamente funciones con contenido original.
5. Estado de migraciones/datos de producción y respaldo/restauración; no se consultaron sistemas remotos.
6. Evaluación de cumplimiento con la política de tratamiento de datos de Komanda y del proveedor IA.

---

## 14. Dictamen final

# **NO APTO**

**Fundamento:** para el objetivo declarado de la fase —determinar si la implementación protege los datos personales antes de enviar mensajes a OpenRouter, OpenAI o Anthropic— existen:

- un hallazgo **CRÍTICO** (P21-01): rutas de IA fuera de los dos flujos de inteligencia envían texto original a proveedores sin la capa de sanitización y el adaptador compartido no impone esa compuerta;
- un hallazgo **ALTO** (P21-02): el sanitizador determinista deja pasar múltiples formas de PII no detectada y el fail-closed no cubre falsos negativos;
- hallazgos **MEDIOS** de versionado/invalidación (P21-03), estructuras JSON (P21-04), persistencia local (P21-05) y telemetría/errores (P21-06).

**Diferenciación de protección:**

- **Protección comprobada localmente:** en `process-customer-interaction` e `intelligence-copilot`, el contenido pasa por el sanitizador antes del payload; los errores mecánicos y residuos reconocidos bloquean el envío; los mocks de proveedor cliente/agente/copiloto y el fallback/reintento no recibieron la PII sintética sembrada; la separación cliente/agente y la ausencia de mutaciones automáticas de tickets/SLA están respaldadas por código y SQL.
- **Protección parcial:** la cobertura de detección de PII es heurística y no es anonimización completa; los falsos negativos llegan al proveedor y pueden persistirse en derivados.
- **Riesgos conocidos:** P21-01 a P21-07 y los límites documentados de nombres apodos/direcciones sin formato/teléfonos locales/correos ofuscados.
- **Aspectos no verificables localmente:** JWT/RLS reales, `verify_jwt` desplegado, cron, proveedores reales, staging y producción; quedan pendientes de staging con autorización explícita.

No se modificó código ni se implementaron correcciones. La siguiente fase requiere autorización explícita del usuario.
