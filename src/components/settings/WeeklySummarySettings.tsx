import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Eye,
  Plus,
  Send,
  Trash2,
  MailCheck,
  Users,
  History,
  ShieldCheck,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { MonthlyReportSettings } from "@/components/settings/MonthlyReportSettings";
import {
  addWeeklySummaryRecipient,
  deleteWeeklySummaryRecipient,
  fetchWeeklySummaryAdmins,
  fetchWeeklySummaryLogs,
  fetchWeeklySummaryRecipients,
  fetchWeeklySummarySettings,
  previewWeeklySummary,
  sendWeeklySummaryNow,
  setWeeklySummaryRecipientReports,
  toggleWeeklySummaryRecipient,
  updateWeeklySummarySettings,
  type RecipientReportMode,
  type WeeklySummaryStats,
  type ReportSections,
} from "@/services/weeklySummaryService";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { ReportSectionSelector } from "@/components/settings/ReportSectionSelector";
import { updateWeeklySummarySections } from "@/services/weeklySummaryService";

const recipientSchema = z.object({
  email: z.string().email({ message: "Email inválido" }),
  nombre: z.string().min(1, { message: "El nombre es requerido" }),
  receives: z.enum(["both", "weekly", "monthly"]),
});

const flagsToMode = (r: {
  receives_weekly?: boolean;
  receives_monthly?: boolean;
}): RecipientReportMode => {
  if (r.receives_weekly && r.receives_monthly) return "both";
  if (r.receives_weekly) return "weekly";
  if (r.receives_monthly) return "monthly";
  return "both";
};

const MODE_LABELS: Record<RecipientReportMode, string> = {
  both: "Ambos",
  weekly: "Semanal",
  monthly: "Mensual",
};

const formatWeek = (start: string, end: string) => {
  try {
    const s = format(new Date(`${start}T12:00:00`), "d MMM", { locale: es });
    const e = format(new Date(`${end}T12:00:00`), "d MMM yyyy", { locale: es });
    return `${s} al ${e}`;
  } catch {
    return `${start} al ${end}`;
  }
};

