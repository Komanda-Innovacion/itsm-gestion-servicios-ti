/**
 * Configuración del módulo de servicios (solo admin/owner).
 * Secciones: general (canales/eventos/zona horaria), reglas de notificación,
 * destinatarios, remitentes, plantillas y estado de la integración Slack.
 * Cada sección usa su formulario propio (react-hook-form + zod); no se
 * comparten formularios genéricos entre catálogos distintos.
 */
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BellRing,
  Building2,
  FolderTree,
  FileText,
  Mail,
  MessageSquare,
  Pencil,
  PlusCircle,
  Save,
  Send,
  SlidersHorizontal,
  Trash2,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import {
  createDestinatario,
  createRemitente,
  deleteDestinatario,
  deletePlantilla,
  deleteRemitente,
  fetchConfig,
  fetchDestinatarios,
  fetchPlantillas,
  fetchReglas,
  fetchRemitentes,
  upsertPlantilla,
  createRegla,
  updateConfig,
  updateDestinatario,
  updateRegla,
  updateRemitente,
  deleteRegla,
} from "@/services/subscriptionSettingsService";
import { createCategoria, fetchCategorias, updateCategoria } from "@/services/subscriptionService";
import {
  categoriaSchema,
  destinatarioSchema,
  plantillaSchema,
  reglaSchema,
  remitenteSchema,
  type DestinatarioFormValues,
  type CategoriaFormValues,
  type PlantillaFormValues,
  type ReglaFormValues,
  type RemitenteFormValues,
} from "@/schemas/subscriptionSchemas";
import { renderPlantilla } from "@/services/subscriptionLogic";
import {
  accionRecomendada,
  CUERPO_EMAIL_DEFAULT,
  envolverEmailServicios,
} from "@/services/subscriptionEmail";
import {
  ETIQUETAS_EVENTO,
  type ConfigNotificaciones,
  type Destinatario,
  type CategoriaSuscripcion,
  type EventoSubscripcion,
  type PlantillaNotificacion,
  type ReglaNotificacion,
  type Remitente,
} from "@/types/subscription";
import { ActivoBadge } from "@/components/servicios/EstadoBadge";
import { ServiciosPage, ServiciosCard } from "@/components/servicios/ServiciosPage";
import { ServiciosVacio } from "@/components/servicios/ServiciosVacio";
import { TINTE } from "@/components/servicios/servicios-tokens";
import {
  SERVICIOS_BUTTON_GHOST,
  SERVICIOS_BUTTON_OUTLINE,
  SERVICIOS_BUTTON_PRIMARY,
  SERVICIOS_DIALOG_CONTENT,
  SERVICIOS_DIALOG_DESCRIPTION,
  SERVICIOS_DIALOG_FOOTER,
  SERVICIOS_DIALOG_HEADER,
  SERVICIOS_DIALOG_TITLE,
  SERVICIOS_INPUT,
  SERVICIOS_LABEL,
  SERVICIOS_SELECT_CONTENT,
  SERVICIOS_SELECT_ITEM,
  SERVICIOS_SELECT_TRIGGER,
  SERVICIOS_SWITCH,
  SERVICIOS_TAB_TRIGGER,
  SERVICIOS_TABS_LIST,
  SERVICIOS_TEXTAREA,
} from "@/components/servicios/serviciosStyles";
import { cn } from "@/lib/utils";

const EVENTOS = Object.keys(ETIQUETAS_EVENTO) as EventoSubscripcion[];
const VARIABLES_PLANTILLA = [
  "nombre",
  "proveedor",
  "categoria",
  "vencimiento",
  "dias_restantes",
  "importe",
  "periodicidad",
  "responsable",
  "estado",
  "evento",
  "url",
  "accion",
];
const DATOS_PREVIA_PLANTILLA: Record<string, string> = {
  nombre: "dominio-ejemplo.mx",
  proveedor: "Proveedor de ejemplo",
  categoria: "Dominios",
  vencimiento: "2027-10-26",
  dias_restantes: "30",
  importe: "$1,614.04 (Anual)",
  periodicidad: "Anual",
  responsable: "Equipo de TI",
  estado: "Activa",
  evento: "Próxima a vencer",
  url: "https://ejemplo.com/servicios/suscripciones/ejemplo",
  accion: "Revisar la renovación en el ITSM para evitar la interrupción del servicio.",
};

