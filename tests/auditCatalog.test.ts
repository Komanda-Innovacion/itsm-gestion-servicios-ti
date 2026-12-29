import { describe, it, expect } from "vite-plus/test";
import {
  ACTION_LABELS,
  AUDIT_ACTION_OPTIONS,
  FIELD_LABELS,
  formatAuditValue,
  formatDuration,
  formatImapSchedule,
  getAuditChanges,
  getReadableDetails,
  describeAuditEntry,
  isFailureEntry,
  labelAction,
  labelEntityType,
  labelField,
  labelModule,
  labelRole,
  labelSeverity,
  matchesOutcome,
} from "@/lib/auditCatalog";
import type { AuditLogEntry } from "@/types/audit";

function baseEntry(overrides: Partial<AuditLogEntry> = {}): AuditLogEntry {
  return {
    id: 1,
    timestamp: "2026-12-29T12:00:00.000Z",
    timezone: "America/Mexico_City",
    user_id: 0,
    username: "Ana López",
    user_role: "admin",
    user_ip: null,
    user_agent: null,
    session_id: null,
    action: "UPDATE",
    module: "configuration",
    entity_type: "equipment_types",
    entity_id: "42",
    entity_description: null,
    field_name: null,
    old_value: null,
    new_value: null,
    change_reason: null,
    severity: "MEDIUM",
    is_sensitive: false,
    correlation_id: null,
    application_version: "V3.09",
    additional_data: null,
    ...overrides,
  };
}

describe("catálogo de auditoría en español", () => {
  it("traduce acciones conocidas y humaniza las desconocidas", () => {
    expect(labelAction("IMAP_SYNC")).toBe("Sincronización de correo IMAP");
    expect(labelAction("IMAP_MESSAGE_REJECTED")).toBe("Mensaje IMAP rechazado");
    expect(labelAction("ACCION_NUEVA")).toBe("Accion nueva");
    expect(AUDIT_ACTION_OPTIONS).toContain("IMAP_SYNC_FAILED");
  });

  it("traduce módulos, tipos de entidad, roles y severidades", () => {
    expect(labelModule("configuration")).toBe("Configuración");
    expect(labelModule("imap")).toBe("Correo IMAP");
    expect(labelEntityType("platform_identity")).toBe("Identidad de la plataforma");
    expect(labelEntityType("imap_run")).toBe("Ejecución IMAP");
    expect(labelRole("owner")).toBe("Propietario");
    expect(labelRole(null)).toBe("Sin rol");
    expect(labelSeverity("CRITICAL")).toBe("Crítico");
    expect(labelField("retention_days")).toBe("Días de retención");
    expect(labelField("campo_personalizado")).toBe("Campo personalizado");
  });

  it("todas las acciones del catálogo tienen etiqueta legible", () => {
    for (const action of AUDIT_ACTION_OPTIONS) {
      const label = ACTION_LABELS[action];
      expect(label).toBeTruthy();
      expect(label).not.toBe(action);
    }
  });

  it("no deja etiquetas de campo duplicadas como claves", () => {
    expect(Object.keys(FIELD_LABELS).length).toBe(new Set(Object.keys(FIELD_LABELS)).size);
  });
});

describe("formatAuditValue", () => {
  it("maneja vacíos, booleanos y valores redactados", () => {
    expect(formatAuditValue("name", null)).toBe("Sin valor");
    expect(formatAuditValue("name", "")).toBe("Sin valor");
    expect(formatAuditValue("is_active", true)).toBe("Sí");
    expect(formatAuditValue("is_active", false)).toBe("No");
    expect(formatAuditValue("token", "***REDACTED***")).toBe("Dato protegido (redactado)");
  });

  it("traduce valores conocidos según el campo", () => {
    expect(formatAuditValue("status", "ok")).toBe("Completada correctamente");
    expect(formatAuditValue("resultado", "fallido")).toBe("Con error");
    expect(formatAuditValue("mode", "dry_run")).toBe("Simulación sin envío");
    expect(formatAuditValue("role", "auditor")).toBe("Auditor");
    expect(formatAuditValue("severity", "HIGH")).toBe("Alto");
    expect(formatAuditValue("module", "helpdesk")).toBe("Mesa de ayuda");
    expect(formatAuditValue("action", "DELETE")).toBe("Eliminar");
  });

  it("formatea arreglos, objetos y cadenas JSON", () => {
    expect(formatAuditValue("sensitive_fields", [])).toBe("Sin elementos");
    expect(formatAuditValue("sensitive_fields", ["token", "password"])).toBe("token, password");
    expect(formatAuditValue("changes", { name: "Nuevo", is_active: true })).toBe(
      "Nombre: Nuevo\nActivo: Sí",
    );
    expect(formatAuditValue("data", '{"name":"Demo","status":"ok"}')).toContain("Nombre: Demo");
  });
});

