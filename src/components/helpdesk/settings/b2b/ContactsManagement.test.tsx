/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from "vite-plus/test";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ContactsManagement } from "./ContactsManagement";
import { contactService } from "@/services/contactService";
import { accountService } from "@/services/accountService";
import { branchService } from "@/services/branchService";
import { Account, Branch, Contact } from "@/types/helpdesk";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const cuenta: Account = {
  id: "cuenta-1",
  commercial_name: "Grupo Pasta",
  financial_status: "active",
};

const sucursal: Branch = {
  id: "sucursal-1",
  account_id: cuenta.id,
  name: "Il Duomo Queretaro",
  timezone: "America/Mexico_City",
  operational_status: "production",
};

const contacto: Contact = {
  id: "contacto-1",
  account_id: cuenta.id,
  full_name: "Contador IlDuomo Qro",
  email: "contacto@grupopasta.com",
  phone: "442 213 7768",
  role: "manager",
  all_branches_access: false,
  is_active: true,
  accounts: cuenta,
  contact_branches: [],
};

let container: HTMLDivElement;
let root: Root;

function renderContacts(queryClient: QueryClient) {
  act(() => {
    root.render(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(ContactsManagement)
      )
    );
  });
}

describe("ContactsManagement (selección de sucursales en contactos nuevos y existentes)", () => {
  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    vi.spyOn(contactService, "fetchAll").mockResolvedValue([{ ...contacto, contact_branches: [] }]);
    vi.spyOn(accountService, "fetchAll").mockResolvedValue([cuenta]);
    vi.spyOn(branchService, "fetchByAccount").mockResolvedValue([sucursal]);
    vi.spyOn(contactService, "fetchWithBranches").mockResolvedValue({
      ...contacto,
      contact_branches: [],
    });
    vi.spyOn(contactService, "update").mockResolvedValue(contacto);
    vi.spyOn(contactService, "assignBranches").mockResolvedValue();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("carga las sucursales de la cuenta aunque exista caché vieja vacía en ['branches'] y guarda la selección", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    // Simula la caché obsoleta que antes dejaba el diálogo sin sucursales.
    queryClient.setQueryData(["branches"], []);

    renderContacts(queryClient);

    await vi.waitFor(() => {
      expect(container.textContent).toContain("Contador IlDuomo Qro");
    });

    const botonEditar = container
      .querySelector("svg.lucide-pencil")
      ?.closest("button") as HTMLButtonElement | null;
    expect(botonEditar).toBeTruthy();

    act(() => {
      botonEditar!.click();
    });

    await vi.waitFor(() => {
      expect(branchService.fetchByAccount).toHaveBeenCalledWith(cuenta.id);
      expect(document.body.textContent).toContain("Il Duomo Queretaro");
      expect(document.body.textContent).not.toContain(
        "Esta cuenta no tiene sucursales registradas"
      );
    });

    const checkboxSucursal = Array.from(
      document.body.querySelectorAll<HTMLButtonElement>('button[role="checkbox"]')
    ).find((boton) => boton.closest("label")?.textContent?.includes("Il Duomo Queretaro"));
    expect(checkboxSucursal).toBeTruthy();

    act(() => {
      checkboxSucursal!.click();
    });

    const botonActualizar = Array.from(document.body.querySelectorAll("button")).find(
      (boton) => boton.textContent?.trim() === "Actualizar"
    );
    expect(botonActualizar).toBeTruthy();

    act(() => {
      botonActualizar!.click();
    });

    await vi.waitFor(() => {
      expect(contactService.assignBranches).toHaveBeenCalledWith(contacto.id, [sucursal.id]);
    });
  });
});
