import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { History, Plus, Edit, Trash2, ArrowRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuditService } from "@/services/auditService";
import { AuditLogEntry } from "@/types/audit";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  describeAuditEntry,
  formatAuditValue,
  getAuditChanges,
  labelAction,
  labelEntityType,
  labelField,
  labelRole,
  labelSeverity,
} from "@/lib/auditCatalog";

interface EntityHistoryModalProps {
  open: boolean;
  onClose: () => void;
  entityType: string;
  entityId: string | number | null;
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
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["audit-history", entityType, entityId],
    queryFn: () =>
      entityId !== null && entityId !== undefined && String(entityId).trim() !== ""
        ? AuditService.getHistory(entityType, entityId)
        : Promise.resolve([]),
    enabled: open && entityId !== null && entityId !== undefined,
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="ki-portal max-h-[85vh] max-w-2xl rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-5 w-5" />
            Historial de {labelEntityType(entityType)}
          </DialogTitle>
          {entityDescription && (
            <p className="type-meta">{entityDescription}</p>
          )}
        </DialogHeader>

        <ScrollArea className="max-h-[60vh] pr-4">
          {isLoading ? (
            <div className="text-center py-8 text-muted-foreground">Cargando historial...</div>
          ) : isError ? (
            <div className="space-y-3 py-8 text-center text-sm text-destructive">
              <p>{error instanceof Error ? error.message : "No se pudo cargar el historial"}</p>
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                <RefreshCw className="h-4 w-4 mr-2" /> Reintentar
              </Button>
            </div>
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
                  const changes = getAuditChanges(entry);
                  return (
                    <div key={entry.id} className="relative flex gap-3 pl-10">
                      <div className="absolute left-0 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-background border">
                        {icon}
                      </div>
                      <div className="flex-1 border rounded-lg p-3 bg-card">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline">{labelAction(entry.action)}</Badge>
                            <span className="text-sm font-medium">{entry.username}</span>
                            <span className="text-xs text-muted-foreground">
                              {labelRole(entry.user_role)}
                            </span>
                            <Badge variant={SEVERITY_VARIANT[entry.severity]}>
                              {labelSeverity(entry.severity)}
                            </Badge>
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {format(new Date(entry.timestamp), "d MMM HH:mm", { locale: es })}
                          </span>
                        </div>

                        <p className="text-sm">{describeAuditEntry(entry)}</p>

                        {entry.change_reason && (
                          <p className="type-meta mt-1">
                            {entry.change_reason}
                          </p>
                        )}

                        {changes.length > 0 && (
                          <div className="space-y-1 mt-2">
                            {changes.map((change, i) => (
                              <div
                                key={`${change.field}-${i}`}
                                className="rounded border-l-2 border-blue-300 bg-muted/30 px-2 py-1 text-xs"
                              >
                                <div className="font-semibold">{labelField(change.field)}</div>
                                <div className="flex flex-wrap items-center gap-1">
                                  <span className="text-red-700 line-through">
                                    {formatAuditValue(change.field, change.oldValue)}
                                  </span>
                                  <ArrowRight className="inline h-3 w-3 text-muted-foreground" />
                                  <span className="text-green-700">
                                    {formatAuditValue(change.field, change.newValue)}
                                  </span>
                                </div>
                              </div>
                            ))}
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
