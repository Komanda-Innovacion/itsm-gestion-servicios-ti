import { useState } from "react";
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
import { newsletterService } from "@/services/newsletterService";
import { helpdeskClientService } from "@/services/helpdeskClientService";
import { useDebounceSubmit } from "@/hooks/useDebounceSubmit";
import { TicketCategory } from "@/types/helpdesk";
import { toast } from "sonner";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { cn } from "@/lib/utils";
import {
  TICKET_BUTTON_OUTLINE,
  TICKET_BUTTON_PRIMARY,
  TICKET_INPUT,
  TICKET_LABEL,
  TICKET_MODAL_CONTENT,
  TICKET_MODAL_DESCRIPTION,
  TICKET_MODAL_FOOTER,
  TICKET_MODAL_HEADER,
  TICKET_MODAL_TITLE,
  TICKET_SELECT_CONTENT,
  TICKET_SELECT_ITEM,
  TICKET_SELECT_TRIGGER,
} from "@/components/helpdesk/ticketModalStyles";
import {
  Users,
  Mail,
  Eye,
  FileText,
  Loader2,
  Search,
  Tag,
  Type,
  CheckCircle,
  Calendar,
  Clock,
} from "lucide-react";

interface CreateNewsletterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: TicketCategory[];
  onCreated: () => void;
}

const MODAL_TAB_TRIGGER =
  "gap-2 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium text-slate-400 transition-colors focus-visible:ring-indigo-500/30 focus-visible:ring-offset-0 data-[state=active]:bg-white/[0.08] data-[state=active]:text-slate-50 data-[state=active]:shadow-none";

const CHECKBOX_INDIGO =
  "border-white/20 focus-visible:ring-indigo-500/30 focus-visible:ring-offset-0 data-[state=checked]:border-indigo-500 data-[state=checked]:bg-indigo-600 data-[state=checked]:text-white";

const SWITCH_INDIGO = "data-[state=checked]:bg-indigo-600 focus-visible:ring-indigo-500/30";

