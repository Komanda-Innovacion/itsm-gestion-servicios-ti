/**
 * Diálogos de Registrar Pago y Renovación (acciones del detalle de suscripción).
 */
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { pagoSchema, type PagoFormValues } from "@/schemas/subscriptionSchemas";
import { futuroVencimiento, formatearMoneda } from "@/services/subscriptionLogic";
import { ETIQUETAS_PAGO, ETIQUETAS_PERIODICIDAD, type Suscripcion } from "@/types/subscription";
import {
  SERVICIOS_BUTTON_OUTLINE,
  SERVICIOS_BUTTON_PRIMARY,
  SERVICIOS_DIALOG_CONTENT,
  SERVICIOS_DIALOG_DESCRIPTION,
  SERVICIOS_DIALOG_FOOTER,
  SERVICIOS_DIALOG_HEADER,
  SERVICIOS_DIALOG_TITLE,
  SERVICIOS_INPUT,
  SERVICIOS_POPOVER,
  SERVICIOS_SELECT_CONTENT,
  SERVICIOS_SELECT_ITEM,
  SERVICIOS_SELECT_TRIGGER,
  SERVICIOS_TEXTAREA,
} from "@/components/servicios/serviciosStyles";

// ---------------------------------------------------------------------------
// Registrar pago
// ---------------------------------------------------------------------------

