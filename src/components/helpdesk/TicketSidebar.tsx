import { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Ticket, TicketPriority, TicketCategory, HelpdeskClient, Contact, CalculatedPriority, formatSLADueAt } from "@/types/helpdesk";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  User,
  Building,
  Calendar,
  Tag,
  ChevronDown,
  Search,
  AlertCircle,
  Paperclip,
  Download,
  Upload,
  ListTodo,
  Trash2,
  Loader2,
  Monitor,
  Shield,
  Clock,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { helpdeskClientService } from "@/services/helpdeskClientService";
import { contactService } from "@/services/contactService";
import { ticketService } from "@/services/ticketService";
import { ticketTaskService, TicketTask } from "@/services/ticketTaskService";
import { fetchActiveAssetsForTicket } from "@/services/assetService";
import { toast } from "sonner";
import { formatBytes } from "@/utils/formatters";
import { ticketAttachmentService } from "@/services/ticketAttachmentService";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { getCalculatedPriorityConfig } from "@/types/helpdesk";
import {
  DARK_NEUTRAL_PILL,
  DARK_OVERDUE_PILL,
  DARK_WARNING_PILL,
  TICKET_POPOVER,
  calculatedPriorityDarkClass,
  priorityDarkConfig,
} from "./ticketDarkStyles";

interface TicketSidebarProps {
  ticket: Ticket;
  onTicketUpdated: () => void;
}

const priorityColors: Record<string, string> = {
  baja: "bg-slate-400",
  media: "bg-sky-400",
  alta: "bg-orange-400",
  critica: "bg-red-400",
};

const priorities: { value: TicketPriority; label: string }[] = [
  { value: "baja", label: "Baja" },
  { value: "media", label: "Media" },
  { value: "alta", label: "Alta" },
  { value: "critica", label: "Crítica" },
];

