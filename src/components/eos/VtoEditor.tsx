import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Loader2, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { vtoSchema, type VtoFormValues } from "@/schemas/eosSchema";
import { valoresInicialesDesdeVto } from "@/services/eosVtoService";
import { formatearFechaHora } from "@/lib/eos";
import type { EosVto } from "@/types/eos";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_SUCCESS,
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_INPUT,
  GESTION_LABEL,
  GESTION_PANEL,
  GESTION_TABS_LIST,
  GESTION_TAB_TRIGGER,
  GESTION_TEXTAREA,
} from "@/components/gestion/gestionStyles";

interface VtoEditorProps {
  vto: EosVto | null;
  readOnly?: boolean;
  puedeEditar?: boolean;
  guardando?: boolean;
  aprobando?: boolean;
  /** Borrador externo (por ejemplo generado con IA) para precargar el formulario. */
  valoresIniciales?: VtoFormValues | null;
  onGuardar?: (datos: VtoFormValues) => Promise<void> | void;
  onAprobar?: (datos: VtoFormValues) => Promise<void> | void;
}

const SECCION_TITULO = "text-xs font-medium text-slate-300";

export function VtoEditor({
  vto,
  readOnly = false,
  puedeEditar = true,
  guardando = false,
  aprobando = false,
  valoresIniciales = null,
  onGuardar,
  onAprobar,
}: VtoEditorProps) {
  const [confirmarAbierto, setConfirmarAbierto] = useState(false);
  const soloLectura = readOnly || !puedeEditar;

  const iniciales = useMemo(
    () => valoresIniciales ?? valoresInicialesDesdeVto(vto),
    [valoresIniciales, vto],
  );

  const form = useForm<VtoFormValues>({
    resolver: zodResolver(vtoSchema),
    defaultValues: iniciales,
  });

  useEffect(() => {
    form.reset(iniciales);
  }, [iniciales, form]);

  const guardar = form.handleSubmit(async (datos) => {
    await onGuardar?.(datos);
  });

  const confirmarAprobacion = async () => {
    const valido = await form.trigger();
    if (!valido) {
      setConfirmarAbierto(false);
      return;
    }
    await onAprobar?.(form.getValues());
    setConfirmarAbierto(false);
  };

  const bloqueado = guardando || aprobando;

  const acciones = !soloLectura && (
    <>
      <Button
        type="submit"
        variant="outline"
        size="sm"
        disabled={bloqueado}
        className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
      >
        {guardando ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Save className="h-3.5 w-3.5" />
        )}
        Guardar V/TO
      </Button>
      <Button
        type="button"
        size="sm"
        disabled={bloqueado}
        onClick={() => setConfirmarAbierto(true)}
        className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
      >
        {aprobando ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Check className="h-3.5 w-3.5" />
        )}
        Aprobar V/TO
      </Button>
    </>
  );

  return (
    <Form {...form}>
      <form onSubmit={guardar} className="space-y-3">
        <div
          className={cn(
            GESTION_CARD,
            "flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between",
          )}
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant="outline"
                className={cn("h-5 px-2 text-[10px] font-medium", GESTION_BADGE_NEUTRAL)}
              >
                {vto ? (
                  <>
                    Versión <span className="tabular-nums">{vto.version}</span>
                  </>
                ) : (
                  "Borrador sin guardar"
                )}
              </Badge>
              {vto?.vigente && (
                <Badge
                  variant="outline"
                  className={cn("h-5 px-2 text-[10px] font-medium", GESTION_BADGE_SUCCESS)}
                >
                  Vigente
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {vto?.aprobado_en
                ? `Aprobado el ${formatearFechaHora(vto.aprobado_en)}`
                : "Este V/TO todavía no ha sido aprobado"}
            </p>
          </div>
          {!soloLectura && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
        </div>

        <Tabs defaultValue="vision" className="space-y-3">
          <TabsList className={GESTION_TABS_LIST}>
            <TabsTrigger value="vision" className={GESTION_TAB_TRIGGER}>
              Visión
            </TabsTrigger>
            <TabsTrigger value="estrategia" className={GESTION_TAB_TRIGGER}>
              Estrategia
            </TabsTrigger>
            <TabsTrigger value="plan" className={GESTION_TAB_TRIGGER}>
              Plan
            </TabsTrigger>
            <TabsTrigger value="prioridades" className={GESTION_TAB_TRIGGER}>
              Prioridades
            </TabsTrigger>
          </TabsList>

          <TabsContent
            value="vision"
            forceMount
            className="mt-0 space-y-3 data-[state=inactive]:hidden"
          >
            <div className={GESTION_PANEL}>
              <div className="border-b border-white/[0.06] px-4 py-2.5">
                <h3 className={SECCION_TITULO}>1. Valores centrales</h3>
              </div>
              <div className="p-4">
                <FormField
                  control={form.control}
                  name="valores_centrales"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className={GESTION_LABEL}>Valores centrales</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          disabled={soloLectura}
                          rows={4}
                          placeholder="Los valores que guían las decisiones de la organización"
                          className={GESTION_TEXTAREA}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className={GESTION_PANEL}>
              <div className="border-b border-white/[0.06] px-4 py-2.5">
                <h3 className={SECCION_TITULO}>2. Enfoque central</h3>
              </div>
              <div className="p-4">
                <FormField
                  control={form.control}
                  name="enfoque_central"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className={GESTION_LABEL}>Enfoque central</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          disabled={soloLectura}
                          rows={3}
                          placeholder="¿Qué es lo que realmente hace la organización?"
                          className={GESTION_TEXTAREA}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className={GESTION_PANEL}>
              <div className="border-b border-white/[0.06] px-4 py-2.5">
                <h3 className={SECCION_TITULO}>3. Meta a 10 años</h3>
              </div>
              <div className="p-4">
                <FormField
                  control={form.control}
                  name="meta_10_anios"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className={GESTION_LABEL}>Meta a 10 años</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          disabled={soloLectura}
                          rows={4}
                          placeholder="¿Cómo se verá la organización dentro de 10 años?"
                          className={GESTION_TEXTAREA}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent
            value="estrategia"
            forceMount
            className="mt-0 data-[state=inactive]:hidden"
          >
            <div className={GESTION_PANEL}>
              <div className="border-b border-white/[0.06] px-4 py-2.5">
                <h3 className={SECCION_TITULO}>4. Estrategia de mercado</h3>
              </div>
              <div className="space-y-4 p-4">
                <FormField
                  control={form.control}
                  name="estrategia_mercado.mercado_objetivo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className={GESTION_LABEL}>Mercado objetivo</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          disabled={soloLectura}
                          rows={3}
                          placeholder="¿A quién sirve la organización?"
                          className={GESTION_TEXTAREA}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid gap-3 md:grid-cols-3">
                  {[0, 1, 2].map((indice) => (
                    <FormField
                      key={indice}
                      control={form.control}
                      name={`estrategia_mercado.diferenciadores.${indice}` as const}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className={GESTION_LABEL}>
                            Diferenciador {indice + 1}
                          </FormLabel>
                          <FormControl>
                            <Input {...field} disabled={soloLectura} className={GESTION_INPUT} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  ))}
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="estrategia_mercado.proceso_probado"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className={GESTION_LABEL}>Proceso probado</FormLabel>
                        <FormControl>
                          <Textarea
                            {...field}
                            disabled={soloLectura}
                            rows={3}
                            placeholder="¿Cuál es el proceso que mejor ejecuta la organización?"
                            className={GESTION_TEXTAREA}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="estrategia_mercado.garantia"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className={GESTION_LABEL}>Garantía</FormLabel>
                        <FormControl>
                          <Textarea
                            {...field}
                            disabled={soloLectura}
                            rows={3}
                            placeholder="¿Qué garantiza la organización a sus clientes?"
                            className={GESTION_TEXTAREA}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="plan" forceMount className="mt-0 space-y-3 data-[state=inactive]:hidden">
            <div className={GESTION_PANEL}>
              <div className="border-b border-white/[0.06] px-4 py-2.5">
                <h3 className={SECCION_TITULO}>5. Imagen a 3 años</h3>
              </div>
              <div className="p-4">
                <FormField
                  control={form.control}
                  name="imagen_3_anios"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className={GESTION_LABEL}>Imagen a 3 años</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          disabled={soloLectura}
                          rows={3}
                          placeholder="¿Cómo se verá la organización en 3 años?"
                          className={GESTION_TEXTAREA}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className={GESTION_PANEL}>
              <div className="border-b border-white/[0.06] px-4 py-2.5">
                <h3 className={SECCION_TITULO}>6. Plan a 1 año</h3>
              </div>
              <div className="p-4">
                <FormField
                  control={form.control}
                  name="plan_1_anio"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className={GESTION_LABEL}>Plan a 1 año</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          disabled={soloLectura}
                          rows={4}
                          placeholder="¿Qué debe lograrse en los próximos 12 meses?"
                          className={GESTION_TEXTAREA}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent
            value="prioridades"
            forceMount
            className="mt-0 space-y-3 data-[state=inactive]:hidden"
          >
            <div className={GESTION_PANEL}>
              <div className="border-b border-white/[0.06] px-4 py-2.5">
                <h3 className={SECCION_TITULO}>7. Rocas del trimestre</h3>
              </div>
              <div className="p-4">
                <FormField
                  control={form.control}
                  name="rocks_trimestre"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className={GESTION_LABEL}>Rocas del trimestre</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          disabled={soloLectura}
                          rows={4}
                          placeholder="Las 3 a 7 prioridades más importantes del trimestre"
                          className={GESTION_TEXTAREA}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className={GESTION_PANEL}>
              <div className="border-b border-white/[0.06] px-4 py-2.5">
                <h3 className={SECCION_TITULO}>8. Issues list</h3>
              </div>
              <div className="p-4">
                <FormField
                  control={form.control}
                  name="issues_lista"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className={GESTION_LABEL}>Issues list</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          disabled={soloLectura}
                          rows={4}
                          placeholder="Problemas, obstáculos y oportunidades por resolver"
                          className={GESTION_TEXTAREA}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
          </TabsContent>
        </Tabs>

        {!soloLectura && (
          <div className="flex justify-end gap-2 border-t border-white/[0.06] pt-3">{acciones}</div>
        )}

        <AlertDialog open={confirmarAbierto} onOpenChange={setConfirmarAbierto}>
          <AlertDialogContent className="border border-white/[0.08] bg-[#131722] text-slate-100 sm:rounded-2xl">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-slate-100">Aprobar V/TO</AlertDialogTitle>
              <AlertDialogDescription className="text-slate-400">
                Se creará una nueva versión del V/TO a partir de los datos actuales. La versión
                vigente anterior quedará en el historial como solo lectura.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel
                disabled={bloqueado}
                className={cn(GESTION_BUTTON_OUTLINE, "sm:mt-0")}
              >
                Cancelar
              </AlertDialogCancel>
              <Button
                type="button"
                size="sm"
                disabled={bloqueado}
                onClick={() => void confirmarAprobacion()}
                className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
              >
                {aprobando ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                Aprobar V/TO
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </form>
    </Form>
  );
}
