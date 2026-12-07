/**
 * Lógica pura del módulo de suscripciones (sin dependencias, sin imports con
 * alias): se comparte entre la app (src), los tests (Vitest) y la Edge
 * Function (Deno la importa por ruta relativa con extensión .ts).
 */
import type {
  CanalNotificacion,
  EstadoSuscripcion,
  EventoSubscripcion,
  Periodicidad,
  ReglaNotificacion,
  Suscripcion,
} from "../types/subscription";

// ---------------------------------------------------------------------------
// Fechas y zona horaria
// ---------------------------------------------------------------------------

/** Fecha 'YYYY-MM-DD' de "hoy" en la zona horaria indicada (Intlsoporta Deno y browser). */
export function hoyEnZona(timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
  }
}

/** Días entre dos fechas 'YYYY-MM-DD' (b - a en días). */
export function diasEntre(a: string, b: string): number {
  const [ya, ma, da] = a.split("-").map(Number);
  const [yb, mb, db] = b.split("-").map(Number);
  const ta = Date.UTC(ya, ma - 1, da);
  const tb = Date.UTC(yb, mb - 1, db);
  return Math.round((tb - ta) / 86_400_000);
}

/**
 * Suma meses a una fecha 'YYYY-MM-DD' recortando al último día del mes
 * destino (ej. 31/ene + 1 mes = 28/feb).
 */
