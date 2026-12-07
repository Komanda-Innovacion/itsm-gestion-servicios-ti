import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { validarLogotipo } from "./logoValidation";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("validación de logotipos de la plataforma", () => {
  it("rechaza SVG y formatos que no se permiten cargar", async () => {
    const archivo = new File(["<svg />"], "marca.svg", { type: "image/svg+xml" });

    await expect(validarLogotipo(archivo)).rejects.toThrow("No se admiten archivos SVG");
  });

  it("limita el peso del logotipo a 2 MB", async () => {
    const archivo = new File([new Uint8Array(2 * 1024 * 1024 + 1)], "marca.png", {
      type: "image/png",
    });

    await expect(validarLogotipo(archivo)).rejects.toThrow("2 MB o menos");
  });

  it("rechaza imágenes que exceden las dimensiones permitidas", async () => {
    class ImagenDePrueba {
      naturalWidth = 1601;
      naturalHeight = 400;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_valor: string) {
        this.onload?.();
      }
    }
    vi.stubGlobal("Image", ImagenDePrueba);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:logotipo-prueba");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const archivo = new File(["imagen"], "marca.png", { type: "image/png" });

    await expect(validarLogotipo(archivo)).rejects.toThrow("1600 × 600 px");
  });
});
