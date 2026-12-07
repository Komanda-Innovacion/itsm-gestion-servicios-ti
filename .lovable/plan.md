# Plan: Asociar Tickets con Equipos del Inventario (Actualizado)

## Objetivo

Permitir asociar tickets con equipos activos del inventario para mantener un historial de problemas por equipo. La asociacion sera condicional segun la categoria del ticket y el filtrado de equipos dependera del cliente seleccionado.

---

## Logica de Negocio

### Categorias Excluidas (no requieren equipo)

Estas categorias NO mostraran el selector de equipo:

- Alta de usuario
- Baja De Usuario
- Consulta
- Consumibles
- Reportes

### Categorias que Requieren Equipo

El resto de categorias mostraran el campo "Equipo Afectado" con opciones:

- **N/A** - Cuando no aplica o no se identifica el equipo
- Lista de equipos activos (filtrado segun reglas especiales)

### Reglas de Filtrado de Equipos (NUEVA FUNCIONALIDAD)

| Cliente                 | Equipos Visibles                                                   |
| ----------------------- | ------------------------------------------------------------------ |
| tecnico.norte@ejemplo.com | **TODOS** los equipos activos de **TODAS** las unidades de negocio |
| tecnico.sur@ejemplo.com | **TODOS** los equipos activos de **TODAS** las unidades de negocio |
| Cualquier otro cliente  | Solo equipos activos de **SU** unidad de negocio                   |

---

## Cambios en Base de Datos

### 1. Nueva columna en tabla `tickets`

```sql
ALTER TABLE tickets
ADD COLUMN asset_id uuid REFERENCES assets(id) ON DELETE SET NULL;
```

### 2. Configuracion de categorias

```sql
ALTER TABLE ticket_categories
ADD COLUMN requires_asset boolean DEFAULT true;

-- Marcar las categorias excluidas
UPDATE ticket_categories
SET requires_asset = false
WHERE name IN ('Alta de usuario', 'Baja De Usuario', 'Consulta', 'Consumibles', 'Reportes');
```

### 3. Tabla de clientes con acceso global a equipos

Para hacer la solucion escalable y evitar hardcodear emails en el codigo:

```sql
-- Nueva columna en helpdesk_clients para marcar acceso global
ALTER TABLE helpdesk_clients
ADD COLUMN has_global_asset_access boolean DEFAULT false;

-- Marcar los clientes especiales
UPDATE helpdesk_clients
SET has_global_asset_access = true
WHERE email IN ('tecnico.norte@ejemplo.com', 'tecnico.sur@ejemplo.com');
```

Esta solucion permite:

- Agregar/quitar clientes con acceso global desde la configuracion
- No requiere cambios de codigo para modificar la lista
- Es auditable y facil de mantener

---

## Cambios en Frontend

### 1. Tipos TypeScript

**Archivo:** `src/types/helpdesk.ts`

```typescript
// Agregar a Ticket
asset_id?: string | null;
assets?: {
  id: string;
  serial_number: string;
  brand: string;
  model: string;
  description: string;
  equipment_types?: { name: string };
  business_units?: { name: string };
};

// Agregar a TicketCategory
requires_asset?: boolean;

// Agregar a HelpdeskClient
has_global_asset_access?: boolean;
```

### 2. Dialogo de Creacion de Ticket

**Archivo:** `src/components/helpdesk/CreateTicketDialog.tsx`

Cambios:

- Agregar estado `asset_id` al formData
- Agregar query para obtener categorias con `requires_asset`
- Agregar query dinamico para obtener equipos basado en:
  - Si cliente tiene `has_global_asset_access = true`: obtener TODOS los activos
  - Si no: filtrar por `business_unit_id` del cliente
- Mostrar selector solo si categoria seleccionada tiene `requires_asset = true`
- Selector con opciones: "N/A (No aplica)" + lista de equipos

```text
Flujo visual:
[Seleccionar Cliente]
    ↓
[Seleccionar Categoria]
    ↓ (si requires_asset = true)
[Selector: Equipo Afectado]
  - N/A (No aplica)
  - LAPTOP-HP-001 (Corporativo) ← mostrar unidad si acceso global
  - PC-DELL-002 (Almacen)
  ...
```

### 3. Servicio de Assets

**Archivo:** `src/services/assetService.ts`

Nueva funcion:

```typescript
export const fetchActiveAssetsByBusinessUnit = async (
  businessUnitId: string | null,
  hasGlobalAccess: boolean,
) => {
  let query = supabase
    .from("assets")
    .select(
      "id, serial_number, brand, model, description, equipment_types(name), business_units(name)",
    )
    .eq("status", "Activo")
    .order("brand");

  // Si NO tiene acceso global, filtrar por unidad de negocio
  if (!hasGlobalAccess && businessUnitId) {
    query = query.eq("business_unit_id", businessUnitId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data;
};
```

### 4. Sidebar del Ticket (Detalle)

**Archivo:** `src/components/helpdesk/TicketSidebar.tsx`

