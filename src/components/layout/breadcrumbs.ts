/**
 * Migas de pan dinámicas para la barra superior.
 *
 * Se resuelven a partir del pathname actual para mostrar la ubicación real
 * dentro del producto (módulo / sección / detalle) sin repetir la marca.
 */
export function obtenerMigasRuta(pathname: string): string[] {
  const ruta = pathname.replace(/\/+$/, "") || "/";

  // Dashboard y vistas principales de Operación
  if (ruta === "/") return ["Dashboard"];
  if (ruta === "/estadisticas") return ["Estadísticas"];

  // Trivias
  if (ruta === "/trivias") return ["Trivias"];
  if (ruta.startsWith("/trivias/")) return ["Trivias", "Jugar trivia"];

  // Help Desk
  if (ruta === "/helpdesk/tickets") return ["Help Desk", "Tickets"];
  if (ruta.startsWith("/helpdesk/tickets/")) return ["Help Desk", "Tickets", "Detalle"];
  if (ruta === "/helpdesk/knowledge") return ["Help Desk", "Base de Conocimiento"];
  if (ruta === "/helpdesk/news") return ["Help Desk", "Noticias"];
  if (ruta === "/helpdesk/newsletters") return ["Help Desk", "Newsletters"];
  if (ruta.startsWith("/helpdesk/newsletters/")) {
    return ["Help Desk", "Newsletters", "Detalle"];
  }

  // Portal de Soporte
  if (ruta === "/portal") return ["Portal de Soporte", "Inicio"];
  if (ruta === "/portal/centro-ayuda" || ruta.startsWith("/portal/centro-ayuda/")) {
    return ["Portal de Soporte", "Centro de Ayuda"];
  }
  if (ruta === "/portal/chat") return ["Portal de Soporte", "Asistente IA"];
  if (ruta === "/portal/nueva-solicitud") return ["Portal de Soporte", "Nueva Solicitud"];
  if (ruta === "/portal/mis-solicitudes") return ["Portal de Soporte", "Mis Solicitudes"];
  if (ruta.startsWith("/portal/solicitud/")) {
    return ["Portal de Soporte", "Mis Solicitudes", "Detalle"];
  }
  if (ruta === "/portal/analitica") return ["Portal de Soporte", "Analítica"];

  // Inventario
  if (ruta === "/activos") return ["Inventario", "Consulta de Equipos"];
  if (ruta === "/activos/nuevo") return ["Inventario", "Alta de Activos"];
  if (ruta.startsWith("/activos/")) return ["Inventario", "Detalle de activo"];
  if (ruta === "/equipos/remoto") return ["Inventario", "Conexión Remota"];
  if (ruta === "/inventory/transfers") return ["Inventario", "Transferencias"];
  if (ruta === "/inventory/transfers/new") {
    return ["Inventario", "Transferencias", "Nueva Transferencia"];
  }
  if (ruta === "/inventory/transfers/pending") {
    return ["Inventario", "Transferencias", "Pendientes de Aprobación"];
  }
  if (ruta.startsWith("/inventory/transfers/")) {
    return ["Inventario", "Transferencias", "Detalle"];
  }

  // Compras
  if (ruta === "/compras") return ["Compras", "Alta de Compras"];
  if (ruta === "/consulta-compras") return ["Compras", "Consulta de Compras"];
  if (ruta === "/proveedores") return ["Compras", "Directorio Proveedores"];

  // Tóner
  if (ruta === "/consulta-toners") return ["Tóner", "Consulta de Tóners"];
  if (ruta === "/toners") return ["Tóner", "Control de Tóners"];

  // Facturas
  if (ruta === "/facturas") return ["Facturas"];
  if (ruta.startsWith("/facturas/")) return ["Facturas", "Detalle"];

  // Mantenimiento
  if (ruta === "/mantenimiento/programar") return ["Mantenimiento", "Programar"];
  if (ruta === "/mantenimiento/historial") return ["Mantenimiento", "Historial"];
  if (ruta.startsWith("/mantenimiento/ejecutar/")) {
    return ["Mantenimiento", "Ejecutar"];
  }

  // Endpoints
  if (ruta === "/endpoints") return ["Endpoints", "Dashboard"];
  if (ruta === "/endpoints/inventario") return ["Endpoints", "Inventario"];
  if (ruta === "/endpoints/actualizaciones") return ["Endpoints", "Actualizaciones"];
  if (ruta === "/endpoints/salud") return ["Endpoints", "Salud"];
  if (ruta === "/endpoints/seguridad") return ["Endpoints", "Seguridad"];
  if (ruta === "/endpoints/estadisticas") return ["Endpoints", "Estadísticas"];
  if (ruta === "/endpoints/reglas") return ["Endpoints", "Reglas"];
  if (ruta === "/endpoints/auditoria") return ["Endpoints", "Auditoría"];
  if (ruta.startsWith("/endpoints/")) return ["Endpoints", "Detalle"];

  // Asistente IA
  if (ruta === "/ai-assistant/chat") return ["Asistente IA", "Chat"];
  if (ruta === "/ai-assistant/dashboard") return ["Asistente IA", "Dashboard IA"];
  if (ruta === "/ai-assistant/knowledge") {
    return ["Asistente IA", "Administrar Conocimiento"];
  }
  if (ruta === "/ai-assistant/config") return ["Asistente IA", "Configuración IA"];

  // Gestión
  if (ruta === "/gestion/minutas") return ["Gestión", "Minutas"];
  if (ruta === "/gestion/minutas/nueva") return ["Gestión", "Minutas", "Nueva Minuta"];
  if (/^\/gestion\/minutas\/[^/]+\/editar$/.test(ruta)) {
    return ["Gestión", "Minutas", "Editar Minuta"];
  }
  if (/^\/gestion\/minutas\/[^/]+$/.test(ruta)) {
    return ["Gestión", "Minutas", "Detalle"];
  }
  if (ruta === "/gestion/series") return ["Gestión", "Minutas", "Series"];
  if (ruta === "/gestion/plantillas") return ["Gestión", "Minutas", "Plantillas"];
  if (ruta === "/gestion/acuerdos") return ["Gestión", "Acuerdos y Seguimiento"];
  if (ruta === "/gestion/acuerdos/dashboard") {
    return ["Gestión", "Acuerdos y Seguimiento", "Dashboard"];
  }
  if (ruta === "/gestion/acuerdos/nuevo") {
    return ["Gestión", "Acuerdos y Seguimiento", "Nuevo Acuerdo"];
  }
  if (ruta === "/gestion/acuerdos/ejecutivo") {
    return ["Gestión", "Acuerdos y Seguimiento", "Seguimiento Ejecutivo"];
  }
  if (ruta === "/gestion/acuerdos/cumplimiento-minutas") {
    return ["Gestión", "Acuerdos y Seguimiento", "Cumplimiento x Minuta"];
  }
  if (/^\/gestion\/acuerdos\/[^/]+/.test(ruta)) {
    return ["Gestión", "Acuerdos y Seguimiento", "Detalle"];
  }
  if (ruta === "/gestion/eos") return ["Gestión", "EOS", "Dashboard"];
  if (ruta === "/gestion/eos/scorecard") return ["Gestión", "EOS", "Scorecard"];
  if (ruta === "/gestion/eos/rocks") return ["Gestión", "EOS", "Rocks"];
  if (ruta === "/gestion/eos/issues") return ["Gestión", "EOS", "Issues"];
  if (ruta.startsWith("/gestion/eos/l10")) return ["Gestión", "EOS", "L10"];
  if (ruta === "/gestion/eos/asientos") return ["Gestión", "EOS", "Asientos"];
  if (ruta === "/gestion/eos/vto") return ["Gestión", "EOS", "V/TO"];
  if (ruta === "/gestion/trivias") return ["Gestión", "Trivias y Encuestas"];
  if (ruta.startsWith("/gestion/trivias/")) {
    return ["Gestión", "Trivias y Encuestas", "Detalle"];
  }
  if (ruta === "/reportes") return ["Gestión", "Reportes de Actividad"];
  if (ruta === "/reportes/editar") {
    return ["Gestión", "Reportes de Actividad", "Nuevo Reporte"];
  }
  if (ruta === "/reportes/semanales") {
    return ["Gestión", "Reportes de Actividad", "Informe Semanal"];
  }

  // Gestión de servicios
  if (ruta === "/servicios") return ["Servicios"];
  if (ruta === "/servicios/suscripciones") return ["Servicios", "Suscripciones"];
  if (ruta === "/servicios/suscripciones/nuevo") {
    return ["Servicios", "Suscripciones", "Nueva Suscripción"];
  }
  if (/^\/servicios\/suscripciones\/[^/]+\/editar$/.test(ruta)) {
    return ["Servicios", "Suscripciones", "Editar Suscripción"];
  }
  if (/^\/servicios\/suscripciones\/[^/]+$/.test(ruta)) {
    return ["Servicios", "Suscripciones", "Detalle"];
  }
  if (ruta === "/servicios/vencimientos") return ["Servicios", "Próximos Vencimientos"];
  if (ruta === "/servicios/pagos") return ["Servicios", "Historial de Pagos"];
  if (ruta === "/servicios/proveedores") return ["Servicios", "Proveedores"];
  if (ruta === "/servicios/notificaciones") return ["Servicios", "Notificaciones"];
  if (ruta === "/servicios/configuracion") return ["Servicios", "Configuración"];

  // Bóveda
  if (ruta === "/boveda") return ["Gestión & IA", "Bóveda"];

  // Sistema
  if (ruta === "/monitoreo") return ["Sistema", "Monitoreo de latencia"];
  if (ruta === "/ai-playground") return ["Sistema", "AI Playground"];
  if (ruta === "/configuracion") return ["Sistema", "Configuración"];

  // Cuenta
  if (ruta === "/perfil") return ["Perfil"];

  // Respaldo: usar los segmentos de la ruta con formato legible.
  return ruta
    .split("/")
    .filter(Boolean)
    .map((segmento) => {
      const texto = decodeURIComponent(segmento).replace(/[-_]+/g, " ");
      return texto.charAt(0).toUpperCase() + texto.slice(1);
    });
}
