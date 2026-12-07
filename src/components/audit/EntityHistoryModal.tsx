import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { History, Plus, Edit, Trash2, ArrowRight } from "lucide-react";
import { AuditService } from "@/services/auditService";
import { AuditLogEntry } from "@/types/audit";
import { format } from "date-fns";
import { es } from "date-fns/locale";

interface EntityHistoryModalProps {
  open: boolean;
  onClose: () => void;
  entityType: string;
  entityId: number | null;
  entityDescription?: string;
}

const ACTION_ICONS: Record<string, React.ReactNode> = {
  CREATE: <Plus className="h-4 w-4 text-green-600" />,
  UPDATE: <Edit className="h-4 w-4 text-blue-600" />,
  DELETE: <Trash2 className="h-4 w-4 text-red-600" />,
};

const SEVERITY_VARIANT: Record<string, "default" | "destructive" | "outline" | "secondary"> = {
  INFO: "outline",
  LOW: "outline",
  MEDIUM: "secondary",
  HIGH: "default",
  CRITICAL: "destructive",
};

export function EntityHistoryModal({
  open,
  onClose,
  entityType,
  entityId,
  entityDescription,
}: EntityHistoryModalProps) {
  const { data, isLoading } = useQuery({
    queryKey: ["audit-history", entityType, entityId],
    queryFn: () => (entityId ? AuditService.getHistory(entityType, entityId) : Promise.resolve([])),
    enabled: open && !!entityId,
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-5 w-5" />
            Historial de {entityType}#{entityId}
          </DialogTitle>
          {entityDescription && (
            <p className="text-sm text-muted-foreground">{entityDescription}</p>
          )}
        </DialogHeader>

        <ScrollArea className="max-h-[60vh] pr-4">
          {isLoading ? (
            <div className="text-center py-8 text-muted-foreground">Cargando...</div>
          ) : !data || data.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">Sin historial registrado</div>
          ) : (
            <div className="relative">
              <div className="absolute left-4 top-0 bottom-0 w-px bg-border" />
              <div className="space-y-4">
                {data.map((entry: AuditLogEntry) => {
                  const icon = ACTION_ICONS[entry.action] ?? (
                    <ArrowRight className="h-4 w-4 text-gray-400" />
                  );
                  const changes = entry.additional_data?.changes as
                    | Array<{ field: string; old: any; new: any }>
                    | undefined;
                  return (
                    <div key={entry.id} className="relative flex gap-3 pl-10">
                      <div className="absolute left-0 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-background border">
                        {icon}
                      </div>
                      <div className="flex-1 border rounded-lg p-3 bg-card">
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                            <Badge variant={SEVERITY_VARIANT[entry.severity]}>{entry.action}</Badge>
                            <span className="text-sm font-medium">{entry.username}</span>
                            <Badge variant="outline" className="text-xs">
                              {entry.severity}
                            </Badge>
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {format(new Date(entry.timestamp), "d MMM HH:mm", { locale: es })}
                          </span>
                        </div>

                        {entry.change_reason && (
                          <p className="text-xs text-muted-foreground mb-2">
                            {entry.change_reason}
                          </p>
                        )}

                        {changes && changes.length > 0 && (
                          <div className="space-y-1 mt-2">
                            {changes.map((c, i) => (
                              <div
                                key={i}
                                className="text-xs font-mono border-l-2 border-blue-300 pl-2"
                              >
                                <span className="font-semibold">{c.field}:</span>{" "}
                                <span className="text-red-600 line-through">
                                  {JSON.stringify(c.old)}
                                </span>{" "}
                                <ArrowRight className="inline h-3 w-3" />{" "}
                                <span className="text-green-600">{JSON.stringify(c.new)}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {!changes && entry.new_value && (
                          <div className="text-xs font-mono text-green-700 mt-1">
                            → {String(entry.new_value)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
