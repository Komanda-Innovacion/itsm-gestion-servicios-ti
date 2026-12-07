import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Monitor,
  MonitorCheck,
  WifiOff,
  RefreshCw,
  AlertTriangle,
  HardDrive,
  XCircle,
  RotateCcw,
  ShieldCheck,
  Download,
  ArrowUpRight,
  BellRing,
  Gauge,
} from "lucide-react";
import { useExtendedKpis } from "@/hooks/useEndpointAnalytics";
import { fetchBusinessUnits } from "@/services/assetService";
import type { ExtendedKpis } from "@/services/endpointAnalyticsService";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/endpoints/endpoint-ui";

interface KpiDef {
  key: string;
  label: string;
  hint: string;
  icon: React.ElementType;
  tint: string;
  value: (k: ExtendedKpis) => number | string;
  deltaKey?: string;
  to: string;
}

/** 10 KPIs del §3. Cobertura y alertas se agregan a los 8 existentes. */
const KPIS: KpiDef[] = [
  {
    key: "total",
    label: "Endpoints",
    hint: "Agentes activos autorizados",
    icon: Monitor,
    tint: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
    value: (k) => k.total,
    deltaKey: "total",
    to: "/endpoints/inventario",
  },
  {
    key: "coverage",
    label: "Cobertura del agente",
    hint: "% del inventario esperado",
    icon: Gauge,
    tint: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
    value: (k) => (k.coveragePct == null ? "—" : `${k.coveragePct}%`),
    to: "/endpoints/inventario",
  },
  {
    key: "ok",
    label: "Reportan",
    hint: "Dentro del intervalo esperado",
    icon: MonitorCheck,
    tint: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    value: (k) => k.ok,
    deltaKey: "ok",
    to: "/endpoints/inventario?comm=ok",
  },
  {
    key: "down",
    label: "Sin comunicación",
    hint: "Atrasados + sin comunicación",
    icon: WifiOff,
    tint: "bg-destructive/10 text-destructive",
    value: (k) => k.stale + k.offline + k.neverSeen,
    to: "/endpoints/inventario?comm=offline",
  },
  {
    key: "pending",
    label: "Updates pendientes",
    hint: "Detectadas, no instaladas",
    icon: RefreshCw,
    tint: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    value: (k) => k.pendingUpdates,
    deltaKey: "pendingUpdates",
    to: "/endpoints/actualizaciones",
  },
  {
    key: "critical",
    label: "Seguridad prioritarias",
    hint: "Clasificación de la fuente",
    icon: AlertTriangle,
    tint: "bg-destructive/10 text-destructive",
    value: (k) => k.criticalUpdates,
    to: "/endpoints/actualizaciones",
  },
  {
    key: "alerts",
    label: "Alertas abiertas",
    hint: "Requieren atención",
    icon: BellRing,
    tint: "bg-orange-500/10 text-orange-600 dark:text-orange-400",
    value: (k) => k.openAlerts,
    to: "/endpoints/estadisticas?tab=riesgo",
  },
  {
    key: "disk",
    label: "Poco espacio",
    hint: "< umbral crítico configurable",
    icon: HardDrive,
    tint: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    value: (k) => k.lowDisk,
    to: "/endpoints/salud",
  },
  {
    key: "errors",
    label: "Errores de instalación",
    hint: "Requieren revisión",
    icon: XCircle,
    tint: "bg-destructive/10 text-destructive",
    value: (k) => k.installErrors,
    to: "/endpoints/actualizaciones",
  },
  {
    key: "reboot",
    label: "Reinicio pendiente",
    hint: "Fuera de ventana",
    icon: RotateCcw,
    tint: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
    value: (k) => k.rebootPending,
    to: "/endpoints/salud",
  },
];

function Delta({ v }: { v: number | null | undefined }) {
  if (v == null)
    return <span className="text-[11px] text-muted-foreground">sin periodo previo</span>;
  const up = v > 0;
  return (
    <span
      className={cn(
        "text-[11px] font-medium tabular-nums",
        up
          ? "text-amber-600 dark:text-amber-400"
          : v < 0
            ? "text-emerald-600 dark:text-emerald-400"
            : "text-muted-foreground",
      )}
    >
      {up ? "▲" : v < 0 ? "▼" : "＝"} {Math.abs(v)} pp vs previo
    </span>
  );
}

