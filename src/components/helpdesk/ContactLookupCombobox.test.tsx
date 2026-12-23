/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from "vite-plus/test";
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ContactLookupCombobox } from "./ContactLookupCombobox";
import { contactService } from "@/services/contactService";
import { accountService } from "@/services/accountService";
import { branchService } from "@/services/branchService";
import { Contact } from "@/types/helpdesk";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const contactoExistente: Contact = {
  id: "contacto-1",
  account_id: "cuenta-1",
  full_name: "María González",
  email: "maria@empresa.com",
  phone: "55 1234 5678",
  role: "operator",
  all_branches_access: false,
  is_active: true,
  accounts: { id: "cuenta-1", commercial_name: "Empresa Ejemplo SA", financial_status: "active" },
};

const contactoCreado: Contact = {
  ...contactoExistente,
  id: "contacto-nuevo",
  full_name: "Juan Pérez",
  email: null,
  phone: "55 9876 5432",
  accounts: { id: "cuenta-nueva", commercial_name: "Negocio Nuevo", financial_status: "active" },
};

let container: HTMLDivElement;
let root: Root;
let selecciones: { contact: Contact; branchId: string | null | undefined }[];

function Harness() {
  const [value, setValue] = useState("");
  return createElement(ContactLookupCombobox, {
    inputId: "contact",
    value,
    onContactSelected: (contact: Contact, branchId?: string | null) => {
      selecciones.push({ contact, branchId });
      setValue(contact.id);
    },
    onClear: () => setValue(""),
  });
}

function renderHarness() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  act(() => {
    root.render(
      createElement(QueryClientProvider, { client: queryClient }, createElement(Harness))
    );
  });
}

function escribir(input: HTMLInputElement, texto: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value"
  )?.set;
  act(() => {
    setter?.call(input, texto);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function buscarBoton(texto: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll("button")).find((b) =>
    b.textContent?.includes(texto)
  );
}

function buscarInput(id: string): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>(`#${id}`);
  if (!input) throw new Error(`No se encontró el input #${id}`);
  return input;
}

describe("ContactLookupCombobox (autocomplete con lookup + creación al vuelo)", () => {
  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    selecciones = [];

    vi.spyOn(contactService, "searchRemote").mockResolvedValue([]);
    vi.spyOn(accountService, "search").mockResolvedValue([]);
    vi.spyOn(branchService, "fetchByAccount").mockResolvedValue([]);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  it("busca en remoto al escribir el teléfono y selecciona una coincidencia", async () => {
    vi.spyOn(contactService, "searchRemote").mockResolvedValue([contactoExistente]);
    renderHarness();

    escribir(buscarInput("contact"), "5512");

    await vi.waitFor(() => {
      expect(contactService.searchRemote).toHaveBeenCalledWith("5512");
      expect(buscarBoton("María González")).toBeTruthy();
    });

    // La coincidencia muestra los datos relacionados buscados
    expect(container.textContent).toContain("maria@empresa.com");
    expect(container.textContent).toContain("Empresa Ejemplo SA");

    act(() => {
      buscarBoton("María González")!.click();
    });

    expect(selecciones).toHaveLength(1);
    expect(selecciones[0].contact).toEqual(contactoExistente);

    // Al seleccionar, el formulario muestra el contacto con sus datos completos
    await vi.waitFor(() => {
      expect(container.textContent).toContain("55 1234 5678");
      expect(buscarBoton("")).toBeTruthy();
    });
  });

  it("no consulta la base de datos con menos de 2 caracteres", async () => {
    renderHarness();

    escribir(buscarInput("contact"), "5");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450));
    });

    expect(contactService.searchRemote).not.toHaveBeenCalled();
  });

  it("sin coincidencias ofrece crear al vuelo y el nuevo contacto queda seleccionado", async () => {
    vi.spyOn(contactService, "searchRemote").mockResolvedValue([]);
    vi.spyOn(contactService, "createOnTheFly").mockResolvedValue({
      contactId: contactoCreado.id,
      accountId: "cuenta-nueva",
      branchId: "sucursal-nueva",
      contact: contactoCreado,
    });
    renderHarness();

    escribir(buscarInput("contact"), "55 9876 5432");

    await vi.waitFor(() => {
      expect(buscarBoton("Crear nuevo contacto")).toBeTruthy();
    });

    act(() => {
      buscarBoton("Crear nuevo contacto")!.click();
    });

    // El teléfono buscado se precarga en el alta al vuelo
    await vi.waitFor(() => {
      expect(buscarInput("quick-contact-phone").value).toBe("55 9876 5432");
    });

    escribir(buscarInput("quick-contact-name"), "Juan Pérez");

    act(() => {
      buscarBoton("Crear una cuenta nueva")!.click();
    });
    escribir(buscarInput("quick-contact-new-account"), "Negocio Nuevo");
    escribir(buscarInput("quick-contact-new-branch"), "Matriz");

    act(() => {
      buscarBoton("Guardar contacto")!.click();
    });

    await vi.waitFor(() => {
      expect(contactService.createOnTheFly).toHaveBeenCalledWith(
        expect.objectContaining({
          fullName: "Juan Pérez",
          phone: "55 9876 5432",
          newAccountName: "Negocio Nuevo",
          newBranchName: "Matriz",
        })
      );
      expect(selecciones).toHaveLength(1);
      expect(selecciones[0].contact).toEqual(contactoCreado);
      expect(selecciones[0].branchId).toBe("sucursal-nueva");
    });
  });
});
