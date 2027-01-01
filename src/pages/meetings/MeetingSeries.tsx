import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { prepareOptimistic, removeListItem, restoreQueries } from "@/lib/optimisticUpdate";

const MEETING_SERIES_QUERY_KEY = ["meeting-series"];
import { meetingMinutesService } from "@/services/meetingMinutesService";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { MeetingSeriesDialog } from "@/components/meetings/MeetingSeriesDialog";
import { Plus, Edit, Trash2, FolderOpen, RefreshCw } from "lucide-react";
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
  GESTION_BADGE_NEUTRAL,
  GESTION_BUTTON_GHOST,
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_EMPTY,
  GESTION_SURFACE,
} from "@/components/gestion/gestionStyles";

const frequencyLabels: Record<string, string> = {
  semanal: "Semanal",
  quincenal: "Quincenal",
  mensual: "Mensual",
  bimestral: "Bimestral",
  trimestral: "Trimestral",
};

const ALERT_DARK = "border border-white/[0.08] bg-[#131722] text-slate-100 sm:rounded-2xl";

export default function MeetingSeries() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editData, setEditData] = useState<any>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: series = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ["meeting-series"],
    queryFn: () => meetingMinutesService.fetchSeries(),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => meetingMinutesService.deleteSeries(id),
    onMutate: async (id) => {
      const snapshot = await prepareOptimistic(queryClient, MEETING_SERIES_QUERY_KEY);
      removeListItem<{ id: string }>(queryClient, MEETING_SERIES_QUERY_KEY, id);
      return { snapshot };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: MEETING_SERIES_QUERY_KEY });
      toast.success("Serie eliminada");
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
            Series de reuniones
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Agrupa reuniones recurrentes bajo una misma serie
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
            <Plus className="h-3.5 w-3.5" /> Nueva Serie
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-2xl bg-white/[0.04]" />
          ))}
        </div>
      ) : series.length === 0 ? (
        <div className={GESTION_EMPTY}>
          <FolderOpen className="h-8 w-8 text-slate-500" />
          <p className="text-sm font-medium text-slate-200">No hay series creadas</p>
          <p className="text-xs text-slate-400">
            Crea series para agrupar reuniones de un mismo tipo.
          </p>
        </div>
      ) : (
        <div className={cn(GESTION_CARD, "overflow-hidden")}>
          {series.map((item, index) => (
            <div
              key={item.id}
              className={cn(
                "flex items-center justify-between gap-3 px-4 py-3",
                index > 0 && "border-t border-white/[0.06]",
              )}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-sm font-medium text-slate-100">{item.name}</h3>
                  {item.frequency && (
                    <Badge
                      variant="outline"
                      className={cn(
                        "h-5 px-2 text-[10px] font-medium",
                        GESTION_BADGE_NEUTRAL,
                      )}
                    >
                      {frequencyLabels[item.frequency] || item.frequency}
                    </Badge>
                  )}
                </div>
                {item.description && (
                  <p className="mt-1 truncate text-xs text-slate-400">{item.description}</p>
                )}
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

      <MeetingSeriesDialog open={dialogOpen} onOpenChange={setDialogOpen} editData={editData} />

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent className={ALERT_DARK}>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-100">¿Eliminar serie?</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              Esta acción no se puede deshacer. Las minutas asociadas no se eliminarán.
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
