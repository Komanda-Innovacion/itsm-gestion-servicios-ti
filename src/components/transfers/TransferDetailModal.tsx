import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowRight,
  Download,
  CheckCircle2,
  XCircle,
  Truck,
  Ban,
  Paperclip,
  User,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { transferService, TransferError } from "@/services/transferService";
import TransferStatusBadge from "@/components/transfers/TransferStatusBadge";
import TransferTypeBadge from "@/components/transfers/TransferTypeBadge";
import { TransferTimeline } from "@/components/transfers/TransferTimeline";
import { UrgencyBadge } from "@/components/transfers/TransferTypeBadge";
import { AssetTransfer, TransferWithRelations } from "@/types/transfers";

type ActionKind = "approve" | "reject" | "execute" | "confirm" | "cancel" | null;

interface TransferDetailModalProps {
  transferId: string | null;
  onClose: () => void;
}

const ACTION_LABELS: Record<NonNullable<ActionKind>, string> = {
  approve: "Aprobar",
  reject: "Rechazar",
  execute: "Ejecutar movimiento",
  confirm: "Confirmar recepción",
  cancel: "Cancelar",
};

const ACTION_PROMPTS: Record<NonNullable<ActionKind>, string> = {
  approve: "Comentario de aprobación (opcional)",
  reject: "Motivo del rechazo",
  execute: "Notas del movimiento (opcional)",
  confirm: "Nombre del custodio que recibe / firma",
  cancel: "Motivo de la cancelación",
};

function EvidenceFileRow({ file }: { file: { file_path: string; file_name: string } }) {
  const [downloading, setDownloading] = useState(false);
  const handleDownload = async () => {
    setDownloading(true);
    try {
      const { data } = await supabase.storage
        .from("transfer-evidence")
        .createSignedUrl(file.file_path, 3600);
      if (data?.signedUrl) {
        window.open(data.signedUrl, "_blank");
      }
    } catch {
      toast.error("No se pudo descargar el archivo.");
    } finally {
      setDownloading(false);
    }
  };
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <Paperclip className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="truncate text-sm">{file.file_name}</span>
      </div>
      <Button variant="ghost" size="sm" onClick={handleDownload} disabled={downloading}>
        <Download className="h-4 w-4" />
      </Button>
    </div>
  );
}

