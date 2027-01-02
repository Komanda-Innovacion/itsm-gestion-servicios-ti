import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ImagePlus, LoaderCircle, RefreshCw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { IDENTIDAD_PRODUCTO, platformIdentityService, validarLogotipo } from "@/services/platformIdentityService";

export function PlatformIdentitySettings() {
  const queryClient = useQueryClient();
  const { data: identidad, isLoading, isError } = useQuery({
    queryKey: ["identidad-plataforma"],
    queryFn: () => platformIdentityService.obtener(),
  });
  const [organizacion, setOrganizacion] = useState("");
  const [frase, setFrase] = useState("");
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null);
  const [logoPendiente, setLogoPendiente] = useState<string | null>(null);
  const [logoEliminado, setLogoEliminado] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const inputLogoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setOrganizacion(identidad?.nombre_organizacion ?? "");
    setFrase(identidad?.frase_institucional ?? "");
  }, [identidad]);

  const guardar = useMutation({
    mutationFn: () => platformIdentityService.guardar({
      nombre_organizacion: organizacion.trim() || null,
      frase_institucional: frase.trim() || null,
      tema_predeterminado: identidad?.tema_predeterminado ?? "dark",
      logo_claro: identidad?.logo_claro ?? null,
      logo_oscuro: logoEliminado ? null : logoPendiente ?? identidad?.logo_oscuro ?? null,
    }),
    onSuccess: async () => {
      const rutasAnteriores = [
        (logoPendiente || logoEliminado) ? identidad?.logo_oscuro : null,
      ].filter((ruta): ruta is string => !!ruta);
      await platformIdentityService.eliminarLogotipos(rutasAnteriores).catch(() => undefined);
      await queryClient.invalidateQueries({ queryKey: ["identidad-plataforma"] });
      setLogoPendiente(null);
      setLogoEliminado(false);
      setVistaPrevia((actual) => {
        if (actual) URL.revokeObjectURL(actual);
        return null;
      });
      toast.success("Identidad de la plataforma guardada.");
    },
    onError: () => toast.error("No se pudo guardar la identidad. Verifica tus permisos e inténtalo de nuevo."),
  });

  const seleccionarLogotipo = async (archivo: File | undefined) => {
    if (!archivo) return;
    const anteriorPendiente = logoPendiente;
    try {
      await validarLogotipo(archivo);
      setSubiendo(true);
      const ruta = await platformIdentityService.cargarLogotipo(archivo, "dark");
      const urlTemporal = URL.createObjectURL(archivo);
      setVistaPrevia((actual) => {
        if (actual) URL.revokeObjectURL(actual);
        return urlTemporal;
      });
      setLogoPendiente(ruta);
      setLogoEliminado(false);
      if (anteriorPendiente && anteriorPendiente !== ruta) {
        await platformIdentityService.eliminarLogotipos([anteriorPendiente]).catch(() => undefined);
      }
      toast.success("Logotipo oficial cargado. Guarda los cambios para aplicarlo.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cargar el logotipo.");
    } finally {
      setSubiendo(false);
    }
  };

  const quitarLogotipo = async () => {
    if (logoPendiente) {
      const rutaPendiente = logoPendiente;
      setLogoPendiente(null);
      setLogoEliminado(false);
      setVistaPrevia((actual) => {
        if (actual) URL.revokeObjectURL(actual);
        return null;
      });
      await platformIdentityService.eliminarLogotipos([rutaPendiente]).catch(() => undefined);
      toast.success("Cambio de logotipo descartado.");
      return;
    }
    setLogoEliminado(true);
    toast.success("Logotipo marcado para quitar. Guarda los cambios para aplicarlo.");
  };

  if (isLoading) return <Card><CardContent className="flex items-center gap-2 p-6 text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Cargando identidad…</CardContent></Card>;
  if (isError || !identidad) return <Card><CardContent className="p-6 text-sm text-destructive">No se pudo leer la identidad de la plataforma. Confirma que la migración esté aplicada y vuelve a cargar.</CardContent></Card>;

  const logoGuardado = platformIdentityService.urlLogotipo(identidad.logo_oscuro, identidad.actualizado_en);
  const vistaPreviaLogo = vistaPrevia ?? (logoEliminado ? null : logoGuardado);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5 text-indigo-400" />Identidad de la plataforma</CardTitle>
          <CardDescription>La marca Komanda permanece fija. Personaliza el logotipo oficial y los datos de la organización que aparecen en el acceso.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="producto-fijo">Producto</Label><Input id="producto-fijo" value={IDENTIDAD_PRODUCTO.nombre} readOnly /></div>
            <div className="space-y-2"><Label htmlFor="nombre-comercial-fijo">Nombre comercial</Label><Input id="nombre-comercial-fijo" value={IDENTIDAD_PRODUCTO.nombreComercial} readOnly /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="nombre-organizacion">Nombre de la organización</Label><Input id="nombre-organizacion" maxLength={100} value={organizacion} onChange={(evento) => setOrganizacion(evento.target.value)} placeholder="Nombre de la organización" /></div>
          <div className="space-y-2"><Label htmlFor="frase-institucional">Frase institucional <span className="font-normal text-muted-foreground">(opcional)</span></Label><Textarea id="frase-institucional" maxLength={180} value={frase} onChange={(evento) => setFrase(evento.target.value)} placeholder="Tecnología conectada. Operaciones bajo control." rows={2} /></div>

          <div className="space-y-4 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Label htmlFor="logo-oficial" className="text-slate-200">Logotipo oficial de la plataforma</Label>
                <p className="mt-1 text-xs text-slate-500">Modo oscuro · PNG, JPG o WebP · hasta 2 MB · máximo 1600 × 600 px</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={inputLogoRef}
                  id="logo-oficial"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(evento) => {
                    void seleccionarLogotipo(evento.target.files?.[0]);
                    evento.currentTarget.value = "";
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => inputLogoRef.current?.click()}
                  disabled={subiendo || guardar.isPending}
                  className="gap-2 border-white/10 bg-white/[0.03] text-slate-200 hover:bg-white/[0.08] hover:text-slate-100"
                >
                  {subiendo ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : vistaPreviaLogo ? <RefreshCw className="h-3.5 w-3.5" /> : <ImagePlus className="h-3.5 w-3.5" />}
                  {subiendo ? "Subiendo…" : vistaPreviaLogo ? "Reemplazar" : "Subir logotipo"}
                </Button>
                {vistaPreviaLogo && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void quitarLogotipo()}
                    disabled={subiendo || guardar.isPending}
                    className="gap-2 text-slate-400 hover:bg-white/[0.06] hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />Quitar
                  </Button>
                )}
              </div>
            </div>
            <div className="flex h-28 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0B0E14]">
              {vistaPreviaLogo ? (
                <img src={vistaPreviaLogo} alt="Logotipo oficial de Komanda" loading="lazy" className="max-h-20 max-w-[85%] object-contain" />
              ) : (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <ImagePlus className="h-5 w-5" aria-hidden="true" />Sin logotipo personalizado
                </div>
              )}
            </div>
          </div>

          <Button onClick={() => guardar.mutate()} disabled={guardar.isPending || subiendo} className="gap-2 bg-indigo-600 text-white hover:bg-indigo-500">
            <Save className="h-4 w-4" />{guardar.isPending ? "Guardando…" : "Guardar identidad"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export default PlatformIdentitySettings;
