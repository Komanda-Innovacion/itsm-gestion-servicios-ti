import {
  Bot,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileText,
  Gamepad2,
  Handshake,
  Headset,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Monitor,
  Package,
  Printer,
  Settings,
  ShoppingCart,
  Sparkles,
  Target,
  Wrench,
  type LucideIcon,
} from "lucide-react";

/**
 * Catálogo de módulos del sistema.
 *
 * Cada módulo (excepto los núcleo) tiene una fila en `module_settings` que
 * owner/admin puede habilitar o deshabilitar desde Configuración → Módulos.
 * Un módulo deshabilitado se oculta del menú lateral y su ruta queda
 * bloqueada para todos los roles.
 *
 * Los módulos núcleo (`principal` y `configuracion`) no se pueden
 * deshabilitar: sin ellos no habría forma de volver a la pantalla que los
 * reactiva.
 */
export type ClaveModulo =
  | "principal"
  | "configuracion"
  | "inventario"
  | "compras"
  | "toner"
  | "facturas"
  | "mantenimiento"
  | "endpoints"
  | "portal"
  | "helpdesk"
  | "asistente-ia"
  | "minutas"
  | "acuerdos"
  | "eos"
  | "reportes"
  | "trivias"
  | "servicios"
  | "boveda"
  | "herramientas-owner";

export interface DefinicionModulo {
  clave: ClaveModulo;
  nombre: string;
  descripcion: string;
  icono: LucideIcon;
  /** Núcleo: siempre habilitado, sin fila en module_settings. */
  esNucleo: boolean;
  /** Prefijos de ruta que pertenecen al módulo (coincidencia más larga). */
  prefijos: string[];
}

export const MODULOS: readonly DefinicionModulo[] = [
  {
    clave: "principal",
    nombre: "Panel principal",
    descripcion: "Dashboard y estadísticas generales del sistema.",
    icono: LayoutDashboard,
    esNucleo: true,
    prefijos: ["/estadisticas"],
  },
  {
    clave: "configuracion",
    nombre: "Configuración del sistema",
    descripcion: "Administración de catálogos, usuarios y módulos.",
    icono: Settings,
    esNucleo: true,
    prefijos: ["/configuracion"],
  },
  {
    clave: "inventario",
    nombre: "Inventario",
    descripcion: "Activos, consulta de equipos, conexión remota y transferencias.",
    icono: Package,
    esNucleo: false,
    prefijos: ["/activos", "/equipos/remoto", "/inventory/transfers"],
  },
  {
    clave: "compras",
    nombre: "Compras",
    descripcion: "Alta y consulta de compras, y directorio de proveedores.",
    icono: ShoppingCart,
    esNucleo: false,
    prefijos: ["/compras", "/consulta-compras", "/proveedores"],
  },
  {
    clave: "toner",
    nombre: "Tóner",
    descripcion: "Consulta y control de tóneres e impresoras.",
    icono: Printer,
    esNucleo: false,
    prefijos: ["/consulta-toners", "/toners"],
  },
  {
    clave: "facturas",
    nombre: "Facturas",
    descripcion: "Control y consulta de facturas (solo administradores).",
    icono: FileText,
    esNucleo: false,
    prefijos: ["/facturas"],
  },
  {
    clave: "mantenimiento",
    nombre: "Mantenimiento",
    descripcion: "Programación, ejecución e historial de mantenimientos.",
    icono: Wrench,
    esNucleo: false,
    prefijos: ["/mantenimiento"],
  },
  {
    clave: "endpoints",
    nombre: "Endpoints",
    descripcion: "Inventario de endpoints, salud, seguridad, actualizaciones y auditoría.",
    icono: Monitor,
    esNucleo: false,
    prefijos: ["/endpoints"],
  },
  {
    clave: "portal",
    nombre: "Portal de Soporte",
    descripcion: "Autoservicio de colaboradores y clientes: ayuda, chat y solicitudes.",
    icono: LifeBuoy,
    esNucleo: false,
    prefijos: ["/portal"],
  },
  {
    clave: "helpdesk",
    nombre: "Help Desk",
    descripcion: "Tickets, base de conocimiento, noticias y newsletters.",
    icono: Headset,
    esNucleo: false,
    prefijos: ["/helpdesk"],
  },
  {
    clave: "asistente-ia",
    nombre: "Asistente IA",
    descripcion: "Chat con IA, tablero de IA, conocimiento y su configuración.",
    icono: Bot,
    esNucleo: false,
    prefijos: ["/ai-assistant"],
  },
  {
    clave: "minutas",
    nombre: "Minutas",
    descripcion: "Minutas de reunión, series y plantillas.",
    icono: ClipboardList,
    esNucleo: false,
    prefijos: ["/gestion/minutas", "/gestion/series", "/gestion/plantillas"],
  },
  {
    clave: "acuerdos",
    nombre: "Acuerdos y Seguimiento",
    descripcion: "Acuerdos, dashboard ejecutivo/operativo y cumplimiento por minuta.",
    icono: Handshake,
    esNucleo: false,
    prefijos: ["/gestion/acuerdos"],
  },
  {
    clave: "eos",
    nombre: "EOS / Traction",
    descripcion: "V/TO, Rocks, Scorecard e Issues para la disciplina operativa.",
    icono: Target,
    esNucleo: false,
    prefijos: ["/gestion/eos"],
  },
  {
    clave: "reportes",
    nombre: "Reportes de Actividad",
    descripcion: "Reportes diarios e informe semanal de actividades.",
    icono: ClipboardCheck,
    esNucleo: false,
    prefijos: ["/reportes"],
  },
  {
    clave: "trivias",
    nombre: "Trivias",
    descripcion: "Juegos de trivia para usuarios y su administración.",
    icono: Gamepad2,
    esNucleo: false,
    prefijos: ["/trivias", "/gestion/trivias"],
  },
  {
    clave: "servicios",
    nombre: "Gestión de Servicios",
    descripcion: "Suscripciones, proveedores, vencimientos y pagos de servicios.",
    icono: CreditCard,
    esNucleo: false,
    prefijos: ["/servicios"],
  },
  {
    clave: "boveda",
    nombre: "Bóveda",
    descripcion: "Bóveda de contraseñas (solo administradores).",
    icono: KeyRound,
    esNucleo: false,
    prefijos: ["/boveda"],
  },
  {
    clave: "herramientas-owner",
    nombre: "AI Playground y monitoreo",
    descripcion: "Herramientas exclusivas del propietario: AI Playground y monitoreo de latencia.",
    icono: Sparkles,
    esNucleo: false,
    prefijos: ["/ai-playground", "/monitoreo"],
  },
];

