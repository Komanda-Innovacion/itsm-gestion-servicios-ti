/**
 * Decodificación de texto de correos respetando el charset MIME y con
 * fallback a windows-1252 cuando el UTF-8 produce caracteres de reemplazo.
 * Sin APIs de Deno a nivel de módulo.
 */

function normalizarCharset(raw?: string | null): string | null {
  const limpio = String(raw ?? "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .toLowerCase();
  if (!limpio) return null;
  if (limpio === "utf8" || limpio === "utf-8") return "utf-8";
  if (
    limpio === "latin1" ||
    limpio === "latin-1" ||
    limpio === "iso-8859-1" ||
    limpio === "iso8859-1" ||
    limpio === "cp1252" ||
    limpio === "windows-1252"
  ) {
    return "windows-1252";
  }
  return limpio;
}

function decodificarConLabel(bytes: Uint8Array, label: string): string | null {
  try {
    return new TextDecoder(label, { fatal: false }).decode(bytes);
  } catch {
    return null;
  }
}

function contieneReemplazo(texto: string): boolean {
  return texto.includes("\uFFFD");
}

/**
 * Decodifica bytes usando el charset declarado. Si el resultado contiene
 * U+FFFD (carácter de reemplazo) y el charset era UTF-8/ausente, reintenta
 * como windows-1252 para recuperar acentos de correos mal etiquetados.
 */
export function decodeBytesWithCharset(
  bytes: Uint8Array,
  charset?: string | null,
): string {
  const declarado = normalizarCharset(charset) ?? "utf-8";
  let texto = decodificarConLabel(bytes, declarado);

  if (texto === null) {
    texto = decodificarConLabel(bytes, "utf-8") ?? "";
  }

  const esUtf8OIncierto =
    declarado === "utf-8" || declarado === "us-ascii" || declarado === "ascii";
  if (esUtf8OIncierto && contieneReemplazo(texto)) {
    const windows = decodificarConLabel(bytes, "windows-1252");
    if (windows !== null && !contieneReemplazo(windows)) return windows;
  }

  return texto;
}

/**
 * Corrige mojibake típico ("Buenos dÃ­as" -> "Buenos días") cuando el texto
 * llega ya como string pero conserva bytes UTF-8 leídos como Latin-1.
 */
export function repararMojibakeUtf8(texto: string): string {
  if (!texto || (!/[ÃÂ]/.test(texto) && !texto.includes("\uFFFD"))) return texto;
  try {
    const bytes = Uint8Array.from(Array.from(texto), (ch) => ch.charCodeAt(0) & 0xff);
    const reparado = decodificarConLabel(bytes, "utf-8");
    if (reparado && !contieneReemplazo(reparado)) return reparado;
  } catch {
    // Se conserva el texto original si no se puede reparar.
  }
  return texto;
}

/** Decodifica una respuesta HTTP usando el charset de su Content-Type. */
export function decodeResponseText(bytes: Uint8Array, contentType?: string | null): string {
  const match = String(contentType ?? "").match(/charset\s*=\s*["']?([^;"'\s]+)/i);
  return repararMojibakeUtf8(decodeBytesWithCharset(bytes, match?.[1] ?? null));
}
