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
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Mail, UserRound, UserX } from "lucide-react";
import type { MeetingAttendee } from "@/types/meetings";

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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Enviar minuta por correo</DialogTitle>
          <DialogDescription>
            Selecciona los participantes a quienes deseas enviar la minuta (incluye ausentes con
            correo registrado).
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2 pb-2">
          <Checkbox id="select-all" checked={allSelected} onCheckedChange={toggleAll} />
          <Label htmlFor="select-all" className="text-sm font-medium cursor-pointer">
            {allSelected ? "Deseleccionar todos" : "Seleccionar todos"}
          </Label>
          <span className="text-xs text-muted-foreground ml-auto">
            {selectedIds.size} de {eligibleAttendees.length}
          </span>
        </div>

        <Separator />

        <ScrollArea className="max-h-72">
          <div className="space-y-3 py-2">
            {eligibleAttendees.map((a) => (
              <div key={a.id} className="flex items-center gap-3">
                <Checkbox
                  id={`attendee-${a.id}`}
                  checked={selectedIds.has(a.id)}
                  onCheckedChange={() => toggle(a.id)}
                />
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted">
                  <UserRound className="h-3.5 w-3.5 text-muted-foreground" />
                </div>
                <Label
                  htmlFor={`attendee-${a.id}`}
                  className="flex flex-1 items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="text-sm font-medium">
                    {getDisplayName(a)}
                    {a.status !== "presente" && (
                      <span className="text-xs text-muted-foreground ml-2">(Ausente)</span>
                    )}
                  </span>
                  {getEmail(a) && (
                    <span className="text-xs text-muted-foreground truncate max-w-[180px]">
                      {getEmail(a)}
                    </span>
                  )}
                </Label>
              </div>
            ))}
            {eligibleAttendees.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">
                No hay asistentes con correo registrado
              </p>
            )}
          </div>
        </ScrollArea>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSending}>
            Cancelar
          </Button>
          <Button onClick={handleSend} disabled={selectedIds.size === 0 || isSending}>
            {isSending ? (
              <>Enviando...</>
            ) : (
              <>
                <Mail className="h-4 w-4 mr-1" /> Enviar ({selectedIds.size})
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
