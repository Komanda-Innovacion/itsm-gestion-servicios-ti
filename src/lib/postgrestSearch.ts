/**
 * Utilidades para construir filtros de búsqueda remota seguros para PostgREST.
 *
 * Los términos del usuario se incluyen dentro de un `.or(...)`, por lo que
 * deben sanearse: coma, paréntesis, asterisco, porcentaje y barra invertida
 * tienen significado especial en la sintaxis de filtros de PostgREST.
 */

/** Quita los caracteres con significado especial en filtros PostgREST y acota el término. */
export function sanitizeSearchTerm(term: string): string {
  return term
    .replace(/[,()*%\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/**
 * Construye la condición `columna.ilike.%término%` para varias columnas,
 * lista para pasar a `.or(...)`. Devuelve cadena vacía si el término queda vacío.
 */
export function buildIlikeOrFilter(term: string, columns: string[]): string {
  const sanitized = sanitizeSearchTerm(term);
  if (!sanitized) return "";
  return columns.map((column) => `${column}.ilike.%${sanitized}%`).join(",");
}
