import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Edit,
  Trash2,
  Save,
  X,
  GripVertical,
  ClipboardList,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertCircle,
  Settings,
  Layers,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { MaintenanceChecklist, MaintenanceChecklistItem } from "@/types/maintenance";

interface ChecklistFormData {
  name: string;
  description: string;
  equipment_type_id: string | null;
  is_active: boolean;
}

interface ItemFormData {
  category: string;
  title: string;
  description: string;
  is_required: boolean;
}

const fetchAllChecklists = async (): Promise<MaintenanceChecklist[]> => {
  const { data, error } = await supabase.from("maintenance_checklists").select("*").order("name");
  if (error) throw error;
  return data || [];
};

const fetchChecklistItems = async (checklistId: string): Promise<MaintenanceChecklistItem[]> => {
  const { data, error } = await supabase
    .from("maintenance_checklist_items")
    .select("*")
    .eq("checklist_id", checklistId)
    .order("category")
    .order("position");
  if (error) throw error;
  return data || [];
};

const fetchEquipmentTypes = async () => {
  const { data, error } = await supabase.from("equipment_types").select("id, name").order("name");
  if (error) throw error;
  return data || [];
};

export const MaintenanceChecklistSettings: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [checklistDialogOpen, setChecklistDialogOpen] = useState(false);
  const [editingChecklist, setEditingChecklist] = useState<MaintenanceChecklist | null>(null);
  const [checklistForm, setChecklistForm] = useState<ChecklistFormData>({
    name: "",
    description: "",
    equipment_type_id: null,
    is_active: true,
  });

  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MaintenanceChecklistItem | null>(null);
  const [selectedChecklistId, setSelectedChecklistId] = useState<string | null>(null);
  const [itemForm, setItemForm] = useState<ItemFormData>({
    category: "",
    title: "",
    description: "",
    is_required: false,
  });

  const [expandedChecklists, setExpandedChecklists] = useState<Set<string>>(new Set());

  const { data: checklists = [], isLoading: loadingChecklists } = useQuery({
    queryKey: ["all-maintenance-checklists"],
    queryFn: fetchAllChecklists,
  });

  const { data: equipmentTypes = [] } = useQuery({
    queryKey: ["equipment-types-for-checklists"],
    queryFn: fetchEquipmentTypes,
  });

  // Stats
  const stats = {
    total: checklists.length,
    active: checklists.filter((c) => c.is_active).length,
    inactive: checklists.filter((c) => !c.is_active).length,
  };

  // Create/Update checklist mutation
  const checklistMutation = useMutation({
    mutationFn: async (data: ChecklistFormData & { id?: string }) => {
      if (data.id) {
        const { error } = await supabase
          .from("maintenance_checklists")
          .update({
            name: data.name,
            description: data.description || null,
            equipment_type_id: data.equipment_type_id,
            is_active: data.is_active,
          })
          .eq("id", data.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("maintenance_checklists").insert({
          name: data.name,
          description: data.description || null,
          equipment_type_id: data.equipment_type_id,
          is_active: data.is_active,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-maintenance-checklists"] });
      toast({ description: editingChecklist ? "Plantilla actualizada" : "Plantilla creada" });
      resetChecklistForm();
    },
    onError: (error: any) => {
      toast({ variant: "destructive", description: error.message });
    },
  });

  const deleteChecklistMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("maintenance_checklists").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-maintenance-checklists"] });
      toast({ description: "Plantilla eliminada" });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", description: error.message });
    },
  });

  // Create/Update item mutation
  const itemMutation = useMutation({
    mutationFn: async (data: ItemFormData & { id?: string; checklist_id: string }) => {
      if (data.id) {
        const { error } = await supabase
          .from("maintenance_checklist_items")
          .update({
            category: data.category,
            title: data.title,
            description: data.description || null,
            is_required: data.is_required,
          })
          .eq("id", data.id);
        if (error) throw error;
      } else {
        const { data: existingItems } = await supabase
          .from("maintenance_checklist_items")
          .select("position")
          .eq("checklist_id", data.checklist_id)
          .order("position", { ascending: false })
          .limit(1);

        const nextPosition =
          existingItems && existingItems.length > 0 ? existingItems[0].position + 1 : 0;

        const { error } = await supabase.from("maintenance_checklist_items").insert({
          checklist_id: data.checklist_id,
          category: data.category,
          title: data.title,
          description: data.description || null,
          is_required: data.is_required,
          position: nextPosition,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["checklist-items"] });
      toast({ description: editingItem ? "Elemento actualizado" : "Elemento creado" });
      resetItemForm();
    },
    onError: (error: any) => {
      toast({ variant: "destructive", description: error.message });
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("maintenance_checklist_items").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["checklist-items"] });
      toast({ description: "Elemento eliminado" });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", description: error.message });
    },
  });

  const resetChecklistForm = () => {
    setChecklistForm({ name: "", description: "", equipment_type_id: null, is_active: true });
    setEditingChecklist(null);
    setChecklistDialogOpen(false);
  };

  const resetItemForm = () => {
    setItemForm({ category: "", title: "", description: "", is_required: false });
    setEditingItem(null);
    setSelectedChecklistId(null);
    setItemDialogOpen(false);
  };

  const handleEditChecklist = (checklist: MaintenanceChecklist) => {
    setEditingChecklist(checklist);
    setChecklistForm({
      name: checklist.name,
      description: checklist.description || "",
      equipment_type_id: checklist.equipment_type_id,
      is_active: checklist.is_active,
    });
    setChecklistDialogOpen(true);
  };

  const handleAddItem = (checklistId: string) => {
    setSelectedChecklistId(checklistId);
    setItemDialogOpen(true);
  };

  const handleEditItem = (item: MaintenanceChecklistItem) => {
    setEditingItem(item);
    setSelectedChecklistId(item.checklist_id);
    setItemForm({
      category: item.category,
      title: item.title,
      description: item.description || "",
      is_required: item.is_required,
    });
    setItemDialogOpen(true);
  };

  const handleSubmitChecklist = () => {
    if (!checklistForm.name.trim()) {
      toast({ variant: "destructive", description: "El nombre es requerido" });
      return;
    }
    checklistMutation.mutate({
      ...checklistForm,
      id: editingChecklist?.id,
    });
  };

  const handleSubmitItem = () => {
    if (!itemForm.title.trim() || !itemForm.category.trim()) {
      toast({ variant: "destructive", description: "Título y categoría son requeridos" });
      return;
    }
    if (!selectedChecklistId) return;

    itemMutation.mutate({
      ...itemForm,
      id: editingItem?.id,
      checklist_id: selectedChecklistId,
    });
  };

  const toggleChecklist = (id: string) => {
    setExpandedChecklists((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  if (loadingChecklists) {
    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-9 w-36" />
        </div>
        <div className="grid gap-3 grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Settings className="h-5 w-5 shrink-0 text-indigo-400" />
          <div>
            <h3 className="type-section-title">Plantillas de mantenimiento</h3>
            <p className="type-meta">Gestiona los checklists y sus elementos</p>
          </div>
        </div>
        <Dialog open={checklistDialogOpen} onOpenChange={setChecklistDialogOpen}>
          <DialogTrigger asChild>
            <Button
              className="gap-2 bg-indigo-600 text-white hover:bg-indigo-500"
              onClick={() => {
                resetChecklistForm();
                setChecklistDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Nueva Plantilla
            </Button>
          </DialogTrigger>
          <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
            <DialogHeader>
              <div className="flex items-center gap-3">
                <ClipboardList className="h-5 w-5 shrink-0 text-indigo-400" />
                <div>
                  <DialogTitle>
                    {editingChecklist ? "Editar Plantilla" : "Nueva Plantilla"}
                  </DialogTitle>
                  <DialogDescription>
                    {editingChecklist
                      ? "Modifica la plantilla de mantenimiento"
                      : "Crea una nueva plantilla de mantenimiento"}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="checklist-name">
                  Nombre <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="checklist-name"
                  value={checklistForm.name}
                  onChange={(e) => setChecklistForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ej: Mantenimiento Preventivo de Impresoras"
                  className="h-11"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="checklist-desc">Descripción</Label>
                <Textarea
                  id="checklist-desc"
                  value={checklistForm.description}
                  onChange={(e) => setChecklistForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Descripción opcional de la plantilla..."
                  rows={3}
                />
              </div>
              <div className="space-y-2">
                <Label>Tipo de Equipo</Label>
                <Select
                  value={checklistForm.equipment_type_id ?? "none"}
                  onValueChange={(v) =>
                    setChecklistForm((p) => ({ ...p, equipment_type_id: v === "none" ? null : v }))
                  }
                >
                  <SelectTrigger className="h-11">
                    <SelectValue placeholder="Sin tipo específico" />
                  </SelectTrigger>
                  <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                    <SelectItem value="none">Sin tipo específico</SelectItem>
                    {equipmentTypes.map((et) => (
                      <SelectItem key={et.id} value={et.id}>
                        {et.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="type-meta">
                  Opcional: asocia esta plantilla a un tipo de equipo
                </p>
              </div>
              <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
                <div className="flex items-center gap-3">
                  <CheckCircle2
                    className={`h-5 w-5 ${checklistForm.is_active ? "text-emerald-600" : "text-muted-foreground"}`}
                  />
                  <div>
                    <Label className="cursor-pointer">Plantilla Activa</Label>
                    <p className="type-meta">
                      Las plantillas inactivas no aparecen al programar
                    </p>
                  </div>
                </div>
                <Switch
                  checked={checklistForm.is_active}
                  className="data-[state=checked]:bg-indigo-600"
                  onCheckedChange={(v) => setChecklistForm((p) => ({ ...p, is_active: v }))}
                />
              </div>
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <DialogClose asChild>
                <Button variant="outline" onClick={resetChecklistForm}>
                  Cancelar
                </Button>
              </DialogClose>
              <Button
                onClick={handleSubmitChecklist}
                disabled={checklistMutation.isPending}
                className="gap-2 bg-indigo-600 text-white hover:bg-indigo-500"
              >
                <Save className="h-4 w-4" />
                {editingChecklist ? "Actualizar" : "Crear"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid gap-4 grid-cols-3">
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="type-meta">Total Plantillas</p>
                <p className="text-2xl font-bold tabular-nums">{stats.total}</p>
              </div>
              <div className="h-9 w-9 rounded-lg bg-indigo-500/10 flex items-center justify-center">
                <Layers className="h-4 w-4 text-indigo-300" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="type-meta">Activas</p>
                <p className="text-2xl font-bold text-emerald-600 tabular-nums">{stats.active}</p>
              </div>
              <div className="h-9 w-9 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="type-meta">Inactivas</p>
                <p className="text-2xl font-bold text-muted-foreground tabular-nums">{stats.inactive}</p>
              </div>
              <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center">
                <AlertCircle className="h-4 w-4 text-muted-foreground" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Checklists List */}
      {checklists.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12">
            <div className="h-14 w-14 rounded-full bg-muted flex items-center justify-center mb-4">
              <ClipboardList className="h-7 w-7 text-muted-foreground" />
            </div>
            <h3 className="text-sm font-medium mb-1">Sin plantillas</h3>
            <p className="type-meta text-center max-w-md mb-4">
              Crea tu primera plantilla de mantenimiento para comenzar
            </p>
            <Button
              onClick={() => {
                resetChecklistForm();
                setChecklistDialogOpen(true);
              }}
              className="gap-2 bg-indigo-600 text-white hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              Crear Plantilla
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {checklists.map((checklist) => (
            <ChecklistCard
              key={checklist.id}
              checklist={checklist}
              equipmentTypes={equipmentTypes}
              isExpanded={expandedChecklists.has(checklist.id)}
              onToggle={() => toggleChecklist(checklist.id)}
              onEdit={() => handleEditChecklist(checklist)}
              onDelete={() => deleteChecklistMutation.mutate(checklist.id)}
              onAddItem={() => handleAddItem(checklist.id)}
              onEditItem={handleEditItem}
              onDeleteItem={(id) => deleteItemMutation.mutate(id)}
            />
          ))}
        </div>
      )}

      {/* Item Dialog */}
      <Dialog open={itemDialogOpen} onOpenChange={setItemDialogOpen}>
        <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
                <FileText className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <DialogTitle>{editingItem ? "Editar Elemento" : "Nuevo Elemento"}</DialogTitle>
                <DialogDescription>
                  {editingItem
                    ? "Modifica el elemento del checklist"
                    : "Agrega un nuevo elemento al checklist"}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="item-category">
                Categoría <span className="text-destructive">*</span>
              </Label>
              <Input
                id="item-category"
                value={itemForm.category}
                onChange={(e) => setItemForm((p) => ({ ...p, category: e.target.value }))}
                placeholder="Ej: Limpieza, Verificación, Ajustes"
                className="h-11"
              />
              <p className="type-meta">
                Los elementos se agrupan por categoría
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="item-title">
                Título <span className="text-destructive">*</span>
              </Label>
              <Input
                id="item-title"
                value={itemForm.title}
                onChange={(e) => setItemForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Ej: Limpiar cabezales de impresión"
                className="h-11"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="item-desc">Descripción</Label>
              <Textarea
                id="item-desc"
                value={itemForm.description}
                onChange={(e) => setItemForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Instrucciones detalladas (opcional)..."
                rows={3}
              />
            </div>
            <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
              <div className="flex items-center gap-3">
                <AlertCircle
                  className={`h-5 w-5 ${itemForm.is_required ? "text-destructive" : "text-muted-foreground"}`}
                />
                <div>
                  <Label className="cursor-pointer">Elemento Obligatorio</Label>
                  <p className="type-meta">
                    No se puede completar el mantenimiento sin este item
                  </p>
                </div>
              </div>
              <Switch
                checked={itemForm.is_required}
                className="data-[state=checked]:bg-indigo-600"
                onCheckedChange={(v) => setItemForm((p) => ({ ...p, is_required: v }))}
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <DialogClose asChild>
              <Button variant="outline" onClick={resetItemForm}>
                Cancelar
              </Button>
            </DialogClose>
            <Button onClick={handleSubmitItem} disabled={itemMutation.isPending} className="gap-2 bg-indigo-600 text-white hover:bg-indigo-500">
              <Save className="h-4 w-4" />
              {editingItem ? "Actualizar" : "Crear"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// Sub-component for checklist card
interface ChecklistCardProps {
  checklist: MaintenanceChecklist;
  equipmentTypes: { id: string; name: string }[];
  isExpanded: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddItem: () => void;
  onEditItem: (item: MaintenanceChecklistItem) => void;
  onDeleteItem: (id: string) => void;
}

const ChecklistCard: React.FC<ChecklistCardProps> = ({
  checklist,
  equipmentTypes,
  isExpanded,
  onToggle,
  onEdit,
  onDelete,
  onAddItem,
  onEditItem,
  onDeleteItem,
}) => {
  const { data: items = [], isLoading } = useQuery({
    queryKey: ["checklist-items", checklist.id],
    queryFn: () => fetchChecklistItems(checklist.id),
  });

  const equipmentType = equipmentTypes.find((et) => et.id === checklist.equipment_type_id);

  // Group items by category
  const groupedItems = items.reduce(
    (acc, item) => {
      if (!acc[item.category]) acc[item.category] = [];
      acc[item.category].push(item);
      return acc;
    },
    {} as Record<string, MaintenanceChecklistItem[]>,
  );

  const requiredCount = items.filter((i) => i.is_required).length;

  return (
    <Card
      className={`overflow-hidden transition-opacity ${!checklist.is_active ? "opacity-60" : ""}`}
    >
      <CardHeader
        className="py-4 cursor-pointer hover:bg-muted/30 transition-colors"
        onClick={onToggle}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ClipboardList
              className={`h-5 w-5 shrink-0 ${checklist.is_active ? "text-indigo-400" : "text-muted-foreground"}`}
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-base">{checklist.name}</CardTitle>
                {!checklist.is_active && (
                  <Badge variant="secondary" className="text-xs">
                    Inactiva
                  </Badge>
                )}
                {equipmentType && (
                  <Badge variant="outline" className="text-xs">
                    {equipmentType.name}
                  </Badge>
                )}
              </div>
              <CardDescription className="mt-0.5 tabular-nums">
                {items.length} elementos • {requiredCount} obligatorios
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit();
                    }}
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="ki-portal rounded-lg border-white/10 bg-[#171C2A] text-slate-100 shadow-xl">Editar plantilla</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddItem();
                    }}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="ki-portal rounded-lg border-white/10 bg-[#171C2A] text-slate-100 shadow-xl">Agregar elemento</TooltipContent>
              </Tooltip>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
                  <AlertDialogHeader>
                    <AlertDialogTitle>¿Eliminar plantilla?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Esta acción no se puede deshacer. Se eliminarán todos los elementos asociados.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={onDelete}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Eliminar
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
            {isExpanded ? (
              <ChevronUp className="h-5 w-5 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-5 w-5 text-muted-foreground" />
            )}
          </div>
        </div>
      </CardHeader>

      {isExpanded && (
        <CardContent className="pt-0 pb-4 border-t bg-muted/20">
          <div className="pt-4 space-y-4">
            {checklist.description && (
              <p className="type-meta">{checklist.description}</p>
            )}

            {/* Mobile actions */}
            <div className="flex gap-2 sm:hidden">
              <Button size="sm" variant="outline" onClick={onEdit} className="flex-1 gap-1">
                <Edit className="h-3.5 w-3.5" />
                Editar
              </Button>
              <Button size="sm" variant="outline" onClick={onAddItem} className="flex-1 gap-1">
                <Plus className="h-3.5 w-3.5" />
                Elemento
              </Button>
              <Button size="sm" variant="outline" className="text-destructive" onClick={onDelete}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>

            <Separator />

            {isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-12" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="text-center py-6">
                <p className="type-meta mb-3">
                  Sin elementos en esta plantilla
                </p>
                <Button size="sm" variant="outline" onClick={onAddItem} className="gap-1">
                  <Plus className="h-3.5 w-3.5" />
                  Agregar primer elemento
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {Object.entries(groupedItems).map(([category, categoryItems]) => (
                  <div key={category}>
                    <div className="flex items-center gap-2 mb-2">
                      <div className="flex h-6 min-w-6 items-center justify-center rounded bg-indigo-500/10 px-1.5 text-xs font-bold tabular-nums text-indigo-300">
                        {categoryItems.length}
                      </div>
                      <h4 className="type-section-title">{category}</h4>
                    </div>
                    <div className="space-y-1.5 pl-8">
                      {categoryItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between p-3 rounded-lg bg-background border text-sm group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <GripVertical className="h-4 w-4 text-muted-foreground/50 shrink-0" />
                            <span className="truncate">{item.title}</span>
                            {item.is_required && (
                              <Badge variant="destructive" className="text-xs shrink-0">
                                Obligatorio
                              </Badge>
                            )}
                          </div>
                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7"
                                  onClick={() => onEditItem(item)}
                                >
                                  <Edit className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent className="ki-portal rounded-lg border-white/10 bg-[#171C2A] text-slate-100 shadow-xl">Editar</TooltipContent>
                            </Tooltip>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-destructive"
                                  onClick={() => onDeleteItem(item.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent className="ki-portal rounded-lg border-white/10 bg-[#171C2A] text-slate-100 shadow-xl">Eliminar</TooltipContent>
                            </Tooltip>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      )}
    </Card>
  );
};

export default MaintenanceChecklistSettings;
