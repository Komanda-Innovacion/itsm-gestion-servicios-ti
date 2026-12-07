/**
 * Registro de herramientas de solo lectura del AI Playground (Fase C + E).
 *
 * Cada herramienta:
 *  - Declara nombre y descripción que se envían al modelo (formato OpenAI
 *    tools) y un esquema JSON de parámetros.
 *  - Valida y normaliza los argumentos que devuelva el modelo ANTES de
 *    ejecutar nada contra la base de datos. Si el modelo pide una
 *    herramienta inexistente o argumentos inválidos, la operación se
 *    rechaza (el modelo nunca elige tablas ni escribe SQL).
 *
 * Este módulo NO usa APIs de Deno: también lo consumen los tests de Vitest
 * (misma fuente de verdad para el backend y las pruebas).
 */

export interface EsquemaParametros {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
}

export interface DefinicionHerramienta<N = string> {
  /** Nombre exacto que verá el modelo. */
  nombre: N;
  descripcion: string;
  esquemaParametros: EsquemaParametros;
  /**
   * Función SQL (RPC de PostgREST) que ejecuta esta herramienta. Distinta del
   * nombre expuesto al modelo: el modelo no puede hacer RPC directo.
   */
  funcionRpc: string;
  /**
   * Traducción argumentos normalizados → parámetros con nombre del RPC.
   * El nombre del RPC y de sus parámetros no deben asumirse iguales a los
   * del modelo: la correspondencia es explícita aquí.
   */
  mapearArgumentosRpc?(args: Record<string, unknown>): Record<string, unknown>;
  /** Validación + normalización. Nunca lanza: devuelve {ok} | {error}. */
  validar(args: unknown): ResultadoValidacion<Record<string, unknown>>;
}

export type ResultadoValidacion<T> = { ok: true; argumentos: T } | { ok: false; error: string };

/** Estados vigentes del enum ticket_status (mirar migraciones del esquema). */
const ESTATUS_VALIDOS = new Set(["sin_asignar", "nuevo", "abierto", "pendiente", "cerrado"]);

/** Prioridades vigentes del enum ticket_priority. */
const PRIORIDADES_VALIDAS = new Set(["baja", "media", "alta", "critica"]);

/** Límites de ventana: evita descargar históricos enormes por error del modelo. */
export const DIAS_MIN = 1;
export const DIAS_MAX = 365;

function leerEnteroPositivo(valor: unknown): number | null {
  if (typeof valor === "number" && Number.isInteger(valor) && valor > 0) return valor;
  // El modelo a veces serializa enteros como texto ("30").
  if (typeof valor === "string" && /^-?\d+$/.test(valor.trim())) {
    return parseInt(valor.trim(), 10);
  }
  return null;
}

function leerEnteroEnRango(valor: unknown, min: number, max: number): number | null {
  const n = leerEnteroPositivo(valor);
  if (n === null) return null;
  if (n < min || n > max) return null;
  return n;
}

/** get_ticket_summary (Fase C): resumen agregado de tickets de la ventana. */
const getTicketSummary: DefinicionHerramienta<"get_ticket_summary"> = {
  nombre: "get_ticket_summary",
  descripcion:
    "Resumen agregado de tickets de soporte de una ventana de días: totales por estado, " +
    "por prioridad, por categoría y por unidad de negocio, además de tiempos de resolución " +
    "(promedio/mediana/p90 en horas) de los tickets cerrados en la ventana. Solo lectura. " +
    "Los datos excluyen tickets fusionados (merged).",
  esquemaParametros: {
    type: "object",
    properties: {
      dias: {
        type: "integer",
        description: "Ventana de días hacia atrás desde hoy (1-365).",
        minimum: DIAS_MIN,
        maximum: DIAS_MAX,
      },
      estado: {
        type: "string",
        description:
          "Filtro opcional de estado exacto: sin_asignar | nuevo | abierto | pendiente | cerrado. " +
          "Omitir para considerar todos los estados.",
        enum: [...ESTATUS_VALIDOS],
      },
    },
    required: ["dias"],
  },
  funcionRpc: "get_ai_playground_ticket_summary",
  mapearArgumentosRpc(args: Record<string, unknown>): Record<string, unknown> {
    const entrada: Record<string, unknown> = { p_dias: args.dias };
    if (typeof args.estado === "string") entrada.p_estado = args.estado;
    return entrada;
  },
  validar(args: unknown): ResultadoValidacion<Record<string, unknown>> {
    if (typeof args !== "object" || args === null) {
      return { ok: false, error: "Los argumentos deben ser un objeto." };
    }
    const entra = args as Record<string, unknown>;

    const dias = leerEnteroPositivo(entra.dias);
    if (dias === null) {
      return {
        ok: false,
        error: "El parámetro 'dias' es obligatorio y debe ser un entero positivo.",
      };
    }
    if (dias < DIAS_MIN || dias > DIAS_MAX) {
      return {
        ok: false,
        error: `El parámetro 'dias' debe estar entre ${DIAS_MIN} y ${DIAS_MAX}.`,
      };
    }

    let estado: string | null = null;
    if (entra.estado !== undefined && entra.estado !== null) {
      if (typeof entra.estado !== "string" || !ESTATUS_VALIDOS.has(entra.estado)) {
        return {
          ok: false,
          error:
            "El parámetro 'estado' debe ser uno de: sin_asignar, nuevo, abierto, pendiente, cerrado.",
        };
      }
      estado = entra.estado;
    }

    return {
      ok: true,
      argumentos: { dias, ...(estado ? { estado } : {}) },
    };
  },
};