- Nueva seccion "Equipo Afectado" (visible solo si categoria requiere asset)
- Mostrar: Icono + Marca + Modelo + Serial
- Click para editar: abre popover con selector de equipos
- Logica de filtrado igual que en creacion

### 5. Pagina de Detalle del Ticket

**Archivo:** `src/pages/helpdesk/TicketDetail.tsx`

- Modificar query para incluir datos del asset:

```sql
assets:asset_id(id, serial_number, brand, model, description,
  equipment_types(name), business_units(name))
```

### 6. Servicio de Tickets

**Archivo:** `src/services/ticketCrudService.ts`

- Agregar `asset_id` en createTicket
- Agregar `asset_id` en updateTicket
- Incluir join con assets en fetchTicketById

---

## Flujo de Usuario

### Al Crear Ticket:

```text
1. Usuario selecciona CLIENTE
   ↓
2. Sistema obtiene:
   - business_unit_id del cliente
   - has_global_asset_access del cliente
   ↓
3. Usuario selecciona CATEGORIA
   ↓
4. Si categoria.requires_asset = true:
   ↓
   4a. Si cliente.has_global_asset_access = true:
       → Mostrar TODOS los equipos activos (con nombre de unidad)
   4b. Si no:
       → Mostrar solo equipos de la unidad del cliente
   ↓
5. Usuario selecciona equipo o "N/A"
```

### Al Editar Ticket (Sidebar):

```text
1. Click en seccion "Equipo Afectado"
   ↓
2. Sistema obtiene datos del cliente del ticket
   ↓
3. Aplicar misma logica de filtrado
   ↓
4. Guardar cambio automaticamente
```

---

## Estructura Visual

### Selector en Creacion/Edicion (cliente con acceso global):

```text
▼ Equipo Afectado
┌─────────────────────────────────────────┐
│ 🔍 Buscar equipo...                     │
├─────────────────────────────────────────┤
│ ○ N/A (No aplica)                       │
│ ○ HP LAPTOP 840G5 - SN123 (Corporativo) │
│ ○ DELL PC 7060 - SN456 (Almacen)        │
│ ○ EPSON L3150 - SN789 (Bucerias)        │
└─────────────────────────────────────────┘
```

### Selector en Creacion/Edicion (cliente normal):

```text
▼ Equipo Afectado
┌─────────────────────────────────────────┐
│ 🔍 Buscar equipo...                     │
├─────────────────────────────────────────┤
│ ○ N/A (No aplica)                       │
│ ○ HP LAPTOP 840G5 - SN123               │
│ ○ DELL PC 7060 - SN456                  │
└─────────────────────────────────────────┘
```

(Solo equipos de su unidad de negocio, sin mostrar nombre de unidad)

### Sidebar del Ticket:

```text
DETALLES
─────────────────────────
👤 Cliente: Juan Perez
🖥️ Equipo: HP 840G5 - SN123  ← NUEVO (click para editar)
⚠️ Prioridad: Media
🏷️ Categoria: Hardware
📅 Creado: 28 Ene 2026
👤 Asignado: Tecnico TI
```

---

## Archivos a Modificar

| Archivo                                          | Cambio                                                  |
| ------------------------------------------------ | ------------------------------------------------------- |
| `supabase/migrations/`                           | Nueva migracion con 3 cambios de esquema                |
| `src/types/helpdesk.ts`                          | Agregar campos a Ticket, TicketCategory, HelpdeskClient |
| `src/services/assetService.ts`                   | Nueva funcion fetchActiveAssetsByBusinessUnit           |
| `src/services/ticketCrudService.ts`              | Incluir asset_id en CRUD y joins                        |
| `src/components/helpdesk/CreateTicketDialog.tsx` | Agregar selector de equipo condicional                  |
| `src/components/helpdesk/TicketSidebar.tsx`      | Nueva seccion editable de equipo                        |
| `src/pages/helpdesk/TicketDetail.tsx`            | Incluir datos del asset en query                        |

---

## Ventajas de Esta Implementacion

1. **Escalable**: Nuevos clientes con acceso global se agregan desde BD sin cambiar codigo
2. **Auditable**: El flag `has_global_asset_access` es visible en la tabla de clientes
3. **Configurable**: Admins pueden cambiar el acceso desde la UI de gestion de clientes
4. **Rendimiento**: Los equipos se cargan bajo demanda cuando se selecciona cliente y categoria
5. **UX Clara**: Muestra nombre de unidad solo cuando es relevante (acceso global)

---

## Consideraciones Tecnicas

1. **Cache**: Usar React Query con staleTime apropiado para lista de equipos
2. **Busqueda**: Incluir filtro de busqueda en selector cuando hay muchos equipos
3. **Cambio de cliente**: Limpiar `asset_id` si se cambia el cliente
4. **Cambio de categoria**: Limpiar `asset_id` si nueva categoria no requiere asset
5. **Migracion de datos**: Tickets existentes tendran `asset_id = null` (comportamiento esperado)
