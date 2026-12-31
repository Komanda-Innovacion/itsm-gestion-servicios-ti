/**
 * Proveedores de IA (OpenAI, Anthropic, OpenRouter) — módulo compartido
 * de las Edge Functions (`ai-chat`, `ai-portal-chat`, `ai-playground-chat`,
 * `ai-embedding`, `ai-index-existing`, `ai-provider-test`).
 *
 * La configuración vive en `knowledge_config` (la edita un admin desde
 * Configuración → Proveedores IA):
 *  - Ámbito asistente: `ia_proveedor_activo`, `ia_modelo_<proveedor>`,
 *    `ia_base_url_<proveedor>` (+ temperatura/top_p/max_tokens legacy).
 *  - Ámbito playground: `ia_playground_proveedor`, `ia_playground_modelo_<proveedor>`,
 *    `ia_playground_temperatura`, `ia_playground_max_tokens`.
 *  - Embeddings: `ia_embedding_proveedor` (openai|openrouter; Anthropic no
 *    ofrece embeddings) + `modelo_embeddings` legacy.
 *  - Claves: `ia_api_key_<proveedor>` (tipo 'secreto'). Si están vacías se
 *    usa la variable de entorno del servidor (OPENAI_API_KEY,
 *    ANTHROPIC_API_KEY, OPENROUTER_API_KEY): así el despliegue actual por
 *    variables sigue funcionando sin tocar nada.
 *
 * Compatibilidad hacia atrás: sin claves `ia_*`, el proveedor efectivo es
 * OpenRouter y el modelo sale de `modelo_openrouter` /
 * `playground_modelo_openrouter` si existen.
 *
 * Formato interno neutro: mensajes estilo OpenAI
 * (`{role, content, tool_calls?, tool_call_id?}`). Este módulo traduce a
 * Anthropic (Messages API: `system` aparte, bloques `tool_use` /
 * `tool_result`, cabecera `x-api-key`) cuando el proveedor lo exige, y
 * traduce su stream SSE a chunks SSE estilo OpenAI para que el cliente
 * del asistente no cambie.
 *
 * Sin APIs de Deno a nivel de módulo (lee el entorno perezosamente):
 * lo consumen las Edge Functions y los tests de Vitest.
 *
 * Privacidad: este adaptador no registra payloads ni claves. Los detalles de
 * error del proveedor se sanitizan antes de devolverlos como motivo para que
 * nunca arrastren datos personales a logs o a `last_error`.
 */

import { sanitizarTextoParaIA } from "./sanitizacion-ia.ts";

export type ProveedorIA = "openai" | "anthropic" | "openrouter";
export type ProveedorEmbedding = "openai" | "openrouter";
export type AmbitoIA = "asistente" | "playground" | "experiencia";

export const PROVEEDORES_IA: ProveedorIA[] = ["openai", "anthropic", "openrouter"];

export const URL_BASE_DEFAULT: Record<ProveedorIA, string> = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
  openrouter: "https://openrouter.ai/api/v1",
};

export const MODELO_DEFAULT: Record<ProveedorIA, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-sonnet-4-6",
  openrouter: "tencent/hy3:free",
};

const VARIABLE_ENTORNO: Record<ProveedorIA, string> = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
};

export interface HerramientaPedida {
  id: string;
  type?: "function";
  function: { name: string; arguments: string };
}

export interface MensajeIA {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: HerramientaPedida[];
  tool_call_id?: string;
}

