import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { AuditLogEntry } from "@/types/audit";

interface AuditDetailModalProps {
  entry: AuditLogEntry | null;
  onClose: () => void;
}

export function AuditDetailModal({ entry, onClose }: AuditDetailModalProps) {
  if (!entry) return null;

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Copiado al portapapeles");
  };

  const changes = entry.additional_data?.changes as
    | Array<{ field: string; old: any; new: any }>
    | undefined;

  return (
    <Dialog open={!!entry} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Detalle del evento #{entry.id}
            <Badge variant={entry.severity === "CRITICAL" ? "destructive" : "outline"}>
              {entry.severity}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {new Date(entry.timestamp).toLocaleString("es-MX")} • {entry.timezone}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-4">
            <Field
              label="Usuario"
              value={`${entry.username} (${entry.user_role})`}
              onCopy={copyToClipboard}
            />
            <Field label="ID Usuario" value={entry.user_id} onCopy={copyToClipboard} />
            <Field label="Acción" value={entry.action} onCopy={copyToClipboard} />
            <Field label="Módulo" value={entry.module} onCopy={copyToClipboard} />
            <Field
              label="Entidad"
              value={`${entry.entity_type}#${entry.entity_id ?? "—"}`}
              onCopy={copyToClipboard}
            />
            <Field
              label="Descripción"
              value={entry.entity_description ?? "—"}
              onCopy={copyToClipboard}
            />
            <Field label="IP" value={entry.user_ip ?? "—"} onCopy={copyToClipboard} />
            <Field label="Session" value={entry.session_id ?? "—"} onCopy={copyToClipboard} />
            <Field
              label="Correlación"
              value={entry.correlation_id ?? "—"}
              onCopy={copyToClipboard}
            />
            <Field
              label="Versión app"
              value={entry.application_version ?? "—"}
              onCopy={copyToClipboard}
            />
          </div>

          {entry.field_name && (
            <div className="border rounded p-3">
              <div className="text-xs font-semibold text-muted-foreground mb-1">
                Campo modificado
              </div>
              <div className="font-mono">{entry.field_name}</div>
            </div>
          )}

          {entry.old_value !== null && entry.old_value !== undefined && (
            <div className="border border-red-200 rounded p-3 bg-red-50">
              <div className="text-xs font-semibold text-red-700 mb-1">Valor anterior</div>
              <pre className="font-mono text-xs whitespace-pre-wrap break-all">
                {entry.old_value}
              </pre>
            </div>
          )}

          {entry.new_value !== null && entry.new_value !== undefined && (
            <div className="border border-green-200 rounded p-3 bg-green-50">
              <div className="text-xs font-semibold text-green-700 mb-1">Valor nuevo</div>
              <pre className="font-mono text-xs whitespace-pre-wrap break-all">
                {entry.new_value}
              </pre>
            </div>
          )}

          {changes && changes.length > 0 && (
            <div className="border rounded p-3">
              <div className="text-xs font-semibold text-muted-foreground mb-2">
                Cambios detectados ({changes.length})
              </div>
              <div className="space-y-2">
                {changes.map((c, i) => (
                  <div key={i} className="text-xs font-mono border-l-2 border-blue-400 pl-2">
                    <div className="font-semibold">{c.field}</div>
                    <div className="text-red-600 line-through">{JSON.stringify(c.old)}</div>
                    <div className="text-green-600">{JSON.stringify(c.new)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {entry.change_reason && (
            <div className="border rounded p-3">
              <div className="text-xs font-semibold text-muted-foreground mb-1">
                Razón del cambio
              </div>
              <div>{entry.change_reason}</div>
            </div>
          )}

          {entry.additional_data && !changes && (
            <div className="border rounded p-3">
              <div className="text-xs font-semibold text-muted-foreground mb-1">
                Datos adicionales
              </div>
              <pre className="font-mono text-xs whitespace-pre-wrap break-all">
                {JSON.stringify(entry.additional_data, null, 2)}
              </pre>
            </div>
          )}

          {entry.is_sensitive && (
            <div className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded p-2">
              ⚠️ Este evento contiene campos sensibles (redactados).
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  value,
  onCopy,
}: {
  label: string;
  value: any;
  onCopy: (v: string) => void;
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="text-muted-foreground min-w-[100px]">{label}:</span>
      <span className="flex-1 font-mono text-xs break-all">{String(value)}</span>
      <Button
        variant="ghost"
        size="sm"
        className="h-6 w-6 p-0"
        onClick={() => onCopy(String(value))}
      >
        <Copy className="h-3 w-3" />
      </Button>
    </div>
  );
}
