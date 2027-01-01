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

  function renderAttendee(attendee: MeetingAttendee, muted = false) {
    return (
      <div
        key={attendee.id}
        className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-sm"
      >
        {attendee.user_id ? (
          <Avatar className="h-6 w-6">
            <AvatarFallback className="bg-white/[0.06] text-[10px] text-slate-300">
              {getInitials(attendee)}
            </AvatarFallback>
          </Avatar>
        ) : (
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-white/[0.06]">
            <UserRound className="h-3 w-3 text-slate-400" />
          </div>
        )}
        <span className={muted ? "text-slate-400" : "text-slate-200"}>
          {getDisplayName(attendee)}
        </span>
        {!attendee.user_id && (
          <Badge
            variant="outline"
            className="h-4 border-white/10 bg-white/[0.06] px-1.5 py-0 text-[10px] text-slate-400"
          >
            Invitado
          </Badge>
        )}
        {attendee.role && (
          <Badge
            variant="outline"
            className="h-4 border-white/10 bg-white/[0.06] px-1.5 py-0 text-[10px] text-slate-300"
          >
            {attendee.role}
          </Badge>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h4 className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-300">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          Asistentes <span className="text-slate-500 tabular-nums">({present.length})</span>
        </h4>
        <div className="space-y-1.5">
          {present.map((a) => renderAttendee(a))}
          {present.length === 0 && (
            <p className="text-xs text-slate-500">Sin asistentes registrados</p>
          )}
        </div>
      </div>

      {absent.length > 0 && (
        <div>
          <h4 className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-300">
            <XCircle className="h-3.5 w-3.5 text-slate-400" />
            Ausencias justificadas{" "}
            <span className="text-slate-500 tabular-nums">({absent.length})</span>
          </h4>
          <div className="space-y-1.5">{absent.map((a) => renderAttendee(a, true))}</div>
        </div>
      )}
    </div>
  );
}
