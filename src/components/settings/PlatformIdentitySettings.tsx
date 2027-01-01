import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ImagePlus, LoaderCircle, Save, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { IDENTIDAD_PRODUCTO, platformIdentityService, validarLogotipo, type IdentidadPlataforma, type TemaPlataforma } from "@/services/platformIdentityService";

export function PlatformIdentitySettings() {
  const queryClient = useQueryClient();
  const { data: identidad, isLoading, isError } = useQuery({
    queryKey: ["identidad-plataforma"],
    queryFn: () => platformIdentityService.obtener(),
  });
  const [organizacion, setOrganizacion] = useState("");
  const [frase, setFrase] = useState("");
  const [tema, setTema] = useState<TemaPlataforma>("system");
  const [previsualizacion, setPrevisualizacion] = useState<Partial<Record<TemaPlataforma, string>>>({});
  const [logosPendientes, setLogosPendientes] = useState<Partial<Record<TemaPlataforma, string>>>({});
  const [subiendo, setSubiendo] = useState<TemaPlataforma | null>(null);

  useEffect(() => {
    setOrganizacion(identidad?.nombre_organizacion ?? "");
    setFrase(identidad?.frase_institucional ?? "");
    setTema(identidad?.tema_predeterminado ?? "system");
  }, [identidad]);

  const guardar = useMutation({
    mutationFn: () => platformIdentityService.guardar({
      nombre_organizacion: organizacion.trim() || null,
      frase_institucional: frase.trim() || null,
      tema_predeterminado: tema,
      logo_claro: logosPendientes.light ?? identidad?.logo_claro ?? null,
      logo_oscuro: logosPendientes.dark ?? identidad?.logo_oscuro ?? null,
    }),
    onSuccess: async () => {
      const rutasAnteriores = [
        logosPendientes.light ? identidad?.logo_claro : null,
        logosPendientes.dark ? identidad?.logo_oscuro : null,
      ].filter((ruta): ruta is string => !!ruta);
      await platformIdentityService.eliminarLogotipos(rutasAnteriores).catch(() => undefined);
      await queryClient.invalidateQueries({ queryKey: ["identidad-plataforma"] });
      setLogosPendientes({});
      setPrevisualizacion((actuales) => {
        Object.values(actuales).forEach((url) => { if (url) URL.revokeObjectURL(url); });
        return {};
      });
      toast.success("Identidad de la plataforma guardada.");
    },
    onError: () => toast.error("No se pudo guardar la identidad. Verifica tus permisos e inténtalo de nuevo."),
  });

  const seleccionarLogotipo = async (archivo: File | undefined, variante: TemaPlataforma) => {
    if (!archivo) return;
    try {
      await validarLogotipo(archivo);
      const urlTemporal = URL.createObjectURL(archivo);
      setPrevisualizacion((actual) => {
        const anterior = actual[variante];
        if (anterior) URL.revokeObjectURL(anterior);
        return { ...actual, [variante]: urlTemporal };
      });
      setSubiendo(variante);
      const ruta = await platformIdentityService.cargarLogotipo(archivo, variante);
      const anteriorPendiente = logosPendientes[variante];
      setLogosPendientes((actual) => ({ ...actual, [variante]: ruta }));
      if (anteriorPendiente) await platformIdentityService.eliminarLogotipos([anteriorPendiente]).catch(() => undefined);
      toast.success(`Logotipo para modo ${variante === "light" ? "claro" : "oscuro"} cargado. Guarda los cambios para aplicarlo.`);
    } catch (error) {
      setPrevisualizacion((actual) => {
        const url = actual[variante];
        if (url) URL.revokeObjectURL(url);
        const restante = { ...actual };
        delete restante[variante];
        return restante;
      });
      toast.error(error instanceof Error ? error.message : "No se pudo cargar el logotipo.");
    } finally {
      setSubiendo(null);
    }
  };

  if (isLoading) return <Card><CardContent className="flex items-center gap-2 p-6 text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Cargando identidad…</CardContent></Card>;
  if (isError || !identidad) return <Card><CardContent className="p-6 text-sm text-destructive">No se pudo leer la identidad de la plataforma. Confirma que la migración esté aplicada y vuelve a cargar.</CardContent></Card>;

  const vistaPreviaLogo = (variante: TemaPlataforma) =>
    previsualizacion[variante] ?? platformIdentityService.urlLogotipo(variante === "light" ? identidad.logo_claro : identidad.logo_oscuro, identidad.actualizado_en);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5 text-indigo-400" />Identidad de la plataforma</CardTitle>
          <CardDescription>La marca ITSM permanece fija. Personaliza los datos de la organización que aparecen en el acceso.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="producto-fijo">Producto</Label><Input id="producto-fijo" value={IDENTIDAD_PRODUCTO.nombre} readOnly /></div>
            <div className="space-y-2"><Label htmlFor="nombre-comercial-fijo">Nombre comercial</Label><Input id="nombre-comercial-fijo" value={IDENTIDAD_PRODUCTO.nombreComercial} readOnly /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="nombre-organizacion">Nombre de la organización</Label><Input id="nombre-organizacion" maxLength={100} value={organizacion} onChange={(evento) => setOrganizacion(evento.target.value)} placeholder="Nombre de la organización" /></div>
          <div className="space-y-2"><Label htmlFor="frase-institucional">Frase institucional <span className="font-normal text-muted-foreground">(opcional)</span></Label><Textarea id="frase-institucional" maxLength={180} value={frase} onChange={(evento) => setFrase(evento.target.value)} placeholder="Tecnología conectada. Operaciones bajo control." rows={2} /></div>
          <div className="space-y-2"><Label>Tema predeterminado de la instalación</Label><Select value={tema} onValueChange={(valor: TemaPlataforma) => setTema(valor)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60"><SelectItem value="system">Tema del sistema</SelectItem><SelectItem value="light">Claro</SelectItem><SelectItem value="dark">Oscuro</SelectItem></SelectContent></Select></div>
          <div className="grid gap-4 md:grid-cols-2">
            {(["light", "dark"] as const).map((variante) => (
              <div key={variante} className="space-y-3 rounded-lg border p-4">
                <div><Label>Logotipo para modo {variante === "light" ? "claro" : "oscuro"}</Label><p className="type-meta mt-1">PNG, JPG o WebP · hasta 2 MB · máximo 1600 × 600 px</p></div>
                <div className={`flex h-28 items-center justify-center rounded-md border ${variante === "dark" ? "bg-slate-950" : "bg-white"}`}>
                  {vistaPreviaLogo(variante) ? <img src={vistaPreviaLogo(variante) ?? undefined} alt={`Vista previa del logotipo en modo ${variante === "light" ? "claro" : "oscuro"}`} loading="lazy" className="max-h-20 max-w-[85%] object-contain" /> : <ImagePlus className="h-7 w-7 text-muted-foreground" />}
                </div>
                <Label htmlFor={`logo-${variante}`} className="sr-only">Seleccionar logotipo para modo {variante === "light" ? "claro" : "oscuro"}</Label>
                <Input id={`logo-${variante}`} type="file" accept="image/png,image/jpeg,image/webp" onChange={(evento) => { void seleccionarLogotipo(evento.target.files?.[0], variante); evento.currentTarget.value = ""; }} />
                {subiendo === variante && <p className="type-meta flex items-center gap-2"><Upload className="h-3 w-3" />Cargando imagen…</p>}
              </div>
            ))}
          </div>
          <Button onClick={() => guardar.mutate()} disabled={guardar.isPending || !!subiendo} className="gap-2 bg-indigo-600 text-white hover:bg-indigo-500"><Save className="h-4 w-4" />{guardar.isPending ? "Guardando…" : "Guardar identidad"}</Button>
        </CardContent>
      </Card>
    </div>
  );
}

export default PlatformIdentitySettings;
