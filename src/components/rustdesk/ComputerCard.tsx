import {
  Monitor,
  MonitorOff,
  Copy,
  ExternalLink,
  Edit3,
  Wifi,
  HardDrive,
  Cpu,
  Fingerprint,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "sonner";
import type { ComputerAsset } from "@/services/rustdeskService";

interface ComputerCardProps {
  computer: ComputerAsset;
  onEdit: (computer: ComputerAsset) => void;
}

const ComputerCard = ({ computer, onEdit }: ComputerCardProps) => {
  const hasRustDesk = computer.rustdesk_installed && computer.rustdesk_id;

  const handleConnect = () => {
    if (computer.rustdesk_id) {
      const url = `rustdesk://connection?id=${computer.rustdesk_id}&password=${computer.rustdesk_password || ""}`;
      window.open(url, "_blank");
    }
  };

  const handleCopyId = () => {
    if (computer.rustdesk_id) {
      navigator.clipboard.writeText(computer.rustdesk_id);
      toast.success("ID de RustDesk copiado al portapapeles");
    }
  };

  const handleCopyPassword = () => {
    if (computer.rustdesk_password) {
      navigator.clipboard.writeText(computer.rustdesk_password);
      toast.success("Contraseña de RustDesk copiada al portapapeles");
    }
  };

  return (
    <Card className="border-0 shadow-md bg-card/50 backdrop-blur-sm hover:shadow-lg transition-all duration-200">
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-10 w-10 rounded-lg flex items-center justify-center shrink-0 ${
                hasRustDesk ? "bg-green-500/10" : "bg-muted/30"
              }`}
            >
              <Monitor
                className={`h-5 w-5 ${hasRustDesk ? "text-green-500" : "text-muted-foreground"}`}
              />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold truncate">{computer.description}</h3>
              <p className="text-sm text-muted-foreground truncate">
                {computer.brand} / {computer.model}
              </p>
            </div>
          </div>
          <Badge
            variant={hasRustDesk ? "default" : "secondary"}
            className={`shrink-0 ml-2 ${hasRustDesk ? "bg-green-500/15 text-green-600 hover:bg-green-500/20" : ""}`}
          >
            {hasRustDesk ? "RustDesk" : "Sin RustDesk"}
          </Badge>
        </div>

        <div className="space-y-2 mb-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <HardDrive className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{computer.equipment_types?.name || "-"}</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Wifi className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {computer.business_units?.name || "-"} · {computer.locations?.name || "-"}
            </span>
          </div>
          {computer.hostname && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Cpu className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {computer.hostname}
                {computer.ip_address ? ` (${computer.ip_address})` : ""}
              </span>
            </div>
          )}
          {computer.operating_system && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Monitor className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{computer.operating_system}</span>
            </div>
          )}
          <div
            className="flex items-center gap-2 text-sm text-muted-foreground group cursor-pointer"
            onClick={() => {
              navigator.clipboard.writeText(computer.id);
              toast.success("Asset ID copiado al portapapeles");
            }}
          >
            <Fingerprint className="h-3.5 w-3.5 shrink-0" />
            <span className="font-mono text-xs truncate">ID: {computer.id}</span>
            <Copy className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          </div>
        </div>

        {hasRustDesk ? (
          <div className="space-y-2 mb-4 p-3 bg-muted/30 rounded-lg">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">ID RustDesk</span>
              <span className="text-sm font-mono font-semibold">{computer.rustdesk_id}</span>
            </div>
            {computer.rustdesk_password && (
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Contraseña</span>
                <span className="text-sm font-mono">{computer.rustdesk_password}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="mb-4 p-3 bg-amber-500/5 border border-amber-200/20 rounded-lg">
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Este equipo no tiene RustDesk registrado. Puedes registrar la información manualmente.
            </p>
          </div>
        )}

        <div className="flex gap-2">
          {hasRustDesk ? (
            <>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1 gap-1.5"
                      onClick={handleConnect}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Conectar
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Abre RustDesk para conectar a este equipo</TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      onClick={handleCopyId}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Copiar ID</TooltipContent>
                </Tooltip>
              </TooltipProvider>
              {computer.rustdesk_password && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        onClick={handleCopyPassword}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Copiar contraseña</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              className="flex-1 gap-1.5"
              onClick={() => onEdit(computer)}
            >
              <MonitorOff className="h-3.5 w-3.5" />
              Registrar RustDesk
            </Button>
          )}
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0"
                  onClick={() => onEdit(computer)}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{hasRustDesk ? "Editar información" : "Configurar"}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </CardContent>
    </Card>
  );
};

export default ComputerCard;
