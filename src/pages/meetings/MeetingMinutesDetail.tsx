import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { meetingMinutesService } from "@/services/meetingMinutesService";
import { acuerdoService } from "@/services/acuerdoService";
import { MeetingDetailView } from "@/components/meetings/MeetingDetailView";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useDetalleUbicacion } from "@/contexts/LocationContext";
import type { ActionItemStatus, MeetingAttendee } from "@/types/meetings";

export default function MeetingMinutesDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();

  const {
    data: meeting,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["meeting-minute", id],
    queryFn: () => meetingMinutesService.fetchById(id!),
    enabled: !!id,
  });

  const emailMutation = useMutation({
    mutationFn: async (selectedAttendees: MeetingAttendee[]) => {
      if (!selectedAttendees.length) throw new Error("No hay asistentes seleccionados");
      const filteredAttendees = selectedAttendees.map((a) => ({
        user_id: a.user_id || undefined,
        guest_name: a.guest_name || undefined,
        guest_email: a.guest_email || undefined,
      }));
      await meetingMinutesService.sendEmail(meeting!.id, filteredAttendees);
    },
    onSuccess: () => {
      toast.success("Minuta enviada por correo a los asistentes seleccionados");
    },
    onError: (error: any) => {
      toast.error(error.message || "Error al enviar el correo");
    },
  });

  const { data: acuerdosVinculados } = useQuery({
    queryKey: ["acuerdos-por-minuta", id],
    queryFn: () => acuerdoService.fetchByMinutaId(id!),
    enabled: !!id,
  });

  useDetalleUbicacion(
    meeting
      ? {
          etiqueta: meeting.title,
          copiar: meeting.id,
        }
      : null,
  );

  const syncMutation = useMutation({
    mutationFn: () => meetingMinutesService.syncActionItemsToAcuerdos(id!),
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["acuerdos-por-minuta", id] });
      queryClient.invalidateQueries({ queryKey: ["acuerdos"] });
      queryClient.invalidateQueries({ queryKey: ["meeting-minute", id] });
      toast.success(`${count} acuerdo(s) generado(s) desde el plan de acción`);
    },
    onError: (error: any) => {
      toast.error(error.message || "Error al sincronizar");
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ itemId, newStatus }: { itemId: string; newStatus: ActionItemStatus }) =>
      meetingMinutesService.updateActionItemStatus(itemId, newStatus),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meeting-minute", id] });
      toast.success("Estado actualizado");
    },
    onError: (error: any) => {
      toast.error(error.message || "Error al actualizar estado");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => meetingMinutesService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meeting-minutes"] });
      toast.success("Minuta eliminada");
      navigate("/gestion/minutas");
    },
    onError: (error: any) => {
      toast.error(error.message || "Error al eliminar la minuta");
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64" />
        <Skeleton className="h-32" />
      </div>
    );
  }

  if (error || !meeting) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-12">
          <AlertCircle className="h-12 w-12 text-destructive" />
          <p className="text-lg font-medium">Minuta no encontrada</p>
          <Button variant="outline" onClick={() => navigate("/gestion/minutas")}>
            Volver
          </Button>
        </CardContent>
      </Card>
    );
  }

  const handleSendEmail = (selectedAttendees: MeetingAttendee[]) => {
    emailMutation.mutate(selectedAttendees);
  };

  const handleDelete = () => {
    deleteMutation.mutate(meeting.id);
  };

  const handleStatusChange = (itemId: string, newStatus: ActionItemStatus) => {
    statusMutation.mutate({ itemId, newStatus });
  };

  return (
    <div className="max-w-4xl mx-auto">
      <MeetingDetailView
        meeting={meeting}
        onSendEmail={handleSendEmail}
        onDelete={handleDelete}
        onStatusChange={handleStatusChange}
        isAdmin={isAdmin}
        isDeleting={deleteMutation.isPending}
        isSendingEmail={emailMutation.isPending}
        acuerdosVinculados={acuerdosVinculados || []}
        isSyncing={syncMutation.isPending}
        onSyncToAcuerdos={() => syncMutation.mutate()}
      />
    </div>
  );
}
