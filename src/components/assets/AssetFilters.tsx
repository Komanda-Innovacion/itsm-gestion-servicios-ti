import React from "react";
import { Monitor, Building2, CheckCircle2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";

interface AssetFiltersProps {
  equipmentTypes: any[];
  businessUnits: any[];
  filters: {
    equipmentTypeId: string | null;
    businessUnitId: string | null;
    status: string | null;
  };
  onFilterChange: (filterKey: string, value: string | null) => void;
  onClearFilters: () => void;
}

const AssetFilters: React.FC<AssetFiltersProps> = ({
  equipmentTypes,
  businessUnits,
  filters,
  onFilterChange,
  onClearFilters,
}) => {
  const hasActiveFilters = Object.values(filters).some((v) => v !== null && v !== "all");

  const getFilterLabel = (type: string, value: string | null) => {
    if (!value || value === "all") return null;

    switch (type) {
      case "equipmentTypeId":
        return equipmentTypes.find((t) => t.id === value)?.name;
      case "businessUnitId":
        return businessUnits.find((b) => b.id === value)?.name;
      case "status":
        return value;
      default:
        return null;
    }
  };

  return (
    <div className="bg-muted/30 rounded-lg p-4 border border-border/50 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-2">
          <Label htmlFor="equipment-type" className="flex items-center gap-2 text-sm">
            <Monitor className="h-4 w-4 text-muted-foreground" />
            Tipo de Equipo
          </Label>
          <Select
            value={filters.equipmentTypeId || "all"}
            onValueChange={(value) => onFilterChange("equipmentTypeId", value)}
          >
            <SelectTrigger id="equipment-type" className="h-10 bg-background">
              <SelectValue placeholder="Todos los tipos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los tipos</SelectItem>
              {equipmentTypes.map((type) => (
                <SelectItem key={type.id} value={type.id}>
                  {type.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="business-unit" className="flex items-center gap-2 text-sm">
            <Building2 className="h-4 w-4 text-muted-foreground" />
            Unidad de Negocio
          </Label>
          <Select
            value={filters.businessUnitId || "all"}
            onValueChange={(value) => onFilterChange("businessUnitId", value)}
          >
            <SelectTrigger id="business-unit" className="h-10 bg-background">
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

        <div className="space-y-2">
          <Label htmlFor="status" className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
            Estado
          </Label>
          <Select
            value={filters.status || "all"}
            onValueChange={(value) => onFilterChange("status", value)}
          >
            <SelectTrigger id="status" className="h-10 bg-background">
              <SelectValue placeholder="Todos los estados" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los estados</SelectItem>
              <SelectItem value="Activo">Activo</SelectItem>
              <SelectItem value="Inactivo">Inactivo</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Filtros activos */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/50">
          <span className="text-sm text-muted-foreground">Filtros activos:</span>
          {Object.entries(filters).map(([key, value]) => {
            const label = getFilterLabel(key, value);
            if (!label) return null;
            return (
              <Badge key={key} variant="secondary" className="gap-1 pr-1">
                {label}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-4 w-4 p-0 hover:bg-transparent"
                  onClick={() => onFilterChange(key, null)}
                >
                  <X className="h-3 w-3" />
                </Button>
              </Badge>
            );
          })}
          <Button
            variant="ghost"
            size="sm"
            onClick={onClearFilters}
            className="h-7 text-xs text-muted-foreground hover:text-foreground"
          >
            Limpiar todo
          </Button>
        </div>
      )}
    </div>
  );
};

export default AssetFilters;
