import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { createLocalDateFromString } from "@/utils/dateUtils";
import { es } from "date-fns/locale";
import {
  ClipboardCheck,
  Building2,
  Calendar,
  ChevronLeft,
  Save,
  Clock,
  CheckCircle2,
  XCircle,
  MessageSquare,
  AlertCircle,
  Monitor,
  User,
  Timer,
  Play,
  ChevronDown,
  ChevronUp,
  Sparkles,
  RotateCcw,
  CloudUpload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchScheduleById,
  fetchChecklistItems,
  createRecord,
  startExecution,
  fetchDraft,
  saveDraft,
  deleteDraft,
} from "@/services/maintenanceService";
import type { ChecklistItemStatus, MaintenanceRecordItemInput } from "@/types/maintenance";

interface ItemState {
  status: ChecklistItemStatus;
  comment: string;
}

const statusOptions: {
  value: ChecklistItemStatus;
  label: string;
  icon: React.ElementType;
  color: string;
}[] = [
  {
    value: "completado",
    label: "Completado",
    icon: CheckCircle2,
    color: "text-emerald-600 dark:text-emerald-400",
  },
  { value: "no_aplica", label: "No Aplica", icon: XCircle, color: "text-muted-foreground" },
  {
    value: "con_observaciones",
    label: "Con Observaciones",
    icon: MessageSquare,
    color: "text-blue-600 dark:text-blue-400",
  },
];

const DRAFT_AUTOSAVE_INTERVAL_MS = 30000;

