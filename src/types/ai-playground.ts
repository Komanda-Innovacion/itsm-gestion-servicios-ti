/**
 * Tipos del AI Playground (Fase C/D).
 * Separados de los tipos del asistente general (ai-assistant) porque
 * el Playground usa tool-calling con datos estructurados, no RAG de
 * base de conocimiento.
 */

export interface PlaygroundChatToolResult {
  nombre: string;
  ok: boolean;
  argumentos?: Record<string, unknown>;
  error?: string | null;
}

export interface PlaygroundChatResponse {
  respuesta: string;
  /** Proveedor efectivo (openai | anthropic | openrouter), si el servidor lo reporta. */
  proveedor?: string;
  modelo_usado: string | null;
  herramientas: PlaygroundChatToolResult[];
  tokens: {
    entrada: number | null;
    salida: number | null;
  };
  rondas: number;
  latencia_ms: number;
  incompleto?: boolean;
}

export interface PlaygroundConversation {
  id: string;
  titulo: string;
  mensajes: PlaygroundMessage[];
  creado_en: string;
  actualizado_en: string;
}

export interface PlaygroundMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  herramientas?: PlaygroundChatToolResult[];
  modelo?: string | null;
  latencia_ms?: number;
  error?: string;
}

export interface PlaygroundSuggestedQuestion {
  texto: string;
  descripcion?: string;
  habilitada: boolean;
}

/** Preguntas sugeridas iniciales (Fase D). */
export const PLAYGROUND_SUGGESTED_QUESTIONS: PlaygroundSuggestedQuestion[] = [
  {
    texto: "Resume los tickets abiertos del mes actual",
    descripcion: "Totales, categorías y criticidad",
    habilitada: true,
  },
  {
    texto: "Identifica las causas más frecuentes de incidencias",
    descripcion: "Análisis por categoría y unidad de negocio",
    habilitada: true,
  },
  {
    texto: "¿Cuál es el tiempo promedio y mediana de resolución en los últimos 30 días?",
    descripcion: "Métricas de cierre y desempeño",
    habilitada: true,
  },
  {
    texto: "Compara los tickets del mes actual con el anterior",
    descripcion: "Tendencias de volumen y categorías",
    habilitada: true,
  },
  {
    texto: "¿Qué sucursales presentan más incidencias?",
    descripcion: "Distribución geográfica de tickets",
    habilitada: true,
  },
  {
    texto: "¿Qué técnicos tienen mayor carga de trabajo pendiente?",
    descripcion: "Tickets abiertos por asignado",
    habilitada: true,
  },
  {
    texto: "Resume los incidentes críticos que continúan abiertos",
    descripcion: "Prioridad crítica sin cerrar",
    habilitada: true,
  },
  {
    texto: "Identifica tickets recurrentes relacionados con el mismo equipo",
    descripcion: "Repetición por asset/serial",
    habilitada: true,
  },
  {
    texto: "Resume el historial de un ticket específico (TCK-XXXXXX)",
    descripcion: "Cronología y comentarios",
    habilitada: true,
  },
];
