import { describe, expect, it } from "vite-plus/test";
import { describirErrorCargaPolizas, describirErrorPoliza } from "./policyErrors";

describe("describirErrorPoliza", () => {
  it("explica la restricción de una sola póliza activa por sucursal", () => {
    const error = new Error(
      'duplicate key value violates exclusion constraint "unique_active_policy_per_branch"',
    );

    const mensaje = describirErrorPoliza(error, "guardar");

    expect(mensaje).toContain("ya tiene una póliza activa");
    expect(mensaje).toContain("ese periodo");
  });

  it("informa que la sucursal ya no existe", () => {
    const error = new Error(
      'insert or update on table "service_policies" violates foreign key constraint "service_policies_branch_id_fkey"',
    );

    expect(describirErrorPoliza(error, "guardar")).toContain("sucursal seleccionada no existe");
  });

  it("informa que el plan de póliza ya no existe", () => {
    const error = new Error(
      'violates foreign key constraint "service_policies_policy_plan_id_fkey"',
    );

    expect(describirErrorPoliza(error, "guardar")).toContain("plan de póliza seleccionado ya no existe");
  });

  it("informa falta de permisos cuando viola RLS", () => {
    const error = new Error("new row violates row-level security policy for table \"service_policies\"");

    expect(describirErrorPoliza(error, "guardar")).toContain("permisos");
  });

  it("distingue guardar de eliminar en el error genérico", () => {
    const error = new Error("algo raro");

    expect(describirErrorPoliza(error, "guardar")).toContain("guardar");
    expect(describirErrorPoliza(error, "eliminar")).toContain("eliminar");
  });

  it("acepta errores que no son instancias de Error", () => {
    expect(describirErrorPoliza("Failed to fetch", "guardar")).toContain("conexión");
  });
});

describe("describirErrorCargaPolizas", () => {
  it("informa falta de permisos cuando viola RLS", () => {
    const error = new Error('permission denied for table service_policies');

    expect(describirErrorCargaPolizas(error)).toContain("permisos");
  });

  it("informa problema de red", () => {
    expect(describirErrorCargaPolizas(new Error("Failed to fetch"))).toContain("conexión");
  });

  it("usa un mensaje genérico ante otros errores", () => {
    expect(describirErrorCargaPolizas(new Error("boom"))).toContain("Inténtalo de nuevo");
  });
});
