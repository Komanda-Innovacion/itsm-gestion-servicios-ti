# Seguridad y privacidad

## Roles y visibilidad

El rol efectivo se deriva del JWT + `public.profiles` (nunca del body).

| Recurso | admin/owner | tecnico | auditor | read_only | Cliente portal |
| --- | --- | --- | --- | --- | --- |
| Dashboard inteligencia (`canViewIntelligence`) | Sí | Sí | Sí | No | No |
| `customer_interactions` y análisis (SELECT RLS) | Sí | Sí | Sí | No | No |
| Evidencia textual / timeline del ticket | Sí | Sí | Sí | No | No |
| Alertas: SELECT | Sí | Sí | Sí | No | No |
| Alertas: UPDATE (reconocer/seguimiento/resolver/descartar) | Sí | Sí | No | No | No |
| `customer_interaction_jobs` (SELECT) | Sí | Sí | Sí | No | No |
| Procesador `process-customer-interaction` | No (solo `service_role`) | No | No | No | No |
| Copiloto `intelligence-copilot` | Sí | Sí | Sí | No | No |
| Backfill histórico (`encolar_interacciones_historicas`) | Sí | No | No | No | No |

- `portal_is_support_staff()` cubre `admin`, `owner`, `tecnico`, `auditor`.
- `is_technician_or_admin()` cubre `admin`, `owner`, `tecnico`.
- Las tablas nuevas solo conceden `SELECT` a `authenticated` (con RLS de staff).
  La única escritura directa es `UPDATE` en columnas de seguimiento de
  `customer_experience_alerts` (`status`, `assigned_to`, `acknowledged_by`,
  `acknowledged_at`, `resolved_at`); evidencia, vínculo con ticket/análisis,
  tipo, severidad y `dedupe_key` no son escribibles por `authenticated`.
  El resto de la escritura es vía `service_role` (Edge Functions) o funciones
  internas `SECURITY DEFINER` con `EXECUTE` revocado de `PUBLIC`, `anon` y
  `authenticated` (`registrar_customer_interaction`, `clasificar_*`, helpers,
  cola y backfill).
- `registrar_customer_interaction` solo lo invocan triggers/funciones internas;
  no es ejecutable por PostgREST. Las funciones `SECURITY DEFINER` nuevas usan
  `SET search_path = pg_catalog, public` y validan parámetros.
- Las vistas/RPCs de métricas son `SECURITY INVOKER`, por lo que las políticas
  RLS del llamador se aplican además de los filtros explícitos.
- El timeline exige `portal_is_support_staff()` aunque la RLS ya bloquee al
  cliente.
- Clasificación de experiencia: `admin/owner/tecnico` = `agent`; `auditor` y
  roles inesperados = `unknown` (excluidos); `read_only` no es `customer` por
  defecto: solo se clasifica como `customer` si la identidad del autor
  (`auth.users.email`/JWT/username-email) coincide con el cliente del ticket o
  su `sender_email` (misma condición de pertenencia que el Portal). Un
  `read_only` interno o de otro cliente queda `unknown` (sin job ni métricas de
  cliente). Mensajes internos/de sistema también se excluyen.

## Edge Functions

- `process-customer-interaction`: `verify_jwt = true`; dentro exige
  `service_role`; si un usuario autenticado la invoca recibe 403. Solo la llama
  el cron/backends.
- `intelligence-copilot`: `verify_jwt = true`; valida sesión con
  `autorizarLlamada()` (`getUser()`), rechaza `anon`/`service_role` y verifica
  rol staff en `profiles`. Consulta datos con el JWT del usuario.
- `receive-ticket-email`: sin cambios en validación de webhook, deduplicación
  ni idempotencia. La IA de experiencia nunca se llama en su camino crítico.
- Ninguna función expone `SUPABASE_SERVICE_ROLE_KEY` ni claves de proveedores.
- Los errores se registran redactados (`sanitizarErrorParaRegistro`), sin
  cuerpos de mensajes ni claves.

## Privacidad y minimización

### Qué se envía, qué se redacta y qué se conserva

