/**
 * VaultUnlockScreen — Desbloqueo con master password, setup inicial
 * y aceptación de invitaciones. La master password nunca se persiste.
 */
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import type { Control, FieldValues, Path } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, Timer, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { useVault } from "@/contexts/VaultContext";
import { useAuditLog } from "@/hooks/useAuditLog";
import { logSecurityEvent } from "@/utils/securityLogger";
import { cn } from "@/lib/utils";
import { passwordStrength } from "./vault-tokens";
import {
  VAULT_BUTTON_OUTLINE,
  VAULT_BUTTON_PRIMARY,
  VAULT_CARD,
  VAULT_INPUT,
} from "./vaultStyles";

const masterSchema = z.object({
  masterPassword: z.string().min(12, "La contraseña maestra debe tener al menos 12 caracteres."),
});

const inviteSchema = masterSchema.extend({
  inviteCode: z.string().min(16, "El código de invitación es inválido."),
});

type MasterValues = z.infer<typeof masterSchema>;
type InviteValues = z.infer<typeof inviteSchema>;

function useUnlockAudit() {
  const { log } = useAuditLog();
  return {
    auditUnlock: (vaultId: string) =>
      log({
        action: "READ",
        module: "password_vault",
        entity_type: "vault",
        entity_id: null,
        entity_description: "Bóveda desbloqueada",
        severity: "MEDIUM",
        is_sensitive: true,
      }).catch(() => null),
    auditFail: () =>
      log({
        action: "LOGIN_FAILED",
        module: "password_vault",
        entity_type: "vault",
        entity_description: "Intento fallido de desbloqueo",
        severity: "HIGH",
        is_sensitive: true,
      }).catch(() => null),
  };
}

/** Shell compartido: panel de confianza (izq) + formulario (der). */
function UnlockShell({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        VAULT_CARD,
        "mx-auto grid w-full max-w-3xl gap-0 overflow-hidden rounded-2xl border border-white/[0.06] bg-[#131722] shadow-2xl shadow-black/40 md:grid-cols-[1fr_1.1fr]",
      )}
    >
      <div className="flex flex-col justify-center gap-4 border-b border-white/[0.06] bg-white/[0.02] p-8 md:border-b-0 md:border-r">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-400">
          {icon}
        </div>
        <div className="min-w-0">
          <h2 className="type-page-title">{title}</h2>
          <p className="mt-1 whitespace-normal break-words text-xs leading-relaxed text-slate-400">
            {description}
          </p>
        </div>
        <ul className="space-y-2.5 text-sm">
          {[
            "Cifrado de extremo a extremo: nada viaja en claro.",
            "Bloqueo automático tras 10 min sin actividad.",
            "Cada copia y revelado queda auditado.",
          ].map((t) => (
            <li key={t} className="flex items-start gap-2 text-slate-400">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
              {t}
            </li>
          ))}
        </ul>
      </div>
      <div className="min-w-0 p-8">{children}</div>
    </div>
  );
}