/** get_ticket_metrics (Fase E): métricas agregadas por dimensiones. */
const getTicketMetrics: DefinicionHerramienta<"get_ticket_metrics"> = {
  nombre: "get_ticket_metrics",
  descripcion:
    "Métricas agregadas de tickets en una ventana: conteos por estado, prioridad, categoría, " +
    "unidad de negocio y técnico asignado. Incluye totales y porcentajes. Solo lectura.",
  esquemaParametros: {
    type: "object",
    properties: {
      dias: {
        type: "integer",
        description: "Ventana de días hacia atrás desde hoy (1-365).",
        minimum: DIAS_MIN,
        maximum: DIAS_MAX,
      },
      estado: {
        type: "string",
        description:
          "Filtro opcional de estado (sin_asignar | nuevo | abierto | pendiente | cerrado).",
        enum: [...ESTATUS_VALIDOS],
      },
      prioridad: {
        type: "string",
        description: "Filtro opcional de prioridad (baja | media | alta | critica).",
        enum: [...PRIORIDADES_VALIDAS],
      },
    },
    required: ["dias"],
  },
  funcionRpc: "get_ai_playground_ticket_metrics",
  mapearArgumentosRpc(args: Record<string, unknown>): Record<string, unknown> {
    const entrada: Record<string, unknown> = { p_dias: args.dias };
    if (typeof args.estado === "string") entrada.p_estado = args.estado;
    if (typeof args.prioridad === "string") entrada.p_prioridad = args.prioridad;
    return entrada;
  },
  validar(args: unknown): ResultadoValidacion<Record<string, unknown>> {
    if (typeof args !== "object" || args === null) {
      return { ok: false, error: "Los argumentos deben ser un objeto." };
    }
    const entra = args as Record<string, unknown>;

    const dias = leerEnteroPositivo(entra.dias);
    if (dias === null) {
      return {
        ok: false,
        error: "El parámetro 'dias' es obligatorio y debe ser un entero positivo.",
      };
    }
    if (dias < DIAS_MIN || dias > DIAS_MAX) {
      return {
        ok: false,
        error: `El parámetro 'dias' debe estar entre ${DIAS_MIN} y ${DIAS_MAX}.`,
      };
    }

    let estado: string | null = null;
    if (entra.estado !== undefined && entra.estado !== null) {
      if (typeof entra.estado !== "string" || !ESTATUS_VALIDOS.has(entra.estado)) {
        return {
          ok: false,
          error:
            "El parámetro 'estado' debe ser uno de: sin_asignar, nuevo, abierto, pendiente, cerrado.",
        };
      }
      estado = entra.estado;
    }

    let prioridad: string | null = null;
    if (entra.prioridad !== undefined && entra.prioridad !== null) {
      if (typeof entra.prioridad !== "string" || !PRIORIDADES_VALIDAS.has(entra.prioridad)) {
        return {
          ok: false,
          error: "El parámetro 'prioridad' debe ser uno de: baja, media, alta, critica.",
        };
      }
      prioridad = entra.prioridad;
    }

    return {
      ok: true,
      argumentos: { dias, ...(estado ? { estado } : {}), ...(prioridad ? { prioridad } : {}) },
    };
  },
};

