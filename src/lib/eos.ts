import { formatInTimezone } from "@/config/timezone";
import type {
  EosAsiento,
  EosCalificacionValor,
  EosIssue,
  EosMetrica,
  EosMetricaDireccion,
  EosRock,
  EosRockEstado,
  EosIssueEstado,
  EosIssuePrioridad,
  EosTendencia,
  EosValorSemana,
} from "@/types/eos";

export const ESTADOS_ROCK: readonly EosRockEstado[] = [
  "no_iniciado",
  "en_proceso",
  "en_riesgo",
  "completado",
  "cancelado",
];

export const ETIQUETAS_ESTADO_ROCK: Record<EosRockEstado, string> = {
  no_iniciado: "No iniciado",
  en_proceso: "En proceso",
  en_riesgo: "En riesgo",
  completado: "Completado",
  cancelado: "Cancelado",
};

export const DIRECCIONES_METRICA: readonly EosMetricaDireccion[] = [
  "mayor_mejor",
  "menor_mejor",
];

export const ETIQUETAS_DIRECCION: Record<EosMetricaDireccion, string> = {
  mayor_mejor: "Mayor es mejor",
  menor_mejor: "Menor es mejor",
};

export const ESTADOS_ISSUE: readonly EosIssueEstado[] = [
  "abierto",
  "en_analisis",
  "en_discusion",
  "en_resolucion",
  "resuelto",
  "descartado",
];

export const ETIQUETAS_ESTADO_ISSUE: Record<EosIssueEstado, string> = {
  abierto: "Abierto",
  en_analisis: "En análisis",
  en_discusion: "En discusión",
  en_resolucion: "En resolución",
  resuelto: "Resuelto",
  descartado: "Descartado",
};

/** Siguiente paso del flujo IDS (Identificar, Discutir, Resolver). */
export const SIGUIENTE_ESTADO_IDS: Partial<Record<EosIssueEstado, EosIssueEstado>> = {
  abierto: "en_analisis",
  en_analisis: "en_resolucion",
  en_discusion: "en_resolucion",
  en_resolucion: "resuelto",
};

export const ETIQUETAS_ACCION_IDS: Partial<Record<EosIssueEstado, string>> = {
  abierto: "Iniciar análisis",
  en_analisis: "Pasar a resolución",
  en_discusion: "Pasar a resolución",
  en_resolucion: "Resolver",
};

export const ORDEN_PRIORIDAD_ISSUE: Record<EosIssuePrioridad, number> = {
  critica: 0,
  alta: 1,
  media: 2,
  baja: 3,
};

export const PRIORIDADES_ISSUE: readonly EosIssuePrioridad[] = [
  "baja",
  "media",
  "alta",
  "critica",
];

export const ETIQUETAS_PRIORIDAD_ISSUE: Record<EosIssuePrioridad, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  critica: "Crítica",
};

const RE_FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

