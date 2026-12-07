/**
 * VaultRevealDialog — Muestra un secreto descifrado con TOTP en vivo.
 * La apertura ya quedó auditada (REVEAL) por el llamante.
 */
import { useEffect, useState } from "react";
import { Copy, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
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
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <div
        className={cn(
          "flex items-center gap-2 rounded-xl border p-2.5",
          highlight ? "border-primary/40 bg-primary/[0.06]" : "bg-muted/40",
        )}
      >
        <span
          className={cn(
            "flex-1 break-all text-sm",
            mono && "font-mono",
            highlight && "text-base font-semibold tracking-wide",
          )}
        >
          {value}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          title={`Copiar ${label}`}
          aria-label={`Copiar ${label}`}
          onClick={onCopy}
        >
          <Copy className="h-4 w-4" />
        </Button>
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
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            {item && <VaultCategoryIcon category={item.category} />}
            <div className="min-w-0">
              <DialogTitle className="truncate">{item?.title ?? "Secreto"}</DialogTitle>
              <DialogDescription className="flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 shrink-0" />
                Visible solo en este dispositivo. Se purga al bloquear.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        {item && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary">{item.folder}</Badge>
              <Badge variant="outline">{categoryLabel(item.category)}</Badge>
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
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Código TOTP
                  </p>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {remaining}s
                  </span>
                </div>
                <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/[0.06] p-2.5">
                  <div className="flex items-center gap-2">
                    <span className="flex-1 font-mono text-lg font-bold tracking-[0.2em] tabular-nums">
                      {totp}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      title="Copiar código TOTP"
                      aria-label="Copiar código TOTP"
                      onClick={() => onCopy("código TOTP", totp)}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                  <Progress
                    value={(remaining / 30) * 100}
                    className="h-1"
                    aria-label={`El código TOTP cambia en ${remaining} segundos`}
                  />
                </div>
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline underline-offset-2 hover:text-primary"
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