export const WeeklySummarySettings: React.FC = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [preview, setPreview] = useState<WeeklySummaryStats | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  const form = useForm<z.infer<typeof recipientSchema>>({
    resolver: zodResolver(recipientSchema),
    defaultValues: { email: "", nombre: "", receives: "both" },
  });

  const { data: settings, isLoading: loadingSettings } = useQuery({
    queryKey: ["weeklySummarySettings"],
    queryFn: fetchWeeklySummarySettings,
  });
  const { data: recipients = [], isLoading: loadingRecipients } = useQuery({
    queryKey: ["weeklySummaryRecipients"],
    queryFn: fetchWeeklySummaryRecipients,
  });
  const { data: admins = [], isLoading: loadingAdmins } = useQuery({
    queryKey: ["weeklySummaryAdmins"],
    queryFn: fetchWeeklySummaryAdmins,
  });
  const { data: logs = [], isLoading: loadingLogs } = useQuery({
    queryKey: ["weeklySummaryLogs"],
    queryFn: fetchWeeklySummaryLogs,
  });

  const toggleEnabledMutation = useMutation({
    mutationFn: updateWeeklySummarySettings,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["weeklySummarySettings"] });
      toast({ description: "Configuración actualizada." });
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const sectionsMutation = useMutation({
    mutationFn: updateWeeklySummarySections,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["weeklySummarySettings"] });
      toast({ description: "Contenido del resumen semanal actualizado." });
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const addMutation = useMutation({
    mutationFn: (v: z.infer<typeof recipientSchema>) =>
      addWeeklySummaryRecipient(v.email, v.nombre, v.receives),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["weeklySummaryRecipients"] });
      toast({
        title: "Destinatario agregado",
        description: "Recibirá los reportes seleccionados.",
      });
      form.reset({ email: "", nombre: "", receives: "both" });
      setDialogOpen(false);
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const setReportsMutation = useMutation({
    mutationFn: ({ id, mode }: { id: string; mode: RecipientReportMode }) =>
      setWeeklySummaryRecipientReports(id, mode),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["weeklySummaryRecipients"] });
      toast({ description: "Preferencias de envío actualizadas." });
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, activo }: { id: string; activo: boolean }) =>
      toggleWeeklySummaryRecipient(id, activo),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["weeklySummaryRecipients"] }),
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteWeeklySummaryRecipient,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["weeklySummaryRecipients"] });
      toast({ description: "Destinatario eliminado." });
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const previewMutation = useMutation({
    mutationFn: previewWeeklySummary,
    onSuccess: (data) => {
      setPreview(data.stats);
      setPreviewOpen(true);
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const sendMutation = useMutation({
    mutationFn: sendWeeklySummaryNow,
    onSuccess: (data) => {
      toast({
        title: "Resumen enviado",
        description: `Enviado a ${data.sent} destinatario(s). Fallidos: ${data.failed}.`,
      });
      queryClient.invalidateQueries({ queryKey: ["weeklySummaryLogs"] });
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const enabled = settings?.enabled ?? true;
  const totalAudience = admins.length + recipients.filter((r) => r.activo).length;

  return (
    <div className="space-y-6">
      {/* Hero status */}
      <Card
        className={cn("border-muted", enabled ? "border-emerald-500/25" : "border-amber-500/25")}
      >
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="flex items-center gap-2 text-lg">
              <BarChart3 className="h-5 w-5 text-muted-foreground" />
              Resumen ITSM por email
            </CardTitle>
            <Badge
              variant="secondary"
              className={cn(
                "border tabular-nums",
                enabled
                  ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                  : "border-amber-500/20 bg-amber-500/10 text-amber-300",
              )}
            >
              {enabled ? "Automático activo" : "Pausado"}
            </Badge>
            <Badge variant="outline" className="tabular-nums">
              <Users className="mr-1 h-3 w-3" /> {totalAudience} destinatarios
            </Badge>
          </div>
          <CardDescription>
            Cada lunes 07:00 (CDMX) se envía el resumen de la semana anterior (lunes a domingo) con
            tickets, mantenimiento, tóner, compras e inventario. Distinto de las plantillas del
            reporte diario.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loadingSettings ? (
            <Skeleton className="h-16 w-full" />
          ) : (
            <div className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
                    enabled ? "bg-emerald-500/10" : "bg-amber-500/10",
                  )}
                >
                  <MailCheck
                    className={cn("h-5 w-5", enabled ? "text-emerald-600" : "text-amber-600")}
                  />
                </div>
                <div>
                  <p className="font-medium">Envío automático — lunes 07:00 CDMX</p>
                  <p className="type-meta">
                    {enabled
                      ? "Se enviará el próximo lunes a todos los destinatarios activos."
                      : "Pausado — el cron no enviará correos hasta reactivarlo."}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={enabled}
                  className="data-[state=checked]:bg-indigo-600"
                  onCheckedChange={(v) => toggleEnabledMutation.mutate(v)}
                  disabled={toggleEnabledMutation.isPending}
                  aria-label="Activar envío automático"
                />
                <span className="text-sm tabular-nums text-muted-foreground">
                  {enabled ? "Activado" : "Pausado"}
                </span>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => previewMutation.mutate()}
              disabled={previewMutation.isPending}
            >
              <Eye className="mr-1.5 h-4 w-4" />
              {previewMutation.isPending ? "Generando…" : "Vista previa (semana pasada)"}
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  size="sm"
                  disabled={sendMutation.isPending}
                  className="bg-indigo-600 text-white hover:bg-indigo-500"
                >
                  <Send className="mr-1.5 h-4 w-4" />
                  {sendMutation.isPending ? "Enviando…" : "Enviar ahora"}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Enviar el resumen ahora?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Se enviará a {totalAudience} destinatario(s) con los datos de la semana pasada.
                    Esta acción queda registrada en el historial.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={() => sendMutation.mutate()}>
                    Enviar resumen
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardContent>
      </Card>

      <ReportSectionSelector
        sections={settings?.sections ?? {}}
        disabled={loadingSettings || sectionsMutation.isPending}
        onChange={(next) => sectionsMutation.mutate(next)}
      />

      {/* Reporte mensual (misma audiencia que el semanal) */}
      <MonthlyReportSettings />

      <Card className="border-muted">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-muted-foreground" />
            Administradores <span className="font-normal text-muted-foreground">(automático)</span>
          </CardTitle>
          <CardDescription>
            Todos los usuarios con rol Administrador y cuenta activa reciben el resumen semanal y el
            reporte mensual sin configuración adicional.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loadingAdmins ? (
            <Skeleton className="h-16 w-full" />
          ) : admins.length === 0 ? (
            <p className="type-meta rounded-lg border border-dashed py-6 text-center">
              No hay administradores activos.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {admins.map((a) => (
                <Badge key={a.email} variant="secondary" className="gap-2 py-1.5 pl-1.5 pr-3">
                  <Avatar className="h-6 w-6">
                    <AvatarFallback className="text-[11px] font-semibold">
                      {(a.full_name?.[0] || a.email[0] || "?").toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span>{a.full_name || a.email}</span>
                  {a.full_name && (
                    <span className="font-normal text-muted-foreground">{a.email}</span>
                  )}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-muted">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <div className="space-y-1">
            <CardTitle className="text-base">
              Destinatarios adicionales{" "}
              <span className="font-normal tabular-nums text-muted-foreground">
                ({recipients.length})
              </span>
            </CardTitle>
            <CardDescription>
              Personas que no son administradoras pero deben recibir los reportes. Puedes elegir si
              reciben el semanal, el mensual o ambos.
            </CardDescription>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1.5 bg-indigo-600 text-white hover:bg-indigo-500">
                <Plus className="h-4 w-4" />
                Agregar
              </Button>
            </DialogTrigger>
            <DialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
              <DialogHeader>
                <DialogTitle>Agregar destinatario</DialogTitle>
                <DialogDescription>
                  Elige qué reportes recibirá: semanal (lunes 07:00), mensual (día 1, 07:00) o
                  ambos.
                </DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form
                  onSubmit={form.handleSubmit((v) => addMutation.mutate(v))}
                  className="space-y-4"
                >
                  <FormField
                    control={form.control}
                    name="nombre"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nombre</FormLabel>
                        <FormControl>
                          <Input placeholder="Nombre Apellido" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Correo electrónico</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="correo@ejemplo.com" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="receives"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Recibe</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Selecciona los reportes" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                            <SelectItem value="both">Ambos (semanal y mensual)</SelectItem>
                            <SelectItem value="weekly">Solo semanal</SelectItem>
                            <SelectItem value="monthly">Solo mensual</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button type="button" variant="outline">
                        Cancelar
                      </Button>
                    </DialogClose>
                    <Button
                      type="submit"
                      disabled={addMutation.isPending}
                      className="bg-indigo-600 text-white hover:bg-indigo-500"
                    >
                      {addMutation.isPending ? "Agregando…" : "Agregar"}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          {loadingRecipients ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Recibe</TableHead>
                    <TableHead className="w-[110px] text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recipients.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                        Sin destinatarios adicionales — agrega a quien deba recibirlos sin ser
                        admin.
                      </TableCell>
                    </TableRow>
                  ) : (
                    recipients.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Avatar className="h-7 w-7">
                              <AvatarFallback className="text-xs font-semibold">
                                {r.nombre?.[0]?.toUpperCase() ?? "?"}
                              </AvatarFallback>
                            </Avatar>
                            <span className="font-medium">{r.nombre}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{r.email}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={r.activo}
                              className="data-[state=checked]:bg-indigo-600"
                              onCheckedChange={(v) =>
                                toggleMutation.mutate({ id: r.id, activo: v })
                              }
                              aria-label={`Activar a ${r.nombre}`}
                            />
                            <span className="text-sm text-muted-foreground">
                              {r.activo ? "Activo" : "Pausado"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Select
                            value={flagsToMode(r)}
                            onValueChange={(mode: RecipientReportMode) =>
                              setReportsMutation.mutate({ id: r.id, mode })
                            }
                            disabled={setReportsMutation.isPending || !r.activo}
                          >
                            <SelectTrigger
                              className="h-8 w-[150px]"
                              aria-label={`Reportes que recibe ${r.nombre}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
                              <SelectItem value="both">Ambos</SelectItem>
                              <SelectItem value="weekly">Semanal</SelectItem>
                              <SelectItem value="monthly">Mensual</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="text-right">
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                aria-label={`Eliminar a ${r.nombre}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
                              <AlertDialogHeader>
                                <AlertDialogTitle>¿Eliminar destinatario?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  {r.nombre} ({r.email}) dejará de recibir los reportes que tengas
                                  configurados para esta persona.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => deleteMutation.mutate(r.id)}
                                  className="bg-destructive hover:bg-destructive/90"
                                >
                                  Eliminar
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-muted">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-muted-foreground" />
            Historial de envíos
          </CardTitle>
          <CardDescription>Últimos 10 envíos del resumen semanal.</CardDescription>
        </CardHeader>
        <CardContent>
          {loadingLogs ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Semana</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="tabular-nums">Enviados</TableHead>
                    <TableHead className="tabular-nums">Fallidos</TableHead>
                    <TableHead>Fecha de envío</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                        Aún no se ha enviado ningún resumen — usa “Vista previa” para verificar los
                        datos.
                      </TableCell>
                    </TableRow>
                  ) : (
                    logs.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell className="font-medium tabular-nums">
                          {formatWeek(l.week_start, l.week_end)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              l.status === "sent"
                                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                                : l.status === "partial"
                                  ? "border-amber-500/20 bg-amber-500/10 text-amber-300"
                                  : "border-red-500/20 bg-red-500/10 text-red-300"
                            }
                          >
                            {l.status === "sent"
                              ? "Enviado"
                              : l.status === "partial"
                                ? "Parcial"
                                : l.status === "skipped"
                                  ? "Omitido"
                                  : "Fallido"}
                          </Badge>
                        </TableCell>
                        <TableCell className="tabular-nums">{l.sent_count}</TableCell>
                        <TableCell className="tabular-nums">{l.failed_count}</TableCell>
                        <TableCell className="text-muted-foreground tabular-nums">
                          {format(new Date(l.sent_at), "d MMM yyyy, HH:mm", { locale: es })}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="ki-portal max-w-2xl rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <DialogHeader>
            <DialogTitle>Vista previa del resumen</DialogTitle>
            <DialogDescription>
              {preview
                ? `Semana ${formatWeek(preview.weekStart, preview.weekEnd)} · no se envió ningún correo.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {preview && <PreviewGrid preview={preview} sections={settings?.sections ?? {}} /> }
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cerrar</Button>
            </DialogClose>
            <Button
              onClick={() => {
                setPreviewOpen(false);
                sendMutation.mutate();
              }}
              disabled={sendMutation.isPending}
              className="bg-indigo-600 text-white hover:bg-indigo-500"
            >
              <Send className="mr-1.5 h-4 w-4" />
              Enviar ahora
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

function PreviewGrid({ preview, sections }: { preview: WeeklySummaryStats; sections: ReportSections }) {
  const resolutionRate =
    preview.ticketsCreated > 0
      ? Math.round((preview.ticketsResolved / preview.ticketsCreated) * 100)
      : 0;
  const fmtRate = (rate: number | null) => (rate === null ? "—" : `${rate}%`);
  const fmtHours = (value: number | null) => {
    if (value === null) return "—";
    return value < 1 ? `${Math.round(value * 60)} min` : `${value} h`;
  };
  const slaResp = fmtRate(preview.sla.response.rate);
  const slaRes = fmtRate(preview.sla.resolution.rate);
  const firstResponse = fmtHours(preview.firstResponseHours);
  const groups: { title: string; items: { label: string; value: string }[] }[] = [];

  if (sections.executive_summary !== false) {
    groups.push({
      title: "Resumen ejecutivo",
      items: [
        { label: "Tickets creados", value: String(preview.ticketsCreated) },
        { label: "Tasa de resolución", value: `${resolutionRate}%` },
        { label: "Backlog actual", value: String(preview.backlog) },
        { label: "SLA respuesta", value: slaResp },
        { label: "Primera respuesta", value: firstResponse },
        { label: "Tickets vencidos", value: String(preview.overdue.count) },
      ],
    });
  }
  if (sections.kpis !== false) {
    groups.push({
      title: "KPI principales",
      items: [
        { label: "Tasa de resolución", value: `${resolutionRate}%` },
        { label: "SLA respuesta", value: slaResp },
        { label: "SLA resolución", value: slaRes },
        { label: "Primera respuesta (MTTA)", value: firstResponse },
        { label: "MTTR", value: fmtHours(preview.mttrHours) },
        {
          label: "Satisfacción",
          value: preview.avgRating === null ? "—" : `${preview.avgRating}/5 (${preview.surveyCount})`,
        },
      ],
    });
  }
  if (sections.tickets !== false) {
    groups.push({
      title: "Tickets creados/resueltos",
      items: [
        { label: "Creados", value: String(preview.ticketsCreated) },
        { label: "Resueltos", value: String(preview.ticketsResolved) },
        { label: "Tasa de resolución", value: `${resolutionRate}%` },
      ],
    });
  }
  if (sections.backlog !== false) {
    const delta = preview.backlog - preview.backlogStart;
    groups.push({
      title: "Movimiento del backlog",
      items: [
        { label: "Backlog inicial", value: String(preview.backlogStart) },
        { label: "Backlog actual", value: String(preview.backlog) },
        { label: "Variación neta", value: `${delta > 0 ? "+" : ""}${delta}` },
      ],
    });
  }
  if (sections.sla !== false) {
    groups.push({
      title: "SLA",
      items: [
        { label: "Cumplimiento respuesta", value: slaResp },
        { label: "Cumplimiento resolución", value: slaRes },
        {
          label: "Medibles respuesta",
          value: `${preview.sla.response.cumplidos}/${preview.sla.response.medibles}`,
        },
        {
          label: "Medibles resolución",
          value: `${preview.sla.resolution.cumplidos}/${preview.sla.resolution.medibles}`,
        },
        { label: "Sin póliza", value: String(preview.sla.sinPoliza) },
      ],
    });
  }
  if (sections.response_times !== false) {
    groups.push({
      title: "Primera respuesta y MTTR",
      items: [
        { label: "Primera respuesta (MTTA)", value: firstResponse },
        { label: "Tickets con respuesta", value: String(preview.firstResponseCount) },
        { label: "MTTR", value: fmtHours(preview.mttrHours) },
        { label: "Tickets resueltos", value: String(preview.ticketsResolved) },
      ],
    });
  }
  if (sections.priority_distribution !== false) {
    const items = [
      {
        label: "Categoría principal",
        value: preview.topCategories[0]
          ? `${preview.topCategories[0].name} (${preview.topCategories[0].count})`
          : "—",
      },
      ...Object.entries(preview.byPriority).map(([priority, count]) => ({
        label: `Prioridad ${priority}`,
        value: String(count),
      })),
    ];
    groups.push({ title: "Prioridad y categoría", items });
  }
  if (sections.client_activity !== false) {
    const items = preview.clients.top.length
      ? preview.clients.top.map((c) => ({ label: c.name, value: String(c.count) }))
      : [{ label: "Sin actividad", value: "0" }];
    groups.push({ title: "Actividad por cliente", items });
  }
  if (sections.overdue !== false) {
    groups.push({
      title: "Tickets vencidos",
      items: [
        { label: "Total vencidos", value: String(preview.overdue.count) },
        ...preview.overdue.oldest.map((t) => ({
          label: `${t.ticketNumber} · ${t.title}`,
          value: `${t.daysOverdue} d`,
        })),
      ],
    });
  }
  if (sections.aging !== false) {
    groups.push({
      title: "Antigüedad de pendientes",
      items: [
        {
          label: "Antigüedad promedio",
          value: preview.aging.averageDays === null ? "—" : `${preview.aging.averageDays} días`,
        },
        ...preview.aging.buckets.map((b) => ({ label: b.label, value: String(b.count) })),
      ],
    });
  }
  if (sections.recurring_incidents !== false) {
    const items = preview.recurring.groups.length
      ? preview.recurring.groups.slice(0, 5).map((g) => ({
          label: `${g.kind === "asset" ? "Equipo" : "Título"}: ${g.label}`,
          value: `${g.count}${g.open > 0 ? ` (${g.open} abiertos)` : ""}`,
        }))
      : [{ label: "Sin incidencias recurrentes", value: "0" }];
    groups.push({ title: "Incidencias recurrentes", items });
  }
  if (sections.maintenance !== false || sections.toner !== false || sections.purchases !== false) {
    groups.push({
      title: "Operación",
      items: [
        ...(sections.maintenance !== false
          ? [{ label: "Mant. ejecutados", value: String(preview.maintenance.executed) }]
          : []),
        ...(sections.toner !== false
          ? [{ label: "Cambios tóner", value: String(preview.toner.changes) }]
          : []),
        ...(sections.purchases !== false
          ? [
              {
                label: "Compras",
                value: `${preview.purchases.count} (${preview.purchases.total ?? "—"})`,
              },
            ]
          : []),
      ],
    });
  }

  return (
    <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
      {groups.filter((g) => g.items.length > 0).map((g) => (
        <div key={g.title}>
          <p className="mb-2 text-xs font-medium text-muted-foreground">{g.title}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {g.items.map((i) => (
              <div key={`${g.title}-${i.label}`} className="rounded-lg border bg-muted/20 p-3">
                <p className="type-meta break-words">{i.label}</p>
                <p className="text-lg font-bold tabular-nums">{i.value}</p>
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="flex items-center gap-2 rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground">
        <BarChart3 className="h-4 w-4 shrink-0" />
        Datos de la semana pasada · {formatWeek(preview.weekStart, preview.weekEnd)}
      </div>
    </div>
  );
}
export default WeeklySummarySettings;