describe("cambios y detalles legibles", () => {
  it("extrae cambios desde additional_data.changes", () => {
    const entry = baseEntry({
      additional_data: {
        changes: [
          { field: "name", old: "Viejo", new: "Nuevo" },
          { field: "is_active", old: true, new: false },
        ],
        extra: "ignorado",
      },
    });
    expect(getAuditChanges(entry)).toEqual([
      { field: "name", oldValue: "Viejo", newValue: "Nuevo" },
      { field: "is_active", oldValue: true, newValue: false },
    ]);
  });

  it("extrae cambio desde columnas de campo cuando no hay changes", () => {
    const entry = baseEntry({
      field_name: "role",
      old_value: "tecnico",
      new_value: "admin",
    });
    expect(getAuditChanges(entry)).toEqual([
      { field: "role", oldValue: "tecnico", newValue: "admin" },
    ]);
  });

  it("omite claves técnicas en los detalles legibles", () => {
    const entry = baseEntry({
      additional_data: {
        changes: [{ field: "name", old: "A", new: "B" }],
        entity_ref: "equipment_types/1",
        changes_count: 1,
        cursor_before: { last_processed_uid: 10 },
      },
    });
    const detalles = getReadableDetails(entry);
    expect(detalles.map((d) => d.key)).toEqual(["cursor_before"]);
    expect(detalles[0].label).toBe("Cursor antes de la ejecución");
  });

  it("describe la entrada usando la descripción o los cambios", () => {
    expect(describeAuditEntry(baseEntry({ entity_description: "Se editó el tipo de equipo" }))).toBe(
      "Se editó el tipo de equipo",
    );
    expect(
      describeAuditEntry(
        baseEntry({
          entity_type: "equipment_types",
          additional_data: { changes: [{ field: "name", old: "A", new: "B" }] },
        }),
      ),
    ).toBe("Modificar Tipos de equipo: Nombre");
    expect(describeAuditEntry(baseEntry({ action: "CREATE", module: "imap" }))).toBe(
      "Crear en Correo IMAP",
    );
  });
});

describe("resultado de eventos", () => {
  it("marca fallos por acción, resultado o success", () => {
    expect(isFailureEntry(baseEntry({ action: "LOGIN_FAILED" }))).toBe(true);
    expect(isFailureEntry(baseEntry({ action: "IMAP_SYNC_FAILED" }))).toBe(true);
    expect(isFailureEntry(baseEntry({ action: "IMAP_MESSAGE_REJECTED" }))).toBe(true);
    expect(isFailureEntry(baseEntry({ additional_data: { resultado: "error" } }))).toBe(true);
    expect(isFailureEntry(baseEntry({ additional_data: { resultado: "omitida", success: false } }))).toBe(
      true,
    );
    expect(isFailureEntry(baseEntry({ additional_data: { resultado: "exitoso" } }))).toBe(false);
  });

  it("filtra por resultado correcto o fallido", () => {
    const fallo = baseEntry({ action: "IMAP_SYNC_FAILED" });
    const exito = baseEntry({ action: "IMAP_SYNC" });
    expect(matchesOutcome(fallo, "failure")).toBe(true);
    expect(matchesOutcome(fallo, "success")).toBe(false);
    expect(matchesOutcome(exito, "success")).toBe(true);
    expect(matchesOutcome(exito, "failure")).toBe(false);
  });
});

describe("programación y duración IMAP", () => {
  it("traduce expresiones cron comunes", () => {
    expect(formatImapSchedule("* * * * *")).toBe("Cada minuto");
    expect(formatImapSchedule("*/5 * * * *")).toBe("Cada 5 minutos");
    expect(formatImapSchedule("0 * * * *")).toBe("Cada hora");
    expect(formatImapSchedule("0 0 * * *")).toBe("Todos los días a medianoche");
    expect(formatImapSchedule("15 3 * * 1")).toBe("Programación personalizada");
    expect(formatImapSchedule(null)).toBe("Sin programación");
  });

  it("formatea duraciones y ausencia de dato", () => {
    expect(formatDuration(null)).toBe("Sin registrar");
    expect(formatDuration(450)).toBe("450 ms");
    expect(formatDuration(1500)).toBe("1.5 s");
    expect(formatDuration(65_000)).toBe("1 min 5 s");
  });
});
