/**
 * Sanitización de contenido antes de enviarlo a proveedores de IA.
 *
 * Objetivo: reducir datos personales identificables en el texto que sale de
 * Komanda hacia un modelo externo. Es una capa determinista, sin servicios
 * externos ni dependencias de runtime, testeable desde Vitest y Deno.
 *
 * Política fail-closed:
 *  - Ante entrada inválida, error interno o residuo sensible detectable, se
 *    devuelve `{ ok: false, codigo }` y el llamador NO debe invocar al
 *    proveedor.
 *  - Nunca se devuelve el texto original como alternativa.
 *  - Los errores solo contienen códigos técnicos, nunca contenido.
 *
 * Marcadores consistentes (sin tabla de correspondencia):
 *  [NOMBRE] [CORREO] [TELEFONO] [DIRECCION] [IDENTIFICADOR] [DATO_SENSIBLE]
 */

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

const RE_EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const RE_EMAIL_TEST = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const RE_EMAIL_OFUSCADO =
  /[A-Za-z0-9._%+-]+\s*(?:\[at\]|\(at\)|\barroba\b)\s*[A-Za-z0-9.-]+\s*(?:\[dot\]|\(dot\)|\bpunto\b)\s*[A-Za-z]{2,}/gi;
const RE_EMAIL_OFUSCADO_TEST =
  /[A-Za-z0-9._%+-]+\s*(?:\[at\]|\(at\)|\barroba\b)\s*[A-Za-z0-9.-]+\s*(?:\[dot\]|\(dot\)|\bpunto\b)\s*[A-Za-z]{2,}/i;

const RE_CURP =
  /\b[A-Z][AEIOUX][A-Z]{2}\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9]\d\b/gi;
const RE_CURP_TEST =
  /\b[A-Z][AEIOUX][A-Z]{2}\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[HMX][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9]\d\b/i;
const RE_RFC = /\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b/gi;
const RE_RFC_TEST = /\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b/i;

const RE_TARJETA =
  /(?<![\d-])(?:\d[ -]?){16,19}(?![\d-])/g;
const RE_CLABE = /(?<![\d-])\d{18}(?![\d-])/g;

const RE_TELEFONO =
  /(?<![\w+])(\+?\d(?:[\d \t().-]{6,}\d))(?:\s*(?:ext\.?|extensi[oó]n|extension|x)\s*\d{1,6})?(?![\w])/gi;
