import { Calendar, Package } from "lucide-react";
import EmptyState from "./EmptyState";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { createLocalDateFromString } from "@/utils/dateUtils";

type RecentAssetsProps = {
  recentAssets: any[];
};

const RecentAssetsTable: React.FC<RecentAssetsProps> = ({ recentAssets }) => {
  if (!recentAssets || recentAssets.length === 0) {
    return (
      <EmptyState
        icon={Package}
        title="No hay activos recientes"
        description="Los activos agregados recientemente aparecerán aquí"
        className="col-span-full"
      />
    );
  }

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { className: string }> = {
      Activo: { className: "badge-success" },
      Inactivo: { className: "badge-secondary" },
      Crítico: { className: "badge-error border-rose-500/20" },
      Pendiente: { className: "badge-warning border-amber-500/20" },
    };

    const config = statusConfig[status] || { className: "badge-success" };

    return (
      <Badge variant="outline" className={config.className}>
        {status || "Activo"}
      </Badge>
    );
  };

  const formatDate = (dateStr: string) => {
    try {
      const datePart = dateStr.split("T")[0];
      return format(createLocalDateFromString(datePart), "d MMM yyyy", { locale: es });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="instrument-panel card-hover overflow-hidden">
      <div className="instrument-panel-header">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-signal/10 flex items-center justify-center">
            <Calendar className="h-4 w-4 text-signal" />
          </div>
          <div>
            <span className="instrument-panel-title">Últimos Activos Agregados</span>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {recentAssets.length} activo{recentAssets.length !== 1 ? "s" : ""} más reciente
              {recentAssets.length !== 1 ? "s" : ""}
            </p>
          </div>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr className="border-b" style={{ borderColor: "hsl(var(--instrument-border))" }}>
              <th className="data-table-head">Tipo</th>
              <th className="data-table-head">Descripción</th>
              <th className="data-table-head">Nº Serie</th>
              <th className="data-table-head">Estado</th>
              <th className="data-table-head">Ubicación</th>
              <th className="data-table-head">Fecha</th>
            </tr>
          </thead>
          <tbody
            className="divide-y"
            style={{ borderColor: "hsl(var(--instrument-border) / 0.5)" }}
          >
            {recentAssets.map((asset: any, index: number) => (
              <tr key={asset.id} className="data-table-row">
                <td className="data-table-cell">
                  <span className="inline-flex items-center gap-2 text-sm">
                    <span className="h-1.5 w-1.5 rounded-full bg-signal/60" />
                    {asset.equipment_types?.name || "-"}
                  </span>
                </td>
                <td className="data-table-cell">
                  <span className="text-sm font-medium">{asset.description || "-"}</span>
                </td>
                <td className="data-table-cell">
                  <code className="text-xs bg-muted px-2 py-0.5 rounded font-mono">
                    {asset.serial_number || "-"}
                  </code>
                </td>
                <td className="data-table-cell">{getStatusBadge(asset.status)}</td>
                <td className="data-table-cell text-sm text-muted-foreground">
                  {asset.locations?.name || "-"}
                </td>
                <td className="data-table-cell text-sm text-muted-foreground font-mono">
                  {formatDate(asset.created_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default RecentAssetsTable;
