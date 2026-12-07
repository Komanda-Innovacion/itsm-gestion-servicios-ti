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
      iconClass: "bg-primary/10 text-primary",
      active: !favOnly && expiryFilter === "all" && !hasActiveFilters,
      onClick: clearFilters,
      hint: "Ver todos",
    },
    {
      key: "favs",
      label: "Favoritos",
      value: stats.favs,
      icon: Star,
      iconClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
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
      iconClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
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
      iconClass: "bg-destructive/10 text-destructive",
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
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 shadow-[0_8px_24px_-12px_hsl(var(--primary))]">
            <KeyRound className="h-6 w-6 text-primary" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-bold tracking-tight">Bóveda de contraseñas</h2>
              <Badge
                variant="secondary"
                className="gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              >
                <ShieldCheck className="h-3 w-3" /> Desbloqueada
              </Badge>
            </div>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground">
              <span>Cifrado de extremo a extremo · solo administradores</span>
              <span aria-hidden className="text-border">
                •
              </span>
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3 w-3" /> Se bloquea tras 10 min sin actividad
              </span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setAccessOpen(true)} className="gap-2">
            <Users className="h-4 w-4" />
            Accesos
            <Badge variant="secondary" className="ml-0.5 tabular-nums">
              {envelopes.length}
            </Badge>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setInviteOpen(true)} className="gap-2">
            <UserPlus className="h-4 w-4" /> Invitar
          </Button>
          <Button variant="outline" size="sm" onClick={lock} className="gap-2">
            <Lock className="h-4 w-4" /> Bloquear
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setItemDialogOpen(true);
            }}
            className="gap-2 shadow-[0_8px_20px_-10px_hsl(var(--primary))]"
          >
            <Plus className="h-4 w-4" /> Nuevo secreto
          </Button>
        </div>
      </div>

      {vault?.rotation_required && (
        <Alert className="border-destructive/50 bg-destructive/5">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              Se revocó el acceso de un administrador. Rota la clave para que su copia deje de
              servir.
            </span>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => setRotateOpen(true)}
              className="gap-2"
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
              "rounded-2xl border bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              k.active ? "border-primary/60 ring-1 ring-primary/40" : "border-border",
            )}
          >
            <span
              className={cn(
                "mb-2 inline-flex h-8 w-8 items-center justify-center rounded-xl",
                k.iconClass,
              )}
            >
              <k.icon className="h-4 w-4" />
            </span>
            <span className="block text-2xl font-bold tabular-nums leading-none">{k.value}</span>
            <span className="mt-1 block text-xs text-muted-foreground">{k.label}</span>
          </button>
        ))}
      </div>

      {/* Barra de búsqueda y filtros (sticky) */}
      <div className="sticky top-0 z-10 -mx-1 bg-background/85 px-1 py-2 backdrop-blur-md">
        <div className="flex flex-col gap-3 xl:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre, usuario, URL o etiqueta…"
              className="h-11 bg-card pl-10 pr-16 shadow-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Buscar secretos"
            />
            <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
              {search ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setSearch("")}
                  aria-label="Limpiar búsqueda"
                >
                  <X className="h-4 w-4" />
                </Button>
              ) : (
                <kbd className="hidden rounded-md border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
                  ⌘K
                </kbd>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={folderFilter} onValueChange={setFolderFilter}>
              <SelectTrigger
                className="w-auto min-w-44 flex-1 bg-card sm:flex-none"
                aria-label="Filtrar por carpeta"
              >
                <SelectValue placeholder="Carpeta" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas las carpetas</SelectItem>
                {folders.map((f) => (
                  <SelectItem key={f} value={f}>
                    {f}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger
                className="w-auto min-w-44 flex-1 bg-card sm:flex-none"
                aria-label="Filtrar por categoría"
              >
                <SelectValue placeholder="Categoría" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas las categorías</SelectItem>
                {VAULT_CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant={favOnly ? "default" : "outline"}
              size="icon"
              aria-label="Solo favoritos"
              aria-pressed={favOnly}
              title="Solo favoritos"
              onClick={() => setFavOnly((v) => !v)}
              className="bg-card"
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
              className="bg-card"
            >
              <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
            </Button>
          </div>
        </div>
        {(expiryFilter !== "all" || hasActiveFilters) && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">
              {filtered.length} de {plains.length} secretos
            </span>
            {expiryFilter !== "all" && (
              <Badge variant="secondary" className="gap-1">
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
                className="h-auto p-0 text-xs"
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
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed py-16 text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
            <KeyRound className="h-8 w-8 text-primary" />
          </div>
          <h3 className="text-lg font-semibold">
            {hasActiveFilters ? "Sin resultados" : "Bóveda vacía"}
          </h3>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {hasActiveFilters
              ? "Ningún secreto coincide con los filtros. Ajusta la búsqueda o limpia los filtros."
              : "Guarda el primer secreto cifrado para empezar. Se cifra en tu navegador antes de guardarse."}
          </p>
          <div className="mt-4 flex gap-2">
            {hasActiveFilters ? (
              <Button variant="outline" onClick={clearFilters}>
                Limpiar filtros
              </Button>
            ) : (
              <Button
                onClick={() => {
                  setEditing(null);
                  setItemDialogOpen(true);
                }}
                className="gap-2"
              >
                <Plus className="h-4 w-4" /> Nuevo secreto
              </Button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Tabla densa — desktop */}
          <Card className="hidden overflow-hidden lg:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead className="w-10" aria-label="Favorito" />
                  <TableHead>Secreto</TableHead>
                  <TableHead className="w-36">Carpeta</TableHead>
                  <TableHead className="w-44">Categoría</TableHead>
                  <TableHead className="w-36">Vencimiento</TableHead>
                  <TableHead className="w-40 text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => {
                  const daysLeft = daysUntilExpiry(item.expires_at);
                  const expiry = expiryText(daysLeft);
                  return (
                    <TableRow key={item.id} className="group">
                      <TableCell className="pr-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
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
                              item.favorite
                                ? "fill-amber-400 text-amber-400"
                                : "text-muted-foreground/60",
                            )}
                          />
                        </Button>
                      </TableCell>
                      <TableCell>
                        <div className="flex min-w-0 items-center gap-3">
                          <VaultCategoryIcon category={item.category} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold leading-tight">{item.title}</p>
                            <p className="truncate font-mono text-xs text-muted-foreground">
                              {item.username_plain || "—"}
                            </p>
                          </div>
                          {item.totp_seed_plain && (
                            <Badge variant="outline" className="shrink-0 text-[10px]">
                              TOTP
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="max-w-32 truncate">
                          {item.folder}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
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
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-primary hover:bg-primary/10 hover:text-primary"
                            title="Copiar contraseña"
                            aria-label={`Copiar contraseña de "${item.title}"`}
                            onClick={() => copyText(item, "Contraseña", item.password_plain)}
                          >
                            <Copy className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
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
                <Card key={item.id} className="flex flex-col transition-shadow hover:shadow-md">
                  <CardContent className="flex flex-1 flex-col gap-3 p-4">
                    <div className="flex items-start gap-3">
                      <VaultCategoryIcon category={item.category} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold leading-tight">{item.title}</p>
                        <p className="truncate font-mono text-xs text-muted-foreground">
                          {item.username_plain || "—"}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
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
                      <Badge variant="secondary">{item.folder}</Badge>
                      <Badge variant="outline">{categoryLabel(item.category)}</Badge>
                      {item.totp_seed_plain && <Badge variant="outline">TOTP</Badge>}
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
                        className="flex-1 gap-1.5"
                        onClick={() => openReveal(item)}
                      >
                        <Eye className="h-3.5 w-3.5" /> Ver
                      </Button>
                      <Button
                        variant="default"
                        size="sm"
                        className="flex-1 gap-1.5"
                        onClick={() => copyText(item, "Contraseña", item.password_plain)}
                      >
                        <Copy className="h-3.5 w-3.5" /> Copiar clave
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
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar secreto</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará «{deleteTarget?.title}» de la bóveda compartida. Esta acción queda
              auditada y no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={rotateOpen} onOpenChange={setRotateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rotar clave de la bóveda</DialogTitle>
            <DialogDescription>
              Genera una DEK nueva y re-cifra todos los secretos. Los demás administradores perderán
              el acceso y deberán ser re-invitados. Confirma con tu contraseña maestra.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-xl bg-muted/60 p-3 text-sm tabular-nums">
            <RefreshCw className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span>
              Se re-cifrarán <strong>{rows.length} secretos</strong> y se revocará a{" "}
              <strong>{Math.max(envelopes.length - 1, 0)} administradores</strong>.
            </span>
          </div>
          <Input
            type="password"
            placeholder="Tu contraseña maestra"
            value={rotatePassword}
            onChange={(e) => setRotatePassword(e.target.value)}
            aria-label="Tu contraseña maestra para rotar"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRotateOpen(false)} disabled={rotating}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={handleRotate}
              disabled={rotating || rotatePassword.length < 12}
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
          className="h-8 w-8"
          aria-label={`Más acciones para "${item.title}"`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onClick={onReveal} className="gap-2">
          <Eye className="h-4 w-4" /> Ver detalles
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onCopyUser} className="gap-2" disabled={!item.username_plain}>
          <Copy className="h-4 w-4" /> Copiar usuario
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onCopyPassword} className="gap-2">
          <Copy className="h-4 w-4" /> Copiar contraseña
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onEdit} className="gap-2">
          <Pencil className="h-4 w-4" /> Editar
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={onDelete}
          className="gap-2 text-destructive focus:text-destructive"
        >
          <Trash2 className="h-4 w-4" /> Eliminar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SecretTableSkeleton() {
  return (
    <Card className="overflow-hidden" aria-label="Cargando secretos">
      <div className="hidden lg:block">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 border-b p-4 last:border-0">
            <Skeleton className="h-9 w-9 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-1/4" />
            </div>
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-6 w-28" />
          </div>
        ))}
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2 lg:hidden">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-3 rounded-xl border p-4">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function VaultPage() {
  const { status } = useVault();
  return status === "unlocked" ? <VaultBoard /> : <VaultUnlockScreen />;
}

/** La página se monta dentro del VaultProvider (DEK con ciclo de vida de la página). */
export function VaultPageWithProvider() {
  return (
    <VaultProvider>
      <VaultPage />
    </VaultProvider>
  );
}
