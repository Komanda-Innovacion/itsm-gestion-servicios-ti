import React, { useEffect, useState, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchSuppliers } from "@/services/supplierService";
import { fetchBusinessUnits } from "@/services/businessUnitService";
import { fetchEquipmentTypes } from "@/services/equipmentTypeService";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  X,
  RotateCcw,
  Calendar,
  Building2,
  FileText,
  Truck,
  Package,
  Sparkles,
} from "lucide-react";
import { PurchaseFilters as PurchaseFiltersType } from "@/services/purchaseService";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { SearchInput } from "@/components/ui/search-input";

interface FiltersProps {
  onFilterChange: (filters: PurchaseFiltersType) => void;
}

const PurchaseFilters: React.FC<FiltersProps> = ({ onFilterChange }) => {
  const [businessUnitId, setBusinessUnitId] = useState("all");
  const [invoice, setInvoice] = useState("");
  const [supplierId, setSupplierId] = useState("all");
  const [equipmentTypeId, setEquipmentTypeId] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const { data: businessUnits = [] } = useQuery({
    queryKey: ["businessUnits"],
    queryFn: fetchBusinessUnits,
    staleTime: 10 * 60 * 1000,
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ["suppliers"],
    queryFn: fetchSuppliers,
    staleTime: 10 * 60 * 1000,
  });

  const { data: equipmentTypes = [] } = useQuery({
    queryKey: ["equipmentTypes"],
    queryFn: fetchEquipmentTypes,
    staleTime: 10 * 60 * 1000,
  });

  const applyFilters = useCallback(() => {
    onFilterChange({
      businessUnitId: businessUnitId === "all" ? "" : businessUnitId,
      invoice,
      supplierId: supplierId === "all" ? "" : supplierId,
      equipmentTypeId: equipmentTypeId === "all" ? "" : equipmentTypeId,
      startDate,
      endDate,
    });
  }, [
    businessUnitId,
    invoice,
    supplierId,
    equipmentTypeId,
    startDate,
    endDate,
    onFilterChange,
  ]);

  useEffect(() => {
    applyFilters();
  }, [applyFilters]);

  const handleReset = () => {
    setBusinessUnitId("all");
    setInvoice("");
    setSupplierId("all");
    setEquipmentTypeId("all");
    setStartDate("");
    setEndDate("");
  };

  const hasActiveFilters =
    businessUnitId !== "all" ||
    invoice ||
    supplierId !== "all" ||
    equipmentTypeId !== "all" ||
    startDate ||
    endDate;

  const activeFilters: { label: string; value: string; onClear: () => void }[] = [];

  if (businessUnitId !== "all") {
    const bu = businessUnits.find((b) => b.id === businessUnitId);
    activeFilters.push({
      label: "Unidad",
      value: bu?.name || "Seleccionada",
      onClear: () => setBusinessUnitId("all"),
    });
  }
  if (invoice) {
    activeFilters.push({ label: "Factura", value: invoice, onClear: () => setInvoice("") });
  }
  if (supplierId !== "all") {
    const supplier = suppliers.find((s) => s.id === supplierId);
    activeFilters.push({
      label: "Proveedor",
      value: supplier?.name || "Seleccionado",
      onClear: () => setSupplierId("all"),
    });
  }
  if (equipmentTypeId !== "all") {
    const eqType = equipmentTypes.find((e) => e.id === equipmentTypeId);
    activeFilters.push({
      label: "Tipo",
      value: eqType?.name || "Seleccionado",
      onClear: () => setEquipmentTypeId("all"),
    });
  }
  if (startDate) {
    activeFilters.push({ label: "Desde", value: startDate, onClear: () => setStartDate("") });
  }
  if (endDate) {
    activeFilters.push({ label: "Hasta", value: endDate, onClear: () => setEndDate("") });
  }

  return (
    <div className="space-y-5 pt-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* Business Unit */}
        <div className="space-y-2">
          <Label
            htmlFor="businessUnit"
            className="text-xs font-semibold flex items-center gap-2 text-muted-foreground uppercase tracking-wide"
          >
            <Building2 className="h-3.5 w-3.5" />
            Unidad de Negocio
          </Label>
          <Select value={businessUnitId} onValueChange={setBusinessUnitId}>
            <SelectTrigger
              id="businessUnit"
              className={cn(
                "h-10 transition-[border-color,box-shadow,background-color] duration-200 bg-background border-border/60",
                businessUnitId !== "all" && "border-primary ring-1 ring-primary/20 bg-primary/5",
              )}
            >
              <SelectValue placeholder="Todas" />
            </SelectTrigger>
            <SelectContent className="bg-background border shadow-lg">
              <SelectItem value="all">Todas las unidades</SelectItem>
              {businessUnits.map((bu) => (
                <SelectItem key={bu.id} value={bu.id}>
                  {bu.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Invoice */}
        <div className="space-y-2">
          <Label
            htmlFor="invoice"
            className="text-xs font-semibold flex items-center gap-2 text-muted-foreground uppercase tracking-wide"
          >
            <FileText className="h-3.5 w-3.5" />
            Factura
          </Label>
          <SearchInput
            id="invoice"
            placeholder="Buscar factura..."
            value={invoice}
            onChange={setInvoice}
            className="h-10"
            inputClassName={cn(
              "h-10 transition-[border-color,box-shadow,background-color] duration-200 bg-background border-border/60",
              invoice && "border-primary ring-1 ring-primary/20 bg-primary/5",
            )}
          />
        </div>

        {/* Supplier */}
        <div className="space-y-2">
          <Label
            htmlFor="supplier"
            className="text-xs font-semibold flex items-center gap-2 text-muted-foreground uppercase tracking-wide"
          >
            <Truck className="h-3.5 w-3.5" />
            Proveedor
          </Label>
          <Select value={supplierId} onValueChange={setSupplierId}>
            <SelectTrigger
              id="supplier"
              className={cn(
                "h-10 transition-[border-color,box-shadow,background-color] duration-200 bg-background border-border/60",
                supplierId !== "all" && "border-primary ring-1 ring-primary/20 bg-primary/5",
              )}
            >
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent className="bg-background border shadow-lg">
              <SelectItem value="all">Todos los proveedores</SelectItem>
              {suppliers.map((supplier) => (
                <SelectItem key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Equipment Type */}
        <div className="space-y-2">
          <Label
            htmlFor="equipmentType"
            className="text-xs font-semibold flex items-center gap-2 text-muted-foreground uppercase tracking-wide"
          >
            <Package className="h-3.5 w-3.5" />
            Tipo de Equipo
          </Label>
          <Select value={equipmentTypeId} onValueChange={setEquipmentTypeId}>
            <SelectTrigger
              id="equipmentType"
              className={cn(
                "h-10 transition-[border-color,box-shadow,background-color] duration-200 bg-background border-border/60",
                equipmentTypeId !== "all" && "border-primary ring-1 ring-primary/20 bg-primary/5",
              )}
            >
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent className="bg-background border shadow-lg">
              <SelectItem value="all">Todos los tipos</SelectItem>
              {equipmentTypes.map((type) => (
                <SelectItem key={type.id} value={type.id}>
                  {type.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Start Date */}
        <div className="space-y-2">
          <Label
            htmlFor="startDate"
            className="text-xs font-semibold flex items-center gap-2 text-muted-foreground uppercase tracking-wide"
          >
            <Calendar className="h-3.5 w-3.5" />
            Fecha Inicio
          </Label>
          <Input
            id="startDate"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className={cn(
              "h-10 transition-[border-color,box-shadow,background-color] duration-200 bg-background border-border/60",
              startDate && "border-primary ring-1 ring-primary/20 bg-primary/5",
            )}
          />
        </div>

        {/* End Date */}
        <div className="space-y-2">
          <Label
            htmlFor="endDate"
            className="text-xs font-semibold flex items-center gap-2 text-muted-foreground uppercase tracking-wide"
          >
            <Calendar className="h-3.5 w-3.5" />
            Fecha Fin
          </Label>
          <Input
            id="endDate"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className={cn(
              "h-10 transition-[border-color,box-shadow,background-color] duration-200 bg-background border-border/60",
              endDate && "border-primary ring-1 ring-primary/20 bg-primary/5",
            )}
          />
        </div>
      </div>

      {/* Active Filters Display */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border/50">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
            <Sparkles className="h-3.5 w-3.5" />
            Filtros activos:
          </div>
          {activeFilters.map((filter, index) => (
            <Badge
              key={index}
              variant="secondary"
              className="gap-1.5 pr-1.5 text-xs font-medium bg-primary/10 text-primary hover:bg-primary/20 border-0 transition-colors"
            >
              <span className="text-muted-foreground">{filter.label}:</span>
              <span className="max-w-[100px] truncate">{filter.value}</span>
              <button
                onClick={filter.onClear}
                className="ml-0.5 rounded-full p-0.5 hover:bg-primary/30 transition-colors"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={handleReset}
            className="h-7 px-2.5 text-xs text-muted-foreground hover:text-destructive gap-1.5 ml-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpiar todo
          </Button>
        </div>
      )}
    </div>
  );
};

export default PurchaseFilters;
