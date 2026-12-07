/**
 * Pruebas del rol owner (Fase C del plan de roles).
 *
 * Valida el helper compartido de Edge Functions (_shared/app-role.ts) que las
 * funciones exclusivas de owner usarán para validar el rol en el servidor.
 * La validación definitiva es la base de datos (RLS + trigger
 * profiles_role_guard); estas pruebas cubren la capa esperable del backend.
 */
import { describe, it, expect } from "vite-plus/test";
import {
  normalizarRolApp,
  autorizacionPorRol,
  userIdDeSesion,
  esRolGestorUsuarios,
} from "../supabase/functions/_shared/app-role.ts";

describe("normalizarRolApp", () => {
  it("reconoce el rol owner", () => {
    expect(normalizarRolApp("owner")).toBe("owner");
  });

  it("reconoce los roles existentes sin modificación", () => {
    expect(normalizarRolApp("admin")).toBe("admin");
    expect(normalizarRolApp("tecnico")).toBe("tecnico");
    expect(normalizarRolApp("read_only")).toBe("read_only");
    expect(normalizarRolApp("auditor")).toBe("auditor");
  });

  it("normaliza roles desconocidos a read_only (no eleva privilegios)", () => {
    expect(normalizarRolApp("superowner")).toBe("read_only");
    expect(normalizarRolApp("OWNER")).toBe("read_only"); // sensible a mayúsculas
    expect(normalizarRolApp(123)).toBe("read_only");
    expect(normalizarRolApp(null)).toBe("read_only");
    expect(normalizarRolApp(undefined)).toBe("read_only");
  });
});

describe("userIdDeSesion", () => {
  it("extrae el sub del usuario autenticado", () => {
    expect(userIdDeSesion({ user: { id: "uuid-1" } })).toBe("uuid-1");
  });

  it("rechaza sesiones sin usuario o con id vacío", () => {
    expect(userIdDeSesion(null)).toBeNull();
    expect(userIdDeSesion({ user: null })).toBeNull();
    expect(userIdDeSesion({ user: { id: "" } })).toBeNull();
  });
});

describe("autorizacionPorRol", () => {
  /** Cliente simulado que responde con el perfil dado. */
  const clienteConPerfil = (perfiles: Record<string, { role: unknown } | null>) => ({
    consultaPerfilPorId: (userId: string) => Promise.resolve(perfiles[userId] ?? null),
  });

  it("reconoce a un owner como válido para operaciones de owner", async () => {
    const resp = await autorizacionPorRol(
      { userId: "u-owner" },
      clienteConPerfil({ "u-owner": { role: "owner" } }),
      "owner",
    );
    expect(resp).toEqual({ permitted: true, rol: "owner" });
  });

  it("un admin no recibe operaciones exclusivas de owner", async () => {
    const resp = await autorizacionPorRol(
      { userId: "u-admin" },
      clienteConPerfil({ "u-admin": { role: "admin" } }),
      "owner",
    );
    expect(resp.permitted).toBe(false);
  });

  it("un admin conserva acceso a operaciones de admin", async () => {
    const resp = await autorizacionPorRol(
      { userId: "u-admin" },
      clienteConPerfil({ "u-admin": { role: "admin" } }),
      "admin",
    );
    expect(resp.permitted).toBe(true);
  });

  it("tecnico y read_only conservan su comportamiento (sin operaciones owner)", async () => {
    const cli = clienteConPerfil({
      "u-tec": { role: "tecnico" },
      "u-lecto": { role: "read_only" },
    });
    expect((await autorizacionPorRol({ userId: "u-tec" }, cli, "owner")).permitted).toBe(false);
    expect((await autorizacionPorRol({ userId: "u-lecto" }, cli, "owner")).permitted).toBe(false);
  });

  it("un usuario sin perfil o sin sesión no recibe acceso", async () => {
    expect(
      (await autorizacionPorRol({ userId: "u-fantasma" }, clienteConPerfil({}), "owner")).permitted,
    ).toBe(false);
    expect(
      (await autorizacionPorRol({ userId: "" }, clienteConPerfil({}), "owner")).permitted,
    ).toBe(false);
  });

  it("no eleva privilegios aunque el cliente envíe un rol diferente", async () => {
    // El rol se resuelve SIEMPRE desde profiles del servidor, no del llamador.
    const cli = clienteConPerfil({ "u-lecto": { role: "read_only" } });
    const resp = await autorizacionPorRol({ userId: "u-lecto" }, cli, "owner");
    expect(resp.permitted).toBe(false);
  });
});

describe("esRolGestorUsuarios (gestión de usuarios en Edge Functions admin-*)", () => {
  it("admin conserva su capacidad de administrar usuarios", () => {
    expect(esRolGestorUsuarios("admin")).toBe(true);
  });

  it("owner puede crear usuarios y cambiar email/contraseña", () => {
    expect(esRolGestorUsuarios("owner")).toBe(true);
  });

  it("tecnico, read_only y auditor no administran usuarios", () => {
    expect(esRolGestorUsuarios("tecnico")).toBe(false);
    expect(esRolGestorUsuarios("read_only")).toBe(false);
    expect(esRolGestorUsuarios("auditor")).toBe(false);
  });

  it("rol inexistente o malicioso no administra usuarios", () => {
    expect(esRolGestorUsuarios("superowner")).toBe(false);
    expect(esRolGestorUsuarios("OWNER")).toBe(false);
    expect(esRolGestorUsuarios(undefined)).toBe(false);
    expect(esRolGestorUsuarios(null)).toBe(false);
    expect(esRolGestorUsuarios(42)).toBe(false);
  });
});
