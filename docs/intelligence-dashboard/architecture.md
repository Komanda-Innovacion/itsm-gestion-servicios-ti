# Arquitectura — Komanda Intelligence Dashboard

## Alcance

Evolución del Dashboard existente (`src/pages/Dashboard.tsx`) hacia una vista
híbrida:

- **Dirección:** salud del servicio (tickets, backlog, SLA, MTTR, CSAT) y
  resumen de experiencia del cliente.
- **Operación:** tickets/clientes en riesgo, alertas de experiencia, brechas
  comunicativas, conversaciones sin respuesta y copiloto conversacional.
- **Customer Experience & Communication Intelligence:** análisis asíncrono de
  mensajes auténticos del cliente y respuestas de agentes en canales
  `email` y `ticket_comment` (la arquitectura queda preparada para `phone`).

Se conservan los widgets existentes de inventario, compras y endpoints debajo
de la nueva sección. La sección de inteligencia solo se muestra al personal de
soporte (`admin`, `owner`, `tecnico`, `auditor`) y cuando el módulo `helpdesk`
está habilitado.

## Inventario reutilizado

| Recurso | Ruta | Uso |
| --- | --- | --- |
| Dashboard actual | `src/pages/Dashboard.tsx` | Contenedor de la vista híbrida. |
| KPIs Help Desk | `src/components/dashboard/helpdesk/HelpdeskOperationalKPIs.tsx`, `HelpdeskQualityKPIs.tsx` | Se reutilizan sin duplicar cálculo. |
| Analítica Help Desk | `src/services/helpdeskAnalyticsService.ts` | KPIs operativos y SLA existentes. |
| CSAT | `src/services/satisfactionSurveyService.ts` | Satisfacción existente. |
| Auth y roles | `src/contexts/AuthContext.tsx`, `src/types/auth.ts` | Nuevo derivado `canViewIntelligence` (staff de soporte). |
| Proveedores IA | `supabase/functions/_shared/ai-proveedores.ts`, `src/config/aiProveedores.ts`, `src/components/settings/AiProvidersSettings.tsx` | Adaptador único OpenAI/Anthropic/OpenRouter. Se añadió el ámbito `experiencia`. |
| Auth Edge Functions | `supabase/functions/_shared/edge-auth.ts`, `app-role.ts`, `jwt-role.ts` | Validación de JWT/rol y rechazo de `anon`. |
| Tickets/comentarios | `tickets`, `ticket_comments`, `ticket_history` | Fuente original; no se duplica contenido. |
| Sanitización IA | `supabase/functions/_shared/sanitizacion-ia.ts` | Capa determinista compartida (`SANITIZER_VERSION=2.0`) con normalización Unicode, marcadores consistentes, estructuras JSON seguras, fail-closed y sin servicios externos; usada por análisis de experiencia y copiloto. |

## Flujos reales auditados

### Recepción de correo

1. **Resend:** `receive-ticket-email` valida la firma, evita duplicados
   (`inbound_message_claims`), clasifica el ticket, crea ticket o inserta
   comentario en `ticket_comments` (prefijo `**Respuesta por correo de:**` y
   marcador `<!-- email_id:... -->`) y dispara notificaciones/adjuntos.
2. **IMAP:** `poll-imap-tickets` llama a la RPC `process_imap_message`, que
   crea el ticket o inserta el comentario de forma transaccional y deduplicada.
3. **Comentarios web/portal:** `ticketCommentService.addComment` inserta en
   `ticket_comments` con `user_id` del usuario autenticado e `is_internal`.
4. **Comentarios automáticos:** reglas de endpoints insertan comentarios con
   `is_internal = true` y `user_id = null`.

La integración de inteligencia **no modifica** ese camino crítico. Los
triggers de base de datos (`trg_ticket_comments_interaccion_*` y
`trg_tickets_interaccion_inicial_*`) registran la interacción y encolan un
trabajo de forma desacoplada. Si la IA falla, el correo/ticket/comentario ya
quedó persistido.

### Clasificación de participantes

- Comentario `is_internal = true`:
  - con `user_id` → `internal`;
  - sin `user_id` → `system`.
- Comentario público con `user_id`:
  - rol `admin`/`owner`/`tecnico` → `agent`;
  - `auditor` o rol inesperado → `unknown` (excluido);
  - `read_only` → `customer` solo si su identidad (`auth.users.email`/JWT/username-email)
    coincide con el cliente del ticket o su `sender_email`; en caso contrario
    → `unknown` (excluido). No se asume que `read_only` sea cliente.
