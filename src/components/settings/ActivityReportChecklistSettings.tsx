import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Edit,
  Trash2,
  Save,
  ClipboardList,
  ChevronDown,
  ChevronUp,
  ListChecks,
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
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { ActivityReportTemplate, ActivityReportTemplateItem } from "@/types/activityReports";

interface TemplateFormData {
  name: string;
  description: string;
  is_active: boolean;
}

interface ItemFormData {
  title: string;
  description: string;
}

const fetchAllTemplates = async (): Promise<ActivityReportTemplate[]> => {
  const { data, error } = await (supabase as any)
    .from("activity_report_templates")
    .select("*")
    .order("name");
  if (error) throw error;
  return (data as any as ActivityReportTemplate[]) || [];
};

const fetchTemplateItems = async (templateId: string): Promise<ActivityReportTemplateItem[]> => {
  const { data, error } = await (supabase as any)
    .from("activity_report_template_items")
    .select("*")
    .eq("template_id", templateId)
    .order("position");
  if (error) throw error;
  return (data as any as ActivityReportTemplateItem[]) || [];
};

export const ActivityReportChecklistSettings: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ActivityReportTemplate | null>(null);
  const [templateForm, setTemplateForm] = useState<TemplateFormData>({
    name: "",
    description: "",
    is_active: true,
  });

  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ActivityReportTemplateItem | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [itemForm, setItemForm] = useState<ItemFormData>({
    title: "",
    description: "",
  });

  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data: templates = [], isLoading: loadingTemplates } = useQuery({
    queryKey: ["activity-report-templates"],
    queryFn: fetchAllTemplates,
  });

  const { data: items = [], isLoading: loadingItems } = useQuery({
    queryKey: ["activity-report-template-items", expandedId ?? selectedTemplateId],
    queryFn: () => {
      const id = expandedId ?? selectedTemplateId;
      return id ? fetchTemplateItems(id) : Promise.resolve([]);
    },
    enabled: !!(expandedId ?? selectedTemplateId),
  });

  const stats = {
    total: templates.length,
    active: templates.filter((t) => t.is_active).length,
    inactive: templates.filter((t) => !t.is_active).length,
  };

  const resetTemplateForm = () => {
    setTemplateForm({ name: "", description: "", is_active: true });
    setEditingTemplate(null);
    setTemplateDialogOpen(false);
  };

  const resetItemForm = () => {
    setItemForm({ title: "", description: "" });
    setEditingItem(null);
    setItemDialogOpen(false);
  };

  const templateMutation = useMutation({
    mutationFn: async (data: TemplateFormData & { id?: string }) => {
      if (data.id) {
        const { error } = await (supabase as any)
          .from("activity_report_templates")
          .update({
            name: data.name,
            description: data.description || null,
            is_active: data.is_active,
          })
          .eq("id", data.id);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from("activity_report_templates").insert({
          name: data.name,
          description: data.description || null,
          is_active: data.is_active,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activity-report-templates"] });
      toast({ description: editingTemplate ? "Plantilla actualizada" : "Plantilla creada" });
      resetTemplateForm();
    },
    onError: (error: any) => {
      toast({ variant: "destructive", description: error.message });
    },
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: async (templateId: string) => {
      const { error } = await (supabase as any)
        .from("activity_report_templates")
        .delete()
        .eq("id", templateId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["activity-report-templates"] });
      toast({ description: "Plantilla eliminada" });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", description: error.message });
    },
  });

  const activeTemplateId = expandedId ?? selectedTemplateId;

  const itemMutation = useMutation({
    mutationFn: async (data: ItemFormData & { id?: string }) => {
      if (!activeTemplateId) throw new Error("Plantilla no seleccionada");
      if (data.id) {
        const { error } = await (supabase as any)
          .from("activity_report_template_items")
          .update({
            title: data.title,
            description: data.description || null,
          })
          .eq("id", data.id);
        if (error) throw error;
      } else {
        const maxPos = items.reduce((max, item) => Math.max(max, item.position), -1);
        const { error } = await (supabase as any).from("activity_report_template_items").insert({
          template_id: activeTemplateId,
          title: data.title,
          description: data.description || null,
          position: maxPos + 1,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["activity-report-template-items", activeTemplateId],
      });
      toast({ description: editingItem ? "Actividad actualizada" : "Actividad agregada" });
      resetItemForm();
    },
    onError: (error: any) => {
      toast({ variant: "destructive", description: error.message });
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: async (itemId: string) => {
      const { error } = await (supabase as any)
        .from("activity_report_template_items")
        .delete()
        .eq("id", itemId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["activity-report-template-items", activeTemplateId],
      });
      toast({ description: "Actividad eliminada" });
    },
    onError: (error: any) => {
      toast({ variant: "destructive", description: error.message });
    },
  });

  const toggleTemplate = (templateId: string) => {
    setExpandedId((prev) => (prev === templateId ? null : templateId));
    setSelectedTemplateId(templateId);
  };

  const openEditTemplate = (template: ActivityReportTemplate) => {
    setEditingTemplate(template);
    setTemplateForm({
      name: template.name,
      description: template.description || "",
      is_active: template.is_active,
    });
    setTemplateDialogOpen(true);
  };

  const openNewItem = () => {
    if (!activeTemplateId) {
      toast({ description: "Primero selecciona una plantilla" });
      return;
    }
    resetItemForm();
    setItemDialogOpen(true);
  };

  const openEditItem = (item: ActivityReportTemplateItem) => {
    setEditingItem(item);
    setItemForm({
      title: item.title,
      description: item.description || "",
    });
    setItemDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="border-muted transition-shadow hover:shadow-md">
          <CardContent className="p-4">
            <p className="type-meta">Total plantillas</p>
            <p className="text-2xl font-bold tabular-nums">{stats.total}</p>
          </CardContent>
        </Card>
        <Card className="border-muted transition-shadow hover:shadow-md">
          <CardContent className="p-4">
            <p className="type-meta">Activas</p>
            <p className="text-2xl font-bold tabular-nums text-emerald-600">{stats.active}</p>
          </CardContent>
        </Card>
        <Card className="border-muted transition-shadow hover:shadow-md">
          <CardContent className="p-4">
            <p className="type-meta">Inactivas</p>
            <p className="text-2xl font-bold tabular-nums text-muted-foreground">
              {stats.inactive}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h3 className="type-section-title flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-indigo-400" />
            Plantillas de checklist
          </h3>
          <p className="type-meta mt-1">
            Crea plantillas para que los técnicos documenten sus actividades diarias
          </p>
        </div>
        <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="gap-1.5 bg-indigo-600 text-white hover:bg-indigo-500">
              <Plus className="h-4 w-4" />
              Nueva Plantilla
            </Button>
          </DialogTrigger>
          <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
            <DialogHeader>
              <DialogTitle>{editingTemplate ? "Editar Plantilla" : "Nueva Plantilla"}</DialogTitle>
              <DialogDescription>Define el nombre y descripción de la plantilla</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div>
                <Label className="text-xs text-muted-foreground mb-1.5 block">Nombre</Label>
                <Input
                  value={templateForm.name}
                  onChange={(e) => setTemplateForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Ej. Actividades diarias de soporte"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1.5 block">Descripción</Label>
                <Textarea
                  value={templateForm.description}
                  onChange={(e) =>
                    setTemplateForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Descripción de la plantilla..."
                  rows={2}
                  className="resize-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={templateForm.is_active}
                  className="data-[state=checked]:bg-indigo-600"
                  onCheckedChange={(checked) =>
                    setTemplateForm((prev) => ({ ...prev, is_active: checked }))
                  }
                />
                <Label className="text-sm">Plantilla activa</Label>
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Cancelar</Button>
              </DialogClose>
              <Button
                onClick={() =>
                  templateMutation.mutate({ ...templateForm, id: editingTemplate?.id })
                }
                className="gap-2 bg-indigo-600 text-white hover:bg-indigo-500"
              >
                <Save className="h-4 w-4" />
                Guardar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Templates List */}
      {loadingTemplates ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12">
            <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mb-3">
              <ListChecks className="h-6 w-6 text-muted-foreground" />
            </div>
            <p className="type-meta text-center">
              No hay plantillas. Crea la primera para empezar.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {templates.map((template) => {
            const isExpanded = expandedId === template.id;
            return (
              <Card key={template.id} className="overflow-hidden transition-shadow hover:shadow-sm">
                <CardHeader
                  className="cursor-pointer py-3 transition-colors hover:bg-muted/30"
                  onClick={() => toggleTemplate(template.id)}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <ClipboardList className="h-4 w-4 shrink-0 text-indigo-400" />
                      <div className="min-w-0">
                        <CardTitle className="text-base truncate">{template.name}</CardTitle>
                        {template.description && (
                          <CardDescription className="text-xs truncate">
                            {template.description}
                          </CardDescription>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {template.is_active ? (
                        <Badge
                          variant="secondary"
                          className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        >
                          Activa
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Inactiva</Badge>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditTemplate(template);
                          setSelectedTemplateId(template.id);
                        }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
                          <AlertDialogHeader>
                            <AlertDialogTitle>¿Eliminar esta plantilla?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Se eliminará la plantilla y sus actividades. Los reportes existentes
                              conservarán sus datos.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => deleteTemplateMutation.mutate(template.id)}
                              className="bg-destructive hover:bg-destructive/90"
                            >
                              Eliminar
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                      {isExpanded ? (
                        <ChevronUp className="h-5 w-5 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="h-5 w-5 text-muted-foreground transition-transform" />
                      )}
                    </div>
                  </div>
                </CardHeader>
                {isExpanded && (
                  <CardContent className="pt-0 pb-4">
                    <Separator className="mb-4" />
                    <div className="flex items-center justify-between mb-3">
                      <p className="type-meta flex items-center gap-2">
                        <FileText className="h-4 w-4" />
                        Actividades (<span className="tabular-nums">{items.length}</span>)
                      </p>
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={openNewItem}>
                        <Plus className="h-4 w-4" />
                        Agregar
                      </Button>
                    </div>

                    {loadingItems ? (
                      <div className="space-y-2">
                        {[1, 2].map((i) => (
                          <Skeleton key={i} className="h-10" />
                        ))}
                      </div>
                    ) : items.length === 0 ? (
                      <p className="type-meta italic text-center py-4">
                        Sin actividades. Agrega la primera.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {items.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-3 rounded-lg border p-3 hover:bg-muted/30 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="text-muted-foreground bg-muted px-2 py-0.5 rounded type-data">
                                {item.position + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-medium truncate">{item.title}</p>
                                {item.description && (
                                  <p className="type-meta truncate">
                                    {item.description}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <Button variant="ghost" size="sm" onClick={() => openEditItem(item)}>
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() => deleteItemMutation.mutate(item.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Item Dialog */}
      <Dialog open={itemDialogOpen} onOpenChange={setItemDialogOpen}>
        <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <DialogHeader>
            <DialogTitle>{editingItem ? "Editar Actividad" : "Nueva Actividad"}</DialogTitle>
            <DialogDescription>Define la actividad a marcar en el reporte diario</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs text-muted-foreground mb-1.5 block">Título</Label>
              <Input
                value={itemForm.title}
                onChange={(e) => setItemForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Ej. Atender solicitudes de soporte"
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1.5 block">Descripción</Label>
              <Textarea
                value={itemForm.description}
                onChange={(e) => setItemForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Descripción de la actividad (opcional)..."
                rows={2}
                className="resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button
              onClick={() => itemMutation.mutate({ ...itemForm, id: editingItem?.id })}
              className="gap-2 bg-indigo-600 text-white hover:bg-indigo-500"
            >
              <Save className="h-4 w-4" />
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
