import React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import {
  Package,
  Printer,
  Calendar,
  DollarSign,
  BarChart3,
  FileText,
  Building2,
  Hash,
  Gauge,
} from "lucide-react";

interface TonerTrackingDetailsProps {
  open: boolean;
  onClose: () => void;
  record: any;
}

const TonerTrackingDetails: React.FC<TonerTrackingDetailsProps> = ({ open, onClose, record }) => {
  if (!record) return null;

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "No registrada";
    const [year, month, day] = dateString.split("T")[0].split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("es-MX", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  };

  const getStatusConfig = (status: string) => {
    const config: Record<string, { label: string; className: string }> = {
      en_stock: {
        label: "En Stock",
        className: "bg-amber-500/10 text-amber-600 border-amber-500/20",
      },
      instalado: {
        label: "Instalado",
        className: "bg-blue-500/10 text-blue-600 border-blue-500/20",
      },
      agotado: {
        label: "Agotado",
        className: "bg-rose-500/10 text-rose-600 border-rose-500/20",
      },
    };

    return config[status] || { label: status, className: "bg-muted" };
  };

  const statusConfig = getStatusConfig(record.status);

  const InfoItem = ({
    icon: Icon,
    label,
    value,
    highlight = false,
  }: {
    icon: React.ElementType;
    label: string;
    value: string | number | null;
    highlight?: boolean;
  }) => (
    <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors">
      <div className="h-8 w-8 rounded-md bg-primary/10 flex items-center justify-center flex-shrink-0">
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-muted-foreground font-medium">{label}</p>
        <p
          className={cn(
            "text-sm mt-0.5 truncate",
            highlight ? "font-semibold text-emerald-600" : "font-medium",
          )}
        >
          {value || "No registrado"}
        </p>
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader className="pb-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
              <Package className="h-5 w-5 text-primary-foreground" />
            </div>
            <div className="flex-1">
              <DialogTitle className="text-lg">Detalles del Tóner</DialogTitle>
              <DialogDescription className="text-sm">
                {record.toner_description || "Sin descripción"}
              </DialogDescription>
            </div>
            <Badge variant="outline" className={cn("font-medium", statusConfig.className)}>
              {statusConfig.label}
            </Badge>
          </div>
        </DialogHeader>

        <div className="space-y-6">
          {/* Información del Tóner */}
          <div>
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              Información del Tóner
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoItem icon={Package} label="Descripción" value={record.toner_description} />
              <InfoItem
                icon={Hash}
                label="Marca / Modelo"
                value={`${record.toner_brand || "-"} / ${record.toner_model || "-"}`}
              />
              <InfoItem icon={FileText} label="Número de Serie" value={record.toner_serial} />
              <InfoItem
                icon={DollarSign}
                label="Costo"
                value={record.toner_cost ? `$${record.toner_cost.toFixed(2)}` : null}
              />
            </div>
          </div>

          <Separator />

          {/* Información de la Impresora */}
          {record.printer_description && (
            <>
              <div>
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                  Impresora Asociada
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <InfoItem icon={Printer} label="Descripción" value={record.printer_description} />
                  <InfoItem
                    icon={Hash}
                    label="Marca / Modelo"
                    value={`${record.printer_brand || "-"} / ${record.printer_model || "-"}`}
                  />
                </div>
              </div>
              <Separator />
            </>
          )}

          {/* Seguimiento */}
          <div>
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Seguimiento
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoItem
                icon={Building2}
                label="Unidad de Negocio"
                value={record.business_unit_name}
              />
              <InfoItem
                icon={Calendar}
                label="Fecha de Instalación"
                value={formatDate(record.installation_date)}
              />
              <InfoItem
                icon={Calendar}
                label="Fecha de Agotamiento"
                value={formatDate(record.depletion_date)}
              />
              <InfoItem
                icon={Gauge}
                label="Contador Inicial"
                value={record.initial_counter?.toLocaleString()}
              />
              <InfoItem
                icon={Gauge}
                label="Contador Final"
                value={record.final_counter?.toLocaleString()}
              />
            </div>
          </div>

          {/* Rendimiento */}
          {record.calculated_yield && (
            <>
              <Separator />
              <div>
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-500" />
                  Rendimiento
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <InfoItem
                    icon={BarChart3}
                    label="Páginas Impresas"
                    value={`${record.calculated_yield.toLocaleString()} páginas`}
                    highlight
                  />
                  {record.toner_cost && record.calculated_yield > 0 && (
                    <InfoItem
                      icon={DollarSign}
                      label="Costo por Página"
                      value={`$${(record.toner_cost / record.calculated_yield).toFixed(4)}`}
                      highlight
                    />
                  )}
                </div>
              </div>
            </>
          )}

          {/* Información de Compra */}
          {record.purchase_invoice && (
            <>
              <Separator />
              <div>
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  Información de Compra
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <InfoItem icon={FileText} label="Factura" value={record.purchase_invoice} />
                  <InfoItem
                    icon={Calendar}
                    label="Fecha de Compra"
                    value={formatDate(record.purchase_date)}
                  />
                  <InfoItem icon={Building2} label="Proveedor" value={record.supplier_name} />
                </div>
              </div>
            </>
          )}

          {/* Notas */}
          {record.notes && (
            <>
              <Separator />
              <div>
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2 mb-3">
                  <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
                  Notas
                </h3>
                <div className="p-3 rounded-lg bg-muted/30 text-sm">{record.notes}</div>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default TonerTrackingDetails;