- Comentario con `user_id = null`: solo se clasifica `customer` si el correo
  extraído del prefijo coincide con `tickets.sender_email`, el correo del
  cliente legacy o del contacto B2B. Si no coincide → `unknown`.
- Marcadores automáticos (`Actualización automática`, `Verificación
  automática`, `[endpoint:`) → `system`.
- Descripción inicial:
  - ticket con `channel = 'email'` y `sender_email` → `customer`;
  - ticket creado por `read_only` solo si su identidad/email coincide con el
    cliente del ticket o su `sender_email` → `customer`;
  - ticket creado por staff, `auditor`, `read_only` interno/sin coincidencia o
    sin identificación → `unknown`.

Solo `customer` y `agent` se analizan. `system`, `internal` y `unknown` se
registran con estado `skipped` y nunca entran en sentimiento ni calidad
comunicativa.

## Arquitectura de integración

```text
Correo (Resend/IMAP) / Comentario web / Portal
        │  inserción en tickets o ticket_comments (camino crítico intacto)
        ▼
Trigger SQL ──► customer_interactions ──► customer_interaction_jobs (outbox durable)
                                                   │
                         pg_cron cada 5 min (service_role) / invocación backend
                                                   ▼
                                  process-customer-interaction (Edge Function)
                                   ├─ claim atómico SKIP LOCKED
                                   ├─ lee contenido autorizado con service_role
                                   ├─ sanitiza contenido/categoría fail-closed
                                   │  (_shared/sanitizacion-ia.ts)
                                   ├─ construir prompt solo con texto sanitizado
                                   ├─ resolverConfigExperiencia() → adaptador IA
                                   ├─ Zod + validación semántica + evidencia real
                                   ├─ re-sanitiza campos derivados antes de persistir
                                   └─ RPC completar_customer_interaction_job
                                                   │
                         customer_sentiment_analyses + customer_experience_alerts
                                                   │
                         RPCs deterministas + RLS ──► Dashboard / Timeline / Copiloto
```

- **Idempotencia y versionado:** `UNIQUE(source_type, source_id)` en
  interacciones; `UNIQUE(interaction_id, content_hash, prompt_version,
  schema_version, sanitizer_version)` en análisis (migración Fases 2.2/2.4
  incluida en el commit `d90f011`, pendiente de aplicar en staging);
  `dedupe_key` único en alertas;
  `UNIQUE(interaction_id, content_hash)` en trabajos con columnas de versión
  objetivo. Un reintento hace UPSERT; un cambio de versión de sanitizador no
  reutiliza análisis anteriores y puede reprocesarse de forma controlada con
  `reprocesar_customer_experience` (sin reactivar dead-letter automáticamente).
  Un payload sin `sanitizer_version` se registra como legacy `'1.0'`, nunca
  como `'2.0'` (H-23-01). Al reprocesar, la alerta activa se actualiza al
  análisis vigente con trazabilidad en eventos y las alertas que dejan de estar
  justificadas se resuelven automáticamente (H-23-05). El reproceso
  administrativo bloquea trabajo e interacción con `FOR UPDATE SKIP LOCKED`,
  omite `processing` y no reinicia intentos de trabajos `pending` (H-23-06).
- **Edición de contenido:** si se edita un comentario/descripción, cambia el
  hash, se marca el trabajo anterior como superado y se encola uno nuevo; el
  análisis anterior queda en histórico por `content_hash`.
- **Reintentos:** máximo 4 por defecto, backoff exponencial acotado (30 s a
  1 h), timeout por proveedor y estado terminal `dead_letter`; recuperación de
  trabajos bloqueados > 15 min en el claim.
- **Fallback:** proveedor de respaldo explícito en configuración; no se hereda
  silenciosamente.
