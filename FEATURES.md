# ITSM - Gestión de Servicios de TI - Features

Documento técnico detallado con todas las funcionalidades del sistema.

## Índice

1. [Visión General](#1-visión-general)
2. [Módulos del Sistema](#2-módulos-del-sistema)
3. [Arquitectura Técnica](#3-arquitectura-técnica)
4. [Servicios y APIs](#4-servicios-y-apis)
5. [Base de Datos](#5-base-de-datos)
6. [Componentes UI](#6-componentes-ui)
7. [Edge Functions](#7-edge-functions)

---

## 1. Visión General

**ITSM (Gestión de Servicios de TI)** es un sistema ITSM (IT Service Management) para la organización que integra:

- **Helpdesk**: Sistema de tickets con clasificación IA, comentarios, adjuntos, base de conocimientos
- **Asset Management**: Inventario de equipos, mantenimiento preventivo/correctivo
- **Toner Tracking**: Control de toner/impresoras por unidad de negocio
- **Purchases**: Gestión de compras y facturas CFDI
- **Newsletters**: Distribución de boletines internos
- **Estadísticas**: Dashboard con KPIs operacionales y analytics avanzado

### Tecnologías

| Capa           | Tecnología                                           |
| -------------- | ---------------------------------------------------- |
| Frontend       | React 18 + TypeScript + Vite                         |
| UI             | Tailwind CSS + shadcn/ui (Radix UI) + Lucide React   |
| Estado         | TanStack React Query v5 + React Hook Form + Zod      |
| Gráficos       | Recharts + Tiptap (Editor Rich Text)                 |
| Routing        | React Router DOM v6                                  |
| Backend        | Supabase (PostgreSQL, Auth, Storage, Edge Functions) |
| Email          | Resend (envío + recepción inbound)                   |
| Notificaciones | Web Push (VAPID)                                     |
| Testing        | Vitest + Playwright + Storybook                      |

---

## 2. Módulos del Sistema

### 2.1 Helpdesk

**Tickets**

- Sistema de tickets con numeración automática (TCK-000001)
- Categorías: Soporte Técnico, Solicitud de Servicio, Incidente, Consulta, Mantenimiento
- Prioridades: baja, media, alta, crítica
- Estados: nuevo, abierto, en_progreso, pendiente, resuelto, cerrado
- Comentarios internos/externos
- Adjuntos en tickets
- Sistema de clasificación con IA (OpenRouter API)
- Base de conocimientos (knowledge_articles)
- Noticias y comunicados (helpdesk_news)
- Filtros por estado, categoría, prioridad, fecha, asignatario

**Páginas**: `Tickets.tsx`, `TicketDetail.tsx`, `Knowledge.tsx`, `News.tsx`

### 2.2 Asset Management

**Activos**

- Registro y seguimiento de equipos tecnológicos
- Estados: activo, mantenimiento, dado de baja
- Ubicaciones y asignaciones
- Historial de cambios
- Vinculación con compras

**Páginas**: `AssetLookup.tsx`, `AssetForm.tsx`

### 2.3 Compras y Facturación

**Compras**

- Registro de compras con múltiples estados
- Estados: pendiente, aprobada, rechazada, recibida
- Adjunto de facturas (PDF/imágenes)
- Vinculación con activos

**Facturas**

- Trazabilidad de facturas TI → Administración
- Estados: registrada, validada, pendiente_entrega, entrega, confirmada
- Lectura automática de CFDI (XML/PDF)
- Historial de cambios
- Entregas entre usuarios

**Páginas**: `PurchaseLookup.tsx`, `PurchaseForm.tsx`, `FacturasLookup.tsx`, `FacturaDetail.tsx`

### 2.4 Seguimiento de Toner

- Control de inventario de toners
- Estados: disponible, instalado, vacío
- Registro de instalaciones por área
- Métricas de eficiencia

**Páginas**: `TonerTracking.tsx`, `TonerConsultation.tsx`

### 2.5 Mantenimiento

- Programación de mantenimiento preventivo
- Ejecución de tareas de mantenimiento
- Historial de mantenimiento
- Checklists personalizables

**Páginas**: `MaintenanceSchedule.tsx`, `MaintenanceExecution.tsx`

### 2.6 Comunicación

- Newsletters masivos
- Encuestas de satisfacción
- Notificaciones push
- Feedback de newsletters

**Páginas**: `Newsletters.tsx`, `NewsletterDetail.tsx`, `SatisfactionSurvey.tsx`

### 2.7 Estadísticas

**Dashboard**

- Métricas operacionales
- Análisis de helpdesk
- Reportes de inventario y compras

**Gráficos BI (Fase 14)**

- TicketHeatmapCard - Heatmap día×hora
- HelpdeskFunnelCard - Embudo de resolución
- UBComparisonRadarCard - Comparación por UB
- TicketStatusEvolutionCard - Stacked Area Chart
- RankingsCard - Top/Bottom rankings
- SLAGaugeCard - Indicadores SLA
- InvestmentTreemapCard - Inversión por UB
- CostVolumeUptimeBubbleCard - Bubble Chart
- SatisfactionLikertCard - Escala Likert

**Página**: `Statistics.tsx`

---

## 3. Arquitectura Técnica

### Estructura de Proyecto

```
src/
├── components/
│   ├── ui/              # Componentes shadcn/ui
│   ├── dashboard/        # KPIs y gráficos
│   ├── helpdesk/         # Componentes de tickets
│   ├── toner/           # Tracking de toner
│   ├── purchases/      # Componentes de compras
│   ├── profile/         # Perfil de usuario
│   ├── settings/        # Configuración
│   └── common/          # Componentes compartidos
├── pages/
│   ├── helpdesk/        # Módulo helpdesk
│   ├── maintenance/     # Módulo mantenimiento
│   └── *.tsx           # Páginas principales
├── services/            # Lógica de negocio
├── hooks/              # Custom hooks
├── utils/               # Utilidades
├── types/              # TypeScript types
├── repositories/       # Patrón Repository
├── contexts/          # React Context
├── integrations/      # Supabase client
└── lib/              # Shared utilities
```

### Nomenclatura

| Tipo                | Convención           | Ejemplo            |
| ------------------- | -------------------- | ------------------ |
| Componentes React   | PascalCase           | `TicketDetail.tsx` |
| Funciones/Variables | camelCase            | `getTickets()`     |
| Constantes          | UPPER_SNAKE_CASE     | `MAX_FILE_SIZE`    |
| Servicios           | PascalCase + Service | `ticketService.ts` |

---

## 4. Servicios y APIs

### 4.1 Helpdesk Services

| Servicio                         | Función                 |
| -------------------------------- | ----------------------- |
| `ticketService.ts`               | CRUD básico de tickets  |
| `ticketCrudService.ts`           | Operaciones avanzadas   |
| `ticketCommentService.ts`        | Comentarios             |
| `ticketAttachmentService.ts`     | Adjuntos                |
| `ticketClassificationService.ts` | Clasificación IA        |
| `ticketCategoryService.ts`       | Categorías              |
| `ticketTaskService.ts`           | Tareas                  |
| `predefinedResponseService.ts`   | Respuestas predefinidas |
| `helpdeskClientService.ts`       | Clientes helpdesk       |
| `helpdeskNewsService.ts`         | Noticias                |
| `knowledgeArticleService.ts`     | Base de conocimientos   |
| `satisfactionSurveyService.ts`   | Encuestas CSAT          |
| `helpdeskAnalyticsService.ts`    | Analytics BI            |

### 4.2 Asset Services

| Servicio                  | Función         |
| ------------------------- | --------------- |
| `assetService.ts`         | CRUD de activos |
| `equipmentTypeService.ts` | Tipos de equipo |

### 4.3 Purchase Services

| Servicio                      | Función         |
| ----------------------------- | --------------- |
| `purchaseService.ts`          | CRUD de compras |
| `purchaseStatsService.ts`     | Estadísticas    |
| `purchaseAnalyticsService.ts` | Analytics       |
| `purchaseDataService.ts`      | Datos辅助       |
| `facturaService.ts`           | Facturas CFDI   |
| `supplierService.ts`          | Proveedores     |

### 4.4 Toner Services

| Servicio                   | Función      |
| -------------------------- | ------------ |
| `tonerTrackingService.ts`  | Tracking     |
| `tonerStatsService.ts`     | Estadísticas |
| `tonerAnalyticsService.ts` | Analytics    |

### 4.5 Other Services

| Servicio                    | Función              |
| --------------------------- | -------------------- |
| `businessUnitService.ts`    | Unidades de negocio  |
| `profileService.ts`         | Perfiles de usuario  |
| `newsletterService.ts`      | Newsletters          |
| `notificationService.ts`    | Notificaciones       |
| `maintenanceService.ts`     | Mantenimiento        |
| `sessionSecurityService.ts` | Seguridad de sessión |

---

## 5. Base de Datos

### 5.1 Tablas Principales

| Tabla                         | Descripción             |
| ----------------------------- | ----------------------- |
| `profiles`                    | Perfiles de usuarios    |
| `business_units`              | Unidades de negocio     |
| `locations`                   | Ubicaciones             |
| `equipment_types`             | Tipos de equipo         |
| `assets`                      | Inventario de activos   |
| `tickets`                     | Tickets de helpdesk     |
| `ticket_comments`             | Comentarios             |
| `ticket_attachments`          | Adjuntos                |
| `ticket_categories`           | Categorías              |
| `knowledge_articles`          | Base de conocimientos   |
| `helpdesk_news`               | Noticias                |
| `purchases`                   | Compras                 |
| `suppliers`                   | Proveedores             |
| `facturas`                    | Facturas                |
| `factura_historial`           | Historial de facturas   |
| `toner_tracking`              | Tracking de toner       |
| `maintenance_tasks`           | Tareas de mantenimiento |
| `newsletters`                 | Newsletters             |
| `newsletter_subscribers`      | Suscriptores            |
| `ticket_satisfaction_surveys` | Encuestas CSAT          |

### 5.2 Edge Functions

| Function                    | Función                      |
| --------------------------- | ---------------------------- |
| `send-ticket-email`         | Envío de emails              |
| `receive-ticket-email`      | Recepción de emails          |
| `send-factura-notification` | Notificaciones de facturas   |
| `confirm-factura-reception` | Confirmación de recepción    |
| `send-push-notification`    | Push notifications           |
| `cleanup-anomalous-tickets` | Limpieza de tickets anómalos |

---

## 6. Componentes UI

### 6.1 Componentes shadcn/ui

- `button`, `card`, `dialog`, `dropdown-menu`
- `input`, `textarea`, `select`
- `table`, `tabs`, `badge`
- `avatar`, `calendar`, `popover`
- `sheet`, `skeleton`, `switch`
- `tooltip`, `toast`, `progress`

### 6.2 Componentes Dashboard

| Componente                   | Tipo   | Descripción              |
| ---------------------------- | ------ | ------------------------ |
| `StatCards`                  | KPIs   | Tarjetas de estadísticas |
| `DateRangeSelector`          | Filtro | Selector de fechas       |
| `EquipmentByTypeCard`        | Pie    | Equipos por tipo         |
| `EquipmentByBusinessCard`    | Bar    | Equipos por UB           |
| `MonthlyPurchasesByBUCard`   | Line   | Compras mensuales        |
| `MonthlyInvestmentTrendCard` | Area   | Tendencia de inversión   |
| `InvestmentTreemapCard`      | Bar    | Inversión por UB         |

### 6.3 Componentes Helpdesk

| Componente                  | Tipo    | Descripción       |
| --------------------------- | ------- | ----------------- |
| `TicketHeatmapCard`         | Heatmap | Día×hora          |
| `HelpdeskFunnelCard`        | Funnel  | Embudo            |
| `UBComparisonRadarCard`     | Radar   | Comparación UB    |
| `TicketStatusEvolutionCard` | Area    | Evolución estados |
| `RankingsCard`              | Table   | Rankings          |
| `SLAGaugeCard`              | Gauge   | Indicadores SLA   |
| `SatisfactionLikertCard`    | Bar     | Escala Likert     |

---

## 7. Edge Functions

### 7.1 send-ticket-email

Envía notificaciones por email cuando:

- Se crea un nuevo ticket
- Se asigna un ticket a un agente
- Se cambia el estado del ticket
- Se recibe un comentario de cliente

```typescript
// Trigger: PostgreSQL
// ENV: RESEND_API_KEY, PUBLIC_SITE_URL
```

### 7.2 receive-ticket-email

Procesa emailsentrantes para crear tickets automáticamente:

- Parsea el cuerpo del email
- Extrae datos del cliente desde el email
- Clasifica con IA (OpenRouter)
- Genera número de ticket

```typescript
// Trigger: Resend Inbound
// ENV: OPENROUTER_API_KEY, RESEND_API_KEY
```

### 7.3 send-push-notification

Envía notificaciones push a usuarios:

- Consulta suscripciones de VAPID
- Genera payload cifrado
- Envía a endpoint de push

```typescript
// Trigger: PostgreSQL
// ENV: VAPID_PRIVATE_KEY, VAPID_EMAIL
```

---

## 8. Variables de Entorno

```env
VITE_SUPABASE_URL=https://xxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=xxxxx
VITE_PUBLIC_SITE_URL=https://xxxxx.vercel.app

# Edge Functions (Supabase Secrets)
RESEND_API_KEY=re_xxxxx
OPENROUTER_API_KEY=sk-or-xxxxx
VAPID_PUBLIC_KEY=xxxxx
VAPID_PRIVATE_KEY=xxxxx
VAPID_EMAIL=mailto:xxxxx
```

---

## 9. Roles y Permisos

| Rol                  | Permisos                                    |
| -------------------- | ------------------------------------------- |
| **Admin**            | Acceso completo a todas las funcionalidades |
| **Usuario**          | Dashboard, perfil, consultas, tickets       |
| **Cliente Helpdesk** | Crear y ver sus propios tickets             |

---

## 10. Roadmap

El proyecto sigue un roadmap faseado documentado en `roadmap.md`.

### Fases Completadas

- **Fase 1-4**: Performance, Accesibilidad, Seguridad, UI/UX
- **Fase 6**: Asignación de Tickets
- **Fase 7**: AI + UX Improvements
- **Fase 8**: Control de Facturas
- **Fase 9**: Integración Compras ↔ Facturas
- **Fase 12**: PWA y Notificaciones Push
- **Fase 14**: Business Intelligence y Analytics

### Fases Pendientes

- **Fase 10**: Eliminar Lovable
- **Fase 11**: Auditoría de Seguridad
- **Fase 13**: Asistente Virtual (Ctrl+K)
