import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Building, Search, CheckCircle, XCircle, AlertTriangle } from "lucide-react";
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
import { branchService, accountService } from "@/services/b2b";
import { toast } from "sonner";
import { Branch, Account } from "@/types/helpdesk";

const OPERATIONAL_STATUS_CONFIG: Record<string, { label: string; color: string; bgColor: string; icon: React.ReactNode }> = {
  production: { label: "Producción", color: "text-emerald-300", bgColor: "bg-emerald-500/10", icon: <CheckCircle className="h-3 w-3" /> },
  implementation: { label: "Implementación", color: "text-sky-300", bgColor: "bg-sky-500/10", icon: <AlertTriangle className="h-3 w-3" /> },
  inactive: { label: "Inactiva", color: "text-slate-400", bgColor: "bg-white/[0.05]", icon: <XCircle className="h-3 w-3" /> },
};

const TIMEZONES = [
  "America/Mexico_City",
  "America/Cancun",
  "America/Monterrey",
  "America/Hermosillo",
  "America/Mazatlan",
  "America/Tijuana",
  "America/Bogota",
  "America/Lima",
  "America/Santiago",
  "America/Buenos_Aires",
  "America/Caracas",
  "UTC",
];

export function BranchesManagement() {
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [deletingBranch, setDeletingBranch] = useState<Branch | null>(null);
  const [filterAccountId, setFilterAccountId] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [formData, setFormData] = useState({
    account_id: "",
    name: "",
    timezone: "America/Mexico_City",
    operational_status: "implementation" as "implementation" | "production" | "inactive",
    address: "",
    phone: "",
    email: "",
    notes: "",
  });

  const { data: branches } = useQuery({
    queryKey: ["branches", filterAccountId],
    queryFn: () => branchService.fetchAll(),
  });

  const { data: accounts } = useQuery({
    queryKey: ["accounts"],
    queryFn: () => accountService.fetchAll(),
    staleTime: 3600000,
  });

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredBranches = (branches ?? []).filter((branch) => {
    if (filterAccountId !== "all" && branch.account_id !== filterAccountId) return false;
    if (!normalizedSearch) return true;
    return [branch.name, branch.address, branch.timezone, branch.phone, branch.email, branch.notes]
      .filter(Boolean)
      .some((value) => value!.toLowerCase().includes(normalizedSearch));
  });

  const createMutation = useMutation({
    mutationFn: () =>
      editingBranch
        ? branchService.update(editingBranch.id, formData)
        : branchService.create(formData),
    onSuccess: () => {
      toast.success(editingBranch ? "Sucursal actualizada" : "Sucursal creada");
      queryClient.invalidateQueries({ queryKey: ["branches"] });
      queryClient.invalidateQueries({ queryKey: ["branches-by-account"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["accessible-branches"] });
      handleCloseDialog();
    },
    onError: () => {
      toast.error("Error al guardar la sucursal");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => branchService.delete(id),
    onSuccess: () => {
      toast.success("Sucursal eliminada");
      queryClient.invalidateQueries({ queryKey: ["branches"] });
      queryClient.invalidateQueries({ queryKey: ["branches-by-account"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["accessible-branches"] });
      setIsDeleteDialogOpen(false);
      setDeletingBranch(null);
    },
    onError: () => {
      toast.error("Error al eliminar la sucursal");
    },
  });

  const handleOpenDialog = (branch?: Branch) => {
    if (branch) {
      setEditingBranch(branch);
      setFormData({
        account_id: branch.account_id,
        name: branch.name,
        timezone: branch.timezone,
        operational_status: branch.operational_status,
        address: branch.address || "",
        phone: branch.phone || "",
        email: branch.email || "",
        notes: branch.notes || "",
      });
    } else {
      setEditingBranch(null);
      setFormData({
        account_id: filterAccountId !== "all" ? filterAccountId : "",
        name: "",
        timezone: "America/Mexico_City",
        operational_status: "implementation",
        address: "",
        phone: "",
        email: "",
        notes: "",
      });
    }
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingBranch(null);
    setFormData({
      account_id: "",
      name: "",
      timezone: "America/Mexico_City",
      operational_status: "implementation",
      address: "",
      phone: "",
      email: "",
      notes: "",
    });
  };

  const handleDelete = (branch: Branch) => {
    setDeletingBranch(branch);
    setIsDeleteDialogOpen(true);
  };

  const getAccountName = (accountId: string) => {
    return accounts?.find((a) => a.id === accountId)?.commercial_name || "—";
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <div className="flex items-center gap-2">
          <Building className="h-5 w-5 text-indigo-400" />
          <h3 className="type-section-title">Sucursales / unidades de negocio</h3>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Buscar sucursal..."
              className="h-9 rounded-lg border-white/[0.08] bg-white/[0.03] pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
              aria-label="Buscar sucursal"
            />
          </div>
          <Select value={filterAccountId} onValueChange={setFilterAccountId}>
            <SelectTrigger className="h-9 w-full sm:w-[200px]">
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
            Nueva Sucursal
          </Button>
        </div>
      </div>

      <div className="rounded-md border overflow-hidden">
        <Table className="w-full table-fixed text-xs">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[17%] whitespace-nowrap px-2 py-2">Sucursal</TableHead>
              <TableHead className="hidden w-[15%] whitespace-nowrap px-2 py-2 md:table-cell">Cuenta</TableHead>
              <TableHead className="hidden w-[21%] whitespace-nowrap px-2 py-2 lg:table-cell">Zona Horaria</TableHead>
              <TableHead className="w-[18%] whitespace-nowrap px-2 py-2">Estado Operativo</TableHead>
              <TableHead className="hidden w-[15%] px-2 py-2 xl:table-cell">Dirección</TableHead>
              <TableHead className="w-[14%] whitespace-nowrap px-2 py-2 text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredBranches.map((branch) => {
              const statusConfig = OPERATIONAL_STATUS_CONFIG[branch.operational_status] || OPERATIONAL_STATUS_CONFIG.implementation;
              return (
                <TableRow key={branch.id}>
                  <TableCell className="truncate px-2 py-2 font-medium" title={branch.name}>
                    {branch.name}
                  </TableCell>
                  <TableCell
                    className="hidden truncate px-2 py-2 text-muted-foreground md:table-cell"
                    title={getAccountName(branch.account_id)}
                  >
                    {getAccountName(branch.account_id)}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap px-2 py-2 font-mono text-[11px] lg:table-cell">
                    {branch.timezone}
                  </TableCell>
                  <TableCell className="whitespace-nowrap px-2 py-2">
                    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-medium ${statusConfig.bgColor} ${statusConfig.color}`}>
                      {statusConfig.icon}
                      {statusConfig.label}
                    </span>
                  </TableCell>
                  <TableCell
                    className="hidden max-w-[220px] truncate px-2 py-2 text-muted-foreground xl:table-cell"
                    title={branch.address || undefined}
                  >
                    {branch.address || "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap px-2 py-2 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 px-0"
                      onClick={() => handleOpenDialog(branch)}
                      aria-label={`Editar sucursal ${branch.name}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 px-0"
                      onClick={() => handleDelete(branch)}
                      aria-label={`Eliminar sucursal ${branch.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {filteredBranches.length === 0 && (
        <div className="p-12 text-center">
          <Building className="mx-auto h-12 w-12 text-muted-foreground" />
          <h4 className="mt-3 font-medium">
            {normalizedSearch ? "Sin resultados para tu búsqueda" : "No hay sucursales registradas"}
          </h4>
          <p className="type-meta mt-1">
            {normalizedSearch
              ? `No se encontraron sucursales que coincidan con “${searchTerm.trim()}”.`
              : filterAccountId === "all"
                ? "Crea la primera sucursal para empezar a gestionar pólizas"
                : "Esta cuenta no tiene sucursales aún"}
          </p>
        </div>
      )}

      <Dialog open={isDialogOpen} onOpenChange={handleCloseDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] flex flex-col ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <DialogHeader>
            <DialogTitle>{editingBranch ? "Editar Sucursal" : "Nueva Sucursal"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 overflow-y-auto pr-4 flex-1">
            <div>
              <Label htmlFor="branch-account">Cuenta *</Label>
              <Select
                value={formData.account_id}
                onValueChange={(value) => setFormData({ ...formData, account_id: value })}
                disabled={!!editingBranch}
              >
                <SelectTrigger id="branch-account">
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
            <div>
              <Label htmlFor="branch-name">Nombre de la Sucursal *</Label>
              <Input
                id="branch-name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Ej: Sucursal Centro, Planta Norte, Oficina CDMX"
                required
              />
            </div>
            <div>
              <Label htmlFor="branch-timezone">Zona Horaria</Label>
              <Select
                value={formData.timezone}
                onValueChange={(value) => setFormData({ ...formData, timezone: value })}
              >
                <SelectTrigger id="branch-timezone">
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                  {TIMEZONES.map((tz) => (
                    <SelectItem key={tz} value={tz}>
                      {tz}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="branch-status">Estado Operativo</Label>
              <Select
                value={formData.operational_status}
                onValueChange={(value) => setFormData({ ...formData, operational_status: value as any })}
              >
                <SelectTrigger id="branch-status">
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                  <SelectItem value="implementation">
                    <span className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-blue-500" />
                      Implementación
                    </span>
                  </SelectItem>
                  <SelectItem value="production">
                    <span className="flex items-center gap-2">
                      <CheckCircle className="h-4 w-4 text-green-500" />
                      Producción
                    </span>
                  </SelectItem>
                  <SelectItem value="inactive">
                    <span className="flex items-center gap-2">
                      <XCircle className="h-4 w-4 text-gray-500" />
                      Inactiva
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="branch-address">Dirección</Label>
              <Textarea
                id="branch-address"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Dirección completa de la sucursal"
                rows={2}
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label htmlFor="branch-phone">Teléfono</Label>
                <Input
                  id="branch-phone"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="Ej: +52 55 1234 5678"
                />
              </div>
              <div>
                <Label htmlFor="branch-email">Email</Label>
                <Input
                  id="branch-email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="contacto@sucursal.com"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="branch-notes">Notas</Label>
              <Textarea
                id="branch-notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Notas internas..."
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleCloseDialog}>
              Cancelar
            </Button>
            <Button
              onClick={() => createMutation.mutate()}
              disabled={!formData.name || !formData.account_id}
              className="bg-indigo-600 text-white hover:bg-indigo-500"
            >
              {editingBranch ? "Actualizar" : "Crear"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar sucursal?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. Se eliminará permanentemente la sucursal "
              {deletingBranch?.name}" y su póliza asociada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deletingBranch && deleteMutation.mutate(deletingBranch.id)}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}