import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useQuery } from "@tanstack/react-query";
import { fetchEquipmentTypes, fetchBusinessUnits } from "@/services/assetService";
import { AssetFormData } from "@/types/purchase";
import {
  Package,
  Tag,
  Hash,
  Monitor,
  Building2,
  MapPin,
  Shield,
  FileText,
  ArrowLeftRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface AssetInfoSectionProps {
  assetData: AssetFormData;
  setAssetData: React.Dispatch<React.SetStateAction<AssetFormData>>;
}

const AssetInfoSection: React.FC<AssetInfoSectionProps> = ({ assetData, setAssetData }) => {
  const { data: equipmentTypes = [] } = useQuery({
    queryKey: ["equipmentTypes"],
    queryFn: fetchEquipmentTypes,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });

  const { data: businessUnits = [] } = useQuery({
    queryKey: ["businessUnits"],
    queryFn: fetchBusinessUnits,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });

  const handleEquipmentTypeChange = (value: string) => {
    setAssetData((prev) => ({ ...prev, equipment_type_id: value }));
  };

  const handleBusinessUnitChange = (value: string) => {
    setAssetData((prev) => ({ ...prev, business_unit_id: value }));
  };

  return (
    <Card className="border-0 shadow-lg bg-gradient-to-br from-card via-card to-emerald-500/5 overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full -translate-y-16 translate-x-16" />
      <CardHeader className="pb-6 relative">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Package className="h-6 w-6 text-white" />
          </div>
          <div>
            <CardTitle className="text-xl font-bold">Información del Activo</CardTitle>
            <CardDescription className="text-muted-foreground">
              Detalles del equipo o producto adquirido
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6 relative">
        {/* Descripción - Full width */}
        <div className="space-y-2.5">
          <Label htmlFor="description" className="text-sm font-semibold flex items-center gap-2">
            <FileText className="h-4 w-4 text-emerald-500" />
            Descripción del activo
          </Label>
          <Textarea
            id="description"
            value={assetData.description}
            onChange={(e) => setAssetData({ ...assetData, description: e.target.value })}
            placeholder="Describe el activo adquirido con sus características principales..."
            className="min-h-[100px] bg-background resize-none border-border/60 focus:border-primary transition-[border-color,box-shadow,background-color]"
          />
        </div>

        {/* Marca y Modelo */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <Label htmlFor="brand" className="text-sm font-semibold flex items-center gap-2">
              <Tag className="h-4 w-4 text-emerald-500" />
              Marca
            </Label>
            <Input
              type="text"
              id="brand"
              value={assetData.brand}
              onChange={(e) => setAssetData({ ...assetData, brand: e.target.value })}
              placeholder="Ej: Dell, HP, Lenovo"
              className="h-12 bg-background border-border/60 focus:border-primary transition-[border-color,box-shadow,background-color]"
            />
          </div>
          <div className="space-y-2.5">
            <Label htmlFor="model" className="text-sm font-semibold flex items-center gap-2">
              <Monitor className="h-4 w-4 text-emerald-500" />
              Modelo
            </Label>
            <Input
              type="text"
              id="model"
              value={assetData.model}
              onChange={(e) => setAssetData({ ...assetData, model: e.target.value })}
              placeholder="Ej: Latitude 5540"
              className="h-12 bg-background border-border/60 focus:border-primary transition-[border-color,box-shadow,background-color]"
            />
          </div>
        </div>

        {/* Número de serie y Tipo de equipo */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <Label
              htmlFor="serial_number"
              className="text-sm font-semibold flex items-center gap-2"
            >
              <Hash className="h-4 w-4 text-emerald-500" />
              Número de Serie
            </Label>
            <Input
              type="text"
              id="serial_number"
              value={assetData.serial_number}
              onChange={(e) => setAssetData({ ...assetData, serial_number: e.target.value })}
              placeholder="S/N del equipo"
              className="h-12 bg-background font-mono border-border/60 focus:border-primary transition-[border-color,box-shadow,background-color]"
            />
          </div>
          <div className="space-y-2.5">
            <Label
              htmlFor="equipment_type_id"
              className="text-sm font-semibold flex items-center gap-2"
            >
              <Monitor className="h-4 w-4 text-emerald-500" />
              Tipo de Equipo
            </Label>
            <Select
              value={assetData.equipment_type_id || ""}
              onValueChange={handleEquipmentTypeChange}
            >
              <SelectTrigger
                className={cn(
                  "w-full h-12 bg-background border-border/60 transition-[border-color,box-shadow,background-color]",
                  assetData.equipment_type_id && "border-primary/50",
                )}
              >
                <SelectValue placeholder="Selecciona un tipo" />
              </SelectTrigger>
              <SelectContent className="bg-background border shadow-lg">
                {equipmentTypes.map((type) => (
                  <SelectItem key={type.id} value={type.id}>
                    {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Unidad de negocio y Ubicación */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <Label
              htmlFor="business_unit_id"
              className="text-sm font-semibold flex items-center gap-2"
            >
              <Building2 className="h-4 w-4 text-emerald-500" />
              Unidad de Negocio
            </Label>
            <Select
              value={assetData.business_unit_id || ""}
              onValueChange={handleBusinessUnitChange}
            >
              <SelectTrigger
                className={cn(
                  "w-full h-12 bg-background border-border/60 transition-[border-color,box-shadow,background-color]",
                  assetData.business_unit_id && "border-primary/50",
                )}
              >
                <SelectValue placeholder="Selecciona una unidad" />
              </SelectTrigger>
              <SelectContent className="bg-background border shadow-lg">
                {businessUnits.map((bu) => (
                  <SelectItem key={bu.id} value={bu.id}>
                    {bu.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2.5">
            <Label htmlFor="location" className="text-sm font-semibold flex items-center gap-2">
              <MapPin className="h-4 w-4 text-emerald-500" />
              Ubicación
            </Label>
            <Input
              type="text"
              id="location"
              value={assetData.location}
              onChange={(e) => setAssetData({ ...assetData, location: e.target.value })}
              placeholder="Ej: Oficina Central, Piso 2"
              className="h-12 bg-background border-border/60 focus:border-primary transition-[border-color,box-shadow,background-color]"
            />
          </div>
        </div>

        {/* Garantía + Transferibilidad */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <Label
              htmlFor="tiempo_garantia"
              className="text-sm font-semibold flex items-center gap-2"
            >
              <Shield className="h-4 w-4 text-amber-500" />
              Tiempo de Garantía
            </Label>
            <Input
              type="text"
              id="tiempo_garantia"
              value={assetData.tiempo_garantia}
              onChange={(e) => setAssetData({ ...assetData, tiempo_garantia: e.target.value })}
              placeholder="Ej: 12 meses, 2 años"
              className="h-12 bg-background border-border/60 focus:border-primary transition-[border-color,box-shadow,background-color]"
            />
          </div>
          <div className="flex items-end">
            <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-background px-4 py-3 w-full">
              <ArrowLeftRight className="h-5 w-5 text-primary" />
              <div className="flex-1">
                <Label htmlFor="is_transferable" className="text-sm font-semibold block">
                  Transferible de inmediato
                </Label>
                <p className="text-xs text-muted-foreground">
                  Permite reasignar este activo a otra unidad sin procesos adicionales
                </p>
              </div>
              <Switch
                id="is_transferable"
                checked={assetData.is_transferable ?? true}
                onCheckedChange={(checked) =>
                  setAssetData({ ...assetData, is_transferable: checked })
                }
              />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default AssetInfoSection;
