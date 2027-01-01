import { useFormContext, useWatch } from "react-hook-form";
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  GESTION_INPUT,
  GESTION_LABEL,
  GESTION_SELECT_CONTENT,
  GESTION_SELECT_ITEM,
  GESTION_SELECT_TRIGGER,
  GESTION_TEXTAREA,
} from "@/components/gestion/gestionStyles";

interface ClosingStepProps {
  profiles: { id: string; full_name: string | null; role: string }[];
}

export function ClosingStep({ profiles }: ClosingStepProps) {
  const form = useFormContext();
  const attendees = useWatch({ control: form.control, name: "attendees" }) || [];
  const sendEmailTo = useWatch({ control: form.control, name: "send_email_to" }) || [];

  const assignableSigners = attendees.map((a: any) => {
    if (a.user_id) {
      const profile = profiles.find((p) => p.id === a.user_id);
      return { id: profile?.id || a.user_id, full_name: profile?.full_name || "Usuario" };
    }
    return { id: `guest_${a.guest_name || ""}`, full_name: a.guest_name || "Invitado" };
  });

  function getAttendeeKey(a: any, index: number): string {
    return a.user_id || a.guest_email || `guest_${a.guest_name || index}`;
  }

  const allSelectedKeys = attendees.map((a: any, i: number) => getAttendeeKey(a, i));
  const allSelected =
    allSelectedKeys.length > 0 && allSelectedKeys.every((k: string) => sendEmailTo.includes(k));

  const toggleAll = () => {
    if (allSelected) {
      form.setValue("send_email_to", []);
    } else {
      form.setValue("send_email_to", allSelectedKeys);
    }
  };

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold tracking-tight text-slate-100">Cierre</h3>

      <div className="grid gap-4 md:grid-cols-2">
        <FormField
          control={form.control}
          name="next_meeting_date"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={GESTION_LABEL}>Próxima reunión</FormLabel>
              <FormControl>
                <Input
                  type="datetime-local"
                  {...field}
                  value={field.value || ""}
                  onChange={(e) => field.onChange(e.target.value || null)}
                  className={GESTION_INPUT}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="status"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={GESTION_LABEL}>Estado de la minuta</FormLabel>
              <Select value={field.value || "borrador"} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent className={GESTION_SELECT_CONTENT}>
                  <SelectItem value="borrador" className={GESTION_SELECT_ITEM}>
                    Borrador
                  </SelectItem>
                  <SelectItem value="publicada" className={GESTION_SELECT_ITEM}>
                    Publicada
                  </SelectItem>
                  <SelectItem value="firmada" className={GESTION_SELECT_ITEM}>
                    Firmada
                  </SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <FormField
        control={form.control}
        name="next_meeting_notes"
        render={({ field }) => (
          <FormItem>
            <FormLabel className={GESTION_LABEL}>Notas para la próxima reunión</FormLabel>
            <FormControl>
              <Textarea
                {...field}
                value={field.value || ""}
                placeholder="Temas pendientes para la siguiente sesión..."
                className={cn(GESTION_TEXTAREA, "min-h-[72px]")}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="signed_by"
        render={({ field }) => (
          <FormItem>
            <FormLabel className={GESTION_LABEL}>Firma / Validación</FormLabel>
            <Select value={field.value || ""} onValueChange={(v) => field.onChange(v || null)}>
              <FormControl>
                <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                  <SelectValue placeholder="Persona que valida la minuta" />
                </SelectTrigger>
              </FormControl>
              <SelectContent className={GESTION_SELECT_CONTENT}>
                {assignableSigners.map((p) => (
                  <SelectItem key={p.id} value={p.id} className={GESTION_SELECT_ITEM}>
                    {p.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="notes"
        render={({ field }) => (
          <FormItem>
            <FormLabel className={GESTION_LABEL}>Notas adicionales</FormLabel>
            <FormControl>
              <Textarea
                {...field}
                value={field.value || ""}
                placeholder="Cualquier otra nota relevante..."
                className={cn(GESTION_TEXTAREA, "min-h-[72px]")}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="space-y-3 border-t border-white/[0.06] pt-4">
        <FormField
          control={form.control}
          name="send_email"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center gap-2 space-y-0">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  className="border-white/20 data-[state=checked]:border-indigo-500 data-[state=checked]:bg-indigo-600"
                />
              </FormControl>
              <FormLabel className="cursor-pointer text-xs font-medium text-slate-300">
                Enviar por correo a los asistentes
              </FormLabel>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="send_email_to"
          render={() => (
            <FormItem>
              {attendees.length > 0 && (
                <div className="ml-6 space-y-1.5">
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="text-[11px] text-indigo-400 hover:text-indigo-300 hover:underline"
                  >
                    {allSelected ? "Deseleccionar todos" : "Seleccionar todos"}
                  </button>
                  {attendees.map((a: any, index: number) => {
                    const key = getAttendeeKey(a, index);
                    const profile = a.user_id ? profiles.find((p) => p.id === a.user_id) : null;
                    const displayName = profile?.full_name || a.guest_name || "Invitado";
                    const initials = profile?.full_name
                      ? profile.full_name
                          .split(" ")
                          .map((n: string) => n[0])
                          .join("")
                          .toUpperCase()
                          .slice(0, 2)
                      : a.guest_name
                        ? a.guest_name
                            .split(" ")
                            .map((n: string) => n[0])
                            .join("")
                            .toUpperCase()
                            .slice(0, 2)
                        : "?";

                    return (
                      <label
                        key={key}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.04]"
                      >
                        <Checkbox
                          checked={sendEmailTo.includes(key)}
                          onCheckedChange={(checked) => {
                            const current = form.getValues("send_email_to") || [];
                            if (checked) {
                              form.setValue("send_email_to", [...current, key]);
                            } else {
                              form.setValue(
                                "send_email_to",
                                current.filter((k: string) => k !== key),
                              );
                            }
                          }}
                          className="border-white/20 data-[state=checked]:border-indigo-500 data-[state=checked]:bg-indigo-600"
                        />
                        {a.user_id ? (
                          <Avatar className="h-5 w-5">
                            <AvatarFallback className="bg-white/[0.06] text-[9px] text-slate-300">
                              {initials}
                            </AvatarFallback>
                          </Avatar>
                        ) : (
                          <div className="flex h-5 w-5 items-center justify-center rounded-full bg-white/[0.06]">
                            <UserRound className="h-3 w-3 text-slate-400" />
                          </div>
                        )}
                        <span className="text-xs text-slate-200">{displayName}</span>
                        {!a.user_id && (
                          <span className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-400">
                            Invitado
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </FormItem>
          )}
        />
      </div>
    </div>
  );
}