function parsearFechaUTC(fecha: string | Date): Date {
  if (fecha instanceof Date) {
    if (Number.isNaN(fecha.getTime())) throw new Error("Fecha inválida");
    return new Date(
      Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate()),
    );
  }
  const valor = fecha.trim();
  const soloFecha = valor.length >= 10 ? valor.slice(0, 10) : valor;
  if (RE_FECHA_ISO.test(soloFecha)) {
    const [anio, mes, dia] = soloFecha.split("-").map(Number);
    const d = new Date(Date.UTC(anio, mes - 1, dia));
    if (
      d.getUTCFullYear() === anio &&
      d.getUTCMonth() === mes - 1 &&
      d.getUTCDate() === dia
    ) {
      return d;
    }
    throw new Error("Fecha inválida");
  }
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) throw new Error("Fecha inválida");
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function formatearFechaISO(fecha: Date): string {
  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getUTCDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

/**
 * Normaliza cualquier fecha a la clave canónica de semana EOS: el lunes de
 * esa semana en UTC con formato YYYY-MM-DD.
 */
export function lunesDeSemana(fecha: string | Date): string {
  const base = parsearFechaUTC(fecha);
  const diaSemana = base.getUTCDay();
  const desplazamiento = diaSemana === 0 ? -6 : 1 - diaSemana;
  base.setUTCDate(base.getUTCDate() + desplazamiento);
  return formatearFechaISO(base);
}

export function domingoDeSemana(fecha: string | Date): string {
  return sumarDias(lunesDeSemana(fecha), 6);
}

export function sumarDias(fecha: string | Date, dias: number): string {
  const base = parsearFechaUTC(fecha);
  base.setUTCDate(base.getUTCDate() + dias);
  return formatearFechaISO(base);
}

/**
 * Devuelve la fecha ISO (UTC) de la próxima L10: hoy si es lunes; si no,
 * el lunes siguiente (para un domingo es mañana lunes).
 */
export function proximaFechaISO(fecha: string | Date = new Date()): string {
  const base = parsearFechaUTC(fecha);
  const diaSemana = base.getUTCDay();
  if (diaSemana === 1) return formatearFechaISO(base);
  const desplazamiento = diaSemana === 0 ? 1 : 8 - diaSemana;
  base.setUTCDate(base.getUTCDate() + desplazamiento);
  return formatearFechaISO(base);
}

export function trimestreDeFecha(fecha: string | Date): string {
  const base = parsearFechaUTC(fecha);
  const anio = base.getUTCFullYear();
  const trimestre = Math.floor(base.getUTCMonth() / 3) + 1;
  return `${anio}-Q${trimestre}`;
}

export function trimestreActual(fecha: string | Date = new Date()): string {
  return trimestreDeFecha(fecha);
}

export function opcionesTrimestre(centro: string = trimestreActual()): string[] {
  const [anioTexto, trimestreTexto] = centro.split("-Q");
  const anioBase = Number(anioTexto);
  const trimestreBase = Number(trimestreTexto);
  if (!Number.isFinite(anioBase) || !Number.isFinite(trimestreBase)) {
    return [centro];
  }
  const indiceBase = anioBase * 4 + (trimestreBase - 1);
  const opciones: string[] = [];
  for (let i = -4; i <= 4; i += 1) {
    const indice = indiceBase + i;
    const anio = Math.floor(indice / 4);
    const trimestre = (indice % 4) + 1;
    opciones.push(`${anio}-Q${trimestre}`);
  }
  return opciones;
}

export type EstadoSemaforo = "verde" | "rojo" | "sin_datos";

/**
 * Determina el semáforo de una métrica según su dirección, meta y valor real.
 * Sin meta o sin captura no se puede evaluar: devuelve "sin_datos".
 */
export function evaluarEstado(
  direccion: EosMetricaDireccion,
  meta: number | null | undefined,
  real: number | null | undefined,
): EstadoSemaforo {
  if (meta === null || meta === undefined || real === null || real === undefined) {
    return "sin_datos";
  }
  if (!Number.isFinite(meta) || !Number.isFinite(real)) return "sin_datos";
  const cumple = direccion === "menor_mejor" ? real <= meta : real >= meta;
  return cumple ? "verde" : "rojo";
}

export function calcularTendencia(
  direccion: EosMetricaDireccion,
  actual: number | null | undefined,
  anterior: number | null | undefined,
): EosTendencia {
  if (
    actual === null ||
    actual === undefined ||
    anterior === null ||
    anterior === undefined ||
    !Number.isFinite(actual) ||
    !Number.isFinite(anterior)
  ) {
    return { sentido: "sin_datos", favorable: null, diferencia: null };
  }
  const diferencia = actual - anterior;
  if (diferencia === 0) {
    return { sentido: "igual", favorable: null, diferencia: 0 };
  }
  const sube = diferencia > 0;
  const favorable = direccion === "menor_mejor" ? !sube : sube;
  return {
    sentido: sube ? "sube" : "baja",
    favorable,
    diferencia,
  };
}

/** Un Issue sigue abierto mientras no esté resuelto ni descartado. */
export function esIssueAbierto(issue: Pick<EosIssue, "estado">): boolean {
  return issue.estado !== "resuelto" && issue.estado !== "descartado";
}

/**
 * Porcentaje de Rocks en verde del trimestre: completados sobre el total
 * activo (excluye cancelados), redondeado al entero. Sin Rocks activos es 0.
 */
export function calcularPorcentajeRocksVerdes(
  rocks: ReadonlyArray<Pick<EosRock, "estado">>,
): number {
  const activos = rocks.filter((rock) => rock.estado !== "cancelado");
  if (activos.length === 0) return 0;
  const completados = activos.filter((rock) => rock.estado === "completado").length;
  return Math.round((completados / activos.length) * 100);
}

/** Top de Issues abiertos ordenados por prioridad y luego por antigüedad. */
export function seleccionarIssuesPrioritarios(
  issues: ReadonlyArray<EosIssue>,
  limite = 5,
): EosIssue[] {
  return issues
    .filter(esIssueAbierto)
    .slice()
    .sort((a, b) => {
      const porPrioridad = ORDEN_PRIORIDAD_ISSUE[a.prioridad] - ORDEN_PRIORIDAD_ISSUE[b.prioridad];
      if (porPrioridad !== 0) return porPrioridad;
      return b.created_at.localeCompare(a.created_at);
    })
    .slice(0, Math.max(0, limite));
}

/** Métricas activas cuyo valor de la semana está fuera de meta (semáforo rojo). */
export function obtenerMetricasEnRojo(
  metricas: ReadonlyArray<EosMetrica>,
  valores: ReadonlyArray<EosValorSemana>,
  semana: string,
): EosMetrica[] {
  const porMetrica = new Map<string, EosValorSemana>();
  for (const valor of valores) {
    if (valor.semana_inicio === semana) porMetrica.set(valor.metrica_id, valor);
  }
  return metricas.filter((metrica) => {
    const valor = porMetrica.get(metrica.id);
    const meta = valor?.meta ?? metrica.meta ?? null;
    const real = valor?.valor ?? null;
    return evaluarEstado(metrica.direccion, meta, real) === "rojo";
  });
}

export function formatearNumero(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return "—";
  return new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 }).format(valor);
}

