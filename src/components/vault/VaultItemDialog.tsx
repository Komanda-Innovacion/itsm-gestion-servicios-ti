/**
 * VaultItemDialog — Alta y edición de secretos (todo en claro solo en memoria).
 * Formulario por secciones: identidad → credencial → datos adicionales → notas.
 */
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Dices, Eye, EyeOff, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { generatePassword } from "@/services/vaultCryptoService";
import { VAULT_CATEGORIES, VAULT_FOLDERS } from "@/types/vault";
import type { VaultItemFormData, VaultItemPlain } from "@/types/vault";
import { passwordStrength } from "./vault-tokens";
import { cn } from "@/lib/utils";

const formSchema = z.object({
  folder: z.string().min(1, "La carpeta es obligatoria.").max(60),
  title: z.string().min(2, "El nombre es obligatorio.").max(120),
  category: z.enum(["login", "api_key", "servidor", "wifi", "nota", "tarjeta", "otro"]),
  url: z.string().max(300).optional().or(z.literal("")),
  username: z.string().max(200).optional().or(z.literal("")),
  password: z.string().min(1, "La contraseña es obligatoria.").max(500),
  notes: z.string().max(4000).optional().or(z.literal("")),
  totp_seed: z
    .string()
    .max(128)
    .regex(/^[A-Za-z2-7\s=]*$/, "Debe ser Base32 (letras A-Z y dígitos 2-7).")
    .optional()
    .or(z.literal("")),
  api_key: z.string().max(1000).optional().or(z.literal("")),
  tags: z.string().max(300).optional().or(z.literal("")),
  favorite: z.boolean(),
  expires_at: z.string().optional().or(z.literal("")),
});

type FormValues = z.infer<typeof formSchema>;

interface Props {
  open: boolean;
  onClose: () => void;
  initial?: VaultItemPlain | null;
  saving: boolean;
  /** Carpetas reales en uso (para sugerir además de las predeterminadas). */
  existingFolders?: string[];
  onSubmit: (data: VaultItemFormData) => Promise<void>;
}

function toValues(initial?: VaultItemPlain | null): FormValues {
  return {
    folder: initial?.folder ?? "General",
    title: initial?.title ?? "",
    category: initial?.category ?? "login",
    url: initial?.url ?? "",
    username: initial?.username_plain ?? "",
    password: initial?.password_plain ?? "",
    notes: initial?.notes_plain ?? "",
    totp_seed: initial?.totp_seed_plain ?? "",
    api_key: initial?.api_key_plain ?? "",
    tags: (initial?.tags ?? []).join(", "),
    favorite: initial?.favorite ?? false,
    expires_at: initial?.expires_at ? initial.expires_at.slice(0, 10) : "",
  };
}

