---
version: 1
slug: "src-pages-servicios-serviciosdashboard-tsx"
primary_target: "src/pages/servicios/ServiciosDashboard.tsx"
related_targets: ["src/pages/servicios/Suscripciones.tsx","src/pages/servicios/SuscripcionDetail.tsx","src/pages/servicios/SuscripcionForm.tsx","src/pages/servicios/ProximosVencimientos.tsx","src/pages/servicios/HistorialPagos.tsx","src/pages/servicios/Proveedores.tsx","src/pages/servicios/NotificacionesServicios.tsx","src/pages/servicios/ServiciosConfig.tsx"]
---

# Servicios · Operar

## Alcance
Dashboard y submódulos de suscripciones recurrentes: catálogo, detalle, alta/edición, vencimientos, pagos, proveedores, notificaciones y configuración.

## Trabajo del usuario
Administradores, técnicos y lectores consultan contratos, vigencias y pagos; responsables identifican qué servicio requiere atención y cuánto cuesta. Editar y configurar queda sujeto a permisos ya definidos en la aplicación.

## Dirección de interfaz
Se conserva el lenguaje visual existente de Tech Pulse y shadcn/ui. Jerarquía orientada a operación: urgencia y acción primero, detalle financiero después. Barra de sección común; fechas legibles con urgencia semántica; estados dark-safe; tablas densas en escritorio y tarjetas de lectura en móvil. Los filtros muestran conteo y estado activo. Evitar tarjetas KPI genéricas y gráficos decorativos.

## Comportamiento
Dashboard prioriza los vencimientos que requieren decisión y enlaza métricas filtrables al catálogo. La agenda agrupa vencidos, semana, próximos 30 días y más adelante. El catálogo persiste el estado en URL, calcula los estados derivados de la fecha y muestra el gasto mensual equivalente. Pagos, proveedores, notificaciones y formularios conservan sus flujos y permisos actuales.

## Restricciones
Interfaz en español; compatible con tema claro/oscuro, teclado y móvil; no cambiar modelo de datos, reglas de negocio ni acceso por rol. Mantener información factual existente y no sumar integraciones externas.