export function formatearFechaCorta(fecha: string | null | undefined): string {
  if (!fecha) return "—";
  try {
    const base = parsearFechaUTC(fecha);
    return new Intl.DateTimeFormat("es-MX", {
      timeZone: "UTC",
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(base);
  } catch {
    return fecha;
  }
}

export function formatearFechaHora(fecha: string | null | undefined): string {
  if (!fecha) return "—";
  const d = new Date(fecha);
  if (Number.isNaN(d.getTime())) return fecha;
  return formatInTimezone(d, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function escaparCsv(valor: string | number | null | undefined): string {
  const texto = valor === null || valor === undefined ? "" : String(valor);
  if (/[",\r\n]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

const PREFIJO_VINETA_VALOR = /^\s*(?:[-*•·]+|\d+[.)])\s*/;

/**
 * Extrae los valores centrales del V/TO: un valor por línea, ignorando
 * líneas vacías y prefijos de lista (-, *, •, 1., 1)).
 */
export function extraerValoresCentrales(texto: string | null | undefined): string[] {
  if (!texto) return [];
  return texto
    .split(/\r?\n/)
    .map((linea) => linea.replace(PREFIJO_VINETA_VALOR, "").trim())
    .filter((linea) => linea.length > 0);
}

export interface ResumenPeopleAnalyzer {
  totalValores: number;
  evaluados: number;
  pendientes: number;
  positivos: number;
  masMenos: number;
  negativos: number;
  cumpleGenteCorrecta: boolean;
}

/**
 * Resumen por persona del People Analyzer. "Gente correcta" se cumple cuando
 * todos los valores del V/TO están calificados y ninguno es '-'.
 */
export function calcularResumenPeopleAnalyzer(
  totalValores: number,
  calificaciones: ReadonlyArray<EosCalificacionValor | null | undefined>,
): ResumenPeopleAnalyzer {
  const total = Math.max(0, totalValores);
  let positivos = 0;
  let masMenos = 0;
  let negativos = 0;

  for (let i = 0; i < total; i += 1) {
    const valor = calificaciones[i];
    if (valor === "+") positivos += 1;
    else if (valor === "+/-") masMenos += 1;
    else if (valor === "-") negativos += 1;
  }

  const evaluados = positivos + masMenos + negativos;
  const pendientes = Math.max(0, total - evaluados);

  return {
    totalValores: total,
    evaluados,
    pendientes,
    positivos,
    masMenos,
    negativos,
    cumpleGenteCorrecta: total > 0 && pendientes === 0 && negativos === 0,
  };
}

/**
 * Indica si asignar `padreId` como jefe de `asientoId` generaría un ciclo
 * (un asiento reportando a sí mismo o a uno de sus subordinados).
 */
export function asientoGeneraCiclo(
  asientos: ReadonlyArray<Pick<EosAsiento, "id" | "reporta_a">>,
  asientoId: string | null | undefined,
  padreId: string | null | undefined,
): boolean {
  if (!asientoId || !padreId) return false;
  if (asientoId === padreId) return true;

  const padrePorId = new Map(asientos.map((asiento) => [asiento.id, asiento.reporta_a]));
  let actual: string | null = padreId;
  const visitados = new Set<string>();

  while (actual) {
    if (actual === asientoId) return true;
    if (visitados.has(actual)) return false;
    visitados.add(actual);
    actual = padrePorId.get(actual) ?? null;
  }

  return false;
}

export interface EosAsientoNodo extends EosAsiento {
  hijos: EosAsientoNodo[];
}

/**
 * Arma el bosque jerárquico de asientos ordenado por `orden` y nombre.
 * Los asientos huérfanos o en ciclos se muestran como raíces para no perderlos.
 */
export function construirArbolAsientos(asientos: readonly EosAsiento[]): EosAsientoNodo[] {
  const ordenados = [...asientos].sort(
    (a, b) =>
      a.orden - b.orden ||
      a.nombre_asiento.localeCompare(b.nombre_asiento, "es", { sensitivity: "base" }),
  );
  const porId = new Map(ordenados.map((asiento) => [asiento.id, asiento]));
  const hijosPorPadre = new Map<string | null, EosAsiento[]>();

  for (const asiento of ordenados) {
    const padreId =
      asiento.reporta_a && porId.has(asiento.reporta_a) && asiento.reporta_a !== asiento.id
        ? asiento.reporta_a
        : null;
    const lista = hijosPorPadre.get(padreId) ?? [];
    lista.push(asiento);
    hijosPorPadre.set(padreId, lista);
  }

  const visitados = new Set<string>();
  const construir = (asiento: EosAsiento): EosAsientoNodo => {
    visitados.add(asiento.id);
    const hijos = (hijosPorPadre.get(asiento.id) ?? [])
      .filter((hijo) => !visitados.has(hijo.id))
      .map(construir);
    return { ...asiento, hijos };
  };

  const raices = (hijosPorPadre.get(null) ?? []).map(construir);
  for (const asiento of ordenados) {
    if (!visitados.has(asiento.id)) {
      raices.push(construir(asiento));
    }
  }

  return raices;
}