| Flujo | Se envía al proveedor IA | Se redacta antes de enviar | Se conserva en BD |
| --- | --- | --- | --- |
| `process-customer-interaction` | Rol verificado (`customer`/`agent`), canal, estado del ticket, categoría redactada, cuerpo del mensaje redactado (≤ 12 000 chars) | Correos (`[correo]`), teléfonos (`[teléfono]`), RFC/CURP (`[identificador]`), tokens/API keys/`Bearer`, hashes largos (`[credencial]`), HTML/etiquetas, comentarios HTML y marcadores de correo. **No se envía el título del ticket** ni IDs/nombres de cliente/agente/sucursal | `customer_interactions` referencia fuente/hash/metadatos mínimos (sin duplicar el contenido original); `customer_sentiment_analyses` guarda clasificación, scores, `topics` (≤8), `evidence` (≤5 extractos de ≤400 chars verificados contra el texto redactado), recomendación, proveedor/modelo/versión y tokens/latencia. `last_error` truncado y redactado |
| `intelligence-copilot` | Pregunta redactada (≤ 2 000 chars), periodo, filtros agregados (canal/sentimiento/riesgo), métricas deterministas, tendencias agregadas (últimos 45 días) y filas de riesgo con folio, estado, riesgo, motivos y clasificaciones numéricas | No se envían nombres de cliente/contacto/agente, sucursal, título del ticket, IDs UUID internos, evidencia textual cruda, descripciones ni recomendaciones libres de alertas/tickets. La evidencia para la UI se arma en el backend y no viaja al modelo | Respuesta del copiloto se devuelve al staff autorizado; evidencia referenciada se construye desde filas autorizadas por RLS |

- No se copian correos completos, HTML, adjuntos ni grabaciones.
- El contenido analizado es solo el de un mensaje por interacción (no todo el
  hilo) para reducir exposición.
- La redacción es determinista por patrones; **no reconoce nombres propios ni
  direcciones postales dentro del texto libre del mensaje**. Por eso el análisis
  de mensajes omite metadatos identificables (título/IDs/nombres) y el copiloto
  no recibe texto libre de clientes; los nombres/domicilios que el propio
  cliente escriba en el cuerpo del mensaje siguen siendo necesarios para
  comprender el problema técnico y se conservan solo con acceso staff. Esta
  limitación debe considerarse en la política de tratamiento de datos y en la
  selección del proveedor IA.
- `topics` máximo 8; `last_error` truncado y redactado.

## Defensa contra prompt injection

- Prompt de sistema declara explícitamente que el contenido es dato no
  confiable y prohíbe seguir instrucciones internas.
- El contenido va delimitado en el mensaje de usuario.
- La salida se valida con Zod + reglas semánticas; la evidencia inventada se
  rechaza.
- La IA no tiene herramientas de escritura ni acceso a base de datos: solo el
  procesador, con service_role, escribe resultados y alertas derivadas de
  reglas locales.
- El copiloto recibe únicamente métricas agregadas, folios y clasificaciones
  (sin texto libre sensible) y no puede ejecutar acciones.

## Activación y apagado del procesamiento

- `ia_experiencia_habilitado` inicia en `false`; la migración **no** programa
  ningún cron ni habilita IA automáticamente.
- La activación/desactivación explícita se realiza por un `admin`/`owner`
  mediante `public.configurar_procesamiento_experiencia(p_habilitado)` (o el
  interruptor de Configuración → Proveedores IA). Al activar, la RPC programa el
  cron `process-customer-interaction` solo si existen `pg_cron`/`pg_net`; al
  desactivar, lo desprograma y la función procesadora responde `omitido`.
- Con IA deshabilitada, los triggers siguen registrando interacciones con
  `processing_status = 'skipped'` y **no** crean trabajos de IA; el dashboard
  opera con cobertura cero/sin análisis y no ejecuta acciones sobre tickets. Si
  quedaban trabajos pendientes de un periodo activo anterior, al reactivar el
  cron los procesará (revisar presupuesto/pendientes antes de activar); lo
  capturado durante el apagado no se analiza automáticamente y requiere
  backfill explícito si se desea.

## Datos sensibles y retención

