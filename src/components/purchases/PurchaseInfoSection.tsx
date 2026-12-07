import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon, Receipt, Truck, DollarSign, FileText, CreditCard } from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { useQuery } from "@tanstack/react-query";
import { fetchSuppliers } from "@/services/supplierService";
import { PurchaseFormData } from "@/types/purchase";

interface PurchaseInfoSectionProps {
  formData: PurchaseFormData;
  setFormData: React.Dispatch<React.SetStateAction<PurchaseFormData>>;
  date: Date | undefined;
  setDate: React.Dispatch<React.SetStateAction<Date | undefined>>;
}

const PurchaseInfoSection: React.FC<PurchaseInfoSectionProps> = ({
  formData,
  setFormData,
  date,
  setDate,
}) => {
  const { data: suppliers = [] } = useQuery({
    queryKey: ["suppliers"],
    queryFn: fetchSuppliers,
  });

  return (
    <Card className="border-0 shadow-lg bg-gradient-to-br from-card via-card to-blue-500/5 overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-full -translate-y-16 translate-x-16" />
      <CardHeader className="pb-6 relative">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/20">
            <Receipt className="h-6 w-6 text-white" />
          </div>
          <div>
            <CardTitle className="text-xl font-bold">Información de la Compra</CardTitle>
            <CardDescription className="text-muted-foreground">
              Datos principales de la factura y transacción
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6 relative">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <Label htmlFor="date" className="text-sm font-semibold flex items-center gap-2">
              <CalendarIcon className="h-4 w-4 text-blue-500" />
              Fecha de compra
              <span className="text-destructive">*</span>
            </Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal h-12 bg-background hover:bg-muted/50 border-border/60 transition-[border-color,background-color]",
                    !date && "text-muted-foreground",
                    date && "border-primary/50",
                  )}
                >
                  <CalendarIcon className="mr-3 h-4 w-4 text-muted-foreground" />
                  {date ? format(date, "PPP", { locale: es }) : <span>Selecciona una fecha</span>}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0 bg-background border shadow-xl" align="start">
                <Calendar
                  mode="single"
                  selected={date}
                  onSelect={setDate}
                  disabled={(date) => date > new Date() || date < new Date("1900-01-01")}
                  initialFocus
                  locale={es}
                  className="pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2.5">
            <Label htmlFor="invoice" className="text-sm font-semibold flex items-center gap-2">
              <FileText className="h-4 w-4 text-blue-500" />
              Número de factura
              <span className="text-destructive">*</span>
            </Label>
            <Input
              type="text"
              id="invoice"
              value={formData.invoice}
              onChange={(e) => setFormData({ ...formData, invoice: e.target.value })}
              placeholder="Ej: FAC-2024-001"
              className="h-12 bg-background border-border/60 focus:border-primary transition-[border-color,box-shadow,background-color]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <Label htmlFor="supplier_id" className="text-sm font-semibold flex items-center gap-2">
              <Truck className="h-4 w-4 text-blue-500" />
              Proveedor
              <span className="text-destructive">*</span>
            </Label>
            <Select
              value={formData.supplier_id}
              onValueChange={(value) => setFormData({ ...formData, supplier_id: value })}
            >
              <SelectTrigger
                className={cn(
                  "w-full h-12 bg-background border-border/60 transition-[border-color,box-shadow,background-color]",
                  formData.supplier_id && "border-primary/50",
                )}
              >
                <SelectValue placeholder="Selecciona un proveedor" />
              </SelectTrigger>
              <SelectContent className="bg-background border shadow-lg">
                {suppliers.map((supplier) => (
                  <SelectItem key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2.5">
            <Label
              htmlFor="total_sin_iva"
              className="text-sm font-semibold flex items-center gap-2"
            >
              <DollarSign className="h-4 w-4 text-emerald-500" />
              Total sin IVA
            </Label>
            <div className="relative">
              <div className="absolute left-0 top-0 h-12 w-12 flex items-center justify-center bg-muted/50 border-r border-border/60 rounded-l-md">
                <span className="text-muted-foreground font-semibold">$</span>
              </div>
              <Input
                type="number"
                id="total_sin_iva"
                value={formData.total_sin_iva || ""}
                onChange={(e) =>
                  setFormData({ ...formData, total_sin_iva: parseFloat(e.target.value) || 0 })
                }
                placeholder="0.00"
                className="h-12 pl-14 bg-background border-border/60 focus:border-primary transition-[border-color,box-shadow,background-color] tabular-nums font-medium"
                step="0.01"
                min="0"
              />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default PurchaseInfoSection;
