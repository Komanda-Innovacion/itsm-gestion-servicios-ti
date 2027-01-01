/**
 * VaultRevealDialog — Muestra un secreto descifrado con TOTP en vivo.
 * La apertura ya quedó auditada (REVEAL) por el llamante.
 */
import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { totpCode, totpProvisioningUri, totpSecondsRemaining } from "@/services/vaultCryptoService";
import type { VaultItemPlain } from "@/types/vault";
import VaultCategoryIcon from "./VaultCategoryIcon";
import { categoryLabel, daysUntilExpiry, expiryBadgeClass, expiryText } from "./vault-tokens";
import { cn } from "@/lib/utils";
import {
  VAULT_BUTTON_GHOST,
  VAULT_DIALOG_CONTENT,
  VAULT_DIALOG_DESCRIPTION,
  VAULT_DIALOG_HEADER,
  VAULT_DIALOG_TITLE,
} from "./vaultStyles";

interface Props {
  open: boolean;
  onClose: () => void;
  item: VaultItemPlain | null;
  onCopy: (label: string, value: string) => void;
}

function Field({
  label,
  value,
  mono,
  highlight,
  onCopy,
}: {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-slate-400">{label}</p>
      <div
        className={cn(
          "flex items-center gap-2 rounded-xl border p-2.5",
          highlight
            ? "border-indigo-500/30 bg-indigo-500/[0.06]"
            : "border-white/[0.06] bg-white/[0.02]",
        )}
      >
        <span
          className={cn(
            "flex-1 break-all text-sm text-slate-100",
            mono && "font-mono",
            highlight && "text-base font-semibold",
          )}
        >
          {value}
        </span>
        <CopyButton
          variant="ghost"
          size="icon"
          className={cn(VAULT_BUTTON_GHOST, "h-8 w-8 shrink-0 hover:bg-white/[0.08]")}
          title={`Copiar ${label}`}
          aria-label={`Copiar ${label}`}
          onCopy={onCopy}
        />
      </div>
    </div>
  );
}

export default function VaultRevealDialog({ open, onClose, item, onCopy }: Props) {
  const [totp, setTotp] = useState("");
  const [remaining, setRemaining] = useState(30);

  useEffect(() => {
    if (!open || !item?.totp_seed_plain) {
      setTotp("");
      return;
    }
    let alive = true;
    const tick = async () => {
      try {
        const c = await totpCode(item.totp_seed_plain);
        if (alive) {
          setTotp(c);
          setRemaining(totpSecondsRemaining());
        }
      } catch {
        if (alive) setTotp("Secreto TOTP inválido");
      }
    };
    void tick();
    const id = window.setInterval(tick, 1000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [open, item]);

  // Limpiar el código al cerrar (no dejar secretos en memoria del componente).
  useEffect(() => {
    if (!open) setTotp("");
  }, [open]);

  const daysLeft = item ? daysUntilExpiry(item.expires_at) : null;
  const expiry = expiryText(daysLeft);

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className={cn(VAULT_DIALOG_CONTENT, "max-w-md")}>
        <DialogHeader className={VAULT_DIALOG_HEADER}>
          <div className="flex items-center gap-3">
            {item && <VaultCategoryIcon category={item.category} />}
            <div className="min-w-0">
              <DialogTitle className={cn(VAULT_DIALOG_TITLE, "truncate")}>
                {item?.title ?? "Secreto"}
              </DialogTitle>
              <DialogDescription
                className={cn(VAULT_DIALOG_DESCRIPTION, "flex items-center gap-1")}
              >
                <ShieldCheck className="h-3 w-3 shrink-0 text-indigo-400" />
                Visible solo en este dispositivo. Se purga al bloquear.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        {item && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <Badge
                variant="secondary"
                className="border border-white/[0.06] bg-white/[0.04] text-slate-300"
              >
                {item.folder}
              </Badge>
              <Badge variant="outline" className="border-white/[0.08] text-slate-300">
                {categoryLabel(item.category)}
              </Badge>
              {expiry && (
                <Badge variant="outline" className={cn("tabular-nums", expiryBadgeClass(daysLeft))}>
                  {expiry}
                </Badge>
              )}
            </div>
            {item.url && (
              <Field label="URL" value={item.url} onCopy={() => onCopy("URL", item.url ?? "")} />
            )}
            {item.username_plain && (
              <Field
                label="Usuario"
                value={item.username_plain}
                mono
                onCopy={() => onCopy("usuario", item.username_plain)}
              />
            )}
            <Field
              label="Contraseña"
              value={item.password_plain}
              mono
              highlight
              onCopy={() => onCopy("contraseña", item.password_plain)}
            />
            {item.api_key_plain && (
              <Field
                label="API Key"
                value={item.api_key_plain}
                mono
                onCopy={() => onCopy("API key", item.api_key_plain)}
              />
            )}
            {item.totp_seed_plain && (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-400">Código TOTP</p>
                  <span className="type-data tabular-nums text-slate-400">{remaining}s</span>
                </div>
                <div className="space-y-2 rounded-xl border border-indigo-500/30 bg-indigo-500/[0.06] p-2.5">
                  <div className="flex items-center gap-2">
                    <span className="flex-1 font-mono text-lg font-bold tracking-[0.2em] tabular-nums text-slate-100">
                      {totp}
                    </span>
                    <CopyButton
                      variant="ghost"
                      size="icon"
                      className={cn(VAULT_BUTTON_GHOST, "h-8 w-8 shrink-0 hover:bg-white/[0.08]")}
                      title="Copiar código TOTP"
                      aria-label="Copiar código TOTP"
                      onCopy={() => onCopy("código TOTP", totp)}
                    />
                  </div>
                  <Progress
                    value={(remaining / 30) * 100}
                    className="h-1 bg-white/[0.08]"
                    indicatorClassName="bg-indigo-500 duration-1000 ease-linear"
                    aria-label={`El código TOTP cambia en ${remaining} segundos`}
                  />
                </div>
                <button
                  type="button"
                  className="text-xs text-slate-400 underline underline-offset-2 hover:text-indigo-400"
                  onClick={() =>
                    onCopy(
                      "URI de aprovisionamiento TOTP",
                      totpProvisioningUri(item.totp_seed_plain, item.title),
                    )
                  }
                >
                  Copiar URI para la app autenticadora
                </button>
              </div>
            )}
            {item.notes_plain && (
              <Field
                label="Notas"
                value={item.notes_plain}
                onCopy={() => onCopy("notas", item.notes_plain)}
              />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
