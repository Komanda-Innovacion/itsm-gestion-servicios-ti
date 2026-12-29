/**
 * Tests unitarios para AuditService
 */
import { describe, it, expect, vi, beforeEach } from "vite-plus/test";

const mocks = vi.hoisted(() => {
  const rpc = vi.fn();
  const from = vi.fn();
  const invoke = vi.fn();
  const channel = vi.fn();
  return { rpc, from, invoke, channel };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: mocks.rpc,
    from: mocks.from,
    channel: mocks.channel,
    removeChannel: vi.fn(),
    functions: {
      invoke: mocks.invoke,
    },
  },
}));

import { AuditService, clearAuditConfigCache } from "@/services/auditService";

function buildQueryChain(result: { data: unknown; error: unknown; count?: number }) {
  const chain: Record<string, unknown> = {};
  const methods = [
    "select",
    "eq",
    "neq",
    "in",
    "not",
    "or",
    "order",
    "range",
    "limit",
    "gte",
    "lte",
    "ilike",
    "maybeSingle",
    "single",
  ];
  for (const method of methods) {
    chain[method] = vi.fn(() => chain);
  }
  chain.then = (resolve: (value: typeof result) => unknown) =>
    Promise.resolve(result).then(resolve);
  return chain;
}

const entrada = {
  id: 7,
  timestamp: "2026-12-29T12:00:00.000Z",
  timezone: "America/Mexico_City",
  user_id: 0,
  username: "Ana López",
  user_role: "admin",
  user_ip: null,
  user_agent: null,
  session_id: null,
  action: "CREATE",
  module: "helpdesk",
  entity_type: "ticket",
  entity_id: "uuid-123",
  entity_description: "Ticket creado",
  field_name: null,
  old_value: null,
  new_value: null,
  change_reason: null,
  severity: "MEDIUM",
  is_sensitive: false,
  correlation_id: null,
  application_version: "V3.09",
  additional_data: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  clearAuditConfigCache();
});

describe("AuditService.computeDiff", () => {
  it("detecta campos modificados", () => {
    const oldData = { name: "old", status: "open", updated_at: "x" };
    const newData = { name: "new", status: "closed", updated_at: "y" };
    const diffs = AuditService.computeDiff(oldData, newData, ["updated_at"]);
    expect(diffs.length).toBe(2);
    expect(diffs.find((d) => d.field === "name")?.old).toBe("old");
    expect(diffs.find((d) => d.field === "name")?.new).toBe("new");
  });

  it("ignora campos en ignoreFields", () => {
    const oldData = { name: "x", updated_at: "1" };
    const newData = { name: "x", updated_at: "2" };
    const diffs = AuditService.computeDiff(oldData, newData, ["updated_at"]);
    expect(diffs.length).toBe(0);
  });

  it("detecta nuevos campos", () => {
    const oldData = { a: 1 };
    const newData = { a: 1, b: 2 };
    const diffs = AuditService.computeDiff(oldData, newData);
    expect(diffs.length).toBe(1);
    expect(diffs[0].field).toBe("b");
  });

  it("detecta campos eliminados", () => {
    const oldData = { a: 1, b: 2 };
    const newData = { a: 1 };
    const diffs = AuditService.computeDiff(oldData, newData);
    expect(diffs.length).toBe(1);
    expect(diffs[0].field).toBe("b");
  });

  it("compara arrays y objetos via JSON", () => {
    const oldData = { tags: ["a", "b"] };
    const newData = { tags: ["a", "c"] };
    const diffs = AuditService.computeDiff(oldData, newData);
    expect(diffs.length).toBe(1);
  });
});

describe("AuditService.logEvent", () => {
  it("registra el evento mediante la RPC segura", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: entrada, error: null });

    const result = await AuditService.logEvent(
      {
        action: "CREATE",
        module: "helpdesk",
        entity_type: "ticket",
        entity_id: "uuid-123",
      },
      { username: "cliente", user_role: "admin" },
    );

    expect(mocks.rpc).toHaveBeenCalledWith("log_audit_event", {
      p_event: expect.objectContaining({
        action: "CREATE",
        module: "helpdesk",
        entity_type: "ticket",
        entity_id: "uuid-123",
      }),
    });
    expect(result?.action).toBe("CREATE");
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("dispara la alerta crítica mediante la Edge Function", async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: { ...entrada, severity: "CRITICAL" },
      error: null,
    });
    mocks.invoke.mockResolvedValueOnce({ data: { ok: true }, error: null });

    const result = await AuditService.logEvent({
      action: "DELETE",
      module: "helpdesk",
      entity_type: "ticket",
    });

    expect(result?.severity).toBe("CRITICAL");
    expect(mocks.invoke).toHaveBeenCalledWith("send-audit-alert", {
      body: { entryId: entrada.id },
    });
  });

  it("devuelve null y no lanza si la RPC falla", async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: "permiso denegado" },
    });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const result = await AuditService.logEvent({
      action: "CREATE",
      module: "helpdesk",
      entity_type: "ticket",
    });

    expect(result).toBeNull();
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});

