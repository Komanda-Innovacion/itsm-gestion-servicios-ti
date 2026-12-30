/**
 * Catálogo oficial de canales de Komanda para Edge Functions.
 *
 * Mismo catálogo que `src/types/channels.ts`; se mantiene separado para que
 * Deno no dependa de rutas del frontend. Valores internos en inglés por
 * compatibilidad con el esquema; las etiquetas visibles son en español.
 *
 * Valores históricos (`ticket_comment`, `other`) no son canales oficiales y
 * no se aceptan como filtros nuevos; los registros antiguos permanecen en BD.
 */
export const CANALES_OFICIALES = [
  "email",
  "phone",
  "manual",
  "in_person",
  "whatsapp",
] as const;

export type CanalOficial = (typeof CANALES_OFICIALES)[number];

export const CANALES_OFICIALES_SET: ReadonlySet<string> = new Set(CANALES_OFICIALES);

export const ETIQUETAS_CANAL_OFICIAL: Record<CanalOficial, string> = {
  email: "Correo",
  phone: "Llamada",
  manual: "Manual",
  in_person: "Presencial",
  whatsapp: "WhatsApp",
};

export const CANALES_HISTORICOS = ["ticket_comment", "other"] as const;
export type CanalHistorico = (typeof CANALES_HISTORICOS)[number];

export function esCanalOficial(valor: unknown): valor is CanalOficial {
  return typeof valor === "string" && CANALES_OFICIALES_SET.has(valor);
}

export function normalizarCanalOficial(valor: unknown): CanalOficial | null {
  return esCanalOficial(valor) ? valor : null;
}

/** Mensaje de validación reutilizable (canales internos oficiales). */
export const MENSAJE_CANAL_INVALIDO =
  "Canal inválido. Valores permitidos: email (correo), phone (llamada), manual, in_person (presencial), whatsapp.";
