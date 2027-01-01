import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { prepareOptimistic, removeListItem, restoreQueries } from "@/lib/optimisticUpdate";

const MEETING_TEMPLATES_QUERY_KEY = ["meeting-templates"];
import { meetingMinutesService } from "@/services/meetingMinutesService";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MeetingTemplateDialog } from "@/components/meetings/MeetingTemplateDialog";
import { Plus, Edit, Trash2, FileText, RefreshCw, MapPin } from "lucide-react";
import { toast } from "sonner";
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
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_GHOST,
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_EMPTY,
  GESTION_SURFACE,
} from "@/components/gestion/gestionStyles";

const ALERT_DARK = "border border-white/[0.08] bg-[#131722] text-slate-100 sm:rounded-2xl";

export default function MeetingTemplates() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editData, setEditData] = useState<any>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: templates = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ["meeting-templates"],
    queryFn: () => meetingMinutesService.fetchTemplates(),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => meetingMinutesService.deleteTemplate(id),
    onMutate: async (id) => {
      const snapshot = await prepareOptimistic(queryClient, MEETING_TEMPLATES_QUERY_KEY);
      removeListItem<{ id: string }>(queryClient, MEETING_TEMPLATES_QUERY_KEY, id);
      return { snapshot };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: MEETING_TEMPLATES_QUERY_KEY });
      toast.success("Plantilla eliminada");
      setDeleteId(null);
    },
    onError: (error: any, _id, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error(error.message || "Error al eliminar");
    },
  });

  const handleEdit = (item: any) => {
    setEditData(item);
    setDialogOpen(true);
  };

  return (
    <div className={GESTION_SURFACE}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            Plantillas de reuniones
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Define formatos predefinidos para reuniones recurrentes
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
            Actualizar
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditData(null);
              setDialogOpen(true);
            }}
            className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
          >
            <Plus className="h-3.5 w-3.5" /> Nueva Plantilla
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-2xl bg-white/[0.04]" />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <div className={GESTION_EMPTY}>
          <FileText className="h-8 w-8 text-slate-500" />
          <p className="text-sm font-medium text-slate-200">No hay plantillas creadas</p>
          <p className="text-xs text-slate-400">
            Crea plantillas para agilizar la captura de reuniones recurrentes.
          </p>
        </div>
      ) : (
        <div className={cn(GESTION_CARD, "overflow-hidden")}>
          {templates.map((item, index) => (
            <div
              key={item.id}
              className={cn(
                "flex items-center justify-between gap-3 px-4 py-3",
                index > 0 && "border-t border-white/[0.06]",
              )}
            >
              <div className="min-w-0">
                <h3 className="truncate text-sm font-medium text-slate-100">{item.name}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                  {item.description && <span className="truncate">{item.description}</span>}
                  {item.default_location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {item.default_location}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Editar ${item.name}`}
                  className={cn(GESTION_BUTTON_GHOST, "h-8 w-8")}
                  onClick={() => handleEdit(item)}
                >
                  <Edit className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Eliminar ${item.name}`}
                  className={cn(GESTION_BUTTON_GHOST, "h-8 w-8 hover:text-rose-400")}
                  onClick={() => setDeleteId(item.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <MeetingTemplateDialog open={dialogOpen} onOpenChange={setDialogOpen} editData={editData} />

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className={ALERT_DARK}>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-100">¿Eliminar plantilla?</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(GESTION_BUTTON_OUTLINE, "sm:mt-0")}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              className="bg-rose-600 text-white hover:bg-rose-500"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