export function CreateNewsletterDialog({
  open,
  onOpenChange,
  categories,
  onCreated,
}: CreateNewsletterDialogProps) {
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

  const { isSubmitting, submit: debouncedSubmit } = useDebounceSubmit({ delay: 1500 });

  const createMutation = useMutation({
    mutationFn: async () => {
      // Create newsletter
      const newsletter = await newsletterService.createNewsletter({
        title: formData.title,
        subject: formData.subject,
        content: formData.content,
        category_id: formData.category_id || undefined,
      });

      // Add recipients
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

      // If scheduled, update the status
      if (isScheduled && scheduleDate && scheduleTime) {
        const scheduledAt = new Date(`${scheduleDate}T${scheduleTime}`);
        await newsletterService.scheduleNewsletter(newsletter.id, scheduledAt);
      }

      return newsletter;
    },
    onSuccess: () => {
      const message = isScheduled
        ? `Newsletter programado para ${format(new Date(`${scheduleDate}T${scheduleTime}`), "d 'de' MMMM 'a las' HH:mm", { locale: es })}`
        : "Newsletter creado exitosamente";
      toast.success(message);
      onCreated();
      handleClose();
    },
    onError: (error: any) => {
      toast.error(`Error al crear newsletter: ${error.message}`);
    },
  });

  const handleClose = () => {
    setFormData({ title: "", subject: "", content: "", category_id: "" });
    setSelectedClients([]);
    setSelectAll(false);
    setActiveTab("content");
    setClientSearch("");
    setIsScheduled(false);
    setScheduleDate("");
    setScheduleTime("09:00");
    onOpenChange(false);
  };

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
  const canCreate =
    formData.title &&
    formData.subject &&
    formData.content &&
    selectedClients.length > 0 &&
    isScheduleValid;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(TICKET_MODAL_CONTENT, "max-w-4xl")}>
        <DialogHeader className={TICKET_MODAL_HEADER}>
          <DialogTitle className={TICKET_MODAL_TITLE}>Crear Newsletter</DialogTitle>
          <DialogDescription className={TICKET_MODAL_DESCRIPTION}>
            Crea una comunicación masiva para tus clientes del helpdesk
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="flex-1 overflow-hidden flex flex-col"
        >
          <div className="px-6 pt-4">
            <TabsList className="grid h-auto grid-cols-2 gap-1 rounded-xl border border-white/[0.06] bg-white/[0.03] p-1 text-slate-400 sm:grid-cols-4">
              <TabsTrigger value="content" className={MODAL_TAB_TRIGGER}>
                <FileText className="h-4 w-4" />
                Contenido
              </TabsTrigger>
              <TabsTrigger value="recipients" className={MODAL_TAB_TRIGGER}>
                <Users className="h-4 w-4" />
                Destinatarios
                {selectedClients.length > 0 && (
                  <Badge
                    variant="outline"
                    className="ml-1 h-5 border-white/10 bg-white/[0.06] px-1.5 text-[10px] text-slate-300"
                  >
                    {selectedClients.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="schedule" className={MODAL_TAB_TRIGGER}>
                <Calendar className="h-4 w-4" />
                Programar
                {isScheduled && (
                  <Badge
                    variant="outline"
                    className="ml-1 h-5 border-indigo-500/30 bg-indigo-500/15 px-1.5 text-indigo-300"
                  >
                    <Clock className="h-3 w-3" />
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="preview" className={MODAL_TAB_TRIGGER}>
                <Eye className="h-4 w-4" />
                Vista Previa
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="content" className="flex-1 overflow-auto px-6 py-4">
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="title" className={cn(TICKET_LABEL, "flex items-center gap-2")}>
                    <Type className="h-4 w-4 text-slate-500" />
                    Título interno
                  </Label>
                  <Input
                    id="title"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="Nombre para identificar el newsletter"
                    className={TICKET_INPUT}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="subject" className={cn(TICKET_LABEL, "flex items-center gap-2")}>
                    <Mail className="h-4 w-4 text-slate-500" />
                    Asunto del correo
                  </Label>
                  <Input
                    id="subject"
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    placeholder="Lo que verán los destinatarios"
                    className={TICKET_INPUT}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="category" className={cn(TICKET_LABEL, "flex items-center gap-2")}>
                  <Tag className="h-4 w-4 text-slate-500" />
                  Categoría relacionada (opcional)
                </Label>
                <Select
                  value={formData.category_id || "none"}
                  onValueChange={(value) =>
                    setFormData({ ...formData, category_id: value === "none" ? "" : value })
                  }
                >
                  <SelectTrigger id="category" className={TICKET_SELECT_TRIGGER}>
                    <SelectValue placeholder="Selecciona una categoría para medir impacto en tickets" />
                  </SelectTrigger>
                  <SelectContent className={TICKET_SELECT_CONTENT}>
                    <SelectItem value="none" className={TICKET_SELECT_ITEM}>
                      Sin categoría
                    </SelectItem>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id} className={TICKET_SELECT_ITEM}>
                        <span className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: cat.color || "#64748b" }}
                          />
                          {cat.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className={TICKET_LABEL}>Contenido del Newsletter</Label>
                <RichTextEditor
                  content={formData.content}
                  onChange={(html) => setFormData({ ...formData, content: html })}
                  placeholder="Escribe el contenido de tu newsletter..."
                  appearance="komanda"
                  className="rte-komanda rounded-xl border-white/[0.08] bg-[#0B0E14] text-slate-100"
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="recipients" className="flex-1 overflow-hidden px-6 py-4">
            <div className="flex flex-col h-[400px] gap-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full min-w-0 sm:max-w-sm sm:flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <Input
                    placeholder="Buscar clientes..."
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    className={cn(TICKET_INPUT, "pl-9")}
                  />
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="select-all"
                      checked={selectAll}
                      onCheckedChange={handleSelectAll}
                      className={CHECKBOX_INDIGO}
                    />
                    <Label
                      htmlFor="select-all"
                      className="cursor-pointer text-xs font-medium text-slate-300"
                    >
                      Todos
                    </Label>
                  </div>
                  <Badge
                    variant="outline"
                    className="gap-1 border-white/10 bg-white/[0.04] text-[11px] text-slate-300"
                  >
                    <CheckCircle className="h-3 w-3 text-indigo-400" />
                    {selectedClients.length} de {clients?.length || 0}
                  </Badge>
                </div>
              </div>

              <ScrollArea className="flex-1 min-h-0 rounded-xl border border-white/[0.08]">
                {loadingClients ? (
                  <div className="flex items-center justify-center p-8">
                    <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
                  </div>
                ) : filteredClients && filteredClients.length > 0 ? (
                  <div className="p-3 space-y-2">
                    {filteredClients.map((client) => (
                      <div
                        key={client.id}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors",
                          selectedClients.includes(client.id)
                            ? "border-indigo-500/40 bg-indigo-500/10"
                            : "border-transparent hover:border-white/[0.08] hover:bg-white/[0.04]",
                        )}
                        onClick={() => toggleClient(client.id)}
                      >
                        <Checkbox
                          checked={selectedClients.includes(client.id)}
                          onCheckedChange={() => toggleClient(client.id)}
                          className={CHECKBOX_INDIGO}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="truncate text-sm font-medium text-slate-100">
                            {client.full_name}
                          </p>
                          <p className="truncate text-xs text-slate-400">{client.email}</p>
                        </div>
                        {client.business_units?.name && (
                          <Badge
                            variant="outline"
                            className="shrink-0 border-white/10 bg-white/[0.04] text-[11px] text-slate-300"
                          >
                            {client.business_units.name}
                          </Badge>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center p-8 text-slate-400">
                    <Users className="mb-2 h-10 w-10 text-slate-500" />
                    <p className="text-xs">No se encontraron clientes</p>
                  </div>
                )}
              </ScrollArea>
            </div>
          </TabsContent>

          <TabsContent value="schedule" className="flex-1 overflow-auto px-6 py-4">
            <Card className="rounded-2xl border border-dashed border-white/[0.08] bg-white/[0.02] text-slate-100 shadow-none">
              <CardContent className="p-6">
                <div className="mb-6 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Calendar className="h-5 w-5 shrink-0 text-indigo-400" />
                    <div>
                      <h3 className="text-sm font-semibold tracking-tight text-slate-100">
                        Programar envío
                      </h3>
                      <p className="mt-1 text-xs text-slate-400">
                        Envía el newsletter automáticamente en una fecha y hora específica
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={isScheduled}
                    onCheckedChange={setIsScheduled}
                    className={SWITCH_INDIGO}
                  />
                </div>

                {isScheduled && (
                  <div className="space-y-4 border-t border-white/[0.06] pt-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label
                          htmlFor="schedule-date"
                          className={cn(TICKET_LABEL, "flex items-center gap-2")}
                        >
                          <Calendar className="h-4 w-4 text-slate-500" />
                          Fecha de envío
                        </Label>
                        <Input
                          id="schedule-date"
                          type="date"
                          value={scheduleDate}
                          onChange={(e) => setScheduleDate(e.target.value)}
                          min={minDate}
                          className={cn(TICKET_INPUT, "w-full")}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label
                          htmlFor="schedule-time"
                          className={cn(TICKET_LABEL, "flex items-center gap-2")}
                        >
                          <Clock className="h-4 w-4 text-slate-500" />
                          Hora de envío
                        </Label>
                        <Input
                          id="schedule-time"
                          type="time"
                          value={scheduleTime}
                          onChange={(e) => setScheduleTime(e.target.value)}
                          className={cn(TICKET_INPUT, "w-full")}
                        />
                      </div>
                    </div>

                    {scheduleDate && scheduleTime && (
                      <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/10 p-4">
                        <p className="text-xs text-indigo-200">
                          <Clock className="mr-2 inline h-4 w-4" />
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
                      <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4">
                        <p className="text-xs text-amber-300">
                          ⚠️ La fecha y hora de envío debe ser en el futuro
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {!isScheduled && (
                  <div className="py-8 text-center text-slate-400">
                    <Clock className="mx-auto mb-3 h-12 w-12 text-slate-500/50" />
                    <p className="text-xs">
                      Activa la programación para enviar el newsletter automáticamente
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Si no programas, el newsletter se guardará como borrador
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="preview" className="flex-1 overflow-auto px-6 py-4">
            <Card className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#0B0E14] text-slate-100 shadow-none">
              <CardContent className="p-0">
                <div className="border-b border-white/[0.06] bg-white/[0.04] p-6">
                  <h2 className="text-base font-semibold tracking-tight text-slate-100">
                    {formData.title || "Título del newsletter"}
                  </h2>
                </div>
                <div className="p-6">
                  {formData.content ? (
                    <div
                      className="prose prose-sm prose-invert max-w-none text-slate-300 [&_h1]:mb-4 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-medium [&_img]:rounded-lg [&_p:last-child]:mb-0 [&_p]:mb-4"
                      dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(formData.content) }}
                    />
                  ) : (
                    <p className="text-xs italic text-slate-500">El contenido aparecerá aquí...</p>
                  )}
                </div>
                <div className="border-t border-white/[0.06] bg-white/[0.02] p-4 text-center">
                  <p className="mb-2 text-xs text-slate-400">¿Te fue útil esta información?</p>
                  <Button variant="outline" size="sm" className={TICKET_BUTTON_OUTLINE}>
                    Danos tu opinión
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <DialogFooter className={TICKET_MODAL_FOOTER}>
          <Button variant="outline" onClick={handleClose} className={TICKET_BUTTON_OUTLINE}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              debouncedSubmit(async () => {
                await createMutation.mutateAsync();
              });
            }}
            disabled={!canCreate || isSubmitting}
            className={TICKET_BUTTON_PRIMARY}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {isScheduled ? "Programando..." : "Creando..."}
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
                    <FileText className="h-4 w-4 mr-2" />
                    Crear Borrador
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
