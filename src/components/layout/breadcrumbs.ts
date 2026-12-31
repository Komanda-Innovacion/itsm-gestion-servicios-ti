/**
 * Migas de pan y ubicación actual de la aplicación.
 *
 * Se resuelven a partir del pathname para mostrar la ruta real dentro del
 * producto (módulo / sección / detalle). Los segmentos padres son navegables y
 * las vistas de detalle pueden aportar su etiqueta e identificador dinámicos.
 */
export interface MigaRuta {
  etiqueta: string;
  /** Ruta navegable del segmento padre. El segmento actual no la lleva. */
  to?: string;
  /** Identificador que se ofrece para copiar en el segmento actual de detalle. */
  copiar?: string;
}

export interface DetalleUbicacionRuta {
  etiqueta: string;
  copiar?: string;
}

export interface UbicacionRuta {
  migas: MigaRuta[];
  esDetalle: boolean;
  tituloDocumento: string;
}

const enlace = (etiqueta: string, to: string): MigaRuta => ({ etiqueta, to });

const HELP_DESK = enlace("Help Desk", "/helpdesk/tickets");
const PORTAL = enlace("Portal de Soporte", "/portal");
const INVENTARIO = enlace("Inventario", "/activos");
const COMPRAS = enlace("Compras", "/consulta-compras");
const TONER = enlace("Tóner", "/consulta-toners");
const MANTENIMIENTO = enlace("Mantenimiento", "/mantenimiento/historial");
const ENDPOINTS = enlace("Endpoints", "/endpoints");
const ASISTENTE_IA = enlace("Asistente IA", "/ai-assistant/chat");
const GESTION = enlace("Gestión", "/gestion/minutas");
const SERVICIOS = enlace("Servicios", "/servicios");
const SISTEMA = enlace("Sistema", "/configuracion");

const MINUTAS = enlace("Minutas", "/gestion/minutas");
const ACUERDOS = enlace("Acuerdos y Seguimiento", "/gestion/acuerdos");
const EOS = enlace("EOS", "/gestion/eos");
const REPORTES = enlace("Reportes de Actividad", "/reportes");
const SUSCRIPCIONES = enlace("Suscripciones", "/servicios/suscripciones");

type SegmentoMiga = string | MigaRuta;

const crear = (...segmentos: SegmentoMiga[]): MigaRuta[] =>
  segmentos.map((segmento) =>
    typeof segmento === "string" ? { etiqueta: segmento } : { ...segmento },
  );

const normalizarRuta = (pathname: string): string => pathname.replace(/\/+$/, "") || "/";

const decodificarSegmento = (segmento: string): string => {
  try {
    return decodeURIComponent(segmento);
  } catch {
    return segmento;
  }
};

