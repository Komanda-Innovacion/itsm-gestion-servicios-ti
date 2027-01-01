/**
 * Bóveda de contraseñas — Solo administradores (ruta protegida + RLS).
 * Cifrado E2E: los secretos se descifran en memoria tras desbloquear
 * con la contraseña maestra y se purgan al bloquear o salir.
 */
import { useEffect, useMemo, useState } from "react";
import {
  Clock,
  Copy,
  Eye,
  KeyRound,
  Lock,
  MoreHorizontal,
  OctagonAlert,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { VaultProvider, useVault } from "@/contexts/VaultContext";
import { useAuth } from "@/contexts/AuthContext";
import { useAuditLog } from "@/hooks/useAuditLog";
import {
  VAULT_PBKDF2_ITERATIONS,
  deriveKEK,
  generateDEK,
  generateSaltB64,
  wrapDEK,
} from "@/services/vaultCryptoService";
import {
  createItem,
  decryptItemRow,
  deleteItem,
  finalizeRotation,
  getMyEnvelope,
  listEnvelopes,
  listItemRows,
  reencryptAllItems,
  restoreItemBlobs,
  saveMyEnvelope,
  updateItem,
} from "@/services/passwordVaultService";
import { VAULT_CATEGORIES } from "@/types/vault";
import type { VaultItemFormData, VaultItemPlain, VaultItemRow } from "@/types/vault";
import { cn } from "@/lib/utils";
import VaultUnlockScreen from "@/components/vault/VaultUnlockScreen";
import VaultItemDialog from "@/components/vault/VaultItemDialog";
import VaultInviteDialog from "@/components/vault/VaultInviteDialog";
import VaultRevealDialog from "@/components/vault/VaultRevealDialog";
import VaultAccessDialog from "@/components/vault/VaultAccessDialog";
import VaultCategoryIcon from "@/components/vault/VaultCategoryIcon";
import {
  categoryLabel,
  daysUntilExpiry,
  expiryBadgeClass,
  expiryText,
} from "@/components/vault/vault-tokens";
import {
  VAULT_BUTTON_GHOST,
  VAULT_BUTTON_OUTLINE,
  VAULT_BUTTON_PRIMARY,
  VAULT_CARD,
  VAULT_DIALOG_CONTENT,
  VAULT_DIALOG_DESCRIPTION,
  VAULT_DIALOG_FOOTER,
  VAULT_DIALOG_HEADER,
  VAULT_DIALOG_TITLE,
  VAULT_INPUT,
  VAULT_MENU_CONTENT,
  VAULT_MENU_ITEM,
  VAULT_SELECT_CONTENT,
  VAULT_SELECT_ITEM,
  VAULT_SELECT_TRIGGER,
  VAULT_SURFACE,
} from "@/components/vault/vaultStyles";

const CLIPBOARD_CLEAR_MS = 30_000;

type ExpiryFilter = "all" | "expiring" | "expired";

function VaultBoard() {
  const { user } = useAuth();
  const { vault, dek, lock } = useVault();
  const { log, logCreate, logDelete } = useAuditLog();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [folderFilter, setFolderFilter] = useState("todas");
  const [categoryFilter, setCategoryFilter] = useState("todas");
  const [favOnly, setFavOnly] = useState(false);
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilter>("all");
  const [plains, setPlains] = useState<VaultItemPlain[]>([]);
  const [decrypting, setDecrypting] = useState(false);

  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [editing, setEditing] = useState<VaultItemPlain | null>(null);
  const [saving, setSaving] = useState(false);
  const [revealed, setRevealed] = useState<VaultItemPlain | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<VaultItemPlain | null>(null);
  const [accessOpen, setAccessOpen] = useState(false);
  const [rotateOpen, setRotateOpen] = useState(false);
  const [rotatePassword, setRotatePassword] = useState("");
  const [rotating, setRotating] = useState(false);

  const {
    data: rows = [],
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["vault-items", vault?.id],
    queryFn: () => listItemRows(vault?.id ?? ""),
    enabled: !!vault && !!dek,
    staleTime: 30_000,
  });

  const { data: envelopes = [] } = useQuery({
    queryKey: ["vault-envelopes", vault?.id],
    queryFn: () => listEnvelopes(vault?.id ?? ""),
    enabled: !!vault && !!dek,
    staleTime: 60_000,
  });

  // Descifrar en memoria cada vez que cambian las filas o la DEK.
  useEffect(() => {
    if (!dek) {
      setPlains([]);
      return;
    }
    let alive = true;
    setDecrypting(true);
    (async () => {
      try {
        const out: VaultItemPlain[] = [];
        for (const row of rows) {
          out.push(await decryptItemRow(dek, row));
        }
        if (alive) setPlains(out);
      } catch {
        if (alive) {
          toast.error("No se pudieron descifrar los secretos. Bloquea y desbloquea de nuevo.");
          setPlains([]);
        }
      } finally {
        if (alive) setDecrypting(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [dek, rows]);

  // Purgar secretos de memoria al desmontar.
  useEffect(() => () => setPlains([]), []);

  const folders = useMemo(() => Array.from(new Set(plains.map((p) => p.folder))).sort(), [plains]);

  const occupiedUserIds = useMemo(() => envelopes.map((e) => e.user_id), [envelopes]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return plains.filter((p) => {
      if (folderFilter !== "todas" && p.folder !== folderFilter) return false;
      if (categoryFilter !== "todas" && p.category !== categoryFilter) return false;
      if (favOnly && !p.favorite) return false;
      if (expiryFilter !== "all") {
        const days = daysUntilExpiry(p.expires_at);
        if (expiryFilter === "expired" && !(days !== null && days < 0)) return false;
        if (expiryFilter === "expiring" && !(days !== null && days >= 0 && days <= 30))
          return false;
      }
      if (!term) return true;
      return (
        p.title.toLowerCase().includes(term) ||
        p.username_plain.toLowerCase().includes(term) ||
        (p.url ?? "").toLowerCase().includes(term) ||
        p.tags.some((t) => t.toLowerCase().includes(term))
      );
    });
  }, [plains, search, folderFilter, categoryFilter, favOnly, expiryFilter]);

  const stats = useMemo(() => {
    let expiring = 0;
    let expired = 0;
    for (const p of plains) {
      const days = daysUntilExpiry(p.expires_at);
      if (days === null) continue;
      if (days < 0) expired += 1;
      else if (days <= 30) expiring += 1;
    }
    return {
      total: plains.length,
      favs: plains.filter((p) => p.favorite).length,
      expiring,
      expired,
    };
  }, [plains]);

  const hasActiveFilters =
    search.trim() !== "" ||
    folderFilter !== "todas" ||
    categoryFilter !== "todas" ||
    favOnly ||
    expiryFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setFolderFilter("todas");
    setCategoryFilter("todas");
    setFavOnly(false);
    setExpiryFilter("all");
  };

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["vault-items", vault?.id] });

  const auditCopy = (item: VaultItemPlain, label: string) =>
    log({
      action: "COPY",
      module: "password_vault",
      entity_type: "vault_item",
      entity_id: null,
      entity_description: `${label} copiado de "${item.title}"`,
      severity: "HIGH",
      is_sensitive: true,
    }).catch(() => null);

  const copyText = async (item: VaultItemPlain | null, label: string, value: string) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    toast.success(`${label} copiado. Se borrará del portapapeles en 30 s`);
    if (item) void auditCopy(item, label);
    window.setTimeout(() => {
      void navigator.clipboard.writeText("").catch(() => undefined);
    }, CLIPBOARD_CLEAR_MS);
  };

  const openReveal = async (item: VaultItemPlain) => {
    setRevealed(item);
    await log({
      action: "REVEAL",
      module: "password_vault",
      entity_type: "vault_item",
      entity_id: null,
      entity_description: `Secreto revelado: "${item.title}"`,
      severity: "HIGH",
      is_sensitive: true,
    }).catch(() => null);
  };

  const handleSave = async (form: VaultItemFormData) => {
    if (!dek || !vault || !user) return;
    setSaving(true);
    try {
      if (editing) {
        const row = rows.find((r) => r.id === editing.id);
        if (!row) throw new Error("El secreto ya no existe.");
        await updateItem(dek, row, user.id, form, "Edición desde la bóveda");
        await log({
          action: "UPDATE",
          module: "password_vault",
          entity_type: "vault_item",
          entity_id: null,
          entity_description: `Secreto actualizado: "${form.title}"`,
          severity: "MEDIUM",
          is_sensitive: true,
        }).catch(() => null);
        toast.success("Secreto actualizado");
      } else {
        await createItem(dek, vault.id, user.id, form);
        await logCreate(
          "password_vault",
          "vault_item",
          null,
          `Secreto creado: "${form.title}"`,
        ).catch(() => null);
        toast.success("Secreto guardado y cifrado");
      }
      setItemDialogOpen(false);
      setEditing(null);
      invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteItem(deleteTarget.id);
      await logDelete(
        "password_vault",
        "vault_item",
        null,
        `Secreto eliminado: "${deleteTarget.title}"`,
      ).catch(() => null);
      toast.success("Secreto eliminado");
      setDeleteTarget(null);
      invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo eliminar");
    }
  };

  const toggleFav = async (item: VaultItemPlain) => {
    if (!dek || !user) return;
    const row = rows.find((r) => r.id === item.id);
    if (!row) return;
    try {
      await updateItem(
        dek,
        row,
        user.id,
        {
          folder: item.folder,
          title: item.title,
          category: item.category,
          url: item.url ?? "",
          username: item.username_plain,
          password: item.password_plain,
          notes: item.notes_plain,
          totp_seed: item.totp_seed_plain,
          api_key: item.api_key_plain,
          tags: item.tags,
          favorite: !item.favorite,
          expires_at: item.expires_at,
        },
        "Cambio de favorito",
      );
      invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo actualizar");
    }
  };

  const handleRotate = async () => {
    if (!dek || !vault || !user || rotatePassword.length < 12) {
      toast.error("Ingresa tu contraseña maestra (mínimo 12 caracteres).");
      return;
    }
    setRotating(true);
    const snapshot: VaultItemRow[] = [...rows];
    try {
      const oldEnvelope = await getMyEnvelope(vault.id, user.id);
      if (!oldEnvelope) throw new Error("No se encontró tu acceso.");
      const newDek = await generateDEK();
      // 1) Re-cifrar todo con la DEK nueva.
      let updatedIds: string[] = [];
      try {
        updatedIds = await reencryptAllItems(dek, newDek, vault.id, user.id);
      } catch (e) {
        const affected = snapshot.filter((r) => updatedIds.includes(r.id));
        await restoreItemBlobs(affected, user.id).catch(() => undefined);
        throw e;
      }
      // 2) Guardar mi sobre nuevo (si falla, restaurar sobres e ítems previos).
      try {
        const salt = generateSaltB64();
        const kek = await deriveKEK(rotatePassword, salt, VAULT_PBKDF2_ITERATIONS);
        await saveMyEnvelope({
          vault_id: vault.id,
          user_id: user.id,
          wrapped_dek: await wrapDEK(newDek, kek),
          salt,
          iterations: VAULT_PBKDF2_ITERATIONS,
          algo: "PBKDF2-SHA256/AES-KW-256/AES-GCM-256",
        });
      } catch (e) {
        await restoreItemBlobs(snapshot, user.id).catch(() => undefined);
        await saveMyEnvelope({
          vault_id: oldEnvelope.vault_id,
          user_id: oldEnvelope.user_id,
          wrapped_dek: oldEnvelope.wrapped_dek,
          salt: oldEnvelope.salt,
          iterations: oldEnvelope.iterations,
          algo: oldEnvelope.algo,
        }).catch(() => undefined);
        throw e instanceof Error ? e : new Error("No se pudo guardar tu nuevo acceso.");
      }
      // 3) Revocar a los demás y limpiar el flag.
      await finalizeRotation(vault.id, user.id);
      await log({
        action: "UPDATE",
        module: "password_vault",
        entity_type: "vault",
        entity_description: `Clave de bóveda rotada (${updatedIds.length} secretos re-cifrados)`,
        severity: "HIGH",
        is_sensitive: true,
      }).catch(() => null);
      toast.success("Clave rotada. Los demás admins deberán ser re-invitados.");
      setRotateOpen(false);
      setRotatePassword("");
      lock();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falló la rotación");
    } finally {
      setRotating(false);
    }
  };

  const kpis = [
    {
      key: "total",
      label: "Secretos",
      value: stats.total,
      icon: KeyRound,
      iconClass: "text-slate-500",
      active: !favOnly && expiryFilter === "all" && !hasActiveFilters,
      onClick: clearFilters,
      hint: "Ver todos",
    },
    {
      key: "favs",
      label: "Favoritos",
      value: stats.favs,
      icon: Star,
      iconClass: "text-amber-400",
      active: favOnly,
      onClick: () => {
        setFavOnly((v) => !v);
        setExpiryFilter("all");
      },
      hint: "Filtrar favoritos",
    },
    {
      key: "expiring",
      label: "Por vencer · 30 días",
      value: stats.expiring,
      icon: Clock,
      iconClass: "text-amber-400",
      active: expiryFilter === "expiring",
      onClick: () => {
        setExpiryFilter((f) => (f === "expiring" ? "all" : "expiring"));
        setFavOnly(false);
      },
      hint: "Filtrar por vencer",
    },
    {
      key: "expired",
      label: "Vencidos",
      value: stats.expired,
      icon: OctagonAlert,
      iconClass: "text-rose-400",
      active: expiryFilter === "expired",
      onClick: () => {
        setExpiryFilter((f) => (f === "expired" ? "all" : "expired"));
        setFavOnly(false);
      },
      hint: "Filtrar vencidos",
    },
  ];

  const loadingSecrets = isLoading || decrypting;

  return (
    <div className="space-y-5">
      {/* Encabezado de seguridad */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="type-page-title flex items-center gap-2">
              <KeyRound className="h-5 w-5 shrink-0 text-indigo-400" aria-hidden />
              Bóveda de contraseñas
            </h2>
            <Badge
              variant="secondary"
              className="gap-1 border border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
            >
              <ShieldCheck className="h-3 w-3" /> Desbloqueada
            </Badge>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
            <span>Cifrado de extremo a extremo · solo administradores</span>
            <span aria-hidden className="text-slate-600">
              •
            </span>
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3 w-3" /> Se bloquea tras 10 min sin actividad
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAccessOpen(true)}
            className={cn(VAULT_BUTTON_OUTLINE, "gap-2")}
          >
            <Users className="h-4 w-4" />
            Accesos
            <Badge
              variant="secondary"
              className="ml-0.5 border border-white/10 bg-white/[0.06] tabular-nums text-slate-300"
            >
              {envelopes.length}
            </Badge>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setInviteOpen(true)}
            className={cn(VAULT_BUTTON_OUTLINE, "gap-2")}
          >
            <UserPlus className="h-4 w-4" /> Invitar
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={lock}
            className={cn(VAULT_BUTTON_OUTLINE, "gap-2")}
          >
            <Lock className="h-4 w-4" /> Bloquear
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setItemDialogOpen(true);
            }}
            className={cn(VAULT_BUTTON_PRIMARY, "gap-2")}
          >
            <Plus className="h-4 w-4" /> Nuevo secreto
          </Button>
        </div>
      </div>

      {vault?.rotation_required && (
        <Alert className="border-rose-500/20 bg-rose-500/10 text-slate-100">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              Se revocó el acceso de un administrador. Rota la clave para que su copia deje de
              servir.
            </span>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => setRotateOpen(true)}
              className="gap-2 bg-rose-600 text-white hover:bg-rose-500"
            >
              <RefreshCw className="h-4 w-4" /> Rotar clave ahora
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* KPIs como controles de filtro */}
      <div
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
        role="group"
        aria-label="Resumen y filtros rápidos"
      >
        {kpis.map((k) => (
          <button
            key={k.key}
            type="button"
            onClick={k.onClick}
            title={k.hint}
            aria-pressed={k.active}
            className={cn(
              "rounded-2xl border border-white/[0.06] bg-[#131722] px-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30",
              k.active
                ? "border-indigo-500/50 ring-1 ring-indigo-500/20"
                : "hover:border-white/[0.12] hover:bg-white/[0.02]",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-medium uppercase tracking-wider text-slate-400">
                {k.label}
              </span>
              <k.icon className={cn("h-3.5 w-3.5 shrink-0", k.iconClass)} aria-hidden />
            </div>
            <span className="mt-1.5 block text-2xl font-semibold leading-none tabular-nums text-slate-50">
              {k.value}
            </span>
          </button>
        ))}
      </div>

      {/* Barra de búsqueda y filtros (sticky) */}
      <div className="sticky top-0 z-10 -mx-1 border-b border-white/[0.06] bg-[#0B0E14]/85 px-1 py-2 backdrop-blur-md">
        <div className="flex flex-col gap-3 xl:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input
              placeholder="Buscar por nombre, usuario, URL o etiqueta…"
              className={cn(VAULT_INPUT, "h-11 bg-[#131722] pl-10 pr-16")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Buscar secretos"
            />
            <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
              {search ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(VAULT_BUTTON_GHOST, "h-8 w-8")}
                  onClick={() => setSearch("")}
                  aria-label="Limpiar búsqueda"
                >
                  <X className="h-4 w-4" />
                </Button>
              ) : (
                <kbd className="hidden rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline">
                  ⌘K
                </kbd>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={folderFilter} onValueChange={setFolderFilter}>
              <SelectTrigger
                className={cn(VAULT_SELECT_TRIGGER, "h-11 w-auto min-w-44 flex-1 sm:flex-none")}
                aria-label="Filtrar por carpeta"
              >
                <SelectValue placeholder="Carpeta" />
              </SelectTrigger>
              <SelectContent className={VAULT_SELECT_CONTENT}>
                <SelectItem value="todas" className={VAULT_SELECT_ITEM}>
                  Todas las carpetas
                </SelectItem>
                {folders.map((f) => (
                  <SelectItem key={f} value={f} className={VAULT_SELECT_ITEM}>
                    {f}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger
                className={cn(VAULT_SELECT_TRIGGER, "h-11 w-auto min-w-44 flex-1 sm:flex-none")}
                aria-label="Filtrar por categoría"
              >
                <SelectValue placeholder="Categoría" />
              </SelectTrigger>
              <SelectContent className={VAULT_SELECT_CONTENT}>
                <SelectItem value="todas" className={VAULT_SELECT_ITEM}>
                  Todas las categorías
                </SelectItem>
                {VAULT_CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value} className={VAULT_SELECT_ITEM}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              aria-label="Solo favoritos"
              aria-pressed={favOnly}
              title="Solo favoritos"
              onClick={() => setFavOnly((v) => !v)}
              className={cn(
                "h-11 w-11",
                favOnly ? VAULT_BUTTON_PRIMARY : VAULT_BUTTON_OUTLINE,
              )}
            >
              <Star className={cn("h-4 w-4", favOnly && "fill-current")} />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Actualizar secretos"
              title="Actualizar"
              onClick={() => refetch()}
              disabled={isFetching}
              className={cn(VAULT_BUTTON_OUTLINE, "h-11 w-11")}
            >
              <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
            </Button>
          </div>
        </div>
        {(expiryFilter !== "all" || hasActiveFilters) && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="tabular-nums text-slate-400">
              {filtered.length} de {plains.length} secretos
            </span>
            {expiryFilter !== "all" && (
              <Badge
                variant="secondary"
                className="gap-1 border border-white/10 bg-white/[0.06] text-slate-300"
              >
                {expiryFilter === "expired" ? "Vencidos" : "Por vencer"}
                <button
                  type="button"
                  onClick={() => setExpiryFilter("all")}
                  aria-label="Quitar filtro de vencimiento"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
            {hasActiveFilters && (
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0 text-xs text-indigo-400 hover:text-indigo-300"
                onClick={clearFilters}
              >
                Limpiar filtros
              </Button>
            )}
          </div>
        )}
      </div>

      {loadingSecrets ? (
        <SecretTableSkeleton />
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.08] bg-[#131722]/60 py-16 text-center text-slate-400">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-400">
            <KeyRound className="h-8 w-8" />
          </div>
          <h3 className="text-base font-semibold tracking-tight text-slate-100">
            {hasActiveFilters ? "Sin resultados" : "Bóveda vacía"}
          </h3>
          <p className="mt-1 max-w-sm text-xs text-slate-400">
            {hasActiveFilters
              ? "Ningún secreto coincide con los filtros. Ajusta la búsqueda o limpia los filtros."
              : "Guarda el primer secreto cifrado para empezar. Se cifra en tu navegador antes de guardarse."}
          </p>
          <div className="mt-4 flex gap-2">
            {hasActiveFilters ? (
              <Button variant="outline" className={VAULT_BUTTON_OUTLINE} onClick={clearFilters}>
                Limpiar filtros
              </Button>
            ) : (
              <Button
                onClick={() => {
                  setEditing(null);
                  setItemDialogOpen(true);
                }}
                className={cn(VAULT_BUTTON_PRIMARY, "gap-2")}
              >
                <Plus className="h-4 w-4" /> Nuevo secreto
              </Button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Tabla densa — desktop */}
          <Card className={cn(VAULT_CARD, "hidden overflow-hidden lg:block")}>
            <Table>
              <TableHeader>
                <TableRow className="border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.02]">
                  <TableHead className="w-10" aria-label="Favorito" />
                  <TableHead className="text-slate-400">Secreto</TableHead>
                  <TableHead className="w-36 text-slate-400">Carpeta</TableHead>
                  <TableHead className="w-44 text-slate-400">Categoría</TableHead>
                  <TableHead className="w-36 text-slate-400">Vencimiento</TableHead>
                  <TableHead className="w-40 text-right text-slate-400">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => {
                  const daysLeft = daysUntilExpiry(item.expires_at);
                  const expiry = expiryText(daysLeft);
                  return (
                    <TableRow
                      key={item.id}
                      className="group border-white/[0.06] hover:bg-white/[0.04]"
                    >
                      <TableCell className="pr-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          className={cn(VAULT_BUTTON_GHOST, "h-8 w-8")}
                          title={item.favorite ? "Quitar de favoritos" : "Marcar favorito"}
                          aria-label={
                            item.favorite
                              ? `Quitar "${item.title}" de favoritos`
                              : `Marcar "${item.title}" como favorito`
                          }
                          aria-pressed={item.favorite}
                          onClick={() => toggleFav(item)}
                        >
                          <Star
                            className={cn(
                              "h-4 w-4",
                              item.favorite ? "fill-amber-400 text-amber-400" : "text-slate-500",
                            )}
                          />
                        </Button>
                      </TableCell>
                      <TableCell>
                        <div className="flex min-w-0 items-center gap-3">
                          <VaultCategoryIcon category={item.category} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold leading-tight text-slate-100">
                              {item.title}
                            </p>
                            <p className="type-data truncate text-slate-400">
                              {item.username_plain || "—"}
                            </p>
                          </div>
                          {item.totp_seed_plain && (
                            <Badge
                              variant="outline"
                              className="shrink-0 border-white/[0.08] text-[10px] text-slate-300"
                            >
                              TOTP
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className="max-w-32 truncate border border-white/[0.06] bg-white/[0.04] text-slate-300"
                        >
                          {item.folder}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-slate-400">
                        {categoryLabel(item.category)}
                      </TableCell>
                      <TableCell>
                        {expiry ? (
                          <Badge
                            variant="outline"
                            className={cn("tabular-nums", expiryBadgeClass(daysLeft))}
                          >
                            {expiry}
                          </Badge>
                        ) : (
                          <span className="text-xs text-slate-500">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <CopyButton
                            variant="ghost"
                            size="icon"
                            className={cn(
                              VAULT_BUTTON_GHOST,
                              "h-8 w-8 hover:bg-white/[0.08]",
                            )}
                            title="Copiar contraseña"
                            aria-label={`Copiar contraseña de "${item.title}"`}
                            onCopy={() => copyText(item, "Contraseña", item.password_plain)}
                          />
                          <Button
                            variant="ghost"
                            size="icon"
                            className={cn(
                              VAULT_BUTTON_GHOST,
                              "h-8 w-8 hover:bg-white/[0.08]",
                            )}
                            title="Ver secreto"
                            aria-label={`Ver secreto "${item.title}"`}
                            onClick={() => openReveal(item)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <RowMenu
                            item={item}
                            onReveal={() => openReveal(item)}
                            onCopyUser={() => copyText(item, "Usuario", item.username_plain)}
                            onCopyPassword={() => copyText(item, "Contraseña", item.password_plain)}
                            onEdit={() => {
                              setEditing(item);
                              setItemDialogOpen(true);
                            }}
                            onDelete={() => setDeleteTarget(item)}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>

          {/* Cards — móvil / tablet */}
          <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
            {filtered.map((item) => {
              const daysLeft = daysUntilExpiry(item.expires_at);
              const expiry = expiryText(daysLeft);
              return (
                <Card
                  key={item.id}
                  className={cn(
                    VAULT_CARD,
                    "flex flex-col transition-colors hover:border-white/[0.12]",
                  )}
                >
                  <CardContent className="flex flex-1 flex-col gap-3 p-4">
                    <div className="flex items-start gap-3">
                      <VaultCategoryIcon category={item.category} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold leading-tight text-slate-100">
                          {item.title}
                        </p>
                        <p className="type-data truncate text-slate-400">
                          {item.username_plain || "—"}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className={cn(VAULT_BUTTON_GHOST, "h-8 w-8 shrink-0")}
                        title="Favorito"
                        aria-label={`Favorito "${item.title}"`}
                        aria-pressed={item.favorite}
                        onClick={() => toggleFav(item)}
                      >
                        <Star
                          className={cn(
                            "h-4 w-4",
                            item.favorite && "fill-amber-400 text-amber-400",
                          )}
                        />
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge
                        variant="secondary"
                        className="border border-white/[0.06] bg-white/[0.04] text-slate-300"
                      >
                        {item.folder}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="border-white/[0.08] text-slate-300"
                      >
                        {categoryLabel(item.category)}
                      </Badge>
                      {item.totp_seed_plain && (
                        <Badge variant="outline" className="border-white/[0.08] text-slate-300">
                          TOTP
                        </Badge>
                      )}
                      {expiry && (
                        <Badge
                          variant="outline"
                          className={cn("tabular-nums", expiryBadgeClass(daysLeft))}
                        >
                          {expiry}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-auto flex items-center gap-1.5 pt-1">
                      <Button
                        variant="outline"
                        size="sm"
                        className={cn(VAULT_BUTTON_OUTLINE, "flex-1 gap-1.5")}
                        onClick={() => openReveal(item)}
                      >
                        <Eye className="h-3.5 w-3.5" /> Ver
                      </Button>
                      <CopyButton
                        variant="default"
                        size="sm"
                        className={cn(VAULT_BUTTON_PRIMARY, "flex-1 gap-1.5")}
                        onCopy={() => copyText(item, "Contraseña", item.password_plain)}
                      >
                        Copiar clave
                      </CopyButton>
                      <RowMenu
                        item={item}
                        onReveal={() => openReveal(item)}
                        onCopyUser={() => copyText(item, "Usuario", item.username_plain)}
                        onCopyPassword={() => copyText(item, "Contraseña", item.password_plain)}
                        onEdit={() => {
                          setEditing(item);
                          setItemDialogOpen(true);
                        }}
                        onDelete={() => setDeleteTarget(item)}
                      />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <VaultItemDialog
        open={itemDialogOpen}
        onClose={() => {
          setItemDialogOpen(false);
          setEditing(null);
        }}
        initial={editing}
        saving={saving}
        existingFolders={folders}
        onSubmit={handleSave}
      />

      <VaultRevealDialog
        open={!!revealed}
        onClose={() => setRevealed(null)}
        item={revealed}
        onCopy={(label, value) => copyText(revealed, label, value)}
      />

      <VaultInviteDialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        dek={dek}
        vaultId={vault?.id ?? ""}
        occupiedUserIds={occupiedUserIds}
        onDone={() => queryClient.invalidateQueries({ queryKey: ["vault-envelopes", vault?.id] })}
      />

      <VaultAccessDialog
        open={accessOpen}
        onClose={() => setAccessOpen(false)}
        vaultId={vault?.id ?? ""}
        onRevoked={() =>
          queryClient.invalidateQueries({ queryKey: ["vault-envelopes", vault?.id] })
        }
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-semibold tracking-tight text-slate-100">
              Eliminar secreto
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-relaxed text-slate-400">
              Se eliminará «{deleteTarget?.title}» de la bóveda compartida. Esta acción queda
              auditada y no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={VAULT_BUTTON_OUTLINE}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-rose-600 text-white hover:bg-rose-500"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={rotateOpen} onOpenChange={setRotateOpen}>
        <DialogContent className={cn(VAULT_DIALOG_CONTENT, "max-w-md")}>
          <DialogHeader className={VAULT_DIALOG_HEADER}>
            <DialogTitle className={VAULT_DIALOG_TITLE}>Rotar clave de la bóveda</DialogTitle>
            <DialogDescription className={VAULT_DIALOG_DESCRIPTION}>
              Genera una DEK nueva y re-cifra todos los secretos. Los demás administradores perderán
              el acceso y deberán ser re-invitados. Confirma con tu contraseña maestra.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-sm tabular-nums text-slate-300">
            <RefreshCw className="h-4 w-4 shrink-0 text-slate-400" />
            <span>
              Se re-cifrarán <strong className="text-slate-100">{rows.length} secretos</strong> y
              se revocará a{" "}
              <strong className="text-slate-100">
                {Math.max(envelopes.length - 1, 0)} administradores
              </strong>
              .
            </span>
          </div>
          <Input
            type="password"
            placeholder="Tu contraseña maestra"
            value={rotatePassword}
            onChange={(e) => setRotatePassword(e.target.value)}
            aria-label="Tu contraseña maestra para rotar"
            className={VAULT_INPUT}
          />
          <DialogFooter className={VAULT_DIALOG_FOOTER}>
            <Button
              variant="outline"
              onClick={() => setRotateOpen(false)}
              disabled={rotating}
              className={VAULT_BUTTON_OUTLINE}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={handleRotate}
              disabled={rotating || rotatePassword.length < 12}
              className="bg-rose-600 text-white hover:bg-rose-500"
            >
              {rotating ? "Rotando…" : "Rotar clave"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RowMenu({
  item,
  onReveal,
  onCopyUser,
  onCopyPassword,
  onEdit,
  onDelete,
}: {
  item: VaultItemPlain;
  onReveal: () => void;
  onCopyUser: () => void;
  onCopyPassword: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(VAULT_BUTTON_GHOST, "h-8 w-8 hover:bg-white/[0.08]")}
          aria-label={`Más acciones para "${item.title}"`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn(VAULT_MENU_CONTENT, "w-52")}>
        <DropdownMenuItem onClick={onReveal} className={cn(VAULT_MENU_ITEM, "gap-2")}>
          <Eye className="h-4 w-4" /> Ver detalles
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={onCopyUser}
          className={cn(VAULT_MENU_ITEM, "gap-2")}
          disabled={!item.username_plain}
        >
          <Copy className="h-4 w-4" /> Copiar usuario
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onCopyPassword} className={cn(VAULT_MENU_ITEM, "gap-2")}>
          <Copy className="h-4 w-4" /> Copiar contraseña
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onEdit} className={cn(VAULT_MENU_ITEM, "gap-2")}>
          <Pencil className="h-4 w-4" /> Editar
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-white/[0.06]" />
        <DropdownMenuItem
          onClick={onDelete}
          className={cn(
            VAULT_MENU_ITEM,
            "gap-2 text-rose-400 focus:bg-rose-500/10 focus:text-rose-300",
          )}
        >
          <Trash2 className="h-4 w-4" /> Eliminar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SecretTableSkeleton() {
  return (
    <Card className={cn(VAULT_CARD, "overflow-hidden")} aria-label="Cargando secretos">
      <div className="hidden lg:block">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center gap-3 border-b border-white/[0.06] p-4 last:border-0"
          >
            <Skeleton className="h-9 w-9 shrink-0 rounded-xl bg-white/[0.06]" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/3 bg-white/[0.06]" />
              <Skeleton className="h-3 w-1/4 bg-white/[0.06]" />
            </div>
            <Skeleton className="h-6 w-24 bg-white/[0.06]" />
            <Skeleton className="h-6 w-28 bg-white/[0.06]" />
          </div>
        ))}
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2 lg:hidden">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-3 rounded-xl border border-white/[0.06] p-4">
            <Skeleton className="h-5 w-2/3 bg-white/[0.06]" />
            <Skeleton className="h-4 w-1/2 bg-white/[0.06]" />
            <Skeleton className="h-9 w-full bg-white/[0.06]" />
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function VaultPage() {
  const { status } = useVault();
  return (
    <section className={VAULT_SURFACE}>
      <div className="mx-auto w-full max-w-7xl">
        {status === "unlocked" ? <VaultBoard /> : <VaultUnlockScreen />}
      </div>
    </section>
  );
}

/** La página se monta dentro del VaultProvider (DEK con ciclo de vida de la página). */
export function VaultPageWithProvider() {
  return (
    <VaultProvider>
      <VaultPage />
    </VaultProvider>
  );
}