function ActionDialog({
  kind,
  transfer,
  onCancel,
  onDone,
}: {
  kind: NonNullable<ActionKind>;
  transfer: AssetTransfer;
  onCancel: () => void;
  onDone: (message?: string) => void;
}) {
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);

  const required = kind === "reject" || kind === "cancel";

  const run = async () => {
    if (required && value.trim().length < 5) {
      toast.error("Este campo es obligatorio (mínimo 5 caracteres).");
      return;
    }
    setLoading(true);
    try {
      onDone(value.trim());
    } catch (err) {
      toast.error(err instanceof TransferError ? err.message : "Error inesperado.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={() => onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{ACTION_LABELS[kind]}</DialogTitle>
          <DialogDescription>
            {transfer.transfer_number} · {transfer.asset_description}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={ACTION_PROMPTS[kind]}
            className="min-h-[90px]"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onCancel} disabled={loading}>
              Cancelar
            </Button>
            <Button onClick={run} disabled={loading}>
              {loading ? "Procesando..." : ACTION_LABELS[kind]}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function TransferDetailModal({ transferId, onClose }: TransferDetailModalProps) {
  const queryClient = useQueryClient();
  const { isAdmin, isTechnician } = useAuth();
  const [action, setAction] = useState<ActionKind>(null);

  const { data: transfer, isLoading } = useQuery({
    queryKey: ["transfer", transferId],
    queryFn: () => transferService.getById(transferId!),
    enabled: !!transferId,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["transfers"] });
    queryClient.invalidateQueries({ queryKey: ["transfer"] });
    queryClient.invalidateQueries({ queryKey: ["transferStats"] });
    queryClient.invalidateQueries({ queryKey: ["pendingApprovals"] });
  };

  const canApprove =
    isAdmin && ["PENDIENTE_APROBACION", "ESCALADA"].includes(transfer?.status ?? "");
  const canExecute = (isAdmin || isTechnician) && transfer?.status === "APROBADA";
  const canConfirm = transfer?.status === "EN_TRANSITO";
  const canCancel = !["COMPLETADA", "CANCELADA", "RECHAZADA"].includes(transfer?.status ?? "");

  const runAction = async (kind: NonNullable<ActionKind>, message: string) => {
    if (!transfer) return;
    try {
      switch (kind) {
        case "approve":
          await transferService.approveTransfer(transfer.id, message);
          toast.success("Transferencia aprobada.");
          break;
        case "reject":
          await transferService.rejectTransfer(transfer.id, message);
          toast.success("Transferencia rechazada.");
          break;
        case "execute":
          await transferService.executeTransfer(transfer.id);
          toast.success("Movimiento ejecutado, activo en tránsito.");
          break;
        case "confirm":
          await transferService.confirmReception(transfer.id, message || "Recepción confirmada");
          toast.success("Recepción confirmada. Transferencia completada.");
          break;
        case "cancel":
          await transferService.cancelTransfer(transfer.id, message);
          toast.success("Transferencia cancelada.");
          break;
      }
      setAction(null);
      invalidate();
    } catch (err) {
      toast.error(err instanceof TransferError ? err.message : "Error inesperado.");
    }
  };

  return (
    <Dialog open={!!transferId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto max-w-3xl">
        {isLoading || !transfer ? (
          <div className="space-y-4 p-4">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-3">
                <span className="font-mono">{transfer.transfer_number}</span>
                <TransferStatusBadge status={transfer.status} />
                <UrgencyBadge urgency={transfer.urgency_level} />
              </DialogTitle>
              <DialogDescription>{transfer.asset_description}</DialogDescription>
            </DialogHeader>

            <div className="space-y-6">
              {/* Ruta */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-border/60 bg-background p-4">
                  <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">
                    Origen
                  </p>
                  <p className="text-sm font-medium">{transfer.from_business_unit_name}</p>
                  {transfer.from_location && (
                    <p className="text-xs text-muted-foreground">{transfer.from_location}</p>
                  )}
                  {transfer.from_custodian_name && (
                    <p className="mt-1 text-xs text-muted-foreground inline-flex items-center gap-1">
                      <User className="h-3 w-3" /> {transfer.from_custodian_name}
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-center text-muted-foreground sm:justify-start">
                  <ArrowRight className="h-5 w-5" />
                </div>
                <div className="rounded-xl border border-border/60 bg-primary/5 p-4 sm:col-span-2">
                  <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">
                    Destino
                  </p>
                  <p className="text-sm font-medium">{transfer.to_business_unit_name}</p>
                  <p className="text-xs text-muted-foreground">{transfer.to_location}</p>
                  {transfer.to_custodian_name && (
                    <p className="mt-1 text-xs text-muted-foreground inline-flex items-center gap-1">
                      <User className="h-3 w-3" /> {transfer.to_custodian_name}
                    </p>
                  )}
                </div>
              </div>

              {/* Datos generales */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 text-sm">
                  <p>
                    <span className="text-muted-foreground">Tipo:</span>{" "}
                    <TransferTypeBadge type={transfer.transfer_type} />
                  </p>
                  <p>
                    <span className="text-muted-foreground">Solicitante:</span>{" "}
                    {transfer.requested_by_name}
                  </p>
                  <p>
                    <span className="text-muted-foreground">Fecha solicitud:</span>{" "}
                    {format(new Date(transfer.request_date), "dd MMM yyyy, HH:mm", { locale: es })}
                  </p>
                  <p>
                    <span className="text-muted-foreground">Aprobaciones:</span>{" "}
                    {transfer.approvals_count}/{transfer.required_approvals}
                  </p>
                  {transfer.expected_return_date && (
                    <p>
                      <span className="text-muted-foreground">Retorno esperado:</span>{" "}
                      {format(new Date(transfer.expected_return_date), "dd/MM/yyyy", {
                        locale: es,
                      })}
                    </p>
                  )}
                  {transfer.effective_date && (
                    <p>
                      <span className="text-muted-foreground">Fecha efectiva:</span>{" "}
                      {format(new Date(transfer.effective_date), "dd MMM yyyy, HH:mm", {
                        locale: es,
                      })}
                    </p>
                  )}
                  {transfer.completed_date && (
                    <p>
                      <span className="text-muted-foreground">Completada:</span>{" "}
                      {format(new Date(transfer.completed_date), "dd MMM yyyy, HH:mm", {
                        locale: es,
                      })}
                    </p>
                  )}
                  {transfer.cancel_reason && (
                    <p>
                      <span className="text-muted-foreground">Cancelación:</span>{" "}
                      {transfer.cancel_reason}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5 text-sm">
                  <p className="font-medium flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" /> Motivo
                  </p>
                  <p className="text-muted-foreground whitespace-pre-wrap rounded-lg border border-border/60 bg-background p-3">
                    {transfer.reason}
                  </p>
                </div>
              </div>

              {/* Aprobaciones registradas */}
              {transfer.approvals && transfer.approvals.length > 0 && (
                <div>
                  <p className="text-sm font-semibold mb-2">Aprobaciones registradas</p>
                  <div className="space-y-2">
                    {transfer.approvals.map((approval) => (
                      <div
                        key={approval.id}
                        className="flex items-start gap-2 rounded-lg border border-border/60 bg-background px-3 py-2 text-sm"
                      >
                        {approval.decision === "APROBADA" ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                        )}
                        <div className="min-w-0">
                          <p className="font-medium">
                            {approval.approver_name} ·{" "}
                            <span className="text-xs text-muted-foreground">
                              {approval.decision === "APROBADA" ? "Aprobó" : "Rechazó"} ·{" "}
                              {format(new Date(approval.decided_at), "dd MMM HH:mm", {
                                locale: es,
                              })}
                            </span>
                          </p>
                          {approval.comments && (
                            <p className="text-muted-foreground">{approval.comments}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Evidencia */}
              {transfer.evidence_files && transfer.evidence_files.length > 0 && (
                <div>
                  <p className="text-sm font-semibold mb-2 flex items-center gap-1.5">
                    <Paperclip className="h-4 w-4" /> Evidencia ({transfer.evidence_files.length})
                  </p>
                  <div className="space-y-2">
                    {transfer.evidence_files.map((file, i) => (
                      <EvidenceFileRow key={`${file.file_path}-${i}`} file={file} />
                    ))}
                  </div>
                </div>
              )}

              {/* Timeline */}
              <div>
                <p className="text-sm font-semibold mb-3">Historial del flujo</p>
                <TransferTimeline events={transfer.events ?? []} />
              </div>

              {/* Acciones contextuales */}
              {(canApprove || canExecute || canConfirm || canCancel) && (
                <div className="flex flex-wrap gap-2 border-t border-border/60 pt-4">
                  {canApprove && (
                    <>
                      <Button onClick={() => setAction("approve")}>
                        <CheckCircle2 className="mr-1.5 h-4 w-4" /> Aprobar
                      </Button>
                      <Button
                        variant="outline"
                        className="text-red-600"
                        onClick={() => setAction("reject")}
                      >
                        <XCircle className="mr-1.5 h-4 w-4" /> Rechazar
                      </Button>
                    </>
                  )}
                  {canExecute && (
                    <Button onClick={() => setAction("execute")}>
                      <Truck className="mr-1.5 h-4 w-4" /> Ejecutar movimiento
                    </Button>
                  )}
                  {canConfirm && (
                    <Button onClick={() => setAction("confirm")}>
                      <CheckCircle2 className="mr-1.5 h-4 w-4" /> Confirmar recepción
                    </Button>
                  )}
                  {canCancel && (
                    <Button
                      variant="outline"
                      className="text-muted-foreground"
                      onClick={() => setAction("cancel")}
                    >
                      <Ban className="mr-1.5 h-4 w-4" /> Cancelar
                    </Button>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>

      {action && transfer && (
        <ActionDialog
          kind={action}
          transfer={transfer}
          onCancel={() => setAction(null)}
          onDone={(msg) => runAction(action, msg)}
        />
      )}
    </Dialog>
  );
}

export default TransferDetailModal;
