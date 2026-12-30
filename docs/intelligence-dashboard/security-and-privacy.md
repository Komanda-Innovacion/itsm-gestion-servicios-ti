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
- `registrar_customer_interaction` solo lo invocan triggers y funciones
  internas `SECURITY DEFINER` como owner `postgres`; no tiene `EXECUTE` directo
  para `anon`, `authenticated` ni `service_role` y no es ejecutable por
  PostgREST. Las funciones `SECURITY DEFINER` nuevas usan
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
- **CORS:** ambas funciones usan `_shared/cors.ts`. `ALLOWED_ORIGIN` admite un
  origen exacto o lista separada por comas y nunca refleja orígenes ajenos ni
  envía `Access-Control-Allow-Credentials`. En staging es obligatorio definir
  `APP_ENV=staging` y un `ALLOWED_ORIGIN` explícito: el fallback `*` y la
  configuración ausente/inválida fallan cerrado (`503`), y un origen no
  permitido se rechaza (`403`). Sin `APP_ENV=staging` se conserva el
  comportamiento histórico para no afectar despliegues existentes.
- **CSP frontend staging:** el `vercel.json` versionado conserva la CSP de
  producción; para staging se prepara una configuración local derivada con
  `scripts/vercel-csp-staging.mjs` usando `STAGING_SUPABASE_URL`, sin modificar
  el archivo versionado ni inventar project-ref.
- `receive-ticket-email`: sin cambios en validación de webhook, deduplicación
  ni idempotencia. La IA de experiencia nunca se llama en su camino crítico.
- Ninguna función expone `SUPABASE_SERVICE_ROLE_KEY` ni claves de proveedores.
- Los errores se registran redactados (`sanitizarErrorParaRegistro`), sin
  cuerpos de mensajes ni claves. Los detalles de error HTTP/red del proveedor
  también se sanitizan antes de devolverse como motivo. Si el sanitizador
  falla, el error de registro usa un código técnico genérico.
- `process-customer-interaction` e `intelligence-copilot` capturan cualquier
  excepción no controlada antes de `conTelemetriaEdge` y responden con error
  genérico; así se evita que el wrapper común registre `error.message` crudo.
  `telemetria.ts` no se modificó globalmente para no afectar a otros servicios
  IA.

## Privacidad y minimización

### Qué se envía, qué se redacta y qué se conserva

| Flujo | Se envía al proveedor IA | Se redacta antes de enviar | Se conserva en BD |
| --- | --- | --- | --- |
| `process-customer-interaction` | Rol verificado (`customer`/`agent`), canal, estado del ticket, categoría sanitizada, cuerpo del mensaje sanitizado (≤ 12 000 chars) | `sanitizarTextoParaIA` aplica normalización Unicode NFKC, elimina invisibles, decodifica entidades HTML y sustituye por marcadores: correos estándar/ofuscados (`[CORREO]`), teléfonos nacionales/internacionales y locales de 7–9 dígitos (`[TELEFONO]`), nombres/apellidos/apodos/iniciales (`[NOMBRE]`), direcciones con o sin vía (`[DIRECCION]`), RFC con guiones/CURP/IDs/tarjetas/CLABE (`[IDENTIFICADOR]`), tokens/credenciales/claves/URLs sensibles/firmas/HTML (`[DATO_SENSIBLE]`). Trunca con `[contenido truncado]`. **No se envía el título del ticket** ni IDs/nombres de cliente/agente/sucursal. Si la sanitización falla, detecta residuo sensible o una sospecha de identidad no resuelta, se excluye sin llamar al proveedor | `customer_interactions` referencia fuente/hash/metadatos mínimos (sin duplicar el contenido original); `customer_sentiment_analyses` guarda clasificación, scores, `topics` (≤8), `evidence` (≤5 extractos de ≤400 chars verificados contra el texto sanitizado y re-sanitizados antes de persistir), recomendación, proveedor/modelo, `prompt_version`, `schema_version`, `sanitizer_version` y tokens/latencia. `last_error` truncado y sanitizado; las exclusiones de privacidad guardan solo `excluido_por_privacidad:<codigo>` |
| `intelligence-copilot` | Pregunta sanitizada (≤ 2 000 chars), contexto determinista sanitizado recursivamente en claves y valores (periodo, filtros agregados, métricas, tendencias y filas de riesgo con folio, estado, riesgo, motivos y clasificaciones numéricas) | `sanitizarTextoParaIA` en la pregunta y `sanitizarEstructuraParaIA` en todo el contexto (claves y valores, solo tipos JSON, límites de profundidad/nodos/caracteres, detección de ciclos). No se envían nombres de cliente/contacto/agente, sucursal, título del ticket, IDs UUID internos, evidencia textual cruda, descripciones ni recomendaciones libres de alertas/tickets. Si falla la sanitización o la estructura responde 422 y no llama al proveedor. La evidencia para la UI se arma en el backend y no viaja al modelo | Respuesta del copiloto se devuelve al staff autorizado (no se persiste); evidencia referenciada se construye desde filas autorizadas por RLS; no se persiste la pregunta original ni el contexto enviado |

