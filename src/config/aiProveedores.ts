/**
 * Catálogo de proveedores de IA para la UI de configuración.
 *
 * Es la contraparte en el navegador de `supabase/functions/_shared/ai-proveedores.ts`:
 * los IDs de proveedor y los modelos por defecto deben coincidir. Los
 * modelos listados son sugerencias (datalist): el admin puede escribir
 * cualquier otro identificador que el proveedor acepte.
 */

export type ProveedorIA = "openai" | "anthropic" | "openrouter";
export type ProveedorEmbedding = "openai" | "openrouter";

export interface ModeloSugerido {
  id: string;
  etiqueta: string;
}

export interface ProveedorCatalogo {
  id: ProveedorIA;
  nombre: string;
  /** Modelo que se siembra si el admin no ha guardado ninguno. */
  modeloDefault: string;
  modelos: ModeloSugerido[];
  /** Prefijo típico de la API key (solo ayuda visual, no validación). */
  prefijoApiKey: string;
  urlApiKeys: string;
  ayudaApiKey: string;
}

export const PROVEEDORES_IA: ProveedorCatalogo[] = [
  {
    id: "openai",
    nombre: "OpenAI",
    modeloDefault: "gpt-4o-mini",
    modelos: [
      { id: "gpt-4o-mini", etiqueta: "GPT-4o mini — rápido y económico" },
      { id: "gpt-4o", etiqueta: "GPT-4o — equilibrado" },
      { id: "gpt-4.1-mini", etiqueta: "GPT-4.1 mini" },
      { id: "gpt-4.1", etiqueta: "GPT-4.1 — avanzado" },
    ],
    prefijoApiKey: "sk-…",
    urlApiKeys: "https://platform.openai.com/api-keys",
    ayudaApiKey: "Crea la clave en platform.openai.com → API keys.",
  },
  {
    id: "anthropic",
    nombre: "Anthropic (Claude)",
    modeloDefault: "claude-sonnet-4-6",
    modelos: [
      { id: "claude-sonnet-4-6", etiqueta: "Claude Sonnet 4.6 — equilibrado" },
      { id: "claude-opus-4-8", etiqueta: "Claude Opus 4.8 — el más capaz" },
      { id: "claude-opus-5-5", etiqueta: "Claude Opus 5.5" },
      { id: "claude-sonnet-5-5", etiqueta: "Claude Sonnet 5.5" },
      { id: "claude-haiku-4-5", etiqueta: "Claude Haiku 4.5 — rápido y económico" },
    ],
    prefijoApiKey: "sk-ant-…",
    urlApiKeys: "https://console.anthropic.com/settings/keys",
    ayudaApiKey: "Crea la clave en console.anthropic.com → Settings → API Keys.",
  },
  {
    id: "openrouter",
    nombre: "OpenRouter",
    modeloDefault: "tencent/hy3:free",
    modelos: [
      { id: "tencent/hy3:free", etiqueta: "Tencent HY3 (gratuito)" },
      { id: "nvidia/nemotron-3.5-super-vl:free", etiqueta: "NVIDIA Nemotron 3.5 Super VL (gratuito)" },
      { id: "openai/gpt-4o-mini", etiqueta: "OpenAI GPT-4o mini vía OpenRouter" },
      { id: "anthropic/claude-sonnet-4-6", etiqueta: "Claude Sonnet 4.6 vía OpenRouter" },
    ],
    prefijoApiKey: "sk-or-…",
    urlApiKeys: "https://openrouter.ai/settings/keys",
    ayudaApiKey: "Crea la clave en openrouter.ai → Settings → Keys.",
  },
];

export const PROVEEDOR_POR_ID: Record<ProveedorIA, ProveedorCatalogo> = Object.fromEntries(
  PROVEEDORES_IA.map((p) => [p.id, p]),
) as Record<ProveedorIA, ProveedorCatalogo>;

/** Proveedores válidos para embeddings (Anthropic no ofrece embeddings). */
export const PROVEEDORES_EMBEDDING: Array<{ id: ProveedorEmbedding; nombre: string }> = [
  { id: "openai", nombre: "OpenAI (directo)" },
  { id: "openrouter", nombre: "OpenRouter" },
];

export const MODELOS_EMBEDDING_SUGERIDOS: ModeloSugerido[] = [
  { id: "openai/text-embedding-3-small", etiqueta: "text-embedding-3-small (OpenRouter)" },
  { id: "text-embedding-3-small", etiqueta: "text-embedding-3-small (OpenAI directo)" },
  { id: "openai/text-embedding-3-large", etiqueta: "text-embedding-3-large (OpenRouter)" },
  { id: "openai/text-embedding-ada-002", etiqueta: "text-embedding-ada-002 (respaldo)" },
];

export function esProveedorIA(valor: unknown): valor is ProveedorIA {
  return valor === "openai" || valor === "anthropic" || valor === "openrouter";
}
