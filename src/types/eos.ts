export type EosRockEstado =
  | "no_iniciado"
  | "en_proceso"
  | "en_riesgo"
  | "completado"
  | "cancelado";

export type EosMetricaDireccion = "mayor_mejor" | "menor_mejor";

export type EosMetricaFuente = "manual" | "auto";

export type EosIssueEstado =
  | "abierto"
  | "en_analisis"
  | "en_discusion"
  | "en_resolucion"
  | "resuelto"
  | "descartado";

export type EosIssuePrioridad = "baja" | "media" | "alta" | "critica";

export interface EosPerfil {
  id: string;
  full_name: string | null;
  username: string;
  role?: string;
}

export interface EstrategiaMercado {
  mercado_objetivo: string;
  diferenciadores: string[];
  proceso_probado: string;
  garantia: string;
}

export interface EosVto {
  id: string;
  version: number;
  vigente: boolean;
  valores_centrales: string;
  enfoque_central: string;
  meta_10_anios: string;
  estrategia_mercado: EstrategiaMercado;
  imagen_3_anios: string;
  plan_1_anio: string;
  rocks_trimestre: string;
  issues_lista: string;
  aprobado_por: string | null;
  aprobado_en: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface EosAcuerdoResumen {
  id: string;
  folio: string;
  titulo: string;
  porcentaje_avance: number | null;
  estado: string;
}

export interface EosRock {
  id: string;
  titulo: string;
  descripcion: string | null;
  trimestre: string;
  owner_id: string | null;
  fecha_limite: string | null;
  estado: EosRockEstado;
  porcentaje_avance: number;
  acuerdo_id: string | null;
  motivo_incumplimiento: string | null;
  motivo_cancelacion: string | null;
  fecha_completado: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  owner?: EosPerfil | null;
  acuerdo?: EosAcuerdoResumen | null;
}

export interface EosMetrica {
  id: string;
  nombre: string;
  descripcion: string | null;
  unidad: string | null;
  meta: number | null;
  direccion: EosMetricaDireccion;
  fuente: EosMetricaFuente;
  clave_automatica: string | null;
  owner_id: string | null;
  orden: number;
  activo: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  owner?: EosPerfil | null;
}

export interface EosValorSemana {
  id: string;
  metrica_id: string;
  semana_inicio: string;
  meta: number | null;
  valor: number | null;
  nota: string | null;
  registrado_por: string | null;
  created_at: string;
  updated_at: string;
}

export interface EosIssue {
  id: string;
  titulo: string;
  descripcion: string | null;
  prioridad: EosIssuePrioridad;
  estado: EosIssueEstado;
  owner_id: string | null;
  metrica_id: string | null;
  acuerdo_id: string | null;
  ticket_id: string | null;
  meeting_id: string | null;
  fecha_identificacion: string | null;
  fecha_resolucion: string | null;
  causa_raiz: string | null;
  resolucion: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface EosTendencia {
  sentido: "sube" | "baja" | "igual" | "sin_datos";
  favorable: boolean | null;
  diferencia: number | null;
}

export interface EosAsiento {
  id: string;
  nombre_asiento: string;
  persona_id: string | null;
  reporta_a: string | null;
  responsabilidad: string | null;
  orden: number;
  activo: boolean;
  created_at: string;
}

export type EosCalificacionValor = "+" | "+/-" | "-";

export interface EosPeopleAnalyzerCalificacion {
  id: string;
  persona_id: string;
  valor_index: number;
  calificacion: EosCalificacionValor;
  actualizado_por: string | null;
  created_at: string;
}

export interface EosResumenL10IaAcuerdo {
  titulo: string;
  responsable: string | null;
  estado: string | null;
}

export interface EosResumenL10IaIssue {
  titulo: string;
  descripcion: string | null;
  prioridad: string | null;
  estado: string | null;
}

export interface EosResumenL10IaTodo {
  descripcion: string;
  responsable: string | null;
  fecha_limite: string | null;
  estado: string | null;
}

export interface EosResumenL10Ia {
  accion: "resumen_l10";
  resumen: string;
  acuerdos: EosResumenL10IaAcuerdo[];
  issues: EosResumenL10IaIssue[];
  to_dos: EosResumenL10IaTodo[];
  modelo?: string;
}

export interface EosCausaRaizIa {
  accion: "causa_raiz";
  causas_raiz: string[];
  siguientes_pasos: string[];
  modelo?: string;
}

export interface EosVtoBorradorIa {
  valores_centrales: string;
  enfoque_central: string;
  meta_10_anios: string;
  estrategia_mercado: {
    mercado_objetivo: string;
    diferenciadores: [string, string, string];
    proceso_probado: string;
    garantia: string;
  };
  imagen_3_anios: string;
  plan_1_anio: string;
  rocks_trimestre: string;
  issues_lista: string;
}

export interface EosBorradorVtoIa {
  accion: "borrador_vto";
  borrador: EosVtoBorradorIa;
  modelo?: string;
}

export interface EosTodoVencido {
  id: string;
  descripcion: string;
  fecha_limite: string | null;
  estado: string;
  responsable: string | null;
}

export interface EosProximaL10 {
  id: string;
  titulo: string;
  fecha: string;
}
