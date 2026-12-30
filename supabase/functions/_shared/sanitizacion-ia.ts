/**
 * Sanitización de contenido antes de enviarlo a proveedores de IA.
 *
 * Objetivo: reducir datos personales identificables en el texto que sale de
 * Komanda hacia un modelo externo. Es una capa determinista, sin servicios
 * externos ni dependencias de runtime, testeable desde Vitest y Deno.
 *
 * Política fail-closed:
 *  - Ante entrada inválida, error interno, residuo sensible detectable o
 *    sospecha razonable de información personal no resuelta, se devuelve
 *    `{ ok: false, codigo }` y el llamador NO debe invocar al proveedor.
 *  - Nunca se devuelve el texto original como alternativa.
 *  - Los errores solo contienen códigos técnicos, nunca contenido.
 *
 * Marcadores consistentes (sin tabla de correspondencia):
 *  [NOMBRE] [CORREO] [TELEFONO] [DIRECCION] [IDENTIFICADOR] [DATO_SENSIBLE]
 *
 * Limitaciones conocidas: es una capa heurística determinista, no un motor
 * NER ni anonimización completa. Ver privacy-pseudonymization-proposal.md.
 */

export const SANITIZER_VERSION = "2.1";
/** Versión legacy del sanitizador (procesadores previos a Fase 2.2). */
export const SANITIZER_VERSION_LEGACY = "1.0";

export const MARCADORES = {
  nombre: "[NOMBRE]",
  correo: "[CORREO]",
  telefono: "[TELEFONO]",
  direccion: "[DIRECCION]",
  identificador: "[IDENTIFICADOR]",
  datoSensible: "[DATO_SENSIBLE]",
} as const;

export type TipoMarcador = keyof typeof MARCADORES;

export type CodigoExclusionPrivacidad =
  | "entrada_invalida"
  | "error_interno_sanitizacion"
  | "residuo_sensible_detectado";

export type ResultadoSanitizacionIA =
  | {
      ok: true;
      texto: string;
      marcadores: Record<TipoMarcador, number>;
    }
  | { ok: false; codigo: CodigoExclusionPrivacidad };

export interface OpcionesSanitizacionIA {
  maxChars?: number;
}

/** Error seguro para propagar una exclusión sin incluir contenido sensible. */
export class ErrorSanitizacionIA extends Error {
  readonly codigo: CodigoExclusionPrivacidad;

  constructor(codigo: CodigoExclusionPrivacidad) {
    super(`excluido_por_privacidad:${codigo}`);
    this.name = "ErrorSanitizacionIA";
    this.codigo = codigo;
  }
}

/* ─────────────────────────── Patrones base ─────────────────────────── */

// Se aceptan letras Unicode en local y dominio para cubrir homóglifos
// (p. ej. cirílico/griego) que NFKC no pliega a latino.
const RE_EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const RE_EMAIL_TEST = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/u;

// Variantes ofuscadas: (arroba)/(punto), [arroba]/[punto], at/dot,
// (at)/(dot), arroba/punto como palabras. La normalización Unicode previa
// convierte los caracteres de ancho completo y elimina invisibles.
const AT_OFUSCADO =
  "(?:@|\\(\\s*(?:at|arroba)\\s*\\)|\\[\\s*(?:at|arroba)\\s*\\]|\\{\\s*(?:at|arroba)\\s*\\}|<\\s*(?:at|arroba)\\s*>|\\b(?:at|arroba)\\b)";
const DOT_OFUSCADO =
  "(?:\\(\\s*(?:dot|punto)\\s*\\)|\\[\\s*(?:dot|punto)\\s*\\]|\\{\\s*(?:dot|punto)\\s*\\}|<\\s*(?:dot|punto)\\s*>|\\b(?:dot|punto)\\b)";
const LOCAL_OFUSCADO =
  `[A-Za-z0-9._%+-]+(?:\\s*${DOT_OFUSCADO}\\s*[A-Za-z0-9._%+-]+)*`;
const DOMINIO_OFUSCADO =
  `(?:[A-Za-z0-9-]+(?:\\.|\\s*${DOT_OFUSCADO}\\s*))+[A-Za-z]{2,}`;
const RE_EMAIL_OFUSCADO = new RegExp(
  `(?<![A-Za-z0-9._%+-])${LOCAL_OFUSCADO}\\s*${AT_OFUSCADO}\\s*${DOMINIO_OFUSCADO}(?![A-Za-z0-9-])`,
  "giu",
);
const RE_EMAIL_OFUSCADO_TEST = new RegExp(RE_EMAIL_OFUSCADO.source, "iu");

// Correos parcialmente ocultos con máscaras ("bre***@ejemplo.invalid",
// "brenda@ejemplo.***"). No son correos válidos completos, pero revelan
// dominio o parte del identificador; se enmascaran igualmente.
const RE_CORREO_PARCIAL =
  /(?:[\p{L}\p{N}._%+-]*[*•●]{1,}[\p{L}\p{N}._%+-]*@[\p{L}\p{N}.*•●-]+(?:\.[\p{L}]{2,})?|[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.*•●-]*[*•●][\p{L}\p{N}.*•●-]*)/gu;
const RE_CORREO_PARCIAL_TEST = new RegExp(RE_CORREO_PARCIAL.source, "u");

const RE_CURP =
  /\b[A-Z][AEIOUX][A-Z]{2}\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9]\d\b/gi;
const RE_CURP_TEST =
  /\b[A-Z][AEIOUX][A-Z]{2}\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9]\d\b/i;
const RE_RFC = /\b[A-ZÑ&]{3,4}-?\d{6}-?[A-Z0-9]{3}\b/gi;
const RE_RFC_TEST = /\b[A-ZÑ&]{3,4}-?\d{6}-?[A-Z0-9]{3}\b/i;

const RE_TARJETA =
  /(?<![\d-])(?:\d[ -]?){16,19}(?![\d-])/g;
const RE_CLABE = /(?<![\d-])\d{18}(?![\d-])/g;

