# SPEC: Sistema de Notificaciones de Usuarios

## Objetivo

Permitir notificar a usuarios del sistema a través de múltiples canales (in-app, email, push) para mantenerlos informados sobre eventos importantes, alertas del sistema, y actualizaciones relevantes.

---

## Estado Actual

Ya existe un sistema de notificaciones vinculado a tickets (`ticket_notifications`) que incluye:

- Notificaciones en-app con Realtime
- Notificaciones push Web
- Notificaciones por email

Este spec extiende esa funcionalidad para crear un **sistema de notificaciones general** que puede ser usado por cualquier módulo del sistema.

---

## Casos de Uso

1. **Alertas del sistema**: Mantenimiento programado, actualizaciones, errores críticos
2. **Notificaciones de inventario**: Stock bajo, equipos próximos a vencer, asignaciones
3. **Notificaciones de helpdesk**: Recordatorios, escalaciones, encuestas pendientes
4. **Notificaciones administrativas**: Reportes generados, tareas asignadas, aprobaciones

---

## Cambios en Base de Datos

### 1. Nueva tabla `user_notifications`

```sql
CREATE TABLE user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
  type varchar(50) NOT NULL,
  title varchar(255) NOT NULL,
  message text NOT NULL,
  channel varchar(20)[] DEFAULT ARRAY['in_app'],
  priority varchar(20) DEFAULT 'normal',
  link varchar(500),
  metadata jsonb DEFAULT '{}',
  sent_at timestamp with time zone,
  read_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now()
);

CREATE INDEX idx_user_notifications_user_id ON user_notifications(user_id);
CREATE INDEX idx_user_notifications_read ON user_notifications(user_id, read_at);
CREATE INDEX idx_user_notifications_type ON user_notifications(type);
```

### 2. Tipos de notificación

| Tipo           | Descripción                  | Canales por defecto |
| -------------- | ---------------------------- | ------------------- |
| `system_alert` | Alertas del sistema          | in_app, email       |
| `inventory`    | Notificaciones de inventario | in_app, email       |
| `reminder`     | Recordatorios                | in_app              |
| `approval`     | Aprobaciones pendientes      | in_app, email       |
| `report`       | Reportes generados           | in_app, email       |
| `general`      | Notificaciones generales     | in_app              |

### 3. Canales disponibles

- `in_app` - Notificación en la UI
- `email` - Envío por email
- `push` - Notificación push Web

---

## Cambios en Frontend

### 1. Tipos TypeScript

**Archivo:** `src/types/notifications.ts`

```typescript
export interface UserNotification {
  id: string;
  user_id: string;
  type: "system_alert" | "inventory" | "reminder" | "approval" | "report" | "general";
  title: string;
  message: string;
  channel: ("in_app" | "email" | "push")[];
  priority: "low" | "normal" | "high" | "urgent";
  link?: string;
  metadata?: Record<string, unknown>;
  sent_at?: string;
  read_at?: string | null;
  created_at: string;
}

export interface CreateNotificationInput {
  user_id: string;
  type: UserNotification["type"];
  title: string;
  message: string;
  channel?: UserNotification["channel"];
  priority?: UserNotification["priority"];
  link?: string;
  metadata?: Record<string, unknown>;
}
```

### 2. Servicio de Notificaciones

**Archivo:** `src/services/userNotificationService.ts`

```typescript
import { supabase } from "@/lib/supabase";
import type { UserNotification, CreateNotificationInput } from "@/types/notifications";

export const createNotification = async (input: CreateNotificationInput) => {
  const { data, error } = await supabase
    .from("user_notifications")
    .insert({
      ...input,
      channel: input.channel || ["in_app"],
      priority: input.priority || "normal",
      sent_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) throw error;
  return data;
};

export const getUserNotifications = async (userId: string, limit = 50) => {
  const { data, error } = await supabase
    .from("user_notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data as UserNotification[];
};

export const getUnreadCount = async (userId: string) => {
  const { count, error } = await supabase
    .from("user_notifications")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);

  if (error) throw error;
  return count || 0;
};

export const markAsRead = async (notificationId: string) => {
  const { error } = await supabase
    .from("user_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId);

  if (error) throw error;
};

export const markAllAsRead = async (userId: string) => {
  const { error } = await supabase
    .from("user_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("read_at", null);

  if (error) throw error;
};

export const deleteNotification = async (notificationId: string) => {
  const { error } = await supabase.from("user_notifications").delete().eq("id", notificationId);

  if (error) throw error;
};
```

### 3. Hook de Notificaciones

