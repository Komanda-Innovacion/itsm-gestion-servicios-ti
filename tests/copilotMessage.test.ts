import { describe, expect, it } from "vite-plus/test";
import { parsearRespuestaCopiloto } from "@/components/intelligence-dashboard/copilotMessage";

describe("parseo de respuestas del copiloto", () => {
  it("separa diagnóstico, inferencia y limitación", () => {
    const partes = parsearRespuestaCopiloto(
      [
        "**HECHO:** Carlos Cruz acumula dos mensajes negativos en TCK-000031.",
        "",
        "- Primera interacción con frustración alta.",
        "- Sin confirmación de solución.",
        "",
        "**INFERENCIA:** El caso requiere seguimiento humano hoy.",
        "",
        "- Llamar al cliente y confirmar fecha de resolución.",
        "",
        "**Limitación:** La cobertura es parcial (59.1%) y no permite generalizar.",
      ].join("\n"),
    );

    expect(partes.diagnostico).toContain("**HECHO:**");
    expect(partes.diagnostico).not.toContain("INFERENCIA");
    expect(partes.diagnostico).not.toContain("Limitación");
    expect(partes.inferencia).toEqual({
      etiqueta: "Inferencia",
      contenido: "El caso requiere seguimiento humano hoy.\n\n- Llamar al cliente y confirmar fecha de resolución.",
    });
    expect(partes.limitaciones).toHaveLength(1);
    expect(partes.limitaciones[0]).toBe(
      "La cobertura es parcial (59.1%) y no permite generalizar.",
    );
  });

  it("reconoce recomendaciones como encabezado Markdown", () => {
    const partes = parsearRespuestaCopiloto(
      [
        "**HECHO:** Hubo tres tickets con sentimiento negativo.",
        "",
        "### Recomendaciones",
        "",
        "1. Revisar TCK-000031.",
        "2. Confirmar próximos pasos.",
      ].join("\n"),
    );

    expect(partes.diagnostico).toBe("**HECHO:** Hubo tres tickets con sentimiento negativo.");
    expect(partes.inferencia?.etiqueta).toBe("Recomendación");
    expect(partes.inferencia?.contenido).toContain("1. Revisar TCK-000031.");
    expect(partes.limitaciones).toEqual([]);
  });

  it("extrae limitaciones en lista y notas metodológicas", () => {
    const partes = parsearRespuestaCopiloto(
      [
        "La muestra es de 13 interacciones.",
        "",
        "**Limitaciones:**",
        "- Cobertura parcial.",
        "- Muestra pequeña.",
      ].join("\n"),
    );

    expect(partes.diagnostico).toBe("La muestra es de 13 interacciones.");
    expect(partes.limitaciones[0]).toContain("• Cobertura parcial.");
    expect(partes.limitaciones[0]).toContain("• Muestra pequeña.");

    const nota = parsearRespuestaCopiloto(
      "Dato principal.\n\nNota metodológica: solo incluye interacciones capturadas.",
    );
    expect(nota.diagnostico).toBe("Dato principal.");
    expect(nota.limitaciones[0]).toBe("solo incluye interacciones capturadas.");
  });

  it("conserva el texto completo cuando no hay secciones especiales", () => {
    const partes = parsearRespuestaCopiloto("**Dato:** sin incidencias en el periodo.");
    expect(partes.diagnostico).toBe("**Dato:** sin incidencias en el periodo.");
    expect(partes.inferencia).toBeNull();
    expect(partes.limitaciones).toEqual([]);
  });
});
