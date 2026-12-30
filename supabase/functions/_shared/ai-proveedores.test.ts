import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  construirCuerpoChat,
  convertirMensajesParaAnthropic,
  llamadaChatIA,
  resolverEmbedding,
  resolverProveedorIA,
  type ConfigProveedorResuelta,
} from "./ai-proveedores";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolverProveedorIA", () => {
  it("sin claves ia_* cae a OpenRouter y al modelo legacy", () => {
    const cfg = resolverProveedorIA({ modelo_openrouter: "vendor/modelo-x" }, "asistente");
    expect(cfg.proveedor).toBe("openrouter");
    expect(cfg.modelo).toBe("vendor/modelo-x");
    expect(cfg.baseUrl).toBe("https://openrouter.ai/api/v1");
  });

  it("usa el proveedor y modelo configurados", () => {
    const cfg = resolverProveedorIA(
      {
        ia_proveedor_activo: "anthropic",
        ia_modelo_anthropic: "claude-sonnet-4-6",
        ia_api_key_anthropic: "sk-ant-test",
      },
      "asistente",
    );
    expect(cfg.proveedor).toBe("anthropic");
    expect(cfg.modelo).toBe("claude-sonnet-4-6");
    expect(cfg.apiKey).toBe("sk-ant-test");
    expect(cfg.origenApiKey).toBe("configuracion");
  });

  it("el ámbito playground es independiente y respeta su legacy", () => {
    const cfg = resolverProveedorIA(
      {
        ia_proveedor_activo: "openai",
        ia_playground_proveedor: "openrouter",
        playground_modelo_openrouter: "nvidia/nemotron-3.5-super-vl:free",
      },
      "playground",
    );
    expect(cfg.proveedor).toBe("openrouter");
    expect(cfg.modelo).toBe("nvidia/nemotron-3.5-super-vl:free");
  });

  it("ignora un proveedor inválido y una base URL no HTTPS", () => {
    const cfg = resolverProveedorIA(
      { ia_proveedor_activo: "inválido", ia_base_url_openrouter: "http://sitio.example/v1" },
      "asistente",
    );
    expect(cfg.proveedor).toBe("openrouter");
    expect(cfg.baseUrl).toBe("https://openrouter.ai/api/v1");
  });
});

describe("resolverEmbedding", () => {
  it("normaliza el prefijo openai/ según el proveedor", () => {
    expect(
      resolverEmbedding({ ia_embedding_proveedor: "openai", modelo_embeddings: "openai/text-embedding-3-small" })
        .modelo,
    ).toBe("text-embedding-3-small");
    expect(resolverEmbedding({ modelo_embeddings: "text-embedding-3-small" }).modelo).toBe(
      "openai/text-embedding-3-small",
    );
  });

  it("Anthropic nunca es proveedor de embeddings", () => {
    expect(resolverEmbedding({ ia_embedding_proveedor: "anthropic" }).proveedor).toBe("openrouter");
  });
});

describe("convertirMensajesParaAnthropic", () => {
  it("separa el system y agrupa tool_result consecutivos", () => {
    const { system, mensajes } = convertirMensajesParaAnthropic([
      { role: "system", content: "Sé breve" },
      { role: "user", content: "¿Cuántos tickets?" },
      {
        role: "assistant",
        content: null,
        tool_calls: [
          { id: "call_1", type: "function", function: { name: "get_ticket_summary", arguments: "{\"dias\":30}" } },
        ],
      },
      { role: "tool", tool_call_id: "call_1", content: "{\"total\":7}" },
      { role: "tool", tool_call_id: "call_2", content: "{\"total\":3}" },
    ]);

    expect(system).toBe("Sé breve");
    expect(mensajes).toHaveLength(3);
    const uso = mensajes[1].content as Array<Record<string, unknown>>;
    expect(uso[0]).toMatchObject({ type: "tool_use", id: "call_1", name: "get_ticket_summary" });
    expect(uso[0].input).toEqual({ dias: 30 });
    const resultados = mensajes[2].content as Array<Record<string, unknown>>;
    expect(resultados).toHaveLength(2);
    expect(resultados[0]).toMatchObject({ type: "tool_result", tool_use_id: "call_1" });
  });
});