function SectionTitle({ step, title, hint }: { step: string; title: string; hint?: string }) {
  return (
    <div className="pt-1">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 font-mono text-[11px] font-bold text-primary">
          {step}
        </span>
        {title}
      </h3>
      {hint && <p className="mt-0.5 pl-7 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default function VaultItemDialog({
  open,
  onClose,
  initial,
  saving,
  existingFolders = [],
  onSubmit,
}: Props) {
  const [showSecret, setShowSecret] = useState(false);
  const folderSuggestions = [
    ...new Set([...VAULT_FOLDERS, ...existingFolders.map((f) => f.trim()).filter(Boolean)]),
  ].sort((a, b) => a.localeCompare(b, "es"));
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: toValues(initial),
  });

  useEffect(() => {
    if (open) {
      form.reset(toValues(initial));
      setShowSecret(false);
    }
  }, [open, initial, form]);

  const watchedPassword = form.watch("password");
  const strength = passwordStrength(watchedPassword ?? "");

  const handleSubmit = async (v: FormValues) => {
    await onSubmit({
      folder: v.folder.trim(),
      title: v.title.trim(),
      category: v.category,
      url: v.url || "",
      username: v.username || "",
      password: v.password,
      notes: v.notes || "",
      totp_seed: v.totp_seed || "",
      api_key: v.api_key || "",
      tags: (v.tags || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10),
      favorite: v.favorite,
      expires_at: v.expires_at ? new Date(`${v.expires_at}T23:59:59`).toISOString() : null,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{initial ? "Editar secreto" : "Nuevo secreto"}</DialogTitle>
          <DialogDescription className="flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            Los datos se cifran en tu navegador antes de guardarse. Nada viaja en claro.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-5">
            <SectionTitle
              step="1"
              title="Identidad"
              hint="Cómo encontrarás este secreto después."
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre</FormLabel>
                    <FormControl>
                      <Input placeholder="Ej: Firewall matriz" autoFocus {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoría</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {VAULT_CATEGORIES.map((c) => (
                          <SelectItem key={c.value} value={c.value}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="folder"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Carpeta</FormLabel>
                    <FormControl>
                      <Input placeholder="General" list="vault-folders" {...field} />
                    </FormControl>
                    <datalist id="vault-folders">
                      {folderSuggestions.map((f) => (
                        <option key={f} value={f} />
                      ))}
                    </datalist>
                    <p className="text-xs text-muted-foreground">
                      Elige una existente o escribe un nombre nuevo para crearla.
                    </p>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="url"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>URL (opcional)</FormLabel>
                    <FormControl>
                      <Input placeholder="https://…" inputMode="url" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <SectionTitle
              step="2"
              title="Credencial"
              hint="Lo que se copia y se revela con más frecuencia."
            />
            <FormField
              control={form.control}
              name="username"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Usuario (opcional)</FormLabel>
                  <FormControl>
                    <Input placeholder="admin@empresa.mx" autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contraseña</FormLabel>
                  <div className="flex gap-2">
                    <FormControl>
                      <Input
                        type={showSecret ? "text" : "password"}
                        autoComplete="new-password"
                        className="font-mono"
                        {...field}
                      />
                    </FormControl>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="shrink-0"
                      title={showSecret ? "Ocultar" : "Mostrar"}
                      aria-label={showSecret ? "Ocultar contraseña" : "Mostrar contraseña"}
                      aria-pressed={showSecret}
                      onClick={() => setShowSecret((s) => !s)}
                    >
                      {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="shrink-0"
                      title="Generar contraseña segura"
                      aria-label="Generar contraseña segura"
                      onClick={() => field.onChange(generatePassword({ length: 20 }))}
                    >
                      <Dices className="h-4 w-4" />
                    </Button>
                  </div>
                  {field.value && (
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
              )}
            />

            <SectionTitle
              step="3"
              title="Datos adicionales"
              hint="Solo llena lo que aplique a esta categoría."
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="api_key"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>API Key (opcional)</FormLabel>
                    <FormControl>
                      <Input autoComplete="off" className="font-mono" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="totp_seed"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Semilla TOTP (opcional)</FormLabel>
                    <FormControl>
                      <Input
                        autoComplete="off"
                        placeholder="Base32"
                        className="font-mono"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <SectionTitle step="4" title="Notas y organización" />
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notas (opcional)</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      placeholder="Contexto, responsable, procedimiento…"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="tags"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Etiquetas (separadas por coma)</FormLabel>
                    <FormControl>
                      <Input placeholder="matriz, crítico" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="expires_at"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Vence (opcional)</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="favorite"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-xl border p-3">
                  <div>
                    <FormLabel className="text-sm font-medium">Favorito</FormLabel>
                    <p className="text-xs text-muted-foreground">Aparece primero en el tablero.</p>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      aria-label="Marcar como favorito"
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <DialogFooter className="sticky bottom-0 -mx-1 bg-background/95 px-1 pb-1 pt-3 backdrop-blur">
              <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Cifrando…" : initial ? "Guardar cambios" : "Guardar secreto"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
