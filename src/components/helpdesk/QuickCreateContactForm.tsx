import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { UserPlus, Loader2, X, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { contactService } from "@/services/contactService";
import { accountService } from "@/services/accountService";
import { branchService } from "@/services/branchService";
import { useDebounce } from "@/hooks/useDebounce";
import { Account, Contact } from "@/types/helpdesk";
import {
  clasificarTerminoBusqueda,
  validarFormularioCreacion,
  DatosCreacionAlVuelo,
} from "./quickCreateHelpers";

const ROLES_CONTACTO: { value: Contact["role"]; label: string }[] = [
  { value: "operator", label: "Operador" },
  { value: "manager", label: "Gerente" },
  { value: "corporate", label: "Corporativo" },
  { value: "billing_approver", label: "Aprobador de facturación" },
];

interface QuickCreateContactFormProps {
  /** Texto del typeahead; se usa para precargar nombre, teléfono o correo. */
  initialQuery: string;
  onCreated: (contact: Contact, branchId: string | null) => void;
  onCancel: () => void;
}

/**
 * Alta al vuelo (Create on the fly) de un contacto, sin salir del formulario
 * de ticket/atención telefónica: al guardar, el contacto queda registrado
 * (con su cuenta y sucursal) y seleccionado en el formulario original.
 */
export function QuickCreateContactForm({
  initialQuery,
  onCreated,
  onCancel,
}: QuickCreateContactFormProps) {
  const queryClient = useQueryClient();
  const precarga = clasificarTerminoBusqueda(initialQuery);

  const [fullName, setFullName] = useState(precarga.full_name);
  const [email, setEmail] = useState(precarga.email);
  const [phone, setPhone] = useState(precarga.phone);
  const [role, setRole] = useState<Contact["role"]>("operator");
  const [allBranchesAccess, setAllBranchesAccess] = useState(false);

  // Cuenta: existente (búsqueda remota) o nueva
  const [accountMode, setAccountMode] = useState<"existing" | "new">("existing");
  const [accountQuery, setAccountQuery] = useState("");
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [newAccountName, setNewAccountName] = useState("");
  const debouncedAccountQuery = useDebounce(accountQuery, 300);

  const { data: accountResults = [], isFetching: searchingAccounts } = useQuery({
    queryKey: ["account-lookup", debouncedAccountQuery],
    queryFn: () => accountService.search(debouncedAccountQuery),
    enabled: accountMode === "existing" && !selectedAccount && debouncedAccountQuery.trim().length >= 2,
  });

  // Sucursal: existente de la cuenta, o nueva
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [newBranchName, setNewBranchName] = useState("");

  const { data: branches = [] } = useQuery({
    queryKey: ["branches-by-account", selectedAccount?.id],
    queryFn: () => branchService.fetchByAccount(selectedAccount!.id),
    enabled: accountMode === "existing" && !!selectedAccount,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      contactService.createOnTheFly({
        fullName: fullName.trim(),
        email: email.trim() || null,
        phone: phone.trim() || null,
        role,
        accountId: accountMode === "existing" ? selectedAccount?.id ?? null : null,
        newAccountName: accountMode === "new" ? newAccountName.trim() : null,
        branchId:
          accountMode === "existing" && selectedBranchId && selectedBranchId !== "__new__"
            ? selectedBranchId
            : null,
        newBranchName:
          accountMode === "new"
            ? newBranchName.trim() || null
            : selectedBranchId === "__new__"
              ? newBranchName.trim() || null
              : null,
        allBranchesAccess,
      }),
    onSuccess: (result) => {
      toast.success("Contacto creado y seleccionado");
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      queryClient.invalidateQueries({ queryKey: ["account-lookup"] });
      queryClient.invalidateQueries({ queryKey: ["branches"] });
      queryClient.invalidateQueries({ queryKey: ["branches-by-account"] });
      queryClient.invalidateQueries({ queryKey: ["accessible-branches", result.contactId] });
      onCreated(result.contact, result.branchId);
    },
    onError: (error: unknown) => {
      const message = error instanceof Error ? error.message : "Error al crear el contacto";
      toast.error(message);
    },
  });

  const handleSelectAccount = (account: Account) => {
    setSelectedAccount(account);
    setAccountQuery("");
    setSelectedBranchId("");
    setNewBranchName("");
  };

  const handleClearAccount = () => {
    setSelectedAccount(null);
    setSelectedBranchId("");
    setNewBranchName("");
  };

  const handleSubmit = () => {
    const datos: DatosCreacionAlVuelo = {
      fullName,
      email,
      phone,
      accountId: accountMode === "existing" ? selectedAccount?.id ?? null : null,
      newAccountName: accountMode === "new" ? newAccountName : "",
      branchId:
        accountMode === "existing" && selectedBranchId && selectedBranchId !== "__new__"
          ? selectedBranchId
          : null,
      newBranchName:
        accountMode === "new" || selectedBranchId === "__new__" ? newBranchName : "",
      allBranchesAccess,
    };

    const errorValidacion = validarFormularioCreacion(datos);
    if (errorValidacion) {
      toast.error(errorValidacion);
      return;
    }

    createMutation.mutate();
  };

  const selectClassName =
    "flex h-9 w-full items-center rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

  return (
    <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
      <div className="flex items-center gap-2">
        <UserPlus className="h-4 w-4 text-primary" />
        <h4 className="text-sm font-semibold">Crear nuevo contacto</h4>
        <span className="text-xs text-muted-foreground">
          Se guarda y queda seleccionado en este formulario.
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="ml-auto h-7 w-7"
          onClick={onCancel}
          aria-label="Cancelar creación de contacto"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="quick-contact-name">Nombre completo *</Label>
          <Input
            id="quick-contact-name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Ej: María González"
            autoFocus
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quick-contact-role">Rol</Label>
          <select
            id="quick-contact-role"
            value={role}
            onChange={(e) => setRole(e.target.value as Contact["role"])}
            className={selectClassName}
          >
            {ROLES_CONTACTO.map((rol) => (
              <option key={rol.value} value={rol.value}>
                {rol.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="quick-contact-phone">Teléfono</Label>
          <Input
            id="quick-contact-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Ej: +52 55 1234 5678"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quick-contact-email">Correo</Label>
          <Input
            id="quick-contact-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Ej: maria@empresa.com"
          />
        </div>
      </div>

      {/* Cuenta / empresa */}
      <div className="space-y-1.5">
        <Label htmlFor="quick-contact-account">Cuenta / Empresa *</Label>
        {accountMode === "existing" ? (
          selectedAccount ? (
            <div className="flex items-center gap-2 rounded-md border bg-background px-3 py-2">
              <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="flex-1 truncate text-sm font-medium">
                {selectedAccount.commercial_name}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={handleClearAccount}
                aria-label="Cambiar cuenta"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : (
            <>
              <Input
                id="quick-contact-account"
                value={accountQuery}
                onChange={(e) => setAccountQuery(e.target.value)}
                placeholder="Buscar cuenta por nombre o RFC..."
                autoComplete="off"
              />
              {searchingAccounts && (
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" /> Buscando cuentas…
                </p>
              )}
              {!searchingAccounts && debouncedAccountQuery.trim().length >= 2 && (
                <div className="max-h-36 overflow-y-auto rounded-md border bg-background">
                  {accountResults.length === 0 ? (
                    <p className="px-3 py-2 text-sm text-muted-foreground">
                      Sin coincidencias. Puedes crear una cuenta nueva abajo.
                    </p>
                  ) : (
                    accountResults.map((account) => (
                      <button
                        key={account.id}
                        type="button"
                        onClick={() => handleSelectAccount(account)}
                        className="block w-full px-3 py-2 text-left text-sm hover:bg-accent"
                      >
                        <span className="font-medium">{account.commercial_name}</span>
                        {account.rfc && (
                          <span className="ml-2 text-xs text-muted-foreground">{account.rfc}</span>
                        )}
                      </button>
                    ))
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => setAccountMode("new")}
                className="text-xs font-medium text-primary hover:underline"
              >
                ¿No existe? Crear una cuenta nueva
              </button>
            </>
          )
        ) : (
          <>
            <Input
              id="quick-contact-new-account"
              value={newAccountName}
              onChange={(e) => setNewAccountName(e.target.value)}
              placeholder="Nombre comercial de la cuenta nueva"
              autoComplete="off"
            />
            <button
              type="button"
              onClick={() => setAccountMode("existing")}
              className="text-xs font-medium text-primary hover:underline"
            >
              Mejor usar una cuenta existente
            </button>
          </>
        )}
      </div>

      {/* Sucursal */}
      {accountMode === "existing" && selectedAccount && !allBranchesAccess && (
        <div className="space-y-1.5">
          <Label htmlFor="quick-contact-branch">Sucursal *</Label>
          <select
            id="quick-contact-branch"
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            className={selectClassName}
          >
            <option value="">Seleccionar sucursal...</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
            <option value="__new__">Nueva sucursal…</option>
          </select>
          {selectedBranchId === "__new__" && (
            <Input
              value={newBranchName}
              onChange={(e) => setNewBranchName(e.target.value)}
              placeholder="Nombre de la sucursal nueva"
              aria-label="Nombre de la sucursal nueva"
            />
          )}
        </div>
      )}

      {accountMode === "new" && !allBranchesAccess && (
        <div className="space-y-1.5">
          <Label htmlFor="quick-contact-new-branch">Sucursal *</Label>
          <Input
            id="quick-contact-new-branch"
            value={newBranchName}
            onChange={(e) => setNewBranchName(e.target.value)}
            placeholder="Nombre de la sucursal (ej: Matriz, Sucursal Centro)"
          />
          <p className="text-xs text-muted-foreground">
            La sucursal se crea operativa; su póliza/SLA se configura después en Ajustes.
          </p>
        </div>
      )}

      <div className="flex items-center gap-2">
        <Checkbox
          id="quick-contact-all-branches"
          checked={allBranchesAccess}
          onCheckedChange={(checked) => setAllBranchesAccess(checked === true)}
        />
        <Label htmlFor="quick-contact-all-branches" className="cursor-pointer text-sm font-normal">
          Acceso a todas las sucursales de la cuenta
        </Label>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={handleSubmit}
          disabled={createMutation.isPending}
        >
          {createMutation.isPending ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Guardando…
            </>
          ) : (
            <>
              <UserPlus className="mr-2 h-4 w-4" />
              Guardar contacto
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