- **Privacidad:** antes de construir cualquier payload hacia el proveedor, el
  contenido y la categoría pasan por `sanitizarTextoParaIA` (marcadores
  `[NOMBRE]`, `[CORREO]`, `[TELEFONO]`, `[DIRECCION]`, `[IDENTIFICADOR]`,
  `[DATO_SENSIBLE]`). Fases 2.2/2.4 agregan normalización Unicode, eliminación
  de invisibles, correos ofuscados (incluidos homóglifos Unicode),
  teléfonos locales contextuales sin confundir tickets/errores técnicos,
  nombres con verbos acentuados y tras “por”, RFC con guiones, iniciales,
  direcciones sin vía (sin capturar direcciones IP/de red), URLs con códigos
  cortos y fail-closed ante sospecha no resuelta. Si el sanitizador falla o
  deja un residuo/sospecha, no se llama al proveedor: el trabajo queda terminal
  con `excluido_por_privacidad:<codigo>` o el copiloto responde 422.
  `sanitizarErrorParaRegistro` nunca propaga excepciones ni invoca `toString`
  de objetos hostiles. El copiloto además sanitiza recursivamente claves y
  valores de su contexto agregado con límites de JSON. Los dos flujos capturan
  excepciones no controladas antes de `conTelemetriaEdge` y registran solo
  errores sanitizados. No hay tabla de correspondencia ni persistencia del
  texto original. Ver `privacy-pseudonymization-proposal.md` y
  `security-and-privacy.md`.
- **Perímetro Fase 2.2:** solo cubre `process-customer-interaction` e
  `intelligence-copilot` (y módulos compartidos necesarios). `ai-chat`,
  `ai-portal-chat`, `ai-playground-chat`, `eos-ai`, `classify-ticket`,
  `receive-ticket-email` y `classifyWithAI` quedan fuera del alcance y no se
  presentan como cubiertos (P21-01 delimitado, no modificado).
- **Sin datos ficticios:** todas las métricas salen de SQL/RPC sobre tablas
  reales; el LLM solo analiza comunicaciones y redacta el copiloto sobre
  métricas deterministas.

## Limitaciones documentadas

1. **No existe multiorganización en el esquema actual.** No hay tabla
   `organizations` ni columna `organization_id`. Se respeta el aislamiento
   documentado: staff de soporte vs clientes del Portal, con RLS mediante
   `portal_is_support_staff()` / `portal_can_view_ticket()`; no existe
   aislamiento multi-tenant ni se afirma. En Fase 2.4 no se modificó RLS y no
   hubo validación real en base de datos ni staging (solo revisión estática).
   Si en el futuro se introduce multi-tenant, las tablas nuevas deberán recibir
   la clave organizacional y políticas equivalentes.
2. **Llamadas telefónicas (GoTo):** no se implementó captura/análisis en el MVP.
   No se verificó disponibilidad de API de grabaciones en el plan contratado;
   no se asume ni se inventa. El canal `phone` queda reservado en el modelo y
   la fuente `phone_call` devuelve error terminal controlado hasta habilitar la
   integración autorizada.
3. **No se ejecutó migración ni despliegue en producción.** Requiere
   autorización explícita y los pasos de `deployment.md`.
4. **La clasificación de comentarios por correo depende de que el remitente
   coincida con los datos del ticket.** Un remitente desconocido queda
   `unknown` y excluido (conservador).
5. **El copiloto no usa tool-calling libre:** recibe un contexto acotado de
   métricas + evidencia resumida para garantizar datos reales y trazables.

## Archivos principales

- Migración base: `supabase/migrations/20261229180000_customer_experience_intelligence.sql`
- Migración incluida en el commit `d90f011`, pendiente de aplicar en staging
  (Fases 2.2/2.4):
  `supabase/migrations/20261229210000_customer_experience_privacy_versioning.sql`
- Edge Functions: `supabase/functions/process-customer-interaction/index.ts`,
  `supabase/functions/intelligence-copilot/index.ts`
- Módulo compartido: `supabase/functions/_shared/customer-experience.ts`,
  extensión de `_shared/ai-proveedores.ts`
- Frontend: `src/components/intelligence-dashboard/*`,
  `src/services/customerExperienceService.ts`,
  `src/services/customerInteractionService.ts`,
  `src/hooks/useCustomerExperienceAnalytics.ts`,
  `src/hooks/useCustomerInteractionAnalysis.ts`,
  `src/hooks/useCustomerExperienceAlerts.ts`,
  `src/types/customerExperience.ts`
- Integraciones: `src/pages/Dashboard.tsx`,
  `src/pages/helpdesk/TicketDetail.tsx`,
  `src/components/settings/AiProvidersSettings.tsx`,
  `src/contexts/AuthContext.tsx`, `src/types/auth.ts`, `supabase/config.toml`
- Pruebas: `tests/customerExperience.test.ts`, `tests/sanitizacionIA.test.ts`