const ServiciosConfig: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const { toast } = useToast();
  const [zonaHoraria, setZonaHoraria] = useState("America/Mexico_City");
  const [canalEmail, setCanalEmail] = useState(true);
  const [canalSlack, setCanalSlack] = useState(true);
  const [eventos, setEventos] = useState<EventoSubscripcion[]>([]);
  const [guardando, setGuardando] = useState(false);

  const { data: config, refetch: refetchConfig } = useQuery({
    queryKey: ["subscriptionSettings"],
    queryFn: fetchConfig,
    staleTime: 5 * 60 * 1000,
  });

  // Los conteos de cada catálogo alimentan las pestañas; comparten caché con
  // las consultas de cada sección, así que no generan peticiones extra.
  const { data: reglas } = useQuery({
    queryKey: ["subscriptionRules"],
    queryFn: fetchReglas,
    staleTime: 5 * 60 * 1000,
  });
  const { data: destinatarios } = useQuery({
    queryKey: ["subscriptionRecipients"],
    queryFn: fetchDestinatarios,
    staleTime: 5 * 60 * 1000,
  });
  const { data: remitentes } = useQuery({
    queryKey: ["subscriptionSenders"],
    queryFn: fetchRemitentes,
    staleTime: 5 * 60 * 1000,
  });
  const { data: plantillas } = useQuery({
    queryKey: ["subscriptionTemplates"],
    queryFn: fetchPlantillas,
    staleTime: 5 * 60 * 1000,
  });
  const { data: categorias } = useQuery({
    queryKey: ["subscriptionCategories", "all"],
    queryFn: () => fetchCategorias(false),
    enabled: isAdmin,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (!config) return;
    setZonaHoraria(config.zona_horaria || "America/Mexico_City");
    setCanalEmail(config.canal_email);
    setCanalSlack(config.canal_slack);
    setEventos(config.eventos_activos ?? []);
  }, [config]);

  const toggleEvento = (e: EventoSubscripcion) =>
    setEventos((prev) => (prev.includes(e) ? prev.filter((x) => x !== e) : [...prev, e]));

  const guardarPreferencias = async () => {
    if (!user) return;
    setGuardando(true);
    try {
      await updateConfig(
        {
          zona_horaria: zonaHoraria,
          canal_email: canalEmail,
          canal_slack: canalSlack,
          eventos_activos: eventos,
        },
        user.id,
      );
      await refetchConfig();
      toast({ title: "Configuración actualizada" });
    } catch (e) {
      toast({
        title: "Error al guardar",
        description: e instanceof Error ? e.message : "Error inesperado",
        variant: "destructive",
      });
    } finally {
      setGuardando(false);
    }
  };

  const conteo = (lista?: unknown[]) =>
    lista?.length ? <span className="tabular-nums"> ({lista.length})</span> : null;

  return (
    <ServiciosPage
      title="Configuración de servicios"
      description="Canales, reglas de notificación, destinatarios, remitentes y plantillas."
      actions={
        <Button
          onClick={() => void guardarPreferencias()}
          disabled={!config || guardando}
          size="sm"
          className="bg-indigo-600 hover:bg-indigo-500 text-white focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
        >
          <Save className="mr-2 h-4 w-4" aria-hidden /> Guardar configuración
        </Button>
      }
    >
      <Tabs defaultValue="general">
        <TabsList className={SERVICIOS_TABS_LIST}>
          <TabsTrigger value="general" className={SERVICIOS_TAB_TRIGGER}>
            <SlidersHorizontal className="mr-2 h-4 w-4" aria-hidden /> General
          </TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="categorias" className={SERVICIOS_TAB_TRIGGER}>
              <FolderTree className="mr-2 h-4 w-4" aria-hidden /> Categorías{conteo(categorias)}
            </TabsTrigger>
          )}
          <TabsTrigger value="reglas" className={SERVICIOS_TAB_TRIGGER}>
            <BellRing className="mr-2 h-4 w-4" aria-hidden /> Reglas{conteo(reglas)}
          </TabsTrigger>
          <TabsTrigger value="destinatarios" className={SERVICIOS_TAB_TRIGGER}>
            <Users className="mr-2 h-4 w-4" aria-hidden /> Destinatarios{conteo(destinatarios)}
          </TabsTrigger>
          <TabsTrigger value="remitentes" className={SERVICIOS_TAB_TRIGGER}>
            <Send className="mr-2 h-4 w-4" aria-hidden /> Remitentes{conteo(remitentes)}
          </TabsTrigger>
          <TabsTrigger value="plantillas" className={SERVICIOS_TAB_TRIGGER}>
            <FileText className="mr-2 h-4 w-4" aria-hidden /> Plantillas{conteo(plantillas)}
          </TabsTrigger>
          <TabsTrigger value="slack" className={SERVICIOS_TAB_TRIGGER}>
            <MessageSquare className="mr-2 h-4 w-4" aria-hidden /> Slack
          </TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="mt-4">
          {config ? (
            <SeccionGeneral
              zonaHoraria={zonaHoraria}
              onZonaHorariaChange={setZonaHoraria}
              canalEmail={canalEmail}
              onCanalEmailChange={setCanalEmail}
              canalSlack={canalSlack}
              onCanalSlackChange={setCanalSlack}
              eventos={eventos}
              onToggleEvento={toggleEvento}
            />
          ) : (
            <Skeleton className="h-64 w-full rounded-xl" />
          )}
        </TabsContent>

        {isAdmin && (
          <TabsContent value="categorias" className="mt-4">
            <SeccionCategorias categorias={categorias} />
          </TabsContent>
        )}

        <TabsContent value="reglas" className="mt-4">
          <SeccionReglas />
        </TabsContent>
        <TabsContent value="destinatarios" className="mt-4">
          <SeccionDestinatarios />
        </TabsContent>
        <TabsContent value="remitentes" className="mt-4">
          <SeccionRemitentes />
        </TabsContent>
        <TabsContent value="plantillas" className="mt-4">
          <SeccionPlantillas />
        </TabsContent>
        <TabsContent value="slack" className="mt-4">
          <SeccionSlack config={config} />
        </TabsContent>
      </Tabs>
    </ServiciosPage>
  );
};

// ---------------------------------------------------------------------------
// 1) Categorías
// ---------------------------------------------------------------------------