export function TicketSidebar({ ticket, onTicketUpdated }: TicketSidebarProps) {
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [clientOpen, setClientOpen] = useState(false);
  const [assetOpen, setAssetOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const [assetSearch, setAssetSearch] = useState("");
  const [updating, setUpdating] = useState(false);
  const [newTask, setNewTask] = useState("");
  const [tasksOpen, setTasksOpen] = useState(true);
  const [attachmentsOpen, setAttachmentsOpen] = useState(true);
  const [uploading, setUploading] = useState(false);
  const queryClient = useQueryClient();

  const { data: categories = [] } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: ticketCategoryService.fetchCategories,
  });

  const { data: clients = [] } = useQuery({
    queryKey: ["helpdesk-clients"],
    queryFn: helpdeskClientService.fetchClients,
  });

  const { data: contacts = [] } = useQuery({
    queryKey: ["contacts"],
    queryFn: () => contactService.fetchAll(),
  });

  const { data: tasks = [], isLoading: tasksLoading } = useQuery({
    queryKey: ["ticket-tasks", ticket.id],
    queryFn: () => ticketTaskService.fetchTasks(ticket.id),
  });

  const { data: attachments, refetch: refetchAttachments } = useQuery({
    queryKey: ["ticket-attachments", ticket.id],
    queryFn: () => ticketService.fetchTicketAttachments(ticket.id),
  });

  // URLs firmadas (bucket privado) para los enlaces de descarga
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const list = attachments ?? [];
    if (list.length === 0) {
      setSignedUrls({});
      return;
    }
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        list.map(async (a) => {
          try {
            return [a.id, await ticketAttachmentService.resolveAttachmentUrl(a)] as const;
          } catch {
            return [a.id, ""] as const;
          }
        }),
      );
      if (!cancelled) setSignedUrls(Object.fromEntries(entries));
    })();
    return () => {
      cancelled = true;
    };
  }, [attachments]);

  const filteredClients = clients.filter(
    (client: HelpdeskClient) =>
      client.full_name.toLowerCase().includes(clientSearch.toLowerCase()) ||
      client.email.toLowerCase().includes(clientSearch.toLowerCase()),
  );

  const filteredContacts = (contacts as Contact[]).filter((c) => {
    const q = clientSearch.toLowerCase();
    return (
      (c.full_name || "").toLowerCase().includes(q) ||
      (c.email || "").toLowerCase().includes(q) ||
      (c.phone || "").toLowerCase().includes(q) ||
      (c.accounts?.commercial_name || "").toLowerCase().includes(q)
    );
  });

  // Check if category requires asset
  const categoryRequiresAsset = ticket.ticket_categories?.requires_asset !== false;

  // Fetch assets for the ticket's client
  const { data: assets = [], isLoading: assetsLoading } = useQuery({
    queryKey: [
      "assets-for-ticket",
      ticket.helpdesk_clients?.business_unit_id,
      ticket.helpdesk_clients?.has_global_asset_access,
    ],
    queryFn: () =>
      fetchActiveAssetsForTicket(
        ticket.helpdesk_clients?.business_unit_id || null,
        ticket.helpdesk_clients?.has_global_asset_access || false,
      ),
    enabled: categoryRequiresAsset && !!ticket.helpdesk_clients,
  });

  // Filter assets by search
  const filteredAssets = useMemo(() => {
    if (!assetSearch) return assets;
    const search = assetSearch.toLowerCase();
    return assets.filter(
      (asset: any) =>
        asset.serial_number?.toLowerCase().includes(search) ||
        asset.brand?.toLowerCase().includes(search) ||
        asset.model?.toLowerCase().includes(search) ||
        asset.description?.toLowerCase().includes(search),
    );
  }, [assets, assetSearch]);

  // Task mutations
  const addTaskMutation = useMutation({
    mutationFn: (title: string) => ticketTaskService.addTask(ticket.id, title),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ticket-tasks", ticket.id] });
      setNewTask("");
    },
  });

  const toggleTaskMutation = useMutation({
    mutationFn: ({ taskId, completed }: { taskId: string; completed: boolean }) =>
      ticketTaskService.toggleTask(taskId, completed),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ticket-tasks", ticket.id] }),
  });

  const deleteTaskMutation = useMutation({
    mutationFn: (taskId: string) => ticketTaskService.deleteTask(taskId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ticket-tasks", ticket.id] }),
  });

  // Manejo de errores de tareas
  useEffect(() => {
    if (addTaskMutation.isError) {
      toast.error("Error al agregar la tarea");
    }
  }, [addTaskMutation.isError]);

  useEffect(() => {
    if (toggleTaskMutation.isError) {
      toast.error("Error al actualizar la tarea");
    }
  }, [toggleTaskMutation.isError]);

  useEffect(() => {
    if (deleteTaskMutation.isError) {
      toast.error("Error al eliminar la tarea");
    }
  }, [deleteTaskMutation.isError]);

  const handlePriorityChange = async (newPriority: TicketPriority) => {
    if (newPriority === ticket.priority) {
      setPriorityOpen(false);
      return;
    }
    setUpdating(true);
    try {
      await ticketService.updateTicket(ticket.id, { priority: newPriority });
      toast.success("Prioridad actualizada");
      onTicketUpdated();
    } catch {
      toast.error("Error al actualizar la prioridad");
    } finally {
      setUpdating(false);
      setPriorityOpen(false);
    }
  };

  const handleCategoryChange = async (newCategoryId: string) => {
    if (newCategoryId === ticket.category_id) {
      setCategoryOpen(false);
      return;
    }
    setUpdating(true);
    try {
      await ticketService.updateTicket(ticket.id, { category_id: newCategoryId });
      toast.success("Categoría actualizada");
      onTicketUpdated();
    } catch {
      toast.error("Error al actualizar la categoría");
    } finally {
      setUpdating(false);
      setCategoryOpen(false);
    }
  };

  const handleClientChange = async (newClientId: string) => {
    if (newClientId === ticket.client_id) {
      setClientOpen(false);
      return;
    }
    setUpdating(true);
    try {
      await ticketService.updateTicket(ticket.id, { client_id: newClientId });
      toast.success("Cliente actualizado");
      onTicketUpdated();
    } catch {
      toast.error("Error al actualizar el cliente");
    } finally {
      setUpdating(false);
      setClientOpen(false);
      setClientSearch("");
    }
  };

  const handleContactChange = async (newContactId: string) => {
    if (newContactId === ticket.contact_id) {
      setClientOpen(false);
      return;
    }
    setUpdating(true);
    try {
      await ticketService.updateTicket(ticket.id, { contact_id: newContactId });
      toast.success("Contacto actualizado");
      onTicketUpdated();
    } catch {
      toast.error("Error al actualizar el contacto");
    } finally {
      setUpdating(false);
      setClientOpen(false);
      setClientSearch("");
    }
  };

  const handleAssetChange = async (newAssetId: string | null) => {
    const assetIdToSave = newAssetId === "none" ? null : newAssetId;
    if (assetIdToSave === ticket.asset_id) {
      setAssetOpen(false);
      return;
    }
    setUpdating(true);
    try {
      await ticketService.updateTicket(ticket.id, { asset_id: assetIdToSave } as any);
      toast.success("Equipo actualizado");
      onTicketUpdated();
    } catch {
      toast.error("Error al actualizar el equipo");
    } finally {
      setUpdating(false);
      setAssetOpen(false);
      setAssetSearch("");
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await ticketService.addAttachment(ticket.id, file);
      }
      toast.success("Archivos subidos");
      refetchAttachments();
    } catch {
      toast.error("Error al subir archivos");
    } finally {
      setUploading(false);
    }
  };

  const handleTaskKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && newTask.trim()) {
      addTaskMutation.mutate(newTask);
    }
  };

  const completedCount = tasks.filter((t: TicketTask) => t.completed).length;
  const totalCount = tasks.length;

  return (
    <Card className="overflow-hidden border border-white/[0.08] bg-[#131722] text-slate-100 shadow-none">
      <CardContent className="divide-y divide-white/[0.06] p-0">
        {/* Details Section */}
        <div className="p-4 space-y-3">
          <h3 className="type-meta">
            Detalles
          </h3>

          {/* Contacto / Cliente */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-sm text-slate-400 shrink-0">
              <User className="h-4 w-4" />
              <span>Contacto</span>
            </div>
            <Popover
              open={clientOpen}
              onOpenChange={(open) => {
                setClientOpen(open);
                if (!open) setClientSearch("");
              }}
            >
              <PopoverTrigger asChild>
                <button
                  className="flex items-center gap-1 text-sm text-right hover:text-indigo-300 transition-colors disabled:opacity-50 max-w-[180px]"
                  disabled={updating}
                >
                  <span className="truncate">
                    {ticket.contacts?.full_name ||
                      ticket.helpdesk_clients?.full_name ||
                      ticket.sender_name ||
                      ticket.sender_email ||
                      "Sin asignar"}
                  </span>
                  <ChevronDown className="h-3 w-3 shrink-0" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                className={cn(TICKET_POPOVER, "w-72 max-w-[calc(100vw-2rem)] p-2")}
                align="end"
                avoidCollisions
              >
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Buscar contacto..."
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      className="border-white/[0.08] bg-white/[0.03] pl-8 text-slate-100 placeholder:text-slate-500"
                    />
                  </div>
                  <div className="flex flex-col gap-0.5 max-h-60 overflow-y-auto">
                    {filteredContacts.length > 0 && <p className="text-xs font-medium text-muted-foreground px-2 pt-1">Contactos</p>}
                    {filteredContacts.map((contact: Contact) => (
                      <button
                        key={`c-${contact.id}`}
                        onClick={() => handleContactChange(contact.id)}
                        className={`flex flex-col items-start px-2 py-1.5 rounded text-sm hover:bg-accent transition-colors text-left ${
                          ticket.contact_id === contact.id ? "bg-accent" : ""
                        }`}
                      >
                        <span className="font-medium">{contact.full_name}</span>
                        <span className="text-xs text-muted-foreground">{[contact.email, contact.accounts?.commercial_name].filter(Boolean).join(" · ")}</span>
                      </button>
                    ))}
                    {filteredClients.length > 0 && <p className="text-xs font-medium text-muted-foreground px-2 pt-1">Clientes (legado)</p>}
                    {filteredClients.map((client: HelpdeskClient) => (
                      <button
                        key={`h-${client.id}`}
                        onClick={() => handleClientChange(client.id)}
                        className={`flex flex-col items-start px-2 py-1.5 rounded text-sm hover:bg-accent transition-colors text-left ${
                          ticket.client_id === client.id ? "bg-accent" : ""
                        }`}
                      >
                        <span className="font-medium">{client.full_name}</span>
                        <span className="text-xs text-muted-foreground">{client.email}</span>
                      </button>
                    ))}
                    {filteredContacts.length === 0 && filteredClients.length === 0 && (
                      <p className="type-meta text-center py-2">No encontrado</p>
                    )}
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* Asset (Equipment) - Only show if category requires asset */}
          {categoryRequiresAsset && (
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-sm text-slate-400 shrink-0">
                <Monitor className="h-4 w-4" />
                <span>Equipo</span>
              </div>
              <Popover
                open={assetOpen}
                onOpenChange={(open) => {
                  setAssetOpen(open);
                  if (!open) setAssetSearch("");
                }}
              >
                <PopoverTrigger asChild>
                  <button
                    className="flex items-center gap-1 text-sm text-right hover:text-indigo-300 transition-colors disabled:opacity-50 max-w-[180px]"
                    disabled={updating}
                  >
                    <span className="truncate">
                      {ticket.assets ? `${ticket.assets.brand} ${ticket.assets.model}` : "N/A"}
                    </span>
                    <ChevronDown className="h-3 w-3 shrink-0" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  className={cn(TICKET_POPOVER, "w-80 max-w-[calc(100vw-2rem)] p-2")}
                  align="end"
                  avoidCollisions
                >
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Buscar equipo..."
                        value={assetSearch}
                        onChange={(e) => setAssetSearch(e.target.value)}
                        className="border-white/[0.08] bg-white/[0.03] pl-8 text-slate-100 placeholder:text-slate-500"
                      />
                    </div>
                    <ScrollArea className="h-60">
                      <div className="flex flex-col gap-0.5">
                        <button
                          onClick={() => handleAssetChange("none")}
                          className={`flex flex-col items-start px-2 py-1.5 rounded text-sm hover:bg-accent transition-colors text-left ${
                            !ticket.asset_id ? "bg-accent" : ""
                          }`}
                        >
                          <span className="font-medium">N/A (No aplica)</span>
                        </button>
                        {assetsLoading ? (
                          <div className="flex justify-center py-4">
                            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                          </div>
                        ) : filteredAssets.length === 0 ? (
                          <p className="type-meta text-center py-2">
                            No encontrado
                          </p>
                        ) : (
                          filteredAssets.map((asset: any) => (
                            <button
                              key={asset.id}
                              onClick={() => handleAssetChange(asset.id)}
                              className={`flex flex-col items-start px-2 py-1.5 rounded text-sm hover:bg-accent transition-colors text-left ${
                                ticket.asset_id === asset.id ? "bg-accent" : ""
                              }`}
                            >
                              <span className="font-medium">
                                {asset.brand} {asset.model} - {asset.serial_number}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {asset.equipment_types?.name}
                                {ticket.helpdesk_clients?.has_global_asset_access &&
                                  asset.business_units?.name && <> • {asset.business_units.name}</>}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    </ScrollArea>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          )}

          {/* Priority */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <AlertCircle className="h-4 w-4" />
              <span>Prioridad</span>
            </div>
            <Popover open={priorityOpen} onOpenChange={setPriorityOpen}>
              <PopoverTrigger asChild>
                <button
                  className="flex items-center gap-1 hover:opacity-80 transition-opacity disabled:opacity-50"
                  disabled={updating}
                >
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-xs",
                      priorityDarkConfig[ticket.priority]?.pillClass ?? DARK_NEUTRAL_PILL,
                    )}
                  >
                    {priorityDarkConfig[ticket.priority]?.label ??
                      ticket.priority.charAt(0).toUpperCase() + ticket.priority.slice(1)}
                  </Badge>
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                </button>
              </PopoverTrigger>
              <PopoverContent className={cn(TICKET_POPOVER, "w-36 p-1")} align="end">
                <div className="flex flex-col gap-0.5">
                  {priorities.map((p) => (
                    <button
                      key={p.value}
                      onClick={() => handlePriorityChange(p.value)}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded text-sm hover:bg-accent transition-colors ${
                        ticket.priority === p.value ? "bg-accent" : ""
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${priorityColors[p.value]}`} />
                      {p.label}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* Category */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <Tag className="h-4 w-4" />
              <span>Categoría</span>
            </div>
            <Popover open={categoryOpen} onOpenChange={setCategoryOpen}>
              <PopoverTrigger asChild>
                <button
                  className="flex items-center gap-1 hover:opacity-80 transition-opacity disabled:opacity-50"
                  disabled={updating}
                >
                  {ticket.ticket_categories ? (
                    <Badge
                      variant="outline"
                      style={{
                        backgroundColor: `${ticket.ticket_categories.color}1f`,
                        color: ticket.ticket_categories.color,
                        borderColor: `${ticket.ticket_categories.color}40`,
                      }}
                      className="border text-xs"
                    >
                      {ticket.ticket_categories.name}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="border-white/10 bg-white/[0.06] text-xs text-slate-300">
                      Sin categoría
                    </Badge>
                  )}
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                </button>
              </PopoverTrigger>
              <PopoverContent className={cn(TICKET_POPOVER, "w-44 p-1")} align="end">
                <div className="flex flex-col gap-0.5 max-h-60 overflow-y-auto">
                  {categories.map((cat: TicketCategory) => (
                    <button
                      key={cat.id}
                      onClick={() => handleCategoryChange(cat.id)}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded text-sm hover:bg-accent transition-colors ${
                        ticket.category_id === cat.id ? "bg-accent" : ""
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      {cat.name}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* B2B: Policy & Calculated Priority */}
          {(ticket.policy_tier_snapshot || ticket.calculated_priority) && (
            <div className="space-y-3 border-t border-white/[0.06] pt-3">
              <h4 className="type-meta">Póliza / SLA</h4>
              
              {/* Policy Badge */}
              {ticket.policy_plans && (
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge
                    variant="outline"
                    className={cn(
                      "gap-1 border text-xs",
                      ticket.policy_tier_snapshot === "standard" || ticket.policy_plans.code === "standard"
                        ? "border border-white/10 bg-white/[0.06] text-slate-300"
                        : "",
                    )}
                    style={
                      ticket.policy_tier_snapshot === "standard" || ticket.policy_plans.code === "standard"
                        ? undefined
                        : {
                            backgroundColor: `${ticket.policy_plans.color_hex}1a`,
                            color: ticket.policy_plans.color_hex,
                            borderColor: `${ticket.policy_plans.color_hex}33`,
                          }
                    }
                  >
                    {ticket.policy_plans.name}
                    {ticket.policy_tier_snapshot === "vip_24_7" && <Sparkles className="h-3 w-3" />}
                  </Badge>
                  {ticket.policy_tier_snapshot === "vip_24_7" && (
                    <Badge variant="outline" className="gap-1 border-white/10 bg-white/[0.06] text-xs text-slate-300">
                      <Shield className="h-3 w-3" /> 24/7
                    </Badge>
                  )}
                </div>
              )}

              {/* Calculated Priority */}
              {ticket.calculated_priority && (
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge
                    variant="outline"
                    className={cn(
                      "gap-1 text-xs",
                      calculatedPriorityDarkClass[
                        ticket.calculated_priority as CalculatedPriority
                      ] ?? DARK_NEUTRAL_PILL,
                    )}
                  >
                    {getCalculatedPriorityConfig(
                      ticket.calculated_priority as CalculatedPriority,
                    ).label}
                    {ticket.requires_admin_clearance && (
                      <span className="ml-1 inline-flex items-center gap-1 rounded-full border border-red-500/20 bg-red-500/10 px-1.5 py-0.5 text-[10px] font-medium text-red-300">
                        <Shield className="h-2.5 w-2.5" />
                        ADMIN
                      </span>
                    )}
                  </Badge>
                  {ticket.policy_tier_snapshot && (
                    <Badge
                      variant="outline"
                      className="border-white/10 bg-white/[0.06] text-xs text-slate-300"
                    >
                      Plan: {ticket.policy_plans?.name || ticket.policy_tier_snapshot}
                    </Badge>
                  )}
                </div>
              )}

              {/* SLA Due */}
              {ticket.sla_due_at && (
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className={cn(
                      "gap-1 text-xs",
                      formatSLADueAt(ticket.sla_due_at).isOverdue
                        ? DARK_OVERDUE_PILL
                        : formatSLADueAt(ticket.sla_due_at).isWarning
                          ? DARK_WARNING_PILL
                          : DARK_NEUTRAL_PILL,
                    )}
                  >
                    <Clock className="h-3 w-3" />
                    SLA: {formatSLADueAt(ticket.sla_due_at).text}
                    {formatSLADueAt(ticket.sla_due_at).isOverdue && <AlertCircle className="h-3 w-3" />}
                    {formatSLADueAt(ticket.sla_due_at).isWarning && !formatSLADueAt(ticket.sla_due_at).isOverdue && <AlertTriangle className="h-3 w-3" />}
                  </Badge>
                </div>
              )}

              {/* Branch / Account Info */}
              {ticket.branches && (
                <div className="flex items-center gap-2 text-sm text-slate-400">
                  <Building className="h-3.5 w-3.5" />
                  <span>{ticket.branches.name}</span>
                  {ticket.accounts && (
                    <>
                      <span className="text-slate-600">/</span>
                      <span className="font-medium">{ticket.accounts.commercial_name}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Created Date */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <Calendar className="h-4 w-4" />
              <span>Creado</span>
            </div>
            <span className="text-sm">
              {format(new Date(ticket.created_at!), "d MMM yyyy", { locale: es })}
            </span>
          </div>

          {/* Assigned User */}
          {ticket.assigned_profile && (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm text-slate-400">
                <User className="h-4 w-4" />
                <span>Asignado</span>
              </div>
              <span className="text-sm truncate max-w-[150px]">
                {ticket.assigned_profile.full_name || ticket.assigned_profile.username}
              </span>
            </div>
          )}
        </div>

        {/* Tasks Section */}
        <Collapsible open={tasksOpen} onOpenChange={setTasksOpen}>
          <CollapsibleTrigger className="flex items-center justify-between w-full p-4 hover:bg-white/[0.03] transition-colors">
            <div className="flex items-center gap-2">
              <ListTodo className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-semibold">Tareas</span>
              {totalCount > 0 && (
                <Badge variant="secondary" className="border-white/10 bg-white/[0.06] text-xs text-slate-300">
                  {completedCount}/{totalCount}
                </Badge>
              )}
            </div>
            <ChevronDown
              className={`h-4 w-4 text-muted-foreground transition-transform ${tasksOpen ? "rotate-180" : ""}`}
            />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="px-4 pb-4 space-y-2">
              <Input
                placeholder="Nueva tarea + Enter"
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                onKeyDown={handleTaskKeyDown}
                disabled={addTaskMutation.isPending}
                className="h-8 border-white/[0.08] bg-white/[0.03] text-sm text-slate-100 placeholder:text-slate-500"
              />
              {tasksLoading ? (
                <div className="flex justify-center py-2">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              ) : tasks.length > 0 ? (
                <div className="space-y-1">
                  {tasks.map((task: TicketTask) => (
                    <div
                      key={task.id}
                      className="group flex min-w-0 items-center gap-2 rounded p-1.5 hover:bg-white/[0.03]"
                    >
                      <Checkbox
                        checked={task.completed}
                        onCheckedChange={(checked) =>
                          toggleTaskMutation.mutate({
                            taskId: task.id,
                            completed: checked as boolean,
                          })
                        }
                        disabled={toggleTaskMutation.isPending}
                        className="h-4 w-4"
                      />
                      <span
                        className={`flex-1 min-w-0 break-words text-sm ${task.completed ? "line-through text-muted-foreground" : ""}`}
                      >
                        {task.title}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                        onClick={() => deleteTaskMutation.mutate(task.id)}
                        disabled={deleteTaskMutation.isPending}
                      >
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="type-meta text-center py-1">Sin tareas</p>
              )}
            </div>
          </CollapsibleContent>
        </Collapsible>

        {/* Attachments Section */}
        <Collapsible open={attachmentsOpen} onOpenChange={setAttachmentsOpen}>
          <CollapsibleTrigger className="flex items-center justify-between w-full p-4 hover:bg-white/[0.03] transition-colors">
            <div className="flex items-center gap-2">
              <Paperclip className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-semibold">Adjuntos</span>
              {attachments && attachments.length > 0 && (
                <Badge variant="secondary" className="border-white/10 bg-white/[0.06] text-xs text-slate-300">
                  {attachments.length}
                </Badge>
              )}
            </div>
            <ChevronDown
              className={`h-4 w-4 text-muted-foreground transition-transform ${attachmentsOpen ? "rotate-180" : ""}`}
            />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="px-4 pb-4 space-y-2">
              <Button
                size="sm"
                variant="outline"
                className="h-8 w-full border-white/[0.08] bg-white/[0.03] text-xs text-slate-300 hover:bg-white/[0.06] hover:text-slate-50"
                disabled={uploading}
                asChild
              >
                <label className="cursor-pointer">
                  <Upload className="h-3 w-3 mr-1.5" />
                  {uploading ? "Subiendo..." : "Subir archivo"}
                  <input
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleFileUpload}
                    disabled={uploading}
                  />
                </label>
              </Button>

              {attachments && attachments.length > 0 ? (
                <div className="space-y-1">
                  {attachments.map((attachment) => (
                    <a
                      key={attachment.id}
                      href={signedUrls[attachment.id] || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-2 rounded border hover:bg-white/[0.03] transition-colors group"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">{attachment.file_name}</p>
                        <p className="type-meta">
                          {formatBytes(attachment.file_size)}
                        </p>
                      </div>
                      <Download className="h-3.5 w-3.5 text-muted-foreground group-hover:text-indigo-300 shrink-0" />
                    </a>
                  ))}
                </div>
              ) : (
                <p className="type-meta text-center py-1">Sin adjuntos</p>
              )}
            </div>
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
    </Card>
  );
}