/** Herramienta en formato neutro (el que declara playground-tools.ts). */
export interface HerramientaDefinida {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface ConfigProveedorResuelta {
  proveedor: ProveedorIA;
  modelo: string;
  apiKey: string;
  baseUrl: string;
  /** De dónde salió la clave: config de la UI, variables de entorno o ninguna. */
  origenApiKey: "configuracion" | "entorno" | "sin_clave";
}

export interface ConfigEmbeddingResuelta {
  proveedor: ProveedorEmbedding;
  modelo: string;
  apiKey: string;
  baseUrl: string;
  origenApiKey: "configuracion" | "entorno" | "sin_clave";
}

export interface OpcionesChat {
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  tools?: HerramientaDefinida[];
  timeoutMs?: number;
  /**
   * Esfuerzo de razonamiento para modelos de razonamiento (OpenRouter).
   * `none` desactiva el razonamiento para tareas estructuradas: sin esto,
   * modelos como DeepSeek V4.1 Flash consumen todo `max_tokens` en el
   * razonamiento y devuelven `content` vacío.
   */
  reasoningEffort?: "none" | "low" | "medium" | "high";
}

export interface UsoTokens {
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
}

export type ResultadoChatIA =
  | {
      ok: true;
      contenido: string;
      herramientaPedidas: Array<{
        id: string;
        nombre: string;
        /** Argumentos ya parseados (objeto) o el texto crudo si no era JSON. */
        argumentos: unknown;
        argumentosTexto: string;
      }>;
      uso: UsoTokens;
      razonFin: string | null;
    }
  | { ok: false; motivo: string; status?: number };

function leerVariableEntorno(nombre: string): string {
  try {
    const deno = (globalThis as { Deno?: { env?: { get?: (k: string) => string | undefined } } })
      .Deno;
    return deno?.env?.get?.(nombre)?.trim() ?? "";
  } catch (_error) {
    return "";
  }
}

function textoConfig(config: Record<string, string>, clave: string): string {
  const valor = config[clave];
  return typeof valor === "string" ? valor.trim() : "";
}

export function esProveedorIA(valor: unknown): valor is ProveedorIA {
  return valor === "openai" || valor === "anthropic" || valor === "openrouter";
}

function esProveedorEmbedding(valor: unknown): valor is ProveedorEmbedding {
  return valor === "openai" || valor === "openrouter";
}

/**
 * URL base configurable, saneada: sin barra final y solo HTTPS (HTTP solo
 * para loopback, útil en desarrollo local). Si no valida, se ignora y se
 * usa la URL oficial del proveedor.
 */
function resolverBaseUrl(config: Record<string, string>, proveedor: ProveedorIA): string {
  const cruda = textoConfig(config, `ia_base_url_${proveedor}`).replace(/\/+$/, "");
  if (!cruda) return URL_BASE_DEFAULT[proveedor];
  try {
    const url = new URL(cruda);
    const esLoopback = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(url.protocol === "http:" && esLoopback)) {
      return URL_BASE_DEFAULT[proveedor];
    }
    return cruda;
  } catch (_error) {
    return URL_BASE_DEFAULT[proveedor];
  }
}

function resolverApiKey(
  config: Record<string, string>,
  proveedor: ProveedorIA,
): { apiKey: string; origenApiKey: ConfigProveedorResuelta["origenApiKey"] } {
  const deConfig = textoConfig(config, `ia_api_key_${proveedor}`);
  if (deConfig) return { apiKey: deConfig, origenApiKey: "configuracion" };
  const deEntorno = leerVariableEntorno(VARIABLE_ENTORNO[proveedor]);
  if (deEntorno) return { apiKey: deEntorno, origenApiKey: "entorno" };
  return { apiKey: "", origenApiKey: "sin_clave" };
}

function resolverBaseUrlExperiencia(
  config: Record<string, string>,
  proveedor: ProveedorIA,
): string {
  const propia = textoConfig(config, `ia_experiencia_base_url_${proveedor}`);
  if (!propia) return resolverBaseUrl(config, proveedor);
  try {
    const url = new URL(propia);
    const esLoopback = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol === "https:" || (url.protocol === "http:" && esLoopback)) {
      return propia.replace(/\/+$/, "");
    }
  } catch (_error) {
    // base URL inválida: cae a la configuración general
  }
  return resolverBaseUrl(config, proveedor);
}

function resolverProveedorExperiencia(
  config: Record<string, string>,
): ConfigProveedorResuelta {
  const crudo = textoConfig(config, "ia_experiencia_proveedor");
  // Vacío o inválido = hereda el proveedor del asistente (compatibilidad y
  // configuración mínima). Un proveedor válido es independiente del asistente.
  if (!esProveedorIA(crudo)) {
    return resolverProveedorIA(config, "asistente");
  }
  const proveedor = crudo;
  let modelo =
    textoConfig(config, `ia_experiencia_modelo_${proveedor}`) ||
    textoConfig(config, `ia_modelo_${proveedor}`);
  if (!modelo && proveedor === "openrouter") {
    modelo = textoConfig(config, "modelo_openrouter");
  }
  if (!modelo) modelo = MODELO_DEFAULT[proveedor];
  const { apiKey, origenApiKey } = resolverApiKey(config, proveedor);
  return {
    proveedor,
    modelo,
    apiKey,
    baseUrl: resolverBaseUrlExperiencia(config, proveedor),
    origenApiKey,
  };
}

