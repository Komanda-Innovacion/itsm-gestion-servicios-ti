import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import DOMPurify from "dompurify";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { newsletterService, Newsletter, NewsletterRecipient } from "@/services/newsletterService";
import { helpdeskClientService } from "@/services/helpdeskClientService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { toast } from "sonner";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  Users,
  Mail,
  Eye,
  FileText,
  Loader2,
  Save,
  Search,
  Tag,
  Type,
  CheckCircle,
  Calendar,
  Clock,
} from "lucide-react";

interface EditNewsletterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  newsletter: Newsletter;
  currentRecipients: NewsletterRecipient[];
  onUpdated: () => void;
}

export function EditNewsletterDialog({
  open,
  onOpenChange,
  newsletter,
  currentRecipients,
  onUpdated,
}: EditNewsletterDialogProps) {
  const [activeTab, setActiveTab] = useState("content");
  const [formData, setFormData] = useState({
    title: "",
    subject: "",
    content: "",
    category_id: "",
  });
  const [selectedClients, setSelectedClients] = useState<string[]>([]);
  const [selectAll, setSelectAll] = useState(false);
  const [clientSearch, setClientSearch] = useState("");

  // Scheduling state
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("09:00");

  const { data: clients, isLoading: loadingClients } = useQuery({
    queryKey: ["helpdesk-clients"],
    queryFn: helpdeskClientService.fetchClients,
  });

  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: ticketCategoryService.fetchCategories,
  });

  // Initialize form data when newsletter changes
  useEffect(() => {
    if (newsletter) {
      setFormData({
        title: newsletter.title || "",
        subject: newsletter.subject || "",
        content: newsletter.content || "",
        category_id: newsletter.category_id || "",
      });

      // Set selected clients based on current recipients
      const clientIds = currentRecipients
        .filter((r) => r.client_id)
        .map((r) => r.client_id as string);
      setSelectedClients(clientIds);

      // Initialize scheduling state
      if (newsletter.status === "scheduled" && newsletter.scheduled_at) {
        setIsScheduled(true);
        const scheduledDate = new Date(newsletter.scheduled_at);
        setScheduleDate(format(scheduledDate, "yyyy-MM-dd"));
        setScheduleTime(format(scheduledDate, "HH:mm"));
      } else {
        setIsScheduled(false);
        setScheduleDate("");
        setScheduleTime("09:00");
      }
    }
  }, [newsletter, currentRecipients]);

  const updateMutation = useMutation({
    mutationFn: async () => {
      // Update newsletter content
      await newsletterService.updateNewsletter(newsletter.id, {
        title: formData.title,
        subject: formData.subject,
        content: formData.content,
        category_id: formData.category_id || null,
      });

      // Update recipients - remove old ones and add new ones
      await newsletterService.removeRecipients(newsletter.id);

      const recipientsToAdd =
        clients
          ?.filter((c) => selectedClients.includes(c.id))
          .map((c) => ({
            email: c.email,
            full_name: c.full_name,
            client_id: c.id,
          })) || [];

      if (recipientsToAdd.length > 0) {
        await newsletterService.addRecipients(newsletter.id, recipientsToAdd);
      }

      // Handle scheduling
      if (isScheduled && scheduleDate && scheduleTime) {
        const scheduledAt = new Date(`${scheduleDate}T${scheduleTime}`);
        await newsletterService.scheduleNewsletter(newsletter.id, scheduledAt);
      } else if (newsletter.status === "scheduled" && !isScheduled) {
        // Cancel the schedule
        await newsletterService.cancelSchedule(newsletter.id);
      }
    },
    onSuccess: () => {
      const message = isScheduled
        ? `Newsletter programado para ${format(new Date(`${scheduleDate}T${scheduleTime}`), "d 'de' MMMM 'a las' HH:mm", { locale: es })}`
        : "Newsletter actualizado exitosamente";
      toast.success(message);
      onUpdated();
      onOpenChange(false);
    },
    onError: (error: any) => {
      toast.error(`Error al actualizar: ${error.message}`);
    },
  });

  const toggleClient = (clientId: string) => {
    setSelectedClients((prev) =>
      prev.includes(clientId) ? prev.filter((id) => id !== clientId) : [...prev, clientId],
    );
  };

  const handleSelectAll = () => {
    if (selectAll) {
      setSelectedClients([]);
    } else {
      setSelectedClients(filteredClients?.map((c) => c.id) || []);
    }
    setSelectAll(!selectAll);
  };

  useEffect(() => {
    if (clients) {
      setSelectAll(selectedClients.length === clients.length);
    }
  }, [selectedClients, clients]);

  const filteredClients = clients?.filter(
    (client) =>
      client.full_name.toLowerCase().includes(clientSearch.toLowerCase()) ||
      client.email.toLowerCase().includes(clientSearch.toLowerCase()),
  );

  // Get minimum date (today)
  const today = new Date();
  const minDate = format(today, "yyyy-MM-dd");

  // Validation: if scheduled, require date and time
  const isScheduleValid =
    !isScheduled ||
    (scheduleDate && scheduleTime && new Date(`${scheduleDate}T${scheduleTime}`) > new Date());
  const canSave =
    formData.title &&
    formData.subject &&
    formData.content &&
    selectedClients.length > 0 &&
    isScheduleValid;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col p-0">
        <DialogHeader className="px-6 py-4 border-b bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <Mail className="h-5 w-5 text-primary" />
            </div>
            <div>
              <DialogTitle>Editar Newsletter</DialogTitle>
              <DialogDescription>
                Modifica el contenido y destinatarios del newsletter
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="flex-1 overflow-hidden flex flex-col"
        >
          <div className="px-6 pt-4">
            <TabsList className="grid grid-cols-2 sm:grid-cols-4 w-full bg-muted/50 text-xs sm:text-sm">
              <TabsTrigger value="content" className="gap-2 data-[state=active]:shadow-sm">
                <FileText className="h-4 w-4" />
                Contenido
              </TabsTrigger>
              <TabsTrigger value="recipients" className="gap-2 data-[state=active]:shadow-sm">
                <Users className="h-4 w-4" />
                Destinatarios
                {selectedClients.length > 0 && (
                  <Badge variant="secondary" className="ml-1 h-5 px-1.5">
                    {selectedClients.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="schedule" className="gap-2 data-[state=active]:shadow-sm">
                <Calendar className="h-4 w-4" />
                Programar
                {isScheduled && (
                  <Badge
                    variant="secondary"
                    className="ml-1 h-5 px-1.5 bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                  >
                    <Clock className="h-3 w-3" />
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="preview" className="gap-2 data-[state=active]:shadow-sm">
                <Eye className="h-4 w-4" />
                Vista Previa
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="content" className="flex-1 overflow-auto px-6 py-4">
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="title" className="flex items-center gap-2">
                    <Type className="h-4 w-4 text-muted-foreground" />
                    Título interno
                  </Label>
                  <Input
                    id="title"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="Nombre para identificar el newsletter"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="subject" className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    Asunto del correo
                  </Label>
                  <Input
                    id="subject"
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    placeholder="Lo que verán los destinatarios"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="category" className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-muted-foreground" />
                  Categoría relacionada (opcional)
                </Label>
                <Select
                  value={formData.category_id || "none"}
                  onValueChange={(value) =>
                    setFormData({ ...formData, category_id: value === "none" ? "" : value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona una categoría para medir impacto en tickets" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin categoría</SelectItem>
                    {categories?.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        <div className="flex items-center gap-2">
                          <div
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          {cat.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Contenido del Newsletter</Label>
                <RichTextEditor
                  content={formData.content}
                  onChange={(html) => setFormData({ ...formData, content: html })}
                  placeholder="Escribe el contenido de tu newsletter..."
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="recipients" className="flex-1 overflow-hidden px-6 py-4">
            <div className="flex flex-col h-[400px] gap-4">
              <div className="flex items-center justify-between gap-4">
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar clientes..."
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="select-all"
                      checked={selectAll}
                      onCheckedChange={handleSelectAll}
                    />
                    <Label htmlFor="select-all" className="text-sm cursor-pointer">
                      Todos
                    </Label>
                  </div>
                  <Badge variant="outline" className="gap-1">
                    <CheckCircle className="h-3 w-3" />
                    {selectedClients.length} de {clients?.length || 0}
                  </Badge>
                </div>
              </div>

              <ScrollArea className="flex-1 min-h-0 border rounded-xl">
                {loadingClients ? (
                  <div className="flex items-center justify-center p-8">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  </div>
                ) : filteredClients && filteredClients.length > 0 ? (
                  <div className="p-3 space-y-2">
                    {filteredClients?.map((client) => (
                      <div
                        key={client.id}
                        className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-[border-color,background-color,box-shadow] ${
                          selectedClients.includes(client.id)
                            ? "bg-primary/5 border-primary shadow-sm"
                            : "hover:bg-muted/50 border-transparent hover:border-border"
                        }`}
                        onClick={() => toggleClient(client.id)}
                      >
                        <Checkbox
                          checked={selectedClients.includes(client.id)}
                          onCheckedChange={() => toggleClient(client.id)}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{client.full_name}</p>
                          <p className="text-sm text-muted-foreground truncate">{client.email}</p>
                        </div>
                        {client.business_units?.name && (
                          <Badge variant="secondary" className="shrink-0">
                            {client.business_units.name}
                          </Badge>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center p-8 text-muted-foreground">
                    <Users className="h-10 w-10 mb-2 opacity-50" />
                    <p>No se encontraron clientes</p>
                  </div>
                )}
              </ScrollArea>
            </div>
          </TabsContent>

          <TabsContent value="schedule" className="flex-1 overflow-auto px-6 py-4">
            <Card className="border-dashed">
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                      <Calendar className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div>
                      <h3 className="font-semibold">Programar envío</h3>
                      <p className="text-sm text-muted-foreground">
                        Envía el newsletter automáticamente en una fecha y hora específica
                      </p>
                    </div>
                  </div>
                  <Switch checked={isScheduled} onCheckedChange={setIsScheduled} />
                </div>

                {isScheduled && (
                  <div className="space-y-4 pt-4 border-t">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="schedule-date" className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-muted-foreground" />
                          Fecha de envío
                        </Label>
                        <Input
                          id="schedule-date"
                          type="date"
                          value={scheduleDate}
                          onChange={(e) => setScheduleDate(e.target.value)}
                          min={minDate}
                          className="w-full"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="schedule-time" className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-muted-foreground" />
                          Hora de envío
                        </Label>
                        <Input
                          id="schedule-time"
                          type="time"
                          value={scheduleTime}
                          onChange={(e) => setScheduleTime(e.target.value)}
                          className="w-full"
                        />
                      </div>
                    </div>

                    {scheduleDate && scheduleTime && (
                      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                        <p className="text-sm text-blue-700 dark:text-blue-400">
                          <Clock className="h-4 w-4 inline mr-2" />
                          El newsletter se enviará automáticamente el{" "}
                          <strong>
                            {format(
                              new Date(`${scheduleDate}T${scheduleTime}`),
                              "EEEE d 'de' MMMM 'a las' HH:mm",
                              { locale: es },
                            )}
                          </strong>
                        </p>
                      </div>
                    )}

                    {!isScheduleValid && (
                      <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4">
                        <p className="text-sm text-amber-700 dark:text-amber-400">
                          ⚠️ La fecha y hora de envío debe ser en el futuro
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {!isScheduled && (
                  <div className="text-center py-8 text-muted-foreground">
                    <Clock className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p>Activa la programación para enviar el newsletter automáticamente</p>
                    <p className="text-sm mt-1">
                      Si no programas, el newsletter se guardará como borrador
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="preview" className="flex-1 overflow-auto px-6 py-4">
            <Card className="overflow-hidden">
              <CardContent className="p-0">
                <div className="bg-gradient-to-r from-primary to-primary/80 text-primary-foreground p-6">
                  <h2 className="text-xl font-bold">{formData.title || "Título del Newsletter"}</h2>
                </div>
                <div className="p-6">
                  {formData.content ? (
                    <div
                      className="prose prose-sm max-w-none dark:prose-invert [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mb-3 [&_h3]:text-lg [&_h3]:font-medium [&_h3]:mb-2 [&_p]:mb-4 [&_p:last-child]:mb-0 [&_img]:rounded-lg"
                      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(formData.content) }}
                    />
                  ) : (
                    <p className="text-muted-foreground italic">El contenido aparecerá aquí...</p>
                  )}
                </div>
                <div className="bg-muted/30 p-4 text-center border-t">
                  <p className="text-sm text-muted-foreground mb-2">
                    ¿Te fue útil esta información?
                  </p>
                  <Button variant="outline" size="sm">
                    Danos tu opinión
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <DialogFooter className="px-6 py-4 border-t bg-muted/30">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => updateMutation.mutate()}
            disabled={!canSave || updateMutation.isPending}
            className="shadow-sm"
          >
            {updateMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                {isScheduled ? (
                  <>
                    <Calendar className="h-4 w-4 mr-2" />
                    Programar Envío
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4 mr-2" />
                    Guardar Cambios
                  </>
                )}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