/** get_ticket_trends (Fase E): serie temporal de tickets. */
const getTicketTrends: DefinicionHerramienta<"get_ticket_trends"> = {
  nombre: "get_ticket_trends",
  descripcion:
    "Serie temporal de tickets en una ventana: tickets creados, cerrados y abiertos por día/semana/mes. " +
    "Permite detectar picos, tendencias y comparar períodos. Solo lectura.",
  esquemaParametros: {
    type: "object",
    properties: {
      dias: {
        type: "integer",
        description: "Ventana de días hacia atrás desde hoy (7-365).",
        minimum: 7,
        maximum: DIAS_MAX,
      },
      granularidad: {
        type: "string",
        description:
          "Granularidad de la serie: 'day' (diario), 'week' (semanal), 'month' (mensual).",
        enum: ["day", "week", "month"],
      },
      estado: {
        type: "string",
        description:
          "Filtro opcional de estado (sin_asignar | nuevo | abierto | pendiente | cerrado).",
        enum: [...ESTATUS_VALIDOS],
      },
    },
    required: ["dias"],
  },
  funcionRpc: "get_ai_playground_ticket_trends",
  mapearArgumentosRpc(args: Record<string, unknown>): Record<string, unknown> {
    const entrada: Record<string, unknown> = { p_dias: args.dias };
    if (typeof args.granularidad === "string") entrada.p_granularidad = args.granularidad;
    if (typeof args.estado === "string") entrada.p_estado = args.estado;
    return entrada;
  },
  validar(args: unknown): ResultadoValidacion<Record<string, unknown>> {
    if (typeof args !== "object" || args === null) {
      return { ok: false, error: "Los argumentos deben ser un objeto." };
    }
    const entra = args as Record<string, unknown>;

    const dias = leerEnteroEnRango(entra.dias, 7, DIAS_MAX);
    if (dias === null) {
      return {
        ok: false,
        error: "El parámetro 'dias' es obligatorio y debe ser un entero entre 7 y 365.",
      };
    }

    let granularidad: string = "day";
    if (entra.granularidad !== undefined && entra.granularidad !== null) {
      if (
        typeof entra.granularidad !== "string" ||
        !["day", "week", "month"].includes(entra.granularidad)
      ) {
        return {
          ok: false,
          error: "El parámetro 'granularidad' debe ser 'day', 'week' o 'month'.",
        };
      }
      granularidad = entra.granularidad;
    }

    let estado: string | null = null;
    if (entra.estado !== undefined && entra.estado !== null) {
      if (typeof entra.estado !== "string" || !ESTATUS_VALIDOS.has(entra.estado)) {
        return {
          ok: false,
          error:
            "El parámetro 'estado' debe ser uno de: sin_asignar, nuevo, abierto, pendiente, cerrado.",
        };
      }
      estado = entra.estado;
    }

    return {
      ok: true,
      argumentos: { dias, granularidad, ...(estado ? { estado } : {}) },
    };
  },
};

/** get_branch_ticket_metrics (Fase E): métricas por sucursal/unidad de negocio. */
const getBranchTicketMetrics: DefinicionHerramienta<"get_branch_ticket_metrics"> = {
  nombre: "get_branch_ticket_metrics",
  descripcion:
    "Métricas de tickets agrupadas por unidad de negocio (sucursal): total, abiertos, cerrados, " +
    "tiempo promedio de resolución y top categorías por sucursal. Solo lectura.",
  esquemaParametros: {
    type: "object",
    properties: {
      dias: {
        type: "integer",
        description: "Ventana de días hacia atrás desde hoy (1-365).",
        minimum: DIAS_MIN,
        maximum: DIAS_MAX,
      },
      unidad_negocio_id: {
        type: "string",
        description: "UUID opcional de una unidad de negocio específica para filtrar.",
        format: "uuid",
      },
    },
    required: ["dias"],
  },
  funcionRpc: "get_ai_playground_branch_ticket_metrics",
  mapearArgumentosRpc(args: Record<string, unknown>): Record<string, unknown> {
    const entrada: Record<string, unknown> = { p_dias: args.dias };
    if (typeof args.unidad_negocio_id === "string")
      entrada.p_unidad_negocio_id = args.unidad_negocio_id;
    return entrada;
  },
  validar(args: unknown): ResultadoValidacion<Record<string, unknown>> {
    if (typeof args !== "object" || args === null) {
      return { ok: false, error: "Los argumentos deben ser un objeto." };
    }
    const entra = args as Record<string, unknown>;

    const dias = leerEnteroPositivo(entra.dias);
    if (dias === null) {
      return {
        ok: false,
        error: "El parámetro 'dias' es obligatorio y debe ser un entero positivo.",
      };
    }
    if (dias < DIAS_MIN || dias > DIAS_MAX) {
      return {
        ok: false,
        error: `El parámetro 'dias' debe estar entre ${DIAS_MIN} y ${DIAS_MAX}.`,
      };
    }

    let unidadId: string | null = null;
    if (entra.unidad_negocio_id !== undefined && entra.unidad_negocio_id !== null) {
      if (
        typeof entra.unidad_negocio_id !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(entra.unidad_negocio_id)
      ) {
        return { ok: false, error: "El parámetro 'unidad_negocio_id' debe ser un UUID válido." };
      }
      unidadId = entra.unidad_negocio_id;
    }

    return {
      ok: true,
      argumentos: { dias, ...(unidadId ? { unidad_negocio_id: unidadId } : {}) },
    };
  },
};

