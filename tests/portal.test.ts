/**
 * Tests unitarios de la lógica pura del Portal de Soporte:
 *  - Esquema zod del formulario guiado de solicitudes.
 *  - Borrador de ticket derivado de la conversación del asistente.
 */
import { describe, it, expect, vi } from "vite-plus/test";
import { portalTicketSchema } from "@/schemas/portalSchemas";
import type { PortalChatMessage } from "@/types/portal";

// portalChatService importa el cliente de Supabase — mockearlo para no
// inicializar Supabase en el entorno de pruebas.
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: {}, functions: {} },
}));

import { portalChatService } from "@/services/portalChatService";

function msg(role: "user" | "assistant", contenido: string): PortalChatMessage {
  return {
    id: `m-${Math.random().toString(36).slice(2, 8)}`,
    session_id: "s-1",
    role,
    contenido,
    fuentes: null,
    modelo: null,
    tokens_utilizados: null,
    confianza: null,
    created_at: new Date().toISOString(),
  };
}

describe("portalTicketSchema (formulario guiado)", () => {
  const base = {
    asunto: "La impresora no imprime",
    descripcion: "Desde ayer marca 'sin conexión' aunque está encendida.",
    categoria_id: "",
    sistema_equipo: "",
    activo_id: "",
    impact: "",
    error_mensaje: "",
    acciones: "",
  } as const;

  it("acepta un formulario válido sin categoria ni impacto", () => {
    const r = portalTicketSchema.safeParse(base);
    expect(r.success).toBe(true);
  });

  it("rechaza asunto demasiado corto", () => {
    const r = portalTicketSchema.safeParse({ ...base, asunto: "imp" });
    expect(r.success).toBe(false);
  });

  it("rechaza descripción demasiado corta", () => {
    const r = portalTicketSchema.safeParse({ ...base, descripcion: "corta" });
    expect(r.success).toBe(false);
  });

  it("rechaza impacto fuera del catálogo", () => {
    // @ts-expect-error valor inválido a propósito
    const r = portalTicketSchema.safeParse({ ...base, impact: "extremo" });
    expect(r.success).toBe(false);
  });

  it("acecta categoria_id con uuid válido o vacío", () => {
    expect(portalTicketSchema.safeParse({ ...base, categoria_id: "" }).success).toBe(true);
    expect(
      portalTicketSchema.safeParse({
        ...base,
        categoria_id: "123e4567-e89b-12d3-a456-426614174000",
      }).success,
    ).toBe(true);
    expect(portalTicketSchema.safeParse({ ...base, categoria_id: "no-es-uuid" }).success).toBe(
      false,
    );
  });
});

describe("portalChatService.buildTicketDraft", () => {
  it("usa la última pregunta como descripción y la primera como asunto", () => {
    const draft = portalChatService.buildTicketDraft("s-1", [
      msg("user", "No puedo entrar a mi correo desde esta mañana"),
      msg("assistant", "¿Aparece algún mensaje de error?"),
      msg("user", "Dice que la contraseña es incorrecta, pero es la de siempre"),
      msg("assistant", "Prueba con el bloqueo de mayúsculas y restablecer en intranet."),
    ]);

    expect(draft.asunto).toContain("No puedo entrar a mi correo");
    expect(draft.asunto.length).toBeLessThanOrEqual(80);
    expect(draft.descripcion).toContain(
      "Dice que la contraseña es incorrecta, pero es la de siempre",
    );
    expect(draft.descripcion).toContain("Contexto del asistente");
  });

  it("trunca el asunto a 80 caracteres", () => {
    const largo = "a".repeat(120);
    const draft = portalChatService.buildTicketDraft("s-1", [msg("user", largo)]);
    expect(draft.asunto.startsWith("...")).toBe(false);
    expect(draft.asunto.length).toBeLessThanOrEqual(80);
  });

  it("mantiene 77 puntos + '...' cuando el asunto se trunca", () => {
    const largo = "b".repeat(100);
    const draft = portalChatService.buildTicketDraft("s-1", [msg("user", largo)]);
    expect(draft.asunto.endsWith("...")).toBe(true);
  });

  it("no considera respuestas del asistente al construir el borrador", () => {
    const draft = portalChatService.buildTicketDraft("s-1", [
      msg("assistant", "texto del asistente que no debe aparecer"),
    ]);
    expect(draft.descripcion).toContain("(sin descripción)");
    expect(draft.descripcion).not.toContain("que no debe aparecer");
  });
});