const SeccionCategorias = ({ categorias }: { categorias?: CategoriaSuscripcion[] }) => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [dialogo, setDialogo] = useState<DialogoEstado<CategoriaSuscripcion>>({ abierto: false });
  const form = useForm<CategoriaFormValues>({
    resolver: zodResolver(categoriaSchema),
    defaultValues: { nombre: "", descripcion: "", activo: true },
  });

  const abrir = (categoria?: CategoriaSuscripcion) => {
    form.reset(
      categoria
        ? {
            nombre: categoria.nombre,
            descripcion: categoria.descripcion ?? "",
            activo: categoria.activo,
          }
        : { nombre: "", descripcion: "", activo: true },
    );
    setDialogo({ abierto: true, item: categoria });
  };

  const guardar = form.handleSubmit(async (valores) => {
    try {
      if (dialogo.item) {
        await updateCategoria(dialogo.item.id, valores);
      } else {
        const orden =
          Math.max(0, ...(categorias ?? []).map((categoria) => categoria.orden ?? 0)) + 1;
        await createCategoria({ ...valores, orden });
      }
      await queryClient.invalidateQueries({ queryKey: ["subscriptionCategories"] });
      setDialogo({ abierto: false });
      toast({ title: dialogo.item ? "Categoría actualizada" : "Categoría creada" });
    } catch (error) {
      const esDuplicada =
        typeof error === "object" && error !== null && "code" in error && error.code === "23505";
      toast({
        title: "No se pudo guardar la categoría",
        description: esDuplicada
          ? "Ya existe una categoría con ese nombre."
          : error instanceof Error
            ? error.message
            : "Error inesperado",
        variant: "destructive",
      });
    }
  });

  return (
    <ServiciosCard
      titulo="Categorías de servicios"
      descripcion="Organiza dominios, hosting, licencias y otros servicios recurrentes. Las categorías inactivas se conservan en los registros existentes, pero no aparecen al crear o editar una suscripción."
      acciones={
        <Button size="sm" onClick={() => abrir()} className={SERVICIOS_BUTTON_PRIMARY}>
          <PlusCircle className="mr-2 h-4 w-4" aria-hidden /> Nueva categoría
        </Button>
      }
    >
      {!categorias?.length ? (
        <ServiciosVacio
          icon={FolderTree}
          titulo="No hay categorías"
          descripcion="Crea una categoría para clasificar las suscripciones del módulo."
          accion={
            <Button size="sm" onClick={() => abrir()} className={SERVICIOS_BUTTON_PRIMARY}>
              Crear categoría
            </Button>
          }
          className="py-10"
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Categoría</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="w-px" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {categorias.map((categoria) => (
              <TableRow
                key={categoria.id}
                className={cn("border-white/[0.06] hover:bg-white/[0.04]", !categoria.activo && "opacity-60")}
              >
                <TableCell className="font-medium">{categoria.nombre}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {categoria.descripcion || "—"}
                </TableCell>
                <TableCell>
                  <ActivoBadge activo={categoria.activo} />
                </TableCell>
                <TableCell className="text-right">
                  <BotonEditar
                    etiqueta={`la categoría ${categoria.nombre}`}
                    onClick={() => abrir(categoria)}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={dialogo.abierto} onOpenChange={(abierto) => setDialogo({ abierto })}>
        <DialogContent className={cn(SERVICIOS_DIALOG_CONTENT, "max-w-md")}>
          <DialogHeader className={SERVICIOS_DIALOG_HEADER}>
            <DialogTitle className={SERVICIOS_DIALOG_TITLE}>{dialogo.item ? "Editar categoría" : "Nueva categoría"}</DialogTitle>
            <DialogDescription className={SERVICIOS_DIALOG_DESCRIPTION}>
              El nombre debe ser único. Puedes desactivar una categoría sin afectar las
              suscripciones ya clasificadas.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={guardar} className="space-y-4">
              <FormField
                name="nombre"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre *</FormLabel>
                    <FormControl>
                      <Input className={SERVICIOS_INPUT} placeholder="Ej. Dominios" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="descripcion"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descripción</FormLabel>
                    <FormControl>
                      <Textarea className={SERVICIOS_TEXTAREA} rows={3} placeholder="Qué servicios incluye" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="activo"
                control={form.control}
                render={({ field }) => (
                  <FormItem className="flex items-center gap-2 space-y-0">
                    <FormControl>
                      <Switch
                        className={SERVICIOS_SWITCH}
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        aria-label="Categoría activa"
                      />
                    </FormControl>
                    <FormLabel className="mb-0">Disponible en formularios</FormLabel>
                  </FormItem>
                )}
              />
              <DialogFooter className={SERVICIOS_DIALOG_FOOTER}>
                <Button
                  type="button"
                  variant="outline"
                  className={SERVICIOS_BUTTON_OUTLINE}
                  onClick={() => setDialogo({ abierto: false })}
                >
                  Cancelar
                </Button>
                <Button type="submit" className={SERVICIOS_BUTTON_PRIMARY}>Guardar categoría</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </ServiciosCard>
  );
};

// ---------------------------------------------------------------------------
// 2) General
// ---------------------------------------------------------------------------

const SeccionGeneral = ({
  zonaHoraria,
  onZonaHorariaChange,
  canalEmail,
  onCanalEmailChange,
  canalSlack,
  onCanalSlackChange,
  eventos,
  onToggleEvento,
}: {
  zonaHoraria: string;
  onZonaHorariaChange: (v: string) => void;
  canalEmail: boolean;
  onCanalEmailChange: (v: boolean) => void;
  canalSlack: boolean;
  onCanalSlackChange: (v: boolean) => void;
  eventos: EventoSubscripcion[];
  onToggleEvento: (e: EventoSubscripcion) => void;
}) => {
  return (
    <ServiciosCard
      titulo="Preferencias generales"
      descripcion="El correo usa la integración Resend existente; Slack usa el webhook configurado en el servidor (SLACK_WEBHOOK_URL). No se almacenan credenciales en la base de datos."
      cuerpoClassName="space-y-4 px-4 py-4"
    >
      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="zona-horaria" className={SERVICIOS_LABEL}>
            Zona horaria
          </Label>
          <Input
            id="zona-horaria"
            value={zonaHoraria}
            onChange={(e) => onZonaHorariaChange(e.target.value)} className={SERVICIOS_INPUT} />
          <p className="type-meta">
            Ej. America/Mexico_City (la usa el ciclo diario de 08:00).
          </p>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
          <div>
            <p className="text-sm font-medium">Canal correo (Resend)</p>
            <p className="type-meta">Desactiva todos los envíos por correo.</p>
          </div>
          <Switch
            checked={canalEmail}
            onCheckedChange={onCanalEmailChange}
            className={SERVICIOS_SWITCH}
            aria-label="Activar canal correo"
          />
        </div>
        <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
          <div>
            <p className="text-sm font-medium">Canal Slack</p>
            <p className="type-meta">Desactiva todos los envíos a Slack.</p>
          </div>
          <Switch
            checked={canalSlack}
            onCheckedChange={onCanalSlackChange}
            className={SERVICIOS_SWITCH}
            aria-label="Activar canal Slack"
          />
        </div>
      </div>
      <Separator className="bg-white/[0.06]" />
      <div>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-medium">Eventos que generan notificaciones</p>
          <p className="type-meta tabular-nums">
            {eventos.length} de {EVENTOS.length} activos
          </p>
        </div>
        <div className="grid gap-2 md:grid-cols-3">
          {EVENTOS.map((e) => (
            <div
              key={e}
              className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] p-2.5"
            >
              <span className="text-sm">{ETIQUETAS_EVENTO[e]}</span>
              <Switch
                checked={eventos.includes(e)}
                onCheckedChange={() => onToggleEvento(e)}
                aria-label={`Notificar ${ETIQUETAS_EVENTO[e]}`} className={SERVICIOS_SWITCH} />
            </div>
          ))}
        </div>
      </div>
    </ServiciosCard>
  );
};

interface DialogoEstado<T> {
  abierto: boolean;
  item?: T;
}

const BotonEditar = ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => (
  <Button
    size="icon"
    variant="ghost"
    className={cn(SERVICIOS_BUTTON_GHOST, "h-8 w-8")}
    onClick={onClick}
    aria-label={`Editar ${etiqueta}`}
  >
    <Pencil className="h-4 w-4" />
  </Button>
);

const BotonEliminar = ({ etiqueta, onClick }: { etiqueta: string; onClick: () => void }) => (
  <Button
    size="icon"
    variant="ghost"
    className={cn(
      SERVICIOS_BUTTON_GHOST,
      "h-8 w-8 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300",
    )}
    onClick={onClick}
    aria-label={`Eliminar ${etiqueta}`}
  >
    <Trash2 className="h-4 w-4" />
  </Button>
);

// ---------------------------------------------------------------------------
// 2) Reglas de notificación
// ---------------------------------------------------------------------------

const SeccionReglas: React.FC = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: reglas, isLoading } = useQuery({
    queryKey: ["subscriptionRules"],
    queryFn: fetchReglas,
    staleTime: 5 * 60 * 1000,
  });

  const form = useForm<ReglaFormValues>({
    resolver: zodResolver(reglaSchema),
    defaultValues: {
      nombre: "",
      evento: "proxima_vencer",
      categorias: [],
      recipients: [],
      canales: ["email"],
      activo: true,
      prioridad: 0,
    },
  });
  const eventoWatch = form.watch("evento");
  const [dialogo, setDialogo] = useState<DialogoEstado<ReglaNotificacion>>({ abierto: false });

  const abrir = (regla?: ReglaNotificacion) => {
    form.reset(
      regla
        ? {
            nombre: regla.nombre,
            evento: regla.evento,
            dias_anticipacion: regla.dias_anticipacion ?? undefined,
            categorias: regla.categorias,
            canales: regla.canales,
            recipients: regla.recipients,
            activo: regla.activo,
            prioridad: regla.prioridad,
          }
        : {
            nombre: "",
            evento: "proxima_vencer",
            categorias: [],
            recipients: [],
            canales: ["email"],
            activo: true,
            prioridad: 0,
          },
    );
    setDialogo({ abierto: true, item: regla });
  };

  const guardar = form.handleSubmit(async (v) => {
    try {
      const payload = {
        ...v,
        dias_anticipacion: v.evento === "proxima_vencer" ? (v.dias_anticipacion ?? null) : null,
      };
      if (dialogo.item) await updateRegla(dialogo.item.id, payload);
      else await createRegla(payload);
      queryClient.invalidateQueries({ queryKey: ["subscriptionRules"] });
      setDialogo({ abierto: false });
      toast({ title: dialogo.item ? "Regla actualizada" : "Regla creada" });
    } catch (e) {
      toast({
        title: "Error al guardar",
        description: e instanceof Error ? e.message : "Error inesperado",
        variant: "destructive",
      });
    }
  });

  const eliminar = async (r: ReglaNotificacion) => {
    try {
      await deleteRegla(r.id, r.nombre);
      queryClient.invalidateQueries({ queryKey: ["subscriptionRules"] });
      toast({ title: "Regla eliminada" });
    } catch (e) {
      toast({
        title: "Error al eliminar",
        description: e instanceof Error ? e.message : "Error inesperado",
        variant: "destructive",
      });
    }
  };

  return (
    <ServiciosCard
      titulo="Reglas de notificación"
      descripcion="Anticipaciones para «Próxima a vencer»; «Vencida» sin anticipación = recordatorio diario mientras siga vencida. Vacío de categorías = todas."
      acciones={
        <Button size="sm" onClick={() => abrir()} className={SERVICIOS_BUTTON_PRIMARY}>
          <PlusCircle className="mr-2 h-4 w-4" aria-hidden /> Nueva regla
        </Button>
      }
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Regla</TableHead>
            <TableHead>Evento</TableHead>
            <TableHead>Anticipación</TableHead>
            <TableHead>Canales</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="w-px" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={6}>
                <Skeleton className="h-6 w-full" />
              </TableCell>
            </TableRow>
          ) : !reglas?.length ? (
            <TableRow>
              <TableCell colSpan={6}>
                <ServiciosVacio
                  icon={BellRing}
                  titulo="Sin reglas configuradas"
                  descripcion="Sin reglas, el ciclo diario usa la anticipación por defecto del sistema."
                  className="py-8"
                />
              </TableCell>
            </TableRow>
          ) : (
            reglas.map((r) => (
              <TableRow key={r.id} className={cn("border-white/[0.06] hover:bg-white/[0.04]", !r.activo && "opacity-60")}>
                <TableCell className="font-medium">{r.nombre}</TableCell>
                <TableCell className="text-sm">{ETIQUETAS_EVENTO[r.evento]}</TableCell>
                <TableCell className="text-sm tabular-nums">
                  {r.dias_anticipacion === null || r.dias_anticipacion === undefined
                    ? r.evento === "vencida"
                      ? "Diario"
                      : "—"
                    : `${r.dias_anticipacion} días antes`}
                </TableCell>
                <TableCell className="text-sm">
                  {r.canales.map((c) => (c === "email" ? "Correo" : "Slack")).join(" + ")}
                </TableCell>
                <TableCell>
                  <ActivoBadge activo={r.activo} />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <BotonEditar etiqueta={`la regla ${r.nombre}`} onClick={() => abrir(r)} />
                    <BotonEliminar
                      etiqueta={`la regla ${r.nombre}`}
                      onClick={() => void eliminar(r)}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <Dialog open={dialogo.abierto} onOpenChange={(v) => setDialogo({ abierto: v })}>
        <DialogContent className={cn(SERVICIOS_DIALOG_CONTENT, "max-w-lg")}>
          <DialogHeader className={SERVICIOS_DIALOG_HEADER}>
            <DialogTitle className={SERVICIOS_DIALOG_TITLE}>{dialogo.item ? "Editar regla" : "Nueva regla"}</DialogTitle>
            <DialogDescription className={SERVICIOS_DIALOG_DESCRIPTION}>
              Una regla decide qué evento, con cuánta anticipación y por qué canal se avisa.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={guardar} className="space-y-3">
              <FormField
                name="nombre"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre *</FormLabel>
                    <FormControl>
                      <Input className={SERVICIOS_INPUT} placeholder="Ej. Aviso 30 días antes a TI" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-3">
                <FormField
                  name="evento"
                  control={form.control}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Evento</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger className={SERVICIOS_SELECT_TRIGGER}>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                          {EVENTOS.map((e) => (
                            <SelectItem className={SERVICIOS_SELECT_ITEM} key={e} value={e}>
                              {ETIQUETAS_EVENTO[e]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {eventoWatch === "proxima_vencer" && (
                  <FormField
                    name="dias_anticipacion"
                    control={form.control}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Anticipación (días) *</FormLabel>
                        <FormControl>
                          <Input
                            className={SERVICIOS_INPUT}
                            type="number"
                            min={0}
                            value={field.value ?? ""}
                            onChange={field.onChange}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}
              </div>
              <div>
                <Label className={SERVICIOS_LABEL}>Canales</Label>
                <div className="mt-2 flex gap-4">
                  {(["email", "slack"] as const).map((c) => (
                    <FormField
                      key={c}
                      name="canales"
                      control={form.control}
                      render={({ field }) => (
                        <FormItem className="flex items-center gap-2 space-y-0">
                          <FormControl>
                            <Switch
                        className={SERVICIOS_SWITCH}
                              checked={field.value.includes(c)}
                              onCheckedChange={(v) =>
                                field.onChange(
                                  v ? [...field.value, c] : field.value.filter((x) => x !== c),
                                )
                              }
                              aria-label={`Canal ${c === "email" ? "correo" : "Slack"}`}
                            />
                          </FormControl>
                          <FormLabel className="mb-0">
                            {c === "email" ? "Correo" : "Slack"}
                          </FormLabel>
                        </FormItem>
                      )}
                    />
                  ))}
                </div>
              </div>
              <FormField
                name="prioridad"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Prioridad (0–999)</FormLabel>
                    <FormControl>
                      <Input
                            className={SERVICIOS_INPUT}
                        type="number"
                        min={0}
                        max={999}
                        value={field.value ?? 0}
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="activo"
                control={form.control}
                render={({ field }) => (
                  <FormItem className="flex items-center gap-2 space-y-0">
                    <FormControl>
                      <Switch
                        className={SERVICIOS_SWITCH}
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        aria-label="Regla activa"
                      />
                    </FormControl>
                    <FormLabel className="mb-0">Regla activa</FormLabel>
                  </FormItem>
                )}
              />
              <DialogFooter className={SERVICIOS_DIALOG_FOOTER}>
                <Button
                  type="button"
                  variant="outline"
                  className={SERVICIOS_BUTTON_OUTLINE}
                  onClick={() => setDialogo({ abierto: false })}
                >
                  Cancelar
                </Button>
                <Button type="submit" className={SERVICIOS_BUTTON_PRIMARY}>Guardar</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </ServiciosCard>
  );
};

// ---------------------------------------------------------------------------
// 3) Destinatarios
// ---------------------------------------------------------------------------

const SeccionDestinatarios: React.FC = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: lista, isLoading } = useQuery({
    queryKey: ["subscriptionRecipients"],
    queryFn: fetchDestinatarios,
    staleTime: 5 * 60 * 1000,
  });

  const form = useForm<DestinatarioFormValues>({
    resolver: zodResolver(destinatarioSchema),
    defaultValues: {
      nombre: "",
      email: "",
      area: "",
      tipos_evento: [],
      categorias: [],
      activo: true,
    },
  });
  const [dialogo, setDialogo] = useState<DialogoEstado<Destinatario>>({ abierto: false });
  const eventoWatch = form.watch("tipos_evento");

  const abrir = (item?: Destinatario) => {
    form.reset(
      item
        ? {
            nombre: item.nombre,
            email: item.email,
            area: item.area ?? "",
            tipos_evento: item.tipos_evento,
            categorias: item.categorias,
            activo: item.activo,
          }
        : { nombre: "", email: "", area: "", tipos_evento: [], categorias: [], activo: true },
    );
    setDialogo({ abierto: true, item });
  };

  const guardar = form.handleSubmit(async (v) => {
    try {
      if (dialogo.item) await updateDestinatario(dialogo.item.id, v as Partial<Destinatario>);
      else await createDestinatario(v as Partial<Destinatario>);
      queryClient.invalidateQueries({ queryKey: ["subscriptionRecipients"] });
      setDialogo({ abierto: false });
      toast({ title: dialogo.item ? "Destinatario actualizado" : "Destinatario creado" });
    } catch (e) {
      toast({
        title: "Error al guardar",
        description: e instanceof Error ? e.message : "Error inesperado",
        variant: "destructive",
      });
    }
  });

  const eliminar = async (d: Destinatario) => {
    try {
      await deleteDestinatario(d.id, d.nombre);
      queryClient.invalidateQueries({ queryKey: ["subscriptionRecipients"] });
      toast({ title: "Destinatario eliminado" });
    } catch (e) {
      toast({
        title: "Error al eliminar",
        description: e instanceof Error ? e.message : "Error inesperado",
        variant: "destructive",
      });
    }
  };

  return (
    <ServiciosCard
      titulo="Destinatarios por correo"
      descripcion="Sin eventos seleccionados recibe todos; el filtro de categorías usa las categorías del módulo (vacío = todas)."
      acciones={
        <Button size="sm" onClick={() => abrir()} className={SERVICIOS_BUTTON_PRIMARY}>
          <PlusCircle className="mr-2 h-4 w-4" aria-hidden /> Nuevo destinatario
        </Button>
      }
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Destinatario</TableHead>
            <TableHead>Correo</TableHead>
            <TableHead>Área</TableHead>
            <TableHead>Eventos</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="w-px" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={6}>
                <Skeleton className="h-6 w-full" />
              </TableCell>
            </TableRow>
          ) : !lista?.length ? (
            <TableRow>
              <TableCell colSpan={6}>
                <ServiciosVacio
                  icon={Users}
                  titulo="Sin destinatarios configurados"
                  descripcion="Los avisos irán a los administradores y al responsable del servicio."
                  className="py-8"
                />
              </TableCell>
            </TableRow>
          ) : (
            lista.map((d) => (
              <TableRow key={d.id} className={cn("border-white/[0.06] hover:bg-white/[0.04]", !d.activo && "opacity-60")}>
                <TableCell className="font-medium">{d.nombre}</TableCell>
                <TableCell className="text-sm">{d.email}</TableCell>
                <TableCell className="text-sm">{d.area ?? "—"}</TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {d.tipos_evento.length === 0
                    ? "Todos"
                    : d.tipos_evento.map((e) => ETIQUETAS_EVENTO[e]).join(", ")}
                </TableCell>
                <TableCell>
                  <ActivoBadge activo={d.activo} />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <BotonEditar
                      etiqueta={`el destinatario ${d.nombre}`}
                      onClick={() => abrir(d)}
                    />
                    <BotonEliminar
                      etiqueta={`el destinatario ${d.nombre}`}
                      onClick={() => void eliminar(d)}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <Dialog open={dialogo.abierto} onOpenChange={(v) => setDialogo({ abierto: v })}>
        <DialogContent className={cn(SERVICIOS_DIALOG_CONTENT, "max-w-lg")}>
          <DialogHeader className={SERVICIOS_DIALOG_HEADER}>
            <DialogTitle className={SERVICIOS_DIALOG_TITLE}>{dialogo.item ? "Editar destinatario" : "Nuevo destinatario"}</DialogTitle>
            <DialogDescription className={SERVICIOS_DIALOG_DESCRIPTION}>
              Los destinatarios reciben los avisos por correo según los eventos marcados.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={guardar} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <FormField
                  name="nombre"
                  control={form.control}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nombre *</FormLabel>
                      <FormControl>
                        <Input className={SERVICIOS_INPUT} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  name="area"
                  control={form.control}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Área</FormLabel>
                      <FormControl>
                        <Input className={SERVICIOS_INPUT} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                name="email"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Correo *</FormLabel>
                    <FormControl>
                      <Input className={SERVICIOS_INPUT} placeholder="usuario@ejemplo.com" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div>
                <Label className={SERVICIOS_LABEL}>Eventos</Label>
                <p className="type-meta mb-1">
                  Sin selección recibe todos los eventos.
                </p>
                <div className="grid gap-2 md:grid-cols-2">
                  {EVENTOS.map((e) => (
                    <FormField
                      key={e}
                      name="tipos_evento"
                      control={form.control}
                      render={({ field }) => (
                        <FormItem className="flex items-center justify-between gap-2 space-y-0 rounded-lg border p-2.5">
                          <FormLabel className="mb-0 text-sm font-normal">
                            {ETIQUETAS_EVENTO[e]}
                          </FormLabel>
                          <FormControl>
                            <Switch
                        className={SERVICIOS_SWITCH}
                              checked={field.value.includes(e)}
                              onCheckedChange={() =>
                                field.onChange(
                                  field.value.includes(e)
                                    ? field.value.filter((x) => x !== e)
                                    : [...field.value, e],
                                )
                              }
                              aria-label={`Recibir ${ETIQUETAS_EVENTO[e]}`}
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  ))}
                </div>
                {eventoWatch.length === 0 && (
                  <p className="type-meta mt-1.5">
                    Recibirá todos los eventos.
                  </p>
                )}
              </div>
              <FormField
                name="activo"
                control={form.control}
                render={({ field }) => (
                  <FormItem className="flex items-center gap-2 space-y-0">
                    <FormControl>
                      <Switch
                        className={SERVICIOS_SWITCH}
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        aria-label="Destinatario activo"
                      />
                    </FormControl>
                    <FormLabel className="mb-0">Destinatario activo</FormLabel>
                  </FormItem>
                )}
              />
              <DialogFooter className={SERVICIOS_DIALOG_FOOTER}>
                <Button
                  type="button"
                  variant="outline"
                  className={SERVICIOS_BUTTON_OUTLINE}
                  onClick={() => setDialogo({ abierto: false })}
                >
                  Cancelar
                </Button>
                <Button type="submit" className={SERVICIOS_BUTTON_PRIMARY}>Guardar</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </ServiciosCard>
  );
};

// ---------------------------------------------------------------------------
// 4) Remitentes
// ---------------------------------------------------------------------------

const SeccionRemitentes: React.FC = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: lista, isLoading } = useQuery({
    queryKey: ["subscriptionSenders"],
    queryFn: fetchRemitentes,
    staleTime: 5 * 60 * 1000,
  });

  const form = useForm<RemitenteFormValues>({
    resolver: zodResolver(remitenteSchema),
    defaultValues: {
      nombre: "",
      direccion: "",
      uso: "Notificaciones de suscripciones",
      activo: true,
    },
  });
  const [dialogo, setDialogo] = useState<DialogoEstado<Remitente>>({ abierto: false });

  const abrir = (item?: Remitente) => {
    form.reset(
      item
        ? { nombre: item.nombre, direccion: item.direccion, uso: item.uso, activo: item.activo }
        : { nombre: "", direccion: "", uso: "Notificaciones de suscripciones", activo: true },
    );
    setDialogo({ abierto: true, item });
  };

  const guardar = form.handleSubmit(async (v) => {
    try {
      if (dialogo.item) await updateRemitente(dialogo.item.id, v);
      else await createRemitente(v);
      queryClient.invalidateQueries({ queryKey: ["subscriptionSenders"] });
      setDialogo({ abierto: false });
      toast({ title: dialogo.item ? "Remitente actualizado" : "Remitente creado" });
    } catch (e) {
      toast({
        title: "Error al guardar",
        description: e instanceof Error ? e.message : "Error inesperado",
        variant: "destructive",
      });
    }
  });

  const eliminar = async (r: Remitente) => {
    try {
      await deleteRemitente(r.id, r.direccion);
      queryClient.invalidateQueries({ queryKey: ["subscriptionSenders"] });
      toast({ title: "Remitente eliminado" });
    } catch (e) {
      toast({
        title: "Error al eliminar",
        description: e instanceof Error ? e.message : "Error inesperado",
        variant: "destructive",
      });
    }
  };

  return (
    <ServiciosCard
      titulo="Remitentes"
      descripcion="Solo direcciones de dominios ya verificados en Resend. La API key vive únicamente en las variables de entorno del servidor, nunca en la base de datos."
      acciones={
        <Button size="sm" onClick={() => abrir()} className={SERVICIOS_BUTTON_PRIMARY}>
          <PlusCircle className="mr-2 h-4 w-4" aria-hidden /> Nuevo remitente
        </Button>
      }
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Remitente</TableHead>
            <TableHead>Dirección</TableHead>
            <TableHead>Uso</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="w-px" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={5}>
                <Skeleton className="h-6 w-full" />
              </TableCell>
            </TableRow>
          ) : !lista?.length ? (
            <TableRow>
              <TableCell colSpan={5}>
                <ServiciosVacio
                  icon={Send}
                  titulo="Sin remitentes configurados"
                  descripcion="Se usará el remitente por defecto del servidor (FROM_EMAIL)."
                  className="py-8"
                />
              </TableCell>
            </TableRow>
          ) : (
            lista.map((r) => (
              <TableRow key={r.id} className={cn("border-white/[0.06] hover:bg-white/[0.04]", !r.activo && "opacity-60")}>
                <TableCell className="font-medium">{r.nombre}</TableCell>
                <TableCell className="text-sm">{r.direccion}</TableCell>
                <TableCell className="text-sm">{r.uso}</TableCell>
                <TableCell>
                  <ActivoBadge activo={r.activo} />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <BotonEditar etiqueta={`el remitente ${r.nombre}`} onClick={() => abrir(r)} />
                    <BotonEliminar
                      etiqueta={`el remitente ${r.nombre}`}
                      onClick={() => void eliminar(r)}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <Dialog open={dialogo.abierto} onOpenChange={(v) => setDialogo({ abierto: v })}>
        <DialogContent className={cn(SERVICIOS_DIALOG_CONTENT, "max-w-md")}>
          <DialogHeader className={SERVICIOS_DIALOG_HEADER}>
            <DialogTitle className={SERVICIOS_DIALOG_TITLE}>{dialogo.item ? "Editar remitente" : "Nuevo remitente"}</DialogTitle>
            <DialogDescription className={SERVICIOS_DIALOG_DESCRIPTION}>
              La dirección debe pertenecer a un dominio verificado en Resend.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={guardar} className="space-y-3">
              <FormField
                name="nombre"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre *</FormLabel>
                    <FormControl>
                      <Input className={SERVICIOS_INPUT} placeholder="Ej. TI la organización" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="direccion"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dirección de envío *</FormLabel>
                    <FormControl>
                      <Input className={SERVICIOS_INPUT} placeholder="notificaciones@ejemplo.com" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="uso"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Uso *</FormLabel>
                    <FormControl>
                      <Input className={SERVICIOS_INPUT} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="activo"
                control={form.control}
                render={({ field }) => (
                  <FormItem className="flex items-center gap-2 space-y-0">
                    <FormControl>
                      <Switch
                        className={SERVICIOS_SWITCH}
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        aria-label="Remitente activo"
                      />
                    </FormControl>
                    <FormLabel className="mb-0">Remitente activo</FormLabel>
                  </FormItem>
                )}
              />
              <DialogFooter className={SERVICIOS_DIALOG_FOOTER}>
                <Button
                  type="button"
                  variant="outline"
                  className={SERVICIOS_BUTTON_OUTLINE}
                  onClick={() => setDialogo({ abierto: false })}
                >
                  Cancelar
                </Button>
                <Button type="submit" className={SERVICIOS_BUTTON_PRIMARY}>Guardar</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </ServiciosCard>
  );
};

// ---------------------------------------------------------------------------
// 5) Plantillas
// ---------------------------------------------------------------------------

const SeccionPlantillas: React.FC = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: plantillas, isLoading } = useQuery({
    queryKey: ["subscriptionTemplates"],
    queryFn: fetchPlantillas,
    staleTime: 5 * 60 * 1000,
  });
  const [dialogo, setDialogo] = useState<{
    abierto: boolean;
    plantilla?: PlantillaNotificacion;
  }>({ abierto: false });

  const eliminar = async (p: PlantillaNotificacion) => {
    try {
      await deletePlantilla(p.id);
      queryClient.invalidateQueries({ queryKey: ["subscriptionTemplates"] });
      toast({
        title: "Plantilla eliminada",
        description: "Se usará la predeterminada del sistema.",
      });
    } catch (e) {
      toast({
        title: "Error al eliminar",
        description: e instanceof Error ? e.message : "Error inesperado",
        variant: "destructive",
      });
    }
  };

  return (
    <ServiciosCard
      titulo="Plantillas"
      descripcion="Contenido textual con variables {{variable}}. El texto final se escapa (sin HTML libre) para prevenir inyección. Al eliminar la plantilla vuelve la predeterminada."
      acciones={
        <Button size="sm" onClick={() => setDialogo({ abierto: true })} className={SERVICIOS_BUTTON_PRIMARY}>
          <PlusCircle className="mr-2 h-4 w-4" aria-hidden /> Nueva plantilla
        </Button>
      }
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Evento</TableHead>
            <TableHead>Canal</TableHead>
            <TableHead>Asunto / título</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="w-px" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={5}>
                <Skeleton className="h-6 w-full" />
              </TableCell>
            </TableRow>
          ) : !plantillas?.length ? (
            <TableRow>
              <TableCell colSpan={5}>
                <ServiciosVacio
                  icon={FileText}
                  titulo="Usando las plantillas predeterminadas"
                  descripcion="Crea una plantilla para personalizar el texto de un evento y canal concretos."
                  className="py-8"
                />
              </TableCell>
            </TableRow>
          ) : (
            plantillas.map((p) => (
              <TableRow key={p.id} className={cn("border-white/[0.06] hover:bg-white/[0.04]", !p.activo && "opacity-60")}>
                <TableCell className="text-sm">{ETIQUETAS_EVENTO[p.evento]}</TableCell>
                <TableCell className="text-sm">
                  {p.canal === "email" ? "Correo" : "Slack"}
                </TableCell>
                <TableCell className="text-sm">{p.asunto || p.titulo || "—"}</TableCell>
                <TableCell>
                  <ActivoBadge activo={p.activo} />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <BotonEditar
                      etiqueta={`la plantilla de ${ETIQUETAS_EVENTO[p.evento]}`}
                      onClick={() => setDialogo({ abierto: true, plantilla: p })}
                    />
                    <BotonEliminar
                      etiqueta={`la plantilla de ${ETIQUETAS_EVENTO[p.evento]}`}
                      onClick={() => void eliminar(p)}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <EditorPlantilla
        abierto={dialogo.abierto}
        inicial={dialogo.plantilla}
        alCerrar={() => setDialogo({ abierto: false })}
        alGuardar={async (v) => {
          try {
            await upsertPlantilla(v);
            queryClient.invalidateQueries({ queryKey: ["subscriptionTemplates"] });
            toast({ title: "Plantilla guardada" });
            setDialogo({ abierto: false });
          } catch (e) {
            toast({
              title: "Error al guardar",
              description: e instanceof Error ? e.message : "Error inesperado",
              variant: "destructive",
            });
          }
        }}
      />
    </ServiciosCard>
  );
};

const EditorPlantilla = ({
  abierto,
  inicial,
  alCerrar,
  alGuardar,
}: {
  abierto: boolean;
  inicial?: PlantillaNotificacion;
  alCerrar: () => void;
  alGuardar: (v: PlantillaFormValues) => Promise<void>;
}) => {
  const form = useForm<PlantillaFormValues>({
    resolver: zodResolver(plantillaSchema),
    defaultValues: {
      evento: inicial?.evento ?? "proxima_vencer",
      canal: inicial?.canal ?? "email",
      asunto: inicial?.asunto ?? "",
      titulo: inicial?.titulo ?? "",
      cuerpo: inicial?.cuerpo ?? "",
      activo: true,
    },
  });
  useEffect(() => {
    if (abierto) {
      form.reset({
        evento: inicial?.evento ?? "proxima_vencer",
        canal: inicial?.canal ?? "email",
        asunto: inicial?.asunto ?? "",
        titulo: inicial?.titulo ?? "",
        cuerpo: inicial?.cuerpo ?? "",
        activo: inicial?.activo ?? true,
      });
    }
  }, [abierto, inicial, form]);
  const cuerpo = form.watch("cuerpo");
  const canal = form.watch("canal");
  const evento = form.watch("evento");

  const diasDemo = evento === "vencida" || evento === "pago_vencido" ? -7 : 30;
  const datosPrevia = {
    ...DATOS_PREVIA_PLANTILLA,
    evento: ETIQUETAS_EVENTO[evento],
    dias_restantes: String(diasDemo),
    accion: accionRecomendada(evento, diasDemo),
  };
  const cuerpoPrevia = renderPlantilla(cuerpo.trim() ? cuerpo : CUERPO_EMAIL_DEFAULT, datosPrevia);
  const vistaPrevia = envolverEmailServicios(cuerpoPrevia);

  return (
    <Dialog open={abierto} onOpenChange={(v) => (v ? undefined : alCerrar())}>
      <DialogContent className={cn(SERVICIOS_DIALOG_CONTENT, "max-w-2xl")}>
        <DialogHeader className={SERVICIOS_DIALOG_HEADER}>
          <DialogTitle className={SERVICIOS_DIALOG_TITLE}>Plantilla de {canal === "email" ? "correo" : "Slack"}</DialogTitle>
          <DialogDescription className={SERVICIOS_DIALOG_DESCRIPTION}>
            Usa variables entre dobles llaves; se sustituyen al enviar el aviso.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit((v) => void alGuardar(v))} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <FormField
                name="evento"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Evento</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className={SERVICIOS_SELECT_TRIGGER}>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                        {EVENTOS.map((e) => (
                          <SelectItem className={SERVICIOS_SELECT_ITEM} key={e} value={e}>
                            {ETIQUETAS_EVENTO[e]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="canal"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Canal</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className={SERVICIOS_SELECT_TRIGGER}>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                        <SelectItem className={SERVICIOS_SELECT_ITEM} value="email">Correo</SelectItem>
                        <SelectItem className={SERVICIOS_SELECT_ITEM} value="slack">Slack</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              name="asunto"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Asunto (correo)</FormLabel>
                  <FormControl>
                    <Input className={SERVICIOS_INPUT} placeholder="Ej. {{nombre}} vence el {{vencimiento}}" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              name="titulo"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Título (Slack)</FormLabel>
                  <FormControl>
                    <Input className={SERVICIOS_INPUT} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              name="cuerpo"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cuerpo *</FormLabel>
                  <FormControl>
                    <Textarea className={SERVICIOS_TEXTAREA} rows={8} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              name="activo"
              control={form.control}
              render={({ field }) => (
                <FormItem className="flex items-center gap-2 space-y-0">
                  <FormControl>
                    <Switch
                        className={SERVICIOS_SWITCH}
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      aria-label="Plantilla activa"
                    />
                  </FormControl>
                  <FormLabel className="mb-0">Plantilla activa</FormLabel>
                </FormItem>
              )}
            />
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                Variables disponibles
              </p>
              <div className="mb-2 flex flex-wrap gap-1">
                {VARIABLES_PLANTILLA.map((v) => (
                  <span
                    key={v}
                    className={cn(
                      "rounded border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground",
                      TINTE.neutro,
                    )}
                  >
                    {`{{${v}}}`}
                  </span>
                ))}
              </div>
              {canal === "email" && (
                <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                  <p className="type-meta mb-2">
                    Vista previa del correo con datos de ejemplo
                    {cuerpo.trim()
                      ? "."
                      : "; se muestra la plantilla predeterminada hasta que agregues un cuerpo."}
                  </p>
                  <iframe
                    title="Vista previa del correo de notificación"
                    srcDoc={vistaPrevia}
                    sandbox=""
                    className="h-[480px] w-full rounded-md border bg-white"
                  />
                </div>
              )}
            </div>
            <DialogFooter className={SERVICIOS_DIALOG_FOOTER}>
              <Button
                type="button"
                variant="outline"
                className={SERVICIOS_BUTTON_OUTLINE}
                onClick={alCerrar}
              >
                Cancelar
              </Button>
              <Button type="submit" className={SERVICIOS_BUTTON_PRIMARY}>Guardar plantilla</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

// ---------------------------------------------------------------------------
// 6) Slack (reutilización del webhook existente)
// ---------------------------------------------------------------------------

const SeccionSlack: React.FC<{ config?: ConfigNotificaciones }> = ({ config }) => (
  <ServiciosCard
    titulo={
      <span className="flex items-center gap-2">
        <MessageSquare className="h-4 w-4" aria-hidden /> Integración Slack
      </span>
    }
    descripcion="El módulo reutiliza la integración Slack existente del ITSM: único webhook definido en el servidor (SLACK_WEBHOOK_URL), mismo canal para todo el sistema. No se crearon conexiones ni tokens adicionales, y el webhook no se guarda en la base de datos."
    cuerpoClassName="space-y-4 px-4 py-4"
  >
    <div className="grid gap-3 sm:grid-cols-3">
      <EstadoCanal etiqueta="Canal correo (Resend)" activo={config?.canal_email ?? true} />
      <EstadoCanal etiqueta="Canal Slack" activo={config?.canal_slack ?? true} />
      <EstadoCanal etiqueta="Webhook compartido del ITSM" activo />
    </div>
    <div className="space-y-2 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3 text-sm text-slate-400">
      <p className="flex items-start gap-2">
        <Mail className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        Los reintentos manuales se disparan desde el centro de notificaciones (rol técnico o
        superior).
      </p>
      <p className="flex items-start gap-2">
        <Building2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        El disparo manual del ciclo está disponible para administradores desde el panel del módulo;
        el ciclo diario de 08:00 (America/Mexico_City) corre con pg_cron y el secreto guardado en
        Vault (migración 20261030000001).
      </p>
    </div>
  </ServiciosCard>
);

const EstadoCanal = ({ etiqueta, activo }: { etiqueta: string; activo: boolean }) => (
  <div
    className={cn(
      "flex flex-col items-start gap-1.5 rounded-lg border px-3 py-3",
      activo ? TINTE.ok : TINTE.neutro,
    )}
  >
    <span className="text-xs text-muted-foreground">{etiqueta}</span>
    <span className="text-sm font-medium">{activo ? "Habilitado" : "Deshabilitado"}</span>
  </div>
);

export default ServiciosConfig;