- No se copian correos completos, HTML, adjuntos ni grabaciones.
- El contenido analizado es solo el de un mensaje por interacción (no todo el
  hilo) para reducir exposición.
- La sanitización es determinista y local (sin servicios externos), con
  marcadores consistentes y **sin tabla de correspondencia**. No se persiste
  mapeo entre originales y marcadores.
- **Fail-closed:** entrada inválida, excepción interna, residuo sensible
  detectable, sospecha razonable de identidad/contacto no resuelta, estructura
  no JSON/cíclica/demasiado profunda o error en el copiloto bloquean el envío.
  Nunca se envía el texto original como alternativa. Los errores técnicos se
  registran sin contenido.
- La capa actual (Fases 2.2/2.4, `SANITIZER_VERSION = 2.0`) detecta nombres
  comunes/poco comunes/minúsculas/apodos/iniciales, incluidos nombres antes de
  verbos acentuados (`reportó`, `informó`) y tras “por” con aserciones Unicode;
  direcciones con o sin palabra clave de vía sin capturar direcciones IP/de red;
  correos ofuscados/Unicode invisible/homóglifos; teléfonos nacionales/locales
  sin confundir números de ticket/error/serie; RFC con guiones, CURP,
  identificadores, firmas, credenciales, URLs sensibles con códigos cortos y
  HTML; las estructuras JSON sanitizan claves y valores con límites y rechazan
  tipos incompatibles. `sanitizarErrorParaRegistro` nunca lanza con valores
  hostiles (getters/toString que fallan, nulos, objetos sin prototipo).
  **No es anonimización completa:** no reconoce todos los nombres desconocidos
  aislados sin contexto, apodos fuera del léxico, texto no latino ni
  referencias implícitas; la cobertura de estos límites es sintética y quedó
  documentada en pruebas Fase 2.4. Ver `privacy-pseudonymization-proposal.md`.
- **Perímetro:** esta protección aplica únicamente a
  `process-customer-interaction` y `intelligence-copilot` (Fase 2.2). Las
  rutas `ai-chat`, `ai-portal-chat`, `ai-playground-chat`, `eos-ai`,
  `classify-ticket`, `receive-ticket-email` y `classifyWithAI` quedan fuera
  del alcance autorizado y no se presentan como cubiertas.
- `topics` máximo 8; `last_error` truncado y sanitizado.
- La sanitización de la salida del modelo se aplica antes de persistir
  `intent`, `topics`, `evidence` y `recommendation`; si falla, la respuesta del
  modelo se rechaza.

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

- `customer_experience_alert_events` registra creación, cambios de estado,
  asignación y, desde Fase 2.4, actualización de una alerta activa al análisis
  vigente y cierre automático de alertas que dejaron de estar justificadas
  (`motivo = reprocesamiento_version` / `alerta_obsoleta_por_reprocesamiento`)
  con `actor_id = auth.uid()` (o `NULL` en procesos backend). La alerta activa
  queda ligada al análisis vigente; el historial de análisis, alertas y eventos
  se conserva.
- Las tablas existentes de auditoría del ITSM (`audit_log`, triggers de
  auditoría integral) no se desactivan.
- El backfill histórico es manual y solo admin/owner.

## Sanitización implementada (Fase 2)

La política y el detalle de reglas están en
`privacy-pseudonymization-proposal.md`. Resumen:

- **Módulo:** `supabase/functions/_shared/sanitizacion-ia.ts` (Fase 2.2,
  `SANITIZER_VERSION = 2.0`); integrado en `_shared/customer-experience.ts`,
  `process-customer-interaction`, `intelligence-copilot` y en los detalles de
  error de `_shared/ai-proveedores.ts`.
- **Marcadores:** `[NOMBRE]`, `[CORREO]`, `[TELEFONO]`, `[DIRECCION]`,
  `[IDENTIFICADOR]`, `[DATO_SENSIBLE]`; sin numeración por entidad ni tabla de
  correspondencia.