describe("llamadaChatIA", () => {
  const cfgAnthropic: ConfigProveedorResuelta = {
    proveedor: "anthropic",
    modelo: "claude-sonnet-4-6",
    apiKey: "sk-ant-test",
    baseUrl: "https://api.anthropic.com/v1",
    origenApiKey: "configuracion",
  };

  it("envía a Anthropic con x-api-key, system aparte y tools traducidas", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          content: [{ type: "text", text: "Hola" }],
          stop_reason: "end_turn",
          usage: { input_tokens: 11, output_tokens: 5 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const resultado = await llamadaChatIA(
      cfgAnthropic,
      [
        { role: "system", content: "Eres útil" },
        { role: "user", content: "Hola" },
      ],
      {
        maxTokens: 128,
        temperature: 0.2,
        tools: [
          {
            type: "function",
            function: {
              name: "get_ticket_summary",
              description: "Resumen",
              parameters: { type: "object", properties: { dias: { type: "integer" } } },
            },
          },
        ],
      },
    );

    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.contenido).toBe("Hola");
      expect(resultado.uso.totalTokens).toBe(16);
    }
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    const cabeceras = init.headers as Record<string, string>;
    expect(cabeceras["x-api-key"]).toBe("sk-ant-test");
    const cuerpo = JSON.parse(String(init.body));
    expect(cuerpo.system).toBe("Eres útil");
    expect(cuerpo.messages).toEqual([{ role: "user", content: "Hola" }]);
    expect(cuerpo.tools[0]).toMatchObject({ name: "get_ticket_summary", input_schema: { type: "object" } });
    expect(cuerpo.top_p).toBeUndefined();
  });

  it("sin API key no llama al proveedor y explica dónde configurarla", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const resultado = await llamadaChatIA(
      { ...cfgAnthropic, apiKey: "", origenApiKey: "sin_clave" },
      [{ role: "user", content: "Hola" }],
    );
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.motivo).toContain("Configuración → Proveedores IA");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("detecta respuesta vacía en OpenAI-compatible y Anthropic", async () => {
    const cfgOpenAI: ConfigProveedorResuelta = {
      proveedor: "openai",
      modelo: "gpt-4o-mini",
      apiKey: "sk-test",
      baseUrl: "https://api.openai.com/v1",
      origenApiKey: "configuracion",
    };
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("/messages")) {
        return new Response(
          JSON.stringify({
            content: [{ type: "text", text: "   " }],
            stop_reason: "end_turn",
            usage: { input_tokens: 1, output_tokens: 0 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: "" }, finish_reason: "stop" }],
          usage: { prompt_tokens: 1, completion_tokens: 0, total_tokens: 1 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const abierto = await llamadaChatIA(cfgOpenAI, [{ role: "user", content: "Hola" }]);
    expect(abierto.ok).toBe(false);
    if (!abierto.ok) expect(abierto.motivo).toContain("Respuesta vacía del proveedor");

    const anthropic = await llamadaChatIA(cfgAnthropic, [{ role: "user", content: "Hola" }]);
    expect(anthropic.ok).toBe(false);
    if (!anthropic.ok) expect(anthropic.motivo).toContain("Respuesta vacía del proveedor");
  });

  it("el cuerpo OpenAI-compatible conserva messages y tools", () => {
    const cfg: ConfigProveedorResuelta = {
      proveedor: "openai",
      modelo: "gpt-4o-mini",
      apiKey: "sk-test",
      baseUrl: "https://api.openai.com/v1",
      origenApiKey: "entorno",
    };
    const cuerpo = construirCuerpoChat(
      cfg,
      [{ role: "user", content: "Hola" }],
      { temperature: 0.3, topP: 0.9, maxTokens: 100 },
    );
    expect(cuerpo).toMatchObject({
      model: "gpt-4o-mini",
      temperature: 0.3,
      top_p: 0.9,
      max_tokens: 100,
    });
  });
});
