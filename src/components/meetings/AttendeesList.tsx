import { CheckCircle2, XCircle, UserRound } from "lucide-react";
import type { MeetingAttendee } from "@/types/meetings";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

interface AttendeesListProps {
  attendees: MeetingAttendee[];
}

export function AttendeesList({ attendees }: AttendeesListProps) {
  const present = attendees.filter((a) => a.status === "presente");
  const absent = attendees.filter((a) => a.status === "ausente_justificado");

  function getDisplayName(a: MeetingAttendee) {
    return a.profile?.full_name || a.guest_name || "Invitado";
  }

  function getInitials(a: MeetingAttendee) {
    const name = a.profile?.full_name || a.guest_name || "?";
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  }

  function renderAttendee(attendee: MeetingAttendee) {
    return (
      <div key={attendee.id} className="flex items-center gap-2 text-sm">
        {attendee.user_id ? (
          <Avatar className="h-6 w-6">
            <AvatarFallback className="text-xs">{getInitials(attendee)}</AvatarFallback>
          </Avatar>
        ) : (
          <div className="h-6 w-6 rounded-full bg-muted flex items-center justify-center">
            <UserRound className="h-3 w-3 text-muted-foreground" />
          </div>
        )}
        <span>{getDisplayName(attendee)}</span>
        {!attendee.user_id && (
          <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4">
            Invitado
          </Badge>
        )}
        {attendee.role && (
          <Badge variant="secondary" className="text-xs">
            {attendee.role}
          </Badge>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-green-500" />
          Asistentes ({present.length})
        </h4>
        <div className="space-y-2">
          {present.map(renderAttendee)}
          {present.length === 0 && (
            <p className="text-sm text-muted-foreground">Sin asistentes registrados</p>
          )}
        </div>
      </div>

      {absent.length > 0 && (
        <div>
          <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
            <XCircle className="h-4 w-4 text-amber-500" />
            Ausencias justificadas ({absent.length})
          </h4>
          <div className="space-y-2">
            {absent.map((attendee) => (
              <div
                key={attendee.id}
                className="flex items-center gap-2 text-sm text-muted-foreground"
              >
                {attendee.user_id ? (
                  <Avatar className="h-6 w-6">
                    <AvatarFallback className="text-xs">{getInitials(attendee)}</AvatarFallback>
                  </Avatar>
                ) : (
                  <div className="h-6 w-6 rounded-full bg-muted flex items-center justify-center">
                    <UserRound className="h-3 w-3 text-muted-foreground" />
                  </div>
                )}
                <span>{getDisplayName(attendee)}</span>
                {!attendee.user_id && (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4">
                    Invitado
                  </Badge>
                )}
                {attendee.role && (
                  <Badge variant="secondary" className="text-xs">
                    {attendee.role}
                  </Badge>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