**Archivo:** `src/hooks/useUserNotifications.ts`

```typescript
import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import {
  getUserNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
} from "@/services/userNotificationService";
import type { UserNotification } from "@/types/notifications";

export const useUserNotifications = () => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [notifs, count] = await Promise.all([
        getUserNotifications(user.id),
        getUnreadCount(user.id),
      ]);
      setNotifications(notifs);
      setUnreadCount(count);
    } catch (error) {
      console.error("Error fetching notifications:", error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel("user_notifications")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "user_notifications",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          setNotifications((prev) => [payload.new as UserNotification, ...prev]);
          setUnreadCount((prev) => prev + 1);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const handleMarkAsRead = async (notificationId: string) => {
    await markAsRead(notificationId);
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, read_at: new Date().toISOString() } : n)),
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
  };

  const handleMarkAllAsRead = async () => {
    if (!user) return;
    await markAllAsRead(user.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, read_at: new Date().toISOString() })));
    setUnreadCount(0);
  };

  return {
    notifications,
    unreadCount,
    loading,
    markAsRead: handleMarkAsRead,
    markAllAsRead: handleMarkAllAsRead,
    refresh: fetchNotifications,
  };
};
```

### 4. Componente de Notificaciones (Dropdown)

**Archivo:** `src/components/notifications/NotificationsDropdown.tsx`

```
Componentes:
- NotificationsDropdown.tsx (principal)
- NotificationItem.tsx (cada item)
- NotificationBadge.tsx (badge con count)
```

Funcionalidades:

- Lista de notificaciones con scroll
- Indicador de leídas/no leídas
- Click para marcar como leída
- Click en notificación para navegar (si tiene link)
- "Marcar todo como leído" button
- Indicador de prioridad (color)
- Tiempo relativo (hace 5 min, hace 1 hora)

### 5. Panel de Notificaciones

**Archivo:** `src/pages/notifications/NotificationsPage.tsx`

```
- Lista completa de notificaciones
- Filtros por tipo, fecha, estado
- Búsqueda
- Paginación
- Configuración de preferencias
```

---

## Edge Functions (Opcional)

### Notificaciones por Email

**Archivo:** `supabase/functions/send-user-notification-email/`

```typescript
Deno.serve(async (req) => {
  const { user_id, title, message, email } = await req.json();

  // Usar Resend para enviar email
  const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

  await resend.emails.send({
    from: "TechPulse <notificaciones@techpulse.io>",
    to: email,
    subject: title,
    html: `<p>${message}</p>`,
  });

  return Response.json({ success: true });
});
```

---

## UI/UX

### Badge en Header

```
┌─────────────────────────────────────┐
│ 🔔 (3)  TechPulse          [Admin] │
└─────────────────────────────────────┘
         ↓ click
┌─────────────────────────────────────┐
│ Notificaciones          ✓ Marcar todo│
├─────────────────────────────────────┤
│ 🔴 URGENTE: Stock bajo en Laptop    │
│   Hace 5 minutos                    │
├─────────────────────────────────────┤
│ 🔵 Recordatorio: Ticket #1234      │
│   Hace 1 hora                        │
├─────────────────────────────────────┤
│ ✓ Mantenimiento programado          │
│   Ayer                              │
└─────────────────────────────────────┘
```

### Colores por Prioridad

- `urgent`: rojo (#ef4444)
- `high`: naranja (#f97316)
- `normal`: azul (#3b82f6)
- `low`: gris (#6b7280)

---

## Archivos a Modificar

| Archivo                                   | Cambio                           |
| ----------------------------------------- | -------------------------------- |
| `supabase/migrations/`                    | Nueva tabla `user_notifications` |
| `src/types/notifications.ts`              | Nuevo archivo con tipos          |
| `src/services/userNotificationService.ts` | Nuevo archivo con funciones CRUD |
| `src/hooks/useUserNotifications.ts`       | Nuevo hook                       |
| `src/components/notifications/`           | Nuevos componentes UI            |
| `src/pages/notifications/`                | Nueva página                     |
| `src/components/layout/Header.tsx`        | Agregar badge de notificaciones  |

---

## Consideraciones

1. **Realtime**: Habilitar realtime en `user_notifications` para actualizaciones en tiempo real
2. **RLS**: Crear políticas para que usuarios solo vean sus propias notificaciones
3. **Limpieza**: Crear función para eliminar notificaciones antiguas (ej. > 90 días)
4. **Preferencias**: Tabla `notification_preferences` para preferencias por usuario (canales, tipos)
5. **Performance**: Limitar notificaciones mostradas, paginar si hay muchas
