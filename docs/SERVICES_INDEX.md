# Índice de Servicios

Este documento proporciona una referencia rápida de todos los servicios y repositorios disponibles en el proyecto.

## Repositories (Capa de Datos)

| Repository                 | Tabla              | Descripción                           |
| -------------------------- | ------------------ | ------------------------------------- |
| `BaseRepository`           | -                  | Clase base con métodos CRUD genéricos |
| `ProfileRepository`        | `profiles`         | Gestión de perfiles de usuario        |
| `PurchaseRepository`       | `purchases`        | Gestión de compras y activos          |
| `HelpdeskClientRepository` | `helpdesk_clients` | Gestión de clientes de helpdesk       |

## Services (Lógica de Negocio)

### Autenticación

- `src/services/authService.ts` - Servicios de autenticación
- `src/hooks/useAuthOperations.ts` - Hooks de operaciones auth

### Helpdesk

- `src/services/ticketService.ts` - Tickets (CRUD, comentarios, adjuntos)
- `src/services/ticketCrudService.ts` - CRUD de tickets
- `src/services/ticketCommentService.ts` - Comentarios
- `src/services/ticketAttachmentService.ts` - Adjuntos
- `src/services/helpdeskClientService.ts` - Clientes helpdesk
- `src/services/helpdeskNewsService.ts` - Noticias
- `src/services/helpdeskAnalyticsService.ts` - Analytics
- `src/services/notificationService.ts` - Notificaciones
- `src/services/knowledgeArticleService.ts` - Artículos KB
- `src/services/predefinedResponseService.ts` - Respuestas predefinidas
- `src/services/satisfactionSurveyService.ts` - Encuestas
- `src/services/newsletterService.ts` - Newsletters

### Inventario

- `src/services/assetService.ts` - Activos
- `src/services/purchaseService.ts` - Compras
- `src/services/purchaseDataService.ts` - Datos de compras
- `src/services/purchaseStatsService.ts` - Estadísticas
- `src/services/purchaseAnalyticsService.ts` - Analytics
- `src/services/maintenanceService.ts` - Mantenimientos
- `src/services/supplierService.ts` - Proveedores
- `src/services/businessUnitService.ts` - Unidades de negocio
- `src/services/equipmentTypeService.ts` - Tipos de equipo

### Utilidades

- `src/services/profileService.ts` - Perfiles
- `src/services/fileUpload.ts` - Subida de archivos
- `src/services/newsletterService.ts` - Newsletters

## Patrón de Uso

### Importar un Repository

```typescript
import { profileRepository } from "@/repositories/ProfileRepository";
```

### Importar un Service

```typescript
import { ticketService } from "@/services/ticketService";
// o
import { ticketCrudService } from "@/services/ticketCrudService";
```

### Usar en Componentes

```typescript
// Con servicios
const { data } = useQuery(["tickets"], () => ticketService.fetchTickets());

// Con repositorios
const user = await profileRepository.findById(userId);
```

## Convenciones

- **Repositorios**: Clases con métodos de acceso a datos
- **Servicios**: Objetos con métodos de lógica de negocio
- **Hooks**: Funciones `use*` para lógica de UI
- **Tipos**: Interfaces en `src/types/`

## Actualizaciones Recientes

- `ecd3a68` - BaseRepository implementado
- `06a4852` - ticketService refactorizado
- `a567e28` - XSS corregido con DOMPurify
- `569f741` - Rate limiting implementado
