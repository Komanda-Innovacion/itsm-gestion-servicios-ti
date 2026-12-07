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
              email: admin?.email ?? e.user_id,
              full_name: admin?.full_name ?? null,
              isSelf: e.user_id === user?.id,
            };
          }),
        );
      })
      .catch(() => toast.error("No se pudieron cargar los accesos"))
      .finally(() => setLoading(false));
  }, [open, vaultId, user?.id]);

  const revoke = async (targetUserId: string, targetEmail: string) => {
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
        entity_description: `Acceso revocado a ${targetEmail}. Se requiere rotación.`,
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
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Administradores con acceso</DialogTitle>
          <DialogDescription>
            Cada uno descifra con su propia contraseña maestra. Al revocar, rota la clave para que
            su copia deje de servir.
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="space-y-2" aria-label="Cargando accesos">
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
          </div>
        ) : entries.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            Sin accesos registrados.
          </p>
        ) : (
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {entries.length} {entries.length === 1 ? "administrador" : "administradores"}
            </p>
            <ul className="max-h-[40vh] space-y-2 overflow-y-auto pr-1">
              {entries.map((e) => (
                <li
                  key={e.user_id}
                  className="flex items-center gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/40"
                >
                  <Avatar className="h-9 w-9">
                    <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                      {initialsOf(e.full_name, e.email)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate text-sm font-medium">
                      <span className="truncate">{e.full_name ?? e.email}</span>
                      {e.isSelf && (
                        <Badge variant="secondary" className="shrink-0 text-[10px]">
                          Tú
                        </Badge>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {e.email} · desde {new Date(e.created_at).toLocaleDateString("es-MX")}
                    </p>
                  </div>
                  {!e.isSelf && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0 gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      disabled={revoking === e.user_id}
                      onClick={() => revoke(e.user_id, e.email)}
                    >
                      <UserX className="h-3.5 w-3.5" />
                      {revoking === e.user_id ? "Revocando…" : "Revocar"}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              Tras revocar, usa «Rotar clave» para re-cifrar todos los secretos con una DEK nueva.
            </p>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