/**
 * Proveedor/modelo de respaldo para la tarea de experiencia. Solo existe si
 * `ia_experiencia_fallback_proveedor` es un proveedor válido; no hereda del
 * asistente para evitar fallbacks silenciosos no autorizados.
 */
export function resolverProveedorFallbackExperiencia(
  config: Record<string, string>,
): ConfigProveedorResuelta | null {
  const crudo = textoConfig(config, "ia_experiencia_fallback_proveedor");
  if (!esProveedorIA(crudo)) return null;
  const proveedor = crudo;
  const modelo =
    textoConfig(config, `ia_experiencia_fallback_modelo_${proveedor}`) ||
    MODELO_DEFAULT[proveedor];
  const { apiKey, origenApiKey } = resolverApiKey(config, proveedor);
  return {
    proveedor,
    modelo,
    apiKey,
    baseUrl: resolverBaseUrlExperiencia(config, proveedor),
    origenApiKey,
  };
}

function numeroConfig(valor: string, porDefecto: number, minimo: number, maximo: number): number {
  const n = Number.parseFloat(valor);
  if (!Number.isFinite(n)) return porDefecto;
  return Math.min(maximo, Math.max(minimo, n));
}

export interface ConfigExperienciaIA {
  habilitado: boolean;
  principal: ConfigProveedorResuelta;
  fallback: ConfigProveedorResuelta | null;
  temperatura: number;
  maxTokens: number;
  timeoutMs: number;
}

/** Configuración completa y acotada de la tarea de experiencia. */
export function resolverConfigExperiencia(
  config: Record<string, string>,
): ConfigExperienciaIA {
  const habilitadoRaw = textoConfig(config, "ia_experiencia_habilitado").toLowerCase();
  return {
    // La clave se siembra en 'true'; si no existe (BD previa a la migración)
    // se mantiene apagado para no gastar IA sin consentimiento configurado.
    habilitado: habilitadoRaw === "true",
    principal: resolverProveedorExperiencia(config),
    fallback: resolverProveedorFallbackExperiencia(config),
    temperatura: numeroConfig(
      textoConfig(config, "ia_experiencia_temperatura"),
      0.1,
      0,
      2,
    ),
    maxTokens: Math.round(
      numeroConfig(textoConfig(config, "ia_experiencia_max_tokens"), 2048, 256, 8000),
    ),
    timeoutMs: Math.round(
      numeroConfig(textoConfig(config, "ia_experiencia_timeout_ms"), 30000, 5000, 120000),
    ),
  };
}

/** Resuelve proveedor/modelo/clave efectivos para un ámbito. */
export function resolverProveedorIA(
  config: Record<string, string>,
  ambito: AmbitoIA,
): ConfigProveedorResuelta {
  if (ambito === "experiencia") {
    return resolverProveedorExperiencia(config);
  }
  const prefijo = ambito === "playground" ? "ia_playground_" : "ia_";
  const claveProveedor = ambito === "playground" ? "ia_playground_proveedor" : "ia_proveedor_activo";
  const crudo = textoConfig(config, claveProveedor);
  const proveedor: ProveedorIA = esProveedorIA(crudo) ? crudo : "openrouter";

  let modelo = textoConfig(config, `${prefijo}modelo_${proveedor}`);
  if (!modelo && proveedor === "openrouter") {
    // Legado: antes de los ámbitos, el modelo vivía en estas claves.
    modelo = textoConfig(
      config,
      ambito === "playground" ? "playground_modelo_openrouter" : "modelo_openrouter",
    );
  }
  if (!modelo) modelo = MODELO_DEFAULT[proveedor];

  const { apiKey, origenApiKey } = resolverApiKey(config, proveedor);
  return { proveedor, modelo, apiKey, baseUrl: resolverBaseUrl(config, proveedor), origenApiKey };
}

