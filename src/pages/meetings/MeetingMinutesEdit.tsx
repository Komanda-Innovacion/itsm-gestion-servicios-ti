import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { meetingMinutesService } from "@/services/meetingMinutesService";
import { MeetingWizard } from "@/components/meetings/MeetingWizard";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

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
      <div className="max-w-4xl mx-auto space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96" />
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

  return (
    <div className="max-w-4xl mx-auto">
      <MeetingWizard editData={meeting} />
    </div>
  );
}
