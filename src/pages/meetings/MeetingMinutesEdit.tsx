import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { meetingMinutesService } from "@/services/meetingMinutesService";
import { MeetingWizard } from "@/components/meetings/MeetingWizard";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_OUTLINE,
  GESTION_EMPTY,
  GESTION_SURFACE,
} from "@/components/gestion/gestionStyles";

export default function MeetingMinutesEdit() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const {
    data: meeting,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["meeting-minute", id],
    queryFn: () => meetingMinutesService.fetchById(id!),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className={cn(GESTION_SURFACE, "space-y-4")}>
        <Skeleton className="h-8 w-64 bg-white/[0.04]" />
        <Skeleton className="h-96 rounded-2xl bg-white/[0.04]" />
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

  return <MeetingWizard editData={meeting} />;
}
