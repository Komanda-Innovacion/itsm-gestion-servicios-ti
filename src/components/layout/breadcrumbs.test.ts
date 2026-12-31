import { describe, expect, it } from "vite-plus/test";
import { obtenerMigasRuta, obtenerUbicacionRuta } from "./breadcrumbs";

describe("obtenerUbicacionRuta", () => {
  it("resuelve una sección general con título dinámico", () => {
    const ubicacion = obtenerUbicacionRuta("/helpdesk/news");

    expect(ubicacion.migas).toEqual([
      { etiqueta: "Help Desk", to: "/helpdesk/tickets" },
      { etiqueta: "Noticias" },
    ]);
    expect(ubicacion.esDetalle).toBe(false);
    expect(ubicacion.tituloDocumento).toBe("Noticias · Komanda");
  });

  it("genera el título general de una vista principal", () => {
    expect(obtenerUbicacionRuta("/estadisticas").tituloDocumento).toBe("Estadísticas · Komanda");
  });

  it("resuelve el detalle de ticket con su folio y padres navegables", () => {
    const ubicacion = obtenerUbicacionRuta("/helpdesk/tickets/abc-123", {
      etiqueta: "TCK-000040",
      copiar: "TCK-000040",
    });

    expect(ubicacion.migas).toEqual([
      { etiqueta: "Help Desk", to: "/helpdesk/tickets" },
      { etiqueta: "Tickets", to: "/helpdesk/tickets" },
      { etiqueta: "TCK-000040", copiar: "TCK-000040" },
    ]);
    expect(ubicacion.esDetalle).toBe(true);
    expect(ubicacion.tituloDocumento).toBe("TCK-000040 · Tickets · Komanda");
  });

  it("usa el identificador de la URL como respaldo mientras carga el detalle", () => {
    const ubicacion = obtenerUbicacionRuta("/helpdesk/tickets/abc-123");

    expect(ubicacion.migas[2]).toEqual({ etiqueta: "abc-123", copiar: "abc-123" });
    expect(ubicacion.tituloDocumento).toBe("abc-123 · Tickets · Komanda");
  });

  it("resuelve el detalle de un activo con su nombre e ID para copiar", () => {
    const ubicacion = obtenerUbicacionRuta("/activos/asset-1", {
      etiqueta: "Laptop Dell Latitude",
      copiar: "asset-1",
    });

    expect(ubicacion.migas).toEqual([
      { etiqueta: "Inventario", to: "/activos" },
      { etiqueta: "Consulta de Equipos", to: "/activos" },
      { etiqueta: "Laptop Dell Latitude", copiar: "asset-1" },
    ]);
    expect(ubicacion.tituloDocumento).toBe("Laptop Dell Latitude · Consulta de Equipos · Komanda");
  });

  it("resuelve el detalle de una suscripción", () => {
    const ubicacion = obtenerUbicacionRuta("/servicios/suscripciones/sub-1", {
      etiqueta: "Microsoft 365",
      copiar: "sub-1",
    });

    expect(ubicacion.migas).toEqual([
      { etiqueta: "Servicios", to: "/servicios" },
      { etiqueta: "Suscripciones", to: "/servicios/suscripciones" },
      { etiqueta: "Microsoft 365", copiar: "sub-1" },
    ]);
    expect(ubicacion.tituloDocumento).toBe("Microsoft 365 · Suscripciones · Komanda");
  });

  it("resuelve detalles anidados de Gestión", () => {
    const ubicacion = obtenerUbicacionRuta("/gestion/minutas/min-1", {
      etiqueta: "Comité semanal",
      copiar: "min-1",
    });

    expect(ubicacion.migas.map((miga) => miga.etiqueta)).toEqual([
      "Gestión",
      "Minutas",
      "Comité semanal",
    ]);
    expect(ubicacion.tituloDocumento).toBe("Comité semanal · Minutas · Komanda");
  });

  it("convierte los segmentos desconocidos en padres navegables", () => {
    const ubicacion = obtenerUbicacionRuta("/modulo-extra/mi-vista");

    expect(ubicacion.migas).toEqual([
      { etiqueta: "Modulo extra", to: "/modulo-extra" },
      { etiqueta: "Mi vista" },
    ]);
    expect(ubicacion.tituloDocumento).toBe("Mi vista · Komanda");
  });

  it("mantiene el helper de etiquetas para compatibilidad", () => {
    expect(obtenerMigasRuta("/helpdesk/news")).toEqual(["Help Desk", "Noticias"]);
  });
});