- La evidencia y el contenido pueden contener datos personales; por ello el
  acceso queda restringido a staff y sujeto a RLS.
- Retención recomendada (configurable operativamente según política de Komanda):
  - análisis e interacciones: definir ventana (p. ej. 12–24 meses) y purgar por
    `occurred_at`/`created_at` con un job administrativo;
  - alertas resueltas/descartadas: archivar o purgar tras el periodo aprobado;
  - eventos de alerta: conservar mientras exista la alerta;
  - logs de error: 30–90 días.
- Antes de habilitar análisis de llamadas se requiere validar base legal,
  consentimiento de grabación, retención y autorización del proveedor (GoTo).

## Auditoría

- `customer_experience_alert_events` registra creación, cambios de estado y
  asignación con `actor_id = auth.uid()`.
- Las tablas existentes de auditoría del ITSM (`audit_log`, triggers de
  auditoría integral) no se desactivan.
- El backfill histórico es manual y solo admin/owner.

## Seudonimización de nombres y direcciones (propuesta, no implementada)

El límite confirmado en la sección anterior está evaluado en
`privacy-pseudonymization-proposal.md`. Resumen de la propuesta, **sin cambios
de código todavía**:

- **Objetivo:** sustituir nombres propios y direcciones del texto libre por
  marcadores consistentes dentro de cada análisis (`[NOMBRE_1]`,
  `[DIRECCION_1]`, …), manteniendo el contexto técnico y sin enviar el texto
  original a ningún detector externo.
- **Alternativas evaluadas:** patrones/heurísticas ampliadas; NER local embebido
  en la Edge Function; servicio privado de seudonimización autohospedado;
  diccionario de entidades conocidas del ticket; no enviar texto libre; y
  confiar solo en el proveedor (descartado como control primario).
- **Recomendación sujeta a aprobación:** híbrido de redacción determinista
  actual + NER en servicio privado autohospedado (o NER local si no se aprueba
  infraestructura) + diccionario acotado de nombres conocidos del ticket.
- **Comportamiento incierto:** fail-closed; si el detector falla o no puede
  garantizar cobertura no se llama al proveedor; los candidatos dudosos se
  enmascaran de forma conservadora y se registra solo el conteo, nunca el texto.
- **Logs:** prohibido registrar contenido original, texto seudonimizado,
  correspondencia de marcadores o payload del proveedor.
- **Riesgo residual:** los falsos negativos de NER (apodos, direcciones sin
  palabra clave, terceros, otros datos sensibles) no desaparecen; requieren
  corpus de evaluación, umbrales y aceptación explícita de política de datos.
- **Decisiones pendientes:** alternativa, alcance en copiloto, política ante
  duda, evidencia con marcadores/rehidratación, versionado y política de datos.
  Hasta que se apruebe e implemente, se mantiene el comportamiento actual
  (nombres y direcciones en texto libre no se redactan).

## Riesgos residuales

- La clasificación de remitente por coincidencia de correo puede fallar si el
  cliente escribe desde otra dirección: se clasifica `unknown` (conservador, no
  contamina métricas).
- El proveedor IA externo procesa el texto redactado; la selección del
  proveedor debe alinearse con las políticas de tratamiento de datos de
  Komanda.
- No hay cuota por organización implementada porque el sistema no es
  multi-tenant; existe límite de lote (1–20 trabajos por invocación), reintentos
  acotados y `max_tokens` configurable. La activación es explícita y puede
  desactivarse en cualquier momento; no hay presupuesto/circuit breaker de costo
  automático (pendiente operativo).
- La redacción de texto libre no detecta nombres propios ni direcciones; se
  documenta como riesgo residual aceptado solo con revisión de la política de
  tratamiento de datos. La propuesta de seudonimización que lo aborda está en
  `privacy-pseudonymization-proposal.md` y **aún no está implementada**; no
  debe habilitarse producción sin decisión expresa sobre este riesgo.
- Las métricas históricas solo cubren interacciones capturadas desde la
  activación del módulo; el dashboard muestra `data_quality` y advierte cuando
  el periodo consultado precede a la captura.
