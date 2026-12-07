# Portal de Soporte TI (autoservicio para colaboradores/clientes)

Implementación del portal de autoservicio integrado al ITSM existente, sin
duplicar el Help Desk, la Base de Conocimiento ni la autenticación.

## Alcance

| Módulo           | Qué se implementó                                                                                                                                                                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Centro de Ayuda  | Artículos `publicado` + `es_publico`, búsqueda, filtro por categoría, valoración útil/no útil y vista de artículo.                                                                                                                                  |
| Mis solicitudes  | Lista de tickets del cliente autenticado (RLS a nivel DB), indicador "Esperando tu respuesta" y detalle con conversación + adjuntos (reutiliza `TicketComments`/`TicketAttachments`).                                                               |
| Nueva solicitud  | Formulario guiado (zod + react-hook-form) con campos por categoría (`requires_asset`), activos **solo de su sucursal**, evidencias — creación SIEMPRE vía Edge `create-portal-ticket`.                                                              |
| Asistente IA     | Edge `ai-portal-chat`: RAG filtrado a contenido autorizado para el portal, sesiones multi-turno, fuentes citadas, guardas de seguridad, límite por hora y escala a ticket con borrador precargado.                                                  |
| Analítica        | RPC `portal_analytics_summary()`, página en Configuración → IA → «Portal de Soporte» y `/portal/analitica` (solo admin).                                                                                                                            |
| Cierre del ciclo | Chat → pregunta "¿Funcionó?" (desenlace declarado); si no, "Crear solicitud con este diagnóstico". Al cerrar un ticket: "Convertir en Conocimiento" ahora crea `knowledge_articles` (borrador revisable por admin + flag de visibilidad en portal). |

## Decisiones de arquitectura (cerradas)

1. **Público del portal**: solo filas existentes en `helpdesk_clients`.
   La identidad (cliente + sucursal) se deriva del email del JWT — nunca del
   navegador. Si el email no tiene fila de cliente, el usuario ve el Centro de
   Ayuda pero la creación/consulta de solicitudes está bloqueada.
2. **Seguridad en DB (no en el navegador)**: RLS con funciones
   `SECURITY DEFINER` (`portal_client_id`, `portal_can_view_ticket`, etc.).
   Los no técnicos solo ven/comentan/adjuntan tickets propios; los comentarios
   `is_internal` jamás son visibles a clientes; el bucket de adjuntos pasó a
   privado con URLs firmadas de 1 h.
3. **IA**: conviven el asistente interno (`ai-chat`) y el del portal
   (`ai-portal-chat`). El portal NUNCA recupera tickets internos ni
   `search_tickets_for_ai`; solo documentos ligados a artículos
   `publicado + es_publico`, o con `metadata.portal_publico = true`
   (procedimientos internos aprobados).

## Estado de ciclo de vida de artículos (`knowledge_articles`)

- Nuevo `estado`: `borrador | en_revision | publicado | archivado`
  (trigger `knowledge_articles_estado_sync` mantiene `published` derivado).
- `es_publico` autoriza su aparición en el portal.
- `fecha_publicacion` / `ultima_revision` automáticos.

## Desenlaces de la analítica (definiciones ancladas)

| Estado       | Definición                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------ |
| `resuelta`   | El colaborador confirmó que la solución funcionó.                                          |
| `escalada`   | La conversación terminó en un ticket del Help Desk.                                        |
| `abandonada` | Sigue activa y su último mensaje tiene más de 3 días (calculada en consulta; no hay cron). |
| `activa`     | En curso.                                                                                  |

Dejar de responder NO cuenta como solución.

## Despliegue

Estado: **desplegado a producción** (2026-10-22). Comandos usados:

```bash
# 1. Migración (RLS severo; revisar el diff antes) — aplicada
supabase db push

# 2. Desplegar las funciones nuevas — hecho (create-portal-ticket + ai-portal-chat)
supabase functions deploy create-portal-ticket
supabase functions deploy ai-portal-chat

# 3. Regenerar tipos (después del push) — hecho
supabase gen types typescript --schema public --linked \
  > src/integrations/supabase/types.ts
# (portalDb.ts retirado; portalService/portalChatService/PortalAnalytics usan el cliente tipado)

# 4. Probar RLS (no liberar sin esto)
psql "$SUPABASE_DB_URL" -f docs/portal_rls_test.sql

# 5. (Opcional) Valores de IA en knowledge_config:
#    portal_max_mensajes_hora=20, portal_limite_contexto=5, portal_confianza_minima=0.5
```

Notas de despliegue:

- `OPENROUTER_API_KEY` y `SUPABASE_SERVICE_ROLE_KEY` ya deben existir en los
  secrets de las funciones (se reutilizan; no se hardcodean).
- El bucket `ticket-attachments` pasa a **privado** al aplicar la migración:
  los enlaces históricos públicos dejan de resolver la imagen sin sesión; el
  frontend ya usa `getDownloadUrl()` (URL firmada 1 h) en ambos backends
  (Supabase y Cloudinary).
- El bucket es privado: la carga del portal viaja por la
  Edge `create-portal-ticket` con validación; el portal NO sube directamente
  desde el navegador.

## Pruebas de seguridad (SQL)

`docs/portal_rls_test.sql` — escenarios: aislamiento horizontal de tickets
(anti-IDOR), invisibilidad de comentarios internos, inserción de comentarios en
ticket ajeno (debe fallar), tareas internas ocultas a clientes, artículos no
públicos invisibles, aislamiento de chat y restricción de la analítica a admin.

## Archivos

Migración: `supabase/migrations/20261022000001_portal_de_soporte.sql`

Funciones nuevas: `supabase/functions/create-portal-ticket/`,
`supabase/functions/ai-portal-chat/`.

Frontend nuevo: `src/pages/portal/*` (Inicio, CentroAyuda, MisSolicitudes,
NuevaSolicitud, PortalTicketDetail, PortalChat, PortalAnalytics),
`src/services/portalService.ts`, `src/services/portalChatService.ts`,
`src/services/portalDb.ts`, `src/schemas/portalSchemas.ts`,
`src/hooks/usePortalIdentity.ts`, `src/hooks/useAttachmentUrls.ts`,
`src/components/portal/PortalBadges.tsx`, `tests/portal.test.ts`.

Modificados: `src/App.tsx` (rutas `/portal/*`), `AppSidebar` (grupo «Portal de
Soporte»), `ticketAttachmentService` (URLs firmadas), `ticketCommentService`
(auto-asignación solo para staff), `knowledgeArticleService` (mapeo
`estado`/`published`), `CreateArticleDialog` (prefill + `es_publico`),
`ConvertToKnowledgeDialog` (crea `knowledge_articles` con borrador revisable).

## Pendientes / mejoras futuras

- Resumen IA del borrador al cerrar ticket hoy usa plantilla determinista con
  contenido del ticket; puede potenciarse con `ai-chat` (el botón «Generar con
  IA» del diálogo ya existe).
- Clasificación sugerida por IA en el formulario del portal (el hook interno
  `useTicketClassification` está disponible).
- Cron de limpieza de sesiones de chat antiguas (>90 días) si se decide
  retención obligatoria.
- Tipos generados (`src/integrations/supabase/types.ts`) regenerados tras el
  despliegue; el helper temporal `portalDb.ts` fue retirado y los servicios
  del portal usan ya el cliente tipado.