/** Resuelve el proveedor de embeddings (Anthropic no tiene embeddings). */
export function resolverEmbedding(
  config: Record<string, string>,
): ConfigEmbeddingResuelta {
  const crudo = textoConfig(config, "ia_embedding_proveedor");
  const proveedor: ProveedorEmbedding = esProveedorEmbedding(crudo) ? crudo : "openrouter";

  let modelo = textoConfig(config, "modelo_embeddings") || "openai/text-embedding-3-small";
  if (proveedor === "openai" && modelo.startsWith("openai/")) {
    modelo = modelo.slice("openai/".length);
  } else if (proveedor === "openrouter" && !modelo.includes("/")) {
    modelo = `openai/${modelo}`;
  }

  const { apiKey, origenApiKey } = resolverApiKey(config, proveedor);
  return { proveedor, modelo, apiKey, baseUrl: resolverBaseUrl(config, proveedor), origenApiKey };
}

/** Mensaje de error claro cuando falta la clave del proveedor activo. */
export function mensajeSinApiKey(proveedor: ProveedorIA): string {
  const nombre =
    proveedor === "openai" ? "OpenAI" : proveedor === "anthropic" ? "Anthropic" : "OpenRouter";
  return (
    `Falta la API key de ${nombre}. Configúrala en Configuración → Proveedores IA ` +
    `o define ${VARIABLE_ENTORNO[proveedor]} en el servidor.`
  );
}

function cabecerasProveedor(cfg: ConfigProveedorResuelta | ConfigEmbeddingResuelta): Record<string, string> {
  const cabeceras: Record<string, string> = { "Content-Type": "application/json" };
  if (cfg.proveedor === "anthropic") {
    cabeceras["x-api-key"] = cfg.apiKey;
    cabeceras["anthropic-version"] = "2023-06-01";
  } else {
    cabeceras.Authorization = `Bearer ${cfg.apiKey}`;
    if (cfg.proveedor === "openrouter") {
      cabeceras["HTTP-Referer"] = "https://ejemplo.com";
      cabeceras["X-Title"] = "ITSM - Gestión de Servicios de TI";
    }
  }
  return cabeceras;
}

/* ─────────────────────── Traducción de mensajes ─────────────────────── */

interface BloqueAnthropic {
  type: string;
  [clave: string]: unknown;
}

interface MensajeAnthropic {
  role: "user" | "assistant";
  content: string | Array<BloqueAnthropic | string>;
}

function parsearArgumentos(texto: string): unknown {
  try {
    return JSON.parse(texto ?? "{}");
  } catch (_error) {
    return {};
  }
}

/**
 * Convierte mensajes neutros al formato de Anthropic: el `system` va en un
 * campo aparte, las llamadas del asistente son bloques `tool_use` y los
 * resultados de herramienta se agrupan en un mensaje `user` con bloques
 * `tool_result` (varios resultados consecutivos comparten mensaje).
 */
export function convertirMensajesParaAnthropic(mensajes: MensajeIA[]): {
  system: string | undefined;
  mensajes: MensajeAnthropic[];
} {
  const partesSystem: string[] = [];
  const salida: MensajeAnthropic[] = [];
  let resultadosPendientes: BloqueAnthropic[] = [];

  const vaciarResultados = () => {
    if (resultadosPendientes.length > 0) {
      salida.push({ role: "user", content: resultadosPendientes });
      resultadosPendientes = [];
    }
  };

  for (const mensaje of mensajes) {
    if (mensaje.role === "system") {
      if (mensaje.content?.trim()) partesSystem.push(mensaje.content);
      continue;
    }
    if (mensaje.role === "tool") {
      resultadosPendientes.push({
        type: "tool_result",
        tool_use_id: mensaje.tool_call_id ?? "",
        content: mensaje.content ?? "",
      });
      continue;
    }
    vaciarResultados();
    if (mensaje.role === "user") {
      salida.push({ role: "user", content: mensaje.content ?? "" });
      continue;
    }
    // assistant
    const bloques: BloqueAnthropic[] = [];
    if (mensaje.content?.trim()) bloques.push({ type: "text", text: mensaje.content });
    for (const llamada of mensaje.tool_calls ?? []) {
      bloques.push({
        type: "tool_use",
        id: llamada.id,
        name: llamada.function.name,
        input: parsearArgumentos(llamada.function.arguments),
      });
    }
    if (bloques.length > 0) salida.push({ role: "assistant", content: bloques });
  }
  vaciarResultados();

  return { system: partesSystem.length > 0 ? partesSystem.join("\n\n") : undefined, mensajes: salida };
}

