/**
 * VaultAccessDialog — Administradores con acceso a la bóveda.
 * Cada admin descifra con su propia contraseña maestra.
 * Revocar marca `rotation_required`: la UI que llama debe ofrecer rotar.
 */
import { useEffect, useState } from "react";
import { ShieldAlert, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useAuditLog } from "@/hooks/useAuditLog";
import {
  deleteEnvelope,
  listAdminUsers,
  listEnvelopes,
  setRotationRequired,
} from "@/services/passwordVaultService";
import { initialsOf } from "./vault-tokens";
import { cn } from "@/lib/utils";
import {
  VAULT_BUTTON_OUTLINE,
  VAULT_DIALOG_CONTENT,
  VAULT_DIALOG_DESCRIPTION,
  VAULT_DIALOG_FOOTER,
  VAULT_DIALOG_HEADER,
  VAULT_DIALOG_TITLE,
} from "./vaultStyles";

interface AdminEntry {
  user_id: string;
  created_at: string;
  email: string;
  full_name: string | null;
  isSelf: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  vaultId: string;
  onRevoked?: () => void;
}

export default function VaultAccessDialog({ open, onClose, vaultId, onRevoked }: Props) {
  const { user } = useAuth();
  const { log } = useAuditLog();
  const [loading, setLoading] = useState(false);
  const [entries, setEntries] = useState<AdminEntry[]>([]);
  const [revoking, setRevoking] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !vaultId) return;
    setLoading(true);
    Promise.all([listEnvelopes(vaultId), listAdminUsers()])
      .then(([env, adm]) => {
        setEntries(
          env.map((e) => {
            const admin = adm.find((a) => a.id === e.user_id);
            return {
              user_id: e.user_id,
              created_at: e.created_at,
              email: admin?.email ?? "",
              full_name: admin?.full_name ?? null,
              isSelf: e.user_id === user?.id,
            };
          }),
        );
      })
      .catch(() => toast.error("No se pudieron cargar los accesos"))
      .finally(() => setLoading(false));
  }, [open, vaultId, user?.id]);

  const revoke = async (targetUserId: string, targetLabel: string) => {
    if (targetUserId === user?.id) {
      toast.error("No puedes revocar tu propio acceso desde aquí.");
      return;
    }
    setRevoking(targetUserId);
    try {
      await deleteEnvelope(vaultId, targetUserId);
      await setRotationRequired(vaultId, true);
      await log({
        action: "DELETE",
        module: "password_vault",
        entity_type: "vault_envelope",
        entity_description: `Acceso revocado a ${targetLabel}. Se requiere rotación.`,
        severity: "CRITICAL",
        is_sensitive: true,
      }).catch(() => null);
      toast.success("Acceso revocado. Rota la clave cuanto antes.");
      setEntries((prev) => prev.filter((e) => e.user_id !== targetUserId));
      onRevoked?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo revocar");
    } finally {
      setRevoking(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className={cn(VAULT_DIALOG_CONTENT, "max-w-lg")}>
        <DialogHeader className={VAULT_DIALOG_HEADER}>
          <DialogTitle className={VAULT_DIALOG_TITLE}>Administradores con acceso</DialogTitle>
          <DialogDescription
            className={cn(
              VAULT_DIALOG_DESCRIPTION,
              "w-full max-w-full whitespace-normal break-words leading-relaxed",
            )}
          >
            Cada uno descifra con su propia contraseña maestra. Al revocar, rota la clave para que
            su copia deje de servir.
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="space-y-2" aria-label="Cargando accesos">
            <Skeleton className="h-14 w-full rounded-xl bg-white/[0.06]" />
            <Skeleton className="h-14 w-full rounded-xl bg-white/[0.06]" />
          </div>
        ) : entries.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/[0.08] p-6 text-center text-xs text-slate-400">
            Sin accesos registrados.
          </p>
        ) : (
          <div>
            <p className="mb-2 text-xs font-medium text-slate-400">
              {entries.length} {entries.length === 1 ? "administrador" : "administradores"}
            </p>
            <ul className="max-h-[40vh] space-y-2 overflow-y-auto pr-1">
              {entries.map((e) => {
                const displayName = e.full_name?.trim() || e.email || "Administrador";
                const showEmailBesideName = Boolean(e.full_name?.trim() && e.email);
                return (
                  <li
                    key={e.user_id}
                    className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 transition-colors hover:bg-white/[0.04]"
                  >
                    <Avatar className="h-9 w-9 shrink-0 border border-indigo-500/20">
                      <AvatarFallback className="bg-indigo-500/10 text-xs font-semibold text-indigo-300">
                        {initialsOf(e.full_name, e.email)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-slate-100">
                        <span className="min-w-0 break-words">{displayName}</span>
                        {showEmailBesideName && (
                          <>
                            <span aria-hidden className="text-slate-600">
                              ·
                            </span>
                            <span className="min-w-0 break-all text-xs font-normal text-slate-400">
                              {e.email}
                            </span>
                          </>
                        )}
                        {e.isSelf && (
                          <Badge
                            variant="secondary"
                            className="shrink-0 border border-white/10 bg-white/[0.06] text-[10px] text-slate-300"
                          >
                            Tú
                          </Badge>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Acceso desde {new Date(e.created_at).toLocaleDateString("es-MX")}
                      </p>
                    </div>
                    {!e.isSelf && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="shrink-0 gap-1.5 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                        disabled={revoking === e.user_id}
                        onClick={() => revoke(e.user_id, e.email || displayName)}
                      >
                        <UserX className="h-3.5 w-3.5" />
                        {revoking === e.user_id ? "Revocando…" : "Revocar"}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              Tras revocar, usa «Rotar clave» para re-cifrar todos los secretos con una DEK nueva.
            </p>
          </div>
        )}
        <DialogFooter className={VAULT_DIALOG_FOOTER}>
          <Button variant="outline" className={VAULT_BUTTON_OUTLINE} onClick={onClose}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
