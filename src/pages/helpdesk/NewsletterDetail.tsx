import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import DOMPurify from "dompurify";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { newsletterService } from "@/services/newsletterService";
import { EditNewsletterDialog } from "@/components/helpdesk/newsletter/EditNewsletterDialog";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { toast } from "sonner";
import {
  ArrowLeft,
  Send,
  Mail,
  Users,
  Eye,
  BarChart3,
  Star,
  MessageSquare,
  CheckCircle,
  XCircle,
  Clock,
  Loader2,
  ThumbsUp,
  Ticket,
  Pencil,
  FileText,
  TrendingUp,
  Sparkles,
  Calendar,
  X,
  RefreshCcw,
} from "lucide-react";

export default function NewsletterDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [showSendDialog, setShowSendDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showCancelScheduleDialog, setShowCancelScheduleDialog] = useState(false);
  const [showRetryFailedDialog, setShowRetryFailedDialog] = useState(false);

  const {
    data: newsletter,
    isLoading: loadingNewsletter,
    refetch,
  } = useQuery({
    queryKey: ["newsletter", id],
    queryFn: () => newsletterService.fetchNewsletterById(id!),
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
  });

  const { data: recipients, isLoading: loadingRecipients } = useQuery({
    queryKey: ["newsletter-recipients", id],
    queryFn: () => newsletterService.fetchRecipients(id!),
    enabled: !!id,
  });

  const { data: feedback, isLoading: loadingFeedback } = useQuery({
    queryKey: ["newsletter-feedback", id],
    queryFn: () => newsletterService.fetchFeedback(id!),
    enabled: !!id,
  });

  const { data: stats } = useQuery({
    queryKey: ["newsletter-stats", id],
    queryFn: () => newsletterService.getNewsletterStats(id!),
    enabled: !!id,
  });

  const sendMutation = useMutation({
    mutationFn: () => newsletterService.sendNewsletter(id!),
    onSuccess: (data) => {
      toast.success(`Newsletter enviado: ${data.sent} destinatarios`);
      refetch();
      setShowSendDialog(false);
    },
    onError: (error: any) => {
      toast.error(`Error al enviar: ${error.message}`);
    },
  });

  const cancelScheduleMutation = useMutation({
    mutationFn: () => newsletterService.cancelSchedule(id!),
    onSuccess: () => {
      toast.success("Programación cancelada. El newsletter ha vuelto a borrador.");
      refetch();
      setShowCancelScheduleDialog(false);
    },
    onError: (error: any) => {
      toast.error(`Error al cancelar programación: ${error.message}`);
    },
  });

  if (loadingNewsletter) {
    return (
      <div className="container mx-auto p-4 md:p-6 space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-10 w-10 rounded-lg" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-64" />
            <Skeleton className="h-4 w-48" />
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <Skeleton className="h-10 w-10 rounded-lg mx-auto mb-2" />
                <Skeleton className="h-8 w-12 mx-auto mb-1" />
                <Skeleton className="h-3 w-16 mx-auto" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (!newsletter) {
    return (
      <div className="container mx-auto p-4 md:p-6">
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <div className="h-20 w-20 rounded-full bg-muted flex items-center justify-center mb-6">
              <Mail className="h-10 w-10 text-muted-foreground" />
            </div>
            <h3 className="text-xl font-semibold mb-2">Newsletter no encontrado</h3>
            <p className="text-muted-foreground mb-6">
              El newsletter que buscas no existe o fue eliminado
            </p>
            <Button onClick={() => navigate("/helpdesk/newsletters")}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a Newsletters
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const getStatusConfig = (status: string) => {
    const config: Record<string, { className: string; label: string; gradient: string }> = {
      draft: {
        className:
          "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200",
        label: "Borrador",
        gradient: "from-amber-400/20 to-orange-400/10",
      },
      scheduled: {
        className:
          "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200",
        label: "Programado",
        gradient: "from-blue-400/20 to-cyan-400/10",
      },
      sending: {
        className:
          "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border-orange-200",
        label: "Enviando...",
        gradient: "from-orange-400/20 to-red-400/10",
      },
      sent: {
        className:
          "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200",
        label: "Enviado",
        gradient: "from-emerald-400/20 to-green-400/10",
      },
    };
    return (
      config[status] || { className: "", label: status, gradient: "from-primary/20 to-primary/10" }
    );
  };

  const statusConfig = getStatusConfig(newsletter.status);

  // Count failed recipients
  const failedCount = recipients?.filter((r) => r.status === "failed").length || 0;
  const pendingCount = recipients?.filter((r) => r.status === "pending").length || 0;
  const hasRetryableRecipients = failedCount > 0 || pendingCount > 0;
  const openRate = stats?.openRate || 0;

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary/10 via-primary/5 to-background border p-6">
        <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl" />

        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <Button
              variant="outline"
              size="icon"
              onClick={() => navigate("/helpdesk/newsletters")}
              className="bg-background/50 backdrop-blur-sm shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl md:text-2xl font-bold truncate">{newsletter.title}</h1>
                <Badge variant="outline" className={statusConfig.className}>
                  {statusConfig.label}
                </Badge>
              </div>
              <p className="text-muted-foreground mt-1 truncate">{newsletter.subject}</p>
              {newsletter.ticket_categories && (
                <Badge variant="secondary" className="mt-2 gap-1.5">
                  <div
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: newsletter.ticket_categories.color }}
                  />
                  {newsletter.ticket_categories.name}
                </Badge>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* Retry Failed Button - show when there are failed recipients */}
            {failedCount > 0 && (
              <Button
                variant="outline"
                onClick={() => setShowRetryFailedDialog(true)}
                className="bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/30"
              >
                <RefreshCcw className="h-4 w-4 mr-2" />
                Reintentar Fallidos
                <Badge
                  variant="secondary"
                  className="ml-2 bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400"
                >
                  {failedCount}
                </Badge>
              </Button>
            )}

            {(newsletter.status === "draft" || newsletter.status === "scheduled") && (
              <>
                <Button
                  variant="outline"
                  onClick={() => setShowEditDialog(true)}
                  className="bg-background/50"
                >
                  <Pencil className="h-4 w-4 mr-2" />
                  Editar
                </Button>
                {newsletter.status === "scheduled" && (
                  <Button
                    variant="outline"
                    onClick={() => setShowCancelScheduleDialog(true)}
                    className="bg-background/50 text-amber-600 hover:text-amber-700 border-amber-300"
                  >
                    <X className="h-4 w-4 mr-2" />
                    Cancelar
                  </Button>
                )}
                <Button onClick={() => setShowSendDialog(true)} className="shadow-lg">
                  <Send className="h-4 w-4 mr-2" />
                  Enviar Ahora
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Scheduled Banner */}
      {newsletter.status === "scheduled" && newsletter.scheduled_at && (
        <Card className="border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center">
                <Calendar className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <p className="font-medium text-blue-700 dark:text-blue-300">
                  Newsletter programado
                </p>
                <p className="text-sm text-blue-600 dark:text-blue-400">
                  Se enviará automáticamente el{" "}
                  <strong>
                    {format(new Date(newsletter.scheduled_at), "EEEE d 'de' MMMM 'a las' HH:mm", {
                      locale: es,
                    })}
                  </strong>
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowCancelScheduleDialog(true)}
              className="border-blue-300 text-blue-700 hover:bg-blue-100 dark:border-blue-700 dark:text-blue-400 dark:hover:bg-blue-900/40"
            >
              <X className="h-4 w-4 mr-1" />
              Cancelar
            </Button>
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3 md:gap-4">
        <Card className="group hover:shadow-md transition-shadow">
          <CardContent className="p-4 text-center">
            <div className="h-10 w-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <Users className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <p className="text-2xl font-bold">{stats?.totalSent || 0}</p>
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Enviados</p>
          </CardContent>
        </Card>

        <Card className="group hover:shadow-md transition-shadow">
          <CardContent className="p-4 text-center">
            <div className="h-10 w-10 rounded-lg bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <Eye className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="text-2xl font-bold">{stats?.totalOpened || 0}</p>
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Aperturas</p>
          </CardContent>
        </Card>

        <Card className="group hover:shadow-md transition-shadow">
          <CardContent className="p-4 text-center">
            <div className="h-10 w-10 rounded-lg bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <TrendingUp className="h-5 w-5 text-violet-600 dark:text-violet-400" />
            </div>
            <p className="text-2xl font-bold">{openRate.toFixed(1)}%</p>
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Tasa</p>
          </CardContent>
        </Card>

        <Card className="group hover:shadow-md transition-shadow">
          <CardContent className="p-4 text-center">
            <div className="h-10 w-10 rounded-lg bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <MessageSquare className="h-5 w-5 text-orange-600 dark:text-orange-400" />
            </div>
            <p className="text-2xl font-bold">{stats?.feedbackCount || 0}</p>
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Feedback</p>
          </CardContent>
        </Card>

        <Card className="group hover:shadow-md transition-shadow">
          <CardContent className="p-4 text-center">
            <div className="h-10 w-10 rounded-lg bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <Ticket className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <p className="text-2xl font-bold">{stats?.ticketsAvoided || 0}</p>
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Evitados</p>
          </CardContent>
        </Card>

        <Card className="group hover:shadow-md transition-shadow">
          <CardContent className="p-4 text-center">
            <div className="h-10 w-10 rounded-lg bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
              <Star className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="text-2xl font-bold">{stats?.avgRating?.toFixed(1) || "-"}</p>
            <p className="text-xs text-muted-foreground uppercase tracking-wide">Rating</p>
          </CardContent>
        </Card>
      </div>

      {/* Open Rate Progress */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">Tasa de Apertura</span>
            <span className="text-sm font-bold text-primary">{openRate.toFixed(1)}%</span>
          </div>
          <Progress value={openRate} className="h-2" />
          <p className="text-xs text-muted-foreground mt-2">
            {stats?.totalOpened || 0} de {stats?.totalSent || 0} destinatarios abrieron el
            newsletter
          </p>
        </CardContent>
      </Card>

      <Tabs defaultValue="content" className="space-y-4">
        <TabsList className="bg-muted/50 p-1">
          <TabsTrigger value="content" className="gap-2 data-[state=active]:shadow-sm">
            <FileText className="h-4 w-4" />
            Contenido
          </TabsTrigger>
          <TabsTrigger value="recipients" className="gap-2 data-[state=active]:shadow-sm">
            <Users className="h-4 w-4" />
            Destinatarios
            <Badge variant="secondary" className="ml-1 h-5 px-1.5">
              {recipients?.length || 0}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="feedback" className="gap-2 data-[state=active]:shadow-sm">
            <MessageSquare className="h-4 w-4" />
            Feedback
            <Badge variant="secondary" className="ml-1 h-5 px-1.5">
              {feedback?.length || 0}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="content">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base font-medium">
                    Vista Previa del Contenido
                  </CardTitle>
                  <CardDescription>
                    {newsletter.sent_at
                      ? `Enviado el ${format(new Date(newsletter.sent_at), "d 'de' MMMM yyyy 'a las' HH:mm", { locale: es })}`
                      : `Creado el ${format(new Date(newsletter.created_at), "d 'de' MMMM yyyy", { locale: es })}`}
                  </CardDescription>
                </div>
                <Sparkles className="h-5 w-5 text-primary/40" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="border rounded-xl overflow-hidden shadow-sm">
                <div className="bg-gradient-to-r from-primary to-primary/80 text-primary-foreground p-6">
                  <h2 className="text-xl font-bold">{newsletter.title}</h2>
                </div>
                <div className="p-6 bg-background">
                  <div
                    className="prose prose-sm max-w-none dark:prose-invert [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mb-3 [&_h3]:text-lg [&_h3]:font-medium [&_h3]:mb-2 [&_p]:mb-4 [&_p:last-child]:mb-0 [&_img]:rounded-lg [&_img]:max-w-full"
                    dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(newsletter.content) }}
                  />
                </div>
                <div className="bg-muted/30 p-4 text-center border-t">
                  <p className="text-sm text-muted-foreground mb-2">
                    ¿Te fue útil esta información?
                  </p>
                  <Button variant="outline" size="sm">
                    Danos tu opinión
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="recipients">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-medium">Lista de Destinatarios</CardTitle>
              <CardDescription>Estado de envío y engagement de cada destinatario</CardDescription>
            </CardHeader>
            <CardContent>
              {loadingRecipients ? (
                <div className="space-y-2">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Skeleton key={i} className="h-14" />
                  ))}
                </div>
              ) : recipients && recipients.length > 0 ? (
                <ScrollArea className="h-[400px]">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Nombre</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Estado</TableHead>
                          <TableHead className="hidden sm:table-cell text-center">
                            Aperturas
                          </TableHead>
                          <TableHead className="hidden md:table-cell">Primera Apertura</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {recipients?.map((recipient) => (
                          <TableRow key={recipient.id} className="group">
                            <TableCell className="font-medium max-w-[120px] truncate sm:max-w-none">
                              {recipient.full_name || "-"}
                            </TableCell>
                            <TableCell className="text-muted-foreground max-w-[160px] truncate sm:max-w-none">
                              {recipient.email}
                            </TableCell>
                            <TableCell>
                              {recipient.status === "sent" && (
                                <Badge
                                  variant="outline"
                                  className="gap-1 bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400"
                                >
                                  <CheckCircle className="h-3 w-3" />
                                  Enviado
                                </Badge>
                              )}
                              {recipient.status === "pending" && (
                                <Badge
                                  variant="outline"
                                  className="gap-1 bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400"
                                >
                                  <Clock className="h-3 w-3" />
                                  Pendiente
                                </Badge>
                              )}
                              {recipient.status === "failed" && (
                                <Badge
                                  variant="outline"
                                  className="gap-1 bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-400"
                                >
                                  <XCircle className="h-3 w-3" />
                                  Fallido
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="hidden sm:table-cell text-center">
                              {recipient.open_count > 0 ? (
                                <Badge variant="secondary" className="font-bold">
                                  {recipient.open_count}
                                </Badge>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </TableCell>
                            <TableCell className="hidden md:table-cell text-muted-foreground">
                              {recipient.opened_at
                                ? format(new Date(recipient.opened_at), "d MMM HH:mm", {
                                    locale: es,
                                  })
                                : "-"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </ScrollArea>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  <Users className="h-10 w-10 mx-auto mb-2 opacity-50" />
                  <p>No hay destinatarios configurados</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="feedback">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-medium">Feedback de Usuarios</CardTitle>
              <CardDescription>Respuestas y calificaciones recibidas</CardDescription>
            </CardHeader>
            <CardContent>
              {loadingFeedback ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-24" />
                  ))}
                </div>
              ) : feedback && feedback.length > 0 ? (
                <ScrollArea className="h-[400px]">
                  <div className="space-y-3 pr-4">
                    {feedback.map((f) => (
                      <div
                        key={f.id}
                        className="border rounded-xl p-4 hover:shadow-sm transition-shadow"
                      >
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            {f.rating && (
                              <div className="flex gap-0.5">
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <Star
                                    key={star}
                                    className={`h-4 w-4 ${star <= f.rating! ? "fill-amber-400 text-amber-400" : "text-muted"}`}
                                  />
                                ))}
                              </div>
                            )}
                            {f.ticket_avoided && (
                              <Badge
                                variant="secondary"
                                className="gap-1 bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400"
                              >
                                <Ticket className="h-3 w-3" />
                                Ticket evitado
                              </Badge>
                            )}
                            {f.was_helpful && (
                              <Badge
                                variant="outline"
                                className="gap-1 bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20"
                              >
                                <ThumbsUp className="h-3 w-3" />
                                Útil
                              </Badge>
                            )}
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {format(new Date(f.created_at), "d MMM yyyy HH:mm", { locale: es })}
                          </span>
                        </div>
                        {f.feedback && (
                          <p className="text-sm text-muted-foreground italic bg-muted/30 rounded-lg p-3">
                            "{f.feedback}"
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  <MessageSquare className="h-10 w-10 mx-auto mb-2 opacity-50" />
                  <p>Aún no hay feedback para este newsletter</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Send Confirmation Dialog */}
      <AlertDialog open={showSendDialog} onOpenChange={setShowSendDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="mx-auto mb-4 h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
              <Send className="h-8 w-8 text-primary" />
            </div>
            <AlertDialogTitle className="text-center text-xl">
              ¿Enviar newsletter ahora?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center">
              El newsletter será enviado a <strong>{recipients?.length || 0} destinatarios</strong>.
              Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center gap-2">
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => sendMutation.mutate()}
              disabled={sendMutation.isPending}
            >
              {sendMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Enviando...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  Enviar
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Cancel Schedule Dialog */}
      <AlertDialog open={showCancelScheduleDialog} onOpenChange={setShowCancelScheduleDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="mx-auto mb-4 h-16 w-16 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
              <Calendar className="h-8 w-8 text-amber-600 dark:text-amber-400" />
            </div>
            <AlertDialogTitle className="text-center text-xl">
              ¿Cancelar programación?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center">
              El newsletter dejará de estar programado y volverá al estado de borrador. Podrás
              editarlo o reprogramarlo después.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center gap-2">
            <AlertDialogCancel>Mantener programación</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => cancelScheduleMutation.mutate()}
              disabled={cancelScheduleMutation.isPending}
              className="bg-amber-600 hover:bg-amber-700"
            >
              {cancelScheduleMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Cancelando...
                </>
              ) : (
                <>
                  <X className="h-4 w-4 mr-2" />
                  Cancelar programación
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Retry Failed Dialog */}
      <AlertDialog open={showRetryFailedDialog} onOpenChange={setShowRetryFailedDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="mx-auto mb-4 h-16 w-16 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
              <RefreshCcw className="h-8 w-8 text-red-600 dark:text-red-400" />
            </div>
            <AlertDialogTitle className="text-center text-xl">
              ¿Reintentar envíos fallidos?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center space-y-2">
              <p>
                Se reintentará el envío a{" "}
                <strong>
                  {failedCount} destinatario{failedCount !== 1 ? "s" : ""}
                </strong>{" "}
                que falló anteriormente.
              </p>
              {pendingCount > 0 && (
                <p className="text-amber-600 dark:text-amber-400">
                  También se enviarán {pendingCount} destinatario{pendingCount !== 1 ? "s" : ""}{" "}
                  pendiente{pendingCount !== 1 ? "s" : ""}.
                </p>
              )}
              <p className="text-sm text-muted-foreground mt-2">
                El sistema usará un delay de 550ms entre cada envío para evitar límites de tasa.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center gap-2">
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                sendMutation.mutate();
                setShowRetryFailedDialog(false);
              }}
              disabled={sendMutation.isPending}
              className="bg-red-600 hover:bg-red-700"
            >
              {sendMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Reintentando...
                </>
              ) : (
                <>
                  <RefreshCcw className="h-4 w-4 mr-2" />
                  Reintentar {failedCount} fallido{failedCount !== 1 ? "s" : ""}
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit Dialog */}
      {newsletter && recipients && (
        <EditNewsletterDialog
          open={showEditDialog}
          onOpenChange={setShowEditDialog}
          newsletter={newsletter}
          currentRecipients={recipients}
          onUpdated={() => {
            refetch();
          }}
        />
      )}
    </div>
  );
}
