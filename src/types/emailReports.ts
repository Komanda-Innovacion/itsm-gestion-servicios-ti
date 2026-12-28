// Tipos compartidos de métricas para las vistas previas de correos ITSM.
export interface SlaMetric {
  medibles: number;
  cumplidos: number;
  rate: number | null;
}

export interface SlaSummary {
  response: SlaMetric;
  resolution: SlaMetric;
  sinPoliza: number;
}

export interface OverdueTicket {
  ticketNumber: string;
  title: string;
  priority: string;
  daysOverdue: number;
  dueAt: string;
}

export interface OverdueMetrics {
  count: number;
  byPriority: Record<string, number>;
  oldest: OverdueTicket[];
}

export interface AgingBucket {
  label: string;
  count: number;
}

export interface AgingTicket {
  ticketNumber: string;
  title: string;
  priority: string;
  daysOpen: number;
}

export interface AgingMetrics {
  buckets: AgingBucket[];
  averageDays: number | null;
  oldest: AgingTicket[];
}

export interface RecurringGroup {
  kind: "asset" | "title";
  label: string;
  count: number;
  open: number;
}

export interface RecurringMetrics {
  groups: RecurringGroup[];
  totalGroups: number;
}

export interface ClientActivityItem {
  name: string;
  count: number;
}

export interface ClientActivityMetrics {
  top: ClientActivityItem[];
  totalClients: number;
}