export const RegistrarPagoDialog = ({
  abierta,
  onOpenChange,
  suscripcion,
  onConfirmar,
  enviando,
}: {
  abierta: boolean;
  onOpenChange: (v: boolean) => void;
  suscripcion: Suscripcion;
  onConfirmar: (valores: PagoFormValues & { fecha_pago?: string }) => void;
  enviando: boolean;
}) => {
  const form = useForm<PagoFormValues>({
    resolver: zodResolver(pagoSchema),
    defaultValues: {
      pago_status: "realizado",
      fecha_pago: new Date().toISOString().slice(0, 10),
      importe: Number(suscripcion.importe) || 0,
      moneda: (suscripcion.moneda || "MXN") as "MXN" | "USD" | "EUR",
      periodo_desde: "",
      periodo_hasta: "",
      metodo_pago: suscripcion.metodo_pago ?? "",
      referencia: "",
      observaciones: "",
    },
  });

  return (
    <Dialog open={abierta} onOpenChange={onOpenChange}>
      <DialogContent className={cn(SERVICIOS_DIALOG_CONTENT, "max-w-lg")}>
        <DialogHeader className={SERVICIOS_DIALOG_HEADER}>
          <DialogTitle className={SERVICIOS_DIALOG_TITLE}>Registrar pago</DialogTitle>
          <DialogDescription className={SERVICIOS_DIALOG_DESCRIPTION}>
            Registra un pago o renovación de {suscripcion.nombre}. El periodo se deduce de la
            periodicidad ({ETIQUETAS_PERIODICIDAD[suscripcion.periodicidad]}).
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit((v) => onConfirmar({ ...v }))} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="pago_status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Estado</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger className={SERVICIOS_SELECT_TRIGGER}>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                        {Object.entries(ETIQUETAS_PAGO).map(([v, lbl]) => (
                          <SelectItem key={v} value={v} className={SERVICIOS_SELECT_ITEM}>
                            {lbl}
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
                name="fecha_pago"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fecha del pago</FormLabel>
                    <DatePickerField value={field.value} onChange={field.onChange} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="importe"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Importe</FormLabel>
                    <FormControl>
                      <Input className={SERVICIOS_INPUT} type="number" step="0.01" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="metodo_pago"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Método de pago</FormLabel>
                    <FormControl>
                      <Input className={SERVICIOS_INPUT} placeholder="Tarjeta, transferencia…" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="periodo_desde"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Periodo desde</FormLabel>
                    <DatePickerField value={field.value} onChange={field.onChange} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="periodo_hasta"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Periodo hasta</FormLabel>
                    <DatePickerField value={field.value} onChange={field.onChange} />
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="referencia"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Referencia / factura</FormLabel>
                  <FormControl>
                    <Input className={SERVICIOS_INPUT} placeholder="Nº de transacción o factura" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="observaciones"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Observaciones</FormLabel>
                  <FormControl>
                    <Textarea className={SERVICIOS_TEXTAREA} rows={2} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter className={SERVICIOS_DIALOG_FOOTER}>
              <Button
                type="button"
                variant="outline"
                className={SERVICIOS_BUTTON_OUTLINE}
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={enviando} className={SERVICIOS_BUTTON_PRIMARY}>
                {enviando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Registrar
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

// ---------------------------------------------------------------------------
// Renovar
// ---------------------------------------------------------------------------

export const RenovarDialog = ({
  abierta,
  onOpenChange,
  suscripcion,
  onConfirmar,
  enviando,
}: {
  abierta: boolean;
  onOpenChange: (v: boolean) => void;
  suscripcion: Suscripcion;
  onConfirmar: (desdeFecha: string) => void;
  enviando: boolean;
}) => {
  const [desde, setDesde] = useState<string>(
    suscripcion.fecha_proxima_renovacion ||
      suscripcion.fecha_vencimiento ||
      new Date().toISOString().slice(0, 10),
  );

  const preview = useMemo(() => {
    const nuevo = futuroVencimiento(desde, suscripcion.periodicidad, suscripcion.dias_periodicidad);
    return {
      desde,
      nuevo,
      importe: formatearMoneda(
        (Number(suscripcion.importe) || 0) * (1 + subNum(suscripcion.impuestos_pct) / 100),
        suscripcion.moneda,
      ),
    };
  }, [desde, suscripcion]);

  return (
    <Dialog open={abierta} onOpenChange={onOpenChange}>
      <DialogContent className={cn(SERVICIOS_DIALOG_CONTENT, "max-w-md")}>
        <DialogHeader className={SERVICIOS_DIALOG_HEADER}>
          <DialogTitle className={SERVICIOS_DIALOG_TITLE}>Renovar {suscripcion.nombre}</DialogTitle>
          <DialogDescription className={SERVICIOS_DIALOG_DESCRIPTION}>
            Confirma la renovación para recalcular el vencimiento. El pago correspondiente se
            registra de forma separada en el historial.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <label className="text-sm font-medium text-slate-300">Inicio del nuevo periodo</label>
          <DatePickerSolo value={desde} onChange={setDesde} />
          <div className="rounded-md border border-white/[0.08] bg-white/[0.03] p-3 text-sm text-slate-300">
            <p>
              Nuevo vencimiento:{" "}
              <strong className="tabular-nums text-slate-100">
                {format(new Date(`${preview.nuevo}T12:00:00`), "d 'de' MMMM 'de' yyyy", {
                  locale: es,
                })}
              </strong>
            </p>
            <p className="tabular-nums text-slate-400">
              Periodicidad: {ETIQUETAS_PERIODICIDAD[suscripcion.periodicidad]} · Importe:{" "}
              {preview.importe}
            </p>
          </div>
        </div>
        <DialogFooter className={SERVICIOS_DIALOG_FOOTER}>
          <Button
            variant="outline"
            className={SERVICIOS_BUTTON_OUTLINE}
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            onClick={() => onConfirmar(desde)}
            disabled={enviando}
            className={SERVICIOS_BUTTON_PRIMARY}
          >
            {enviando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Confirmar renovación
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

function subNum(v: number | undefined | null): number {
  return Number(v) || 0;
}

// ---------------------------------------------------------------------------
// Date pickers (shadcn Calendar + Popover, patrón existente del repo)
// ---------------------------------------------------------------------------

const FECHA_NULA = "";

export const DatePickerField = ({
  value,
  onChange,
}: {
  value?: string;
  onChange: (v: string) => void;
}) => (
  <Input className={SERVICIOS_INPUT}
    type="date"
    value={value ?? ""}
    onChange={(event) => onChange(event.target.value || FECHA_NULA)}
    aria-label="Seleccionar fecha"
  />
);

export const DatePickerSolo = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) => {
  const [abierta, setAbierta] = useState(false);
  return (
    <Popover open={abierta} onOpenChange={setAbierta}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            SERVICIOS_BUTTON_OUTLINE,
            "w-full justify-start font-normal tabular-nums",
            !value && "text-slate-500",
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {value ? format(new Date(`${value}T12:00:00`), "dd/MM/yyyy") : "Seleccionar fecha"}
        </Button>
      </PopoverTrigger>
      <PopoverContent className={cn(SERVICIOS_POPOVER, "w-auto p-0")} align="start">
        <Calendar
          className="text-slate-100"
          mode="single"
          selected={value ? new Date(`${value}T12:00:00`) : undefined}
          onSelect={(d) => {
            onChange(d ? format(d, "yyyy-MM-dd") : FECHA_NULA);
            setAbierta(false);
          }}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
};
