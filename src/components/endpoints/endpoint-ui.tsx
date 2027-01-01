import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { Inbox } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatInTimezone } from "@/config/timezone";

// Tono semántico unificado del módulo (dark-safe)
const TINT: Record<string, string> = {
  emerald: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  amber: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  red: "border-destructive/30 bg-destructive/10 text-destructive",
  sky: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
  violet: "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-400",
  muted: "border-border bg-muted text-muted-foreground",
};

export function PageHeader({
  title,
  titleAccessory,
  description,
  actions,
  above,
}: {
  title: string;
  /** Contenido opcional junto al título (ayudas contextuales, tooltips). */
  titleAccessory?: React.ReactNode;
  description?: string;
  actions?: React.ReactNode;
  /** Contenido opcional sobre el título (migas de pan, contexto del registro). */
  above?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        {above}
        <div className="flex items-center gap-1.5">
          <h1 className="type-page-title">{title}</h1>
          {titleAccessory}
        </div>
        {description && (
          <p className="type-meta mt-1 max-w-2xl">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const COMM: Record<string, { label: string; tint: string; dot: string }> = {
  ok: { label: "En línea", tint: TINT.emerald, dot: "bg-emerald-500" },
  stale: { label: "Intermitente", tint: TINT.amber, dot: "bg-amber-500" },
  offline: { label: "Desconectado", tint: TINT.red, dot: "bg-destructive" },
  never_seen: { label: "Sin datos", tint: TINT.muted, dot: "bg-muted-foreground" },
};

export function CommStatusBadge({ status }: { status?: string | null }) {
  const c = COMM[status ?? ""] ?? COMM.never_seen;
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-medium", c.tint)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", c.dot)} aria-hidden />
      {c.label}
    </Badge>
  );
}

const SEV: Record<string, string> = {
  baja: TINT.sky,
  media: TINT.amber,
  alta: "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-400",
  critica: TINT.red,
  critical: TINT.red,
};

export function SeverityBadge({ value }: { value?: string | null }) {
  const v = (value ?? "").toLowerCase();
  return (
    <Badge variant="outline" className={cn("font-medium capitalize", SEV[v] ?? TINT.muted)}>
      {value ?? "—"}
    </Badge>
  );
}

const USTATE: Record<string, { label: string; tint: string }> = {
  pending: { label: "Detectada", tint: TINT.amber },
  installed: { label: "Instalada", tint: TINT.emerald },
  failed: { label: "Falló", tint: TINT.red },
  hidden: { label: "Oculta", tint: TINT.muted },
  unknown: { label: "Desconocida", tint: TINT.muted },
};

export function UpdateStateBadge({ state }: { state?: string | null }) {
  const s = USTATE[state ?? ""] ?? USTATE.unknown;
  return (
    <Badge variant="outline" className={cn("font-medium", s.tint)}>
      {s.label}
    </Badge>
  );
}

const ACTION_TINT: Record<string, string> = {
  ticket_created: TINT.red,
  ticket_updated: TINT.amber,
  ticket_resolved: TINT.emerald,
  alert_opened: TINT.sky,
  alert_updated: TINT.sky,
  skipped_dedup: TINT.muted,
  error: TINT.red,
};

export function ActionBadge({ action }: { action: string }) {
  return (
    <Badge variant="outline" className={cn("font-mono text-xs", ACTION_TINT[action] ?? TINT.muted)}>
      {action}
    </Badge>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-muted">
        <Inbox className="h-5 w-5 text-muted-foreground" />
      </span>
      <p className="font-medium">{title}</p>
      {hint && <p className="type-meta max-w-sm">{hint}</p>}
      {action}
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4" aria-label="Cargando">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

export function ClearFiltersButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClick}>
      Limpiar filtros
    </Button>
  );
}

/** Distancia relativa en español ("hace 3 horas") con fecha absoluta en title. */
export function RelativeTime({
  iso,
  fallback = "sin datos",
}: {
  iso?: string | null;
  fallback?: string;
}) {
  if (!iso) return <span className="text-muted-foreground">{fallback}</span>;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return <span className="text-muted-foreground">{fallback}</span>;
  return (
    <span
      title={formatInTimezone(iso, { dateStyle: "medium", timeStyle: "short" })}
      className="tabular-nums"
    >
      {formatDistanceToNow(d, { addSuffix: true, locale: es })}
    </span>
  );
}

export function humanMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  if (min < 1440) return `${Math.round(min / 60)} h`;
  return `${Math.round(min / 1440)} d`;
}

export function formatGB(mb?: number | null): string {
  if (mb == null) return "—";
  return mb >= 1024 ? `${(mb / 1024).toFixed(mb >= 10240 ? 0 : 1)} GB` : `${Math.round(mb)} MB`;
}