export function agregarMeses(fechaISO: string, meses: number): string {
  const [y, m, d] = fechaISO.split("-").map(Number);
  const base = new Date(Date.UTC(y, m - 1 + meses, 1));
  const anio = base.getUTCFullYear();
  const mes = base.getUTCMonth();
  const ultimoDia = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  const dia = Math.min(d, ultimoDia);
  return `${anio}-${String(mes + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Periodicidad e importes
// ---------------------------------------------------------------------------

/** Número de meses que cubre cada periodicidad (null si hay que calcularlo). */
const MESES_POR_PERIODICIDAD: Partial<Record<Periodicidad, number>> = {
  mensual: 1,
  bimestral: 2,
  trimestral: 3,
  semestral: 6,
  anual: 12,
  bienal: 24,
};

/** Meses de la periodicidad; 'personalizada' usa dias_periodicidad / 30 redondeo arriba. */
export function mesesPorPeriodicidad(
  periodicidad: Periodicidad,
  diasPersonalizados?: number | null,
): number | null {
  const fija = MESES_POR_PERIODICIDAD[periodicidad];
  if (fija) return fija;
  if (periodicidad === "personalizada") {
    if (!diasPersonalizados || diasPersonalizados <= 0) return null;
    return Math.max(0.5, Math.round((diasPersonalizados / 30) * 10) / 10);
  }
  return null;
}

/** Gasto mensual equivalente (con impuestos) a partir de los datos del registro. */
export function gastoMensualEquivalente(sub: {
  importe: number;
  impuestos_pct?: number | null;
  periodicidad: Periodicidad;
  dias_periodicidad?: number | null;
}): number {
  const meses = mesesPorPeriodicidad(sub.periodicidad, sub.dias_periodicidad);
  const conImpuestos = sub.importe * (1 + (sub.impuestos_pct ?? 0) / 100);
  if (!meses) return conImpuestos; // personalizada sin días: se asume pagada al mes
  return conImpuestos / meses;
}

/** Próximo vencimiento/cargo tras pagar un periodo: fecha + meses o días de periodicidad. */
export function futuroVencimiento(
  fechaISO: string,
  periodicidad: Periodicidad,
  diasPersonalizados?: number | null,
): string {
  // La periodicidad personalizada opera en días (pueden equivaler a meses
  // fraccionarios, que agregarMeses no puede representar).
  if (periodicidad === "personalizada") {
    const dias = diasPersonalizados && diasPersonalizados > 0 ? diasPersonalizados : 30;
    return agregarDias(fechaISO, dias);
  }
  const meses = mesesPorPeriodicidad(periodicidad);
  return agregarMeses(fechaISO, meses ?? 1);
}

function agregarDias(fechaISO: string, dias: number): string {
  const [y, m, d] = fechaISO.split("-").map(Number);
  const t = Date.UTC(y, m - 1, d) + dias * 86_400_000;
  const dt = new Date(t);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Estado derivado
// ---------------------------------------------------------------------------

/** Umbral (días) a partir del cual una suscripción activa se marca "próxima a vencer". */
export const UMBRAL_PROXIMA_VENCER = 30;

/**
 * Estado a mostrar: recalcula activa ↔ próxima a vencer ↔ vencida según
 * fecha_vencimiento, preservando estados manuales (pendiente de renovación,
 * suspendida, cancelada).
 */
export function derivarEstado(
  sub: Pick<Suscripcion, "estado" | "fecha_vencimiento">,
  hoy: string,
): EstadoSuscripcion {
  if (
    sub.estado === "suspendida" ||
    sub.estado === "cancelada" ||
    sub.estado === "pendiente_renovacion"
  ) {
    return sub.estado;
  }
  if (!sub.fecha_vencimiento) return "activa";
  const dias = diasEntre(hoy, sub.fecha_vencimiento);
  if (dias < 0) return "vencida";
  if (dias <= UMBRAL_PROXIMA_VENCER) return "proxima_vencer";
  return "activa";
}

// ---------------------------------------------------------------------------
// Reglas de notificación
// ---------------------------------------------------------------------------

/** Clave de idempotencia por suscripción, evento, fecha objetivo y canal. */
export function buildDedupeKey(
  evento: EventoSubscripcion,
  canal: CanalNotificacion,
  subscriptionId: string,
  fechaObjetivo: string,
): string {
  return `${evento}:${subscriptionId}:${fechaObjetivo}:${canal}`;
}

/**
 * Indica si una regla aplica a una suscripción en una fecha dada:
 * - 'proxima_vencer': exige dias_anticipacion === días restantes.
 * - 'vencida': regla sin días se evalúa cada día mientras siga vencida.
 * - Otros eventos: la regla coincide si el evento es el mismo.
 */
export function reglaAplica(
  regla: ReglaNotificacion,
  evento: EventoSubscripcion,
  sub: Pick<Suscripcion, "categoria_id">,
  diasRestantes: number | null,
): boolean {
  if (!regla.activo || regla.evento !== evento) return false;
  if (regla.categorias.length > 0) {
    if (!sub.categoria_id || !regla.categorias.includes(sub.categoria_id)) return false;
  }
  if (evento === "proxima_vencer") {
    if (regla.dias_anticipacion === null || regla.dias_anticipacion === undefined) return false;
    return diasRestantes !== null && diasRestantes === regla.dias_anticipacion;
  }
  if (evento === "vencida") {
    if (regla.dias_anticipacion !== null) return false;
    return diasRestantes !== null && diasRestantes < 0;
  }
  return diasRestantes === null || true; // eventos administrativos siempre aplican
}

// ---------------------------------------------------------------------------
// Plantillas (solo texto; el HTML se escapa para prevenir inyección)
// ---------------------------------------------------------------------------

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Sustituye {{variables}}; escapa HTML para que las plantillas no ejecuten código. */
export function renderPlantilla(
  plantilla: string,
  variables: Record<string, string>,
  escapar = true,
): string {
  return plantilla.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_m, clave: string) => {
    const valor = variables[clave] ?? "";
    return escapar ? escaparHtml(valor) : valor;
  });
}

/** Formateo de moneda con Intl (es-MX / MXN por defecto según moneda del registro). */
export function formatearMoneda(importe: number, moneda: string): string {
  try {
    return new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: moneda || "MXN",
    }).format(importe);
  } catch {
    return `$${importe.toFixed(2)} ${moneda}`;
  }
}