// Teléfono estructurado: prefijo opcional, área opcional entre paréntesis y
// grupos de 1–4 dígitos separados por un único separador. Evita capturar de
// forma codiciosa varios números o importes separados por espacios/puntos.
const RE_TELEFONO =
  /(?<![\p{L}\p{N}+])(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{1,4}(?:[\s.-]?\d{1,4}){1,5}(?:\s*(?:ext\.?|extensi[oó]n|extension|x)\s*\d{1,6})?(?![\p{L}\p{N}])/giu;

// Teléfonos locales de 7 a 9 dígitos con contexto explícito de teléfono.
// Se excluyen contextos de serie/folio/modelo para no confundir números de
// serie técnicos.
const RE_TELEFONO_CONTEXTO =
  /\b(tel[eé]fono|tel\.?|cel(?:ular)?|m[oó]vil|whatsapp|ll[aá]m(?:ame|ar)(?:\s+al)?|contact(?:[oó]|ar[aá]?)|comunicarse|marcar|mi\s+n[uú]mero|n[uú]mero\s+(?:de\s+contacto|telef[oó]nico))\b([^;\n]{0,60}?)(?:es|al|a|:|#|=)?\s*([+]?\d(?:[\d \t().-]{4,}\d))/giu;
const RE_TELEFONO_CONTEXTO_TEST = new RegExp(RE_TELEFONO_CONTEXTO.source, "iu");

// Teléfonos parcialmente ocultos con máscaras: "+52 55 **** 5678".
const RE_TELEFONO_PARCIAL =
  /(?<![\p{L}\p{N}+])\+?\d(?:[\d \t().*-]|[•●]){4,}\d(?![\p{L}\p{N}])/gu;

function esTelefonoParcialSensible(candidato: string): boolean {
  const digitos = candidato.replace(/\D/g, "");
  return digitos.length >= 6 && /[*•●]{2,}/.test(candidato);
}

// Número local de 7 a 9 dígitos con límites de letra/dígito. Los signos de
// puntuación adyacentes no bloquean la detección (p. ej. "123456789." o
// "+123456789"); el contexto decide si es fecha, cantidad decimal o
// referencia operativa permitida.
const RE_NUMERO_LOCAL = /(?<![\p{L}\p{N}_])\d{7,9}(?![\p{L}\p{N}_])/gu;

// URLs con esquema/www o dominios desnudos que incluyan ruta/query (se
// enmascaran solo si `urlSensible` detecta credenciales, tokens o rutas de
// cuenta; las URLs técnicas públicas se conservan).
const RE_URL =
  /(?:https?:\/\/|www\.)[^\s<>"']+|(?<![\w@.-])(?:[a-z0-9-]+\.)+[a-z]{2,}(?=[/?])[^\s<>"']+/gi;

const RE_BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const RE_BEARER_TEST = /\bBearer\s+[A-Za-z0-9._~+/=-]+/i;
const RE_AUTH_HEADER =
  /\bAuthorization\s*[:=]\s*(?:Bearer\s+)?[^\s,;]+/gi;
const RE_AUTH_HEADER_TEST = /\bAuthorization\s*[:=]\s*(?:Bearer\s+)?[^\s,;]+/i;
const RE_LLAVE_PREFIJO =
  /\b(?:sk-(?:ant-)?[A-Za-z0-9_-]{8,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{8,}|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|sbp_[A-Za-z0-9]{16,}|sb_(?:secret|publishable)_[A-Za-z0-9_-]{8,}|glpat-[A-Za-z0-9_-]{16,}|npm_[A-Za-z0-9]{16,}|pypi-[A-Za-z0-9_-]{16,}|whsec_[A-Za-z0-9]{16,}|dop_v1_[A-Za-z0-9]{16,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b/g;
const RE_LLAVE_PREFIJO_TEST =
  /\b(?:sk-(?:ant-)?[A-Za-z0-9_-]{8,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{8,}|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|sbp_[A-Za-z0-9]{16,}|sb_(?:secret|publishable)_[A-Za-z0-9_-]{8,}|glpat-[A-Za-z0-9_-]{16,}|npm_[A-Za-z0-9]{16,}|pypi-[A-Za-z0-9_-]{16,}|whsec_[A-Za-z0-9]{16,}|dop_v1_[A-Za-z0-9]{16,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b/i;
const RE_SECRETO_KV =
  /\b(?:api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token|token|secret|secreto|password|passwd|pwd|contrase[nñ]a|clave)\b["']?\s*[:=]\s*["']?[^\s"',;]{3,}["']?/gi;
const RE_SECRETO_KV_TEST =
  /\b(?:api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token|token|secret|secreto|password|passwd|pwd|contrase[nñ]a|clave)\b["']?\s*[:=]\s*["']?[^\s"',;]{3,}["']?/i;
const RE_CLAVE_PRIVADA =
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gi;
const RE_CLAVE_PRIVADA_TEST = /-----BEGIN [A-Z ]*PRIVATE KEY-----/i;
const RE_HEX_LARGO = /\b[a-fA-F0-9]{32,}\b/g;
const RE_HEX_LARGO_TEST = /\b[a-fA-F0-9]{32,}\b/;

const RE_ID_PERSONAL =
  /\b(?:n[uú]mero|nro\.?|no\.?)\s+de\s+(?:empleado|cuenta|cliente|socio|p[oó]liza|expediente|contrato|seguridad\s+social|nss|imss)\s*(?:es|:|=)?\s*[A-Za-z0-9][A-Za-z0-9-]{2,}\b|\b(?:empleado|cuenta|cliente|socio|p[oó]liza|expediente|nss|imss|seguridad\s+social|pasaporte|passport|matr[ií]cula|matricula)\s*(?:id|n[uú]mero|nro\.?|no\.?)?\s*[:=#]\s*[A-Za-z0-9][A-Za-z0-9-]{2,}\b|\b(?:mi|el)\s+(?:id|identificador)\s+(?:de\s+(?:cliente|empleado|usuario))?\s*(?:es|:)?\s*[A-Za-z0-9][A-Za-z0-9-]{3,}\b|\b(?:id|identificador|matr[ií]cula|matricula)\s*[:=]\s*[A-Za-z0-9][A-Za-z0-9-]{3,}\b|\b(?:id|identificador|cuenta|contrato)\s+(?=[A-Za-z0-9-]*\d)[A-Za-z0-9-]{6,}\b/gi;
const RE_ID_PERSONAL_TEST =
  /\b(?:n[uú]mero|nro\.?|no\.?)\s+de\s+(?:empleado|cuenta|cliente|socio|p[oó]liza|expediente|contrato|seguridad\s+social|nss|imss)\s*(?:es|:|=)?\s*[A-Za-z0-9][A-Za-z0-9-]{2,}\b|\b(?:empleado|cuenta|cliente|socio|p[oó]liza|expediente|nss|imss|seguridad\s+social|pasaporte|passport|matr[ií]cula|matricula)\s*(?:id|n[uú]mero|nro\.?|no\.?)?\s*[:=#]\s*[A-Za-z0-9][A-Za-z0-9-]{2,}\b|\b(?:mi|el)\s+(?:id|identificador)\s+(?:de\s+(?:cliente|empleado|usuario))?\s*(?:es|:)?\s*[A-Za-z0-9][A-Za-z0-9-]{3,}\b|\b(?:id|identificador|matr[ií]cula|matricula)\s*[:=]\s*[A-Za-z0-9][A-Za-z0-9-]{3,}\b|\b(?:id|identificador|cuenta|contrato)\s+(?=[A-Za-z0-9-]*\d)[A-Za-z0-9-]{6,}\b/i;

const RE_ID_PARCIAL =
  /\b(?:id|identificador|cuenta|contrato)\s*(?:n[uú]mero|no\.?|#|:|=)?\s*[*•●]{2,}\s*[A-Za-z0-9*•●-]*\d[A-Za-z0-9*•●-]*/gi;
const RE_ID_PARCIAL_TEST = new RegExp(RE_ID_PARCIAL.source, "iu");

const RE_UUID =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi;
const RE_UUID_TEST = /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i;

const VIA =
  "(?:Calle(?:j[oó]n)?|Avenida|Av\\.?|Boulevard|Blvd\\.?|Calzada|Calz\\.?|Privada|Priv\\.?|Cerrada|Circuito|Cto\\.?|Paseo|Prolongaci[oó]n|Prol\\.?|Carretera|Carr\\.?|Camino|Andador|Retorno|Perif[eé]rico|Eje|Diagonal|Traves[ií]a)";

const CIUDADES =
  "CDMX|Ciudad\\s+de\\s+M[eé]xico|Guadalajara|Monterrey|Puebla|Toluca|Quer[eé]taro|M[eé]rida|Tijuana|Le[oó]n|Ju[aá]rez|Canc[uú]n|Veracruz|Acapulco|Morelia|Chihuahua|Saltillo|Hermosillo|Culiac[aá]n|Durango|Zacatecas|Aguascalientes|San\\s+Luis\\s+Potos[ií]|Cuernavaca|Pachuca|Xalapa|Oaxaca|Tuxtla\\s+Guti[eé]rrez|Villahermosa|Campeche|Colima|Tepic|La\\s+Paz|Mexicali";

const RE_DIRECCION = new RegExp(
  `\\b${VIA}\\s+(?:[A-ZÁÉÍÓÚÑa-zÁÉÍÓÚñü0-9'’.-]+\\s+){0,5}(?:(?:#|No\\.?|N[uú]m(?:ero)?\\.?|Nro\\.?)\\s*)?\\d+[A-Za-z0-9-]*(?:\\s*,\\s*(?:(?:Col(?:onia)?|Fracc(?:ionamiento)?|Delegaci[oó]n|Alcald[ií]a|Municipio)\\.?\\s+[^,.;\\n]{1,50}|Centro\\b[^,.;\\n]{0,50}))*(?:\\s*,\\s*(?:C\\.?P\\.?|CP)\\s*\\d{4,5})?(?:\\s*,\\s*(?:${CIUDADES}))*`,
  "giu",
);
const RE_DIRECCION_TEST = new RegExp(
  `\\b${VIA}\\s+(?:[A-ZÁÉÍÓÚÑa-zÁÉÍÓÚñü0-9'’.-]+\\s+){0,5}(?:(?:#|No\\.?|N[uú]m(?:ero)?\\.?|Nro\\.?)\\s*)?\\d+[A-Za-z0-9-]*`,
  "iu",
);
const RE_COLONIA =
  /\b(?:Colonia|Col\.|Fraccionamiento|Fracc\.|Delegaci[oó]n|Alcald[ií]a)\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü0-9'’.-]*(?:\s+(?:de\s+)?[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü0-9'’.-]*){0,4}/g;
const RE_COLONIA_TEST =
  /\b(?:Colonia|Col\.|Fraccionamiento|Fracc\.|Delegaci[oó]n|Alcald[ií]a)\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü0-9'’.-]*/;
const RE_CP = /\b(?:C\.?P\.?|CP)\s*\d{4,5}\b/gi;
const RE_CP_TEST = /\b(?:C\.?P\.?|CP)\s*\d{4,5}\b/i;

// Dirección contextual sin palabra clave de vía: "Vivo en Reforma 123, Centro".
// Excluye "dirección de red/IP/MAC/web/URL/correo electrónico/memoria" para no
// confundir datos técnicos con direcciones físicas.
const RE_DIRECCION_CONTEXTO =
  /\b(vivo|vive|vivimos|resido|reside|me\s+encuentro|domicilio|direcci[oó]n)\b(?!\s+(?:de\s+)?(?:red|ip|mac|web|url|correo|electr[oó]nica|electronica|memoria))\s*(?::|en)?\s*([^.;\n]{3,120})/giu;
const RE_DIRECCION_CONTEXTO_TEST = new RegExp(RE_DIRECCION_CONTEXTO.source, "iu");

// Dirección sin vía ni introductor explícito, con número y colonia/ciudad
// separada por coma: "Reforma 123, Centro". Se filtra por términos técnicos.
const RE_DIRECCION_SIN_VIA =
  /\b([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü'-]+(?:\s+(?:(?:de|del|la|las|los|y)\s+)?[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü'-]+){0,3}\s+(?:#|No\.?|Nro\.?)?\s*\d+[A-Za-z]?(?:\s*,\s*[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü'-]*(?:\s+(?:(?:de|del|la|las|los|y)\s+)?[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü'-]*){0,2}){1,2})\b/g;

/* ───────────────────────── Detección de nombres ───────────────────────── */

const NOMBRES_CONOCIDOS = [
  // Nombres comunes (se omiten los ambiguos como rosa, luz, sol, pilar, paz,
  // esperanza, consuelo, dolores, amparo, refugio o rosario).
  "juan", "maría", "maria", "josé", "jose", "luis", "ana", "carlos", "sofía", "sofia",
  "miguel", "pedro", "laura", "diego", "javier", "fernando", "ricardo", "roberto",
  "eduardo", "alejandro", "daniel", "david", "jorge", "sergio", "andrés", "andres",
  "manuel", "rafael", "francisco", "antonio", "jesús", "jesus", "guadalupe", "patricia",
  "verónica", "veronica", "claudia", "gabriela", "daniela", "andrea", "valeria", "camila",
  "mariana", "paola", "mónica", "monica", "silvia", "elena", "isabel", "teresa", "leticia",
  "adriana", "natalia", "fernanda", "ximena", "regina", "renata", "emilio", "sebastián",
  "sebastian", "mateo", "santiago", "nicolás", "nicolas", "tomás", "tomas", "iván", "ivan",
  "óscar", "oscar", "raúl", "raul", "héctor", "hector", "arturo", "enrique", "alberto",
  "gerardo", "armando", "salvador", "rubén", "ruben", "felipe", "julio", "césar", "cesar",
  "mauricio", "rodrigo", "alfonso", "gustavo", "ignacio", "patricio",
  // Nombres adicionales frecuentes en México/Latinoamérica.
  "brayan", "brian", "kevin", "jhon", "jonathan", "axel", "dilan", "yael", "yair", "ulises",
  "omar", "edwin", "erik", "erick", "brandon", "alexis", "cristian", "christian", "emanuel",
  "emmanuel", "joel", "israel", "adán", "adan", "aldo", "elías", "elias", "isaías", "isaias",
  "misael", "rodolfo", "rogelio", "rene", "rené", "octavio", "horacio", "hugo", "julián",
  "julian", "camilo", "esteban", "fabián", "fabian", "esmeralda", "lizbeth", "itzel",
  "mildred", "dayana", "diana", "lucía", "lucia", "marisol", "mayra", "nancy", "norma",
  "rocio", "rocío", "sandra", "alejandra", "alicia", "beatriz", "bertha", "carmen",
  "carolina", "cecilia", "cristina", "dulce", "elizabeth", "esther", "eugenia", "evelyn",
  "fatima", "fátima", "gloria", "griselda", "hilda", "irene", "ivonne", "jacqueline",
  "jessica", "josefina", "judith", "julia", "karina", "karla", "liliana", "lorena", "lourdes",
  "magdalena", "margarita", "martha", "martina", "melissa", "miriam", "nayeli", "nora",
  "olivia", "pamela", "paulina", "perla", "raquel", "rebeca", "rubi", "sara", "sarahi",
  "soledad", "sonia", "susana", "tania", "tatiana", "valentina", "velia", "victoria",
  "viridiana", "wendy", "xiomara", "yolanda", "zaira",
  // Apodos y diminutivos frecuentes.
  "juanito", "juanita", "pepe", "pepito", "paco", "pancho", "panchito", "lalo", "beto",
  "betito", "chela", "chuy", "memo", "lupe", "lupita", "carmelita", "rosita", "rosi", "mari",
  "marita", "maite", "fercho", "nacho", "nachito", "toño", "toñito", "gaby", "gabi",
  "danielito", "dani", "andy", "migue", "miguelito", "manu", "manolo", "chema", "rafa",
  "rafita", "vane", "sofi", "luci", "tere", "paty", "pati",
  // Apellidos comunes (se omiten los que son palabras de uso frecuente).
  "pérez", "perez", "lópez", "lopez", "garcía", "garcia", "hernández", "hernandez",
  "martínez", "martinez", "ramírez", "ramirez", "sánchez", "sanchez", "torres", "flores",
  "gómez", "gomez", "díaz", "diaz", "morales", "ortiz", "gutiérrez", "gutierrez",
  "chávez", "chavez", "ramos", "vargas", "castillo", "jiménez", "jimenez", "mendoza",
  "moreno", "romero", "herrera", "medina", "aguilar", "navarro", "vázquez", "vazquez",
  "rojas", "domínguez", "dominguez", "cabrera", "salazar", "molina", "delgado", "guerrero",
  "peña", "pena", "ortega", "cortés", "cortes", "ríos", "rios", "silva", "márquez", "marquez",
  "álvarez", "alvarez", "fernández", "fernandez", "rodríguez", "rodriguez", "gonzález",
  "gonzalez", "rivera", "contreras", "sandoval", "espinoza", "espinosa", "castro", "robles",
  "suárez", "suarez", "zúñiga", "zuniga", "estrada", "núñez", "nunez", "carrillo", "cervantes",
  "valdez", "valdés", "salas", "solís", "solis", "ávila", "avila", "trejo", "pacheco",
  "bautista", "camacho", "galicia", "serrano", "padilla", "macías", "macias",
];

const NOMBRE_CONOCIDO_SET = new Set(NOMBRES_CONOCIDOS);

const PALABRAS_NO_NOMBRE = new Set([
  // Saludos, cortesía y palabras funcionales
  "hola", "buenos", "buenas", "días", "dias", "tardes", "noches", "gracias", "muchas",
  "por", "favor", "de", "del", "la", "las", "los", "el", "un", "una", "unos", "unas",
  "y", "o", "que", "con", "sin", "para", "como", "más", "mas", "muy", "no", "sí", "si",
  "al",
  "estimado", "estimada", "estimados", "estimadas", "señor", "señora", "señorita",
  "caballero", "caballeros", "cliente", "clientes", "usuario", "usuarios", "equipo",
  "estimado/a", "atentamente", "cordialmente", "saludos", "cordiales", "quedo", "atento",
  "atenta", "best", "regards", "kind", "yo", "él", "ella", "nosotros", "ellos", "ellas",
  "persona", "personas", "contacto", "contactos", "remitente", "destinatario", "autor",
  // Profesiones y roles comunes: no son nombres propios por aparecer tras "soy".
  "desarrollador", "desarrolladora", "programador", "programadora", "contador", "contadora",
  "abogado", "abogada", "medico", "médico", "enfermera", "enfermero", "docente", "profesor",
  "profesora", "estudiante", "diseñador", "disenador", "diseñadora", "disenadora", "arquitecto",
  "arquitecta", "operador", "operadora", "recepcionista", "secretaria", "secretario", "vendedor",
  "vendedora",
  // Términos técnicos y operativos frecuentes
  "monitor", "monitores", "proceso", "procesos", "dispositivo", "dispositivos", "agente",
  "agentes", "aplicativo", "componente", "componentes", "controlador", "controladores",
  "navegador", "navegadores",
  "windows", "server", "servidor", "servidores", "microsoft", "google", "chrome", "firefox",
  "edge", "office", "outlook", "teams", "sharepoint", "azure", "active", "directory", "sql",
  "database", "base", "datos", "portal", "panel", "control", "soporte", "técnico", "tecnico",
  "técnica", "tecnica", "servicio", "servicios", "sistema", "sistemas", "módulo", "modulo",
  "módulos", "modulos", "error", "errores", "código", "codigo", "postal", "estado", "estados",
  "nuevo", "nueva", "nivel", "niveles", "centro", "ayuda", "mesa", "gerencia", "dirección",
  "direccion", "operaciones", "facturación", "facturacion", "inventario", "compras", "ventas",
  "reporte", "reportes", "incidente", "incidentes", "ticket", "tickets", "caso", "casos",
  "problema", "problemas", "solicitud", "solicitudes", "seguimiento", "respuesta", "respuestas",
  "correo", "correos", "electrónico", "electronico", "electrónica", "electronica", "teléfono",
  "telefono", "internet", "red", "redes", "vpn", "acceso", "accesos", "contraseña",
  "password", "token", "api", "http", "https", "json", "xml", "html", "css", "java", "javascript",
  "python", "linux", "ubuntu", "macos", "android", "ios", "router", "switch", "firewall",
  "clúster", "cluster", "nube", "cloud", "backup", "respaldo", "parche", "parches",
  "actualización", "actualizacion", "versión", "version", "licencia", "licencias",
  "impresora", "impresoras", "bandeja", "adjunto", "adjuntos", "archivo", "archivos",
  "carpeta", "carpetas", "ruta", "rutas", "puerto", "puertos", "protocolo", "protocolos",
  "aplicación", "aplicacion", "aplicaciones", "plataforma", "plataformas",
  "empresa", "organización", "organizacion", "departamento", "área", "area", "región", "region",
  "ciudad", "méxico", "mexico", "estados", "unidos", "nueva", "york", "buenos", "aires",
  "américa", "america", "latina", "españa", "espana", "madrid", "bogotá", "bogota",
  "gerente", "jefe", "director", "directora", "coordinador", "coordinadora", "analista",
  "administrador", "administradora", "ingeniero", "ingeniera", "consultor", "consultora",
  "asesor", "asesora", "responsable", "representante", "encargado", "encargada",
  "riesgo", "sentimiento", "positivo", "positiva", "negativo", "negativa", "neutral",
  "mixto", "mixta", "alto", "alta", "bajo", "baja", "medio", "media", "crítico", "critico",
  "crítica", "critica", "grave", "leve", "urgente", "pendiente", "abierto", "abierta",
  "cerrado", "cerrada", "resuelto", "resuelta", "cancelado", "cancelada", "activo", "activa",
  "inactivo", "inactiva", "normal", "correcto", "correcta", "incorrecto", "incorrecta",
  "disponible", "ocupado", "ocupada", "lento", "lenta", "caído", "caido", "caída", "caida",
  "intermitente", "recurrente", "prioridad",
  "zona", "horaria", "franja", "fecha", "hora", "formato", "campo", "campos", "valor",
  "valores", "registro", "registros", "tabla", "tablas", "columna", "columnas", "fila",
  "filas", "enlace", "botón", "boton", "pantalla", "ventana", "menú", "menu", "opción",
  "opcion", "configuración", "configuracion", "parámetro", "parametro", "parámetros",
  "parametros", "ajuste", "ajustes", "sesión", "sesion", "clave", "única", "unica",
  "único", "unico", "nota", "aviso", "asunto", "mensaje", "texto", "contenido", "dato",
  "datos", "informe", "resumen", "detalle", "detalles",
  // Días y meses
  "lunes", "martes", "miércoles", "miercoles", "jueves", "viernes", "sábado", "sabado",
  "domingo", "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre",
]);

const PALABRAS_NO_DIRECCION = new Set([
  "windows", "server", "servidor", "servidores", "sql", "microsoft", "google", "chrome",
  "firefox", "edge", "office", "outlook", "teams", "sharepoint", "azure", "linux", "ubuntu",
  "android", "ios", "macos", "python", "java", "javascript", "version", "versión", "error",
  "errores", "codigo", "código", "ticket", "tickets", "tck", "puerto", "puertos", "protocolo",
  "protocolos", "modelo", "serie", "serial", "folio", "factura", "contrato", "pedido",
  "orden", "infraestructura", "servicio", "servicios", "modulo", "módulo", "módulos",
  "modulos", "aplicacion", "aplicación", "base", "datos", "red", "redes", "vpn", "api",
]);

const FRASES_NO_NOMBRE = new Set([
  "buenos días", "buenos dias", "buenas tardes", "buenas noches", "muchas gracias",
  "por favor", "de nada", "sin acceso", "sin respuesta", "soporte técnico", "soporte tecnico",
  "servicio al cliente", "mesa de ayuda", "centro de ayuda", "correo electrónico",
  "correo electronico", "código postal", "codigo postal", "windows server", "sql server",
  "active directory", "microsoft windows", "microsoft teams", "microsoft office",
  "google chrome", "google workspace", "office 365", "portal cliente", "panel de control",
  "error interno", "error crítico", "error critico", "estado del servicio", "estado del ticket",
  "base de datos", "ciudad de méxico", "ciudad de mexico", "buenos aires", "nueva york",
  "estados unidos", "américa latina", "america latina", "san luis potosí", "san luis potosi",
  "alto riesgo", "bajo riesgo", "riesgo medio", "riesgo alto", "riesgo crítico", "riesgo critico",
]);

// Acrónimos y términos técnicos que pueden aparecer en mayúsculas antes de un
// verbo de reporte sin ser nombres personales. Es una lista explícita: no se
// infiere que todo token en mayúsculas sea técnico.
const ACRONIMOS_TECNICOS = new Set([
  // Sistemas de negocio y gestión
  "erp", "crm", "srm", "scm", "wms", "mes", "plm", "eam", "hcm", "bpm", "rpa", "pmo",
  "cms", "lms", "hris", "bi", "etl", "dw", "oltp", "kpi", "sla", "roi", "itil", "cmdb",
  // Infraestructura, redes y desarrollo
  "api", "sdk", "cli", "ui", "ux", "db", "sql", "nosql", "http", "https", "ftp", "sftp",
  "ssh", "tls", "ssl", "dns", "dhcp", "vpn", "lan", "wan", "wifi", "ip", "tcp", "udp",
  "smtp", "imap", "pop", "rest", "soap", "grpc", "json", "xml", "yaml", "csv", "html",
  "css", "js", "ts", "php", "jwt", "oauth", "saml", "sso", "mfa", "rbac", "ldap", "ad",
  "gpo", "aws", "gcp", "saas", "paas", "iaas", "rmm", "edr", "xdr", "siem", "soc", "noc",
  "ci", "cd", "devops", "qa", "bios", "uefi", "os", "vm", "cpu", "ram", "gpu", "ssd",
  "hdd", "usb", "nas", "san", "raid", "ups", "pdu", "voip", "pbx", "sap",
  // Plataformas y tecnologías frecuentes en soporte
  "vmware", "citrix", "fortinet", "cisco", "meraki", "linux", "ubuntu", "debian", "centos",
  "redhat", "postgres", "postgresql", "mysql", "mariadb", "mongodb", "redis", "docker",
  "kubernetes", "k8s", "terraform", "ansible", "jenkins", "gitlab", "github", "jira",
  "confluence", "slack", "teams", "office", "azure", "windows",
]);

/**
 * Clasificación compartida entre `sanitizarNombres` y `tieneResiduoSensible`:
 * stopwords, términos técnicos y acrónimos explícitos no son nombres.
 * Los nombres conocidos nunca se consideran términos técnicos.
 */
function esTerminoTecnicoONoNombre(token: string): boolean {
  const bajo = token.toLowerCase();
  if (NOMBRE_CONOCIDO_SET.has(bajo)) return false;
  if (PALABRAS_NO_NOMBRE.has(bajo) || FRASES_NO_NOMBRE.has(bajo)) return true;
  return ACRONIMOS_TECNICOS.has(bajo);
}

const RE_NOMBRE_GENERAL =
  /(?<![A-Za-zÁÉÍÓÚÑáéíóúñü])((?:[A-ZÁÉÍÓÚÑ][a-záéíóúñü]{1,})(?:\s+(?:(?:de|del|la|las|los|y)\s+){0,2}[A-ZÁÉÍÓÚÑ][a-záéíóúñü]{1,}){1,2})(?![A-Za-zÁÉÍÓÚÑáéíóúñü])/g;
const RE_NOMBRE_GENERAL_SIN_G = new RegExp(RE_NOMBRE_GENERAL.source);

const NOMBRES_ESCAPADOS = NOMBRES_CONOCIDOS
  .slice()
  .sort((a, b) => b.length - a.length)
  .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");
const RE_NOMBRE_CONOCIDO = new RegExp(
  `(?<![A-Za-zÁÉÍÓÚÑáéíóúñü])(${NOMBRES_ESCAPADOS})(?![A-Za-zÁÉÍÓÚÑáéíóúñü])`,
  "giu",
);
const RE_NOMBRE_CONOCIDO_TEST = new RegExp(
  `(?<![A-Za-zÁÉÍÓÚÑáéíóúñü])(?:${NOMBRES_ESCAPADOS})(?![A-Za-zÁÉÍÓÚÑáéíóúñü])`,
  "iu",
);

const HONORIFICOS = "Sr\\.?|Sra\\.?|Srta\\.?|Sres\\.?|Don|Doña|Lic\\.?|Ing\\.?|Dr\\.?|Dra\\.?|Mtro\\.?|Mtra\\.?|Arq\\.?|Prof\\.?";
const RE_HONORIFICO = new RegExp(
  `(?<![A-Za-zÁÉÍÓÚÑáéíóúñü])((?:${HONORIFICOS})\\s+)([A-ZÁÉÍÓÚÑ][a-záéíóúñü]+(?:\\s+(?:(?:de|del|la|las|los|y)\\s+){0,2}[A-ZÁÉÍÓÚÑ][a-záéíóúñü]+){0,4})`,
  "gu",
);
const RE_HONORIFICO_SIN_G = new RegExp(RE_HONORIFICO.source, "iu");

const TOKEN_INTRO =
  "[A-Za-zÁÉÍÓÚÑáéíóúñü][A-Za-zÁÉÍÓÚÑáéíóúñü'’_-]*(?:\\.[A-Za-zÁÉÍÓÚÑáéíóúñü0-9_-]+)*";
const RE_INTRO = new RegExp(
  `\\b(me\\s+llamo|mi\\s+nombre\\s+es|soy|habla|te\\s+habla|escribi[oó]|se\\s+llama|atendido\\s+por|contacto\\s+es|firma\\s*:?|representante\\s+es|respuesta\\s+de|mensaje\\s+de|correo\\s+de|enviado\\s+por|enviada\\s+por|firmado\\s+por|de\\s+parte\\s+de|cita\\s+de|llamar\\s+a|contactar\\s+a|escribir\\s+a|avisar\\s+a|responder\\s+a|autor\\s*:?|remitente\\s*:?)(\\s+)(${TOKEN_INTRO}(?:\\s+(?:(?:de|del|la|las|los|y)\\s+){0,2}${TOKEN_INTRO}){0,4})`,
  "giu",
);
const RE_INTRO_SIN_G = new RegExp(RE_INTRO.source, "iu");

const RE_SALUDO =
  /\b(Hola|Buenos\s+d[ií]as|Buenas\s+tardes|Buenas\s+noches|Estimado|Estimada|Estimados|Estimadas)([,\s]+)([A-Za-zÁÉÍÓÚÑáéíóúñü]+(?:\s+(?:(?:de|del|la|las|los|y)\s+){0,2}[A-Za-zÁÉÍÓÚÑáéíóúñü]+){0,4})/giu;
const RE_SALUDO_SIN_G = new RegExp(RE_SALUDO.source, "iu");
// Vocativo en minúsculas con separador explícito: "Hola, brenda, ...".
const RE_SALUDO_MINUSCULA =
  /\b(Hola|Buenos\s+d[ií]as|Buenas\s+tardes|Buenas\s+noches)([,\s]+)([a-záéíóúñü]{2,})(?=\s*[,:;!])/giu;

// Iniciales con punto: "J. Pérez", "J. M. Pérez".
const RE_NOMBRE_INICIALES =
  /(?<![A-Za-zÁÉÍÓÚÑáéíóúñü])(?:[A-ZÁÉÍÓÚÑ]\.\s*){1,3}[A-ZÁÉÍÓÚÑ][a-záéíóúñü]{1,}(?:\s+(?:(?:de|del|la|las|los|y)\s+)[A-ZÁÉÍÓÚÑ][a-záéíóúñü]{1,})*/g;
const RE_NOMBRE_INICIALES_TEST = new RegExp(RE_NOMBRE_INICIALES.source);

// Nombre (conocido o desconocido, mayúsculas o minúsculas) antes de un verbo
// típico de reporte/comunicación: "Brayan reportó la falla", "brayan reportó".
const VERBOS_REPORTE =
  "(?:report[oó]|reporta|inform[oó]|informa|indica|indic[oó]|coment[oó]|comenta|dijo|dice|escribi[oó]|solicit[oó]|solicita|pidi[oó]|pide|llam[oó]|llama|contact[oó]|contacta|respondi[oó]|responde|atenci[oó]|atiende|confirm[oó]|confirma|mencion[oó]|menciona|manifest[oó]|manifiesta|expres[oó]|expresa|reclam[oó]|reclama|envi[oó]|env[ií]a|firm[oó]|firma)";
// Límite final con aserción Unicode explícita: en JavaScript `\b` es ASCII y
// falla tras verbos acentuados ("reportó", "informó"), lo que dejaba nombres
// sin enmascarar. Se usa el mismo criterio para el nombre tras "… por".
const RE_NOMBRE_CONTEXTO_REPORTE = new RegExp(
  `(?<![A-Za-zÁÉÍÓÚÑáéíóúñü])([A-Za-zÁÉÍÓÚÑáéíóúñü]{2,24})\\s+${VERBOS_REPORTE}(?![A-Za-zÁÉÍÓÚÑáéíóúñü])`,
  "giu",
);
const RE_NOMBRE_CONTEXTO_REPORTE_TEST = new RegExp(
  RE_NOMBRE_CONTEXTO_REPORTE.source,
  "iu",
);
const RE_NOMBRE_DESPUES_DE =
  /(?<![A-Za-zÁÉÍÓÚÑáéíóúñü])(?:reportado|atendido|registrado|creado|asignado|contactado|solicitado|firmado|enviado|enviada|recibido|respondido|escrito)\s+por\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñü]{1,})(?![A-Za-zÁÉÍÓÚÑáéíóúñü])/giu;

// Encabezados explícitos de remitente/contacto. Un nombre de una sola palabra
// fuera del léxico (p. ej. "De: Brenda") antes no se detectaba porque
// `RE_NOMBRE_GENERAL` exige al menos dos palabras capitalizadas.
const RE_ENCABEZADO_PERSONA =
  /(?<![A-Za-zÁÉÍÓÚÑáéíóúñü])((?:\*{0,2})(?:De|From|Remitente|Enviado\s+por|Enviada\s+por|Autor|Autora|Firmado\s+por|Firma|Usuario(?:\s+remitente)?|Sender|Nombre(?:\s+completo)?|Contacto|Cliente|Solicitante)(?:\*{0,2})\s*:\s*(?:\*{0,2})\s*)([^\n]*)/giu;

// Nombre visible inmediatamente antes de un correo ya reemplazado por
// `[CORREO]`: "Brenda <brenda@ejemplo>" -> "Brenda [CORREO]".
const RE_NOMBRE_ANTES_CORREO =
  /(?<![\p{L}\p{N}_])((?:\p{L}[\p{L}\p{N}'’.-]{1,})(?:\s+(?:de|del|la|las|los|y)\s+|\s+)?(?:\p{L}[\p{L}\p{N}'’.-]{1,}){0,3})\s+(?=(?:<)?\[CORREO\](?:>)?)/gu;

function tokensAntesDeCorreoParecenNombre(tokens: string[]): boolean {
  if (tokens.length === 0) return false;
  const todosNoNombre = tokens.every((token) =>
    esTerminoTecnicoONoNombre(token.replace(/[.,;:]+$/, "")),
  );
  if (todosNoNombre) return false;
  return tokens.some(
    (token) =>
      /^[A-ZÁÉÍÓÚÑ]/.test(token) ||
      NOMBRE_CONOCIDO_SET.has(token.toLowerCase()) ||
      /[._\d]/.test(token),
  );
}

function esIntroAltoConfianza(verbo: string): boolean {
  return /^(?:me\s+llamo|mi\s+nombre\s+es|se\s+llama|firma\s*:?|contacto\s+es|atendido\s+por|representante\s+es|escribi[oó]|respuesta\s+de|mensaje\s+de|correo\s+de|enviado\s+por|enviada\s+por|firmado\s+por|de\s+parte\s+de|cita\s+de|llamar\s+a|contactar\s+a|escribir\s+a|avisar\s+a|responder\s+a|autor\s*:?|remitente\s*:?)$/i.test(
    verbo.trim(),
  );
}

function esTokenNombreEncabezado(token: string, permitirMinusculas: boolean): boolean {
  const limpio = token.replace(/^[("'¿¡]+/, "").replace(/[)"',;:]+$/, "");
  if (!limpio) return false;
  if (/^(?:<|@|\[)/.test(limpio)) return false;
  if (esTerminoTecnicoONoNombre(limpio)) return false;
  const bajo = limpio.toLowerCase();
  if (NOMBRE_CONOCIDO_SET.has(bajo)) return true;
  if (/^[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü'’.-]+$/.test(limpio)) return true;
  if (
    /^[A-Za-z0-9]*[A-Za-z][A-Za-z0-9._-]{1,}$/.test(limpio) &&
    /[._\d-]/.test(limpio) &&
    /^[a-záéíóúñü0-9._-]+$/.test(limpio)
  ) {
    return true;
  }
  return permitirMinusculas && /^[a-záéíóúñü][a-záéíóúñü'’.-]+$/.test(limpio);
}

function extraerNombreDeEncabezado(frase: string): { consumido: string } | null {
  const limpio = frase.trimStart();
  if (!limpio) return null;
  if (/^\[[A-ZÁÉÍÓÚ_]+\]/.test(limpio)) return null;
  const tokens = limpio.split(/\s+/);
  // En una línea corta sin puntuación de oración permitimos también nombres en
  // minúsculas (p. ej. "brenda salgado"); en frases largas solo tokens con
  // forma clara de nombre/usuario.
  const resto = limpio.replace(/[.!?]+$/, "");
  const permitirMinusculas = tokens.length <= 4 && !/[.!?]/.test(resto);
  const esConector = (token: string) => /^(?:de|del|la|las|los|y)$/i.test(token);

  const consumidos: string[] = [];
  for (let indice = 0; indice < tokens.length && consumidos.length < 5; indice++) {
    const token = tokens[indice];
    if (indice > 0 && esConector(token)) {
      consumidos.push(token);
      continue;
    }
    if (indice === 0 && /^\[[A-ZÁÉÍÓÚ_]+\]/.test(token)) break;
    const esNombre = esTokenNombreEncabezado(token, permitirMinusculas);
    if (!esNombre) {
      if (consumidos.length > 0 && esConector(token)) continue;
      break;
    }
    consumidos.push(token);
  }
  // No dejamos conectores colgando al final.
  while (consumidos.length > 0 && esConector(consumidos[consumidos.length - 1])) {
    consumidos.pop();
  }
  if (consumidos.length === 0) return null;
  return { consumido: consumidos.join(" ") };
}

/* ───────────────────────── Utilidades internas ───────────────────────── */

function eliminarCaracteresInvisibles(texto: string): string {
  let salida = "";
  for (const caracter of texto) {
    const cp = caracter.codePointAt(0) ?? 0;
    const invisible =
      cp === 0x00ad ||
      cp === 0x034f ||
      cp === 0x061c ||
      cp === 0x115f ||
      cp === 0x1160 ||
      (cp >= 0x17b4 && cp <= 0x17b5) ||
      cp === 0x180e ||
      (cp >= 0x200b && cp <= 0x200f) ||
      (cp >= 0x202a && cp <= 0x202e) ||
      (cp >= 0x2060 && cp <= 0x206f) ||
      cp === 0x3164 ||
      (cp >= 0xfe00 && cp <= 0xfe0f) ||
      cp === 0xfeff ||
      cp === 0xffa0;
    if (!invisible) salida += caracter;
  }
  return salida;
}

function decodificarEntidadesHtml(texto: string): string {
  const desdeCodigo = (codigo: number): string => {
    if (!Number.isFinite(codigo) || codigo < 32 || codigo > 0x10ffff) return " ";
    try {
      return String.fromCodePoint(codigo);
    } catch (_error) {
      return " ";
    }
  };
  return texto
    .replace(/&#x([0-9a-f]{1,6});/gi, (_m, hex: string) =>
      desdeCodigo(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d{1,7});/g, (_m, dec: string) =>
      desdeCodigo(Number.parseInt(dec, 10)),
    )
    .replace(/&commat;/gi, "@")
    .replace(/&period;/gi, ".")
    .replace(/&nbsp;/gi, " ")
    .replace(/&(?:zwj|zwnj);/gi, "");
}

/**
 * Normaliza Unicode a NFKC (convierte ancho completo y compatibilidades),
 * decodifica entidades HTML básicas y elimina caracteres invisibles/controles
 * bidireccionales que pueden ofuscar correos o nombres.
 */
function normalizarUnicodeEntrada(texto: string): string {
  const base = eliminarCaracteresInvisibles(
    texto
      .replace(/\r\n?/g, "\n")
      .replace(/[\u2028\u2029]/g, "\n")
      .normalize("NFKC"),
  );
  const sinEntidades = eliminarCaracteresInvisibles(
    decodificarEntidadesHtml(base).normalize("NFKC"),
  );
  return sinEntidades;
}

function limpiarHtml(texto: string): string {
  return texto
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<(?:br|\/p|\/div|\/li)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, (etiqueta) =>
      // Conserva únicamente correos simples entre ángulos
      // ("Nombre <correo@dominio>") para que pasen por la sanitización de
      // correo; cualquier otra etiqueta HTML se elimina.
      /^<[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}>$/u.test(etiqueta)
        ? etiqueta
        : " ",
    )
    .replace(/^\s*\*\*(?:Respuesta|Recibido) por correo (?:de|IMAP de):\*\*.*$/gim, " ")
    .replace(/^\s*\*\*Referencia a ticket previo:\*\*.*$/gim, " ");
}

function urlSensible(url: string): boolean {
  if (/https?:\/\/[^/\s]*@/i.test(url)) return true;
  if (
    /[?&](?:token|access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|apikey|key|secret|password|passwd|pwd|auth|authorization|session|sessionid|sid|sig|signature|expires|email|correo|user|usuario|phone|telefono|tel|uid|user_id|client_id|code|c[oó]digo|invite|invitation|invitacion|verification|verify|confirm|confirmation|reset|recovery|otp|magic|state|nonce|login|access)=/i.test(
      url,
    )
  ) {
    return true;
  }
  if (/[?&][^=&\s]+=[A-Za-z0-9._~%+-]{16,}/.test(url)) return true;
  if (/[?&][^=&\s]+=[^&\s]*(?:@|%40)/.test(url)) return true;
  if (/\beyJ[A-Za-z0-9_-]{8,}/.test(url)) return true;
  if (/\/(?:[A-Za-z0-9_-]{24,})(?:\/|$)/.test(url)) return true;
  if (/\/(?:usuario|usuarios|cliente|clientes|perfil|cuenta|reset|restablecer|verify|verificar|invite|invitacion|recover|recuperar|confirm|confirmar|activate|activar|login|signin|signup|register)(?:[/?#]|$)/i.test(url)) {
    return true;
  }
  return false;
}

function sanitizarUrls(texto: string): string {
  return texto.replace(RE_URL, (url) => {
    const sufijoMatch = url.match(/[.,;:!?]+$/);
    const sufijo = sufijoMatch ? sufijoMatch[0] : "";
    const cuerpo = sufijo ? url.slice(0, -sufijo.length) : url;
    return urlSensible(cuerpo) ? `${MARCADORES.datoSensible}${sufijo}` : url;
  });
}

function sanitizarFirmas(texto: string): string {
  const lineas = texto.split("\n");

  const idxDelimitador = lineas.findIndex((linea) => /^\s*--\s*$/.test(linea));
  if (idxDelimitador >= 0) {
    return [...lineas.slice(0, idxDelimitador), MARCADORES.datoSensible].join("\n");
  }

  const reCierre =
    /^\s*(Atentamente|Cordialmente|Saludos\s+cordiales|Quedo\s+atent[oa]|Un\s+saludo|Saludos|Best\s+regards|Kind\s+regards|Regards)\s*[,:;.-]?\s*(.*)$/i;

  for (let i = lineas.length - 1; i >= Math.max(0, lineas.length - 8); i--) {
    const coincidencia = lineas[i].match(reCierre);
    if (!coincidencia) continue;
    const restoLinea = (coincidencia[2] ?? "").trim();
    const restantes = lineas
      .slice(i + 1)
      .map((linea) => linea.trim())
      .filter((linea) => linea.length > 0);
    if (restantes.length > 6) continue;
    const totalResto = [restoLinea, ...restantes].filter(Boolean).join("\n");
    if (!totalResto || totalResto.length > 500) continue;
    if (restoLinea.length > 80 || /[.?!]/.test(restoLinea)) continue;
    if (
      restoLinea &&
      restoLinea.split(/\s+/).length > 6
    ) {
      continue;
    }
    if (!pareceBloqueFirma(restoLinea, restantes)) continue;
    return [...lineas.slice(0, i), MARCADORES.datoSensible].join("\n");
  }

  return lineas
    .filter(
      (linea, indice) =>
        !(
          indice >= lineas.length - 4 &&
          /^\s*(?:Enviado\s+desde\s+mi|Sent\s+from\s+my)\b/i.test(linea)
        ),
    )
    .join("\n");
}

function pareceBloqueFirma(restoLinea: string, restantes: string[]): boolean {
  const texto = [restoLinea, ...restantes].filter(Boolean).join("\n");
  if (!texto) return false;
  if (/(?:@|https?:\/\/|www\.|\+?\d[\d\s().-]{7,}\d)/i.test(texto)) return true;
  if (
    /(?:gerente|jefe|director|directora|coordinador|coordinadora|analista|soporte|t[ée]cnico|t[ée]cnica|ingeniero|ingeniera|consultor|consultora|asesor|asesora|ventas|administrador|responsable|ceo|cto|departamento|[áa]rea)/i.test(
      texto,
    )
  ) {
    return true;
  }
  if (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñü]+\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñü]+/.test(texto)) return true;
  if (RE_NOMBRE_CONOCIDO_TEST.test(texto)) return true;
  // Nombre de una sola palabra tras el cierre: "Atentamente,\nBrenda".
  const lineas = texto
    .split("\n")
    .map((linea) => linea.trim())
    .filter(Boolean);
  if (lineas.length === 0) return false;
  if (
    lineas.every((linea) =>
      /^(?:[A-ZÁÉÍÓÚÑ][a-záéíóúñü]+|[A-ZÁÉÍÓÚÑ]{2,})(?:\s+(?:[A-ZÁÉÍÓÚÑ][a-záéíóúñü]+|[A-ZÁÉÍÓÚÑ]{2,})){0,3}$/.test(
        linea,
      )
    )
  ) {
    return true;
  }
  return false;
}

function extraerNombreAlInicio(
  frase: string,
  permitirMinusculasDesconocidas = false,
): { consumido: string } | null {
  const tokens = frase.split(/\s+/);
  if (tokens.length === 0) return null;

  const esConector = (token: string) => /^(?:de|del|la|las|los|y)$/i.test(token);
  const esNombre = (token: string): boolean => {
    const limpio = token.replace(/^[("'¿¡]+/, "").replace(/[)"'.,;:!?]+$/, "");
    if (!limpio) return false;
    const bajo = limpio.toLowerCase();
    if (NOMBRE_CONOCIDO_SET.has(bajo)) return true;
    if (PALABRAS_NO_NOMBRE.has(bajo)) return false;
    if (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñü]{1,}$/.test(limpio)) return true;
    if (
      permitirMinusculasDesconocidas &&
      /[._\d]/.test(limpio) &&
      /^[a-záéíóúñü][a-záéíóúñü0-9._-]+$/.test(limpio)
    ) {
      return true;
    }
    return (
      permitirMinusculasDesconocidas &&
      /^[a-záéíóúñü]{2,}$/.test(limpio)
    );
  };

  if (!esNombre(tokens[0])) return null;
  let consumidos = 1;
  while (consumidos < tokens.length && consumidos < 7) {
    if (esNombre(tokens[consumidos])) {
      consumidos += 1;
      continue;
    }
    if (esConector(tokens[consumidos])) {
      let siguiente = consumidos;
      while (siguiente < tokens.length && esConector(tokens[siguiente])) siguiente += 1;
      if (siguiente < tokens.length && esNombre(tokens[siguiente])) {
        consumidos = siguiente + 1;
        continue;
      }
    }
    break;
  }
  return { consumido: tokens.slice(0, consumidos).join(" ") };
}

function reemplazarConNombre(
  texto: string,
  regex: RegExp,
  constructor: (grupos: string[], coincidencia: string) => string,
): string {
  return texto.replace(regex, (...args: unknown[]) => {
    const coincidencia = String(args[0]);
    const grupos = args.slice(1, -2).map((valor) => String(valor ?? ""));
    return constructor(grupos, coincidencia);
  });
}

/* ─────────────────────── Fases de sanitización ─────────────────────── */

function sanitizarCredenciales(texto: string): string {
  let salida = texto;
  salida = salida.replace(RE_CLAVE_PRIVADA, MARCADORES.datoSensible);
  salida = salida.replace(RE_AUTH_HEADER, MARCADORES.datoSensible);
  salida = salida.replace(RE_BEARER, MARCADORES.datoSensible);
  salida = salida.replace(RE_LLAVE_PREFIJO, MARCADORES.datoSensible);
  salida = salida.replace(RE_SECRETO_KV, MARCADORES.datoSensible);
  salida = salida.replace(
    /\b(?:(?:mi|la)\s+(?:contrase[nñ]a|password|clave)|mi\s+(?:token|api[_-]?key))\s+(?:es|=|:)\s+["']?[^\s"',;]{3,}["']?/gi,
    MARCADORES.datoSensible,
  );
  salida = salida.replace(RE_HEX_LARGO, MARCADORES.datoSensible);
  salida = salida.replace(/[A-Za-z0-9+/_=-]{40,}/g, (candidato) => {
    if (/[A-Z]/.test(candidato) && /[a-z]/.test(candidato) && /\d/.test(candidato)) {
      return MARCADORES.datoSensible;
    }
    return candidato;
  });
  return salida;
}

function sanitizarIdentificadores(texto: string): string {
  let salida = texto;
  salida = salida.replace(RE_UUID, MARCADORES.identificador);
  salida = salida.replace(RE_CURP, MARCADORES.identificador);
  salida = salida.replace(RE_RFC, MARCADORES.identificador);
  salida = salida.replace(RE_CLABE, (candidato) => {
    // Evita convertir en identificador un teléfono internacional de 18 dígitos
    // (los teléfonos reales no superan 15 dígitos; CLABE tiene 18).
    return candidato.replace(/\D/g, "").length === 18
      ? MARCADORES.identificador
      : candidato;
  });
  salida = salida.replace(RE_TARJETA, (candidato) => {
    const digitos = candidato.replace(/\D/g, "");
    return digitos.length >= 16 && digitos.length <= 19
      ? MARCADORES.identificador
      : candidato;
  });
  salida = salida.replace(RE_ID_PERSONAL, MARCADORES.identificador);
  salida = salida.replace(RE_ID_PARCIAL, MARCADORES.identificador);
  return salida;
}

function esFechaHoraOVersion(candidato: string): boolean {
  const limpio = candidato.trim();
  if (/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(limpio)) return true;
  if (/^(?:19|20)\d{2}[-/](?:19|20)\d{2}$/.test(limpio)) return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(limpio)) return true;
  if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(limpio)) return true;
  if (/^(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])/.test(limpio.replace(/\D/g, ""))) {
    return true;
  }
  return false;
}

// Referencias operativas explícitas que pueden conservar números de 7-8
// dígitos. Se excluyen contextos de identificadores personales (id, cuenta,
// contrato, identificador) para que no escapen como si fueran series técnicas.
function esContextoDeSerie(antes: string): boolean {
  return /(?:serie|serial|modelo|folio|ticket|orden|pedido|factura|versi[oó]n|error|c[oó]digo|incidente|evento)\s*(?:n[uú]mero|no\.?|#|:|=)?\s*$/i.test(
    antes,
  );
}

function esContextoDeSerieParaNumero(
  antes: string,
  prefijoCoincidencia: string,
  longitudDigitos = 0,
): boolean {
  if (longitudDigitos > 8) return false;
  return esContextoDeSerie(antes) || esContextoDeSerie(prefijoCoincidencia.trimEnd());
}

// Cantidades decimales legítimas (importes/mediciones). Evita convertirlas en
// teléfono cuando tienen 7-9 dígitos enteros.
function esCantidadDecimalEnTexto(texto: string, inicio: number, fin: number): boolean {
  let ini = inicio;
  let f = fin;
  while (ini > 0 && /[\d.,]/.test(texto[ini - 1] ?? "")) ini--;
  while (f < texto.length && /[\d.,]/.test(texto[f] ?? "")) f++;
  const token = texto.slice(ini, f).replace(/[.,]+$/, "");
  if (!/[.,]\d{1,4}$/.test(token)) return false;
  return /^\d{1,3}(?:[.,]\d{3})*[.,]\d{1,4}$/.test(token) || /^\d+[.,]\d{1,4}$/.test(token);
}

function esReferenciaNumericaPermitida(
  texto: string,
  inicio: number,
  fin: number,
  candidato: string,
): boolean {
  if (esFechaHoraOVersion(candidato)) return true;
  if (esCantidadDecimalEnTexto(texto, inicio, fin)) return true;
  const antes = texto.slice(Math.max(0, inicio - 60), inicio);
  if (candidato.length <= 8 && esContextoDeSerie(antes)) return true;
  return false;
}

function sanitizarTelefonos(texto: string): string {
  let salida = texto.replace(RE_TELEFONO_PARCIAL, (candidato) =>
    esTelefonoParcialSensible(candidato) ? MARCADORES.telefono : candidato,
  );
  salida = salida.replace(
    RE_TELEFONO_CONTEXTO,
    (
      coincidencia,
      _kw: string,
      _medio: string,
      numero: string,
      offset: number,
      origen: string,
    ) => {
      const antes = String(origen).slice(Math.max(0, Number(offset) - 40), Number(offset));
      const inicioNumero = coincidencia.lastIndexOf(numero);
      const prefijo = inicioNumero >= 0 ? coincidencia.slice(0, inicioNumero) : "";
      const digitos = numero.replace(/\D/g, "");
      // Evaluar el contexto de serie sobre el texto inmediatamente anterior al
      // número (p. ej. "Contacto para el ticket "), no solo antes de la palabra
      // clave completa.
      if (esContextoDeSerieParaNumero(antes, prefijo, digitos.length)) return coincidencia;
      if (esFechaHoraOVersion(numero)) return coincidencia;
      if (digitos.length < 7 || digitos.length > 15) return coincidencia;
      return `${prefijo}${MARCADORES.telefono}`;
    },
  );

  salida = salida.replace(
    RE_TELEFONO,
    (candidato, offset: number, origen: string) => {
      const sinExtension = candidato.replace(
        /\s*(?:ext\.?|extensi[oó]n|extension|x)\s*\d{1,6}$/i,
        "",
      );
      if (esFechaHoraOVersion(sinExtension)) return candidato;
      if (
        esCantidadDecimalEnTexto(
          String(origen),
          Number(offset),
          Number(offset) + candidato.length,
        )
      ) {
        return candidato;
      }
      const digitos = sinExtension.replace(/\D/g, "");
      if (digitos.length < 7 || digitos.length > 15) return candidato;
      const tieneSeparador =
        /[+()\s.-]/.test(sinExtension) && /[+()\s.-]/.test(sinExtension.slice(1));
      if (digitos.length >= 10) return MARCADORES.telefono;
      if (digitos.length >= 8 && tieneSeparador) return MARCADORES.telefono;
      return candidato;
    },
  );

  salida = salida.replace(RE_NUMERO_LOCAL, (candidato, offset: number, origen: string) => {
    const inicio = Number(offset);
    const fin = inicio + candidato.length;
    if (esReferenciaNumericaPermitida(String(origen), inicio, fin, candidato)) {
      return candidato;
    }
    return MARCADORES.telefono;
  });
  return salida;
}

function sanitizarDirecciones(texto: string): string {
  let salida = texto;
  salida = salida.replace(RE_DIRECCION, MARCADORES.direccion);
  salida = salida.replace(RE_COLONIA, (coincidencia) => {
    const bajo = coincidencia.toLowerCase();
    if (/^(?:colonia|col\.)\s+(?:centro|de\s+la\s+ciudad)$/.test(bajo)) {
      return MARCADORES.direccion;
    }
    return MARCADORES.direccion;
  });
  salida = salida.replace(RE_CP, MARCADORES.direccion);

  salida = salida.replace(RE_DIRECCION_SIN_VIA, (coincidencia) => {
    const palabras = coincidencia
      .toLowerCase()
      .split(/[^a-záéíóúñü]+/)
      .filter(Boolean);
    if (palabras.some((palabra) => PALABRAS_NO_DIRECCION.has(palabra))) {
      return coincidencia;
    }
    return MARCADORES.direccion;
  });

  salida = reemplazarConNombre(salida, RE_DIRECCION_CONTEXTO, (grupos, coincidencia) => {
    const intro = grupos[0];
    const contenido = (grupos[1] ?? "").trim();
    if (!contenido || contenido.startsWith("[")) return coincidencia;
    return `${intro} ${MARCADORES.direccion}`;
  });

  return salida;
}

function sanitizarNombres(texto: string): string {
  let salida = texto;

  // Encabezados explícitos de remitente/contacto (incluye negritas markdown).
  salida = reemplazarConNombre(salida, RE_ENCABEZADO_PERSONA, (grupos, coincidencia) => {
    const etiqueta = grupos[0] ?? "";
    const contenido = grupos[1] ?? "";
    const extraido = extraerNombreDeEncabezado(contenido);
    if (!extraido) return coincidencia;
    const indice = contenido.indexOf(extraido.consumido);
    if (indice < 0) return coincidencia;
    return `${etiqueta}${contenido.slice(0, indice)}${MARCADORES.nombre}${
      contenido.slice(indice + extraido.consumido.length)
    }`;
  });

  // Nombre visible junto al correo ya marcado: "Brenda [CORREO]".
  salida = salida.replace(RE_NOMBRE_ANTES_CORREO, (coincidencia) => {
    const tokens = coincidencia.trim().split(/\s+/).filter(Boolean);
    if (!tokensAntesDeCorreoParecenNombre(tokens)) return coincidencia;
    return `${MARCADORES.nombre} `;
  });

  salida = reemplazarConNombre(salida, RE_HONORIFICO, (grupos) => {
    const titulo = grupos[0];
    const frase = grupos[1] ?? "";
    const extraido = extraerNombreAlInicio(frase);
    if (!extraido) return `${titulo}${frase}`;
    return `${titulo}${MARCADORES.nombre}${frase.slice(extraido.consumido.length)}`;
  });

  salida = reemplazarConNombre(salida, RE_INTRO, (grupos) => {
    const verbo = grupos[0];
    const espacio = grupos[1];
    const frase = grupos[2] ?? "";
    const altoConfianza = esIntroAltoConfianza(verbo);
    const extraido = extraerNombreAlInicio(frase, altoConfianza);
    if (!extraido) return `${verbo}${espacio}${frase}`;
    return `${verbo}${espacio}${MARCADORES.nombre}${frase.slice(extraido.consumido.length)}`;
  });

  salida = reemplazarConNombre(salida, RE_SALUDO, (grupos) => {
    const saludo = grupos[0];
    const separador = grupos[1];
    const frase = grupos[2] ?? "";
    const extraido = extraerNombreAlInicio(frase);
    if (!extraido) return `${saludo}${separador}${frase}`;
    return `${saludo}${separador}${MARCADORES.nombre}${frase.slice(extraido.consumido.length)}`;
  });

  salida = salida.replace(
    RE_SALUDO_MINUSCULA,
    (coincidencia, saludo: string, separador: string, nombre: string) => {
      if (esTerminoTecnicoONoNombre(String(nombre))) return coincidencia;
      return `${saludo}${separador}${MARCADORES.nombre}`;
    },
  );

  salida = salida.replace(RE_NOMBRE_INICIALES, MARCADORES.nombre);

  salida = salida.replace(RE_NOMBRE_CONTEXTO_REPORTE, (coincidencia, nombre: string) => {
    const token = String(nombre);
    const bajo = token.toLowerCase();
    if (esTerminoTecnicoONoNombre(token)) return coincidencia;
    // Token en mayúsculas no reconocido como término técnico:
    // - si es nombre conocido, se enmascara;
    // - si es ambiguo, se deja para que la validación final fail-closed lo bloquee.
    if (/^[A-ZÁÉÍÓÚÑ]{2,}$/.test(token) && !NOMBRE_CONOCIDO_SET.has(bajo)) return coincidencia;
    const resto = coincidencia.slice(token.length);
    return `${MARCADORES.nombre}${resto}`;
  });

  salida = salida.replace(RE_NOMBRE_DESPUES_DE, (coincidencia, nombre: string) => {
    const bajo = String(nombre).toLowerCase();
    if (PALABRAS_NO_NOMBRE.has(bajo)) return coincidencia;
    return coincidencia.replace(String(nombre), MARCADORES.nombre);
  });

  salida = salida.replace(RE_NOMBRE_GENERAL, (frase) => {
    const normalizada = frase.toLowerCase().replace(/\s+/g, " ");
    if (FRASES_NO_NOMBRE.has(normalizada)) return frase;
    const palabras = frase
      .split(/\s+/)
      .filter((palabra) => !/^(?:de|del|la|las|los|y)$/i.test(palabra))
      .map((palabra) => palabra.toLowerCase());
    // Un bloque con cualquier término técnico/funcional no se trata como
    // nombre (evita falsos positivos como "Active Directory" o "Riesgo Alto").
    if (palabras.some((palabra) => PALABRAS_NO_NOMBRE.has(palabra))) return frase;
    return MARCADORES.nombre;
  });

  salida = salida.replace(RE_NOMBRE_CONOCIDO, MARCADORES.nombre);
  return salida;
}

function contarMarcadores(texto: string): Record<TipoMarcador, number> {
  const contar = (marcador: string) => {
    const partes = texto.split(marcador);
    return Math.max(0, partes.length - 1);
  };
  return {
    nombre: contar(MARCADORES.nombre),
    correo: contar(MARCADORES.correo),
    telefono: contar(MARCADORES.telefono),
    direccion: contar(MARCADORES.direccion),
    identificador: contar(MARCADORES.identificador),
    datoSensible: contar(MARCADORES.datoSensible),
  };
}

function tieneSospechaPersonalNoResuelta(texto: string): boolean {
  // Acepta comillas o paréntesis alrededor del marcador ya sanitizado.
  const marcadorSiguiente = /^\s*["'“”‘’(]?\s*\[[A-ZÁÉÍÓÚ_]+\]/;

  const declaracion = /\b(?:mi|el|la)\s+(?:nombre|correo(?:\s+electr[oó]nico)?|tel[eé]fono|celular|domicilio|direcci[oó]n|n[uú]mero(?:\s+de\s+contacto)?|rfc|curp)\s*(?:es|:|=)\s*([\s\S]{1,120})/i.exec(
    texto,
  );
  if (declaracion) {
    const resto = declaracion[1] ?? "";
    if (!marcadorSiguiente.test(resto)) return true;
  }

  const identidad = /\b(?:me\s+llamo|mi\s+nombre\s+es)\s+([\s\S]{1,80})/i.exec(texto);
  if (identidad && !marcadorSiguiente.test(identidad[1] ?? "")) return true;

  const soy = /\bsoy\s+([A-Za-zÁÉÍÓÚÑáéíóúñü]{2,})\b/iu.exec(texto);
  if (soy) {
    const token = (soy[1] ?? "").toLowerCase();
    if (!PALABRAS_NO_NOMBRE.has(token) && !NOMBRE_CONOCIDO_SET.has(token)) return true;
  }

  const ubicacion = /\b(?:vivo|vive|vivimos|resido|reside)\s+(?:en\s+)?([\s\S]{1,80})/i.exec(texto);
  if (ubicacion && !marcadorSiguiente.test(ubicacion[1] ?? "")) return true;

  return false;
}

function tieneResiduoSensible(texto: string): boolean {
  if (RE_EMAIL_TEST.test(texto)) return true;
  if (RE_EMAIL_OFUSCADO_TEST.test(texto)) return true;
  if (RE_CORREO_PARCIAL_TEST.test(texto)) return true;
  if (RE_ID_PARCIAL_TEST.test(texto)) return true;
  if (RE_CURP_TEST.test(texto)) return true;
  if (RE_RFC_TEST.test(texto)) return true;
  if (RE_UUID_TEST.test(texto)) return true;
  if (RE_BEARER_TEST.test(texto)) return true;
  if (RE_AUTH_HEADER_TEST.test(texto)) return true;
  if (RE_LLAVE_PREFIJO_TEST.test(texto)) return true;
  if (RE_SECRETO_KV_TEST.test(texto)) return true;
  if (RE_CLAVE_PRIVADA_TEST.test(texto)) return true;
  if (RE_HEX_LARGO_TEST.test(texto)) return true;
  if (RE_ID_PERSONAL_TEST.test(texto)) return true;
  if (RE_CP_TEST.test(texto)) return true;
  if (RE_COLONIA_TEST.test(texto)) return true;
  if (RE_DIRECCION_TEST.test(texto)) return true;
  if (RE_NOMBRE_INICIALES_TEST.test(texto)) return true;
  if (RE_NOMBRE_CONOCIDO_TEST.test(texto)) return true;
  const contextoDireccion = RE_DIRECCION_CONTEXTO_TEST.exec(texto);
  if (contextoDireccion) {
    const contenido = contextoDireccion[2] ?? "";
    if (!/^\s*\[[A-ZÁÉÍÓÚ_]+\]/.test(contenido)) return true;
  }

  for (const urlMatch of texto.matchAll(new RegExp(RE_URL.source, "gi"))) {
    if (urlSensible(urlMatch[0])) return true;
  }

  for (const coincidencia of texto.matchAll(new RegExp(RE_TELEFONO_PARCIAL.source, "gu"))) {
    if (esTelefonoParcialSensible(coincidencia[0])) return true;
  }

  for (const coincidencia of texto.matchAll(new RegExp(RE_TELEFONO.source, "giu"))) {
    const candidato = coincidencia[0];
    const indice = coincidencia.index ?? 0;
    const sinExtension = candidato.replace(
      /\s*(?:ext\.?|extensi[oó]n|extension|x)\s*\d{1,6}$/i,
      "",
    );
    if (esFechaHoraOVersion(sinExtension)) continue;
    if (esCantidadDecimalEnTexto(texto, indice, indice + candidato.length)) continue;
    const digitos = sinExtension.replace(/\D/g, "");
    if (digitos.length >= 10 && digitos.length <= 15) return true;
  }

  const contextoTelefono = RE_TELEFONO_CONTEXTO_TEST.exec(texto);
  if (contextoTelefono) {
    const numero = contextoTelefono[3] ?? "";
    const coincidencia = contextoTelefono[0] ?? "";
    const offset = contextoTelefono.index ?? 0;
    const antes = texto.slice(Math.max(0, offset - 40), offset);
    const inicioNumero = coincidencia.lastIndexOf(numero);
    const prefijo = inicioNumero >= 0 ? coincidencia.slice(0, inicioNumero) : "";
    const digitos = numero.replace(/\D/g, "");
    if (
      !esContextoDeSerieParaNumero(antes, prefijo, digitos.length) &&
      digitos.length >= 7 &&
      digitos.length <= 15
    ) {
      return true;
    }
  }
  for (const coincidencia of texto.matchAll(new RegExp(RE_NUMERO_LOCAL.source, "gu"))) {
    const candidato = coincidencia[0];
    const indice = coincidencia.index ?? 0;
    if (
      esReferenciaNumericaPermitida(
        texto,
        indice,
        indice + candidato.length,
        candidato,
      )
    ) {
      continue;
    }
    return true;
  }

  // Residuos de remitente/contacto o nombre junto a correo.
  for (const coincidencia of texto.matchAll(new RegExp(RE_ENCABEZADO_PERSONA.source, "giu"))) {
    const contenido = coincidencia[2] ?? "";
    if (extraerNombreDeEncabezado(contenido)) return true;
  }
  for (const coincidencia of texto.matchAll(new RegExp(RE_NOMBRE_ANTES_CORREO.source, "gu"))) {
    const tokens = coincidencia[1].trim().split(/\s+/).filter(Boolean);
    if (tokensAntesDeCorreoParecenNombre(tokens)) return true;
  }

  for (const coincidencia of texto.matchAll(new RegExp(RE_SALUDO_MINUSCULA.source, "giu"))) {
    const nombre = String(coincidencia[3] ?? "");
    if (nombre && !esTerminoTecnicoONoNombre(nombre)) return true;
  }

  const coincidenciaIntro = RE_INTRO_SIN_G.exec(texto);
  if (coincidenciaIntro) {
    const verbo = (coincidenciaIntro[1] ?? "").trim();
    const altoConfianza = esIntroAltoConfianza(verbo);
    const frase = coincidenciaIntro[3] ?? "";
    if (extraerNombreAlInicio(frase, altoConfianza)) return true;
  }
  const coincidenciaSaludo = RE_SALUDO_SIN_G.exec(texto);
  if (coincidenciaSaludo) {
    const frase = coincidenciaSaludo[3] ?? "";
    if (extraerNombreAlInicio(frase)) return true;
  }
  const coincidenciaHonorifico = RE_HONORIFICO_SIN_G.exec(texto);
  if (coincidenciaHonorifico) {
    const frase = coincidenciaHonorifico[2] ?? "";
    if (extraerNombreAlInicio(frase)) return true;
  }
  const contextoReporte = RE_NOMBRE_CONTEXTO_REPORTE_TEST.exec(texto);
  if (contextoReporte) {
    const nombre = String(contextoReporte[1] ?? "");
    if (!esTerminoTecnicoONoNombre(nombre)) return true;
  }
  const general = RE_NOMBRE_GENERAL_SIN_G.exec(texto);
  if (general) {
    const normalizada = general[1].toLowerCase().replace(/\s+/g, " ");
    if (!FRASES_NO_NOMBRE.has(normalizada)) {
      const palabras = general[1]
        .split(/\s+/)
        .filter((palabra) => !/^(?:de|del|la|las|los|y)$/i.test(palabra))
        .map((palabra) => palabra.toLowerCase());
      if (
        palabras.length > 0 &&
        !palabras.some((palabra) => PALABRAS_NO_NOMBRE.has(palabra))
      ) {
        return true;
      }
    }
  }
  if (tieneSospechaPersonalNoResuelta(texto)) return true;
  return false;
}

/* ───────────────────────── Función pública ───────────────────────── */

export function sanitizarTextoParaIA(
  texto: string,
  opciones: OpcionesSanitizacionIA = {},
): ResultadoSanitizacionIA {
  if (typeof texto !== "string") {
    return { ok: false, codigo: "entrada_invalida" };
  }
  const maxChars = opciones.maxChars ?? 12_000;
  if (!Number.isFinite(maxChars) || maxChars < 1) {
    return { ok: false, codigo: "entrada_invalida" };
  }

  try {
    let salida = normalizarUnicodeEntrada(texto);
    salida = limpiarHtml(salida);
    salida = sanitizarFirmas(salida);
    salida = sanitizarUrls(salida);
    salida = sanitizarCredenciales(salida);
    salida = salida.replace(RE_EMAIL_OFUSCADO, MARCADORES.correo);
    salida = salida.replace(RE_CORREO_PARCIAL, MARCADORES.correo);
    salida = salida.replace(RE_EMAIL, MARCADORES.correo);
    salida = sanitizarIdentificadores(salida);
    salida = sanitizarTelefonos(salida);
    salida = sanitizarDirecciones(salida);
    salida = sanitizarNombres(salida);
    salida = salida.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();

    if (tieneResiduoSensible(salida)) {
      return { ok: false, codigo: "residuo_sensible_detectado" };
    }

    const marcadores = contarMarcadores(salida);
    if (salida.length > maxChars) {
      salida = `${salida.slice(0, maxChars)}\n[contenido truncado]`;
    }
    if (!salida) {
      return { ok: false, codigo: "entrada_invalida" };
    }
    return { ok: true, texto: salida, marcadores };
  } catch (_error) {
    return { ok: false, codigo: "error_interno_sanitizacion" };
  }
}

/* ─────────────────── Estructuras JSON para proveedores ─────────────────── */

const MAX_PROFUNDIDAD_ESTRUCTURA = 12;
const MAX_NODOS_ESTRUCTURA = 5_000;
const MAX_CHARS_ESTRUCTURA = 50_000;
const MAX_CHARS_CLAVE = 200;

interface EstadoEstructura {
  nodos: number;
  chars: number;
}

const CLAVES_PROHIBIDAS = new Set(["__proto__", "constructor", "prototype"]);

function esObjetoPlano(valor: object): boolean {
  const proto = Object.getPrototypeOf(valor);
  return proto === Object.prototype || proto === null;
}

function recorrerEstructura(
  valor: unknown,
  maxChars: number,
  profundidad: number,
  estado: EstadoEstructura,
  ancestros: WeakSet<object>,
): { ok: true; valor: unknown } | { ok: false; codigo: CodigoExclusionPrivacidad } {
  if (profundidad > MAX_PROFUNDIDAD_ESTRUCTURA) {
    return { ok: false, codigo: "error_interno_sanitizacion" };
  }
  estado.nodos += 1;
  if (estado.nodos > MAX_NODOS_ESTRUCTURA) {
    return { ok: false, codigo: "error_interno_sanitizacion" };
  }

  if (typeof valor === "string") {
    estado.chars += valor.length;
    if (estado.chars > MAX_CHARS_ESTRUCTURA) {
      return { ok: false, codigo: "error_interno_sanitizacion" };
    }
    const resultado = sanitizarTextoParaIA(valor, { maxChars });
    if (!resultado.ok) return resultado;
    return { ok: true, valor: resultado.texto };
  }
  if (valor === null) return { ok: true, valor: null };
  if (typeof valor === "boolean") return { ok: true, valor };
  if (typeof valor === "number") {
    if (!Number.isFinite(valor)) return { ok: false, codigo: "entrada_invalida" };
    return { ok: true, valor };
  }
  if (typeof valor === "bigint" || typeof valor === "function" || typeof valor === "symbol" || valor === undefined) {
    return { ok: false, codigo: "entrada_invalida" };
  }

  if (Array.isArray(valor)) {
    if (ancestros.has(valor)) {
      return { ok: false, codigo: "error_interno_sanitizacion" };
    }
    ancestros.add(valor);
    try {
      const salida: unknown[] = [];
      for (let indice = 0; indice < valor.length; indice++) {
        if (!(indice in valor)) return { ok: false, codigo: "entrada_invalida" };
        const resultado = recorrerEstructura(
          valor[indice],
          maxChars,
          profundidad + 1,
          estado,
          ancestros,
        );
        if (!resultado.ok) return resultado;
        salida.push(resultado.valor);
      }
      return { ok: true, valor: salida };
    } finally {
      ancestros.delete(valor);
    }
  }

  if (typeof valor === "object") {
    if (!esObjetoPlano(valor)) return { ok: false, codigo: "entrada_invalida" };
    if (ancestros.has(valor)) {
      return { ok: false, codigo: "error_interno_sanitizacion" };
    }
    ancestros.add(valor);
    try {
      const salida: Record<string, unknown> = {};
      const clavesVistas = new Set<string>();
      for (const claveOriginal of Object.keys(valor as Record<string, unknown>)) {
        if (CLAVES_PROHIBIDAS.has(claveOriginal)) {
          return { ok: false, codigo: "entrada_invalida" };
        }
        const claveSanitizada = sanitizarTextoParaIA(claveOriginal, {
          maxChars: MAX_CHARS_CLAVE,
        });
        if (!claveSanitizada.ok || !claveSanitizada.texto) {
          return {
            ok: false,
            codigo: claveSanitizada.ok ? "entrada_invalida" : claveSanitizada.codigo,
          };
        }
        const clave = claveSanitizada.texto;
        if (clavesVistas.has(clave)) {
          // Dos claves distintas colapsaron al mismo marcador: fallar cerrado
          // evita combinar/sobrescribir datos de forma silenciosa.
          return { ok: false, codigo: "entrada_invalida" };
        }
        clavesVistas.add(clave);
        estado.chars += clave.length;
        if (estado.chars > MAX_CHARS_ESTRUCTURA) {
          return { ok: false, codigo: "error_interno_sanitizacion" };
        }
        let item: unknown;
        try {
          item = (valor as Record<string, unknown>)[claveOriginal];
        } catch (_error) {
          return { ok: false, codigo: "error_interno_sanitizacion" };
        }
        const resultado = recorrerEstructura(
          item,
          maxChars,
          profundidad + 1,
          estado,
          ancestros,
        );
        if (!resultado.ok) return resultado;
        Object.defineProperty(salida, clave, {
          value: resultado.valor,
          enumerable: true,
          writable: true,
          configurable: true,
        });
      }
      return { ok: true, valor: salida };
    } finally {
      ancestros.delete(valor);
    }
  }

  return { ok: false, codigo: "entrada_invalida" };
}

/**
 * Sanitiza recursivamente claves y valores de texto de una estructura JSON
 * (por ejemplo, el contexto agregado del copiloto). Si cualquier valor falla,
 * la estructura no es JSON válida, hay ciclo, exceso de profundidad/tamaño o
 * una clave contiene datos personales irresolubles, devuelve error y el
 * llamador no debe construir el payload. Nunca incluye contenido en errores.
 */
export function sanitizarEstructuraParaIA(
  valor: unknown,
  maxChars = 2_000,
  profundidad = 0,
): { ok: true; valor: unknown } | { ok: false; codigo: CodigoExclusionPrivacidad } {
  if (!Number.isFinite(maxChars) || maxChars < 1) {
    return { ok: false, codigo: "entrada_invalida" };
  }
  if (
    !Number.isInteger(profundidad) ||
    profundidad < 0 ||
    profundidad > MAX_PROFUNDIDAD_ESTRUCTURA
  ) {
    return { ok: false, codigo: "error_interno_sanitizacion" };
  }
  try {
    return recorrerEstructura(
      valor,
      maxChars,
      profundidad,
      { nodos: 0, chars: 0 },
      new WeakSet<object>(),
    );
  } catch (_error) {
    return { ok: false, codigo: "error_interno_sanitizacion" };
  }
}
