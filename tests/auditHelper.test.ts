import { describe, it, expect, vi, beforeEach } from "vite-plus/test";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: mocks.getUser },
    from: mocks.from,
    rpc: mocks.rpc,
    functions: { invoke: mocks.invoke },
  },
}));

import { auditLog } from "@/utils/auditHelper";

beforeEach(() => {
  vi.clearAllMocks();
  auditLog.clearCache();
});

describe("auditLog.normalizarEntityId", () => {
  it("devuelve null para valores vacíos", () => {
    expect(auditLog.normalizarEntityId(null)).toBeNull();
    expect(auditLog.normalizarEntityId(undefined)).toBeNull();
    expect(auditLog.normalizarEntityId("   ")).toBeNull();
    expect(auditLog.normalizarEntityId("")).toBeNull();
  });

  it("conserva UUID y folios como texto", () => {
    expect(auditLog.normalizarEntityId("550e8400-e29b-41d4-a716-446655440000")).toBe(
      "550e8400-e29b-41d4-a716-446655440000",
    );
    expect(auditLog.normalizarEntityId("  TKT-2026-0001 ")).toBe("TKT-2026-0001");
  });

  it("convierte números a texto sin perder precisión", () => {
    expect(auditLog.normalizarEntityId(42)).toBe("42");
    expect(auditLog.normalizarEntityId(0)).toBe("0");
  });
});

describe("auditLog.create", () => {
  it("envía el identificador textual a la RPC de auditoría", async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "uuid-user", email: "ana@ejemplo.com" } },
      error: null,
    });
    mocks.from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({
              data: { id: "uuid-user", full_name: "Ana López", username: "ana", role: "admin" },
              error: null,
            }),
        }),
      }),
    });
    mocks.rpc.mockResolvedValue({
      data: {
        id: 1,
        action: "CREATE",
        module: "helpdesk",
        entity_type: "ticket",
        entity_id: "TKT-2026-0001",
      },
      error: null,
    });

    await auditLog.create("helpdesk", "ticket", "TKT-2026-0001", "Ticket creado");

    expect(mocks.rpc).toHaveBeenCalledWith("log_audit_event", {
      p_event: expect.objectContaining({
        action: "CREATE",
        module: "helpdesk",
        entity_type: "ticket",
        entity_id: "TKT-2026-0001",
        entity_description: "Ticket creado",
      }),
    });
  });
});
