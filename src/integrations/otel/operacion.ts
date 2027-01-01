/**
 * Deriva una etiqueta de operación legible a partir de la URL de la petición.
 *
 * Las peticiones del ITSM pasan por varias APIs de Supabase (PostgREST, Auth,
 * Storage, Realtime y Edge Functions). Normalizarlas aquí permite agrupar las
 * peticiones lentas por operación real (tabla, RPC o función) en lugar de por
 * URL completa, que incluye filtros y paginación.
 */

export type TipoOperacion = "supabase" | "edge" | "http";

/**
 * Dominios de analítica y telemetría de terceros que no forman parte de la
 * aplicación. Sus peticiones se excluyen del dashboard de latencia porque sus
 * tiempos dependen de servicios externos y distorsionan la latencia real.
 */
const PATRONES_TELEMETRIA_TERCERA: RegExp[] = [/userback\.io/i, /_vercel\/insights/i];

/** Indica si una URL u operación pertenece a telemetría de terceros. */
export function esTelemetriaTercera(url?: string | null, operation?: string | null): boolean {
  const texto = `${url ?? ""} ${operation ?? ""}`;
  if (!texto.trim()) return false;
  return PATRONES_TELEMETRIA_TERCERA.some((patron) => patron.test(texto));
}

export interface DescripcionOperacion {
  /** Etiqueta corta y estable, por ejemplo `tickets` o `rpc:ticket_stats`. */
  operation: string;
  /** Familia de la operación. */
  tipo: TipoOperacion;
  /** Recurso principal (tabla, función o bucket) cuando se puede deducir. */
  recurso?: string;
}

/** Normaliza una URL que puede ser relativa o absoluta. */
function parsearUrl(url: string): URL | null {
  try {
    return new URL(url, typeof window !== "undefined" ? window.location.origin : "http://localhost");
  } catch {
    return null;
  }
}

function segmento(segmentos: string[], indice: number): string | undefined {
  const valor = segmentos[indice];
  return valor && valor.length > 0 ? decodeURIComponent(valor) : undefined;
}

export function describirOperacion(url: string): DescripcionOperacion {
  const esRelativa = !/^[a-z][a-z0-9+.-]*:/i.test(url.trim());
  const parsed = parsearUrl(url);
  if (!parsed) return { operation: "desconocida", tipo: "http" };

  const segmentos = parsed.pathname.split("/").filter((s) => s.length > 0);
  const host = parsed.hostname.replace(/\.supabase\.co$/, "");

  // Edge Functions: /functions/v1/<nombre>
  if (segmentos[0] === "functions" && segmentos[1] === "v1") {
    const nombre = segmento(segmentos, 2);
    return nombre
      ? { operation: `edge:${nombre}`, tipo: "edge", recurso: nombre }
      : { operation: "edge:desconocida", tipo: "edge" };
  }

  // PostgREST: /rest/v1/rpc/<funcion> o /rest/v1/<tabla>
  if (segmentos[0] === "rest" && segmentos[1] === "v1") {
    const nombre = segmento(segmentos, 2);
    if (!nombre) return { operation: "postgrest:raiz", tipo: "supabase" };
    if (nombre === "rpc") {
      const funcion = segmento(segmentos, 3);
      return funcion
        ? { operation: `rpc:${funcion}`, tipo: "supabase", recurso: funcion }
        : { operation: "rpc:desconocida", tipo: "supabase" };
    }
    return { operation: nombre, tipo: "supabase", recurso: nombre };
  }

  // Auth: /auth/v1/<accion>
  if (segmentos[0] === "auth" && segmentos[1] === "v1") {
    const accion = segmento(segmentos, 2) ?? "desconocida";
    return { operation: `auth:${accion}`, tipo: "supabase", recurso: accion };
  }

  // Storage: /storage/v1/object/<bucket>/...
  if (segmentos[0] === "storage" && segmentos[1] === "v1") {
    const bucket = segmento(segmentos, 3);
    return {
      operation: bucket ? `storage:${bucket}` : "storage",
      tipo: "supabase",
      recurso: bucket,
    };
  }

  // Realtime: /realtime/v1/websocket
  if (segmentos[0] === "realtime") {
    return { operation: "realtime", tipo: "supabase" };
  }

  // Peticiones al propio origen de la app (recursos estáticos, service
  // worker): se etiquetan por ruta, sin el host.
  if (esRelativa) {
    const ruta = segmentos.slice(0, 2).join("/");
    return {
      operation: ruta ? `app/${ruta}` : "app",
      tipo: "http",
    };
  }

  const ruta = segmentos.slice(0, 2).join("/");
  return {
    operation: ruta ? `${host}/${ruta}` : host || "desconocida",
    tipo: "http",
  };
}