/** get_technician_workload (Fase E): carga de trabajo por técnico. */
const getTechnicianWorkload: DefinicionHerramienta<"get_technician_workload"> = {
  nombre: "get_technician_workload",
  descripcion:
    "Carga de trabajo de técnicos: tickets abiertos/pendientes asignados, por prioridad y categoría. " +
    "Permite identificar cuellos de botella y balancear carga. Solo lectura.",
  esquemaParametros: {
    type: "object",
    properties: {
      dias: {
        type: "integer",
        description: "Ventana de días hacia atrás para considerar tickets (1-365).",
        minimum: DIAS_MIN,
        maximum: DIAS_MAX,
      },
      tecnico_id: {
        type: "string",
        description: "UUID opcional de un técnico específico para filtrar.",
        format: "uuid",
      },
    },
    required: ["dias"],
  },
  funcionRpc: "get_ai_playground_technician_workload",
  mapearArgumentosRpc(args: Record<string, unknown>): Record<string, unknown> {
    const entrada: Record<string, unknown> = { p_dias: args.dias };
    if (typeof args.tecnico_id === "string") entrada.p_tecnico_id = args.tecnico_id;
    return entrada;
  },
  validar(args: unknown): ResultadoValidacion<Record<string, unknown>> {
    if (typeof args !== "object" || args === null) {
      return { ok: false, error: "Los argumentos deben ser un objeto." };
    }
    const entra = args as Record<string, unknown>;

    const dias = leerEnteroPositivo(entra.dias);
    if (dias === null) {
      return {
        ok: false,
        error: "El parámetro 'dias' es obligatorio y debe ser un entero positivo.",
      };
    }
    if (dias < DIAS_MIN || dias > DIAS_MAX) {
      return {
        ok: false,
        error: `El parámetro 'dias' debe estar entre ${DIAS_MIN} y ${DIAS_MAX}.`,
      };
    }

    let tecnicoId: string | null = null;
    if (entra.tecnico_id !== undefined && entra.tecnico_id !== null) {
      if (typeof entra.tecnico_id !== "string" || !/^[0-9a-f-]{36}$/i.test(entra.tecnico_id)) {
        return { ok: false, error: "El parámetro 'tecnico_id' debe ser un UUID válido." };
      }
      tecnicoId = entra.tecnico_id;
    }

    return {
      ok: true,
      argumentos: { dias, ...(tecnicoId ? { tecnico_id: tecnicoId } : {}) },
    };
  },
};

/** get_recurring_incidents (Fase E): incidentes recurrentes por equipo/título. */
const getRecurringIncidents: DefinicionHerramienta<"get_recurring_incidents"> = {
  nombre: "get_recurring_incidents",
  descripcion:
    "Identifica incidentes recurrentes: tickets con mismo asset_id o título similar " +
    "en la ventana. Devuelve grupos con ≥2 ocurrencias, frecuencia y última ocurrencia. Solo lectura.",
  esquemaParametros: {
    type: "object",
    properties: {
      dias: {
        type: "integer",
        description: "Ventana de días hacia atrás (30-365).",
        minimum: 30,
        maximum: DIAS_MAX,
      },
      min_ocurrencias: {
        type: "integer",
        description: "Mínimo de ocurrencias para considerar recurrente (default 2).",
        minimum: 2,
        maximum: 50,
      },
    },
    required: ["dias"],
  },
  funcionRpc: "get_ai_playground_recurring_incidents",
  mapearArgumentosRpc(args: Record<string, unknown>): Record<string, unknown> {
    const entrada: Record<string, unknown> = { p_dias: args.dias };
    if (typeof args.min_ocurrencias === "number") entrada.p_min_ocurrencias = args.min_ocurrencias;
    return entrada;
  },
  validar(args: unknown): ResultadoValidacion<Record<string, unknown>> {
    if (typeof args !== "object" || args === null) {
      return { ok: false, error: "Los argumentos deben ser un objeto." };
    }
    const entra = args as Record<string, unknown>;

    const dias = leerEnteroEnRango(entra.dias, 30, DIAS_MAX);
    if (dias === null) {
      return {
        ok: false,
        error: "El parámetro 'dias' es obligatorio y debe ser un entero entre 30 y 365.",
      };
    }

    let minOcurrencias = 2;
    if (entra.min_ocurrencias !== undefined && entra.min_ocurrencias !== null) {
      const n = leerEnteroEnRango(entra.min_ocurrencias, 2, 50);
      if (n === null) {
        return {
          ok: false,
          error: "El parámetro 'min_ocurrencias' debe ser un entero entre 2 y 50.",
        };
      }
      minOcurrencias = n;
    }

    return {
      ok: true,
      argumentos: { dias, min_ocurrencias: minOcurrencias },
    };
  },
};

