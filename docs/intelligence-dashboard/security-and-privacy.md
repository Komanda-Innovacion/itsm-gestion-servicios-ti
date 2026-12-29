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
- Las tablas nuevas no otorgan DML directo a `authenticated`; escritura solo
  vía `service_role` (Edge Functions) y RPCs `SECURITY DEFINER` con `EXECUTE`
  revocado de `PUBLIC`, `anon` y `authenticated` cuando corresponde.
- Las vistas/RPCs de métricas son `SECURITY INVOKER`, por lo que las políticas
  RLS del llamador se aplican además de los filtros explícitos.
- El timeline exige `portal_is_support_staff()` aunque la RLS ya bloquee al
  cliente.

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

- No se copian correos completos, HTML, adjuntos ni grabaciones.
- Antes de enviar a IA:
  - se eliminan HTML/etiquetas, comentarios HTML y marcadores de correo;
  - se enmascaran correos (`[correo]`), teléfonos (`[teléfono]`), tokens/API
    keys/`Bearer`, hashes largos (`[credencial]`);
  - se limita el contenido a 12 000 caracteres.
- El contenido analizado es solo el de un mensaje por interacción (no todo el
  hilo) para reducir exposición.
- `evidence` se limita a 5 extractos de hasta 400 caracteres y se verifica que
  existan en el contenido enviado.
- `topics` máximo 8.
- `last_error` truncado y redactado.

## Defensa contra prompt injection

- Prompt de sistema declara explícitamente que el contenido es dato no
  confiable y prohíbe seguir instrucciones internas.
- El contenido va delimitado en el mensaje de usuario.
- La salida se valida con Zod + reglas semánticas; la evidencia inventada se
  rechaza.
- La IA no tiene herramientas de escritura ni acceso a base de datos: solo el
  procesador, con service_role, escribe resultados y alertas derivadas de
  reglas locales.
- El copiloto recibe evidencia resumida y no puede ejecutar acciones.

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

## Riesgos residuales

- La clasificación de remitente por coincidencia de correo puede fallar si el
  cliente escribe desde otra dirección: se clasifica `unknown` (conservador, no
  contamina métricas).
- El proveedor IA externo procesa el texto redactado; la selección del
  proveedor debe alinearse con las políticas de tratamiento de datos de
  Komanda.
- No hay cuota por organización implementada porque el sistema no es
  multi-tenant; existe límite de lote (1–20 trabajos por invocación), reintentos
  acotados y `max_tokens` configurable.
