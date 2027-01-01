import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { meetingMinutesService } from "@/services/meetingMinutesService";
import { acuerdoService } from "@/services/acuerdoService";
import { MeetingDetailView } from "@/components/meetings/MeetingDetailView";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useDetalleUbicacion } from "@/contexts/LocationContext";
import type { ActionItemStatus, MeetingAttendee } from "@/types/meetings";
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_OUTLINE,
  GESTION_EMPTY,
  GESTION_SURFACE,
} from "@/components/gestion/gestionStyles";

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
      <div className={cn(GESTION_SURFACE, "space-y-4")}>
        <Skeleton className="h-8 w-64 bg-white/[0.04]" />
        <Skeleton className="h-56 rounded-2xl bg-white/[0.04]" />
        <Skeleton className="h-32 rounded-2xl bg-white/[0.04]" />
      </div>
    );
  }

  if (error || !meeting) {
    return (
      <div className={GESTION_SURFACE}>
        <div className={GESTION_EMPTY}>
          <AlertCircle className="h-8 w-8 text-rose-400" />
          <p className="text-sm font-medium text-slate-200">Minuta no encontrada</p>
          <Button
            variant="outline"
            onClick={() => navigate("/gestion/minutas")}
            className={cn(GESTION_BUTTON_OUTLINE, "mt-2")}
          >
            Volver
          </Button>
        </div>
      </div>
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
    <div className={cn(GESTION_SURFACE, "mx-auto max-w-5xl")}>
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
