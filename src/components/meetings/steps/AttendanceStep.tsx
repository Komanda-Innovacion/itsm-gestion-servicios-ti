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

interface AttendanceStepProps {
  profiles: { id: string; full_name: string | null; role: string }[];
  profilesLoading?: boolean;
}

type AddMode = "user" | "guest";

export function AttendanceStep({ profiles, profilesLoading }: AttendanceStepProps) {
  const form = useFormContext();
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
      <h3 className="text-lg font-medium">Lista de asistencia</h3>

      <div className="flex gap-2 items-center">
        <div className="flex rounded-lg border p-0.5 bg-muted/50">
          <button
            type="button"
            onClick={() => setAddMode("user")}
            className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
              addMode === "user"
                ? "bg-background text-foreground shadow-sm font-medium"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Usuario del sistema
          </button>
          <button
            type="button"
            onClick={() => setAddMode("guest")}
            className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
              addMode === "guest"
                ? "bg-background text-foreground shadow-sm font-medium"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Invitado externo
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        {addMode === "user" ? (
          <>
            {profilesLoading ? (
              <div className="flex-1 h-10 bg-muted animate-pulse rounded-md" />
            ) : (
              <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Seleccionar persona..." />
                </SelectTrigger>
                <SelectContent>
                  {availableProfiles.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.full_name || "Sin nombre"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </>
        ) : (
          <div className="flex-1 flex gap-2">
            <Input
              placeholder="Nombre del invitado *"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              className="flex-1"
            />
            <Input
              placeholder="Email (opcional)"
              value={guestEmail}
              onChange={(e) => setGuestEmail(e.target.value)}
              className="w-48"
              type="email"
            />
          </div>
        )}
        <Button type="button" variant="outline" onClick={addAttendee} disabled={!canAdd}>
          <UserPlus className="h-4 w-4" />
        </Button>
      </div>

      {availableSuggestions.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium flex items-center gap-1.5 text-muted-foreground">
            <History className="h-4 w-4" />
            Participantes recordados
          </p>
          <div className="flex flex-wrap gap-2">
            {availableSuggestions.map((s) => (
              <div
                key={savedAttendeeKey(s)}
                className="flex items-center gap-1 rounded-full border bg-muted/40 pl-2 pr-1 py-1 text-xs"
              >
                <button
                  type="button"
                  onClick={() => addSaved(s)}
                  className="flex items-center gap-1.5 hover:text-foreground transition-colors"
                >
                  <span className="font-medium">{s.display_name}</span>
                  {s.kind === "guest" && s.guest_email && (
                    <span className="text-muted-foreground">{s.guest_email}</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => forgetSaved(s)}
                  aria-label={`Olvidar ${s.display_name}`}
                  className="p-0.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-background transition-colors"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Se guardan en este navegador al agregar asistentes. Haz clic para añadirlos de nuevo.
          </p>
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
            <div key={field.id} className="flex items-center gap-3 p-2 rounded-lg border">
              {field.user_id ? (
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                </Avatar>
              ) : (
                <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
                  <UserRound className="h-4 w-4 text-muted-foreground" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{displayName}</p>
                {!field.user_id && field.guest_email && (
                  <p className="text-xs text-muted-foreground truncate">{field.guest_email}</p>
                )}
              </div>
              <Input
                placeholder="Rol"
                className="h-8 w-32 text-xs"
                value={field.role || ""}
                onChange={(e) => update(index, { ...field, role: e.target.value })}
              />
              <Select
                value={field.status}
                onValueChange={(v) => update(index, { ...field, status: v as AttendanceStatus })}
              >
                <SelectTrigger className="h-8 w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="presente">
                    <span className="flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3 text-green-500" />
                      Presente
                    </span>
                  </SelectItem>
                  <SelectItem value="ausente_justificado">
                    <span className="flex items-center gap-1">
                      <AlertCircle className="h-3 w-3 text-amber-500" />
                      Ausente justificado
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => remove(index)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          );
        })}
        {fields.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-4">
            No hay asistentes agregados. Selecciona personas de la lista o agrega invitados
            externos.
          </p>
        )}
      </div>
    </div>
  );
}
