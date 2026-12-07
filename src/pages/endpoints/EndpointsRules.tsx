import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Copy, Check, SlidersHorizontal } from "lucide-react";
import { useEndpointRules, useUpdateEndpointRule } from "@/hooks/useEndpointQueries";
import { useAnalyticsSettings, useRiskWeights } from "@/hooks/useEndpointAnalytics";
import { updateSetting, updateRiskWeight } from "@/services/endpointAnalyticsService";
import { endpointService } from "@/services/endpointService";
import { fetchBusinessUnits } from "@/services/assetService";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  PageHeader,
  SeverityBadge,
  TableSkeleton,
  EmptyState,
  humanMinutes,
} from "@/components/endpoints/endpoint-ui";

export default function EndpointsRules() {
  const { data: rules, isLoading } = useEndpointRules();
  const update = useUpdateEndpointRule();
  const { data: units } = useQuery({
    queryKey: ["business-units"],
    queryFn: fetchBusinessUnits,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });
  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => endpointService.fetchTicketCategories(),
    staleTime: 5 * 60_000,
  });
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [generating, setGenerating] = useState(false);

  const copyToken = async () => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Copia manual: selecciona el texto");
    }
  };

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Reglas y automatización"
        description="Se habilitan y ajustan sin modificar código. Solo crean tickets con auto-ticket activo y persistencia cumplida. Deduplicación por equipo + regla."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Reglas configuradas</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <TableSkeleton rows={7} />
          ) : (rules ?? []).length === 0 ? (
            <EmptyState title="Sin reglas" hint="No hay reglas de monitoreo configuradas." />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-card">
                  <TableRow>
                    <TableHead>Regla</TableHead>
                    <TableHead>Persistencia</TableHead>
                    <TableHead>Severidad</TableHead>
                    <TableHead>Categoría ticket</TableHead>
                    <TableHead>Ticket</TableHead>
                    <TableHead className="text-right">Habilitada</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(rules ?? []).map((r) => (
                    <TableRow key={r.id} className="hover:bg-muted/50">
                      <TableCell>
                        <p className="font-mono text-xs">{r.rule_code}</p>
                        <p className="font-medium">{r.name}</p>
                        {r.description && (
                          <p className="max-w-md text-xs text-muted-foreground">{r.description}</p>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {humanMinutes(r.persistence_minutes)}
                      </TableCell>
                      <TableCell>
                        <SeverityBadge value={r.severity} />
                      </TableCell>
                      <TableCell>
                        <Select
                          value={r.category_id ?? "none"}
                          onValueChange={(v) =>
                            update.mutate(
                              { id: r.id, patch: { category_id: v === "none" ? null : v } },
                              {
                                onSuccess: () =>
                                  toast.success(`Categoría actualizada en ${r.rule_code}`),
                                onError: () => toast.error("Sin permiso o error al guardar"),
                              },
                            )
                          }
                        >
                          <SelectTrigger
                            className="w-[170px]"
                            aria-label={`Categoría de ticket para regla ${r.rule_code}`}
                          >
                            <SelectValue placeholder="Sin categoría" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Sin categoría</SelectItem>
                            {(categories ?? []).map((c) => (
                              <SelectItem key={c.id} value={c.id}>
                                {c.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        {r.auto_ticket ? (
                          <Badge
                            variant="outline"
                            className="border-sky-500/30 bg-sky-500/10 font-medium capitalize text-sky-700 dark:text-sky-400"
                          >
                            Auto · {r.ticket_priority}
                          </Badge>
                        ) : (
                          <span className="text-sm text-muted-foreground">Solo alerta</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Switch
                          checked={r.enabled}
                          disabled={update.isPending}
                          onCheckedChange={(v) => {
                            update.mutate(
                              { id: r.id, patch: { enabled: v } },
                              {
                                onSuccess: () =>
                                  toast.success(
                                    `Regla ${r.rule_code} ${v ? "habilitada" : "deshabilitada"}`,
                                  ),
                                onError: () => toast.error("Sin permiso o error al guardar"),
                              },
                            );
                          }}
                          aria-label={`${r.enabled ? "Deshabilitar" : "Habilitar"} regla ${r.rule_code}`}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <AnalyticsThresholdsCard />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4" aria-hidden /> Token de enrolamiento
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Un token por equipo, un solo uso, vence en 7 días. Se muestra una sola vez: cópialo
            antes de cerrar.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={generating}
              onClick={async () => {
                setGenerating(true);
                try {
                  const t = await endpointService.createEnrollToken();
                  setToken(t);
                  setCopied(false);
                  toast.success("Token generado");
                } catch {
                  toast.error("Sin permiso o error al generar");
                } finally {
                  setGenerating(false);
                }
              }}
            >
              {generating ? "Generando…" : "Generar token"}
            </Button>
            {token && (
              <Button variant="outline" onClick={copyToken} aria-label="Copiar token">
                {copied ? (
                  <Check className="mr-2 h-4 w-4" aria-hidden />
                ) : (
                  <Copy className="mr-2 h-4 w-4" aria-hidden />
                )}
                {copied ? "Copiado" : "Copiar"}
              </Button>
            )}
          </div>
          {token && (
            <Input
              readOnly
              value={token}
              onFocus={(e) => e.target.select()}
              className="font-mono text-xs"
              aria-label="Token generado"
            />
          )}
          {(units ?? []).length > 0 && (
            <p className="text-xs text-muted-foreground">
              {(units ?? []).length} sucursales disponibles para asignar al enrolar.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** Umbrales de analítica y ponderaciones de riesgo. Solo admin (la ruta ya lo exige
 *  y las políticas RLS restringen la escritura a role='admin'). */
function AnalyticsThresholdsCard() {
  const qc = useQueryClient();
  const { data: s, isLoading } = useAnalyticsSettings();
  const { data: weights } = useRiskWeights();
  const [vals, setVals] = useState<Record<string, string>>({});
  const [wVals, setWVals] = useState<Record<string, string>>({});

  const saveSetting = useMutation({
    mutationFn: ({ key, value }: { key: string; value: Record<string, unknown> }) =>
      updateSetting(key, value),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["endpoint-analytics-settings"] });
      toast.success("Umbral guardado");
    },
    onError: () => toast.error("Sin permiso o error al guardar"),
  });
  const saveWeight = useMutation({
    mutationFn: ({ factor, weight }: { factor: string; weight: number }) =>
      updateRiskWeight(factor, { weight }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["endpoint-risk-weights"] });
      toast.success("Ponderación guardada");
    },
    onError: () => toast.error("Sin permiso o error al guardar"),
  });

  const num = (key: string, current: number) => vals[key] ?? String(current);
  const setNum = (key: string, v: string) => setVals((p) => ({ ...p, [key]: v }));
  const commit = (key: string, field: string) => {
    const v = Number(vals[key]);
    if (!Number.isFinite(v) || v < 0) {
      toast.error("Valor inválido");
      return;
    }
    saveSetting.mutate({ key, value: { [field]: v } });
  };

  if (isLoading || !s) return null;

  const fields: { key: string; field: string; label: string; current: number; suffix: string }[] = [
    {
      key: "disk_warn_pct",
      field: "pct",
      label: "Disco: advertencia bajo",
      current: s.diskWarnPct,
      suffix: "% libre",
    },
    {
      key: "disk_crit_pct",
      field: "pct",
      label: "Disco: crítico bajo",
      current: s.diskCritPct,
      suffix: "% libre",
    },
    {
      key: "comm_stale_hours",
      field: "hours",
      label: "Reporte atrasado tras",
      current: s.commStaleHours,
      suffix: "h",
    },
    {
      key: "comm_offline_hours",
      field: "hours",
      label: "Sin comunicación tras",
      current: s.commOfflineHours,
      suffix: "h",
    },
    {
      key: "sec_update_max_age_days",
      field: "days",
      label: "Atraso update seguridad",
      current: s.secUpdateMaxAgeDays,
      suffix: "días",
    },
    {
      key: "reboot_max_hours",
      field: "hours",
      label: "Reinicio pendiente máx.",
      current: s.rebootMaxHours,
      suffix: "h",
    },
    {
      key: "hw_min_ram_gb",
      field: "gb",
      label: "RAM mínima perfil estándar",
      current: s.hwMinRamGb,
      suffix: "GB",
    },
    {
      key: "hw_min_disk_gb",
      field: "gb",
      label: "Disco mínimo perfil estándar",
      current: s.hwMinDiskGb,
      suffix: "GB",
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <SlidersHorizontal className="h-4 w-4" aria-hidden /> Umbrales de analítica y riesgo
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {fields.map((f) => (
            <label key={f.key} className="space-y-1 text-sm">
              <span className="font-medium">
                {f.label} <span className="text-muted-foreground">({f.suffix})</span>
              </span>
              <div className="flex gap-2">
                <Input
                  type="number"
                  min={0}
                  value={num(f.key, f.current)}
                  onChange={(e) => setNum(f.key, e.target.value)}
                  onBlur={() => {
                    if (num(f.key, f.current) !== String(f.current)) commit(f.key, f.field);
                  }}
                  aria-label={f.label}
                />
              </div>
            </label>
          ))}
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">
            Ponderaciones de riesgo (0-100 por factor, score explicable)
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(weights ?? []).map((w) => (
              <label key={w.factor} className="space-y-1 text-sm">
                <span className="font-medium">
                  {w.label} <span className="text-muted-foreground">({w.kind})</span>
                </span>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={wVals[w.factor] ?? String(w.weight)}
                  onChange={(e) => setWVals((p) => ({ ...p, [w.factor]: e.target.value }))}
                  onBlur={() => {
                    const v = Number(wVals[w.factor]);
                    if (wVals[w.factor] == null || String(v) === String(w.weight)) return;
                    if (!Number.isFinite(v) || v < 0 || v > 100) {
                      toast.error("Valor inválido");
                      return;
                    }
                    saveWeight.mutate({ factor: w.factor, weight: v });
                  }}
                  aria-label={`Peso ${w.label}`}
                />
              </label>
            ))}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Los cambios aplican a Salud, Seguridad y matriz de riesgo. Solo administradores.
        </p>
      </CardContent>
    </Card>
  );
}
