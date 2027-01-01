import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, User, Users, Building2, Mail, Phone, Shield, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Checkbox,
  CheckboxProps,
} from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { contactService, accountService, branchService } from "@/services/b2b";
import { toast } from "sonner";
import { Contact } from "@/types/helpdesk";
import { cn } from "@/lib/utils";

const ROLE_CONFIG: Record<string, { label: string; color: string; bgColor: string; icon: React.ReactNode }> = {
  operator: { label: "Operador", color: "text-sky-300", bgColor: "bg-sky-500/10", icon: <User className="h-3 w-3" /> },
  manager: { label: "Gerente", color: "text-violet-300", bgColor: "bg-violet-500/10", icon: <Users className="h-3 w-3" /> },
  corporate: { label: "Corporativo", color: "text-amber-300", bgColor: "bg-amber-500/10", icon: <Building2 className="h-3 w-3" /> },
  billing_approver: { label: "Aprobador Facturación", color: "text-emerald-300", bgColor: "bg-emerald-500/10", icon: <Shield className="h-3 w-3" /> },
};

export function ContactsManagement() {
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [deletingContact, setDeletingContact] = useState<Contact | null>(null);
  const [filterAccountId, setFilterAccountId] = useState<string>("all");
  const [formData, setFormData] = useState({
    account_id: "",
    full_name: "",
    email: "",
    phone: "",
    role: "operator" as "operator" | "manager" | "corporate" | "billing_approver",
    all_branches_access: false,
    branch_ids: [] as string[],
    notes: "",
  });

  const { data: contacts } = useQuery({
    queryKey: ["contacts", filterAccountId],
    queryFn: () => contactService.fetchAll(),
  });

  const { data: accounts } = useQuery({
    queryKey: ["accounts"],
    queryFn: () => accountService.fetchAll(),
    staleTime: 3600000,
  });

  const { data: availableBranches = [], isLoading: branchesLoading } = useQuery({
    queryKey: ["branches-by-account", formData.account_id],
    queryFn: () => branchService.fetchByAccount(formData.account_id),
    enabled: isDialogOpen && !!formData.account_id,
    staleTime: 0,
  });

  const filteredContacts = filterAccountId === "all"
    ? contacts
    : contacts?.filter((c) => c.account_id === filterAccountId);

  // Update assigned branches when account changes
  const handleAccountChange = (accountId: string) => {
    setFormData((prev) => ({ ...prev, account_id: accountId, branch_ids: [] }));
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      const { branch_ids, ...contactData } = formData;
      let contact: Contact;
      
      if (editingContact) {
        contact = await contactService.update(editingContact.id, contactData);
        // Update branch assignments
        await contactService.assignBranches(editingContact.id, branch_ids);
      } else {
        contact = await contactService.create(contactData);
        // Assign branches after creation
        if (branch_ids.length > 0) {
          await contactService.assignBranches(contact.id, branch_ids);
        }
      }
      return contact;
    },
    onSuccess: () => {
      toast.success(editingContact ? "Contacto actualizado" : "Contacto creado");
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["contact-lookup"] });
      queryClient.invalidateQueries({ queryKey: ["accessible-branches"] });
      handleCloseDialog();
    },
    onError: () => {
      toast.error("Error al guardar el contacto");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => contactService.delete(id),
    onSuccess: () => {
      toast.success("Contacto eliminado");
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["contact-lookup"] });
      queryClient.invalidateQueries({ queryKey: ["accessible-branches"] });
      setIsDeleteDialogOpen(false);
      setDeletingContact(null);
    },
    onError: () => {
      toast.error("Error al eliminar el contacto");
    },
  });

  const handleOpenDialog = async (contact?: Contact) => {
    if (contact) {
      setEditingContact(contact);

      // Get assigned branch IDs
      const assignedBranches = await contactService.fetchWithBranches(contact.id);
      const branchIds = assignedBranches?.contact_branches?.map((cb) => cb.branch_id) || [];
      
      setFormData({
        account_id: contact.account_id,
        full_name: contact.full_name,
        email: contact.email || "",
        phone: contact.phone || "",
        role: contact.role,
        all_branches_access: contact.all_branches_access,
        branch_ids: branchIds,
        notes: contact.notes || "",
      });
    } else {
      setEditingContact(null);
      const initialAccountId = filterAccountId !== "all" ? filterAccountId : "";
      setFormData({
        account_id: initialAccountId,
        full_name: "",
        email: "",
        phone: "",
        role: "operator",
        all_branches_access: false,
        branch_ids: [],
        notes: "",
      });
    }
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingContact(null);
    setFormData({
      account_id: "",
      full_name: "",
      email: "",
      phone: "",
      role: "operator",
      all_branches_access: false,
      branch_ids: [],
      notes: "",
    });
  };

  const handleDelete = (contact: Contact) => {
    setDeletingContact(contact);
    setIsDeleteDialogOpen(true);
  };

  const getAccountName = (accountId: string) => {
    return accounts?.find((a) => a.id === accountId)?.commercial_name || "—";
  };

  const getBranchNames = (contact: Contact) => {
    if (contact.all_branches_access) return "Todas las sucursales";
    if (!contact.contact_branches?.length) return "Sin sucursales asignadas";
    return contact.contact_branches
      .map((cb) => cb.branches?.name)
      .filter(Boolean)
      .join(", ");
  };

  const handleBranchToggle = (branchId: string, checked: boolean) => {
    if (formData.all_branches_access) return; // Disable if all branches access
    setFormData((prev) => ({
      ...prev,
      branch_ids: checked
        ? [...prev.branch_ids, branchId]
        : prev.branch_ids.filter((id) => id !== branchId),
    }));
  };

  const handleAllBranchesToggle = (checked: boolean) => {
    setFormData((prev) => ({
      ...prev,
      all_branches_access: checked,
      branch_ids: checked ? [] : prev.branch_ids,
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <div className="flex items-center gap-2">
          <User className="h-5 w-5 text-indigo-400" />
          <h3 className="type-section-title">Contactos / usuarios solicitantes</h3>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <Select value={filterAccountId} onValueChange={setFilterAccountId}>
            <SelectTrigger className="w-full sm:w-[250px]">
              <SelectValue placeholder="Filtrar por cuenta..." />
            </SelectTrigger>
            <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
              <SelectItem value="all">Todas las cuentas</SelectItem>
              {accounts?.map((acc) => (
                <SelectItem key={acc.id} value={acc.id}>
                  {acc.commercial_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            onClick={() => handleOpenDialog()}
            className="w-full bg-indigo-600 text-white hover:bg-indigo-500 sm:w-auto"
          >
            <Plus className="h-4 w-4 mr-2" />
            Nuevo Contacto
          </Button>
        </div>
      </div>

      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[150px]">Nombre</TableHead>
              <TableHead className="hidden sm:table-cell min-w-[180px]">Email</TableHead>
              <TableHead className="hidden md:table-cell min-w-[100px]">Teléfono</TableHead>
              <TableHead className="hidden lg:table-cell min-w-[120px]">Rol</TableHead>
              <TableHead className="hidden xl:table-cell">Sucursales</TableHead>
              <TableHead className="min-w-[100px]">Acceso</TableHead>
              <TableHead className="text-right min-w-[100px]">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredContacts?.map((contact) => {
              const roleConfig = ROLE_CONFIG[contact.role] || ROLE_CONFIG.operator;
              return (
                <TableRow key={contact.id}>
                  <TableCell className="font-medium">{contact.full_name}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <a href={`mailto:${contact.email}`} className="text-indigo-300 hover:text-indigo-200 hover:underline">
                      {contact.email || "—"}
                    </a>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {contact.phone || "—"}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <span className={cn(
                      "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium",
                      roleConfig.bgColor,
                      roleConfig.color
                    )}>
                      {roleConfig.icon}
                      {roleConfig.label}
                    </span>
                  </TableCell>
                  <TableCell className="hidden xl:table-cell text-muted-foreground text-sm max-w-[200px] truncate">
                    {getBranchNames(contact)}
                  </TableCell>
                  <TableCell>
                    <span className={cn(
                      "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium",
                      contact.all_branches_access
                        ? "bg-emerald-500/10 text-emerald-300"
                        : "bg-white/[0.05] text-slate-400"
                    )}>
                      {contact.all_branches_access ? (
                        <>
                          <Check className="h-3 w-3" />
                          Todas
                        </>
                      ) : (
                        <>
                          <X className="h-3 w-3" />
                          Limitado
                        </>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" onClick={() => handleOpenDialog(contact)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(contact)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {filteredContacts?.length === 0 && (
        <div className="p-12 text-center">
          <User className="mx-auto h-12 w-12 text-muted-foreground" />
          <h4 className="mt-3 font-medium">No hay contactos registrados</h4>
          <p className="type-meta mt-1">
            Crea contactos para permitir que usuarios reporten tickets
          </p>
        </div>
      )}

      <Dialog open={isDialogOpen} onOpenChange={handleCloseDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <DialogHeader>
            <DialogTitle>{editingContact ? "Editar Contacto" : "Nuevo Contacto"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 overflow-y-auto pr-4 flex-1">
            <div>
              <Label htmlFor="contact-account">Cuenta / Empresa *</Label>
              <Select
                value={formData.account_id}
                onValueChange={handleAccountChange}
                disabled={!!editingContact}
              >
                <SelectTrigger id="contact-account">
                  <SelectValue placeholder="Seleccionar cuenta" />
                </SelectTrigger>
                <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                  {accounts?.map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>
                      {acc.commercial_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label htmlFor="contact-name">Nombre Completo *</Label>
                <Input
                  id="contact-name"
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  placeholder="Ej: Juan Pérez López"
                  required
                />
              </div>
              <div>
                <Label htmlFor="contact-email">Email</Label>
                <Input
                  id="contact-email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="juan@empresa.com"
                />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label htmlFor="contact-phone">Teléfono</Label>
                <Input
                  id="contact-phone"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="Ej: +52 55 1234 5678"
                />
              </div>
              <div>
                <Label htmlFor="contact-role">Rol</Label>
                <Select
                  value={formData.role}
                  onValueChange={(value) => setFormData({ ...formData, role: value as any })}
                >
                  <SelectTrigger id="contact-role">
                    <SelectValue placeholder="Seleccionar" />
                  </SelectTrigger>
                  <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                    <SelectItem value="operator">
                      <span className="flex items-center gap-2">
                        <User className="h-4 w-4 text-blue-500" />
                        Operador
                      </span>
                    </SelectItem>
                    <SelectItem value="manager">
                      <span className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-purple-500" />
                        Gerente
                      </span>
                    </SelectItem>
                    <SelectItem value="corporate">
                      <span className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-amber-500" />
                        Corporativo
                      </span>
                    </SelectItem>
                    <SelectItem value="billing_approver">
                      <span className="flex items-center gap-2">
                        <Shield className="h-4 w-4 text-green-500" />
                        Aprobador Facturación
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="contact-notes">Notas</Label>
              <Textarea
                id="contact-notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Notas internas..."
                rows={2}
              />
            </div>

            <div className="border-t pt-4">
              <div className="flex items-center gap-2 mb-3">
                <Checkbox
                  id="contact-all-branches"
                  checked={formData.all_branches_access}
                  onCheckedChange={handleAllBranchesToggle}
                />
                <Label htmlFor="contact-all-branches" className="font-medium cursor-pointer">
                  Acceso a todas las sucursales de la cuenta
                </Label>
              </div>

              {!formData.all_branches_access && branchesLoading && formData.account_id && (
                <p className="type-meta pl-6">Cargando sucursales...</p>
              )}

              {!formData.all_branches_access && !branchesLoading && availableBranches.length > 0 && formData.account_id && (
                <div className="space-y-2 pl-6 border-l-2 border-muted">
                  <p className="text-sm font-medium text-muted-foreground">Sucursales disponibles:</p>
                  <div className="flex flex-wrap gap-2">
                    {availableBranches.map((branch) => (
                      <label
                        key={branch.id}
                        className={cn(
                          "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm cursor-pointer transition-colors border",
                          formData.branch_ids.includes(branch.id)
                            ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-300"
                            : "bg-muted/50 border-transparent hover:bg-muted"
                        )}
                      >
                        <Checkbox
                          checked={formData.branch_ids.includes(branch.id)}
                          onCheckedChange={(checked) => handleBranchToggle(branch.id, checked)}
                          className="h-4 w-4"
                        />
                        <span>{branch.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {!formData.all_branches_access && !branchesLoading && availableBranches.length === 0 && formData.account_id && (
                <p className="type-meta pl-6">
                  Esta cuenta no tiene sucursales registradas. Crea sucursales primero.
                </p>
              )}

              {!formData.account_id && (
                <p className="type-meta">
                  Selecciona una cuenta para ver las sucursales disponibles.
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleCloseDialog}>
              Cancelar
            </Button>
            <Button
              onClick={() => createMutation.mutate()}
              disabled={!formData.full_name || !formData.account_id}
              className="bg-indigo-600 text-white hover:bg-indigo-500"
            >
              {editingContact ? "Actualizar" : "Crear"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar contacto?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. Se eliminará permanentemente el contacto "
              {deletingContact?.full_name}".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deletingContact && deleteMutation.mutate(deletingContact.id)}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}