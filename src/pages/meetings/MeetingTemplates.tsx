import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { prepareOptimistic, removeListItem, restoreQueries } from "@/lib/optimisticUpdate";

const MEETING_TEMPLATES_QUERY_KEY = ["meeting-templates"];
import { meetingMinutesService } from "@/services/meetingMinutesService";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MeetingTemplateDialog } from "@/components/meetings/MeetingTemplateDialog";
import { Plus, Edit, Trash2, FileText } from "lucide-react";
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

export default function MeetingTemplates() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editData, setEditData] = useState<any>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: templates = [], isLoading } = useQuery({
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
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Plantillas de Reuniones</h1>
          <p className="text-muted-foreground">
            Define formatos predefinidos para reuniones recurrentes
          </p>
        </div>
        <Button
          onClick={() => {
            setEditData(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4 mr-1" /> Nueva Plantilla
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
            <FileText className="h-12 w-12" />
            <p className="text-lg font-medium">No hay plantillas creadas</p>
            <p className="text-sm">
              Crea plantillas para agilizar la captura de reuniones recurrentes.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {templates.map((item) => (
            <Card key={item.id}>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <h3 className="font-medium">{item.name}</h3>
                  <div className="mt-1 text-sm text-muted-foreground">
                    {item.description && <span>{item.description}</span>}
                    {item.default_location && (
                      <span className="ml-2">📍 {item.default_location}</span>
                    )}
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" onClick={() => handleEdit(item)}>
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => setDeleteId(item.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <MeetingTemplateDialog open={dialogOpen} onOpenChange={setDialogOpen} editData={editData} />

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar plantilla?</AlertDialogTitle>
            <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              className="bg-destructive"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
