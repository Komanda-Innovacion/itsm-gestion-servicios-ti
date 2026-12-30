import { RefreshCw, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import {
  CUSTOMER_EXPERIENCE_FILTROS_INICIALES,
  type CustomerExperienceFilterOptions,
  type CustomerExperienceFilterState,
} from "@/types/customerExperience";

interface Props {
  filters: CustomerExperienceFilterState;
  onChange: (filters: CustomerExperienceFilterState) => void;
  options?: CustomerExperienceFilterOptions;
  onRefresh?: () => void;
  isRefreshing?: boolean;
}

export function CommunicationFilters({
  filters,
  onChange,
  options,
  onRefresh,
  isRefreshing,
}: Props) {
  const actualizar = (parcial: Partial<CustomerExperienceFilterState>) =>
    onChange({ ...filters, ...parcial });

  const hayFiltros =
    filters.clientId ||
    filters.branchId ||
    filters.channel ||
    filters.sentiment ||
    filters.risk ||
    filters.agentId ||
    filters.periodDays !== CUSTOMER_EXPERIENCE_FILTROS_INICIALES.periodDays;

  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-sm font-semibold">Filtros de inteligencia</h3>
            <span className="type-meta">Aplican a todos los widgets de experiencia</span>
          </div>
          <div className="flex items-center gap-2">
            {hayFiltros && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onChange({ ...CUSTOMER_EXPERIENCE_FILTROS_INICIALES })}
                className="gap-1.5"
              >
                <X className="h-3.5 w-3.5" />
                Limpiar
              </Button>
            )}
            {onRefresh && (
              <Button variant="outline" size="sm" onClick={onRefresh} disabled={isRefreshing}>
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                Actualizar
              </Button>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <div className="space-y-1.5">
            <Label htmlFor="ce-periodo">Periodo</Label>
            <Select
              value={String(filters.periodDays)}
              onValueChange={(v) => actualizar({ periodDays: Number(v) })}
            >
              <SelectTrigger id="ce-periodo">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">Últimos 7 días</SelectItem>
                <SelectItem value="30">Últimos 30 días</SelectItem>
                <SelectItem value="90">Últimos 90 días</SelectItem>
                <SelectItem value="180">Últimos 180 días</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ce-cliente">Cliente</Label>
            <Select
              value={filters.clientId ?? "todos"}
              onValueChange={(v) => actualizar({ clientId: v === "todos" ? null : v })}
            >
              <SelectTrigger id="ce-cliente">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos los clientes</SelectItem>
                {(options?.clientes ?? []).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ce-sucursal">Unidad de negocio / sucursal</Label>
            <Select
              value={filters.branchId ?? "todas"}
              onValueChange={(v) => actualizar({ branchId: v === "todas" ? null : v })}
            >
              <SelectTrigger id="ce-sucursal">
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas las sucursales</SelectItem>
                {(options?.sucursales ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ce-agente">Agente asignado</Label>
            <Select
              value={filters.agentId ?? "todos"}
              onValueChange={(v) => actualizar({ agentId: v === "todos" ? null : v })}
            >
              <SelectTrigger id="ce-agente">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos los agentes</SelectItem>
                {(options?.agentes ?? []).map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ce-canal">Canal</Label>
            <Select
              value={filters.channel ?? "todos"}
              onValueChange={(v) =>
                actualizar({
                  channel: v === "todos" ? null : (v as CustomerExperienceFilterState["channel"]),
                })
              }
            >
              <SelectTrigger id="ce-canal">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos los canales</SelectItem>
                <SelectItem value="email">Correo electrónico</SelectItem>
                <SelectItem value="ticket_comment">Comentario de ticket</SelectItem>
                <SelectItem value="phone">Llamada telefónica</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                <SelectItem value="in_person">Atención presencial</SelectItem>
                <SelectItem value="other">Otro canal</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ce-sentimiento">Sentimiento</Label>
            <Select
              value={filters.sentiment ?? "todos"}
              onValueChange={(v) =>
                actualizar({
                  sentiment: v === "todos" ? null : (v as CustomerExperienceFilterState["sentiment"]),
                })
              }
            >
              <SelectTrigger id="ce-sentimiento">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="positive">Positivo</SelectItem>
                <SelectItem value="neutral">Neutral</SelectItem>
                <SelectItem value="negative">Negativo</SelectItem>
                <SelectItem value="mixed">Mixto</SelectItem>
                <SelectItem value="undetermined">Indeterminado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ce-riesgo">Riesgo de experiencia</Label>
            <Select
              value={filters.risk ?? "todos"}
              onValueChange={(v) =>
                actualizar({
                  risk: v === "todos" ? null : (v as CustomerExperienceFilterState["risk"]),
                })
              }
            >
              <SelectTrigger id="ce-riesgo">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="low">Bajo</SelectItem>
                <SelectItem value="medium">Medio</SelectItem>
                <SelectItem value="high">Alto</SelectItem>
                <SelectItem value="critical">Crítico</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
