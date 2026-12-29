import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Loader2, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { vtoSchema, type VtoFormValues } from "@/schemas/eosSchema";
import { valoresInicialesDesdeVto } from "@/services/eosVtoService";
import { formatearFechaHora } from "@/lib/eos";
import type { EosVto } from "@/types/eos";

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

  return (
    <Form {...form}>
      <form onSubmit={guardar} className="space-y-6">
        <Card>
          <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">
                  {vto ? `Versión ${vto.version}` : "Borrador sin guardar"}
                </Badge>
                {vto?.vigente && <Badge>Vigente</Badge>}
              </div>
              <p className="text-sm text-muted-foreground">
                {vto?.aprobado_en
                  ? `Aprobado el ${formatearFechaHora(vto.aprobado_en)}`
                  : "Este V/TO todavía no ha sido aprobado"}
              </p>
            </div>
            {!soloLectura && (
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" variant="outline" disabled={bloqueado}>
                  {guardando ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="mr-2 h-4 w-4" />
                  )}
                  Guardar V/TO
                </Button>
                <Button
                  type="button"
                  disabled={bloqueado}
                  onClick={() => setConfirmarAbierto(true)}
                >
                  {aprobando ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="mr-2 h-4 w-4" />
                  )}
                  Aprobar V/TO
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">1. Valores centrales</CardTitle>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="valores_centrales"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Valores centrales</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      disabled={soloLectura}
                      rows={4}
                      placeholder="Los valores que guían las decisiones de la organización"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">2. Enfoque central</CardTitle>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="enfoque_central"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Enfoque central</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      disabled={soloLectura}
                      rows={4}
                      placeholder="¿Qué es lo que realmente hace la organización?"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">3. Meta a 10 años</CardTitle>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="meta_10_anios"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Meta a 10 años</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      disabled={soloLectura}
                      rows={4}
                      placeholder="¿Cómo se verá la organización dentro de 10 años?"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">4. Estrategia de mercado</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="estrategia_mercado.mercado_objetivo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Mercado objetivo</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      disabled={soloLectura}
                      rows={3}
                      placeholder="¿A quién sirve la organización?"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 md:grid-cols-3">
              <FormField
                control={form.control}
                name="estrategia_mercado.diferenciadores.0"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Diferenciador 1</FormLabel>
                    <FormControl>
                      <Input {...field} disabled={soloLectura} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="estrategia_mercado.diferenciadores.1"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Diferenciador 2</FormLabel>
                    <FormControl>
                      <Input {...field} disabled={soloLectura} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="estrategia_mercado.diferenciadores.2"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Diferenciador 3</FormLabel>
                    <FormControl>
                      <Input {...field} disabled={soloLectura} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="estrategia_mercado.proceso_probado"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Proceso probado</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      disabled={soloLectura}
                      rows={3}
                      placeholder="¿Cuál es el proceso que mejor ejecuta la organización?"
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
                  <FormLabel>Garantía</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      disabled={soloLectura}
                      rows={3}
                      placeholder="¿Qué garantiza la organización a sus clientes?"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">5. Imagen a 3 años</CardTitle>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="imagen_3_anios"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Imagen a 3 años</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      disabled={soloLectura}
                      rows={4}
                      placeholder="¿Cómo se verá la organización en 3 años?"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">6. Plan a 1 año</CardTitle>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="plan_1_anio"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Plan a 1 año</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      disabled={soloLectura}
                      rows={5}
                      placeholder="¿Qué debe lograrse en los próximos 12 meses?"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">7. Rocks del trimestre</CardTitle>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="rocks_trimestre"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Rocks del trimestre</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      disabled={soloLectura}
                      rows={5}
                      placeholder="Las 3 a 7 prioridades más importantes del trimestre"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">8. Issues list</CardTitle>
          </CardHeader>
          <CardContent>
            <FormField
              control={form.control}
              name="issues_lista"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Issues list</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      disabled={soloLectura}
                      rows={5}
                      placeholder="Problemas, obstáculos y oportunidades por resolver"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
        </Card>

        {!soloLectura && (
          <div className="flex justify-end gap-2">
            <Button type="submit" variant="outline" disabled={bloqueado}>
              {guardando ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Guardar V/TO
            </Button>
            <Button type="button" disabled={bloqueado} onClick={() => setConfirmarAbierto(true)}>
              Aprobar V/TO
            </Button>
          </div>
        )}

        <AlertDialog open={confirmarAbierto} onOpenChange={setConfirmarAbierto}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Aprobar V/TO</AlertDialogTitle>
              <AlertDialogDescription>
                Se creará una nueva versión del V/TO a partir de los datos actuales del
                formulario. La versión vigente anterior quedará en el historial como solo lectura.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={bloqueado}>Cancelar</AlertDialogCancel>
              <Button type="button" disabled={bloqueado} onClick={() => void confirmarAprobacion()}>
                {aprobando ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Check className="mr-2 h-4 w-4" />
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
