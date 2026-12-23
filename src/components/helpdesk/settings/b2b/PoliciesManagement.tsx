import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Shield, AlertTriangle, CheckCircle, XCircle } from "lucide-react";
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { branchService, policyPlanService, servicePolicyService } from "@/services/b2b";
import { describirErrorCargaPolizas, describirErrorPoliza } from "./policyErrors";
import { toast } from "sonner";
import { ServicePolicy } from "@/types/helpdesk";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { cn } from "@/lib/utils";

const POLICY_STATUS_CONFIG: Record<string, { label: string; color: string; bgColor: string; icon: React.ReactNode }> = {
  active: { label: "Activa", color: "text-green-700", bgColor: "bg-green-100", icon: <CheckCircle className="h-3 w-3" /> },
  expired: { label: "Vencida", color: "text-red-700", bgColor: "bg-red-100", icon: <XCircle className="h-3 w-3" /> },
  pending_renewal: { label: "Por Renovar", color: "text-yellow-700", bgColor: "bg-yellow-100", icon: <AlertTriangle className="h-3 w-3" /> },
};

export function PoliciesManagement() {
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<ServicePolicy | null>(null);
  const [deletingPolicy, setDeletingPolicy] = useState<ServicePolicy | null>(null);
  const [filterBranchId, setFilterBranchId] = useState<string>("all");
  const [formData, setFormData] = useState({
    branch_id: "",
    policy_plan_id: "",
    start_date: format(new Date(), "yyyy-MM-dd"),
    end_date: "",
    status: "pending_renewal" as "active" | "expired" | "pending_renewal",
    auto_renew: false,
    contract_reference: "",
    notes: "",
  });

  const { data: branches } = useQuery({
    queryKey: ["branches"],
    queryFn: () => branchService.fetchAll(),
  });

  const { data: policyPlans } = useQuery({
    queryKey: ["policy-plans"],
    queryFn: () => policyPlanService.fetchAll(),
    staleTime: 3600000,
  });

  // Pólizas de la sucursal filtrada o de todas las sucursales.
  const { data: policies, isError: policiesError } = useQuery({
    queryKey: ["service-policies", filterBranchId],
    queryFn: async () => {
      if (filterBranchId === "all") {
        return servicePolicyService.fetchAll();
      }
      return servicePolicyService.fetchByBranch(filterBranchId);
    },
  });

  const createMutation = useMutation({
    mutationFn: () => {
      // "" en end_date significa "indefinida": se envía null a la columna DATE
      const payload = { ...formData, end_date: formData.end_date || null };
      return editingPolicy
        ? servicePolicyService.update(editingPolicy.id, payload)
        : servicePolicyService.create(payload);
    },
    onSuccess: () => {
      toast.success(editingPolicy ? "Póliza actualizada" : "Póliza creada");
      queryClient.invalidateQueries({ queryKey: ["service-policies"] });
      handleCloseDialog();
    },
    onError: (error) => {
      toast.error(describirErrorPoliza(error, "guardar"));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => servicePolicyService.delete(id),
    onSuccess: () => {
      toast.success("Póliza eliminada");
      queryClient.invalidateQueries({ queryKey: ["service-policies"] });
      setIsDeleteDialogOpen(false);
      setDeletingPolicy(null);
    },
    onError: (error) => {
      toast.error(describirErrorPoliza(error, "eliminar"));
    },
  });

  const handleOpenDialog = (policy?: ServicePolicy) => {
    if (policy) {
      setEditingPolicy(policy);
      setFormData({
        branch_id: policy.branch_id,
        policy_plan_id: policy.policy_plan_id,
        start_date: policy.start_date ? format(parseISO(policy.start_date), "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"),
        end_date: policy.end_date ? format(parseISO(policy.end_date), "yyyy-MM-dd") : "",
        status: policy.status,
        auto_renew: policy.auto_renew,
        contract_reference: policy.contract_reference || "",
        notes: policy.notes || "",
      });
    } else {
      setEditingPolicy(null);
      setFormData({
        branch_id: filterBranchId !== "all" ? filterBranchId : "",
        policy_plan_id: "",
        start_date: format(new Date(), "yyyy-MM-dd"),
        end_date: "",
        status: "pending_renewal",
        auto_renew: false,
        contract_reference: "",
        notes: "",
      });
    }
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingPolicy(null);
    setFormData({
      branch_id: "",
      policy_plan_id: "",
      start_date: format(new Date(), "yyyy-MM-dd"),
      end_date: "",
      status: "pending_renewal",
      auto_renew: false,
      contract_reference: "",
      notes: "",
    });
  };

  const handleDelete = (policy: ServicePolicy) => {
    setDeletingPolicy(policy);
    setIsDeleteDialogOpen(true);
  };

  const getBranchName = (branchId: string) => {
    return branches?.find((b) => b.id === branchId)?.name || "—";
  };

  const getAccountName = (branchId: string) => {
    const branch = branches?.find((b) => b.id === branchId);
    return branch?.accounts?.commercial_name || "—";
  };

  /**
   * Nombre del plan. La lista de `policyPlans` solo trae planes ACTIVOS, así
   * que una póliza con plan desactivado caería en "—". Se usa el plan que
   * viene en el join de la propia póliza como respaldo para no perderlo de
   * vista (además se marca como inactivo en la fila).
   */
  const getPlanName = (policy: ServicePolicy): string => {
    const fromList = policyPlans?.find((p) => p.id === policy.policy_plan_id)?.name;
    if (fromList) return fromList;
    return policy.policy_plans?.name || "Plan desconocido";
  };

  const getPlanColor = (policy: ServicePolicy): string => {
    const fromList = policyPlans?.find((p) => p.id === policy.policy_plan_id)?.color_hex;
    if (fromList) return fromList;
    return policy.policy_plans?.color_hex || "#6B7280";
  };

  /** El plan de la póliza está desactivado (o invisible por permisos). */
  const isPlanInactive = (policy: ServicePolicy): boolean => {
    const plan = policyPlans?.find((p) => p.id === policy.policy_plan_id);
    if (plan) return !plan.is_active;
    // Sin el plan en la lista de activos: si el join lo trajo, está inactivo.
    return !!policy.policy_plans && !policy.policy_plans.is_active;
  };

  const isPolicyExpired = (policy: ServicePolicy) => {
    if (!policy.end_date) return false;
    return new Date(policy.end_date) < new Date();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-primary" />
          <h3 className="type-section-title">Pólizas de servicio / SLAs</h3>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <Select value={filterBranchId} onValueChange={setFilterBranchId}>
            <SelectTrigger className="w-full sm:w-[250px]">
              <SelectValue placeholder="Filtrar por sucursal..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las sucursales</SelectItem>
              {branches?.map((branch) => (
                <SelectItem key={branch.id} value={branch.id}>
                  {branch.name} ({branch.accounts?.commercial_name})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={() => handleOpenDialog()} className="w-full sm:w-auto">
            <Plus className="h-4 w-4 mr-2" />
            Nueva Póliza
          </Button>
        </div>
      </div>

      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[150px]">Plan</TableHead>
              <TableHead className="hidden md:table-cell min-w-[150px]">Sucursal</TableHead>
              <TableHead className="hidden lg:table-cell min-w-[150px]">Cuenta</TableHead>
              <TableHead className="min-w-[120px]">Vigencia</TableHead>
              <TableHead className="min-w-[120px]">Estado</TableHead>
              <TableHead className="hidden xl:table-cell">Contrato</TableHead>
              <TableHead className="text-right min-w-[100px]">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {policies?.map((policy) => {
              const statusConfig = POLICY_STATUS_CONFIG[policy.status] || POLICY_STATUS_CONFIG.pending_renewal;
              const planColor = getPlanColor(policy);
              const expired = isPolicyExpired(policy);
              const showExpiredBadge = expired && policy.status !== "expired";
              const planInactive = isPlanInactive(policy);

              return (
                <TableRow key={policy.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: planColor }}
                      />
                      <span className="font-medium">{getPlanName(policy)}</span>
                      {planInactive && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700">
                          <AlertTriangle className="h-3 w-3" />
                          Plan inactivo
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{getBranchName(policy.branch_id)}</TableCell>
                  <TableCell className="hidden lg:table-cell text-muted-foreground">
                    {getAccountName(policy.branch_id)}
                  </TableCell>
                  <TableCell className="font-mono text-sm">
                    {format(parseISO(policy.start_date), "dd/MM/yyyy", { locale: es })}
                    {policy.end_date && (
                      <span className="mx-1 text-muted-foreground">→</span>
                    )}
                    {policy.end_date ? (
                      format(parseISO(policy.end_date), "dd/MM/yyyy", { locale: es })
                    ) : (
                      <span className="text-muted-foreground">Indefinida</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Popover>
                      <PopoverTrigger asChild>
                        <span className={cn(
                          "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium cursor-pointer",
                          statusConfig.bgColor,
                          statusConfig.color
                        )}>
                          {statusConfig.icon}
                          {statusConfig.label}
                        </span>
                      </PopoverTrigger>
                      <PopoverContent className="w-48" align="start">
                        <div className="flex flex-col">
                          {(["active", "expired", "pending_renewal"] as const).map((s) => {
                            const cfg = POLICY_STATUS_CONFIG[s];
                            return (
                              <Button
                                key={s}
                                variant={policy.status === s ? "secondary" : "ghost"}
                                size="sm"
                                className="justify-start h-8"
                                onClick={() => {
                                  // We'd need a mutation here to update status
                                  // For now just show current status
                                }}
                                disabled
                              >
                                <span className={`h-2 w-2 rounded-full ${cfg.bgColor.replace("bg-", "bg-")} mr-2`} />
                                {cfg.label}
                              </Button>
                            );
                          })}
                        </div>
                      </PopoverContent>
                    </Popover>
                    {showExpiredBadge && (
                      <span className="ml-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">
                        <XCircle className="h-3 w-3" />
                        Vencida
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="hidden xl:table-cell text-muted-foreground text-sm">
                    {policy.contract_reference || "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" onClick={() => handleOpenDialog(policy)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(policy)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {policiesError && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-6 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-destructive" />
          <h4 className="mt-2 font-medium">No se pudieron cargar las pólizas</h4>
          <p className="type-meta mt-1">{describirErrorCargaPolizas(policiesError)}</p>
        </div>
      )}

      {!policiesError && policies?.length === 0 && (
        <div className="p-12 text-center">
          <Shield className="mx-auto h-12 w-12 text-muted-foreground" />
          <h4 className="mt-3 font-medium">No hay pólizas registradas</h4>
          <p className="type-meta mt-1">
            {filterBranchId === "all"
              ? "Asigna pólizas a las sucursales para definir SLAs"
              : "Esta sucursal no tiene póliza asignada"}
          </p>
        </div>
      )}

      <Dialog open={isDialogOpen} onOpenChange={handleCloseDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>{editingPolicy ? "Editar Póliza" : "Nueva Póliza"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 overflow-y-auto pr-4 flex-1">
            <div>
              <Label htmlFor="policy-branch">Sucursal *</Label>
              <Select
                value={formData.branch_id}
                onValueChange={(value) => setFormData({ ...formData, branch_id: value })}
                disabled={!!editingPolicy}
              >
                <SelectTrigger id="policy-branch">
                  <SelectValue placeholder="Seleccionar sucursal" />
                </SelectTrigger>
                <SelectContent>
                  {branches?.map((branch) => (
                    <SelectItem key={branch.id} value={branch.id}>
                      {branch.name} ({branch.accounts?.commercial_name})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="policy-plan">Plan de Póliza *</Label>
              <Select
                value={formData.policy_plan_id}
                onValueChange={(value) => setFormData({ ...formData, policy_plan_id: value })}
              >
                <SelectTrigger id="policy-plan">
                  <SelectValue placeholder="Seleccionar plan" />
                </SelectTrigger>
                <SelectContent>
                  {policyPlans?.map((plan) => (
                    <SelectItem key={plan.id} value={plan.id}>
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: plan.color_hex }}
                        />
                        <span>{plan.name}</span>
                        <span className="text-xs text-muted-foreground">
                          SLA: {plan.sla_response_minutes} min | Peso: {plan.priority_weight}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label htmlFor="policy-start">Fecha Inicio *</Label>
                <Input
                  id="policy-start"
                  type="date"
                  value={formData.start_date}
                  onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label htmlFor="policy-end">Fecha Fin</Label>
                <Input
                  id="policy-end"
                  type="date"
                  value={formData.end_date}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                  placeholder="Opcional (indefinida si vacío)"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="policy-status">Estado</Label>
              <Select
                value={formData.status}
                onValueChange={(value) => setFormData({ ...formData, status: value as any })}
              >
                <SelectTrigger id="policy-status">
                  <SelectValue placeholder="Seleccionar" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending_renewal">
                    <span className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-yellow-500" />
                      Por Renovar
                    </span>
                  </SelectItem>
                  <SelectItem value="active">
                    <span className="flex items-center gap-2">
                      <CheckCircle className="h-4 w-4 text-green-500" />
                      Activa
                    </span>
                  </SelectItem>
                  <SelectItem value="expired">
                    <span className="flex items-center gap-2">
                      <XCircle className="h-4 w-4 text-red-500" />
                      Vencida
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Input
                id="policy-auto-renew"
                type="checkbox"
                checked={formData.auto_renew}
                onChange={(e) => setFormData({ ...formData, auto_renew: e.target.checked })}
              />
              <Label htmlFor="policy-auto-renew" className="cursor-pointer">
                Renovación automática
              </Label>
            </div>
            <div>
              <Label htmlFor="policy-contract">Referencia de Contrato</Label>
              <Input
                id="policy-contract"
                value={formData.contract_reference}
                onChange={(e) => setFormData({ ...formData, contract_reference: e.target.value })}
                placeholder="Nº contrato, orden de compra, etc."
              />
            </div>
            <div>
              <Label htmlFor="policy-notes">Notas</Label>
              <Input
                id="policy-notes"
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
              disabled={!formData.branch_id || !formData.policy_plan_id || !formData.start_date}
            >
              {editingPolicy ? "Actualizar" : "Crear"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar póliza?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. Se eliminará permanentemente la póliza de "
              {deletingPolicy ? `${getPlanName(deletingPolicy)} en ${getBranchName(deletingPolicy.branch_id)}` : ""}".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deletingPolicy && deleteMutation.mutate(deletingPolicy.id)}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}