function herramientasParaProveedor(
  proveedor: ProveedorIA,
  herramientas: HerramientaDefinida[],
): unknown[] {
  if (proveedor === "anthropic") {
    return herramientas.map((h) => ({
      name: h.function.name,
      description: h.function.description,
      input_schema: h.function.parameters,
    }));
  }
  return herramientas;
}

/** Cuerpo de la petición de chat según el proveedor (sin streaming). */
export function construirCuerpoChat(
  cfg: ConfigProveedorResuelta,
  mensajes: MensajeIA[],
  opciones: OpcionesChat & { stream?: boolean },
): Record<string, unknown> {
  const maxTokens = opciones.maxTokens ?? 2048;
  if (cfg.proveedor === "anthropic") {
    const { system, mensajes: mensajesAnthropic } = convertirMensajesParaAnthropic(mensajes);
    const cuerpo: Record<string, unknown> = {
      model: cfg.modelo,
      max_tokens: maxTokens,
      messages: mensajesAnthropic,
    };
    if (system) cuerpo.system = system;
    // Solo temperature: algunos modelos Claude recientes rechazan top_p
    // combinado con otros parámetros de muestreo.
    if (opciones.temperature !== undefined) cuerpo.temperature = opciones.temperature;
    if (opciones.stream) cuerpo.stream = true;
    if (opciones.tools?.length) cuerpo.tools = herramientasParaProveedor(cfg.proveedor, opciones.tools);
    return cuerpo;
  }
  const cuerpo: Record<string, unknown> = {
    model: cfg.modelo,
    messages: mensajes,
    max_tokens: maxTokens,
  };
  if (opciones.temperature !== undefined) cuerpo.temperature = opciones.temperature;
  if (opciones.topP !== undefined) cuerpo.top_p = opciones.topP;
  if (opciones.stream) cuerpo.stream = true;
  if (opciones.tools?.length) cuerpo.tools = opciones.tools;
  // OpenRouter acepta `reasoning.effort`; los modelos con razonamiento
  // activado por defecto (p. ej. DeepSeek V4.1 Flash, effort `high`) pueden
  // agotar `max_tokens` razonando y devolver contenido vacío.
  if (cfg.proveedor === "openrouter" && opciones.reasoningEffort !== undefined) {
    cuerpo.reasoning = { effort: opciones.reasoningEffort };
  }
  return cuerpo;
}

function urlChat(cfg: ConfigProveedorResuelta): string {
  return cfg.proveedor === "anthropic"
    ? `${cfg.baseUrl}/messages`
    : `${cfg.baseUrl}/chat/completions`;
}

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

function detalleErrorProveedorSeguro(texto: string, maxChars = 300): string {
  const resultado = sanitizarTextoParaIA(texto, { maxChars });
  return resultado.ok ? resultado.texto : "[detalle omitido]";
}

function textoDeContenidoCompatible(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((parte) => {
        if (typeof parte === "string") return parte;
        const p = parte as { text?: unknown };
        return typeof p?.text === "string" ? p.text : "";
      })
      .join("");
  }
  return "";
}

/**
 * Una llamada de chat NO streaming con reintento breve ante 429/5xx.
 * Nunca lanza: devuelve el motivo del fallo (sin la clave, nunca).
 */