const formatearSegmento = (segmento: string): string => {
  const texto = decodificarSegmento(segmento).replace(/[-_]+/g, " ").trim();
  if (!texto) return "Sección";
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

const ultimoSegmento = (ruta: string): string =>
  decodificarSegmento(ruta.split("/").filter(Boolean).pop() ?? "");

interface OpcionesConstruccion {
  esDetalle?: boolean;
  idDetalle?: string;
  detalle?: DetalleUbicacionRuta;
}

const construirUbicacion = (
  migasBase: MigaRuta[],
  { esDetalle = false, idDetalle, detalle }: OpcionesConstruccion = {},
): UbicacionRuta => {
  const migas = migasBase.length
    ? migasBase.map((miga) => ({ ...miga }))
    : [{ etiqueta: "Inicio" }];

  if (esDetalle) {
    const indiceActual = migas.length - 1;
    const actualBase = migas[indiceActual];
    const etiquetaDetalle = detalle?.etiqueta?.trim();
    const copiarDetalle = detalle?.copiar?.trim();
    const id = idDetalle?.trim();

    migas[indiceActual] = {
      etiqueta: etiquetaDetalle || actualBase.etiqueta,
      ...(copiarDetalle || id ? { copiar: copiarDetalle || id } : {}),
    };
  }

  const actual = migas[migas.length - 1]?.etiqueta || "Komanda";
  const padre = migas.length >= 2 ? migas[migas.length - 2]?.etiqueta : undefined;
  const tituloDocumento =
    esDetalle && padre ? `${actual} · ${padre} · Komanda` : `${actual} · Komanda`;

  return { migas, esDetalle, tituloDocumento };
};

export function obtenerUbicacionRuta(
  pathname: string,
  detalle?: DetalleUbicacionRuta,
): UbicacionRuta {
  const ruta = normalizarRuta(pathname);

  // Dashboard y vistas principales de Operación
  if (ruta === "/") return construirUbicacion(crear("Dashboard"));
  if (ruta === "/estadisticas") return construirUbicacion(crear("Estadísticas"));

  // Trivias
  if (ruta === "/trivias") return construirUbicacion(crear("Trivias"));
  if (/^\/trivias\/[^/]+\/jugar$/.test(ruta)) {
    const id = ruta.split("/")[2] ?? "";
    return construirUbicacion(crear(enlace("Trivias", "/trivias"), "Jugar trivia"), {
      esDetalle: true,
      idDetalle: id,
      detalle,
    });
  }

  // Help Desk
  if (ruta === "/helpdesk/tickets") return construirUbicacion(crear(HELP_DESK, "Tickets"));
  if (ruta.startsWith("/helpdesk/tickets/")) {
    const id = ultimoSegmento(ruta);
    return construirUbicacion(crear(HELP_DESK, enlace("Tickets", "/helpdesk/tickets"), id), {
      esDetalle: true,
      idDetalle: id,
      detalle,
    });
  }
  if (ruta === "/helpdesk/knowledge") {
    return construirUbicacion(crear(HELP_DESK, "Base de Conocimiento"));
  }
  if (ruta.startsWith("/helpdesk/knowledge/")) {
    const id = ultimoSegmento(ruta);
    return construirUbicacion(
      crear(HELP_DESK, enlace("Base de Conocimiento", "/helpdesk/knowledge"), id),
      { esDetalle: true, idDetalle: id, detalle },
    );
  }
  if (ruta === "/helpdesk/news") return construirUbicacion(crear(HELP_DESK, "Noticias"));
  if (ruta === "/helpdesk/newsletters") {
    return construirUbicacion(crear(HELP_DESK, "Newsletters"));
  }
  if (ruta.startsWith("/helpdesk/newsletters/")) {
    const id = ultimoSegmento(ruta);
    return construirUbicacion(
      crear(HELP_DESK, enlace("Newsletters", "/helpdesk/newsletters"), id),
      { esDetalle: true, idDetalle: id, detalle },
    );
  }

  // Portal de Soporte
  if (ruta === "/portal") return construirUbicacion(crear(PORTAL, "Inicio"));
  if (ruta === "/portal/centro-ayuda") {
    return construirUbicacion(crear(PORTAL, "Centro de Ayuda"));
  }
  if (ruta.startsWith("/portal/centro-ayuda/categoria/")) {
    const categoria = ultimoSegmento(ruta);
    return construirUbicacion(
      crear(PORTAL, enlace("Centro de Ayuda", "/portal/centro-ayuda"), formatearSegmento(categoria)),
      { esDetalle: true, idDetalle: categoria, detalle },
    );
  }
  if (ruta.startsWith("/portal/centro-ayuda/")) {
    return construirUbicacion(crear(PORTAL, "Centro de Ayuda"));
  }
  if (ruta === "/portal/chat") return construirUbicacion(crear(PORTAL, "Asistente IA"));
  if (ruta === "/portal/nueva-solicitud") {
    return construirUbicacion(crear(PORTAL, "Nueva Solicitud"));
  }
  if (ruta === "/portal/mis-solicitudes") {
    return construirUbicacion(crear(PORTAL, "Mis Solicitudes"));
  }
  if (ruta.startsWith("/portal/solicitud/")) {
    const id = ultimoSegmento(ruta);
    return construirUbicacion(
      crear(PORTAL, enlace("Mis Solicitudes", "/portal/mis-solicitudes"), id),
      { esDetalle: true, idDetalle: id, detalle },
    );
  }
  if (ruta === "/portal/analitica") return construirUbicacion(crear(PORTAL, "Analítica"));

  // Inventario
  if (ruta === "/activos") {
    return construirUbicacion(crear(INVENTARIO, "Consulta de Equipos"));
  }
  if (ruta === "/activos/nuevo") {
    return construirUbicacion(crear(INVENTARIO, "Alta de Activos"));
  }
  if (ruta.startsWith("/activos/")) {
    const id = ultimoSegmento(ruta);
    return construirUbicacion(
      crear(INVENTARIO, enlace("Consulta de Equipos", "/activos"), id),
      { esDetalle: true, idDetalle: id, detalle },
    );
  }
  if (ruta === "/equipos/remoto") return construirUbicacion(crear(INVENTARIO, "Conexión Remota"));
  if (ruta === "/inventory/transfers") {
    return construirUbicacion(crear(INVENTARIO, "Transferencias"));
  }
  if (ruta === "/inventory/transfers/new") {
    return construirUbicacion(
      crear(INVENTARIO, enlace("Transferencias", "/inventory/transfers"), "Nueva Transferencia"),
    );
  }
  if (ruta === "/inventory/transfers/pending") {
    return construirUbicacion(
      crear(
        INVENTARIO,
        enlace("Transferencias", "/inventory/transfers"),
        "Pendientes de Aprobación",
      ),
    );
  }
  if (ruta.startsWith("/inventory/transfers/")) {
    const id = ultimoSegmento(ruta);
    return construirUbicacion(
      crear(INVENTARIO, enlace("Transferencias", "/inventory/transfers"), id),
      { esDetalle: true, idDetalle: id, detalle },
    );
  }

  // Compras
  if (ruta === "/compras") return construirUbicacion(crear(COMPRAS, "Alta de Compras"));
  if (ruta === "/consulta-compras") {
    return construirUbicacion(crear(COMPRAS, "Consulta de Compras"));
  }
  if (ruta === "/proveedores") {
    return construirUbicacion(crear(COMPRAS, "Directorio Proveedores"));
  }

  // Tóner
  if (ruta === "/consulta-toners") {
    return construirUbicacion(crear(TONER, "Consulta de Tóners"));
  }
  if (ruta === "/toners") return construirUbicacion(crear(TONER, "Control de Tóners"));

  // Facturas
  if (ruta === "/facturas") return construirUbicacion(crear("Facturas"));
  if (ruta.startsWith("/facturas/")) {
    const id = ultimoSegmento(ruta);
    return construirUbicacion(crear(enlace("Facturas", "/facturas"), id), {
      esDetalle: true,
      idDetalle: id,
      detalle,
    });
  }

  // Mantenimiento
  if (ruta === "/mantenimiento/programar") {
    return construirUbicacion(crear(MANTENIMIENTO, "Programar"));
  }
  if (ruta === "/mantenimiento/historial") {
    return construirUbicacion(crear(MANTENIMIENTO, "Historial"));
  }
  if (ruta.startsWith("/mantenimiento/ejecutar/")) {
    const id = ultimoSegmento(ruta);
    return construirUbicacion(
      crear(MANTENIMIENTO, enlace("Programar", "/mantenimiento/programar"), id),
      { esDetalle: true, idDetalle: id, detalle },
    );
  }

  // Endpoints
  if (ruta === "/endpoints") return construirUbicacion(crear(ENDPOINTS, "Dashboard"));
  if (ruta === "/endpoints/inventario") {
    return construirUbicacion(crear(ENDPOINTS, "Inventario"));
  }
  if (ruta === "/endpoints/actualizaciones") {
    return construirUbicacion(crear(ENDPOINTS, "Actualizaciones"));
  }
  if (ruta === "/endpoints/salud") return construirUbicacion(crear(ENDPOINTS, "Salud"));
  if (ruta === "/endpoints/seguridad") return construirUbicacion(crear(ENDPOINTS, "Seguridad"));
  if (ruta === "/endpoints/estadisticas") {
    return construirUbicacion(crear(ENDPOINTS, "Estadísticas"));
  }
  if (ruta === "/endpoints/reglas") return construirUbicacion(crear(ENDPOINTS, "Reglas"));
  if (ruta === "/endpoints/auditoria") return construirUbicacion(crear(ENDPOINTS, "Auditoría"));
  if (ruta.startsWith("/endpoints/")) {
    const id = ultimoSegmento(ruta);
    return construirUbicacion(
      crear(ENDPOINTS, enlace("Inventario", "/endpoints/inventario"), id),
      { esDetalle: true, idDetalle: id, detalle },
    );
  }

  // Asistente IA
  if (ruta === "/ai-assistant/chat") return construirUbicacion(crear(ASISTENTE_IA, "Chat"));
  if (ruta === "/ai-assistant/dashboard") {
    return construirUbicacion(crear(ASISTENTE_IA, "Dashboard IA"));
  }
  if (ruta === "/ai-assistant/knowledge") {
    return construirUbicacion(crear(ASISTENTE_IA, "Administrar Conocimiento"));
  }
  if (ruta === "/ai-assistant/config") {
    return construirUbicacion(crear(ASISTENTE_IA, "Configuración IA"));
  }

  // Gestión - Minutas
  if (ruta === "/gestion/minutas") return construirUbicacion(crear(GESTION, "Minutas"));
  if (ruta === "/gestion/minutas/nueva") {
    return construirUbicacion(crear(GESTION, MINUTAS, "Nueva Minuta"));
  }
  const minutaEditar = ruta.match(/^\/gestion\/minutas\/([^/]+)\/editar$/);
  if (minutaEditar) {
    const id = minutaEditar[1];
    return construirUbicacion(crear(GESTION, MINUTAS, "Editar Minuta"), {
      esDetalle: true,
      idDetalle: id,
      detalle,
    });
  }
  if (/^\/gestion\/minutas\/[^/]+$/.test(ruta)) {
    const id = ultimoSegmento(ruta);
    return construirUbicacion(crear(GESTION, MINUTAS, id), {
      esDetalle: true,
      idDetalle: id,
      detalle,
    });
  }
  if (ruta === "/gestion/series") {
    return construirUbicacion(crear(GESTION, MINUTAS, "Series"));
  }
  if (ruta === "/gestion/plantillas") {
    return construirUbicacion(crear(GESTION, MINUTAS, "Plantillas"));
  }

  // Gestión - Acuerdos y Seguimiento
  if (ruta === "/gestion/acuerdos") return construirUbicacion(crear(GESTION, "Acuerdos y Seguimiento"));
  if (ruta === "/gestion/acuerdos/nuevo") {
    return construirUbicacion(crear(GESTION, ACUERDOS, "Nuevo Acuerdo"));
  }
  if (ruta === "/gestion/acuerdos/dashboard") {
    return construirUbicacion(crear(GESTION, ACUERDOS, "Dashboard"));
  }
  if (ruta === "/gestion/acuerdos/ejecutivo") {
    return construirUbicacion(crear(GESTION, ACUERDOS, "Seguimiento Ejecutivo"));
  }
  if (ruta === "/gestion/acuerdos/cumplimiento-minutas") {
    return construirUbicacion(crear(GESTION, ACUERDOS, "Cumplimiento x Minuta"));
  }
  const acuerdoEditar = ruta.match(/^\/gestion\/acuerdos\/([^/]+)\/editar$/);
  if (acuerdoEditar) {
    const id = acuerdoEditar[1];
    return construirUbicacion(crear(GESTION, ACUERDOS, "Editar Acuerdo"), {
      esDetalle: true,
      idDetalle: id,
      detalle,
    });
  }
  if (/^\/gestion\/acuerdos\/[^/]+$/.test(ruta)) {
    const id = ultimoSegmento(ruta);
    return construirUbicacion(crear(GESTION, ACUERDOS, id), {
      esDetalle: true,
      idDetalle: id,
      detalle,
    });
  }

  // Gestión - EOS
  if (ruta === "/gestion/eos") return construirUbicacion(crear(GESTION, EOS, "Dashboard"));
  if (ruta === "/gestion/eos/scorecard") {
    return construirUbicacion(crear(GESTION, EOS, "Scorecard"));
  }
  if (ruta === "/gestion/eos/rocks") return construirUbicacion(crear(GESTION, EOS, "Rocks"));
  if (ruta === "/gestion/eos/issues") return construirUbicacion(crear(GESTION, EOS, "Issues"));
  if (ruta === "/gestion/eos/l10") return construirUbicacion(crear(GESTION, EOS, "L10"));
  if (ruta.startsWith("/gestion/eos/l10/")) {
    const id = ultimoSegmento(ruta);
    return construirUbicacion(
      crear(GESTION, EOS, enlace("L10", "/gestion/eos/l10"), id),
      { esDetalle: true, idDetalle: id, detalle },
    );
  }
  if (ruta === "/gestion/eos/asientos") {
    return construirUbicacion(crear(GESTION, EOS, "Asientos"));
  }
  if (ruta === "/gestion/eos/vto") return construirUbicacion(crear(GESTION, EOS, "V/TO"));

  // Gestión - Trivias y Encuestas
  if (ruta === "/gestion/trivias") {
    return construirUbicacion(crear(GESTION, "Trivias y Encuestas"));
  }
  if (ruta === "/gestion/trivias/nueva") {
    return construirUbicacion(
      crear(GESTION, enlace("Trivias y Encuestas", "/gestion/trivias"), "Nueva Trivia"),
    );
  }
  const triviaEditar = ruta.match(/^\/gestion\/trivias\/([^/]+)\/editar$/);
  if (triviaEditar) {
    const id = triviaEditar[1];
    return construirUbicacion(
      crear(GESTION, enlace("Trivias y Encuestas", "/gestion/trivias"), "Editar trivia"),
      { esDetalle: true, idDetalle: id, detalle },
    );
  }
  const triviaResultados = ruta.match(/^\/gestion\/trivias\/([^/]+)\/resultados$/);
  if (triviaResultados) {
    const id = triviaResultados[1];
    return construirUbicacion(
      crear(GESTION, enlace("Trivias y Encuestas", "/gestion/trivias"), "Resultados"),
      { esDetalle: true, idDetalle: id, detalle },
    );
  }
  if (ruta.startsWith("/gestion/trivias/")) {
    return construirUbicacion(crear(GESTION, "Trivias y Encuestas", "Detalle"));
  }

  // Gestión - Reportes de Actividad
  if (ruta === "/reportes") return construirUbicacion(crear(GESTION, "Reportes de Actividad"));
  if (ruta === "/reportes/editar") {
    return construirUbicacion(crear(GESTION, REPORTES, "Nuevo Reporte"));
  }
  if (ruta === "/reportes/semanales") {
    return construirUbicacion(crear(GESTION, REPORTES, "Informe Semanal"));
  }

  // Gestión de servicios
  if (ruta === "/servicios") return construirUbicacion(crear("Servicios"));
  if (ruta === "/servicios/suscripciones") {
    return construirUbicacion(crear(SERVICIOS, "Suscripciones"));
  }
  if (ruta === "/servicios/suscripciones/nuevo") {
    return construirUbicacion(crear(SERVICIOS, SUSCRIPCIONES, "Nueva Suscripción"));
  }
  const suscripcionEditar = ruta.match(/^\/servicios\/suscripciones\/([^/]+)\/editar$/);
  if (suscripcionEditar) {
    const id = suscripcionEditar[1];
    return construirUbicacion(crear(SERVICIOS, SUSCRIPCIONES, "Editar Suscripción"), {
      esDetalle: true,
      idDetalle: id,
      detalle,
    });
  }
  if (/^\/servicios\/suscripciones\/[^/]+$/.test(ruta)) {
    const id = ultimoSegmento(ruta);
    return construirUbicacion(crear(SERVICIOS, SUSCRIPCIONES, id), {
      esDetalle: true,
      idDetalle: id,
      detalle,
    });
  }
  if (ruta === "/servicios/vencimientos") {
    return construirUbicacion(crear(SERVICIOS, "Próximos Vencimientos"));
  }
  if (ruta === "/servicios/pagos") {
    return construirUbicacion(crear(SERVICIOS, "Historial de Pagos"));
  }
  if (ruta === "/servicios/proveedores") {
    return construirUbicacion(crear(SERVICIOS, "Proveedores"));
  }
  if (ruta === "/servicios/notificaciones") {
    return construirUbicacion(crear(SERVICIOS, "Notificaciones"));
  }
  if (ruta === "/servicios/configuracion") {
    return construirUbicacion(crear(SERVICIOS, "Configuración"));
  }

  // Bóveda
  if (ruta === "/boveda") {
    return construirUbicacion(crear(enlace("Gestión & IA", "/boveda"), "Bóveda"));
  }

  // Sistema
  if (ruta === "/monitoreo") {
    return construirUbicacion(crear(SISTEMA, "Monitoreo de latencia"));
  }
  if (ruta === "/ai-playground") {
    return construirUbicacion(crear(SISTEMA, "AI Playground"));
  }
  if (ruta === "/configuracion") {
    return construirUbicacion(crear(SISTEMA, "Configuración"));
  }

  // Cuenta
  if (ruta === "/perfil") return construirUbicacion(crear("Perfil"));

  // Respaldo: segmentos de la ruta con formato legible y padres navegables.
  const segmentos = ruta.split("/").filter(Boolean);
  const migasRespaldo = segmentos.map((segmento, indice) => {
    const etiqueta = formatearSegmento(segmento);
    if (indice < segmentos.length - 1) {
      return enlace(etiqueta, `/${segmentos.slice(0, indice + 1).join("/")}`);
    }
    return { etiqueta };
  });

  return construirUbicacion(migasRespaldo, { detalle });
}

/**
 * Compatibilidad: devuelve solo las etiquetas visibles de la ruta.
 */
export function obtenerMigasRuta(pathname: string, detalle?: DetalleUbicacionRuta): string[] {
  return obtenerUbicacionRuta(pathname, detalle).migas.map((miga) => miga.etiqueta);
}
