import { describe, it, expect } from "vite-plus/test";
import {
  classifyOs,
  diskState,
  commBucket,
  ageBucket,
  osSupport,
  scoreRisk,
  computeExtendedKpis,
  toCsv,
  DEFAULT_SETTINGS,
} from "./endpointAnalytics";

const S = DEFAULT_SETTINGS;

describe("classifyOs", () => {
  it("agrupa Windows 11/10/Server y otros", () => {
    expect(classifyOs("Microsoft Windows 11 Pro")).toBe("Windows 11");
    expect(classifyOs("Microsoft Windows 10 Enterprise")).toBe("Windows 10");
    expect(classifyOs("Microsoft Windows Server 2022 Datacenter")).toBe("Windows Server");
    expect(classifyOs("Ubuntu 24.04")).toBe("Otro");
    expect(classifyOs(null)).toBe("Desconocido");
  });
});

describe("diskState", () => {
  it("respeta umbrales y nulos", () => {
    expect(diskState(5, S)).toBe("critico");
    expect(diskState(15, S)).toBe("advertencia");
    expect(diskState(50, S)).toBe("normal");
    expect(diskState(null, S)).toBe("desconocido");
  });
});

describe("commBucket", () => {
  const now = new Date("2026-10-16T12:00:00Z").getTime();
  const h = (hours: number) => new Date(now - hours * 3_600_000).toISOString();
  it("clasifica por horas configuradas", () => {
    expect(commBucket(h(2), S, now)).toBe("reciente");
    expect(commBucket(h(30), S, now)).toBe("atrasado");
    expect(commBucket(h(100), S, now)).toBe("sin_comunicacion");
    expect(commBucket(null, S, now)).toBe("nunca");
    expect(commBucket("no-fecha", S, now)).toBe("desconocido");
  });
});

describe("ageBucket", () => {
  const now = new Date("2026-10-16T12:00:00Z").getTime();
  const d = (days: number) => new Date(now - days * 86_400_000).toISOString();
  it("usa intervalos configurables", () => {
    expect(ageBucket(d(3), [7, 14, 30], now)).toBe("0-7d");
    expect(ageBucket(d(10), [7, 14, 30], now)).toBe("8-14d");
    expect(ageBucket(d(20), [7, 14, 30], now)).toBe("15-30d");
    expect(ageBucket(d(60), [7, 14, 30], now)).toBe("30d+");
    expect(ageBucket(null, [7, 14, 30], now)).toBe("desconocida");
  });
});

describe("osSupport", () => {
  it("solo versiones confirmadas, nunca inferido", () => {
    expect(osSupport("Windows 10 Pro", null)).toBe("fin_soporte");
    expect(osSupport("Windows 11 Pro", null)).toBe("soportado");
    expect(osSupport("Windows Server 2016", null)).toBe("desconocido");
    expect(osSupport(null, null)).toBe("desconocido");
  });
});

const W = [
  { factor: "crit_updates", weight: 25, enabled: true },
  { factor: "install_errors", weight: 20, enabled: true },
  { factor: "os_eol", weight: 20, enabled: true },
  { factor: "low_disk", weight: 15, enabled: true },
  { factor: "reboot_pending", weight: 5, enabled: true },
  { factor: "offline", weight: 10, enabled: true },
  { factor: "open_alerts", weight: 5, enabled: true },
];

describe("scoreRisk", () => {
  it("sin reporte → sin_datos, nunca cero engañoso", () => {
    const r = scoreRisk(
      {
        id: "a",
        criticalUpdates: 0,
        failedUpdates: 0,
        osEol: false,
        minFreePct: null,
        rebootPending: false,
        commOk: false,
        openAlerts: 0,
        hasReport: false,
      },
      W,
      10,
    );
    expect(r.level).toBe("sin_datos");
    expect(r.missingData).toBe(true);
  });
  it("suma factores y explica", () => {
    const r = scoreRisk(
      {
        id: "b",
        criticalUpdates: 2,
        failedUpdates: 0,
        osEol: true,
        minFreePct: 50,
        rebootPending: false,
        commOk: true,
        openAlerts: 0,
        hasReport: true,
      },
      W,
      10,
    );
    expect(r.score).toBe(45);
    expect(r.level).toBe("medio");
    expect(r.factors.map((f) => f.factor)).toEqual(["crit_updates", "os_eol"]);
  });
  it("tope 100", () => {
    const r = scoreRisk(
      {
        id: "c",
        criticalUpdates: 5,
        failedUpdates: 3,
        osEol: true,
        minFreePct: 2,
        rebootPending: true,
        commOk: false,
        openAlerts: 4,
        hasReport: true,
      },
      W,
      10,
    );
    expect(r.score).toBe(100);
    expect(r.level).toBe("alto");
  });
});

describe("computeExtendedKpis", () => {
  const row = (o: object) => ({
    comm_status: "ok",
    pending_updates_count: 0,
    critical_updates_count: 0,
    failed_updates_count: 0,
    reboot_pending: false,
    min_free_pct: 50,
    last_seen_at: "2026-10-16T10:00:00Z",
    agent_status: "active",
    ...o,
  });
  it("excluye agentes no autorizados y calcula cobertura/cumplimiento", () => {
    const k = computeExtendedKpis(
      [
        row({}),
        row({ pending_updates_count: 2, critical_updates_count: 1 }),
        row({ comm_status: "offline" }),
        row({ agent_status: "revoked" }),
      ],
      3,
      null,
      10,
      "2026-10-16T12:00:00Z",
    );
    expect(k.total).toBe(3);
    expect(k.pendingUpdates).toBe(1);
    expect(k.criticalUpdates).toBe(1);
    expect(k.openAlerts).toBe(3);
    expect(k.coveragePct).toBe(30);
    expect(k.compliancePct).toBe(33.3);
    expect(k.deltas.total).toBeNull();
  });
  it("denominador cero no rompe", () => {
    const k = computeExtendedKpis([], 0, null, 0, null);
    expect(k.total).toBe(0);
    expect(k.coveragePct).toBeNull();
    expect(k.compliancePct).toBeNull();
  });
});

describe("toCsv", () => {
  it("escapa comas y comillas", () => {
    const csv = toCsv([{ a: "x,y", b: 'd"e', c: null }]);
    expect(csv).toBe('a,b,c\n"x,y","d""e",');
  });
});
