import { useState } from "react";
import { Ticket, TicketPriority, TicketCategory, HelpdeskClient, Contact } from "@/types/helpdesk";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  User,
  Mail,
  Building,
  Calendar,
  Tag,
  ChevronDown,
  Search,
  UserPlus,
  AlertTriangle,
} from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { helpdeskClientService } from "@/services/helpdeskClientService";
import { contactService } from "@/services/contactService";
import { ticketService } from "@/services/ticketService";
import { etiquetaCanal } from "@/types/channels";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface TicketInfoProps {
  ticket: Ticket;
  onTicketUpdated: () => void;
}

const priorityColors = {
  baja: "bg-gray-500",
  media: "bg-blue-500",
  alta: "bg-orange-500",
  critica: "bg-red-500",
};

const priorities: { value: TicketPriority; label: string }[] = [
  { value: "baja", label: "BAJA" },
  { value: "media", label: "MEDIA" },
  { value: "alta", label: "ALTA" },
  { value: "critica", label: "CRÍTICA" },
];

export function TicketInfo({ ticket, onTicketUpdated }: TicketInfoProps) {
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [clientOpen, setClientOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const [updating, setUpdating] = useState(false);
  const [createClientOpen, setCreateClientOpen] = useState(false);
  const [newClientForm, setNewClientForm] = useState({ full_name: "", email: "", phone: "" });
  const [creatingClient, setCreatingClient] = useState(false);
  const queryClient = useQueryClient();

  const hasExternalSender =
    !ticket.client_id &&
    !ticket.contact_id &&
    (!!ticket.sender_email || !!ticket.sender_name);
  const canalVisible = ticket.interaction_channel ?? ticket.channel ?? null;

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
    } catch (error) {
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

    const previousCategoryId = ticket.category_id;

    setUpdating(true);
    try {
      await ticketService.updateTicket(ticket.id, { category_id: newCategoryId });

      toast.success("Categoría actualizada");
      onTicketUpdated();
    } catch (error) {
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
    } catch (error) {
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
    } catch (error) {
      toast.error("Error al actualizar el contacto");
    } finally {
      setUpdating(false);
      setClientOpen(false);
      setClientSearch("");
    }
  };

  const openCreateClientDialog = () => {
    setNewClientForm({
      full_name: ticket.sender_name || "",
      email: ticket.sender_email || "",
      phone: "",
    });
    setCreateClientOpen(true);
  };

  const handleCreateClient = async () => {
    if (!newClientForm.full_name.trim() || !newClientForm.email.trim()) {
      toast.error("Nombre y email son obligatorios");
      return;
    }

    setCreatingClient(true);
    try {
      const created = await helpdeskClientService.createClient({
        full_name: newClientForm.full_name.trim(),
        email: newClientForm.email.trim().toLowerCase(),
        phone: newClientForm.phone.trim() || undefined,
      });
      await ticketService.updateTicket(ticket.id, { client_id: created.id });
      toast.success("Cliente creado y vinculado al ticket");
      queryClient.invalidateQueries({ queryKey: ["helpdesk-clients"] });
      setCreateClientOpen(false);
      onTicketUpdated();
    } catch (error: any) {
      toast.error(error?.message || "Error al crear el cliente");
    } finally {
      setCreatingClient(false);
    }
  };

  const contactDisplayName =
    ticket.contacts?.full_name ||
    ticket.helpdesk_clients?.full_name ||
    (hasExternalSender ? ticket.sender_name || ticket.sender_email : null) ||
    "Sin contacto asignado";
  const contactDisplayEmail =
    ticket.contacts?.email ||
    ticket.helpdesk_clients?.email ||
    (hasExternalSender ? ticket.sender_email : null);
  const contactAccountName = ticket.contacts?.accounts?.commercial_name || null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Información del Ticket</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm">
            <User className="h-4 w-4 text-muted-foreground" />
            <span className="font-medium">Contacto:</span>
          </div>
          <div className="pl-6">
            <Popover
              open={clientOpen}
              onOpenChange={(open) => {
                setClientOpen(open);
                if (!open) setClientSearch("");
              }}
            >
              <PopoverTrigger asChild>
                <button
                  className="flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity disabled:opacity-50 text-left"
                  disabled={updating}
                >
                  <div>
                    <p className={(ticket.contacts || ticket.helpdesk_clients) ? "" : "text-muted-foreground italic"}>
                      {contactDisplayName}
                    </p>
                    {contactDisplayEmail && (
                      <div className="flex items-center gap-1 text-sm text-muted-foreground">
                        <Mail className="h-3 w-3" />
                        <span>{contactDisplayEmail}</span>
                      </div>
                    )}
                    {contactAccountName && (
                      <div className="flex items-center gap-1 text-sm text-muted-foreground">
                        <Building className="h-3 w-3" />
                        <span>{contactAccountName}</span>
                      </div>
                    )}
                    {hasExternalSender && (
                      <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                        <AlertTriangle className="h-3 w-3" />
                        No registrado
                      </div>
                    )}
                  </div>
                  <ChevronDown className="h-3 w-3 text-muted-foreground ml-1" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-2 bg-popover" align="start">
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Buscar contacto o cliente..."
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      className="pl-8"
                    />
                  </div>
                  <div className="flex flex-col gap-1 max-h-60 overflow-y-auto">
                    {filteredContacts.length > 0 && (
                      <p className="text-xs font-medium text-muted-foreground px-2 pt-1">Contactos</p>
                    )}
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
                    {filteredClients.length > 0 && (
                      <p className="text-xs font-medium text-muted-foreground px-2 pt-1">Clientes (legado)</p>
                    )}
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
                      <p className="type-meta text-center py-2">
                        No se encontraron contactos
                      </p>
                    )}
                  </div>
                </div>
              </PopoverContent>
            </Popover>
            {ticket.helpdesk_clients?.business_units && (
              <div className="flex items-center gap-1 text-sm text-muted-foreground mt-1">
                <Building className="h-3 w-3" />
                <span>{ticket.helpdesk_clients.business_units.name}</span>
              </div>
            )}
            {hasExternalSender && (
              <Button
                variant="outline"
                size="sm"
                className="mt-2 h-7 text-xs"
                onClick={openCreateClientDialog}
                disabled={updating}
              >
                <UserPlus className="h-3 w-3 mr-1" />
                Crear cliente
              </Button>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm">
            <Tag className="h-4 w-4 text-muted-foreground" />
            <span className="font-medium">Prioridad:</span>
          </div>
          <div className="pl-6">
            <Popover open={priorityOpen} onOpenChange={setPriorityOpen}>
              <PopoverTrigger asChild>
                <button
                  className="flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity disabled:opacity-50"
                  disabled={updating}
                >
                  <Badge className={priorityColors[ticket.priority]}>
                    {ticket.priority.toUpperCase()}
                  </Badge>
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-40 p-1 bg-popover" align="start">
                <div className="flex flex-col gap-1">
                  {priorities.map((p) => (
                    <button
                      key={p.value}
                      onClick={() => handlePriorityChange(p.value)}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded text-sm hover:bg-accent transition-colors ${
                        ticket.priority === p.value ? "bg-accent" : ""
                      }`}
                    >
                      <Badge className={`${priorityColors[p.value]} text-xs`}>{p.label}</Badge>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm">
            <Tag className="h-4 w-4 text-muted-foreground" />
            <span className="font-medium">Categoría:</span>
          </div>
          <div className="pl-6">
            <Popover open={categoryOpen} onOpenChange={setCategoryOpen}>
              <PopoverTrigger asChild>
                <button
                  className="flex items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity disabled:opacity-50"
                  disabled={updating}
                >
                  {ticket.ticket_categories ? (
                    <Badge style={{ backgroundColor: ticket.ticket_categories.color }}>
                      {ticket.ticket_categories.name}
                    </Badge>
                  ) : (
                    <Badge variant="outline">Sin categoría</Badge>
                  )}
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-48 p-1 bg-popover" align="start">
                <div className="flex flex-col gap-1 max-h-60 overflow-y-auto">
                  {categories.map((cat: TicketCategory) => (
                    <button
                      key={cat.id}
                      onClick={() => handleCategoryChange(cat.id)}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded text-sm hover:bg-accent transition-colors ${
                        ticket.category_id === cat.id ? "bg-accent" : ""
                      }`}
                    >
                      <Badge style={{ backgroundColor: cat.color }} className="text-xs">
                        {cat.name}
                      </Badge>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {canalVisible && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm">
              <Tag className="h-4 w-4 text-muted-foreground" />
              <span className="font-medium">Canal:</span>
            </div>
            <div className="pl-6">
              <Badge variant="outline">{etiquetaCanal(canalVisible)}</Badge>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            <span className="font-medium">Creado:</span>
          </div>
          <div className="pl-6 text-sm text-muted-foreground">
            {format(new Date(ticket.created_at!), "PPP 'a las' p", { locale: es })}
          </div>
        </div>

        {ticket.assigned_profile && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm">
              <User className="h-4 w-4 text-muted-foreground" />
              <span className="font-medium">Asignado a:</span>
            </div>
            <div className="pl-6">
              <p>{ticket.assigned_profile.full_name || ticket.assigned_profile.username}</p>
            </div>
          </div>
        )}
      </CardContent>

      <Dialog open={createClientOpen} onOpenChange={setCreateClientOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Registrar remitente como cliente</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="new-client-name">Nombre completo</Label>
              <Input
                id="new-client-name"
                value={newClientForm.full_name}
                onChange={(e) => setNewClientForm({ ...newClientForm, full_name: e.target.value })}
                placeholder="Nombre del cliente"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="new-client-email">Email</Label>
              <Input
                id="new-client-email"
                type="email"
                value={newClientForm.email}
                onChange={(e) => setNewClientForm({ ...newClientForm, email: e.target.value })}
                placeholder="correo@dominio.com"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="new-client-phone">Teléfono (opcional)</Label>
              <Input
                id="new-client-phone"
                value={newClientForm.phone}
                onChange={(e) => setNewClientForm({ ...newClientForm, phone: e.target.value })}
                placeholder="Teléfono de contacto"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateClientOpen(false)}
              disabled={creatingClient}
            >
              Cancelar
            </Button>
            <Button onClick={handleCreateClient} disabled={creatingClient}>
              {creatingClient ? "Creando..." : "Crear y vincular"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
