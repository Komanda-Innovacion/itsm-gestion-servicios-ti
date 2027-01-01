import { useState, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Mail, UserRound } from "lucide-react";
import type { MeetingAttendee } from "@/types/meetings";
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_DIALOG_CONTENT,
  GESTION_DIALOG_DESCRIPTION,
  GESTION_DIALOG_FOOTER,
  GESTION_DIALOG_HEADER,
  GESTION_DIALOG_TITLE,
} from "@/components/gestion/gestionStyles";

interface SendEmailDialogProps {
  attendees: MeetingAttendee[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSend: (selected: MeetingAttendee[]) => void;
  isSending: boolean;
}

export function SendEmailDialog({
  attendees,
  open,
  onOpenChange,
  onSend,
  isSending,
}: SendEmailDialogProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(attendees.map((a) => a.id)),
  );

  const eligibleAttendees = useMemo(
    () => attendees.filter((a) => a.guest_email || a.profile?.username),
    [attendees],
  );

  const allSelected = selectedIds.size === eligibleAttendees.length;

  useMemo(() => {
    if (open) {
      setSelectedIds(new Set(attendees.map((a) => a.id)));
    }
  }, [open, attendees]);

  function toggleAll() {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(eligibleAttendees.map((a) => a.id)));
    }
  }

  function toggle(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function handleSend() {
    const selected = attendees.filter((a) => selectedIds.has(a.id));
    onSend(selected);
  }

  function getDisplayName(a: MeetingAttendee) {
    return a.profile?.full_name || a.guest_name || "Invitado";
  }

  function getEmail(a: MeetingAttendee) {
    return a.guest_email || a.profile?.username || null;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(GESTION_DIALOG_CONTENT, "sm:max-w-md")}>
        <DialogHeader className={GESTION_DIALOG_HEADER}>
          <DialogTitle className={GESTION_DIALOG_TITLE}>Enviar minuta por correo</DialogTitle>
          <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
            Selecciona a los participantes que recibirán la minuta.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col px-5 py-4">
          <div className="flex items-center gap-2 pb-3">
            <Checkbox id="select-all" checked={allSelected} onCheckedChange={toggleAll} />
            <Label htmlFor="select-all" className="cursor-pointer text-xs font-medium text-slate-300">
              {allSelected ? "Deseleccionar todos" : "Seleccionar todos"}
            </Label>
            <span className="ml-auto text-[11px] text-slate-500 tabular-nums">
              {selectedIds.size} de {eligibleAttendees.length}
            </span>
          </div>

          <div className="border-t border-white/[0.06] pt-2" />

          <ScrollArea className="max-h-72 flex-1">
            <div className="space-y-1.5 py-2">
              {eligibleAttendees.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.04]"
                >
                  <Checkbox
                    id={`attendee-${a.id}`}
                    checked={selectedIds.has(a.id)}
                    onCheckedChange={() => toggle(a.id)}
                  />
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04]">
                    <UserRound className="h-3.5 w-3.5 text-slate-400" />
                  </div>
                  <Label
                    htmlFor={`attendee-${a.id}`}
                    className="flex flex-1 cursor-pointer items-center justify-between gap-2"
                  >
                    <span className="text-xs font-medium text-slate-200">
                      {getDisplayName(a)}
                      {a.status !== "presente" && (
                        <span className="ml-1.5 text-[10px] text-slate-500">(Ausente)</span>
                      )}
                    </span>
                    {getEmail(a) && (
                      <span className="max-w-[170px] truncate text-[10px] text-slate-500">
                        {getEmail(a)}
                      </span>
                    )}
                  </Label>
                </div>
              ))}
              {eligibleAttendees.length === 0 && (
                <p className="py-4 text-center text-xs text-slate-500">
                  No hay asistentes con correo registrado
                </p>
              )}
            </div>
          </ScrollArea>
        </div>

        <DialogFooter className={cn(GESTION_DIALOG_FOOTER, "flex gap-2")}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isSending}
            className={GESTION_BUTTON_OUTLINE}
          >
            Cancelar
          </Button>
          <Button
            size="sm"
            onClick={handleSend}
            disabled={selectedIds.size === 0 || isSending}
            className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
          >
            <Mail className="h-3.5 w-3.5" />
            {isSending ? "Enviando..." : `Enviar (${selectedIds.size})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