export const MODULOS_CONFIGURABLES: readonly DefinicionModulo[] = MODULOS.filter(
  (modulo) => !modulo.esNucleo,
);

export const obtenerDefinicion = (clave: string): DefinicionModulo | undefined =>
  MODULOS.find((modulo) => modulo.clave === clave);

export interface FilaModulo {
  module_key: string;
  habilitado: boolean;
  actualizado_en?: string | null;
  actualizado_por?: string | null;
}

/**
 * Mapa clave → habilitado a partir de las filas de `module_settings`.
 * - Los módulos núcleo siempre quedan habilitados.
 * - Una fila ausente (o una clave desconocida) no cambia el default: true.
 */
export function construirMapaHabilitados(
  filas: readonly FilaModulo[] | null | undefined,
): Partial<Record<ClaveModulo, boolean>> {
  const mapa: Partial<Record<ClaveModulo, boolean>> = {};
  for (const modulo of MODULOS) {
    mapa[modulo.clave] = true;
  }
  for (const fila of filas ?? []) {
    const definicion = obtenerDefinicion(fila.module_key);
    if (definicion && !definicion.esNucleo) {
      mapa[definicion.clave] = fila.habilitado !== false;
    }
  }
  return mapa;
}

/**
 * ¿Está habilitado el módulo? Con `mapa === null` (aún cargando o error de
 * lectura) se devuelve true: ante la duda nunca se bloquea el sistema.
 */
export function estaHabilitado(
  clave: ClaveModulo,
  mapa: Partial<Record<ClaveModulo, boolean>> | null | undefined,
): boolean {
  const definicion = obtenerDefinicion(clave);
  if (definicion?.esNucleo) return true;
  if (!mapa) return true;
  return mapa[clave] !== false;
}

/** Módulo dueño de una ruta: coincidencia por el prefijo más largo. */
export function obtenerModuloPorRuta(pathname: string): DefinicionModulo | null {
  if (pathname === "/") {
    return obtenerDefinicion("principal") ?? null;
  }
  let ganador: DefinicionModulo | null = null;
  let longitudGanadora = -1;
  for (const modulo of MODULOS) {
    for (const prefijo of modulo.prefijos) {
      if (
        (pathname === prefijo || pathname.startsWith(`${prefijo}/`)) &&
        prefijo.length > longitudGanadora
      ) {
        ganador = modulo;
        longitudGanadora = prefijo.length;
      }
    }
  }
  return ganador;
}

export interface PestanaEstadistica {
  valor: string;
  etiqueta: string;
  modulo: ClaveModulo;
}

/**
 * Pestañas de `/estadisticas` y el módulo dueño de sus datos.
 * Una pestaña solo se muestra (y solo se consultan sus datos) si su módulo
 * está habilitado. Transferencias pertenece a Inventario, igual que en
 * `prefijos` (`/inventory/transfers`).
 */
export const PESTANAS_ESTADISTICAS: readonly PestanaEstadistica[] = [
  { valor: "compras", etiqueta: "Compras", modulo: "compras" },
  { valor: "inventario", etiqueta: "Inventario", modulo: "inventario" },
  { valor: "toners", etiqueta: "Tóners", modulo: "toner" },
  { valor: "helpdesk", etiqueta: "Help Desk", modulo: "helpdesk" },
  { valor: "mantenimiento", etiqueta: "Mantenimiento", modulo: "mantenimiento" },
  { valor: "transferencias", etiqueta: "Transferencias", modulo: "inventario" },
  { valor: "endpoints", etiqueta: "Endpoints", modulo: "endpoints" },
];

/** Pestañas de estadísticas cuyos módulos están habilitados. */
export function pestanasEstadisticasHabilitadas(
  mapa: Partial<Record<ClaveModulo, boolean>> | null | undefined,
): PestanaEstadistica[] {
  return PESTANAS_ESTADISTICAS.filter((pestana) => estaHabilitado(pestana.modulo, mapa));
}

/**
 * ¿La ruta puede mostrarse según el mapa de módulos? Las rutas sin módulo
 * asignado (p. ej. /perfil) y los módulos núcleo siempre pasan.
 */
export function esRutaHabilitada(
  pathname: string,
  mapa: Partial<Record<ClaveModulo, boolean>> | null | undefined,
): boolean {
  const modulo = obtenerModuloPorRuta(pathname);
  if (!modulo) return true;
  return estaHabilitado(modulo.clave, mapa);
}
