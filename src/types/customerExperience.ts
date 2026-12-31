/** Tipos de Komanda Intelligence Dashboard — Customer Experience Intelligence. */

import {
  CANAL_HISTORICO_LABEL,
  CANAL_LABEL,
  type CanalAlmacenado,
  type CanalOficial,
} from "./channels";

export type SentimentIA = "positive" | "neutral" | "negative" | "mixed" | "undetermined";
export type NivelIA = "low" | "medium" | "high" | "critical" | "unknown";
export type SpeakerRoleIA = "customer" | "agent" | "system" | "internal" | "unknown";

/** Canal oficial para filtros y métricas nuevas. */
export type CanalInteraccion = CanalOficial;
/** Canal almacenado en registros; incluye valores históricos de solo lectura. */
export type CanalInteraccionAlmacenado = CanalAlmacenado;
export type SolucionPercepcion =
  | "confirmed"
  | "partial"
  | "not_confirmed"
  | "insufficient_evidence";

export interface EvidenceItemIA {
  excerpt: string;
  category: string;
  explanation: string;
}

export interface CustomerExperienceFilterState {
  /** Periodo en días hacia atrás desde hoy. */
  periodDays: number;
  clientId: string | null;
  branchId: string | null;
  channel: CanalInteraccion | null;
  sentiment: SentimentIA | null;
  risk: "low" | "medium" | "high" | "critical" | null;
  agentId: string | null;
}

export const CUSTOMER_EXPERIENCE_FILTROS_INICIALES: CustomerExperienceFilterState = {
  periodDays: 30,
  clientId: null,
  branchId: null,
  channel: null,
  sentiment: null,
  risk: null,
  agentId: null,
};

export interface CustomerExperienceOverview {
  period: { from: string; to: string };
  filters: Record<string, string | null>;
  coverage: {
    customer: {
      eligible: number;
      analyzed: number;
      insufficient_evidence: number;
      coverage_pct: number | null;
    };
    agent: {
      eligible: number;
      analyzed: number;
      insufficient_evidence: number;
      coverage_pct: number | null;
    };
  };
  customer_sentiment: {
    analyzed: number;
    distribution: Record<SentimentIA, number>;
    distribution_pct: Record<SentimentIA, number | null>;
    avg_sentiment_score: number | null;
    high_frustration: number;
    frustration_index: number | null;
  };
  agent_communication: {
    analyzed: number;
    avg_clarity: number | null;
    avg_empathy: number | null;
    avg_professionalism: number | null;
    avg_resolution_orientation: number | null;
    avg_next_steps_clarity: number | null;
    follow_up_commitment_pct: number | null;
    low_next_steps: number;
    improvement_opportunities: number;
  };
  experience: {
    risky_tickets: number;
    clients_at_risk: number;
    closed_without_confirmation: number;
    unanswered_conversations: number;
    tickets_with_evolution: number;
    tickets_improving: number;
    tickets_deteriorating: number;
    alerts_new: number;
    alerts_open: number;
  };
  correlations: {
    note: string;
    sla_vs_sentiment: {
      measurable_tickets: number;
      breached_tickets: number;
      breached_negative: number | null;
      breached_analyzed: number;
      ok_negative: number | null;
      ok_analyzed: number;
      breached_negative_pct: number | null;
      ok_negative_pct: number | null;
    };
    resolution_vs_sentiment: {
      negative_closed: number;
      negative_avg_hours: number | null;
      other_closed: number;
      other_avg_hours: number | null;
    };
  };
  last_updated_at: string | null;
  data_quality?: {
    capture_started_at: string | null;
    period_precedes_capture: boolean;
    coverage_basis?: string;
    note?: string;
  };
}

export interface CustomerExperienceTrendPoint {
  bucket: string;
  eligible_customer: number;
  analyzed_customer: number;
  positive: number;
  neutral: number;
  negative: number;
  mixed: number;
  undetermined: number;
  avg_sentiment_score: number | null;
  high_frustration: number;
  eligible_agent: number;
  analyzed_agent: number;
  avg_clarity: number | null;
  avg_empathy: number | null;
  avg_professionalism: number | null;
  avg_resolution_orientation: number | null;
  avg_next_steps_clarity: number | null;
}

export type EvolucionTicket =
  | "improving"
  | "stable"
  | "deteriorating"
  | "baseline"
  | "indeterminate";

export interface CustomerExperienceRiskTicket {
  ticket_id: string;
  ticket_number: string;
  ticket_title: string;
  ticket_status: string;
  priority: string | null;
  calculated_priority: string | null;
  client_id: string | null;
  client_name: string | null;
  contact_name: string | null;
  branch_name: string | null;
  assigned_to: string | null;
  agent_name: string | null;
  last_customer_at: string | null;
  customer_interactions: number;
  analyzed_customer: number;
  negative_count: number;
  high_frustration_count: number;
  avg_sentiment_score: number | null;
  last_sentiment: SentimentIA | null;
  last_frustration: NivelIA | null;
  last_experience_risk: NivelIA | null;
  last_solution_perception: SolucionPercepcion | null;
  last_confidence: number | null;
  last_evidence: EvidenceItemIA[] | null;
  last_recommendation: string | null;
  evolution: EvolucionTicket;
  unanswered: boolean;
  communication_gap: boolean;
  risk_level: "low" | "medium" | "high" | "critical";
  risk_reasons: string[] | null;
}

