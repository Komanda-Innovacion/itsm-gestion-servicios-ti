import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown, Copy, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { AuditLogEntry } from "@/types/audit";
import {
  describeAuditEntry,
  formatAuditValue,
  getAuditChanges,
  getReadableDetails,
  labelAction,
  labelEntityType,
  labelField,
  labelModule,
  labelRole,
  labelSeverity,
} from "@/lib/auditCatalog";

interface AuditDetailModalProps {
  entry: AuditLogEntry | null;
  onClose: () => void;
}

const SEVERITY_BADGE: Record<string, "default" | "destructive" | "outline" | "secondary"> = {
  INFO: "outline",
  LOW: "outline",
  MEDIUM: "secondary",
  HIGH: "default",
  CRITICAL: "destructive",
};

export function AuditDetailModal({ entry, onClose }: AuditDetailModalProps) {
  if (!entry) return null;

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success("Copiado al portapapeles");
  };

  const changes = getAuditChanges(entry);
  const details = getReadableDetails(entry);

  return (
    <Dialog open={!!entry} onOpenChange={onClose}>
      <DialogContent className="ki-portal max-h-[85vh] max-w-3xl overflow-y-auto rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-6">
            <span>{labelAction(entry.action)}</span>
            <Badge variant={SEVERITY_BADGE[entry.severity] ?? "outline"}>
              {labelSeverity(entry.severity)}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {new Date(entry.timestamp).toLocaleString("es-MX")} · {describeAuditEntry(entry)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="font-medium">{describeAuditEntry(entry)}</p>
            <div className="mt-2 grid grid-cols-1 gap-1 text-xs text-muted-foreground sm:grid-cols-2">
              <span>
                Persona: {entry.username} ({labelRole(entry.user_role)})
              </span>
              <span>Módulo: {labelModule(entry.module)}</span>
              <span>Submódulo: {labelEntityType(entry.entity_type)}</span>
              <span>Severidad: {labelSeverity(entry.severity)}</span>
            </div>
          </div>

          {changes.length > 0 && (
            <div className="rounded-lg border p-3">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Cambios realizados
              </div>
              <div className="space-y-3">
                {changes.map((change, index) => (
                  <div key={`${change.field}-${index}`} className="border-l-2 border-indigo-400 pl-3">
                    <div className="font-medium">{labelField(change.field)}</div>
                    <div className="mt-1 grid gap-1 sm:grid-cols-2">
                      <div className="rounded bg-rose-500/10 p-2 text-rose-300">
                        <div className="text-[11px] font-semibold uppercase text-rose-400">Antes</div>
                        <div className="whitespace-pre-wrap break-words">
                          {formatAuditValue(change.field, change.oldValue)}
                        </div>
                      </div>
                      <div className="rounded bg-emerald-500/10 p-2 text-emerald-300">
                        <div className="text-[11px] font-semibold uppercase text-emerald-400">Después</div>
                        <div className="whitespace-pre-wrap break-words">
                          {formatAuditValue(change.field, change.newValue)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {entry.change_reason && (
            <div className="rounded-lg border p-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Motivo o descripción del cambio
              </div>
              <div className="mt-1 whitespace-pre-wrap break-words">{entry.change_reason}</div>
            </div>
          )}

          {entry.field_name && changes.length === 0 && (
            <div className="rounded-lg border p-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Campo involucrado
              </div>
              <div className="mt-1 font-medium">{labelField(entry.field_name)}</div>
              {entry.old_value !== null && entry.old_value !== undefined && (
                <div className="mt-2 whitespace-pre-wrap break-words rounded bg-rose-500/10 p-2 text-rose-300">
                  Antes: {formatAuditValue(entry.field_name, entry.old_value)}
                </div>
              )}
              {entry.new_value !== null && entry.new_value !== undefined && (
                <div className="mt-1 whitespace-pre-wrap break-words rounded bg-emerald-500/10 p-2 text-emerald-300">
                  Después: {formatAuditValue(entry.field_name, entry.new_value)}
                </div>
              )}
            </div>
          )}

          {details.length > 0 && (
            <div className="rounded-lg border p-3">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Datos del evento
              </div>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                {details.map((detail) => (
                  <div key={detail.key} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{detail.label}</dt>
                    <dd className="whitespace-pre-wrap break-words font-medium">
                      {detail.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {entry.is_sensitive && (
            <div className="flex items-start gap-2 rounded border border-amber-500/20 bg-amber-500/10 p-2 text-xs text-amber-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Este evento contiene campos sensibles que se muestran redactados por seguridad.</span>
            </div>
          )}

          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm" className="gap-2 px-0 text-muted-foreground">
                <ChevronDown className="h-4 w-4" />
                Ver información técnica
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-2 rounded-lg border bg-muted/20 p-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <TechnicalField label="Identificador del evento" value={String(entry.id)} onCopy={copyToClipboard} />
                <TechnicalField label="Registro" value={labelEntityType(entry.entity_type)} onCopy={copyToClipboard} />
                <TechnicalField
                  label="Referencia interna"
                  value={`${entry.entity_type}#${entry.entity_id ?? "sin referencia"}`}
                  onCopy={copyToClipboard}
                />
                <TechnicalField
                  label="Identificador de la persona"
                  value={`${entry.user_id} · ${entry.session_id ?? "sin sesión"}`}
                  onCopy={copyToClipboard}
                />
                <TechnicalField label="Dirección IP" value={entry.user_ip ?? "No registrada"} onCopy={copyToClipboard} />
                <TechnicalField
                  label="Navegador o cliente"
                  value={entry.user_agent ?? "No registrado"}
                  onCopy={copyToClipboard}
                />
                <TechnicalField
                  label="Correlación"
                  value={entry.correlation_id ?? "Sin correlación"}
                  onCopy={copyToClipboard}
                />
                <TechnicalField
                  label="Versión de la aplicación"
                  value={entry.application_version ?? "No registrada"}
                  onCopy={copyToClipboard}
                />
                <TechnicalField
                  label="Zona horaria"
                  value={entry.timezone ?? "No registrada"}
                  onCopy={copyToClipboard}
                />
                <TechnicalField
                  label="Código de acción"
                  value={entry.action}
                  onCopy={copyToClipboard}
                />
                <TechnicalField
                  label="Código de módulo"
                  value={entry.module}
                  onCopy={copyToClipboard}
                />
                <TechnicalField
                  label="Nivel de severidad"
                  value={entry.severity}
                  onCopy={copyToClipboard}
                />
              </div>
              {entry.additional_data && (
                <div className="mt-3">
                  <div className="mb-1 text-xs font-semibold text-muted-foreground">
                    Datos adicionales completos
                  </div>
                  <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded bg-background p-2 font-mono text-xs">
                    {JSON.stringify(entry.additional_data, null, 2)}
                  </pre>
                </div>
              )}
              {(entry.old_value || entry.new_value) && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {entry.old_value && (
                    <div>
                      <div className="mb-1 text-xs font-semibold text-muted-foreground">Valor anterior completo</div>
                      <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all rounded bg-background p-2 font-mono text-xs">
                        {entry.old_value}
                      </pre>
                    </div>
                  )}
                  {entry.new_value && (
                    <div>
                      <div className="mb-1 text-xs font-semibold text-muted-foreground">Valor nuevo completo</div>
                      <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all rounded bg-background p-2 font-mono text-xs">
                        {entry.new_value}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </CollapsibleContent>
          </Collapsible>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TechnicalField({
  label,
  value,
  onCopy,
}: {
  label: string;
  value: string;
  onCopy: (v: string) => void;
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="min-w-[140px] text-xs text-muted-foreground">{label}:</span>
      <span className="flex-1 break-all font-mono text-xs">{value}</span>
      <Button
        variant="ghost"
        size="sm"
        className="h-6 w-6 p-0"
        onClick={() => onCopy(value)}
        aria-label={`Copiar ${label}`}
      >
        <Copy className="h-3 w-3" />
      </Button>
    </div>
  );
}
