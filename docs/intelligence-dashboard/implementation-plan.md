# Plan de implementación

Rama: `feature/komanda-intelligence-dashboard` (creada desde `main` sin tocar
los cambios IMAP pendientes de otras ramas).

## Entrega A — Auditoría y arquitectura (completada)

- Revisión de Dashboard, Help Desk, correo Resend/IMAP, proveedores IA, Auth,
  RLS y migraciones.
- Inventario de recursos reutilizables y flujos reales documentado en
  `architecture.md`.
- Limitación registrada: no existe multiorganización en el esquema actual.

## Entrega B — Base de Customer Experience (completada en repo)

- Migración `20261229180000_customer_experience_intelligence.sql`:
  tablas, índices, constraints, funciones de clasificación, triggers, cola
  durable, RLS, privilegios, auditoría de alertas, vista y RPCs de métricas,
  configuración IA inicial y cron opcional.
- Tipos frontend en `src/types/customerExperience.ts`.
- Servicios de lectura `customerExperienceService.ts` y
  `customerInteractionService.ts`.

## Entrega C — Motor IA y cola (completada en repo)

- Extensión de `_shared/ai-proveedores.ts`: ámbito `experiencia`, fallback
  explícito, temperatura/tokens/timeout acotados.
- Módulo `_shared/customer-experience.ts`: prompt, redacción, extracción JSON,
  validación semántica, derivación de alertas, sanitización de errores.
- Edge Function `process-customer-interaction`: claim atómico, lectura de
  contenido, Zod, validación, fallback, guardado transaccional.
- Configuración UI en `AiProvidersSettings.tsx`.

## Entrega D — Integración con comunicaciones (completada en repo)

- Triggers en `ticket_comments` (insert/update/delete) y `tickets`
  (insert/update de descripción) → interacción + trabajo.
- Correo Resend/IMAP y comentarios web/portal cubiertos sin modificar su lógica
  crítica.
- Exclusión de internos/sistema/desconocidos.
- Timeline en detalle del ticket: `TicketSentimentTimeline`.

## Entrega E — Dashboard inteligente (completada en repo)

- `IntelligenceDashboardHome` integrado en `Dashboard.tsx`.
- Resumen ejecutivo de experiencia, salud operativa reutilizada, distribución,
  tendencia, calidad comunicativa, tickets en riesgo, centro de alertas y
  timeline.
- Filtros globales de experiencia: periodo, cliente, sucursal, agente, canal,
  sentimiento y riesgo.

## Entrega F — Copiloto (completada en repo)

- Edge Function `intelligence-copilot` y componente `IntelligenceCopilot`.
- Preguntas sugeridas del prompt maestro, respuesta con periodo, registros,
  cobertura, evidencia y limitaciones.

## Entrega G — Calidad y validación

- Pruebas unitarias en `tests/customerExperience.test.ts` (ver `testing.md`).
- Pruebas unitarias de contrato, configuración y alertas ejecutadas (33/33 en
  los archivos relacionados).
- Migración validada en PostgreSQL 16 efímero con pruebas funcionales de
  clasificación, cola, reintentos, edición y RPCs de métricas.
- Typecheck filtrado de archivos tocados sin errores; build de producción
  exitoso; lint sin errores en archivos nuevos (existen 2 errores y errores de
  tipos preexistentes en módulos ajenos).
- Pendiente de autorización humana: aplicar migración y desplegar Edge
  Functions en producción; ejecutar pruebas RLS contra base real;
  configurar secretos de Vault para el cron.

## Archivos creados

- `supabase/migrations/20261229180000_customer_experience_intelligence.sql`
- `supabase/functions/process-customer-interaction/index.ts`
- `supabase/functions/intelligence-copilot/index.ts`
- `supabase/functions/_shared/customer-experience.ts`
- `tests/customerExperience.test.ts`
- `src/types/customerExperience.ts`
- `src/services/customerExperienceService.ts`
- `src/services/customerInteractionService.ts`
- `src/hooks/useCustomerExperienceAnalytics.ts`
- `src/hooks/useCustomerInteractionAnalysis.ts`
- `src/hooks/useCustomerExperienceAlerts.ts`
- `src/components/intelligence-dashboard/CommunicationFilters.tsx`
- `src/components/intelligence-dashboard/CustomerExperienceOverview.tsx`
- `src/components/intelligence-dashboard/SentimentDistribution.tsx`
- `src/components/intelligence-dashboard/SentimentTrendChart.tsx`
- `src/components/intelligence-dashboard/CommunicationQuality.tsx`
- `src/components/intelligence-dashboard/CustomerRiskList.tsx`
- `src/components/intelligence-dashboard/ExperienceAlerts.tsx`
- `src/components/intelligence-dashboard/InteractionEvidenceDialog.tsx`
- `src/components/intelligence-dashboard/TicketSentimentTimeline.tsx`
- `src/components/intelligence-dashboard/IntelligenceCopilot.tsx`
- `src/components/intelligence-dashboard/IntelligenceDashboardHome.tsx`
- `docs/intelligence-dashboard/*.md`

## Archivos modificados

- `supabase/functions/_shared/ai-proveedores.ts`
- `supabase/config.toml`
- `src/contexts/AuthContext.tsx`
- `src/types/auth.ts`
- `src/pages/Dashboard.tsx`
- `src/pages/helpdesk/TicketDetail.tsx`
- `src/components/settings/AiProvidersSettings.tsx`

## Decisiones pendientes / fases futuras

1. Autorización para aplicar migración y desplegar funciones.
2. Verificar acceso API de GoTo y condiciones legales para grabaciones antes
   de implementar canal `phone`.
3. Definir política de retención formal y job de purga.
4. Evaluar backfill histórico controlado (`encolar_interacciones_historicas`)
   con presupuesto de tokens aprobado.
5. Si se introduce multi-tenant, agregar `organization_id` y RLS por
   organización.
