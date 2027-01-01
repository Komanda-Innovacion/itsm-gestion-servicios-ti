import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Shield, AlertTriangle, CheckCircle, XCircle, CalendarDays, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
  active: { label: "Activa", color: "text-emerald-300", bgColor: "bg-emerald-500/10", icon: <CheckCircle className="h-3 w-3" /> },
  expired: { label: "Vencida", color: "text-rose-300", bgColor: "bg-rose-500/10", icon: <XCircle className="h-3 w-3" /> },
  pending_renewal: { label: "Por Renovar", color: "text-amber-300", bgColor: "bg-amber-500/10", icon: <AlertTriangle className="h-3 w-3" /> },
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

  const selectedPlan = policyPlans?.find((p) => p.id === formData.policy_plan_id);
  const canSubmit =
    !!formData.branch_id &&
    !!formData.policy_plan_id &&
    !!formData.start_date &&
    !createMutation.isPending;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    createMutation.mutate();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-indigo-400" />
          <h3 className="type-section-title">Pólizas de servicio / SLAs</h3>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <Select value={filterBranchId} onValueChange={setFilterBranchId}>
            <SelectTrigger className="w-full sm:w-[250px]">
              <SelectValue placeholder="Filtrar por sucursal..." />
            </SelectTrigger>
            <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
              <SelectItem value="all">Todas las sucursales</SelectItem>
              {branches?.map((branch) => (
                <SelectItem key={branch.id} value={branch.id}>
                  {branch.name} ({branch.accounts?.commercial_name})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            onClick={() => handleOpenDialog()}
            className="w-full bg-indigo-600 text-white hover:bg-indigo-500 sm:w-auto"
          >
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
                        <span className="inline-flex items-center gap-1 rounded bg-white/[0.05] px-1.5 py-0.5 text-xs font-medium text-slate-400">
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
                      <PopoverContent className="w-48 ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60" align="start">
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
                      <span className="ml-2 inline-flex items-center gap-1 rounded bg-rose-500/10 px-1.5 py-0.5 text-xs font-medium text-rose-300">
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
        <DialogContent className="flex max-h-[90dvh] max-w-xl flex-col gap-0 overflow-hidden p-0 ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <DialogHeader className="border-b px-6 py-4 pr-12">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-300">
                <Shield className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <DialogTitle>{editingPolicy ? "Editar Póliza" : "Nueva Póliza"}</DialogTitle>
                <DialogDescription className="mt-1">
                  {editingPolicy
                    ? "Actualiza el plan, la vigencia o el estado de la póliza."
                    : "Asigna una póliza con su plan SLA y vigencia a una sucursal."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              <div className="space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Asignación
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor="policy-branch">
                    Sucursal <span className="text-destructive">*</span>
                  </Label>
                  <Select
                    value={formData.branch_id}
                    onValueChange={(value) => setFormData({ ...formData, branch_id: value })}
                    disabled={!!editingPolicy}
                  >
                    <SelectTrigger id="policy-branch">
                      <SelectValue placeholder="Seleccionar sucursal" />
                    </SelectTrigger>
                    <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                      {branches?.map((branch) => (
                        <SelectItem key={branch.id} value={branch.id}>
                          {branch.name} ({branch.accounts?.commercial_name})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="policy-plan">
                    Plan de Póliza <span className="text-destructive">*</span>
                  </Label>
                  <Select
                    value={formData.policy_plan_id}
                    onValueChange={(value) => setFormData({ ...formData, policy_plan_id: value })}
                  >
                    <SelectTrigger id="policy-plan">
                      <SelectValue placeholder="Seleccionar plan" />
                    </SelectTrigger>
                    <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                      {policyPlans?.map((plan) => (
                        <SelectItem key={plan.id} value={plan.id}>
                          <span className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: plan.color_hex }}
                            />
                            <span>{plan.name}</span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedPlan && (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: selectedPlan.color_hex }}
                        />
                        {selectedPlan.name}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        SLA de respuesta:{" "}
                        <span className="font-medium text-foreground">
                          {selectedPlan.sla_response_minutes} min
                        </span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Peso de prioridad:{" "}
                        <span className="font-medium text-foreground">
                          {selectedPlan.priority_weight}
                        </span>
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <CalendarDays className="h-3.5 w-3.5" />
                  Vigencia y estado
                </p>
                <div className="grid items-start gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="policy-start">
                      Fecha Inicio <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="policy-start"
                      type="date"
                      value={formData.start_date}
                      onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="policy-end">Fecha Fin</Label>
                    <Input
                      id="policy-end"
                      type="date"
                      value={formData.end_date}
                      onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                    />
                    <p className="text-xs text-muted-foreground">
                      Déjala vacía si la póliza es indefinida.
                    </p>
                  </div>
                </div>
                <div className="grid items-start gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="policy-status">Estado</Label>
                    <Select
                      value={formData.status}
                      onValueChange={(value) =>
                        setFormData({
                          ...formData,
                          status: value as "active" | "expired" | "pending_renewal",
                        })
                      }
                    >
                      <SelectTrigger id="policy-status">
                        <SelectValue placeholder="Seleccionar" />
                      </SelectTrigger>
                      <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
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
                  <div className="flex items-start justify-between gap-3 rounded-md border bg-muted/30 p-3">
                    <div className="min-w-0 space-y-1">
                      <Label
                        htmlFor="policy-auto-renew"
                        className="flex cursor-pointer items-center gap-1.5"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
                        Renovación automática
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        Renueva la póliza al llegar su fecha de fin.
                      </p>
                    </div>
                    <Switch
                      id="policy-auto-renew"
                      checked={formData.auto_renew}
                      className="data-[state=checked]:bg-indigo-600"
                      onCheckedChange={(checked) =>
                        setFormData({ ...formData, auto_renew: checked })
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Referencias
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor="policy-contract">Referencia de Contrato</Label>
                  <Input
                    id="policy-contract"
                    value={formData.contract_reference}
                    onChange={(e) => setFormData({ ...formData, contract_reference: e.target.value })}
                    placeholder="Nº contrato, orden de compra, etc."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="policy-notes">Notas</Label>
                  <Textarea
                    id="policy-notes"
                    rows={2}
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Notas internas..."
                  />
                </div>
              </div>
            </div>

            <DialogFooter className="border-t px-6 py-4 gap-2 sm:gap-2">
              <Button type="button" variant="outline" onClick={handleCloseDialog}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={!canSubmit}
                className="bg-indigo-600 text-white hover:bg-indigo-500"
              >
                {createMutation.isPending
                  ? "Guardando..."
                  : editingPolicy
                    ? "Actualizar"
                    : "Crear"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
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
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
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