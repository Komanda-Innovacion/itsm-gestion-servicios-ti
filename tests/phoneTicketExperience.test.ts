import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { construirCuerpoChat, type ConfigProveedorResuelta } from "../supabase/functions/_shared/ai-proveedores.ts";

const RAIZ = process.cwd();
const MIGRACION = readFileSync(
  join(RAIZ, "supabase/migrations/20261231030000_phone_ticket_experience_capture.sql"),
  "utf-8",
);
const PROCESADOR = readFileSync(
  join(RAIZ, "supabase/functions/process-customer-interaction/index.ts"),
  "utf-8",
);

describe("Captura de experiencia en tickets creados por Registrar llamada", () => {
  it("create_phone_ticket declara la descripción como comunicación del cliente por canal phone", () => {
    expect(MIGRACION).toContain("interaction_channel,");
    expect(MIGRACION).toContain("interaction_role,");
    expect(MIGRACION).toMatch(/'phone',\s*'customer',\s*v_user_id,/);
  });

  it("clasificar_descripcion_ticket honra la declaración explícita también para channel phone", () => {
    expect(MIGRACION).toContain(
      "IF p_ticket.channel::text IN ('manual', 'phone') THEN",
    );
    // Sin declaración explícita no se infiere voz del cliente.
    expect(MIGRACION).toContain("RETURN 'unknown';");
    expect(MIGRACION).not.toMatch(
      /p_ticket\.channel::text = 'phone'[\s\S]{0,120}RETURN 'customer';/,
    );
  });

  it("repara los tickets telefónicos existentes sin declaración y eleva el presupuesto de tokens", () => {
    expect(MIGRACION).toMatch(
      /UPDATE public\.tickets\s+SET interaction_channel = 'phone',\s+interaction_role = 'customer'\s+WHERE channel = 'phone'\s+AND interaction_channel IS NULL\s+AND interaction_role IS NULL;/,
    );
    expect(MIGRACION).toContain("SET valor = '2048'");
    expect(MIGRACION).toContain("WHERE clave = 'ia_experiencia_max_tokens'");
  });

  it("el procesador desactiva el razonamiento extendido para el análisis estructurado", () => {
    expect(PROCESADOR).toContain('reasoningEffort: "none"');
  });

  it("construirCuerpoChat envía reasoning.effort none solo en OpenRouter", () => {
    const base: ConfigProveedorResuelta = {
      proveedor: "openrouter",
      modelo: "deepseek/deepseek-v4.1-flash-1214",
      apiKey: "clave-prueba",
      baseUrl: "https://openrouter.invalid/v1",
      origenApiKey: "configuracion",
    };
    const mensajes = [{ role: "user" as const, content: "Responde JSON" }];

    const cuerpoOr = construirCuerpoChat(base, mensajes, {
      maxTokens: 2048,
      reasoningEffort: "none",
    });
    expect(cuerpoOr.reasoning).toEqual({ effort: "none" });

    const cuerpoOpenAI = construirCuerpoChat(
      { ...base, proveedor: "openai" },
      mensajes,
      { maxTokens: 2048, reasoningEffort: "none" },
    );
    expect(cuerpoOpenAI.reasoning).toBeUndefined();

    const cuerpoSinOpcion = construirCuerpoChat(base, mensajes, { maxTokens: 2048 });
    expect(cuerpoSinOpcion.reasoning).toBeUndefined();
  });
});
