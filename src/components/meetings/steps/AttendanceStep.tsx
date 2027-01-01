import { useMemo, useState } from "react";
import { useFormContext, useFieldArray } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { UserPlus, X, CheckCircle2, AlertCircle, UserRound, History } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  getSavedAttendees,
  saveAttendee,
  removeSavedAttendee,
  savedAttendeeKey,
  type SavedAttendee,
} from "@/services/savedAttendeesService";
import type { AttendanceStatus } from "@/types/meetings";

interface AttendanceFormValues {
  attendees: Array<{
    user_id?: string;
    guest_name?: string;
    guest_email?: string;
    role?: string;
    status: AttendanceStatus;
  }>;
}
import { InfoTooltip } from "@/components/intelligence-dashboard/InfoTooltip";
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_GHOST,
  GESTION_BUTTON_OUTLINE,
  GESTION_INPUT,
  GESTION_PANEL,
  GESTION_SELECT_CONTENT,
  GESTION_SELECT_ITEM,
  GESTION_SELECT_TRIGGER,
} from "@/components/gestion/gestionStyles";

interface AttendanceStepProps {
  profiles: { id: string; full_name: string | null; role: string }[];
  profilesLoading?: boolean;
}

type AddMode = "user" | "guest";

export function AttendanceStep({ profiles, profilesLoading }: AttendanceStepProps) {
  const form = useFormContext<AttendanceFormValues>();
  const { fields, append, remove, update } = useFieldArray({
    control: form.control,
    name: "attendees",
  });

  const [addMode, setAddMode] = useState<AddMode>("user");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [savedAttendees, setSavedAttendees] = useState<SavedAttendee[]>(() => getSavedAttendees());

  const availableProfiles = profiles.filter((p) => !fields.some((f) => f.user_id === p.id));

  const rememberAttendee = (entry: SavedAttendee) => {
    saveAttendee(entry);
    setSavedAttendees(getSavedAttendees());
  };

  const addAttendee = () => {
    if (addMode === "user") {
      if (!selectedUserId) return;
      const profile = profiles.find((p) => p.id === selectedUserId);
      append({
        user_id: selectedUserId,
        role: "",
        status: "presente" as AttendanceStatus,
      });
      rememberAttendee({
        kind: "user",
        user_id: selectedUserId,
        display_name: profile?.full_name || "Usuario del sistema",
        updated_at: new Date().toISOString(),
      });
      setSelectedUserId("");
    } else {
      if (!guestName.trim()) return;
      append({
        guest_name: guestName.trim(),
        guest_email: guestEmail.trim() || undefined,
        user_id: undefined,
        role: "",
        status: "presente" as AttendanceStatus,
      });
      rememberAttendee({
        kind: "guest",
        guest_name: guestName.trim(),
        guest_email: guestEmail.trim() || undefined,
        display_name: guestName.trim(),
        updated_at: new Date().toISOString(),
      });
      setGuestName("");
      setGuestEmail("");
    }
  };

  const canAdd = addMode === "user" ? !!selectedUserId : !!guestName.trim();

  const fieldKeys = useMemo(
    () =>
      new Set(
        fields.map((f) =>
          f.user_id
            ? `user:${f.user_id}`
            : f.guest_email?.trim()
              ? `guest:${f.guest_email.trim().toLowerCase()}`
              : `guest:${(f.guest_name || "").trim().toLowerCase()}`,
        ),
      ),
    [fields],
  );

  const availableSuggestions = savedAttendees.filter((s) => !fieldKeys.has(savedAttendeeKey(s)));

  const addSaved = (s: SavedAttendee) => {
    if (s.kind === "user" && s.user_id) {
      append({ user_id: s.user_id, role: "", status: "presente" as AttendanceStatus });
    } else {
      append({
        guest_name: s.guest_name || s.display_name,
        guest_email: s.guest_email || undefined,
        user_id: undefined,
        role: "",
        status: "presente" as AttendanceStatus,
      });
    }
  };

  const forgetSaved = (s: SavedAttendee) => {
    removeSavedAttendee(s);
    setSavedAttendees(getSavedAttendees());
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5">
        <h3 className="text-sm font-semibold tracking-tight text-slate-100">Lista de asistencia</h3>
        <InfoTooltip label="Ayuda sobre la asistencia">
          Agrega usuarios del sistema o invitados externos. Los participantes recordados se
          guardan solo en este navegador.
        </InfoTooltip>
      </div>

      <div className="flex w-fit rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5">
        <button
          type="button"
          onClick={() => setAddMode("user")}
          className={cn(
            "rounded-md px-3 py-1 text-xs transition-colors",
            addMode === "user"
              ? "bg-white/[0.08] font-medium text-slate-100"
              : "text-slate-400 hover:text-slate-200",
          )}
        >
          Usuario del sistema
        </button>
        <button
          type="button"
          onClick={() => setAddMode("guest")}
          className={cn(
            "rounded-md px-3 py-1 text-xs transition-colors",
            addMode === "guest"
              ? "bg-white/[0.08] font-medium text-slate-100"
              : "text-slate-400 hover:text-slate-200",
          )}
        >
          Invitado externo
        </button>
      </div>

      <div className="flex gap-2">
        {addMode === "user" ? (
          <>
            {profilesLoading ? (
              <div className="h-9 flex-1 animate-pulse rounded-lg bg-white/[0.04]" />
            ) : (
              <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                <SelectTrigger className={cn(GESTION_SELECT_TRIGGER, "flex-1")}>
                  <SelectValue placeholder="Seleccionar persona..." />
                </SelectTrigger>
                <SelectContent className={GESTION_SELECT_CONTENT}>
                  {availableProfiles.map((p) => (
                    <SelectItem key={p.id} value={p.id} className={GESTION_SELECT_ITEM}>
                      {p.full_name || "Sin nombre"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </>
        ) : (
          <div className="flex flex-1 gap-2">
            <Input
              placeholder="Nombre del invitado *"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              className={cn(GESTION_INPUT, "flex-1")}
            />
            <Input
              placeholder="Email (opcional)"
              value={guestEmail}
              onChange={(e) => setGuestEmail(e.target.value)}
              className={cn(GESTION_INPUT, "w-48")}
              type="email"
            />
          </div>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addAttendee}
          disabled={!canAdd}
          aria-label="Agregar asistente"
          className={cn(GESTION_BUTTON_OUTLINE, "h-9")}
        >
          <UserPlus className="h-3.5 w-3.5" />
        </Button>
      </div>

      {availableSuggestions.length > 0 && (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <History className="h-3.5 w-3.5" />
            Participantes recordados
          </p>
          <div className="flex flex-wrap gap-1.5">
            {availableSuggestions.map((s) => (
              <div
                key={savedAttendeeKey(s)}
                className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] py-0.5 pl-2 pr-1 text-[11px] text-slate-300"
              >
                <button
                  type="button"
                  onClick={() => addSaved(s)}
                  className="flex items-center gap-1.5 transition-colors hover:text-slate-100"
                >
                  <span className="font-medium">{s.display_name}</span>
                  {s.kind === "guest" && s.guest_email && (
                    <span className="text-slate-500">{s.guest_email}</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => forgetSaved(s)}
                  aria-label={`Olvidar ${s.display_name}`}
                  className="rounded-full p-0.5 text-slate-500 transition-colors hover:bg-white/[0.08] hover:text-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        {fields.map((field, index) => {
          const profile = field.user_id ? profiles.find((p) => p.id === field.user_id) : null;
          const displayName = profile?.full_name || field.guest_name || "Usuario";
          const initials = profile?.full_name
            ? profile.full_name
                .split(" ")
                .map((n) => n[0])
                .join("")
                .toUpperCase()
                .slice(0, 2)
            : field.guest_name
              ? field.guest_name
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .toUpperCase()
                  .slice(0, 2)
              : "?";

          return (
            <div
              key={field.id}
              className={cn(GESTION_PANEL, "flex items-center gap-2.5 px-3 py-2")}
            >
              {field.user_id ? (
                <Avatar className="h-7 w-7">
                  <AvatarFallback className="bg-white/[0.06] text-[10px] text-slate-300">
                    {initials}
                  </AvatarFallback>
                </Avatar>
              ) : (
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.06]">
                  <UserRound className="h-3.5 w-3.5 text-slate-400" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-slate-200">{displayName}</p>
                {!field.user_id && field.guest_email && (
                  <p className="truncate text-[10px] text-slate-500">{field.guest_email}</p>
                )}
              </div>
              <Input
                placeholder="Rol"
                className={cn(GESTION_INPUT, "h-7 w-28 text-xs")}
                value={field.role || ""}
                onChange={(e) => update(index, { ...field, role: e.target.value })}
              />
              <Select
                value={field.status}
                onValueChange={(v) => update(index, { ...field, status: v as AttendanceStatus })}
              >
                <SelectTrigger className={cn(GESTION_SELECT_TRIGGER, "h-7 w-36 text-xs")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className={GESTION_SELECT_CONTENT}>
                  <SelectItem value="presente" className={GESTION_SELECT_ITEM}>
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                      Presente
                    </span>
                  </SelectItem>
                  <SelectItem value="ausente_justificado" className={GESTION_SELECT_ITEM}>
                    <span className="flex items-center gap-1.5">
                      <AlertCircle className="h-3 w-3 text-slate-400" />
                      Ausente justificado
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Quitar ${displayName}`}
                className={cn(GESTION_BUTTON_GHOST, "h-7 w-7 hover:text-rose-400")}
                onClick={() => remove(index)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          );
        })}
        {fields.length === 0 && (
          <div className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-xs text-slate-500">
            No hay asistentes agregados. Selecciona personas de la lista o agrega invitados
            externos.
          </div>
        )}
      </div>
    </div>
  );
}
