import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  Plus,
  Pencil,
  Trash2,
  Shield,
  ShieldCheck,
  Briefcase,
  Clock,
  HardHat,
  Crown,
  Star,
  Zap,
  BadgeCheck,
  Eye,
  EyeOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Badge } from "@/components/ui/badge";
import { policyPlanService } from "@/services/b2b";
import { toast } from "sonner";
import { PolicyPlan } from "@/types/helpdesk";
import { cn } from "@/lib/utils";

const ICON_OPTIONS: { value: string; label: string; icon: React.ReactNode }[] = [
  { value: "", label: "Sin icono", icon: <Shield className="h-4 w-4" /> },
  { value: "shield-check", label: "Escudo verificado", icon: <ShieldCheck className="h-4 w-4" /> },
  { value: "briefcase", label: "Portafolio", icon: <Briefcase className="h-4 w-4" /> },
  { value: "clock", label: "Reloj", icon: <Clock className="h-4 w-4" /> },
  { value: "hard-hat", label: "Casco", icon: <HardHat className="h-4 w-4" /> },
  { value: "crown", label: "Corona", icon: <Crown className="h-4 w-4" /> },
  { value: "star", label: "Estrella", icon: <Star className="h-4 w-4" /> },
  { value: "zap", label: "Rayo", icon: <Zap className="h-4 w-4" /> },
  { value: "badge-check", label: "Insignia", icon: <BadgeCheck className="h-4 w-4" /> },
];

function PlanIcon({ iconName, className }: { iconName?: string; className?: string }) {
  const found = ICON_OPTIONS.find((o) => o.value === iconName);
  return <span className={cn("inline-flex", className)}>{found?.icon ?? <Shield className="h-4 w-4" />}</span>;
}

const EMPTY_FORM = {
  code: "",
  name: "",
  description: "",
  priority_weight: 10,
  sla_response_minutes: 480,
  sla_resolution_hours: 24,
  color_hex: "#6B7280",
  icon_name: "",
  sort_order: 0,
  is_active: true,
};