const RE_URL = /https?:\/\/[^\s<>"']+/gi;
const RE_URL_TEST = /https?:\/\/[^\s<>"']+/i;

const RE_BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const RE_BEARER_TEST = /\bBearer\s+[A-Za-z0-9._~+/=-]+/i;
const RE_AUTH_HEADER =
  /\bAuthorization\s*[:=]\s*(?:Bearer\s+)?[^\s,;]+/gi;
const RE_AUTH_HEADER_TEST = /\bAuthorization\s*[:=]\s*(?:Bearer\s+)?[^\s,;]+/i;
const RE_LLAVE_PREFIJO =
  /\b(?:sk-(?:ant-)?[A-Za-z0-9_-]{8,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{8,}|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b/g;
const RE_LLAVE_PREFIJO_TEST =
  /\b(?:sk-(?:ant-)?[A-Za-z0-9_-]{8,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{8,}|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b/i;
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
  /\b(?:n[uú]mero|nro\.?|no\.?)\s+de\s+(?:empleado|cuenta|cliente|socio|p[oó]liza|expediente|contrato|seguridad\s+social|nss|imss)\s*(?:es|:|=)?\s*[A-Za-z0-9][A-Za-z0-9-]{2,}\b|\b(?:empleado|cuenta|cliente|socio|p[oó]liza|expediente|nss|imss|seguridad\s+social|pasaporte|passport|matr[ií]cula|matricula)\s*(?:id|n[uú]mero|nro\.?|no\.?)?\s*[:=#]\s*[A-Za-z0-9][A-Za-z0-9-]{2,}\b|\b(?:mi|el)\s+(?:id|identificador)\s+(?:de\s+(?:cliente|empleado|usuario))?\s*(?:es|:)?\s*[A-Za-z0-9][A-Za-z0-9-]{3,}\b|\b(?:id|identificador|matr[ií]cula|matricula)\s*[:=]\s*[A-Za-z0-9][A-Za-z0-9-]{3,}\b/gi;
const RE_ID_PERSONAL_TEST =
  /\b(?:n[uú]mero|nro\.?|no\.?)\s+de\s+(?:empleado|cuenta|cliente|socio|p[oó]liza|expediente|contrato|seguridad\s+social|nss|imss)\s*(?:es|:|=)?\s*[A-Za-z0-9][A-Za-z0-9-]{2,}\b|\b(?:empleado|cuenta|cliente|socio|p[oó]liza|expediente|nss|imss|seguridad\s+social|pasaporte|passport|matr[ií]cula|matricula)\s*(?:id|n[uú]mero|nro\.?|no\.?)?\s*[:=#]\s*[A-Za-z0-9][A-Za-z0-9-]{2,}\b|\b(?:mi|el)\s+(?:id|identificador)\s+(?:de\s+(?:cliente|empleado|usuario))?\s*(?:es|:)?\s*[A-Za-z0-9][A-Za-z0-9-]{3,}\b|\b(?:id|identificador|matr[ií]cula|matricula)\s*[:=]\s*[A-Za-z0-9][A-Za-z0-9-]{3,}\b/i;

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
  "estimado", "estimada", "estimados", "estimadas", "señor", "señora", "señorita",
  "caballero", "caballeros", "cliente", "clientes", "usuario", "usuarios", "equipo",
  "estimado/a", "atentamente", "cordialmente", "saludos", "cordiales", "quedo", "atento",
  "atenta", "un", "best", "regards", "kind",
  // Términos técnicos y operativos frecuentes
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
  "telefono", "internet", "red", "redes", "vpn", "acceso", "accesos", "usuario", "contraseña",
  "password", "token", "api", "http", "https", "json", "xml", "html", "css", "java", "javascript",
  "python", "linux", "ubuntu", "macos", "android", "ios", "router", "switch", "firewall",
  "servidor", "clúster", "cluster", "nube", "cloud", "backup", "respaldo", "parche", "parches",
  "actualización", "actualizacion", "versión", "version", "licencia", "licencias", "equipo",
  "impresora", "impresoras", "correo", "bandeja", "adjunto", "adjuntos", "archivo", "archivos",
  "carpeta", "carpetas", "ruta", "rutas", "puerto", "puertos", "protocolo", "protocolos",
  "servicio", "aplicación", "aplicacion", "aplicaciones", "plataforma", "plataformas",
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
  "intermitente", "recurrente", "prioridad", "crítica", "critica", "crítico", "critico",
  "positivo", "negativo",
  "zona", "horaria", "franja", "fecha", "hora", "formato", "campo", "campos", "valor",
  "valores", "registro", "registros", "tabla", "tablas", "columna", "columnas", "fila",
  "filas", "enlace", "botón", "boton", "pantalla", "ventana", "menú", "menu", "opción",
  "opcion", "configuración", "configuracion", "parámetro", "parametro", "parámetros",
  "parametros", "ajuste", "ajustes", "sesión", "sesion", "clave", "única", "unica",
  "único", "unico",
  // Días y meses
  "lunes", "martes", "miércoles", "miercoles", "jueves", "viernes", "sábado", "sabado",
  "domingo", "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre",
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

const RE_INTRO =
  /\b(me\s+llamo|mi\s+nombre\s+es|soy|habla|te\s+habla|escribi[oó]|se\s+llama|atendido\s+por|contacto\s+es|firma\s*:?|representante\s+es)(\s+)([A-Za-zÁÉÍÓÚÑáéíóúñü]+(?:\s+(?:(?:de|del|la|las|los|y)\s+){0,2}[A-Za-zÁÉÍÓÚÑáéíóúñü]+){0,4})/gi;
const RE_INTRO_SIN_G = new RegExp(RE_INTRO.source, "i");

const RE_SALUDO =
  /\b(Hola|Buenos\s+d[ií]as|Buenas\s+tardes|Buenas\s+noches|Estimado|Estimada|Estimados|Estimadas)([,\s]+)([A-Za-zÁÉÍÓÚÑáéíóúñü]+(?:\s+(?:(?:de|del|la|las|los|y)\s+){0,2}[A-Za-zÁÉÍÓÚÑáéíóúñü]+){0,4})/giu;
const RE_SALUDO_SIN_G = new RegExp(RE_SALUDO.source, "iu");

/* ───────────────────────── Utilidades internas ───────────────────────── */

function limpiarHtml(texto: string): string {
  return texto
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<(?:br|\/p|\/div|\/li)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/^\s*\*\*(?:Respuesta|Recibido) por correo (?:de|IMAP de):\*\*.*$/gim, " ")
    .replace(/^\s*\*\*Referencia a ticket previo:\*\*.*$/gim, " ");
}

function urlSensible(url: string): boolean {
  if (/https?:\/\/[^/\s]*@/i.test(url)) return true;
  if (
    /[?&](?:token|access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|apikey|key|secret|password|passwd|pwd|auth|authorization|session|sessionid|sid|sig|signature|expires|email|correo|user|usuario|phone|telefono|tel|uid|user_id)=/i.test(
      url,
    )
  ) {
    return true;
  }
  if (/[?&][^=&\s]+=[A-Za-z0-9._~%+-]{16,}/.test(url)) return true;
  if (/[?&][^=&\s]+=[^&\s]*(?:@|%40)/.test(url)) return true;
  if (/\beyJ[A-Za-z0-9_-]{8,}/.test(url)) return true;
  if (/\/(?:[A-Za-z0-9_-]{24,})(?:\/|$)/.test(url)) return true;
  if (/\/(?:usuario|usuarios|cliente|clientes|perfil|cuenta|reset|restablecer|verify|verificar|invite|invitacion)\//i.test(url)) {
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

function sanitizarTelefonos(texto: string): string {
  return texto.replace(RE_TELEFONO, (candidato) => {
    const sinExtension = candidato.replace(
      /\s*(?:ext\.?|extensi[oó]n|extension|x)\s*\d{1,6}$/i,
      "",
    );
    if (esFechaHoraOVersion(sinExtension)) return candidato;
    const digitos = sinExtension.replace(/\D/g, "");
    if (digitos.length < 7 || digitos.length > 15) return candidato;
    const tieneSeparador =
      /[+()\s.-]/.test(sinExtension) && /[+()\s.-]/.test(sinExtension.slice(1));
    if (digitos.length >= 10) return MARCADORES.telefono;
    if (digitos.length >= 8 && tieneSeparador) return MARCADORES.telefono;
    return candidato;
  });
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
  return salida;
}

function sanitizarNombres(texto: string): string {
  let salida = texto;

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
    const altoConfianza =
      /^(?:me\s+llamo|mi\s+nombre\s+es|se\s+llama|firma\s*:?|contacto\s+es|atendido\s+por|representante\s+es|escribi[oó])$/i.test(
        verbo.trim(),
      );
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

function tieneResiduoSensible(texto: string): boolean {
  if (RE_EMAIL_TEST.test(texto)) return true;
  if (RE_EMAIL_OFUSCADO_TEST.test(texto)) return true;
  if (RE_CURP_TEST.test(texto)) return true;
  if (RE_RFC_TEST.test(texto)) return true;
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

  const urlMatch = texto.match(RE_URL_TEST);
  if (urlMatch && urlSensible(urlMatch[0])) return true;

  for (const coincidencia of texto.matchAll(new RegExp(RE_TELEFONO.source, "gi"))) {
    const candidato = coincidencia[0];
    const sinExtension = candidato.replace(
      /\s*(?:ext\.?|extensi[oó]n|extension|x)\s*\d{1,6}$/i,
      "",
    );
    if (esFechaHoraOVersion(sinExtension)) continue;
    const digitos = sinExtension.replace(/\D/g, "");
    if (digitos.length >= 10 && digitos.length <= 15) return true;
  }

  const coincidenciaIntro = RE_INTRO_SIN_G.exec(texto);
  if (coincidenciaIntro) {
    const verbo = (coincidenciaIntro[1] ?? "").trim();
    const altoConfianza =
      /^(?:me\s+llamo|mi\s+nombre\s+es|se\s+llama|firma\s*:?|contacto\s+es|atendido\s+por|representante\s+es|escribi[oó])$/i.test(
        verbo,
      );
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
    let salida = texto.replace(/\r\n?/g, "\n");
    salida = limpiarHtml(salida);
    salida = sanitizarFirmas(salida);
    salida = sanitizarUrls(salida);
    salida = sanitizarCredenciales(salida);
    salida = salida.replace(RE_EMAIL_OFUSCADO, MARCADORES.correo);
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

/**
 * Sanitiza recursivamente los valores de texto de una estructura JSON
 * (por ejemplo, el contexto agregado del copiloto). Si cualquier valor falla,
 * devuelve error y el llamador no debe construir el payload.
 */
export function sanitizarEstructuraParaIA(
  valor: unknown,
  maxChars = 2_000,
  profundidad = 0,
): { ok: true; valor: unknown } | { ok: false; codigo: CodigoExclusionPrivacidad } {
  if (profundidad > 12) return { ok: false, codigo: "error_interno_sanitizacion" };
  if (typeof valor === "string") {
    const resultado = sanitizarTextoParaIA(valor, { maxChars });
    if (!resultado.ok) return resultado;
    return { ok: true, valor: resultado.texto };
  }
  if (Array.isArray(valor)) {
    const salida: unknown[] = [];
    for (const item of valor) {
      const resultado = sanitizarEstructuraParaIA(item, maxChars, profundidad + 1);
      if (!resultado.ok) return resultado;
      salida.push(resultado.valor);
    }
    return { ok: true, valor: salida };
  }
  if (valor && typeof valor === "object") {
    const salida: Record<string, unknown> = {};
    for (const [clave, item] of Object.entries(valor as Record<string, unknown>)) {
      const resultado = sanitizarEstructuraParaIA(item, maxChars, profundidad + 1);
      if (!resultado.ok) return resultado;
      salida[clave] = resultado.valor;
    }
    return { ok: true, valor: salida };
  }
  return { ok: true, valor };
}
