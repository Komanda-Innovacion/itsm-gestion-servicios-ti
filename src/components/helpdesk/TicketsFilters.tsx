import { useQuery } from "@tanstack/react-query";
import { X, Mail, Phone, User, MapPin, MessageCircle } from "lucide-react";
import { Combobox } from "@/components/ui/combobox";
import { SearchInput } from "@/components/ui/search-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { helpdeskClientService } from "@/services/helpdeskClientService";
import { contactService } from "@/services/b2b";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { CANAL_OPTIONS, type CanalOficial } from "@/types/channels";

const CHANNEL_ICONS: Record<CanalOficial, typeof Mail> = {
  email: Mail,
  phone: Phone,
  manual: User,
  in_person: MapPin,
  whatsapp: MessageCircle,
};

interface AssigneeOption {
  id: string;
  full_name: string | null;
  username: string | null;
  role: string;
}

interface TicketsFiltersProps {
  filters: {
    status: string;
    priority: string;
    calculated_priority: string;
    category: string;
    search: string;
    assigneeId: string;
    clientId: string;
    branchId: string;
    policyTier: string;
    slaStatus: string;
    channel?: string;
  };
  onFiltersChange: (filters: any) => void;
}

export function TicketsFilters({ filters, onFiltersChange }: TicketsFiltersProps) {
  const { isAdmin } = useAuth();

  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => ticketCategoryService.fetchCategories(),
  });

  const { data: clients } = useQuery({
    queryKey: ["helpdesk-clients"],
    queryFn: () => helpdeskClientService.fetchClients(),
  });

  const { data: contacts } = useQuery({
    queryKey: ["contacts"],
    queryFn: () => contactService.fetchAll(),
  });

  const { data: assignees } = useQuery({
    queryKey: ["admin-users"],
    enabled: isAdmin,
    queryFn: async (): Promise<AssigneeOption[]> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, username, role")
        .in("role", ["admin", "tecnico", "owner"])
        .eq("is_active", true)
        .order("full_name");
      if (error) throw error;
      return data as AssigneeOption[];
    },
  });

  const { data: branches } = useQuery({
    queryKey: ["branches"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("branches")
        .select("id, name, accounts(commercial_name)")
        .eq("operational_status", "production")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  const hasActiveFilters =
    filters.status ||
    filters.priority ||
    filters.calculated_priority ||
    filters.category ||
    filters.search ||
    filters.assigneeId ||
    filters.clientId ||
    filters.branchId ||
    filters.policyTier ||
    filters.slaStatus ||
    filters.channel;

  const clearFilters = () => {
    onFiltersChange({
      status: "",
      priority: "",
      calculated_priority: "",
      category: "",
      search: "",
      assigneeId: "",
      clientId: "",
      branchId: "",
      policyTier: "",
      slaStatus: "",
      channel: "",
    });
  };

  const activeFiltersCount = [
    filters.status,
    filters.priority,
    filters.calculated_priority,
    filters.category,
    filters.clientId,
    filters.assigneeId,
    filters.branchId,
    filters.policyTier,
    filters.slaStatus,
    filters.channel,
  ].filter(Boolean).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {/* Search */}
        <SearchInput
          placeholder="Buscar por número, título o descripción..."
          value={filters.search}
          onChange={(search) => onFiltersChange({ ...filters, search })}
          className="flex-1 min-w-[200px]"
          inputClassName="bg-background"
        />

        {/* Status Filter */}
        <Select
          value={filters.status || "all"}
          onValueChange={(value) =>
            onFiltersChange({ ...filters, status: value === "all" ? "" : value })
          }
        >
          <SelectTrigger className="flex-1 basis-[140px] sm:flex-none sm:w-[140px] bg-background">
            <SelectValue placeholder="Estado" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los estados</SelectItem>
            <SelectItem value="mis_tickets">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-primary" />
                Mis Tickets
              </span>
            </SelectItem>
            <SelectItem value="nuevo">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-blue-500" />
                Nuevo
              </span>
            </SelectItem>
            <SelectItem value="abierto">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-yellow-500" />
                Abierto
              </span>
            </SelectItem>
            <SelectItem value="pendiente">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-orange-500" />
                Pendiente
              </span>
            </SelectItem>
            <SelectItem value="cerrado">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-green-500" />
                Cerrado
              </span>
            </SelectItem>
          </SelectContent>
        </Select>

        {/* Priority Filter */}
        <Select
          value={filters.priority || "all"}
          onValueChange={(value) =>
            onFiltersChange({ ...filters, priority: value === "all" ? "" : value })
          }
        >
          <SelectTrigger className="flex-1 basis-[130px] sm:flex-none sm:w-[130px] bg-background">
            <SelectValue placeholder="Prioridad" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas</SelectItem>
            <SelectItem value="baja">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-gray-400" />
                Baja
              </span>
            </SelectItem>
            <SelectItem value="media">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-blue-500" />
                Media
              </span>
            </SelectItem>
            <SelectItem value="alta">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-orange-500" />
                Alta
              </span>
            </SelectItem>
            <SelectItem value="critica">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-red-500" />
                Crítica
              </span>
            </SelectItem>
          </SelectContent>
        </Select>

        {/* Category Filter */}
        <Select
          value={filters.category || "all"}
          onValueChange={(value) =>
            onFiltersChange({ ...filters, category: value === "all" ? "" : value })
          }
        >
          <SelectTrigger className="flex-1 basis-[150px] sm:flex-none sm:w-[150px] bg-background">
            <SelectValue placeholder="Categoría" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las categorías</SelectItem>
            {categories?.map((category) => (
              <SelectItem key={category.id} value={category.id}>
                <span className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: category.color || "#888" }}
                  />
                  {category.name}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Assignee Filter (admins only) */}
        {isAdmin && (
          <Combobox
            value={filters.assigneeId || ""}
            onChange={(value) => onFiltersChange({ ...filters, assigneeId: value })}
            options={[
              { value: "", label: "Todo el equipo" },
              ...(assignees?.map((assignee) => ({
                value: assignee.id,
                label: `${assignee.full_name || assignee.username} (${assignee.role === "admin" ? "Admin" : "Técnico"})`,
              })) || []),
            ]}
            placeholder="Asignado a..."
            searchPlaceholder="Buscar técnico..."
            emptyText="No se encontró el técnico."
            className="w-[200px]"
          />
        )}

        {/* Client Filter */}
        <Combobox
          value={filters.clientId || ""}
          onChange={(value) => onFiltersChange({ ...filters, clientId: value })}
          options={[
            { value: "", label: "Todos los clientes" },
            ...(clients?.map((client) => ({
              value: client.id,
              label: client.full_name || "Sin nombre",
            })) || []),
          ]}
          placeholder="Seleccionar cliente..."
          searchPlaceholder="Buscar cliente..."
          emptyText="No se encontró el cliente."
          className="w-[200px]"
        />

        {/* Calculated Priority Filter (B2B) */}
        <Select
          value={filters.calculated_priority || "all"}
          onValueChange={(value) =>
            onFiltersChange({ ...filters, calculated_priority: value === "all" ? "" : value })
          }
        >
          <SelectTrigger className="flex-1 basis-[130px] sm:flex-none sm:w-[130px] bg-background">
            <SelectValue placeholder="Prioridad Calc." />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas</SelectItem>
            <SelectItem value="P1_CRITICAL">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-red-500" />
                P1 Crítica
              </span>
            </SelectItem>
            <SelectItem value="P2_HIGH">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-orange-500" />
                P2 Alta
              </span>
            </SelectItem>
            <SelectItem value="P3_MEDIUM">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-blue-500" />
                P3 Media
              </span>
            </SelectItem>
            <SelectItem value="P4_LOW">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-gray-400" />
                P4 Baja
              </span>
            </SelectItem>
          </SelectContent>
        </Select>

        {/* Branch Filter (B2B) */}
        <Combobox
          value={filters.branchId || ""}
          onChange={(value) => onFiltersChange({ ...filters, branchId: value })}
          options={[
            { value: "", label: "Todas las sucursales" },
            ...(branches?.map((branch: any) => ({
              value: branch.id,
              label: `${branch.name} (${branch.accounts?.commercial_name})`,
            })) || []),
          ]}
          placeholder="Sucursal..."
          searchPlaceholder="Buscar sucursal..."
          emptyText="No se encontró la sucursal."
          className="w-[200px]"
        />

        {/* Policy Tier Filter (B2B) */}
        <Select
          value={filters.policyTier || "all"}
          onValueChange={(value) =>
            onFiltersChange({ ...filters, policyTier: value === "all" ? "" : value })
          }
        >
          <SelectTrigger className="flex-1 basis-[140px] sm:flex-none sm:w-[140px] bg-background">
            <SelectValue placeholder="Póliza" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las pólizas</SelectItem>
            <SelectItem value="vip_24_7">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-red-500" />
                VIP 24/7
              </span>
            </SelectItem>
            <SelectItem value="pro">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-blue-500" />
                Profesional
              </span>
            </SelectItem>
            <SelectItem value="standard">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-green-500" />
                Estándar
              </span>
            </SelectItem>
            <SelectItem value="warranty">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Garantía
              </span>
            </SelectItem>
            <SelectItem value="none">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-gray-400" />
                Sin póliza
              </span>
            </SelectItem>
          </SelectContent>
        </Select>

        {/* SLA Status Filter (B2B) */}
        <Select
          value={filters.slaStatus || "all"}
          onValueChange={(value) =>
            onFiltersChange({ ...filters, slaStatus: value === "all" ? "" : value })
          }
        >
          <SelectTrigger className="flex-1 basis-[130px] sm:flex-none sm:w-[130px] bg-background">
            <SelectValue placeholder="SLA" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="overdue">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-red-500" />
                Vencido
              </span>
            </SelectItem>
            <SelectItem value="warning">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Próximo a vencer (&lt;2h)
              </span>
            </SelectItem>
            <SelectItem value="ok">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-green-500" />
                En tiempo
              </span>
            </SelectItem>
            <SelectItem value="none">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-gray-400" />
                Sin SLA
              </span>
            </SelectItem>
          </SelectContent>
        </Select>

        {/* Channel Filter */}
        <Select
          value={filters.channel || "all"}
          onValueChange={(value) =>
            onFiltersChange({ ...filters, channel: value === "all" ? "" : value })
          }
        >
          <SelectTrigger className="flex-1 basis-[140px] sm:flex-none sm:w-[140px] bg-background">
            <SelectValue placeholder="Canal" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los canales</SelectItem>
            {CANAL_OPTIONS.map((option) => {
              const Icon = CHANNEL_ICONS[option.value];
              return (
                <SelectItem key={option.value} value={option.value}>
                  <span className="flex items-center gap-2">
                    <Icon className="h-3 w-3" />
                    {option.label}
                  </span>
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>

        {/* Clear Filters */}
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="gap-1 text-muted-foreground"
          >
            <X className="h-3 w-3" />
            Limpiar
            {activeFiltersCount > 0 && (
              <Badge variant="secondary" className="ml-1 h-5 w-5 p-0 justify-center">
                {activeFiltersCount}
              </Badge>
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
