/**
 * Catálogo oficial de canales de atención y comunicación de Komanda.
 *
 * Los valores internos se conservan en inglés por compatibilidad con la base
 * de datos y las RPC, pero la interfaz debe mostrar siempre las etiquetas en
 * español definidas aquí.
 *
 * Valores históricos (`ticket_comment`, `other`) no forman parte del catálogo
 * oficial: se conservan solo para lectura y trazabilidad de registros previos.
 */
export const CANALES_OFICIALES = [
  "email",
  "phone",
  "manual",
  "in_person",
  "whatsapp",
] as const;

export type CanalOficial = (typeof CANALES_OFICIALES)[number];

export const CANAL_LABEL: Record<CanalOficial, string> = {
  email: "Correo",
  phone: "Llamada",
  manual: "Manual",
  in_person: "Presencial",
  whatsapp: "WhatsApp",
};

export const CANAL_OPTIONS: ReadonlyArray<{
  value: CanalOficial;
  label: string;
}> = CANALES_OFICIALES.map((value) => ({
  value,
  label: CANAL_LABEL[value],
}));

export const CANALES_HISTORICOS = ["ticket_comment", "other"] as const;
export type CanalHistorico = (typeof CANALES_HISTORICOS)[number];
export type CanalAlmacenado = CanalOficial | CanalHistorico;

const CANALES_OFICIALES_SET = new Set<string>(CANALES_OFICIALES);

export function esCanalOficial(valor: unknown): valor is CanalOficial {
  return typeof valor === "string" && CANALES_OFICIALES_SET.has(valor);
}

export const CANAL_HISTORICO_LABEL: Record<CanalHistorico, string> = {
  ticket_comment: "Comentario histórico",
  other: "Registro histórico",
};

/** Etiqueta de presentación para canales oficiales e históricos. */
export function etiquetaCanal(canal: string | null | undefined): string {
  if (!canal) return "Sin canal";
  if (esCanalOficial(canal)) return CANAL_LABEL[canal];
  if (canal === "ticket_comment" || canal === "other") {
    return CANAL_HISTORICO_LABEL[canal];
  }
  return "Canal no reconocido";
}

/** Devuelve el canal oficial o `null` si el valor no pertenece al catálogo. */
export function normalizarCanalOficial(valor: unknown): CanalOficial | null {
  return esCanalOficial(valor) ? valor : null;
}
