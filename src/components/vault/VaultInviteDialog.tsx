/**
 * VaultInviteDialog — Un admin desbloqueado otorga acceso a otro admin.
 * El código de un solo uso se entrega FUERA del sistema (48 h de vigencia).
 */
import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Search, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCode(null);
    setSelected("");
    setFilter("");
    setCopied(false);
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
    setCopied(true);
    toast.success("Código copiado. Entrégalo por un canal seguro");
    window.setTimeout(() => setCopied(false), 3000);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-primary" /> Invitar administrador
          </DialogTitle>
          <DialogDescription>
            El invitado definirá su propia contraseña maestra. El código caduca en 48 horas y se
            muestra una sola vez.
          </DialogDescription>
        </DialogHeader>

        {code ? (
          <div className="space-y-4">
            <Alert>
              <AlertDescription>
                Comparte este código <strong>fuera del sistema</strong> (en persona o canal
                verificado). Se muestra una sola vez.
              </AlertDescription>
            </Alert>
            <div className="flex items-center gap-2 rounded-xl border bg-muted/50 p-3">
              <code className="flex-1 break-all font-mono text-sm tabular-nums">{code}</code>
              <Button
                variant="outline"
                size="icon"
                onClick={copyCode}
                title="Copiar código"
                aria-label="Copiar código de invitación"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {admins.length > 4 && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Filtrar por nombre o correo…"
                  className="pl-9"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  aria-label="Filtrar administradores"
                />
              </div>
            )}
            <Select value={selected} onValueChange={setSelected} disabled={loadingAdmins}>
              <SelectTrigger aria-label="Seleccionar administrador">
                <SelectValue
                  placeholder={
                    loadingAdmins ? "Cargando administradores…" : "Selecciona un administrador"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {visibleAdmins.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.full_name ? `${a.full_name} (${a.email})` : a.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedAdmin && (
              <div className="flex items-center gap-3 rounded-xl border bg-muted/40 p-3">
                <Avatar className="h-9 w-9">
                  <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                    {initialsOf(selectedAdmin.full_name, selectedAdmin.email)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {selectedAdmin.full_name ?? selectedAdmin.email}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{selectedAdmin.email}</p>
                </div>
              </div>
            )}
            {!loadingAdmins && admins.length === 0 && (
              <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
                No hay administradores pendientes de acceso.
              </p>
            )}
            {!loadingAdmins && admins.length > 0 && visibleAdmins.length === 0 && (
              <p className="text-sm text-muted-foreground">Sin coincidencias para «{filter}».</p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {code ? "Cerrar" : "Cancelar"}
          </Button>
          {!code && (
            <Button onClick={handleInvite} disabled={!selected || busy || !dek}>
              {busy ? "Generando…" : "Generar código"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
