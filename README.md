# ITSM - IT System Manager

Sistema integral de gestión de activos tecnológicos, helpdesk y mantenimiento.

## Características

### Gestión de Activos

- Registro y seguimiento de equipos tecnológicos
- Estados: activo, mantenimiento, dado de baja
- Ubicaciones y asignaciones
- Historial de cambios

### Compras y Facturación

- Registro de compras con múltiples estados
- Adjunto de facturas (PDF/imágenes)
- Vinculación con activos
- Estados: pendiente, aprobado, rechazado, recibido

### Helpdesk

- Sistema de tickets con numeración automática (TCK-000001)
- Categorías: Soporte Técnico, Solicitud de Servicio, Incidente, Consulta, Mantenimiento
- Prioridades: baja, media, alta, crítica
- Comentarios internos/externos
- Adjuntos en tickets
- Base de conocimientos
- Noticias y comunicados

### Seguimiento de Toner

- Control de inventario de toners
- Estados: disponible, instalado, vacío
- Registro de instalaciones por área

### Mantenimiento

- Programación de mantenimiento preventivo
- Ejecución de tareas de mantenimiento
- Historial de mantenimiento
- Checklists personalizables

### Comunicación

- Newsletters masivos
- Encuestas de satisfacción
- Notificaciones push

### Estadísticas

- Dashboard con métricas clave
- Análisis de helpdesk
- Reportes de inventario y compras

## Tecnologías

- **Frontend**: React 18 + Vite + TypeScript
- **Estilos**: Tailwind CSS + shadcn/ui
- **Backend**: Supabase (PostgreSQL + Auth + Storage + Edge Functions)
- **Estado**: TanStack React Query
- **Rutas**: React Router v6
- **PWA**: Service Workers con Vite PWA

## Estructura del Proyecto

```
src/
├── components/     # Componentes reutilizables
├── contexts/      # Contextos de React (Auth)
├── hooks/         # Hooks personalizados
├── integrations/ # Configuración de Supabase
├── lib/           # Utilidades
├── pages/         # Páginas de la aplicación
│   ├── helpdesk/  # Módulo de helpdesk
│   └── maintenance/ # Módulo de mantenimiento
├── repositories/  # Patrón Repository
├── schemas/       # Esquemas de validación Zod
├── services/      # Servicios de datos
├── types/         # Tipos TypeScript
└── utils/         # Utilidades
```

## Requisitos

- Node.js 18+
- npm o yarn
- Cuenta de Supabase

## Instalación

```bash
# Instalar dependencias
npm install

# Iniciar servidor de desarrollo
npm run dev

# Construir para producción
npm run build
```

## Variables de Entorno

Crear archivo `.env` con:

```env
VITE_SUPABASE_URL=tu_supabase_url
VITE_SUPABASE_ANON_KEY=tu_supabase_anon_key
```

## Roles y Permisos

- **Admin**: Acceso completo a todas las funcionalidades
- **Usuario**: Acceso a dashboard, perfil, consultas, tickets
- **Cliente Helpdesk**: Acceso a crear y ver sus propios tickets

## Licencia

Privado - Todos los derechos reservados