const MaintenanceExecution: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [itemStates, setItemStates] = useState<Record<string, ItemState>>({});
  const [generalNotes, setGeneralNotes] = useState("");
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isDraftLoaded, setIsDraftLoaded] = useState(false);
  const [isDraftDirty, setIsDraftDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  // Refs para auto-guardado (evitan re-render / stale closures)
  const itemStatesRef = useRef<Record<string, ItemState>>({});
  const generalNotesRef = useRef("");
  const startedAtMsRef = useRef<number | null>(null);
  const draftLoadedRef = useRef(false);
  const isSavingFinalRef = useRef(false);

  itemStatesRef.current = itemStates;
  generalNotesRef.current = generalNotes;

  const formatElapsedTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) {
      return `${hrs}h ${mins}m ${secs}s`;
    }
    return `${mins}m ${secs}s`;
  };

  // Queries
  const { data: schedule, isLoading: scheduleLoading } = useQuery({
    queryKey: ["maintenance-schedule", id],
    queryFn: () => (id ? fetchScheduleById(id) : null),
    enabled: !!id,
  });

  const { data: checklistItems, isLoading: itemsLoading } = useQuery({
    queryKey: ["checklist-items", schedule?.checklist_id],
    queryFn: () => (schedule?.checklist_id ? fetchChecklistItems(schedule.checklist_id) : []),
    enabled: !!schedule?.checklist_id,
  });

  // Helper para inicializar estados por defecto de un checklist
  const buildInitialStates = useCallback((items: { id: string; category: string }[]) => {
    const initial: Record<string, ItemState> = {};
    const categories = new Set<string>();
    items.forEach((item) => {
      initial[item.id] = { status: "pendiente", comment: "" };
      categories.add(item.category);
    });
    return { initial, categories };
  }, []);

  // Carga inicial: iniciar ejecución (si no estaba en_progreso) y recuperar draft
  useEffect(() => {
    if (!id || !user?.id || !schedule || draftLoadedRef.current) return;

    const load = async () => {
      try {
        await startExecution(id);
        const { draft, startedAt } = await fetchDraft(id);

        // El contador se deriva siempre del reloj: hora de inicio (started_at)
        // hasta ahora. Así no se "congela" aunque el usuario salga de la vista,
        // cambie de pestaña o cierre la app; refleja el tiempo real transcurrido.
        const startedMs = startedAt ? new Date(startedAt).getTime() : Date.now();
        startedAtMsRef.current = startedMs;
        const initialElapsed = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
        setElapsedSeconds(initialElapsed);

        if (draft?.item_states) {
          setItemStates(draft.item_states as Record<string, ItemState>);
          itemStatesRef.current = draft.item_states as Record<string, ItemState>;
        }
        if (draft?.general_notes) {
          setGeneralNotes(draft.general_notes);
          generalNotesRef.current = draft.general_notes;
        }

        draftLoadedRef.current = true;
        setIsDraftLoaded(true);
      } catch (err) {
        console.error("Error cargando draft:", err);
        draftLoadedRef.current = true;
        setIsDraftLoaded(true);
      }
    };

    load();
  }, [id, user?.id, schedule]);

  // Inicializar item states desde el checklist si no venían del draft
  useEffect(() => {
    if (!checklistItems || !isDraftLoaded) return;
    // Si ya hay estados desde el draft, solo completamos los faltantes y las categorías
    setItemStates((prev) => {
      const next = { ...prev };
      const categories = new Set<string>();
      checklistItems.forEach((item) => {
        if (!next[item.id]) {
          next[item.id] = { status: "pendiente", comment: "" };
        }
        categories.add(item.category);
      });
      setExpandedCategories((prevCats) => {
        if (prevCats.size === 0) return categories;
        return prevCats;
      });
      return next;
    });
    // Solo expandir todas las categorías si no había draft previo
    if (Object.keys(itemStatesRef.current).length === 0) {
      const { categories } = buildInitialStates(checklistItems);
      setExpandedCategories(categories);
    }
  }, [checklistItems, isDraftLoaded, buildInitialStates]);

  // Timer: recalcula el tiempo transcurrido desde started_at (reloj real).
  // Aunque el intervalo se throttle al cambiar de pestaña, al volver el listener
  // de visibilitychange fuerza el recálculo con el valor correcto.
  useEffect(() => {
    if (!isDraftLoaded || startedAtMsRef.current === null) return;

    const tick = () => {
      const startedMs = startedAtMsRef.current;
      if (startedMs === null) return;
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedMs) / 1000)));
    };

    tick();
    const interval = setInterval(tick, 1000);
    const onVisibilityChange = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [isDraftLoaded]);

  // Persistir draft en BD
  const persistDraft = useCallback(async () => {
    if (!id || !user?.id || !draftLoadedRef.current || isSavingFinalRef.current) return;
    const startedMs = startedAtMsRef.current;
    const elapsed =
      startedMs === null ? 0 : Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
    try {
      await saveDraft({
        schedule_id: id,
        user_id: user.id,
        item_states: itemStatesRef.current,
        general_notes: generalNotesRef.current,
        elapsed_seconds: elapsed,
      });
      setLastSavedAt(new Date());
      setIsDraftDirty(false);
    } catch (err) {
      console.error("Error auto-guardando draft:", err);
    }
  }, [id, user?.id]);

  // Auto-guardado periódico
  useEffect(() => {
    if (!isDraftLoaded) return;
    const interval = setInterval(() => {
      persistDraft();
    }, DRAFT_AUTOSAVE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [isDraftLoaded, persistDraft]);

  // Guardar draft al salir de la vista (beforeunload + unmount)
  useEffect(() => {
    if (!isDraftLoaded) return;

    const onBeforeUnload = () => {
      // Envío best-effort vía fetch sync (no bloqueamos la navegación interna de React Router)
      persistDraft();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      persistDraft();
    };
  }, [isDraftLoaded, persistDraft]);

  // Group items by category
  type ChecklistItem = NonNullable<typeof checklistItems>[number];
  const groupedItems = useMemo((): Record<string, ChecklistItem[]> => {
    if (!checklistItems) return {};
    return checklistItems.reduce<Record<string, ChecklistItem[]>>((acc, item) => {
      if (!acc[item.category]) acc[item.category] = [];
      acc[item.category].push(item);
      return acc;
    }, {});
  }, [checklistItems]);

  // Mutation: registro final + limpieza
  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!schedule || !user?.id) throw new Error("Datos incompletos");

      isSavingFinalRef.current = true;

      // Duración = hora de finalización (ahora) - hora de inicio (started_at)
      const startedMs = startedAtMsRef.current;
      const durationMinutes =
        startedMs === null ? 0 : Math.max(1, Math.round((Date.now() - startedMs) / 60000));

      const items: MaintenanceRecordItemInput[] = Object.entries(itemStatesRef.current).map(
        ([checklistItemId, state]) => ({
          checklist_item_id: checklistItemId,
          status: state.status,
          comment: state.comment || null,
        }),
      );

      await createRecord({
        schedule_id: schedule.id,
        asset_id: schedule.asset_id || null,
        checklist_id: schedule.checklist_id,
        business_unit_id: schedule.business_unit_id,
        performed_by: user.id,
        duration_minutes: durationMinutes,
        general_notes: generalNotesRef.current || undefined,
        items,
      });

      await deleteDraft(schedule.id);
    },
    onSuccess: () => {
      toast.success("Mantenimiento registrado exitosamente");
      navigate("/mantenimiento/historial");
    },
  });

  // Manejo de errores
  useEffect(() => {
    if (saveMutation.isError) {
      isSavingFinalRef.current = false;
      toast.error("Error al guardar: " + saveMutation.error.message);
    }
  }, [saveMutation.isError, saveMutation.error]);

  const updateItemStatus = (itemId: string, status: ChecklistItemStatus) => {
    setItemStates((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], status },
    }));
    setIsDraftDirty(true);
  };

  const updateItemComment = (itemId: string, comment: string) => {
    setItemStates((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], comment },
    }));
    setIsDraftDirty(true);
  };

  const toggleCategory = (category: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  };

  const handleSave = () => {
    const pendingRequired = checklistItems?.filter(
      (item) => item.is_required && itemStates[item.id]?.status === "pendiente",
    );

    if (pendingRequired && pendingRequired.length > 0) {
      toast.error(`Hay ${pendingRequired.length} items requeridos sin completar`);
      return;
    }

    saveMutation.mutate();
  };

  const handleSaveDraftNow = () => {
    persistDraft();
    toast.success("Avance guardado");
  };

  // Stats
  const stats = useMemo(() => {
    const total = checklistItems?.length || 0;
    const completed = Object.values(itemStates).filter((s) => s.status === "completado").length;
    const noAplica = Object.values(itemStates).filter((s) => s.status === "no_aplica").length;
    const conObs = Object.values(itemStates).filter((s) => s.status === "con_observaciones").length;
    const pending = Object.values(itemStates).filter((s) => s.status === "pendiente").length;
    const processed = completed + noAplica + conObs;
    const progress = total > 0 ? Math.round((processed / total) * 100) : 0;
    return { total, completed, noAplica, conObs, pending, processed, progress };
  }, [checklistItems, itemStates]);

  if (scheduleLoading || itemsLoading || !isDraftLoaded) {
    return (
      <div className="container mx-auto p-4 md:p-6 space-y-6">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10" />
          <div>
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-48 mt-1" />
          </div>
        </div>
        <Skeleton className="h-24" />
        <Skeleton className="h-4" />
        <div className="space-y-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      </div>
    );
  }

  if (!schedule) {
    return (
      <div className="container mx-auto p-4 md:p-6">
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <div className="h-16 w-16 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
              <AlertCircle className="h-8 w-8 text-destructive" />
            </div>
            <h3 className="font-semibold text-lg mb-1">Mantenimiento no encontrado</h3>
            <p className="text-muted-foreground text-sm text-center max-w-md mb-4">
              El mantenimiento que buscas no existe o fue eliminado
            </p>
            <Button onClick={() => navigate("/mantenimiento/programar")} className="gap-2">
              <ChevronLeft className="h-4 w-4" />
              Volver a Programación
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6 animate-fade-in pb-24 md:pb-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate("/mantenimiento/programar")}
            className="shrink-0 mt-1"
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-start gap-3">
            <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <ClipboardCheck className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Ejecutar Mantenimiento</h1>
              <p className="text-muted-foreground">{schedule.checklist?.name}</p>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="sm" onClick={handleSaveDraftNow} className="gap-2">
                  <CloudUpload className="h-4 w-4" />
                  <span className="hidden sm:inline">Guardar avance</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Guarda el avance actual para retomarlo después</TooltipContent>
            </Tooltip>
            <Button
              onClick={handleSave}
              disabled={saveMutation.isPending}
              size="lg"
              className="gap-2"
            >
              {saveMutation.isPending ? (
                <>
                  <Sparkles className="h-4 w-4 animate-pulse" />
                  Guardando...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Guardar Mantenimiento
                </>
              )}
            </Button>
          </div>
          {lastSavedAt && (
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <CloudUpload className="h-3 w-3" />
              Avance guardado a las {format(lastSavedAt, "HH:mm:ss")}
            </span>
          )}
        </div>
      </div>

      {/* Info Card */}
      <Card className="bg-gradient-to-r from-primary/5 to-transparent border-primary/20">
        <CardContent className="py-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Building2 className="h-5 w-5 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Unidad de Negocio</p>
                <p className="font-semibold truncate">{schedule.business_unit?.name}</p>
              </div>
            </div>
            {schedule.asset && (
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
                  <Monitor className="h-5 w-5 text-blue-600" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Equipo</p>
                  <p className="font-semibold truncate">{schedule.asset.description}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    S/N: {schedule.asset.serial_number}
                  </p>
                </div>
              </div>
            )}
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-amber-500/10 flex items-center justify-center">
                <Calendar className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Fecha Programada</p>
                <p className="font-semibold">
                  {format(createLocalDateFromString(schedule.scheduled_date), "d MMM yyyy", {
                    locale: es,
                  })}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                <Timer className="h-5 w-5 text-emerald-600" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Tiempo Transcurrido</p>
                <p className="font-semibold font-mono">{formatElapsedTime(elapsedSeconds)}</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Progress Section */}
      <Card>
        <CardContent className="py-4">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
            <div className="flex items-center gap-2">
              <Play className="h-5 w-5 text-primary" />
              <span className="font-semibold">Progreso del Checklist</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <div className="flex items-center gap-1.5">
                <div className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <span className="text-muted-foreground">Completados:</span>
                <span className="font-semibold">{stats.completed}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="h-2.5 w-2.5 rounded-full bg-blue-500" />
                <span className="text-muted-foreground">Con Obs:</span>
                <span className="font-semibold">{stats.conObs}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="h-2.5 w-2.5 rounded-full bg-muted-foreground" />
                <span className="text-muted-foreground">No Aplica:</span>
                <span className="font-semibold">{stats.noAplica}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                <span className="text-muted-foreground">Pendientes:</span>
                <span className="font-semibold">{stats.pending}</span>
              </div>
            </div>
          </div>
          <div className="relative">
            <Progress value={stats.progress} className="h-3" />
            <span className="absolute right-0 -top-6 text-sm font-semibold">{stats.progress}%</span>
          </div>
        </CardContent>
      </Card>

      {/* Checklist Items by Category */}
      <div className="space-y-4">
        {Object.entries(groupedItems).map(([category, items]) => {
          const categoryItems = items || [];
          const isExpanded = expandedCategories.has(category);
          const categoryCompleted = categoryItems.filter(
            (item) => itemStates[item.id]?.status !== "pendiente",
          ).length;

          return (
            <Card key={category} className="overflow-hidden">
              <CardHeader
                className="py-3 cursor-pointer hover:bg-muted/30 transition-colors"
                onClick={() => toggleCategory(category)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                      {categoryItems.length}
                    </div>
                    <div>
                      <CardTitle className="text-base">{category}</CardTitle>
                      <CardDescription className="text-xs">
                        {categoryCompleted} de {categoryItems.length} completados
                      </CardDescription>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Progress
                      value={(categoryCompleted / categoryItems.length) * 100}
                      className="w-24 h-2 hidden sm:block"
                    />
                    {isExpanded ? (
                      <ChevronUp className="h-5 w-5 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                </div>
              </CardHeader>
              {isExpanded && (
                <CardContent className="pt-0 pb-4">
                  <div className="space-y-3">
                    {categoryItems.map((item, index) => {
                      const state = itemStates[item.id];
                      const isCompleted = state?.status !== "pendiente";

                      return (
                        <div
                          key={item.id}
                          className={`rounded-lg border p-4 transition-[background-color,border-color] ${
                            isCompleted
                              ? "bg-muted/30 border-muted"
                              : "bg-background hover:border-primary/30"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-4 mb-3">
                            <div className="flex items-start gap-3">
                              <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-1 rounded mt-0.5">
                                {index + 1}
                              </span>
                              <div>
                                <h4 className="font-medium flex items-center gap-2 flex-wrap">
                                  {item.title}
                                  {item.is_required && (
                                    <Badge variant="destructive" className="text-xs">
                                      Requerido
                                    </Badge>
                                  )}
                                </h4>
                                {item.description && (
                                  <p className="text-sm text-muted-foreground mt-1">
                                    {item.description}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>

                          <RadioGroup
                            value={state?.status || "pendiente"}
                            onValueChange={(value) =>
                              updateItemStatus(item.id, value as ChecklistItemStatus)
                            }
                            className="flex flex-wrap gap-2"
                          >
                            {statusOptions.map((option) => {
                              const Icon = option.icon;
                              const isSelected = state?.status === option.value;
                              return (
                                <div key={option.value}>
                                  <RadioGroupItem
                                    value={option.value}
                                    id={`${item.id}-${option.value}`}
                                    className="sr-only peer"
                                  />
                                  <Label
                                    htmlFor={`${item.id}-${option.value}`}
                                    className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border cursor-pointer transition-[border-color,background-color,color] ${
                                      isSelected
                                        ? "border-primary bg-primary/10 text-primary font-medium"
                                        : "border-muted hover:border-primary/30 hover:bg-muted/50"
                                    }`}
                                  >
                                    <Icon
                                      className={`h-4 w-4 ${isSelected ? "text-primary" : option.color}`}
                                    />
                                    <span className="text-sm">{option.label}</span>
                                  </Label>
                                </div>
                              );
                            })}
                          </RadioGroup>

                          {state?.status === "con_observaciones" && (
                            <div className="mt-3 animate-fade-in">
                              <Textarea
                                value={state?.comment || ""}
                                onChange={(e) => updateItemComment(item.id, e.target.value)}
                                placeholder="Describe las observaciones encontradas..."
                                rows={2}
                                className="resize-none"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>

      {/* General Notes */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center">
              <MessageSquare className="h-5 w-5 text-muted-foreground" />
            </div>
            <div>
              <CardTitle className="text-base">Notas Generales</CardTitle>
              <CardDescription>
                Agrega cualquier observación adicional del mantenimiento
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Textarea
            value={generalNotes}
            onChange={(e) => setGeneralNotes(e.target.value)}
            placeholder="Notas adicionales sobre el mantenimiento realizado..."
            rows={4}
            className="resize-none"
          />
        </CardContent>
      </Card>

      {/* Sticky Save Button (mobile) */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-background/95 backdrop-blur border-t md:hidden z-50">
        <Button
          onClick={handleSave}
          disabled={saveMutation.isPending}
          className="w-full gap-2"
          size="lg"
        >
          {saveMutation.isPending ? (
            <>
              <Sparkles className="h-4 w-4 animate-pulse" />
              Guardando...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Guardar Mantenimiento ({stats.progress}%)
            </>
          )}
        </Button>
      </div>
    </div>
  );
};

export default MaintenanceExecution;
