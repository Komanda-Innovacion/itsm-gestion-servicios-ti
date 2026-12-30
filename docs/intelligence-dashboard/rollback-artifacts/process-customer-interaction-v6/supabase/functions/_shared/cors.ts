/**
 * Configuración CORS compartida para las Edge Functions de inteligencia.
 *
 * Reglas:
 * - `ALLOWED_ORIGIN` admite un origen exacto o una lista separada por comas.
 * - En staging (`APP_ENV=staging` o `ENVIRONMENT=staging`) el origen explícito
 *   es obligatorio: no se permite el fallback `*`, no se refleja un `Origin`
 *   no autorizado y las solicitudes con origen no permitido se rechazan.
 * - En producción/local sin `APP_ENV=staging` se conserva el comportamiento
 *   histórico (`*` si `ALLOWED_ORIGIN` está vacío) para no introducir
 *   regresiones en despliegues existentes.
 * - Nunca se habilita `Access-Control-Allow-Credentials`; la autenticación usa
 *   la cabecera `Authorization`, no cookies.
 *
 * Sin APIs de Deno a nivel de módulo: el entorno se lee perezosamente y las
 * funciones puras se prueban con Vitest.
 */

export interface ConfigCors {
  origenes: string[];
  permitirCualquierOrigen: boolean;
  estricto: boolean;
  errorConfiguracion: string | null;
}

export interface ResultadoCors {
  cabeceras: Record<string, string>;
  bloqueada: boolean;
  estado?: number;
  mensaje?: string;
  motivoError?: string;
}

type EntornoServidor = Record<string, string | undefined>;

function leerEntorno(): EntornoServidor {
  try {
    const deno = (globalThis as {
      Deno?: { env?: { toObject?: () => Record<string, string> } };
    }).Deno;
    return deno?.env?.toObject?.() ?? {};
  } catch (_error) {
    return {};
  }
}

function esLoopback(hostname: string): boolean {
  return hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname === "::1";
}

/** Valida y normaliza un origen exacto (sin ruta, query, hash ni comodines). */
export function normalizarOrigenExacto(valor: string): string | null {
  const crudo = valor.trim();
  if (!crudo || crudo === "*") return null;
  let url: URL;
  try {
    url = new URL(crudo);
  } catch (_error) {
    return null;
  }
  if (url.username || url.password) return null;
  if (url.pathname !== "/" && url.pathname !== "") return null;
  if (url.search || url.hash) return null;
  const https = url.protocol === "https:";
  const httpLocal = url.protocol === "http:" && esLoopback(url.hostname);
  if (!https && !httpLocal) return null;
  return url.origin;
}

/**
 * Resuelve la configuración CORS a partir del entorno.
 * `estricto` se activa solo cuando el entorno declara `staging`/`stage`.
 */
export function resolverConfigCors(env: EntornoServidor = leerEntorno()): ConfigCors {
  const entorno = String(
    env.APP_ENV ?? env.ENVIRONMENT ?? env.SUPABASE_ENV ?? "",
  ).trim().toLowerCase();
  const estricto = entorno === "staging" || entorno === "stage";
  const crudo = String(env.ALLOWED_ORIGIN ?? "").trim();

  if (!crudo) {
    if (estricto) {
      return {
        origenes: [],
        permitirCualquierOrigen: false,
        estricto: true,
        errorConfiguracion: "ALLOWED_ORIGIN es obligatorio en staging",
      };
    }
    return {
      origenes: [],
      permitirCualquierOrigen: true,
      estricto: false,
      errorConfiguracion: null,
    };
  }

  const partes = crudo.split(",").map((p) => p.trim()).filter(Boolean);
  if (partes.includes("*")) {
    if (estricto) {
      return {
        origenes: [],
        permitirCualquierOrigen: false,
        estricto: true,
        errorConfiguracion: "ALLOWED_ORIGIN='*' no está permitido en staging",
      };
    }
    return {
      origenes: [],
      permitirCualquierOrigen: true,
      estricto: false,
      errorConfiguracion: null,
    };
  }

  const origenes: string[] = [];
  for (const parte of partes) {
    const normalizado = normalizarOrigenExacto(parte);
    if (!normalizado) {
      return {
        origenes: [],
        permitirCualquierOrigen: false,
        estricto,
        errorConfiguracion: "ALLOWED_ORIGIN contiene un origen inválido",
      };
    }
    if (!origenes.includes(normalizado)) origenes.push(normalizado);
  }

  return {
    origenes,
    permitirCualquierOrigen: false,
    estricto,
    errorConfiguracion: null,
  };
}

function origenPermitido(config: ConfigCors, origin: string | null): boolean {
  if (config.permitirCualquierOrigen) return true;
  if (!origin) return false;
  const normalizado = normalizarOrigenExacto(origin);
  return normalizado !== null && config.origenes.includes(normalizado);
}

function construirCabeceras(
  config: ConfigCors,
  origin: string | null,
  permitido: boolean,
): Record<string, string> {
  const cabeceras: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  };

  if (config.errorConfiguracion) return cabeceras;

  if (config.permitirCualquierOrigen) {
    cabeceras["Access-Control-Allow-Origin"] = "*";
    return cabeceras;
  }

  if (permitido && origin) {
    cabeceras["Access-Control-Allow-Origin"] = normalizarOrigenExacto(origin) ?? origin;
    cabeceras["Vary"] = "Origin";
    return cabeceras;
  }

  // Compatibilidad con la configuración explícita de un único origen cuando
  // no hay cabecera Origin (llamada backend/CLI): no refleja orígenes ajenos.
  if (!origin && config.origenes.length === 1) {
    cabeceras["Access-Control-Allow-Origin"] = config.origenes[0];
  }
  return cabeceras;
}

/**
 * Evalúa una solicitud y devuelve cabeceras CORS y si debe bloquearse antes
 * del handler (configuración inválida en staging u origen no permitido).
 */
export function evaluarCors(
  req: Request,
  env: EntornoServidor = leerEntorno(),
): ResultadoCors {
  const config = resolverConfigCors(env);
  const origin = req.headers.get("Origin");
  const permitido = origenPermitido(config, origin);
  const cabeceras = construirCabeceras(config, origin, permitido);

  if (config.errorConfiguracion) {
    return {
      cabeceras,
      bloqueada: true,
      estado: 503,
      mensaje: "Configuración CORS inválida",
      motivoError: config.errorConfiguracion,
    };
  }

  if (req.method === "OPTIONS") {
    if (config.estricto && origin && !permitido) {
      return {
        cabeceras,
        bloqueada: true,
        estado: 403,
        mensaje: "Origen no permitido",
        motivoError: "origen no permitido en staging",
      };
    }
    return { cabeceras, bloqueada: false };
  }

  if (config.estricto && origin && !permitido) {
    return {
      cabeceras,
      bloqueada: true,
      estado: 403,
      mensaje: "Origen no permitido",
      motivoError: "origen no permitido en staging",
    };
  }

  return { cabeceras, bloqueada: false };
}