function PasswordField<T extends FieldValues>({
  control,
  name,
  label,
  placeholder,
  autoComplete,
  showMeter,
}: {
  control: Control<T>;
  name: Path<T>;
  label: string;
  placeholder: string;
  autoComplete: string;
  showMeter?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => {
        const strength = showMeter ? passwordStrength(String(field.value ?? "")) : null;
        return (
          <FormItem>
            <FormLabel>{label}</FormLabel>
            <div className="flex gap-2">
              <FormControl>
                <Input
                  type={show ? "text" : "password"}
                  autoComplete={autoComplete}
                  placeholder={placeholder}
                  className={cn(
                    VAULT_INPUT,
                    "h-11 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20",
                  )}
                  {...field}
                />
              </FormControl>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className={cn(VAULT_BUTTON_OUTLINE, "h-11 w-11 shrink-0")}
                title={show ? "Ocultar" : "Mostrar"}
                aria-label={show ? `Ocultar ${label}` : `Mostrar ${label}`}
                aria-pressed={show}
                onClick={() => setShow((s) => !s)}
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
            {strength && String(field.value ?? "").length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="flex h-1.5 gap-1" aria-hidden>
                  {[0, 1, 2, 3].map((i) => (
                    <span
                      key={i}
                      className={cn(
                        "h-full flex-1 rounded-full transition-colors",
                        i < strength.score ? strength.barClass : "bg-muted",
                      )}
                    />
                  ))}
                </div>
                <p className={cn("text-xs font-medium", strength.textClass)}>
                  Fortaleza: {strength.label}
                </p>
              </div>
            )}
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

function SetupPanel({ vaultId }: { vaultId: string }) {
  const { setupVault } = useVault();
  const { auditUnlock } = useUnlockAudit();
  const [busy, setBusy] = useState(false);
  const form = useForm<MasterValues>({
    resolver: zodResolver(masterSchema),
    defaultValues: { masterPassword: "" },
  });

  const onSubmit = async (v: MasterValues) => {
    setBusy(true);
    try {
      await setupVault(v.masterPassword);
      await auditUnlock(vaultId);
      toast.success("Bóveda creada y desbloqueada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo crear la bóveda");
    } finally {
      setBusy(false);
    }
  };

  return (
    <UnlockShell
      icon={<ShieldCheck className="h-6 w-6 text-indigo-400" />}
      title="Crear bóveda"
      description="Eres el primer administrador. Define una contraseña maestra (mínimo 12 caracteres). Sin ella nadie —ni el equipo de plataforma— podrá leer los secretos."
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <PasswordField
            control={form.control}
            name="masterPassword"
            label="Contraseña maestra"
            placeholder="Mínimo 12 caracteres"
            autoComplete="new-password"
            showMeter
          />
          <Button type="submit" className={cn(VAULT_BUTTON_PRIMARY, "h-11 w-full")} disabled={busy}>
            {busy ? "Generando claves…" : "Crear y desbloquear"}
          </Button>
          <p className="type-meta text-center">
            Guárdala en un lugar seguro: no se puede recuperar.
          </p>
        </form>
      </Form>
    </UnlockShell>
  );
}

function InvitePanel() {
  const { invite, acceptInvite } = useVault();
  const { auditUnlock } = useUnlockAudit();
  const [busy, setBusy] = useState(false);
  const form = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { inviteCode: "", masterPassword: "" },
  });

  const onSubmit = async (v: InviteValues) => {
    setBusy(true);
    try {
      await acceptInvite(v.inviteCode, v.masterPassword);
      if (invite) await auditUnlock(invite.vault_id);
      toast.success("Acceso activado. Bóveda desbloqueada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo activar el acceso");
    } finally {
      setBusy(false);
    }
  };

  return (
    <UnlockShell
      icon={<UserPlus className="h-6 w-6 text-indigo-400" />}
      title="Tienes una invitación"
      description="Otro administrador te dio acceso. Pega el código de un solo uso (vigencia 48 h) y define tu contraseña maestra personal."
    >
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <FormField
            control={form.control}
            name="inviteCode"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Código de invitación</FormLabel>
                <FormControl>
                  <Input
                    placeholder="Código entregado fuera del sistema"
                    className={cn(VAULT_INPUT, "h-11 font-mono")}
                    autoComplete="off"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <PasswordField
            control={form.control}
            name="masterPassword"
            label="Tu contraseña maestra"
            placeholder="Mínimo 12 caracteres"
            autoComplete="new-password"
            showMeter
          />
          <Button type="submit" className={cn(VAULT_BUTTON_PRIMARY, "h-11 w-full")} disabled={busy}>
            {busy ? "Activando…" : "Activar y desbloquear"}
          </Button>
        </form>
      </Form>
    </UnlockShell>
  );
}

function useNow(intervalMs: number, active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs, active]);
  return now;
}