- **Cobertura implementada (Fase 2.2):** normalización Unicode NFKC,
  eliminación de invisibles y decodificación de entidades HTML; correos
  estándar y ofuscados (`arroba`/`punto`, `at`/`dot`, `(at)`, ancho completo,
  invisibles); teléfonos nacionales/internacionales y locales de 7–9 dígitos
  con contexto o aislados (excluyendo serie/folio/ticket/fecha/versión);
  nombres/apellidos por honoríficos, saludos, presentaciones, iniciales,
  diccionario común, apodos e contexto de reporte; direcciones con
  vía/número/colonia/CP y sin vía por contexto o patrón calle+número+colonia;
  RFC con guiones, CURP, tarjetas/CLABE/IDs personales; firmas de correo; URLs
  sensibles con códigos cortos/rutas de invitación/reset; tokens, claves, JWT,
  claves privadas y hashes; HTML/etiquetas; truncado.
- **Estructuras:** `sanitizarEstructuraParaIA` sanitiza claves y valores,
  rechaza tipos no JSON, ciclos, exceso de profundidad/nodos/tamaño y
  colisiones de claves; nunca incluye contenido en el error.
- **Exclusión técnica:** en el procesador el trabajo queda terminal con
  `excluido_por_privacidad:<codigo>` en `last_error`; en el copiloto se
  responde 422. En ambos casos no se llama al proveedor. Esto no bloquea la
  recepción de correo, creación de tickets, comentarios ni SLA.
- **Persistencia y versionado:** solo se persisten campos derivados
  sanitizados necesarios para la funcionalidad (`topics`, `evidence`,
  `recommendation`, `intent`), re-sanitizados antes de guardar. No se crean
  tablas de correspondencia ni se guarda el texto original. La migración local
  pendiente de aplicar agrega `sanitizer_version` a análisis y trabajos, la
  incluye en la unicidad y provee RPC de reprocesamiento controlado
  (`reprocesar_customer_experience`, `customer_experience_analyses_obsoletas`);
  los `dead_letter` no se reactivan automáticamente. Un payload sin
  `sanitizer_version` se registra como legacy `'1.0'`, nunca `'2.0'`
  (H-23-01); el orden seguro de despliegue está en `deployment.md`. La
  migración no fue ejecutada en esta fase (ver
  `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`).
- **Logs:** solo IDs internos, estados y códigos técnicos; no se registran
  payloads completos, nombres, correos ni el contenido original. Las
  excepciones no controladas se capturan antes de `conTelemetriaEdge` y se
  registran sanitizadas.
- **Pendiente (no implementado):** capa NER/local o servicio privado de
  seudonimización para reducir falsos negativos de nombres desconocidos
  aislados y direcciones sin formato; requiere aprobación de política de datos.
- **Fuera de alcance (P21-01):** los servicios IA excluidos mantienen su
  comportamiento actual y no se modificaron en Fase 2.2.

## Riesgos residuales

- La clasificación de remitente por coincidencia de correo puede fallar si el
  cliente escribe desde otra dirección: se clasifica `unknown` (conservador, no
  contamina métricas).
- El proveedor IA externo procesa el texto sanitizado; la selección del
  proveedor y su política de retención/entrenamiento debe alinearse con las
  políticas de tratamiento de datos de Komanda.
- **RLS y alcance mono-organización (Fase 2.4, H-23-09):** el esquema actual
  **no es multi-tenant** y no contiene `organization_id` ni tabla de
  organizaciones; no existe ni se afirma aislamiento multi-organización. La RLS
  existente separa staff de soporte vs clientes del Portal mediante
  `portal_is_support_staff()`/`is_technician_or_admin()` y `service_role` para
  backend; no se modificó el diseño de RLS en Fase 2.4. Las políticas y
  privilegios solo se revisaron estáticamente: **no existe validación real en
  base de datos ni en staging** con JWT/roles reales; queda pendiente de
  staging con autorización explícita.
- No hay cuota por organización implementada porque el sistema no es
  multi-tenant; existe límite de lote (1–20 trabajos por invocación), reintentos
  acotados y `max_tokens` configurable. La activación es explícita y puede
  desactivarse en cualquier momento; no hay presupuesto/circuit breaker de costo
  automático (pendiente operativo).
- La sanitización determinista de Fase 2.2 no es anonimización completa:
  persisten falsos negativos en nombres desconocidos aislados sin contexto,
  apodos fuera del léxico, referencias implícitas y otros datos sensibles fuera
  de patrón. La medición sintética y los límites están en
  `privacy-pseudonymization-proposal.md`; no debe habilitarse producción sin
  aplicar la migración de versionado de forma controlada, decidir sobre este
  riesgo o aprobar una capa NER.
- Las rutas de IA fuera del perímetro (P21-01) no están cubiertas por esta capa
  y requieren tratamiento o aceptación de riesgo formal antes de producción.
- Las métricas históricas solo cubren interacciones capturadas desde la
  activación del módulo; el dashboard muestra `data_quality` y advierte cuando
  el periodo consultado precede a la captura.