/** get_ticket_history (Fase E): historial completo de un ticket específico. */
const getTicketHistory: DefinicionHerramienta<"get_ticket_history"> = {
  nombre: "get_ticket_history",
  descripcion:
    "Historial completo de un ticket: cronología de cambios de estado, prioridad, asignado, " +
    "comentarios (públicos e internos) y adjuntos. Solo lectura.",
  esquemaParametros: {
    type: "object",
    properties: {
      ticket_id: {
        type: "string",
        description: "UUID del ticket a consultar.",
        format: "uuid",
      },
      ticket_number: {
        type: "string",
        description: "Número de ticket alternativo (ej. TCK-000123) si no se tiene el UUID.",
        pattern: "^TCK-\\d{6}$",
      },
      incluir_comentarios: {
        type: "boolean",
        description: "Si incluir comentarios (default true).",
      },
    },
    required: [],
  },
  funcionRpc: "get_ai_playground_ticket_history",
  mapearArgumentosRpc(args: Record<string, unknown>): Record<string, unknown> {
    const entrada: Record<string, unknown> = {};
    if (typeof args.ticket_id === "string") entrada.p_ticket_id = args.ticket_id;
    if (typeof args.ticket_number === "string") entrada.p_ticket_number = args.ticket_number;
    if (typeof args.incluir_comentarios === "boolean")
      entrada.p_incluir_comentarios = args.incluir_comentarios;
    return entrada;
  },
  validar(args: unknown): ResultadoValidacion<Record<string, unknown>> {
    if (typeof args !== "object" || args === null) {
      return { ok: false, error: "Los argumentos deben ser un objeto." };
    }
    const entra = args as Record<string, unknown>;

    const tieneId = typeof entra.ticket_id === "string" && /^[0-9a-f-]{36}$/i.test(entra.ticket_id);
    const tieneNumero =
      typeof entra.ticket_number === "string" && /^TCK-\d{6}$/.test(entra.ticket_number);

    if (!tieneId && !tieneNumero) {
      return {
        ok: false,
        error: "Debe proporcionar 'ticket_id' (UUID) o 'ticket_number' (TCK-XXXXXX).",
      };
    }

    let incluirComentarios = true;
    if (entra.incluir_comentarios !== undefined) {
      if (typeof entra.incluir_comentarios !== "boolean") {
        return { ok: false, error: "El parámetro 'incluir_comentarios' debe ser booleano." };
      }
      incluirComentarios = entra.incluir_comentarios;
    }

    return {
      ok: true,
      argumentos: {
        ...(tieneId ? { ticket_id: entra.ticket_id } : {}),
        ...(tieneNumero ? { ticket_number: entra.ticket_number } : {}),
        incluir_comentarios: incluirComentarios,
      },
    };
  },
};

/** Catálogo autorizado: el modelo solo puede invocar estos nombres. */
export const HERRAMIENTAS_PLAYGROUND = [
  getTicketSummary,
  getTicketMetrics,
  getTicketTrends,
  getBranchTicketMetrics,
  getTechnicianWorkload,
  getRecurringIncidents,
  getTicketHistory,
] as const;

export type NombreHerramientaPlayground = (typeof HERRAMIENTAS_PLAYGROUND)[number]["nombre"];

export function herramientaPorNombre(nombre: string): DefinicionHerramienta | undefined {
  return HERRAMIENTAS_PLAYGROUND.find((h) => h.nombre === nombre);
}

/** Formato OpenAI tools: lo que se envía en "tools" del chat completions. */
export function herramientasFormatoOpenRouter() {
  return HERRAMIENTAS_PLAYGROUND.map((h) => ({
    type: "function",
    function: {
      name: h.nombre,
      description: h.descripcion,
      parameters: h.esquemaParametros,
    },
  }));
}
