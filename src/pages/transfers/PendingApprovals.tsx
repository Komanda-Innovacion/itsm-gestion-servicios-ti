import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Inbox, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { transferService, TransferError } from "@/services/transferService";
import { useAuth } from "@/contexts/AuthContext";
import TransferStatusBadge from "@/components/transfers/TransferStatusBadge";
import { UrgencyBadge } from "@/components/transfers/TransferTypeBadge";
import { PendingApprovalItem } from "@/types/transfers";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import { cn } from "@/lib/utils";

type Decision = "approve" | "reject";

export default function PendingApprovals() {
  const { isAdmin } = useAuth();
  const [target, setTarget] = useState<{
    transfer: PendingApprovalItem;
    decision: Decision;
  } | null>(null);
  const [comment, setComment] = useState("");
  const [processing, setProcessing] = useState(false);
  const { page, pageSize, setPage, setPageSize } = usePaginationState({
    storageKey: "pending_approvals_page_size",
  });

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["pendingApprovals", page, pageSize],
    queryFn: () => transferService.getPendingApprovals({ page, pageSize }),
    refetchInterval: 60000,
  });

  const approvals = data?.data ?? [];
  const totalCount = data?.totalCount ?? 0;
  const totalPages = data?.totalPages ?? 0;

  const handleDecision = async () => {
    if (!target) return;
    if (target.decision === "reject" && comment.trim().length < 5) {
      toast.error("Indica el motivo del rechazo (mínimo 5 caracteres).");
      return;
    }
    setProcessing(true);
    try {
      if (target.decision === "approve") {
        await transferService.approveTransfer(target.transfer.id, comment.trim() || undefined);
        toast.success(`Transferencia ${target.transfer.transfer_number} aprobada.`);
      } else {
        await transferService.rejectTransfer(target.transfer.id, comment.trim());
        toast.success(`Transferencia ${target.transfer.transfer_number} rechazada.`);
      }
      setTarget(null);
      setComment("");
      refetch();
    } catch (err) {
      toast.error(err instanceof TransferError ? err.message : "Error inesperado.");
    } finally {
      setProcessing(false);
    }
  };

  const elapsedLabel = (hours: number) => {
    if (hours < 1) return "menos de 1h";
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    const rem = hours % 24;
    return `${days}d ${rem}h`;
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Inbox className="h-7 w-7 text-primary" />
          Aprobaciones Pendientes
        </h1>
        <p className="text-muted-foreground">
          Transferencias que requieren tu autorización, ordenadas por urgencia
        </p>
      </div>

      {!isAdmin ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            Solo los administradores pueden aprobar transferencias.
          </CardContent>
        </Card>
      ) : isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : data && approvals.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <p className="mt-3 font-medium">No hay transferencias pendientes de aprobación</p>
            <p className="text-sm text-muted-foreground">
              Se verifican automáticamente cada minuto.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {(approvals ?? []).map((transfer) => (
            <Card
              key={transfer.id}
              className={cn(
                transfer.status === "ESCALADA" &&
                  "border-red-600/50 bg-red-50/40 dark:bg-red-950/20",
              )}
            >
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold">{transfer.transfer_number}</span>
                    <TransferStatusBadge status={transfer.status} />
                    <UrgencyBadge urgency={transfer.urgency_level} />
                  </div>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 text-sm font-semibold",
                      transfer.is_escalated
                        ? "text-red-700"
                        : transfer.elapsed_hours >= 12
                          ? "text-amber-600"
                          : "text-muted-foreground",
                    )}
                  >
                    <AlertTriangle className="h-4 w-4" />
                    {transfer.is_escalated ? "Escalada" : "Espera"}:{" "}
                    {elapsedLabel(transfer.elapsed_hours)}
                  </span>
                </div>
                <CardDescription className="line-clamp-2">{transfer.reason}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-1 text-sm text-muted-foreground sm:grid-cols-3 mb-4">
                  <p className="truncate">Activo: {transfer.asset_description}</p>
                  <p className="truncate">
                    {transfer.from_business_unit_name} → {transfer.to_business_unit_name}
                  </p>
                  <p>Solicitante: {transfer.requested_by_name}</p>
                </div>
                <div className="flex gap-2">
                  <Button onClick={() => setTarget({ transfer, decision: "approve" })}>
                    <CheckCircle2 className="mr-1.5 h-4 w-4" /> Aprobar
                  </Button>
                  <Button
                    variant="outline"
                    className="text-red-600"
                    onClick={() => setTarget({ transfer, decision: "reject" })}
                  >
                    <XCircle className="mr-1.5 h-4 w-4" /> Rechazar
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {isAdmin && !isLoading && totalCount > 0 && (
        <Card>
          <CardContent className="p-4">
            <DataPagination
              currentPage={page}
              totalPages={totalPages}
              totalCount={totalCount}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="aprobaciones"
            />
          </CardContent>
        </Card>
      )}

      <Dialog open={!!target} onOpenChange={(open) => !open && setTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {target?.decision === "approve" ? "Aprobar transferencia" : "Rechazar transferencia"}
            </DialogTitle>
            <DialogDescription>
              {target?.transfer.transfer_number} · {target?.transfer.asset_description}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                target?.decision === "approve"
                  ? "Comentario de aprobación (opcional)"
                  : "Motivo del rechazo (obligatorio)"
              }
              className="min-h-[90px]"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setTarget(null)} disabled={processing}>
                Cancelar
              </Button>
              <Button
                variant={target?.decision === "reject" ? "destructive" : "default"}
                onClick={handleDecision}
                disabled={processing}
              >
                {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Confirmar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