export interface CustomerExperienceAlert {
  id: string;
  ticket_id: string;
  interaction_id: string | null;
  analysis_id: string | null;
  alert_type: string;
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  description: string;
  evidence: EvidenceItemIA[] | null;
  recommendation: string | null;
  status: "new" | "acknowledged" | "in_progress" | "resolved" | "dismissed";
  assigned_to: string | null;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  tickets?: {
    ticket_number?: string | null;
    title?: string | null;
    client_id?: string | null;
    branch_id?: string | null;
    helpdesk_clients?: { full_name?: string | null } | null;
    contacts?: { full_name?: string | null } | null;
  } | null;
}

export interface CustomerExperienceTimelineItem {
  interaction_id: string;
  ticket_id: string;
  channel: CanalInteraccionAlmacenado;
  source_type: string;
  source_id: string;
  speaker_role: SpeakerRoleIA;
  occurred_at: string;
  processing_status: string;
  analysis_id: string | null;
  sentiment: SentimentIA | null;
  sentiment_score: number | null;
  frustration_level: NivelIA | null;
  urgency_level: NivelIA | null;
  experience_risk: NivelIA | null;
  intent: string | null;
  customer_effort: NivelIA | null;
  clarity_score: number | null;
  empathy_score: number | null;
  professionalism_score: number | null;
  resolution_orientation_score: number | null;
  next_steps_clarity_score: number | null;
  follow_up_commitment: boolean | null;
  solution_perception: SolucionPercepcion | null;
  topics: string[] | null;
  evidence: EvidenceItemIA[] | null;
  recommendation: string | null;
  confidence: number | null;
  insufficient_evidence: boolean | null;
  provider: string | null;
  model: string | null;
  prompt_version: string | null;
  schema_version: string | null;
  analyzed_at: string | null;
}

export interface CustomerExperienceCopilotResponse {
  respuesta: string;
  respondido_por_ia: boolean;
  periodo: { from: string; to: string };
  registros_utilizados: {
    interacciones_elegibles: number;
    interacciones_analizadas: number;
    cobertura_cliente_pct: number | null;
    cobertura_agente_pct: number | null;
    tickets_riesgo_mostrados: number;
    alertas_mostradas: number;
    /** Conteos de análisis con sentimiento undetermined; null = no disponible. */
    analisis_undetermined_cliente?: number | null;
    analisis_undetermined_agente?: number | null;
    analisis_undetermined_total?: number | null;
    /** Conteos de análisis persistidos con insufficient_evidence=true; null = no disponible. */
    analisis_insufficient_evidence_cliente?: number | null;
    analisis_insufficient_evidence_agente?: number | null;
    analisis_insufficient_evidence_total?: number | null;
  };
  evidencia: Array<{ tipo: string; id: string; referencia: string; detalle: string }>;
  proveedor?: string;
  modelo?: string;
  uso?: { promptTokens: number | null; completionTokens: number | null; totalTokens: number | null };
  limitaciones: string[];
}

export interface CustomerExperienceFilterOptions {
  clientes: Array<{ id: string; nombre: string }>;
  sucursales: Array<{ id: string; nombre: string }>;
  agentes: Array<{ id: string; nombre: string }>;
}

export const SENTIMENT_LABEL: Record<SentimentIA, string> = {
  positive: "Positivo",
  neutral: "Neutral",
  negative: "Negativo",
  mixed: "Mixto",
  undetermined: "Indeterminado",
};

export const NIVEL_LABEL: Record<NivelIA, string> = {
  low: "Bajo",
  medium: "Medio",
  high: "Alto",
  critical: "Crítico",
  unknown: "Desconocido",
};

export const EVOLUTION_LABEL: Record<EvolucionTicket, string> = {
  improving: "Mejora",
  stable: "Sin cambio significativo",
  deteriorating: "Deterioro",
  baseline: "Línea base",
  indeterminate: "Sin datos suficientes",
};

export const ALERT_STATUS_LABEL: Record<CustomerExperienceAlert["status"], string> = {
  new: "Nueva",
  acknowledged: "Reconocida",
  in_progress: "En seguimiento",
  resolved: "Resuelta",
  dismissed: "Descartada",
};

export const ALERT_TYPE_LABEL: Record<string, string> = {
  high_frustration: "Frustración alta",
  negative_sentiment: "Sentimiento negativo",
  experience_deterioration: "Deterioro de experiencia",
  communication_gap: "Brecha de comunicación",
  unanswered_customer: "Sin respuesta",
  closed_without_confirmation: "Cierre sin confirmación",
  recurring_dissatisfaction: "Inconformidad recurrente",
  experience_risk: "Riesgo de experiencia",
};

/** Etiquetas visibles: catálogo oficial en español + etiquetas históricas. */
export const CHANNEL_LABEL: Record<CanalInteraccionAlmacenado, string> = {
  ...CANAL_LABEL,
  ...CANAL_HISTORICO_LABEL,
};

export const SPEAKER_LABEL: Record<SpeakerRoleIA, string> = {
  customer: "Cliente",
  agent: "Agente",
  system: "Sistema",
  internal: "Interno",
  unknown: "Desconocido",
};

export const SOLUTION_LABEL: Record<SolucionPercepcion, string> = {
  confirmed: "Solución confirmada",
  partial: "Solución parcial",
  not_confirmed: "Sin confirmación",
  insufficient_evidence: "Evidencia insuficiente",
};
