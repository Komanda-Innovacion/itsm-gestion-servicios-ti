import { describe, expect, it } from "vite-plus/test";
import {
  calcularActividadClientes,
  calcularIncidenciasRecurrentes,
  calcularPrimeraRespuesta,
  calcularVencidosYAntiguedad,
  evaluarSlaPeriodo,
  type ClientLookup,
  type PlanSla,
  type TicketLike,
} from "../supabase/functions/_shared/report-metrics";

const plan: PlanSla = {
  code: "estandar",
  nombre: "Estándar",
  colorHex: "#00aa00",
  slaRespuestaMinutos: 60,
  slaResolucionHoras: 4,
};

describe("report-metrics", () => {
  it("evalúa SLA de primera respuesta y resolución por póliza", () => {
    const planes = new Map<string, PlanSla>([["estandar", plan]]);
    const tickets: TicketLike[] = [
      {
        id: "t1",
        created_at: "2026-10-01T10:00:00Z",
        closed_at: "2026-10-01T12:00:00Z",
        policy_tier_snapshot: "estandar",
        status: "cerrado",
      },
      {
        id: "t2",
        created_at: "2026-10-01T10:00:00Z",
        closed_at: "2026-10-01T18:00:00Z",
        policy_tier_snapshot: "estandar",
        status: "cerrado",
      },
      {
        id: "t3",
        created_at: "2026-10-01T10:00:00Z",
        closed_at: "2026-10-01T11:00:00Z",
        status: "cerrado",
      },
    ];
    const firstResponse = new Map<string, string>([
      ["t1", "2026-10-01T10:30:00Z"],
      ["t2", "2026-10-01T10:45:00Z"],
    ]);
    const sla = evaluarSlaPeriodo(tickets, firstResponse, planes);
    expect(sla.response).toEqual({ medibles: 2, cumplidos: 2, rate: 100 });
    expect(sla.resolution).toEqual({ medibles: 2, cumplidos: 1, rate: 50 });
    expect(sla.sinPoliza).toBe(1);
  });

  it("calcula el promedio de primera respuesta", () => {
    const tickets: TicketLike[] = [
      { id: "t1", created_at: "2026-10-01T10:00:00Z" },
      { id: "t2", created_at: "2026-10-01T10:00:00Z" },
    ];
    const firstResponse = new Map<string, string>([
      ["t1", "2026-10-01T10:30:00Z"],
      ["t2", "2026-10-01T11:30:00Z"],
    ]);
    expect(calcularPrimeraRespuesta(tickets, firstResponse)).toEqual({
      averageHours: 1,
      count: 2,
    });
  });

  it("calcula tickets vencidos y antigüedad de pendientes", () => {
    const now = Date.parse("2026-10-10T12:00:00Z");
    const tickets: TicketLike[] = [
      {
        id: "t1",
        ticket_number: "TK-1",
        title: "Servidor caído",
        priority: "critica",
        created_at: "2026-09-01T12:00:00Z",
        sla_due_at: "2026-10-09T12:00:00Z",
        status: "abierto",
      },
      {
        id: "t2",
        ticket_number: "TK-2",
        title: "Impresora",
        priority: "baja",
        created_at: "2026-10-09T12:00:00Z",
        sla_due_at: "2026-10-20T12:00:00Z",
        status: "pendiente",
      },
    ];
    const { overdue, aging } = calcularVencidosYAntiguedad(tickets, now);
    expect(overdue.count).toBe(1);
    expect(overdue.byPriority).toEqual({ critica: 1 });
    expect(overdue.oldest[0]).toMatchObject({ ticketNumber: "TK-1", daysOverdue: 1 });
    expect(aging.buckets.find((b) => b.label === "31+ días")?.count).toBe(1);
    expect(aging.buckets.find((b) => b.label === "0–1 día")?.count).toBe(1);
    expect(aging.oldest[0]).toMatchObject({ ticketNumber: "TK-1" });
  });

  it("agrupa incidencias recurrentes por equipo y por título normalizado", () => {
    const tickets: TicketLike[] = [
      { id: "1", title: "Error 500 en portal", asset_id: "a1", status: "cerrado" },
      { id: "2", title: "Error 502 en portal", asset_id: "a2", status: "abierto" },
      { id: "3", title: "Falla impresora piso 3", asset_id: "a1", status: "cerrado" },
      { id: "4", title: "Falla impresora piso 4", asset_id: "a2", status: "abierto" },
      { id: "5", title: "Ticket único", asset_id: "a3", status: "cerrado" },
    ];
    const labels = new Map<string, string>([
      ["a1", "SER-001"],
      ["a2", "SER-002"],
    ]);
    const recurring = calcularIncidenciasRecurrentes(tickets, labels);
    expect(recurring.groups.some((g) => g.kind === "asset" && g.label === "SER-001" && g.count === 2)).toBe(true);
    expect(recurring.groups.some((g) => g.kind === "title" && g.label.includes("error") && g.count === 2)).toBe(true);
    expect(recurring.groups.some((g) => g.kind === "title" && g.label.includes("falla impresora piso") && g.count === 2)).toBe(true);
  });

  it("indica persona y entre paréntesis cuenta / sucursal al agrupar actividad por cliente", () => {
    const lookup: ClientLookup = {
      branchName: new Map([["b1", "Sucursal Norte"]]),
      branchAccountName: new Map([["b1", "Acme"]]),
      clientName: new Map([["c1", "Juan Pérez"]]),
      contactName: new Map([["k1", "Vanessa Munguía"]]),
      contactAccountName: new Map([["k1", "Acme"]]),
    };
    const tickets: TicketLike[] = [
      { id: "1", branch_id: "b1", contact_id: "k1", client_id: "c1" },
      { id: "2", branch_id: "b1", contact_id: "k1", client_id: "c1" },
      { id: "3", client_id: "c1" },
      { id: "4", sender_name: "Remitente" },
    ];
    const clients = calcularActividadClientes(tickets, lookup);
    expect(clients.top[0]).toEqual({ name: "Vanessa Munguía (Acme / Sucursal Norte)", count: 2 });
    expect(clients.totalClients).toBe(3);
  });
});
