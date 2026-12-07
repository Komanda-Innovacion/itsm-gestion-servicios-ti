import React from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { X, Filter } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface TonerTrackingFiltersProps {
  businessUnits: any[];
  filters: {
    businessUnitId: string | null;
    status: string | null;
  };
  onFilterChange: (filterKey: string, value: string | null) => void;
  onClearFilters: () => void;
}

const TonerTrackingFilters: React.FC<TonerTrackingFiltersProps> = ({
  businessUnits,
  filters,
  onFilterChange,
  onClearFilters,
}) => {
  const hasActiveFilters = filters.businessUnitId || filters.status;

  const activeFilterCount = [filters.businessUnitId, filters.status].filter(Boolean).length;

  return (
    <div className="flex flex-col gap-4 p-4 bg-muted/20 rounded-lg border border-border/50 mb-4">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Filter className="h-4 w-4" />
        <span>Filtros</span>
        {activeFilterCount > 0 && (
          <Badge variant="secondary" className="h-5 px-1.5 text-xs">
            {activeFilterCount}
          </Badge>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex flex-col sm:flex-row gap-4 flex-1">
          <div className="space-y-1.5 min-w-[200px]">
            <label className="text-xs font-medium text-muted-foreground">Unidad de Negocio</label>
            <Select
              value={filters.businessUnitId || "all"}
              onValueChange={(value) =>
                onFilterChange("businessUnitId", value === "all" ? null : value)
              }
            >
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Todas las unidades" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las unidades</SelectItem>
                {businessUnits.map((unit) => (
                  <SelectItem key={unit.id} value={unit.id}>
                    {unit.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 min-w-[150px]">
            <label className="text-xs font-medium text-muted-foreground">Estado</label>
            <Select
              value={filters.status || "all"}
              onValueChange={(value) => onFilterChange("status", value === "all" ? null : value)}
            >
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Todos los estados" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los estados</SelectItem>
                <SelectItem value="en_stock">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-amber-500" />
                    En Stock
                  </div>
                </SelectItem>
                <SelectItem value="instalado">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-blue-500" />
                    Instalado
                  </div>
                </SelectItem>
                <SelectItem value="agotado">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-rose-500" />
                    Agotado
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-end">
            <Button
              variant="ghost"
              size="sm"
              onClick={onClearFilters}
              className="text-muted-foreground hover:text-foreground gap-1.5"
            >
              <X className="w-4 h-4" />
              Limpiar
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default TonerTrackingFilters;
