import { describe, expect, it } from "vitest";
import { phoneAttentionSchema } from "./phoneAttentionService";

const base = {
  title: "Sin acceso a la VPN",
  description: "El usuario reporta que no puede conectarse a la VPN.",
  priority: "media" as const,
  categoryId: "00000000-0000-0000-0000-000000000001",
  clientId: "00000000-0000-0000-0000-000000000002",
  assetId: null,
  assignedTo: null,
  attendedAt: "2026-12-08T16:00:00.000Z",
  startedAt: "2026-12-08T16:00:00.000Z",
  endedAt: "2026-12-08T16:20:00.000Z",
  durationMinutes: 20,
  receiverId: "00000000-0000-0000-0000-000000000003",
  technicianId: "00000000-0000-0000-0000-000000000004",
  contactPhone: null,
  attentionType: "incident" as const,
  userReport: "No puede conectarse a la VPN.",
  technicalObservations: "Se revisó el cliente VPN.",
  diagnosis: "Credenciales expiradas.",
  activities: "Se renovaron las credenciales.",
  solution: "Se validó el acceso.",
  additionalObservations: null,
  result: "resolved" as const,
  pendingWork: null,
};

describe("phoneAttentionSchema", () => {
  it.each(["resolved", "partially_resolved", "follow_up"] as const)("acepta el resultado %s", (result) => {
    const value = phoneAttentionSchema.parse({
      ...base,
      result,
      pendingWork: result === "resolved" ? null : "Validar con el usuario mañana.",
    });
    expect(value.result).toBe(result);
  });

  it("rechaza una duración negativa", () => {
    const parsed = phoneAttentionSchema.safeParse({ ...base, durationMinutes: -1 });
    expect(parsed.success).toBe(false);
  });

  it("rechaza seguimiento sin pendiente documentado", () => {
    const parsed = phoneAttentionSchema.safeParse({ ...base, result: "follow_up", pendingWork: null });
    expect(parsed.success).toBe(false);
  });
});
