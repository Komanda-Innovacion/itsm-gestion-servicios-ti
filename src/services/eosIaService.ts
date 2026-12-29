import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type {
  EosBorradorVtoIa,
  EosCausaRaizIa,
  EosIssue,
  EosResumenL10Ia,
} from "@/types/eos";
const cliente = supabase as unknown as SupabaseClient;

type ErrorConContexto = {
  message?: string;
  context?: Response;
};

async function mensajeDeError(error: ErrorConContexto): Promise<string> {
  try {
    if (error.context && typeof error.context.clone === "function") {
      const cuerpo = (await error.context.clone().json()) as { error?: unknown };
      if (typeof cuerpo?.error === "string" && cuerpo.error.trim()) {
        return cuerpo.error.trim();
      }
    }
  } catch {
    // Si no se puede leer el cuerpo del error se usa el mensaje genérico.
  }
  return error.message?.trim() || "No se pudo completar la solicitud al asistente EOS.";
}

async function invocarEosIa<T>(cuerpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await cliente.functions.invoke("eos-ai", { body: cuerpo });
  if (error) {
    const detalle = await mensajeDeError(error as ErrorConContexto);
    throw new Error(detalle);
  }
  if (data && typeof data === "object" && "error" in data) {
    const mensaje = (data as { error?: unknown }).error;
    if (typeof mensaje === "string" && mensaje.trim()) {
      throw new Error(mensaje.trim());
    }
  }
  if (!data) {
    throw new Error("El asistente EOS no devolvió respuesta.");
  }
  return data as T;
}

export const eosIaService = {
  /** Genera un resumen con acuerdos, issues y to-dos a partir de una minuta. */
  resumenL10(minutaId: string): Promise<EosResumenL10Ia> {
    return invocarEosIa<EosResumenL10Ia>({ accion: "resumen_l10", minutaId });
  },

  /** Sugiere causas raíz y siguientes pasos para un Issue. */
  causaRaiz(
    issue: Pick<EosIssue, "id" | "titulo" | "descripcion" | "prioridad" | "estado" | "causa_raiz">,
  ): Promise<EosCausaRaizIa> {
    return invocarEosIa<EosCausaRaizIa>({
      accion: "causa_raiz",
      issue: {
        id: issue.id,
        titulo: issue.titulo,
        descripcion: issue.descripcion,
        prioridad: issue.prioridad,
        estado: issue.estado,
        causa_raiz: issue.causa_raiz,
      },
    });
  },

  /** Convierte notas de una sesión en un borrador estructurado del V/TO. */
  borradorVto(notas: string): Promise<EosBorradorVtoIa> {
    return invocarEosIa<EosBorradorVtoIa>({ accion: "borrador_vto", notas });
  },
};