export function PolicyPlansManagement() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PolicyPlan | null>(null);
  const [deletingPlan, setDeletingPlan] = useState<PolicyPlan | null>(null);
  const [formData, setFormData] = useState(EMPTY_FORM);

  const { data: plans, refetch } = useQuery({
    queryKey: ["policy-plans-all"],
    queryFn: () => policyPlanService.fetchAll(false),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      editingPlan
        ? policyPlanService.update(editingPlan.id, formData)
        : policyPlanService.create(formData),
    onSuccess: () => {
      toast.success(editingPlan ? "Plan actualizado" : "Plan creado");
      refetch();
      handleCloseDialog();
    },
    onError: (e) => {
      const msg = e instanceof Error ? e.message : "";
      toast.error(
        msg.includes("duplicate") || msg.includes("unique")
          ? "Ya existe un plan con ese código"
          : "Error al guardar el plan"
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => policyPlanService.delete(id),
    onSuccess: () => {
      toast.success("Plan eliminado");
      refetch();
      setIsDeleteDialogOpen(false);
      setDeletingPlan(null);
    },
    onError: () => {
      toast.error("No se puede eliminar: el plan está en uso por pólizas. Desactívalo en su lugar.");
    },
  });

  const handleOpenDialog = (plan?: PolicyPlan) => {
    if (plan) {
      setEditingPlan(plan);
      setFormData({
        code: plan.code,
        name: plan.name,
        description: plan.description || "",
        priority_weight: plan.priority_weight,
        sla_response_minutes: plan.sla_response_minutes,
        sla_resolution_hours: plan.sla_resolution_hours,
        color_hex: plan.color_hex || "#6B7280",
        icon_name: plan.icon_name || "",
        sort_order: plan.sort_order,
        is_active: plan.is_active,
      });
    } else {
      setEditingPlan(null);
      setFormData({ ...EMPTY_FORM, sort_order: (plans?.length ?? 0) + 1 });
    }
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingPlan(null);
    setFormData(EMPTY_FORM);
  };

  const handleCodeChange = (value: string) => {
    const normalized = value.toLowerCase().replace(/[\s-]+/g, "_").replace(/[^a-z0-9_]/g, "");
    setFormData({ ...formData, code: normalized });
  };

  const isValid =
    formData.name.trim() !== "" &&
    formData.code.trim() !== "" &&
    formData.priority_weight >= 0 &&
    formData.sla_response_minutes >= 0 &&
    formData.sla_resolution_hours >= 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-center">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-indigo-400" />
          <div>
            <h3 className="type-section-title">Planes de póliza</h3>
            <p className="type-meta">
              Catálogo de niveles comerciales: peso de prioridad, SLAs y color del badge
            </p>
          </div>
        </div>
        <Button
          onClick={() => handleOpenDialog()}
          className="w-full bg-indigo-600 text-white hover:bg-indigo-500 sm:w-auto"
        >
          <Plus className="h-4 w-4 mr-2" />
          Nuevo Plan
        </Button>
      </div>

      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[200px]">Plan</TableHead>
              <TableHead className="min-w-[90px]">Peso</TableHead>
              <TableHead className="hidden sm:table-cell min-w-[130px]">SLA Respuesta</TableHead>
              <TableHead className="hidden md:table-cell min-w-[130px]">SLA Resolución</TableHead>
              <TableHead className="hidden lg:table-cell min-w-[80px]">Orden</TableHead>
              <TableHead className="min-w-[110px]">Estado</TableHead>
              <TableHead className="text-right min-w-[100px]">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {plans?.map((plan) => (
              <TableRow key={plan.id} className={cn(!plan.is_active && "opacity-60")}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border"
                      style={{
                        backgroundColor: `${plan.color_hex}20`,
                        color: plan.color_hex,
                        borderColor: plan.color_hex,
                      }}
                    >
                      <PlanIcon iconName={plan.icon_name} />
                    </span>
                    <div className="min-w-0">
                      <span className="font-medium">{plan.name}</span>
                      <span className="block text-muted-foreground type-data">{plan.code}</span>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant="secondary">{plan.priority_weight}</Badge>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  {plan.sla_response_minutes} min
                </TableCell>
                <TableCell className="hidden md:table-cell">{plan.sla_resolution_hours} h</TableCell>
                <TableCell className="hidden lg:table-cell">{plan.sort_order}</TableCell>
                <TableCell>
                  {plan.is_active ? (
                    <Badge
                      variant="outline"
                      className="gap-1 border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                    >
                      <Eye className="h-3 w-3" /> Activo
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="gap-1 border-white/10 bg-white/[0.04] text-slate-400"
                    >
                      <EyeOff className="h-3 w-3" /> Inactivo
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" onClick={() => handleOpenDialog(plan)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => { setDeletingPlan(plan); setIsDeleteDialogOpen(true); }}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {plans?.length === 0 && (
        <div className="p-12 text-center">
          <Shield className="mx-auto h-12 w-12 text-muted-foreground" />
          <h4 className="mt-3 font-medium">No hay planes registrados</h4>
          <p className="type-meta mt-1">Crea el primer plan para poder asignar pólizas a las sucursales</p>
        </div>
      )}

      <Dialog open={isDialogOpen} onOpenChange={handleCloseDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] flex flex-col ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <DialogHeader>
            <DialogTitle>{editingPlan ? "Editar Plan" : "Nuevo Plan de Póliza"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 overflow-y-auto pr-4 flex-1">
            <div className="flex items-center gap-3 rounded-md border p-3">
              <span
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border"
                style={{
                  backgroundColor: `${formData.color_hex}20`,
                  color: formData.color_hex,
                  borderColor: formData.color_hex,
                }}
              >
                <PlanIcon iconName={formData.icon_name} />
              </span>
              <div>
                <p className="text-sm font-medium">{formData.name || "Nombre del plan"}</p>
                <p className="type-meta">
                  Vista previa del badge · Peso {formData.priority_weight} · SLA respuesta {formData.sla_response_minutes} min
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label htmlFor="plan-code">Código *</Label>
                <Input
                  id="plan-code"
                  value={formData.code}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  placeholder="Ej: premium"
                  disabled={!!editingPlan}
                  required
                />
                <p className="type-meta mt-1">Identificador único (minúsculas, sin espacios). No editable tras crear.</p>
              </div>
              <div>
                <Label htmlFor="plan-name">Nombre visible *</Label>
                <Input
                  id="plan-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Ej: Premium 24/7"
                  required
                />
              </div>
            </div>
            <div>
              <Label htmlFor="plan-description">Descripción</Label>
              <Textarea
                id="plan-description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Cobertura y condiciones del plan..."
                rows={2}
              />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <Label htmlFor="plan-weight">Peso prioridad *</Label>
                <Input
                  id="plan-weight"
                  type="number"
                  min={0}
                  max={100}
                  value={formData.priority_weight}
                  onChange={(e) => setFormData({ ...formData, priority_weight: Number(e.target.value) })}
                />
                <p className="type-meta mt-1">0–100 (VIP=100)</p>
              </div>
              <div>
                <Label htmlFor="plan-sla-resp">SLA respuesta (min) *</Label>
                <Input
                  id="plan-sla-resp"
                  type="number"
                  min={0}
                  value={formData.sla_response_minutes}
                  onChange={(e) => setFormData({ ...formData, sla_response_minutes: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label htmlFor="plan-sla-res">SLA resolución (h)</Label>
                <Input
                  id="plan-sla-res"
                  type="number"
                  min={0}
                  value={formData.sla_resolution_hours}
                  onChange={(e) => setFormData({ ...formData, sla_resolution_hours: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label htmlFor="plan-color">Color del badge</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="plan-color"
                    type="color"
                    value={formData.color_hex}
                    onChange={(e) => setFormData({ ...formData, color_hex: e.target.value })}
                    className="h-9 w-14 p-1"
                  />
                  <Input
                    value={formData.color_hex}
                    onChange={(e) => setFormData({ ...formData, color_hex: e.target.value })}
                    placeholder="#EF4444"
                    maxLength={7}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="plan-icon">Icono</Label>
                <Select
                  value={formData.icon_name || "__none__"}
                  onValueChange={(v) => setFormData({ ...formData, icon_name: v === "__none__" ? "" : v })}
                >
                  <SelectTrigger id="plan-icon">
                    <SelectValue placeholder="Sin icono" />
                  </SelectTrigger>
                  <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                    {ICON_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value || "__none__"} value={opt.value || "__none__"}>
                        <span className="flex items-center gap-2">{opt.icon}{opt.label}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label htmlFor="plan-sort">Orden</Label>
                <Input
                  id="plan-sort"
                  type="number"
                  min={0}
                  value={formData.sort_order}
                  onChange={(e) => setFormData({ ...formData, sort_order: Number(e.target.value) })}
                />
              </div>
              <div className="flex items-center gap-2 pt-6">
                <Checkbox
                  id="plan-active"
                  checked={formData.is_active}
                  onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked === true })}
                />
                <Label htmlFor="plan-active" className="cursor-pointer">Plan activo (visible en pólizas)</Label>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleCloseDialog}>
              Cancelar
            </Button>
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={!isValid || saveMutation.isPending}
              className="bg-indigo-600 text-white hover:bg-indigo-500"
            >
              {saveMutation.isPending ? "Guardando..." : editingPlan ? "Actualizar" : "Crear"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar plan?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará permanentemente el plan "{deletingPlan?.name}" ({deletingPlan?.code}).
              Si está en uso por pólizas, la eliminación será rechazada: desactívalo en su lugar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deletingPlan && deleteMutation.mutate(deletingPlan.id)}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}