export default function EndpointsDashboard() {
  const [bu, setBu] = useState<string>("all");
  const { data: kpis, isLoading } = useExtendedKpis(bu === "all" ? undefined : bu);
  const { data: units } = useQuery({
    queryKey: ["business-units"],
    queryFn: fetchBusinessUnits,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });
  const compliance = kpis?.compliancePct ?? null;

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Gestión de Endpoints"
        description="Estado operativo, actualizaciones y alertas de los equipos Windows. Selecciona un indicador para ver el listado con filtros aplicados."
        actions={
          <Select value={bu} onValueChange={setBu} aria-label="Filtrar por sucursal">
            <SelectTrigger className="w-56">
              <SelectValue placeholder="Todas las sucursales" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las sucursales</SelectItem>
              {(units ?? []).map((u: { id: string; name: string }) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {isLoading || !kpis ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {KPIS.map((c) => (
              <Link
                key={c.key}
                to={c.to}
                className="group rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={`${c.label}: ${c.value(kpis)}. Ver listado`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={cn("flex h-9 w-9 items-center justify-center rounded-xl", c.tint)}
                  >
                    <c.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <ArrowUpRight
                    className="h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                    aria-hidden
                  />
                </div>
                <p className="mt-3 text-3xl font-bold tabular-nums tracking-tight">
                  {c.value(kpis)}
                </p>
                <p className="text-sm font-medium">{c.label}</p>
                <p className="text-xs text-muted-foreground">{c.hint}</p>
                {c.deltaKey && <Delta v={kpis.deltas[c.deltaKey]} />}
              </Link>
            ))}
          </div>

          <Card>
            <CardContent className="flex flex-wrap items-center gap-4 p-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-40 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-medium">Cumplimiento de actualizaciones</p>
                  <p className="text-sm font-bold tabular-nums">
                    {compliance != null ? `${compliance}%` : "—"}
                  </p>
                </div>
                <Progress
                  value={compliance ?? 0}
                  className="mt-2 h-2"
                  aria-label={`Cumplimiento ${compliance ?? 0} por ciento`}
                />
              </div>
              <p className="w-full text-xs text-muted-foreground">
                Equipos en línea sin pendientes sobre agentes activos. «—» significa sin datos
                suficientes, nunca un estado inventado.
                {kpis.asOf && <> Corte: {new Date(kpis.asOf).toLocaleString("es-MX")}.</>}
              </p>
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Download className="h-4 w-4" aria-hidden /> Agente Windows (piloto v1.0.0)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <a
                href={`${window.location.origin}/downloads/Instalar-Agente-Endpoints.cmd`}
                download
              >
                <Download className="mr-2 h-4 w-4" aria-hidden /> Instalador un clic (.cmd)
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={`${window.location.origin}/downloads/endpoint-agent-v1.0.0.zip`} download>
                <Download className="mr-2 h-4 w-4" aria-hidden /> Agente (.zip)
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={`${window.location.origin}/downloads/endpoint-agent-v1.0.0.sha256`} download>
                SHA-256
              </a>
            </Button>
          </div>
          <div className="text-sm">
            <p className="font-medium">
              Instalación en cada equipo (doble clic al .cmd como administrador, pega el token
              cuando lo pida):
            </p>
            <Input
              readOnly
              className="mt-1 font-mono text-xs"
              value={`Invoke-WebRequest -Uri "${window.location.origin}/downloads/endpoint-agent-v1.0.0.zip" -OutFile "$env:TEMP\\endpoint-agent.zip"; Expand-Archive -Path "$env:TEMP\\endpoint-agent.zip" -DestinationPath "$env:TEMP\\epagent" -Force; cd "$env:TEMP\\epagent\\endpoint-agent"; .\\Install.ps1 -ItsmUrl "https://oveqaxavcsskanbsrrzx.supabase.co" -EnrollToken "<TOKEN-DE-UN-USO>"`}
              onFocus={(e) => e.target.select()}
              aria-label="Comando de instalación manual"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Genera un token por equipo en Endpoints → Reglas (requiere admin) y sustituye{" "}
              <code>&lt;TOKEN-DE-UN-USO&gt;</code>. Verifica con <code>.\Diagnose.ps1</code>.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
