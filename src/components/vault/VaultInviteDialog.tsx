/**
 * VaultInviteDialog — Un admin desbloqueado otorga acceso a otro admin.
 * El código de un solo uso se entrega FUERA del sistema (48 h de vigencia).
 */
import { useEffect, useMemo, useState } from "react";
import { Search, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { toast } from "sonner";
import { createInviteCode } from "@/contexts/VaultContext";
import {
  VAULT_PBKDF2_ITERATIONS,
  deriveKEK,
  generateSaltB64,
  wrapDEK,
} from "@/services/vaultCryptoService";
import { createInvite, listAdminUsers } from "@/services/passwordVaultService";
import { useAuditLog } from "@/hooks/useAuditLog";
import { useAuth } from "@/contexts/AuthContext";
import { initialsOf } from "./vault-tokens";
import { cn } from "@/lib/utils";
import {
  VAULT_BUTTON_OUTLINE,
  VAULT_BUTTON_PRIMARY,
  VAULT_DIALOG_CONTENT,
  VAULT_DIALOG_DESCRIPTION,
  VAULT_DIALOG_FOOTER,
  VAULT_DIALOG_HEADER,
  VAULT_DIALOG_TITLE,
  VAULT_INPUT,
  VAULT_SELECT_CONTENT,
  VAULT_SELECT_ITEM,
  VAULT_SELECT_TRIGGER,
} from "./vaultStyles";

interface Props {
  open: boolean;
  onClose: () => void;
  dek: CryptoKey | null;
  vaultId: string;
  occupiedUserIds: string[];
  onDone: () => void;
}

interface AdminOption {
  id: string;
  email: string;
  full_name: string | null;
}

export default function VaultInviteDialog({
  open,
  onClose,
  dek,
  vaultId,
  occupiedUserIds,
  onDone,
}: Props) {
  const { user } = useAuth();
  const { log } = useAuditLog();
  const [admins, setAdmins] = useState<AdminOption[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCode(null);
    setSelected("");
    setFilter("");
    setLoadingAdmins(true);
    listAdminUsers()
      .then((all) =>
        setAdmins(all.filter((a) => a.id !== user?.id && !occupiedUserIds.includes(a.id))),
      )
      .catch(() => toast.error("No se pudieron listar los administradores"))
      .finally(() => setLoadingAdmins(false));
  }, [open, user?.id, occupiedUserIds]);

  const visibleAdmins = useMemo(() => {
    const term = filter.trim().toLowerCase();
    if (!term) return admins;
    return admins.filter(
      (a) =>
        a.email.toLowerCase().includes(term) || (a.full_name ?? "").toLowerCase().includes(term),
    );
  }, [admins, filter]);

  const selectedAdmin = admins.find((a) => a.id === selected);

  const handleInvite = async () => {
    if (!selected || !dek || !user) return;
    setBusy(true);
    try {
      const inviteCode = createInviteCode();
      const salt = generateSaltB64();
      const kek = await deriveKEK(inviteCode, salt, VAULT_PBKDF2_ITERATIONS);
      const wrapped = await wrapDEK(dek, kek);
      await createInvite({
        vault_id: vaultId,
        invited_user_id: selected,
        wrapped_dek: wrapped,
        salt,
        iterations: VAULT_PBKDF2_ITERATIONS,
        created_by: user.id,
      });
      setCode(inviteCode);
      const target = admins.find((a) => a.id === selected);
      await log({
        action: "SHARE",
        module: "password_vault",
        entity_type: "vault_invite",
        entity_description: `Acceso otorgado a ${target?.email ?? selected}`,
        severity: "HIGH",
        is_sensitive: true,
      }).catch(() => null);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo crear la invitación");
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    if (!code) return;
    await navigator.clipboard.writeText(code);
    toast.success("Código copiado. Entrégalo por un canal seguro");
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className={cn(VAULT_DIALOG_CONTENT, "max-w-md")}>
        <DialogHeader className={VAULT_DIALOG_HEADER}>
          <DialogTitle className={cn(VAULT_DIALOG_TITLE, "flex items-center gap-2")}>
            <UserPlus className="h-5 w-5 text-indigo-400" /> Invitar administrador
          </DialogTitle>
          <DialogDescription className={VAULT_DIALOG_DESCRIPTION}>
            El invitado definirá su propia contraseña maestra. El código caduca en 48 horas y se
            muestra una sola vez.
          </DialogDescription>
        </DialogHeader>

        {code ? (
          <div className="space-y-4">
            <Alert className="border-white/[0.08] bg-white/[0.03] text-slate-300">
              <AlertDescription>
                Comparte este código <strong className="text-slate-100">fuera del sistema</strong>{" "}
                (en persona o canal verificado). Se muestra una sola vez.
              </AlertDescription>
            </Alert>
            <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0B0E14] p-3">
              <code className="flex-1 break-all font-mono text-sm tabular-nums text-slate-100">
                {code}
              </code>
              <CopyButton
                variant="outline"
                size="icon"
                className={VAULT_BUTTON_OUTLINE}
                onCopy={copyCode}
                feedbackMs={3000}
                title="Copiar código"
                aria-label="Copiar código de invitación"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {admins.length > 4 && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <Input
                  placeholder="Filtrar por nombre o correo…"
                  className={cn(VAULT_INPUT, "pl-9")}
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  aria-label="Filtrar administradores"
                />
              </div>
            )}
            <Select value={selected} onValueChange={setSelected} disabled={loadingAdmins}>
              <SelectTrigger className={VAULT_SELECT_TRIGGER} aria-label="Seleccionar administrador">
                <SelectValue
                  placeholder={
                    loadingAdmins ? "Cargando administradores…" : "Selecciona un administrador"
                  }
                />
              </SelectTrigger>
              <SelectContent className={VAULT_SELECT_CONTENT}>
                {visibleAdmins.map((a) => (
                  <SelectItem key={a.id} value={a.id} className={VAULT_SELECT_ITEM}>
                    {a.full_name ? `${a.full_name} (${a.email})` : a.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedAdmin && (
              <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <Avatar className="h-9 w-9 shrink-0 border border-indigo-500/20">
                  <AvatarFallback className="bg-indigo-500/10 text-xs font-semibold text-indigo-300">
                    {initialsOf(selectedAdmin.full_name, selectedAdmin.email)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-100">
                    {selectedAdmin.full_name ?? selectedAdmin.email}
                  </p>
                  <p className="truncate text-xs text-slate-400">{selectedAdmin.email}</p>
                </div>
              </div>
            )}
            {!loadingAdmins && admins.length === 0 && (
              <p className="rounded-xl border border-dashed border-white/[0.08] p-4 text-center text-xs text-slate-400">
                No hay administradores pendientes de acceso.
              </p>
            )}
            {!loadingAdmins && admins.length > 0 && visibleAdmins.length === 0 && (
              <p className="text-xs text-slate-400">Sin coincidencias para «{filter}».</p>
            )}
          </div>
        )}

        <DialogFooter className={VAULT_DIALOG_FOOTER}>
          <Button variant="outline" className={VAULT_BUTTON_OUTLINE} onClick={onClose}>
            {code ? "Cerrar" : "Cancelar"}
          </Button>
          {!code && (
            <Button
              className={VAULT_BUTTON_PRIMARY}
              onClick={handleInvite}
              disabled={!selected || busy || !dek}
            >
              {busy ? "Generando…" : "Generar código"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