export async function llamadaChatIA(
  cfg: ConfigProveedorResuelta,
  mensajes: MensajeIA[],
  opciones: OpcionesChat = {},
): Promise<ResultadoChatIA> {
  if (!cfg.apiKey) return { ok: false, motivo: mensajeSinApiKey(cfg.proveedor) };

  const cuerpo = construirCuerpoChat(cfg, mensajes, opciones);
  const timeoutMs = opciones.timeoutMs ?? 60_000;

  for (let intento = 1; intento <= 2; intento++) {
    try {
      const controlador = new AbortController();
      const temporizador = setTimeout(() => controlador.abort(), timeoutMs);
      const respuesta = await fetch(urlChat(cfg), {
        method: "POST",
        signal: controlador.signal,
        headers: cabecerasProveedor(cfg),
        body: JSON.stringify(cuerpo),
      });
      clearTimeout(temporizador);

      if (!respuesta.ok) {
        const detalle = detalleErrorProveedorSeguro(await respuesta.text());
        const reintentable = [429, 500, 502, 503, 504].includes(respuesta.status);
        if (reintentable && intento < 2) {
          await dormir(respuesta.status === 429 ? 3000 : 1000);
          continue;
        }
        return { ok: false, motivo: `HTTP ${respuesta.status}: ${detalle}`, status: respuesta.status };
      }

      const datos = (await respuesta.json()) as Record<string, any>;

      if (cfg.proveedor === "anthropic") {
        if (datos.stop_reason === "refusal") {
          return {
            ok: false,
            motivo: "El modelo de Anthropic declinó la solicitud (stop_reason: refusal).",
          };
        }
        const bloques = Array.isArray(datos.content) ? datos.content : [];
        const contenido = bloques
          .filter((b: any) => b?.type === "text" && typeof b.text === "string")
          .map((b: any) => b.text)
          .join("");
        if (!contenido.trim()) {
          return { ok: false, motivo: "Respuesta vacía del proveedor" };
        }
        const herramientaPedidas = bloques
          .filter((b: any) => b?.type === "tool_use")
          .map((b: any) => ({
            id: String(b.id ?? ""),
            nombre: String(b.name ?? ""),
            argumentos: b.input ?? {},
            argumentosTexto: JSON.stringify(b.input ?? {}),
          }));
        return {
          ok: true,
          contenido,
          herramientaPedidas,
          uso: {
            promptTokens: datos.usage?.input_tokens ?? null,
            completionTokens: datos.usage?.output_tokens ?? null,
            totalTokens:
              datos.usage?.input_tokens != null || datos.usage?.output_tokens != null
                ? (datos.usage.input_tokens ?? 0) + (datos.usage.output_tokens ?? 0)
                : null,
          },
          razonFin: typeof datos.stop_reason === "string" ? datos.stop_reason : null,
        };
      }

      const mensaje = datos.choices?.[0]?.message;
      if (!mensaje || typeof mensaje !== "object") {
        return { ok: false, motivo: "Respuesta del proveedor sin message válido." };
      }
      const contenido = textoDeContenidoCompatible(mensaje.content);
      if (!contenido.trim()) {
        return { ok: false, motivo: "Respuesta vacía del proveedor" };
      }
      const herramientaPedidas = (Array.isArray(mensaje.tool_calls) ? mensaje.tool_calls : []).map(
        (tc: any) => ({
          id: String(tc?.id ?? ""),
          nombre: String(tc?.function?.name ?? ""),
          argumentos: parsearArgumentos(String(tc?.function?.arguments ?? "{}")),
          argumentosTexto: String(tc?.function?.arguments ?? "{}"),
        }),
      );
      return {
        ok: true,
        contenido,
        herramientaPedidas,
        uso: {
          promptTokens: datos.usage?.prompt_tokens ?? null,
          completionTokens: datos.usage?.completion_tokens ?? null,
          totalTokens: datos.usage?.total_tokens ?? null,
        },
        razonFin: datos.choices?.[0]?.finish_reason ?? null,
      };
    } catch (error) {
      const fallo = detalleErrorProveedorSeguro(
        error instanceof Error ? error.message : String(error),
      );
      if (intento < 2) {
        await dormir(1000);
        continue;
      }
      return { ok: false, motivo: `Error de red/proveedor: ${fallo}` };
    }
  }
  return { ok: false, motivo: "Sin respuesta útil del proveedor tras reintentos." };
}

/* ─────────────────────── Streaming (asistente) ─────────────────────── */

/**
 * Traduce el stream SSE de Anthropic a chunks SSE estilo OpenAI
 * (`data: {choices:[{delta:{content}}]}` + `[DONE]`), que es el formato
 * que el cliente del asistente ya consume de OpenAI/OpenRouter.
 */
