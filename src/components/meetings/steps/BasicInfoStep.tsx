import { useFormContext } from "react-hook-form";
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { MeetingSeries, MeetingTemplate } from "@/types/meetings";
import { InfoTooltip } from "@/components/intelligence-dashboard/InfoTooltip";
import {
  GESTION_INPUT,
  GESTION_LABEL,
  GESTION_SELECT_CONTENT,
  GESTION_SELECT_ITEM,
  GESTION_SELECT_TRIGGER,
} from "@/components/gestion/gestionStyles";

interface BasicInfoStepProps {
  series: MeetingSeries[];
  templates: MeetingTemplate[];
}

export function BasicInfoStep({ series, templates }: BasicInfoStepProps) {
  const form = useFormContext();

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5">
        <h3 className="text-sm font-semibold tracking-tight text-slate-100">Datos básicos</h3>
        <InfoTooltip label="Ayuda sobre datos básicos">
          Define el título, la fecha y el contexto de la reunión. Los campos marcados con * son
          obligatorios.
        </InfoTooltip>
      </div>

      <FormField
        control={form.control}
        name="title"
        render={({ field }) => (
          <FormItem>
            <FormLabel className={GESTION_LABEL}>Título del encuentro *</FormLabel>
            <FormControl>
              <Input
                {...field}
                placeholder="Ej: Reunión mensual de marketing"
                className={GESTION_INPUT}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid gap-4 md:grid-cols-2">
        <FormField
          control={form.control}
          name="date"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={GESTION_LABEL}>Fecha y hora *</FormLabel>
              <FormControl>
                <Input {...field} type="datetime-local" className={GESTION_INPUT} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="end_time"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={GESTION_LABEL}>Hora de fin</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  value={field.value || ""}
                  type="datetime-local"
                  onChange={(e) => field.onChange(e.target.value || null)}
                  className={GESTION_INPUT}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <FormField
          control={form.control}
          name="location"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={GESTION_LABEL}>Lugar / Medio</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  value={field.value || ""}
                  placeholder="Ej: Sala de juntas / Zoom"
                  className={GESTION_INPUT}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="meeting_url"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={GESTION_LABEL}>Enlace (Zoom / Meet)</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  value={field.value || ""}
                  placeholder="https://meet.google.com/..."
                  className={GESTION_INPUT}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <FormField
          control={form.control}
          name="series_id"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={GESTION_LABEL}>Serie de reuniones</FormLabel>
              <Select value={field.value || ""} onValueChange={(v) => field.onChange(v || null)}>
                <FormControl>
                  <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                    <SelectValue placeholder="Sin serie" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent className={GESTION_SELECT_CONTENT}>
                  {series.map((s) => (
                    <SelectItem key={s.id} value={s.id} className={GESTION_SELECT_ITEM}>
                      {s.name}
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
          name="template_id"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={GESTION_LABEL}>Plantilla</FormLabel>
              <Select value={field.value || ""} onValueChange={(v) => field.onChange(v || null)}>
                <FormControl>
                  <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                    <SelectValue placeholder="Sin plantilla" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent className={GESTION_SELECT_CONTENT}>
                  {templates.map((t) => (
                    <SelectItem key={t.id} value={t.id} className={GESTION_SELECT_ITEM}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  );
}
