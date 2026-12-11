import { describe, expect, it } from "vite-plus/test";
import {
  construirMapaHabilitados,
  esRutaHabilitada,
  estaHabilitado,
  obtenerModuloPorRuta,
  pestanasEstadisticasHabilitadas,
} from "./modules";

describe("catálogo de módulos", () => {
  it("asigna cada ruta a su módulo por el prefijo más largo", () => {
    expect(obtenerModuloPorRuta("/activos/123")?.clave).toBe("inventario");
    expect(obtenerModuloPorRuta("/inventory/transfers/nuevo")?.clave).toBe("inventario");
    expect(obtenerModuloPorRuta("/gestion/trivias/nueva")?.clave).toBe("trivias");
    expect(obtenerModuloPorRuta("/gestion/acuerdos/dashboard")?.clave).toBe("acuerdos");
    expect(obtenerModuloPorRuta("/gestion/minutas/9/editar")?.clave).toBe("minutas");
    expect(obtenerModuloPorRuta("/servicios/suscripciones/9")?.clave).toBe("servicios");
    expect(obtenerModuloPorRuta("/ai-playground")?.clave).toBe("herramientas-owner");
    expect(obtenerModuloPorRuta("/monitoreo")?.clave).toBe("herramientas-owner");
  });

  it("mapea la raíz al módulo principal y deja /perfil sin módulo", () => {
    expect(obtenerModuloPorRuta("/")?.clave).toBe("principal");
    expect(obtenerModuloPorRuta("/perfil")).toBeNull();
  });

  it("los módulos núcleo nunca se deshabilitan, ni con fila en false", () => {
    const mapa = construirMapaHabilitados([
      { module_key: "configuracion", habilitado: false },
      { module_key: "principal", habilitado: false },
    ]);
    expect(estaHabilitado("configuracion", mapa)).toBe(true);
    expect(estaHabilitado("principal", mapa)).toBe(true);
    expect(esRutaHabilitada("/configuracion", mapa)).toBe(true);
    expect(esRutaHabilitada("/", mapa)).toBe(true);
  });

  it("respeta una fila deshabilitada y bloquea su ruta", () => {
    const mapa = construirMapaHabilitados([{ module_key: "toner", habilitado: false }]);
    expect(estaHabilitado("toner", mapa)).toBe(false);
    expect(esRutaHabilitada("/toners", mapa)).toBe(false);
    expect(esRutaHabilitada("/consulta-toners", mapa)).toBe(false);
    expect(esRutaHabilitada("/activos", mapa)).toBe(true);
  });

  it("ante la duda (sin mapa o fila ausente) todo está habilitado", () => {
    expect(estaHabilitado("boveda", null)).toBe(true);
    expect(estaHabilitado("boveda", construirMapaHabilitados([]))).toBe(true);
    expect(esRutaHabilitada("/boveda", null)).toBe(true);
    expect(esRutaHabilitada("/perfil", construirMapaHabilitados([]))).toBe(true);
  });

  it("las pestañas de estadísticas siguen a los módulos habilitados", () => {
    const sinCompras = pestanasEstadisticasHabilitadas(
      construirMapaHabilitados([{ module_key: "compras", habilitado: false }]),
    );
    expect(sinCompras.map((pestana) => pestana.valor)).not.toContain("compras");
    expect(sinCompras.map((pestana) => pestana.valor)).toContain("inventario");

    const sinInventario = pestanasEstadisticasHabilitadas(
      construirMapaHabilitados([{ module_key: "inventario", habilitado: false }]),
    );
    expect(sinInventario.map((pestana) => pestana.valor)).not.toContain("inventario");
    expect(sinInventario.map((pestana) => pestana.valor)).not.toContain("transferencias");

    expect(pestanasEstadisticasHabilitadas(null)).toHaveLength(7);
    expect(pestanasEstadisticasHabilitadas(construirMapaHabilitados([]))).toHaveLength(7);
  });

  it("ignora claves desconocidas en las filas", () => {
    const mapa = construirMapaHabilitados([{ module_key: "no-existe", habilitado: false }]);
    expect(Object.keys(mapa)).not.toContain("no-existe");
    expect(mapa.inventario).toBe(true);
  });
});