describe("AuditService consultas", () => {
  it("convierte el identificador de entidad a texto al consultar historial", async () => {
    const chain = buildQueryChain({ data: [], error: null });
    mocks.from.mockReturnValueOnce(chain);

    await AuditService.getHistory("ticket", 123);

    expect(mocks.from).toHaveBeenCalledWith("audit_log");
    expect(chain.eq).toHaveBeenCalledWith("entity_type", "ticket");
    expect(chain.eq).toHaveBeenCalledWith("entity_id", "123");
  });

  it("aplica filtros de búsqueda y paginación", async () => {
    const chain = buildQueryChain({ data: [entrada], error: null, count: 1 });
    mocks.from.mockReturnValueOnce(chain);

    const result = await AuditService.search(
      {
        module: "configuration",
        outcome: "failure",
        entity_id: " 42 ",
        search: "equipo",
      },
      2,
      25,
    );

    expect(chain.gte).not.toHaveBeenCalled();
    expect(chain.eq).toHaveBeenCalledWith("module", "configuration");
    expect(chain.eq).toHaveBeenCalledWith("entity_id", "42");
    expect(chain.in).toHaveBeenCalledWith("action", [
      "LOGIN_FAILED",
      "IMAP_SYNC_FAILED",
      "IMAP_MESSAGE_ERROR",
      "IMAP_MESSAGE_REJECTED",
      "REJECT",
    ]);
    expect(chain.or).toHaveBeenCalledWith(expect.stringContaining("entity_description.ilike.%equipo%"));
    expect(chain.range).toHaveBeenCalledWith(25, 49);
    expect(result).toEqual({ data: [entrada], count: 1 });
  });

  it("lee la configuración con columnas seguras y la guarda por caché", async () => {
    const config = {
      id: 1,
      retention_days: 90,
      is_immutable: true,
      track_reads: false,
      auto_export_enabled: false,
      auto_export_period: "monthly",
      alert_email: null,
      enable_real_time: true,
      sensitive_fields: ["password"],
      updated_at: null,
      updated_by: null,
    };
    const chain = buildQueryChain({ data: config, error: null });
    mocks.from.mockReturnValueOnce(chain);

    const primera = await AuditService.getConfig();
    const segunda = await AuditService.getConfig();

    expect(primera).toEqual(config);
    expect(segunda).toEqual(config);
    expect(mocks.from).toHaveBeenCalledTimes(1);
    const columnas = String((chain.select as ReturnType<typeof vi.fn>).mock.calls[0][0]);
    expect(columnas).not.toContain("slack_webhook_url");
  });

  it("actualiza la configuración mediante la RPC e invalida la caché", async () => {
    const actualizada = {
      id: 1,
      retention_days: 120,
      is_immutable: true,
      track_reads: true,
      auto_export_enabled: false,
      auto_export_period: "monthly",
      alert_email: "alertas@ejemplo.com",
      enable_real_time: true,
      sensitive_fields: ["password"],
      updated_at: "2026-12-29T12:00:00.000Z",
      updated_by: "uuid-admin",
    };
    mocks.rpc.mockResolvedValueOnce({ data: actualizada, error: null });

    const result = await AuditService.updateConfig({
      retention_days: 120,
      track_reads: true,
      alert_email: "alertas@ejemplo.com",
    });

    expect(mocks.rpc).toHaveBeenCalledWith("update_audit_config", {
      p_changes: {
        retention_days: 120,
        track_reads: true,
        alert_email: "alertas@ejemplo.com",
      },
    });
    expect(result).toEqual(actualizada);
  });

  it("consulta el estado IMAP mediante la RPC", async () => {
    const estado = {
      cursor: null,
      runs: [],
      job: null,
      last_cron_run: null,
      server_time: "2026-12-29T12:00:00.000Z",
    };
    mocks.rpc.mockResolvedValueOnce({ data: estado, error: null });

    await expect(AuditService.getImapStatus()).resolves.toEqual(estado);
    expect(mocks.rpc).toHaveBeenCalledWith("obtener_auditoria_imap");
  });
});