function LockedPanel({ vaultId, noAccess }: { vaultId: string; noAccess: boolean }) {
  const { unlock, failedAttempts, lockedOutUntil } = useVault();
  const { auditUnlock, auditFail } = useUnlockAudit();
  const [busy, setBusy] = useState(false);
  const form = useForm<MasterValues>({
    resolver: zodResolver(masterSchema),
    defaultValues: { masterPassword: "" },
  });

  const locked = lockedOutUntil !== null && Date.now() < lockedOutUntil;
  const now = useNow(1000, locked);
  const lockMins = lockedOutUntil ? Math.max(Math.ceil((lockedOutUntil - now) / 60000), 1) : 0;

  const onSubmit = async (v: MasterValues) => {
    setBusy(true);
    try {
      await unlock(v.masterPassword);
      await auditUnlock(vaultId);
      toast.success("Bóveda desbloqueada");
    } catch (e) {
      await auditFail();
      void logSecurityEvent({
        event_type: "failed_login",
        details: { scope: "password_vault" },
        severity: "high",
      });
      toast.error(e instanceof Error ? e.message : "No se pudo desbloquear");
    } finally {
      setBusy(false);
    }
  };

  return (
    <UnlockShell
      icon={<Lock className="h-6 w-6 text-indigo-400" />}
      title="Bóveda bloqueada"
      description={
        noAccess
          ? "Tu cuenta aún no tiene acceso. Pide a otro administrador que te invite."
          : "Ingresa tu contraseña maestra para descifrar los secretos en este dispositivo."
      }
    >
      {noAccess ? (
        <p className="rounded-xl border border-dashed border-white/[0.08] p-6 text-center text-xs text-slate-400">
          Cuando recibas el código de invitación, recarga esta página para activarlo.
        </p>
      ) : (
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <PasswordField
              control={form.control}
              name="masterPassword"
              label="Contraseña maestra"
              placeholder="••••••••••••"
              autoComplete="current-password"
            />
            {failedAttempts > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span
                    className={cn(
                      failedAttempts >= 3 ? "font-medium text-rose-300" : "text-slate-400",
                    )}
                  >
                    Intentos fallidos: {failedAttempts} de 5
                  </span>
                </div>
                <Progress
                  value={(failedAttempts / 5) * 100}
                  className="h-1.5 bg-white/[0.08]"
                  indicatorClassName={failedAttempts >= 3 ? "bg-rose-500" : "bg-indigo-500"}
                  aria-label={`${failedAttempts} de 5 intentos fallidos`}
                />
              </div>
            )}
            {locked && (
              <p className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm font-medium text-rose-300">
                <Timer className="h-4 w-4 shrink-0" />
                Bloqueo temporal activo. Intenta de nuevo en {lockMins} min.
              </p>
            )}
            <Button
              type="submit"
              className={cn(VAULT_BUTTON_PRIMARY, "h-11 w-full gap-2")}
              disabled={busy || locked}
            >
              <KeyRound className="h-4 w-4" /> {busy ? "Descifrando…" : "Desbloquear"}
            </Button>
          </form>
        </Form>
      )}
    </UnlockShell>
  );
}

export default function VaultUnlockScreen() {
  const { status, vault } = useVault();

  if (status === "loading" || !vault) {
    return (
      <div className={cn(VAULT_CARD, "mx-auto w-full max-w-3xl overflow-hidden")}>
        <div className="grid md:grid-cols-[1fr_1.1fr]">
          <Skeleton className="h-64 rounded-none md:h-72" />
          <div className="space-y-4 p-8">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-11 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }
  if (status === "setup") return <SetupPanel vaultId={vault.id} />;
  if (status === "invite") return <InvitePanel />;
  return (
    <div className="space-y-4">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-center gap-2">
        <Card className="w-full border-0 bg-transparent shadow-none">
          <CardContent className="flex items-center justify-center gap-2 p-0 text-sm text-slate-400">
            <Lock className="h-4 w-4" />
            Bóveda de contraseñas · acceso restringido a administradores
          </CardContent>
        </Card>
      </div>
      <LockedPanel vaultId={vault.id} noAccess={false} />
    </div>
  );
}