function transformarStreamAnthropic(upstream: Response, modelo: string): Response {
  const reader = upstream.body?.getReader();
  if (!reader) throw new Error("El proveedor no devolvió un stream legible");

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let id = "chatcmpl-anthropic";
  const emitir = (controller: ReadableStreamDefaultController, delta: Record<string, unknown>, finishReason: string | null = null) => {
    const chunk = {
      id,
      object: "chat.completion.chunk",
      model: modelo,
      choices: [{ index: 0, delta, finish_reason: finishReason }],
    };
    controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
  };

  const stream = new ReadableStream({
    async start(controller) {
      let buffer = "";
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let corte: number;
          while ((corte = buffer.indexOf("\n")) >= 0) {
            const linea = buffer.slice(0, corte).trim();
            buffer = buffer.slice(corte + 1);
            if (!linea.startsWith("data:")) continue;
            const jsonTxt = linea.slice(5).trim();
            if (!jsonTxt || jsonTxt === "[DONE]") continue;
            let datos: any;
            try {
              datos = JSON.parse(jsonTxt);
            } catch (_error) {
              continue;
            }
            if (datos.type === "message_start" && datos.message?.id) {
              id = String(datos.message.id);
            } else if (datos.type === "content_block_delta") {
              const delta = datos.delta;
              if (delta?.type === "text_delta" && typeof delta.text === "string" && delta.text) {
                emitir(controller, { content: delta.text });
              }
              // thinking_delta: la cadena de razonamiento no se expone.
            } else if (datos.type === "message_stop") {
              emitir(controller, {}, "stop");
              controller.enqueue(encoder.encode("data: [DONE]\n\n"));
            }
          }
        }
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });

  return new Response(stream, { headers: { "Content-Type": "text/event-stream" } });
}

/**
 * Llamada de chat CON streaming. Para OpenAI/OpenRouter devuelve tal cual
 * la respuesta del proveedor; para Anthropic devuelve el stream traducido.
 * Un solo intento: los reintentos/fallbacks los orquesta el llamador.
 */
export async function llamadaChatIAStreaming(
  cfg: ConfigProveedorResuelta,
  mensajes: MensajeIA[],
  opciones: OpcionesChat = {},
): Promise<Response> {
  if (!cfg.apiKey) {
    return new Response(JSON.stringify({ error: mensajeSinApiKey(cfg.proveedor) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
  const cuerpo = construirCuerpoChat(cfg, mensajes, { ...opciones, stream: true });
  const respuesta = await fetch(urlChat(cfg), {
    method: "POST",
    headers: cabecerasProveedor(cfg),
    body: JSON.stringify(cuerpo),
  });
  if (!respuesta.ok || !respuesta.body) return respuesta;
  return cfg.proveedor === "anthropic"
    ? transformarStreamAnthropic(respuesta, cfg.modelo)
    : respuesta;
}

/* ─────────────────────── Embeddings y prueba ─────────────────────── */

/**
 * Un embedding contra el proveedor resuelto. Lanza con el detalle HTTP si
 * falla (sin la clave): quien llama decide reintentos/fallbacks.
 */
export async function generarEmbeddingIA(
  cfg: ConfigEmbeddingResuelta,
  entrada: string,
  timeoutMs = 20_000,
): Promise<number[]> {
  if (!cfg.apiKey) throw new Error(mensajeSinApiKey(cfg.proveedor));
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), timeoutMs);
  try {
    const respuesta = await fetch(`${cfg.baseUrl}/embeddings`, {
      method: "POST",
      signal: controlador.signal,
      headers: cabecerasProveedor(cfg),
      body: JSON.stringify({ model: cfg.modelo, input: entrada }),
    });
    if (!respuesta.ok) {
      const detalle = detalleErrorProveedorSeguro(await respuesta.text());
      throw new Error(`HTTP ${respuesta.status}: ${detalle}`);
    }
    const datos = (await respuesta.json()) as Record<string, any>;
    const embedding = datos.data?.[0]?.embedding;
    if (!Array.isArray(embedding)) throw new Error("Respuesta del proveedor sin embedding.");
    return embedding as number[];
  } finally {
    clearTimeout(temporizador);
  }
}

/** Prueba barata de conexión/modelo para el botón "Probar" de la UI. */
export async function probarConexionIA(
  cfg: ConfigProveedorResuelta,
): Promise<
  { ok: true; muestra: string; uso: UsoTokens } | { ok: false; motivo: string; status?: number }
> {
  const resultado = await llamadaChatIA(
    cfg,
    [{ role: "user", content: "Responde solo: OK" }],
    { maxTokens: 64, temperature: 0, timeoutMs: 30_000 },
  );
  if (!resultado.ok) return resultado;
  return { ok: true, muestra: resultado.contenido.trim().slice(0, 80), uso: resultado.uso };
}
