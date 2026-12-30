export interface InferenciaCopiloto {
  etiqueta: string;
  contenido: string;
}

export interface RespuestaCopilotoPartes {
  diagnostico: string;
  inferencia: InferenciaCopiloto | null;
  limitaciones: string[];
}

const RE_LIMITACION =
  /^\s*(?:[-*]\s*)?(?:#{1,6}\s*)?(?:\*\*|__)?\s*(Limitaci[oó]n(?:es)?|Nota metodol[oó]gica)\s*:?\s*(?:\*\*|__)?\s*:?\s*(.*)$/i;

const RE_INFERENCIA =
  /^\s*(?:[-*]\s*)?(?:#{1,6}\s*)?(?:\*\*|__)?\s*((?:INFERENCIA|RECOMENDACI[OÓ]N|RECOMENDACIONES|ACCIONES RECOMENDADAS|ACCI[OÓ]N RECOMENDADA|SIGUIENTES PASOS)[^:\n*]*?)\s*:?\s*(?:\*\*|__)?\s*:?\s*(.*)$/i;

/** Línea que abre otra sección de nivel superior (no contenido interno). */
const RE_OTRA_SECCION =
  /^\s*(?:#{1,6}\s+)?(?:\*\*|__)?\s*(HECHOS?|EVIDENCIAS?|CONTEXTO|INFERENCIA|RECOMENDACI[OÓ]N(?:ES)?|LIMITACI[OÓ]N(?:ES)?|NOTA METODOL[OÓ]GICA)\b[^*\n]*(?:\*\*|__)?\s*:?\s*$/i;

interface SeccionExtraida {
  idx: number;
  fin: number;
  etiqueta: string;
  contenido: string;
}

function markdownAPlano(texto: string): string {
  return texto
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "• ")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extraerSeccion(lineas: string[], regexInicio: RegExp): SeccionExtraida | null {
  const idx = lineas.findIndex((linea) => regexInicio.test(linea));
  if (idx === -1) return null;
  const coincidencia = lineas[idx].match(regexInicio);
  if (!coincidencia) return null;

  let fin = lineas.length;
  for (let i = idx + 1; i < lineas.length; i += 1) {
    if (RE_OTRA_SECCION.test(lineas[i])) {
      fin = i;
      break;
    }
  }

  return {
    idx,
    fin,
    etiqueta: coincidencia[1] ?? "",
    contenido: [coincidencia[2] ?? "", ...lineas.slice(idx + 1, fin)].join("\n").trim(),
  };
}

function etiquetaInferencia(etiqueta: string): string {
  const normalizada = etiqueta.toLocaleUpperCase("es-MX");
  if (normalizada.includes("INFERENCIA")) return "Inferencia";
  if (normalizada.includes("ACCION")) return "Acción recomendada";
  if (normalizada.includes("SIGUIENTES")) return "Siguientes pasos";
  if (normalizada.includes("RECOMENDACI")) return "Recomendación";
  return "Inferencia";
}

/**
 * Separa una respuesta Markdown del copiloto en:
 * - diagnóstico (cuerpo principal),
 * - inferencia/recomendación accionable (si existe),
 * - limitaciones o nota metodológica (para el tooltip de cobertura).
 */
export function parsearRespuestaCopiloto(texto: string): RespuestaCopilotoPartes {
  const lineas = texto.replace(/\r\n?/g, "\n").split("\n");
  const limitaciones: string[] = [];
  let cuerpo = [...lineas];

  const bloqueLimitacion = extraerSeccion(cuerpo, RE_LIMITACION);
  if (bloqueLimitacion) {
    const limitePlano = markdownAPlano(bloqueLimitacion.contenido);
    if (limitePlano) limitaciones.push(limitePlano);
    cuerpo = [...cuerpo.slice(0, bloqueLimitacion.idx), ...cuerpo.slice(bloqueLimitacion.fin)];
  }

  let inferencia: InferenciaCopiloto | null = null;
  const bloqueInferencia = extraerSeccion(cuerpo, RE_INFERENCIA);
  if (bloqueInferencia) {
    const contenido = bloqueInferencia.contenido.trim();
    if (contenido) {
      inferencia = {
        etiqueta: etiquetaInferencia(bloqueInferencia.etiqueta),
        contenido,
      };
    }
    cuerpo = [...cuerpo.slice(0, bloqueInferencia.idx), ...cuerpo.slice(bloqueInferencia.fin)];
  }

  const diagnostico = cuerpo
    .join("\n")
    .replace(/^\s*---+\s*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { diagnostico, inferencia, limitaciones };
}
