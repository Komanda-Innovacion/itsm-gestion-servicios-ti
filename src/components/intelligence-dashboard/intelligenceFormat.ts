import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import type {
  CustomerExperienceFilterState,
  CustomerExperienceRiskTicket,
  CustomerExperienceTrendPoint,
} from "@/types/customerExperience";

const NUMERO_ES_MX = new Intl.NumberFormat("es-MX");

/** Conteo de filtros de experiencia activos. El periodo se controla aparte. */
export function contarFiltrosActivos(filters: CustomerExperienceFilterState): number {
  return [
    filters.clientId,
    filters.branchId,
    filters.agentId,
    filters.channel,
    filters.sentiment,
    filters.risk,
  ].filter((valor) => valor !== null && valor !== undefined && valor !== "").length;
}

/** Porcentaje legible sin decimales innecesarios: 59.1% o 100%. */
export function formatearPorcentaje(valor: number | null | undefined): string {
  if (typeof valor !== "number" || !Number.isFinite(valor)) return "—";
  return `${Number.isInteger(valor) ? valor : valor.toFixed(1)}%`;
}

/** Score de sentimiento con un decimal fijo, por ejemplo 48.3. */
export function formatearScore(valor: number | null | undefined): string {
  if (typeof valor !== "number" || !Number.isFinite(valor)) return "—";
  return valor.toFixed(1);
}

export function formatearEntero(valor: number | null | undefined): string {
  if (typeof valor !== "number" || !Number.isFinite(valor)) return "—";
  return NUMERO_ES_MX.format(Math.round(valor));
}

export function formatearMoneda(
  valor: number | null | undefined,
  decimales = 0,
): string {
  if (typeof valor !== "number" || !Number.isFinite(valor)) return "—";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(valor);
}

/** MTTR en horas y minutos: 537 -> "8h 57m". */
export function formatearMTTR(totalMinutos: number | null | undefined): string {
  if (typeof totalMinutos !== "number" || !Number.isFinite(totalMinutos)) return "—";
  const minutosTotales = Math.max(0, Math.round(totalMinutos));
  const horas = Math.floor(minutosTotales / 60);
  const minutos = minutosTotales % 60;
  if (horas === 0) return `${minutos}m`;
  return `${horas}h ${minutos}m`;
}

function formatearDia(iso: string, incluirAnio: boolean): string {
  try {
    return format(parseISO(iso), incluirAnio ? "d MMM yyyy" : "d MMM", { locale: es });
  } catch {
    return iso;
  }
}

/** Rango compacto para el selector de periodo: "1 dic – 31 dic 2026". */
export function formatearRangoCompacto(fromIso: string, toIso: string): string {
  try {
    const desde = parseISO(fromIso);
    const hasta = parseISO(toIso);
    const mismoAnio = desde.getFullYear() === hasta.getFullYear();
    if (mismoAnio) {
      return `${format(desde, "d MMM", { locale: es })} – ${format(hasta, "d MMM yyyy", { locale: es })}`;
    }
    return `${format(desde, "d MMM yyyy", { locale: es })} – ${format(hasta, "d MMM yyyy", { locale: es })}`;
  } catch {
    return `${formatearDia(fromIso, true)} – ${formatearDia(toIso, true)}`;
  }
}

/** Días con al menos una interacción de cliente analizada y score válido. */
export function contarDiasConDatos(trends: CustomerExperienceTrendPoint[]): number {
  return trends.filter(
    (punto) =>
      Number.isFinite(punto.analyzed_customer) &&
      punto.analyzed_customer > 0 &&
      typeof punto.avg_sentiment_score === "number" &&
      Number.isFinite(punto.avg_sentiment_score),
  ).length;
}

export function contarCriticos(tickets: CustomerExperienceRiskTicket[]): number {
  return tickets.filter((ticket) => ticket.risk_level === "critical").length;
}

const ACRONIMOS_TITULO = new Set([
  "API",
  "CFDI",
  "CRM",
  "DHCP",
  "DNS",
  "ERP",
  "HDMI",
  "HTTP",
  "HTTPS",
  "ID",
  "IP",
  "NFC",
  "PC",
  "PDF",
  "QR",
  "RDP",
  "RFC",
  "RRHH",
  "SAP",
  "SLA",
  "SQL",
  "SSL",
  "TI",
  "TLS",
  "UID",
  "URL",
  "USB",
  "VPN",
  "WIFI",
  "XML",
]);

function capitalizarPrimera(texto: string): string {
  if (!texto) return texto;
  return texto.charAt(0).toLocaleUpperCase("es-MX") + texto.slice(1);
}

/**
 * Normaliza títulos de ticket a formato oración.
 * - Si el título ya viene en oración, solo asegura la inicial mayúscula.
 * - Si viene TODO EN MAYÚSCULAS o En Formato Título, pasa las palabras a minúsculas,
 *   conserva acrónimos conocidos, números y marcas con mayúscula interna.
 */
export function formatearTituloOracion(texto: string): string {
  const limpio = texto.trim().replace(/\s+/g, " ");
  if (!limpio) return "";

  const palabras = limpio.split(" ");
  const conLetras = palabras.filter((palabra) => /\p{L}/u.test(palabra));
  if (conLetras.length === 0) return limpio;

  const todasMayusculas = conLetras.every(
    (palabra) =>
      palabra === palabra.toLocaleUpperCase("es-MX") &&
      palabra !== palabra.toLocaleLowerCase("es-MX"),
  );
  const inicianMayuscula = conLetras.filter((palabra) => /^\p{Lu}/u.test(palabra)).length;
  const pareceTitulo = inicianMayuscula / conLetras.length >= 0.8;

  if (!todasMayusculas && !pareceTitulo) return capitalizarPrimera(limpio);

  return palabras
    .map((palabra, indice) => {
      const prefijo = palabra.match(/^[^\p{L}\p{N}]*/u)?.[0] ?? "";
      const sufijo = palabra.match(/[^\p{L}\p{N}]*$/u)?.[0] ?? "";
      const nucleo = palabra.slice(prefijo.length, palabra.length - sufijo.length);
      if (!nucleo) return palabra;

      const esAcronimo =
        nucleo.length > 1 && ACRONIMOS_TITULO.has(nucleo.toLocaleUpperCase("es-MX"));
      const tieneNumero = /\p{N}/u.test(nucleo);
      const tieneMayusculaInterna = /^\p{Lu}?\p{Ll}+\p{Lu}/u.test(nucleo);
      if (esAcronimo || tieneNumero || tieneMayusculaInterna) {
        return `${prefijo}${nucleo}${sufijo}`;
      }

      const minusculas = nucleo.toLocaleLowerCase("es-MX");
      return `${prefijo}${indice === 0 ? capitalizarPrimera(minusculas) : minusculas}${sufijo}`;
    })
    .join(" ");
}

/** Fecha corta para metadatos: "31 dic, 14:05". */
export function formatearFechaCorta(iso: string): string {
  try {
    return format(parseISO(iso), "d MMM, HH:mm", { locale: es });
  } catch {
    return iso;
  }
}
