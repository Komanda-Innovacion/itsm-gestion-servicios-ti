import { describe, it, expect } from "vite-plus/test";
import {
  clasificarTerminoBusqueda,
  validarFormularioCreacion,
  DatosCreacionAlVuelo,
} from "./quickCreateHelpers";

describe("clasificarTerminoBusqueda", () => {
  it("precarga el teléfono cuando el término buscado es telefónico", () => {
    expect(clasificarTerminoBusqueda("55 1234 5678")).toEqual({
      full_name: "",
      phone: "55 1234 5678",
      email: "",
    });
    expect(clasificarTerminoBusqueda("+52 55 1234 5678").phone).toBe("+52 55 1234 5678");
  });

  it("precarga el correo cuando el término buscado es un correo", () => {
    expect(clasificarTerminoBusqueda("maria@empresa.com")).toEqual({
      full_name: "",
      phone: "",
      email: "maria@empresa.com",
    });
  });

  it("precarga el nombre cuando el término es texto libre", () => {
    expect(clasificarTerminoBusqueda("María González")).toEqual({
      full_name: "María González",
      phone: "",
      email: "",
    });
  });
});

const datosBase: DatosCreacionAlVuelo = {
  fullName: "María González",
  email: "maria@empresa.com",
  phone: "55 1234 5678",
  accountId: "cuenta-1",
  newAccountName: "",
  branchId: "sucursal-1",
  newBranchName: "",
  allBranchesAccess: false,
};

describe("validarFormularioCreacion", () => {
  it("acepta una captura completa con cuenta y sucursal existentes", () => {
    expect(validarFormularioCreacion(datosBase)).toBeNull();
  });

  it("acepta cuenta y sucursal nuevas", () => {
    expect(
      validarFormularioCreacion({
        ...datosBase,
        accountId: null,
        newAccountName: "Empresa Nueva SA",
        branchId: null,
        newBranchName: "Matriz",
      })
    ).toBeNull();
  });

  it("acepta acceso total sin sucursal puntual", () => {
    expect(
      validarFormularioCreacion({ ...datosBase, branchId: null, allBranchesAccess: true })
    ).toBeNull();
  });

  it("rechaza sin nombre", () => {
    expect(validarFormularioCreacion({ ...datosBase, fullName: "  " })).toMatch(/nombre/i);
  });

  it("rechaza correo con formato inválido", () => {
    expect(validarFormularioCreacion({ ...datosBase, email: "no-es-correo" })).toMatch(/correo/i);
  });

  it("rechaza teléfono demasiado corto", () => {
    expect(validarFormularioCreacion({ ...datosBase, phone: "123" })).toMatch(/teléfono/i);
  });

  it("rechaza sin cuenta existente ni nueva", () => {
    expect(validarFormularioCreacion({ ...datosBase, accountId: null })).toMatch(/cuenta/i);
  });

  it("rechaza sin sucursal existente ni nueva", () => {
    expect(
      validarFormularioCreacion({ ...datosBase, branchId: null, newBranchName: "" })
    ).toMatch(/sucursal/i);
  });
});
