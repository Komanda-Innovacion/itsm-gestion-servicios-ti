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
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { UserRound } from "lucide-react";
import type { MeetingStatus } from "@/types/meetings";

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
      <h3 className="text-lg font-medium">Cierre</h3>

      <div className="grid gap-4 md:grid-cols-2">
        <FormField
          control={form.control}
          name="next_meeting_date"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Próxima reunión</FormLabel>
              <FormControl>
                <Input
                  type="datetime-local"
                  {...field}
                  value={field.value || ""}
                  onChange={(e) => field.onChange(e.target.value || null)}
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
              <FormLabel>Estado de la minuta</FormLabel>
              <Select value={field.value || "borrador"} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="borrador">Borrador</SelectItem>
                  <SelectItem value="publicada">Publicada</SelectItem>
                  <SelectItem value="firmada">Firmada</SelectItem>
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
            <FormLabel>Notas para la próxima reunión</FormLabel>
            <FormControl>
              <Textarea
                {...field}
                value={field.value || ""}
                placeholder="Temas pendientes para la siguiente sesión..."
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
            <FormLabel>Firma / Validación</FormLabel>
            <Select value={field.value || ""} onValueChange={(v) => field.onChange(v || null)}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="Persona que valida la minuta" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {assignableSigners.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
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
            <FormLabel>Notas adicionales</FormLabel>
            <FormControl>
              <Textarea
                {...field}
                value={field.value || ""}
                placeholder="Cualquier otra nota relevante..."
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="pt-4 border-t space-y-3">
        <FormField
          control={form.control}
          name="send_email"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center gap-2 space-y-0">
              <FormControl>
                <Checkbox checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
              <FormLabel className="text-base font-medium cursor-pointer">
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
                <div className="ml-6 space-y-2">
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="text-xs text-primary hover:underline"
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
                        className="flex items-center gap-2 p-2 rounded-md hover:bg-muted/50 cursor-pointer"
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
                        />
                        {a.user_id ? (
                          <Avatar className="h-6 w-6">
                            <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                          </Avatar>
                        ) : (
                          <div className="h-6 w-6 rounded-full bg-muted flex items-center justify-center">
                            <UserRound className="h-3 w-3 text-muted-foreground" />
                          </div>
                        )}
                        <span className="text-sm">{displayName}</span>
                        {!a.user_id && (
                          <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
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
