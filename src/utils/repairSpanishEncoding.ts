const REPLACEMENT_CHAR = "\uFFFD";
const LETTER = "A-Za-zÁÉÍÓÚÜÑáéíóúüñ";
const WORD_PREFIX = `(?<![${LETTER}])`;
const WORD_SUFFIX = `(?![${LETTER}])`;

interface PalabraReparable {
  pattern: RegExp;
  replacement: string;
}

const PALABRAS: PalabraReparable[] = [
  { pattern: new RegExp(`${WORD_PREFIX}d\uFFFDas${WORD_SUFFIX}`, "gi"), replacement: "días" },
  { pattern: new RegExp(`${WORD_PREFIX}d\uFFFDa${WORD_SUFFIX}`, "gi"), replacement: "día" },
  { pattern: new RegExp(`${WORD_PREFIX}podr\uFFFDan${WORD_SUFFIX}`, "gi"), replacement: "podrían" },
  { pattern: new RegExp(`${WORD_PREFIX}podr\uFFFDa${WORD_SUFFIX}`, "gi"), replacement: "podría" },
  { pattern: new RegExp(`${WORD_PREFIX}env\uFFFDan${WORD_SUFFIX}`, "gi"), replacement: "envían" },
  { pattern: new RegExp(`${WORD_PREFIX}env\uFFFDo${WORD_SUFFIX}`, "gi"), replacement: "envío" },
  { pattern: new RegExp(`${WORD_PREFIX}tamb(?:i)?\uFFFDn${WORD_SUFFIX}`, "gi"), replacement: "también" },
  { pattern: new RegExp(`${WORD_PREFIX}aqu\uFFFD${WORD_SUFFIX}`, "gi"), replacement: "aquí" },
  { pattern: new RegExp(`${WORD_PREFIX}as\uFFFD${WORD_SUFFIX}`, "gi"), replacement: "así" },
  { pattern: new RegExp(`${WORD_PREFIX}a\uFFFDos${WORD_SUFFIX}`, "gi"), replacement: "años" },
  { pattern: new RegExp(`${WORD_PREFIX}a\uFFFDo${WORD_SUFFIX}`, "gi"), replacement: "año" },
];

function preservarMayusculas(original: string, reemplazo: string): string {
  const esTodoMayusculas =
    original === original.toLocaleUpperCase("es") &&
    original !== original.toLocaleLowerCase("es");
  if (esTodoMayusculas) return reemplazo.toLocaleUpperCase("es");

  const originalEmpiezaMayuscula =
    original.length > 0 && original[0] === original[0].toLocaleUpperCase("es") &&
    original[0] !== original[0].toLocaleLowerCase("es");
  if (originalEmpiezaMayuscula) {
    return reemplazo[0].toLocaleUpperCase("es") + reemplazo.slice(1);
  }
  return reemplazo;
}

/**
 * Repara acentos y eñes sustituidos por el carácter de reemplazo Unicode
 * (`\uFFFD`) en palabras frecuentes de soporte técnico en español.
 *
 * - Si el texto no contiene `\uFFFD`, se devuelve exactamente igual (sin costo).
 * - Conserva la mayúscula inicial de la palabra original.
 */
export function repairBrokenSpanishEncoding(text: string): string {
  if (!text || !text.includes(REPLACEMENT_CHAR)) return text;

  let repaired = text;

  for (const { pattern, replacement } of PALABRAS) {
    repaired = repaired.replace(pattern, (match) =>
      preservarMayusculas(match, replacement),
    );
  }

  // Sufijos frecuentes: -ción y -sión.
  repaired = repaired.replace(/ci\uFFFDn/gi, (match) =>
    preservarMayusculas(match, "ción"),
  );
  repaired = repaired.replace(/si\uFFFDn/gi, (match) =>
    preservarMayusculas(match, "sión"),
  );
  repaired = repaired.replace(/s\uFFFDn/gi, (match) =>
    preservarMayusculas(match, "sión"),
  );

  return repaired;
}
