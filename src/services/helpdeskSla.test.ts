import { describe, expect, it } from "vite-plus/test";
import {
  cumplimientoSla,
  desglosarSla,
  evaluarSlaTickets,
  type PlanSla,
  type PolizaSucursal,
  type TicketParaSla,
} from "./helpdeskSla";

const VIP: PlanSla = {
  code: "vip_24_7",
  nombre: "VIP 24/7",
  colorHex: "#EF4444",
  slaRespuestaMinutos: 15,
  slaResolucionHoras: 4,
};

const STANDARD: PlanSla = {
  code: "standard",
  nombre: "Estándar",
  colorHex: "#10B981",
  slaRespuestaMinutos: 240,
  slaResolucionHoras: 24,
};

const planes = new Map([
  [VIP.code, VIP],
  [STANDARD.code, STANDARD],
]);

const ticket = (overrides: Partial<TicketParaSla>): TicketParaSla => ({
  id: "t1",
  status: "cerrado",
  created_at: "2026-01-01T00:00:00.000Z",
  closed_at: "2026-01-01T05:00:00.000Z",
  policy_tier_snapshot: "standard",
  sla_due_at: null,
  branch_id: null,
  cliente: "Cliente A",
  ...overrides,
});

describe("SLA por póliza del cliente", () => {
  it("mismos tiempos, distinto resultado según la póliza asignada", () => {
    // Respuesta a los 60 min y resolución a las 5 h para ambos tickets.
    const tickets = [
      ticket({ id: "vip" }),
      ticket({ id: "std", policy_tier_snapshot: "standard" }),
    ];
    const ticketsVip = ticket({ id: "vip", policy_tier_snapshot: "vip_24_7" });
    const todas = [ticketsVip, tickets[1]];
    const primera = new Map([
      ["vip", "2026-01-01T01:00:00.000Z"],
      ["std", "2026-01-01T01:00:00.000Z"],
    ]);

    const evaluaciones = evaluarSlaTickets(todas, primera, planes);

    // VIP: 15 min / 4 h → no cumple ninguno.
    expect(evaluaciones.get("vip")?.cumpleRespuesta).toBe(false);
    expect(evaluaciones.get("vip")?.cumpleResolucion).toBe(false);
    // Estándar: 240 min / 24 h → cumple ambos con los mismos tiempos.
    expect(evaluaciones.get("std")?.cumpleRespuesta).toBe(true);
    expect(evaluaciones.get("std")?.cumpleResolucion).toBe(true);

    const global = cumplimientoSla(evaluaciones.values());
    expect(global.respuesta).toEqual({ medibles: 2, cumplidos: 1, rate: 50 });
    expect(global.resolucion).toEqual({ medibles: 2, cumplidos: 1, rate: 50 });
  });

  it("respeta el sla_due_at persistido por encima de los minutos del plan", () => {
    // Póliza estándar (240 min) pero la RPC fijó un límite de 24 h
    // (cuenta morosa / mejor esfuerzo): respuesta a las 20 h cumple.
    const tickets = [
      ticket({
        id: "con-limite",
        sla_due_at: "2026-01-02T00:00:00.000Z",
        closed_at: null,
        status: "abierto",
      }),
    ];
    const primera = new Map([["con-limite", "2026-01-01T20:00:00.000Z"]]);

    const evaluaciones = evaluarSlaTickets(tickets, primera, planes);

    expect(evaluaciones.get("con-limite")?.medibleRespuesta).toBe(true);
    expect(evaluaciones.get("con-limite")?.cumpleRespuesta).toBe(true);
    expect(evaluaciones.get("con-limite")?.medibleResolucion).toBe(false);
  });

  it("sin snapshot usa la póliza de la sucursal vigente al crear el ticket", () => {
    const polizas: PolizaSucursal[] = [
      { branchId: "b1", inicio: "2025-01-01", fin: "2025-12-31", plan: STANDARD },
      { branchId: "b1", inicio: "2026-01-01", fin: null, plan: VIP },
    ];
    const tickets = [
      ticket({
        id: "antiguo",
        policy_tier_snapshot: null,
        branch_id: "b1",
        created_at: "2025-06-01T00:00:00.000Z",
        closed_at: "2025-06-01T01:00:00.000Z",
      }),
      ticket({
        id: "reciente",
        policy_tier_snapshot: null,
        branch_id: "b1",
        created_at: "2026-02-01T00:00:00.000Z",
        closed_at: "2026-02-01T01:00:00.000Z",
      }),
    ];
    const primera = new Map([
      ["antiguo", "2025-06-01T01:00:00.000Z"],
      ["reciente", "2026-02-01T01:00:00.000Z"],
    ]);

    const evaluaciones = evaluarSlaTickets(tickets, primera, planes, polizas);

    expect(evaluaciones.get("antiguo")?.codigoPoliza).toBe("standard");
    expect(evaluaciones.get("antiguo")?.cumpleRespuesta).toBe(true);
    expect(evaluaciones.get("reciente")?.codigoPoliza).toBe("vip_24_7");
    expect(evaluaciones.get("reciente")?.cumpleRespuesta).toBe(false);
  });

  it("sin póliza resoluble el ticket no se mide ni mueve la tasa", () => {
    const tickets = [
      ticket({ id: "sin-poliza", policy_tier_snapshot: null, branch_id: null }),
      ticket({ id: "con-poliza", policy_tier_snapshot: "vip_24_7" }),
    ];
    const primera = new Map([
      ["sin-poliza", "2026-01-01T00:30:00.000Z"],
      ["con-poliza", "2026-01-01T00:10:00.000Z"],
    ]);

    const evaluaciones = evaluarSlaTickets(tickets, primera, planes);

    expect(evaluaciones.get("sin-poliza")?.sinPoliza).toBe(true);
    expect(evaluaciones.get("sin-poliza")?.medibleRespuesta).toBe(false);

    const global = cumplimientoSla(evaluaciones.values());
    expect(global.respuesta).toEqual({ medibles: 1, cumplidos: 1, rate: 100 });
  });

  it("desglosa por póliza y por cliente con sus umbrales", () => {
    const tickets = [
      ticket({ id: "a1", cliente: "Cliente A", policy_tier_snapshot: "vip_24_7" }),
      ticket({ id: "a2", cliente: "Cliente A", policy_tier_snapshot: "vip_24_7" }),
      ticket({ id: "b1", cliente: "Cliente B", policy_tier_snapshot: "standard" }),
      ticket({ id: "s1", cliente: "Sin cliente", policy_tier_snapshot: null }),
    ];
    const primera = new Map([
      ["a1", "2026-01-01T00:10:00.000Z"],
      ["a2", "2026-01-01T01:00:00.000Z"],
      ["b1", "2026-01-01T01:00:00.000Z"],
      ["s1", "2026-01-01T00:05:00.000Z"],
    ]);

    const evaluaciones = evaluarSlaTickets(tickets, primera, planes);

    const porPoliza = desglosarSla(evaluaciones.values(), "poliza");
    expect(porPoliza).toHaveLength(2);
    expect(porPoliza[0]).toMatchObject({
      codigoPoliza: "vip_24_7",
      total: 2,
      slaRespuestaMinutos: 15,
      slaResolucionHoras: 4,
    });
    expect(porPoliza[0].respuesta).toEqual({ medibles: 2, cumplidos: 1, rate: 50 });

    const porCliente = desglosarSla(evaluaciones.values(), "cliente");
    expect(porCliente.map((grupo) => grupo.clave)).toEqual([
      "Cliente A::vip_24_7",
      "Cliente B::standard",
      "Sin cliente::sin-poliza",
    ]);
    const sinPoliza = porCliente[porCliente.length - 1];
    expect(sinPoliza.respuesta.rate).toBeNull();
  });

  it("sin tickets medibles la tasa es null, no 0%", () => {
    const evaluaciones = evaluarSlaTickets(
      [ticket({ id: "x", policy_tier_snapshot: null })],
      new Map(),
      planes,
    );
    const global = cumplimientoSla(evaluaciones.values());
    expect(global.respuesta.rate).toBeNull();
    expect(global.resolucion.rate).toBeNull();
  });

  it("un ticket reabierto (no cerrado) no se mide en resolución aunque tenga closed_at", () => {
    const evaluaciones = evaluarSlaTickets(
      [
        ticket({
          id: "reabierto",
          status: "abierto",
          closed_at: "2026-01-01T02:00:00.000Z",
          policy_tier_snapshot: "vip_24_7",
        }),
      ],
      new Map([["reabierto", "2026-01-01T00:05:00.000Z"]]),
      planes,
    );
    expect(evaluaciones.get("reabierto")?.medibleResolucion).toBe(false);
    expect(evaluaciones.get("reabierto")?.cumpleResolucion).toBeNull();
  });

  it("fechas inválidas no producen cumplimientos falsos", () => {
    const evaluaciones = evaluarSlaTickets(
      [
        ticket({
          id: "mala",
          created_at: "fecha-invalida",
          sla_due_at: "también-invalida",
          policy_tier_snapshot: "vip_24_7",
        }),
      ],
      new Map([["mala", "2026-01-01T00:05:00.000Z"]]),
      planes,
    );
    expect(evaluaciones.get("mala")?.medibleRespuesta).toBe(false);
    expect(evaluaciones.get("mala")?.medibleResolucion).toBe(false);
  });
});
