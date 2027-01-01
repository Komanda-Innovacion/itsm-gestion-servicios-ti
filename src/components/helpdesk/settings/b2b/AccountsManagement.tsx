import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Building2, BadgeCheck, BadgeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { accountService } from "@/services/b2b";
import { toast } from "sonner";
import { Account } from "@/types/helpdesk";

const FINANCIAL_STATUS_CONFIG: Record<string, { label: string; color: string; bgColor: string }> = {
  active: { label: "Activa", color: "text-emerald-300", bgColor: "bg-emerald-500/10" },
  delinquent: { label: "Morosa", color: "text-rose-300", bgColor: "bg-rose-500/10" },
  suspended: { label: "Suspendida", color: "text-amber-300", bgColor: "bg-amber-500/10" },
};

export function AccountsManagement() {
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<Account | null>(null);
  const [formData, setFormData] = useState({
    commercial_name: "",
    legal_name: "",
    rfc: "",
    financial_status: "active" as "active" | "delinquent" | "suspended",
    notes: "",
  });

  const { data: accounts } = useQuery({
    queryKey: ["accounts"],
    queryFn: () => accountService.fetchAll(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      editingAccount
        ? accountService.update(editingAccount.id, formData)
        : accountService.create(formData),
    onSuccess: () => {
      toast.success(editingAccount ? "Cuenta actualizada" : "Cuenta creada");
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      queryClient.invalidateQueries({ queryKey: ["account-lookup"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      handleCloseDialog();
    },
    onError: () => {
      toast.error("Error al guardar la cuenta");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => accountService.delete(id),
    onSuccess: () => {
      toast.success("Cuenta eliminada");
      queryClient.invalidateQueries({ queryKey: ["accounts"] });
      queryClient.invalidateQueries({ queryKey: ["account-lookup"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      setIsDeleteDialogOpen(false);
      setDeletingAccount(null);
    },
    onError: () => {
      toast.error("Error al eliminar la cuenta");
    },
  });

  const handleOpenDialog = (account?: Account) => {
    if (account) {
      setEditingAccount(account);
      setFormData({
        commercial_name: account.commercial_name,
        legal_name: account.legal_name || "",
        rfc: account.rfc || "",
        financial_status: account.financial_status,
        notes: account.notes || "",
      });
    } else {
      setEditingAccount(null);
      setFormData({ commercial_name: "", legal_name: "", rfc: "", financial_status: "active", notes: "" });
    }
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingAccount(null);
    setFormData({ commercial_name: "", legal_name: "", rfc: "", financial_status: "active", notes: "" });
  };

  const handleDelete = (account: Account) => {
    setDeletingAccount(account);
    setIsDeleteDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-indigo-400" />
          <h3 className="type-section-title">Cuentas / corporativos</h3>
        </div>
        <Button
          onClick={() => handleOpenDialog()}
          className="w-full bg-indigo-600 text-white hover:bg-indigo-500 sm:w-auto"
        >
          <Plus className="h-4 w-4 mr-2" />
          Nueva Cuenta
        </Button>
      </div>

      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[180px]">Nombre Comercial</TableHead>
              <TableHead className="hidden md:table-cell min-w-[180px]">Razón Social</TableHead>
              <TableHead className="hidden lg:table-cell min-w-[100px]">RFC</TableHead>
              <TableHead className="min-w-[130px]">Estado Financiero</TableHead>
              <TableHead className="text-right min-w-[100px]">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {accounts?.map((account) => {
              const statusConfig = FINANCIAL_STATUS_CONFIG[account.financial_status] || FINANCIAL_STATUS_CONFIG.active;
              return (
                <TableRow key={account.id}>
                  <TableCell className="font-medium">{account.commercial_name}</TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground">
                    {account.legal_name || "—"}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell font-mono text-sm">
                    {account.rfc || "—"}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusConfig.bgColor} ${statusConfig.color}`}
                    >
                      {statusConfig.label}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" onClick={() => handleOpenDialog(account)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(account)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {accounts?.length === 0 && (
        <div className="p-12 text-center">
          <Building2 className="mx-auto h-12 w-12 text-muted-foreground" />
          <h4 className="mt-3 font-medium">No hay cuentas registradas</h4>
          <p className="type-meta mt-1">Crea la primera cuenta para empezar a gestionar sucursales y pólizas</p>
        </div>
      )}

      <Dialog open={isDialogOpen} onOpenChange={handleCloseDialog}>
        <DialogContent className="max-w-lg ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <DialogHeader>
            <DialogTitle>{editingAccount ? "Editar Cuenta" : "Nueva Cuenta"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="account-commercial">Nombre Comercial *</Label>
              <Input
                id="account-commercial"
                value={formData.commercial_name}
                onChange={(e) => setFormData({ ...formData, commercial_name: e.target.value })}
                placeholder="Ej: Acme Corp"
                required
              />
            </div>
            <div>
              <Label htmlFor="account-legal">Razón Social</Label>
              <Input
                id="account-legal"
                value={formData.legal_name}
                onChange={(e) => setFormData({ ...formData, legal_name: e.target.value })}
                placeholder="Ej: Acme Corporation S.A. de C.V."
              />
            </div>
            <div>
              <Label htmlFor="account-rfc">RFC</Label>
              <Input
                id="account-rfc"
                value={formData.rfc}
                onChange={(e) => setFormData({ ...formData, rfc: e.target.value.toUpperCase() })}
                placeholder="Ej: ACM010101XXX"
                maxLength={13}
              />
            </div>
            <div>
              <Label htmlFor="account-financial">Estado Financiero</Label>
              <Select
                value={formData.financial_status}
                onValueChange={(value) => setFormData({ ...formData, financial_status: value as any })}
              >
                <SelectTrigger id="account-financial">
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                  <SelectItem value="active">Activa</SelectItem>
                  <SelectItem value="delinquent">Morosa</SelectItem>
                  <SelectItem value="suspended">Suspendida</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="account-notes">Notas</Label>
              <Input
                id="account-notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Notas internas..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleCloseDialog}>
              Cancelar
            </Button>
            <Button
              onClick={() => createMutation.mutate()}
              disabled={!formData.commercial_name}
              className="bg-indigo-600 text-white hover:bg-indigo-500"
            >
              {editingAccount ? "Actualizar" : "Crear"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar cuenta?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. Se eliminará permanentemente la cuenta "
              {deletingAccount?.commercial_name}" y todas sus sucursales asociadas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deletingAccount && deleteMutation.mutate(deletingAccount.id)}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}