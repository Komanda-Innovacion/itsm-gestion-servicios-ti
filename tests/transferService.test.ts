/**
 * Tests unitarios para el módulo de Transferencia de Activos
 */
import { describe, it, expect, vi, beforeEach } from "vite-plus/test";
import { transferService } from "@/services/transferService";
import { requiredApprovalsForUrgency } from "@/types/transfers";

// --- Mocks ---
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: vi.fn(() =>
        Promise.resolve({ data: { user: { id: "u1", email: "a@b.c" } }, error: null }),
      ),
    },
    from: vi.fn(),
  },
}));

vi.mock("@/utils/auditHelper", () => ({
  auditLog: { log: vi.fn(() => Promise.resolve({ data: null, error: null })) },
}));

vi.mock("@/services/notificationService", () => ({
  notificationService: {
    notifyTransferRequested: vi.fn(),
    notifyTransferApproved: vi.fn(),
    notifyTransferRejected: vi.fn(),
    notifyTransferExecuted: vi.fn(),
    notifyTransferCompleted: vi.fn(),
    notifyTransferCancelled: vi.fn(),
  },
}));

import { supabase } from "@/integrations/supabase/client";

const PENDING_ITEMS = [
  {
    id: "t2",
    transfer_number: "TRF-2026-0002",
    asset_description: "Laptop B",
    urgency_level: "CRITICA",
    status: "PENDIENTE_APROBACION",
    request_date: new Date(Date.now() - 24 * 3600000).toISOString(),
    from_business_unit_name: "A",
    to_business_unit_name: "B",
    reason: "x",
    required_approvals: 3,
    approvals_count: 0,
    requested_by_name: "Ana",
    transfer_type: "URGENCIA_OPERATIVA",
  },
  {
    id: "t1",
    transfer_number: "TRF-2026-0001",
    asset_description: "Laptop A",
    urgency_level: "NORMAL",
    status: "ESCALADA",
    request_date: new Date(Date.now() - 48 * 3600000).toISOString(),
    from_business_unit_name: "C",
    to_business_unit_name: "D",
    reason: "x",
    required_approvals: 1,
    approvals_count: 0,
    requested_by_name: "Luis",
    transfer_type: "REUBICACION_PLANEADA",
  },
];

const SAMPLE_TRANSFERS = [
  {
    id: "tr1",
    transfer_number: "TRF-2026-0001",
    asset_description: "Laptop A",
    from_business_unit_name: "Finanzas",
    to_business_unit_name: "Comercial",
    transfer_type: "REUBICACION_PLANEADA",
    urgency_level: "ALTA",
    status: "COMPLETADA",
    requested_by_name: "Ana",
    request_date: "2026-08-01T10:00:00Z",
    approvals_count: 2,
    required_approvals: 2,
    reason: "Se reubica el equipo por cambio de área.",
  },
];

function buildChain(data: unknown, count?: number) {
  const chain: any = {};
  const base = Promise.resolve({ data, error: null, count });
  const methods = [
    "select",
    "eq",
    "in",
    "or",
    "order",
    "range",
    "limit",
    "gte",
    "lte",
    "maybeSingle",
  ];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.then = base.then.bind(base);
  chain.catch = base.catch.bind(base);
  chain.finally = base.finally.bind(base);
  return chain;
}

describe("requiredApprovalsForUrgency", () => {
  it("NORMAL requiere 1 aprobación", () => {
    expect(requiredApprovalsForUrgency("NORMAL")).toBe(1);
  });
  it("ALTA requiere 2 aprobaciones", () => {
    expect(requiredApprovalsForUrgency("ALTA")).toBe(2);
  });
  it("CRITICA requiere 3 aprobaciones", () => {
    expect(requiredApprovalsForUrgency("CRITICA")).toBe(3);
  });
});

describe("transferService.searchTransferableAssets", () => {
  it("filtra solo activos Activo y transferibles", async () => {
    const chain = buildChain([{ id: "a1", serial_number: "SN1" }]);
    vi.mocked(supabase.from).mockReturnValue(chain as never);

    await transferService.searchTransferableAssets("laptop");

    expect(supabase.from).toHaveBeenCalledWith("assets");
    const eqCalls = chain.eq.mock.calls as unknown[][];
    expect(eqCalls.some((call) => call[0] === "status" && call[1] === "Activo")).toBe(true);
    expect(eqCalls.some((call) => call[0] === "is_transferable" && call[1] === true)).toBe(true);
  });
});

describe("transferService.exportCsv", () => {
  it("genera CSV con encabezados, labels en español y valores escapados", async () => {
    const chain = buildChain(SAMPLE_TRANSFERS, 1);
    vi.mocked(supabase.from).mockReturnValue(chain as never);

    const csv = await transferService.exportCsv();

    const lines = csv.split("\n");
    expect(lines[0]).toContain("Transferencia");
    expect(lines[0]).toContain("Estado");
    expect(lines[1]).toContain("TRF-2026-0001");
    expect(lines[1]).toContain("Reubicación Planeada");
    expect(lines[1]).toContain("Completada");
    expect(lines[1]).toContain("2/2");
  });

  it("escapa comillas dentro de campos", async () => {
    const withQuote = [
      {
        ...SAMPLE_TRANSFERS[0],
        reason: 'Dijo "urgente"',
        transfer_type: "OTRO",
      },
    ];
    const chain = buildChain(withQuote, 1);
    vi.mocked(supabase.from).mockReturnValue(chain as never);

    const csv = await transferService.exportCsv();
    expect(csv).toContain('Dijo ""urgente""');
  });
});

describe("transferService.getPendingApprovals", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("prioriza ESCALADA sobre CRÍTICA y calcula elapsed_hours", async () => {
    // detectEscalations: .select().in().eq().lt() → sin escalaciones
    // getPendingApprovals: .select().in().order() → lista pendiente
    const chain: any = {};
    for (const m of ["select", "eq", "in", "or", "range", "limit", "gte", "lte", "maybeSingle"]) {
      chain[m] = vi.fn(() => chain);
    }
    chain.lt = vi.fn(() => Promise.resolve({ data: [], error: null }));
    chain.order = vi.fn(() => Promise.resolve({ data: PENDING_ITEMS, error: null }));
    chain.select = vi.fn(() => chain);
    vi.mocked(supabase.from).mockReturnValue(chain as never);

    const items = await transferService.getPendingApprovals();

    // ESCALADA primero (t1 normal escalada) antes que CRÍTICA (t2)
    expect(items[0].id).toBe("t1");
    expect(items[0].is_escalated).toBe(true);
    expect(items[1].urgency_level).toBe("CRITICA");
    expect(items.every((i) => i.elapsed_hours >= 0)).toBe(true);
  });
});
