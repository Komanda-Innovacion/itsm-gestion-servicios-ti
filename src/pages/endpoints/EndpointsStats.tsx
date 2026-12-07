import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Download } from "lucide-react";
import { downloadCsv, classifyOs, osSupport } from "@/services/endpointAnalyticsService";
import {
  useAnalyticsEndpoints,
  useRiskScores,
  useEndpointTicketsStats,
  useComplianceData,
  useAnalyticsSettings,
} from "@/hooks/useEndpointAnalytics";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PageHeader,
  EmptyState,
  TableSkeleton,
  RelativeTime,
} from "@/components/endpoints/endpoint-ui";
import { OsDonutCard, SimpleBarCard } from "@/components/endpoints/analytics/AnalyticsCards";

const RISK_TINT: Record<string, string> = {
  alto: "border-destructive/30 bg-destructive/10 text-destructive",
  medio: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  bajo: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  sin_datos: "border-border bg-muted text-muted-foreground",
};

export default function EndpointsStats() {
  const [params] = useSearchParams();
  const [riskFilter, setRiskFilter] = useState("all");
  const { data: risks, endpoints, isLoading: risksLoading } = useRiskScores();
  const { data: ticketStats } = useEndpointTicketsStats();
  const { data: compliance } = useComplianceData();
  const { data: settings } = useAnalyticsSettings();
  const { data: allEndpoints } = useAnalyticsEndpoints();

  const riskRows = useMemo(() => {
    const byId = new Map((endpoints ?? []).map((e) => [e.id, e]));
    return (risks ?? [])
      .map((r) => ({ ...r, e: byId.get(r.endpointId) }))
      .filter((r) => riskFilter === "all" || r.level === riskFilter)
      .sort((a, b) => b.score - a.score);
  }, [risks, endpoints, riskFilter]);

  const osData = useMemo(() => {
    const c: Record<string, number> = {};
    (allEndpoints ?? []).forEach((e) => {
      const k = classifyOs(e.os_name);
      c[k] = (c[k] ?? 0) + 1;
    });
    return Object.entries(c).map(([name, value]) => ({ name, value }));
  }, [allEndpoints]);

  const makerData = useMemo(() => {
    const c: Record<string, number> = {};
    (allEndpoints ?? []).forEach((e) => {
      const k = [e.manufacturer, e.model].filter(Boolean).join(" ").trim() || "Desconocido";
      c[k] = (c[k] ?? 0) + 1;
    });
    return Object.entries(c)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, value]) => ({ name: name.length > 24 ? `${name.slice(0, 23)}…` : name, value }));
  }, [allEndpoints]);

  const ramData = useMemo(() => {
    const b = [
      { name: "<4GB", value: 0 },
      { name: "4-8GB", value: 0 },
      { name: "8-16GB", value: 0 },
      { name: ">16GB", value: 0 },
      { name: "desconocido", value: 0 },
    ];
    (allEndpoints ?? []).forEach((e) => {
      const gb = e.ram_total_mb == null ? null : e.ram_total_mb / 1024;
      if (gb == null) b[4].value++;
      else if (gb < 4) b[0].value++;
      else if (gb < 8) b[1].value++;
      else if (gb <= 16) b[2].value++;
      else b[3].value++;
    });
    return b;
  }, [allEndpoints]);

  const hwMin = settings?.hwMinRamGb ?? 8;
  const renewalRows = useMemo(
    () =>
      (allEndpoints ?? [])
        .map((e) => {
          const missing: string[] = [];
          if (!e.asset_id) missing.push("sin vínculo a inventario (fecha adquisición desconocida)");
          if (e.ram_total_mb == null) missing.push("sin RAM reportada");
          const weakHw = e.ram_total_mb != null && e.ram_total_mb / 1024 < hwMin;
          return { e, eol: osSupport(e.os_name, e.os_build) === "fin_soporte", weakHw, missing };
        })
        .filter((r) => r.eol || r.weakHw || r.missing.length > 0),
    [allEndpoints, hwMin],
  );

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Estadísticas e historial"
        description="Riesgo tecnológico explicable, relación con Help Desk, renovación y distribuciones del parque. Sin datos inventados: lo desconocido se etiqueta como tal."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              downloadCsv(
                "riesgo-endpoints.csv",
                riskRows.map((r) => ({
                  hostname: r.e?.hostname ?? "",
                  nivel: r.level,
                  puntaje: r.score,
                  factores: r.factors.map((f) => `${f.label} (+${f.points})`).join("; "),
                  sin_datos: r.missingData ? "sí" : "no",
                })),
              )
            }
            aria-label="Exportar matriz de riesgo a CSV"
          >
            <Download className="mr-2 h-4 w-4" aria-hidden /> CSV riesgo
          </Button>
        }
      />

      <Tabs defaultValue={params.get("tab") ?? "riesgo"}>
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="riesgo">Riesgo</TabsTrigger>
          <TabsTrigger value="inventario">Parque</TabsTrigger>
          <TabsTrigger value="helpdesk">Help Desk</TabsTrigger>
          <TabsTrigger value="renovacion">Renovación</TabsTrigger>
        </TabsList>

        <TabsContent value="riesgo" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={riskFilter}
              onValueChange={setRiskFilter}
              aria-label="Filtrar por nivel de riesgo"
            >
              <SelectTrigger className="w-48">
                <SelectValue placeholder="Todos los niveles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los niveles</SelectItem>
                <SelectItem value="alto">Alto (≥50)</SelectItem>
                <SelectItem value="medio">Medio (25-49)</SelectItem>
                <SelectItem value="bajo">Bajo (&lt;25)</SelectItem>
                <SelectItem value="sin_datos">Sin datos</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Ponderaciones configurables por admin en Reglas. Cada fila muestra qué factores
              sumaron.
            </p>
          </div>
          <Card>
            <CardContent className="p-0">
              {risksLoading ? (
                <TableSkeleton />
              ) : riskRows.length === 0 ? (
                <EmptyState title="Sin equipos" hint="Ningún equipo en este nivel de riesgo." />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Equipo</TableHead>
                        <TableHead className="text-right">Puntaje</TableHead>
                        <TableHead>Nivel</TableHead>
                        <TableHead>Factores que contribuyen</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {riskRows.slice(0, 100).map((r) => (
                        <TableRow key={r.endpointId} className="hover:bg-muted/50">
                          <TableCell>
                            <Link
                              className="font-medium text-primary hover:underline"
                              to={`/endpoints/${r.endpointId}`}
                            >
                              {r.e?.hostname ?? r.endpointId.slice(0, 8)}
                            </Link>
                          </TableCell>
                          <TableCell className="text-right font-bold tabular-nums">
                            {r.level === "sin_datos" ? "—" : r.score}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={RISK_TINT[r.level]}>
                              {r.level === "sin_datos" ? "sin datos" : r.level}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-md text-xs text-muted-foreground">
                            {r.factors.length === 0
                              ? "Sin factores activos o sin reporte (falta de información, no riesgo cero)."
                              : r.factors
                                  .map((f) => `${f.label} (+${f.points}, ${f.kind})`)
                                  .join(" · ")}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="inventario" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <OsDonutCard data={osData} to="/endpoints/inventario" />
            <SimpleBarCard
              title="Fabricante y modelo"
              hint="Top 10 para detectar homogeneidad y oportunidades de estandarización."
              data={makerData}
              color="#8b5cf6"
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <SimpleBarCard
              title="RAM instalada"
              hint={`Criterio configurable: mínimo ${hwMin} GB según perfil estándar (no por antigüedad).`}
              data={ramData}
            />
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Antigüedad documentada</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  La antigüedad se calcula solo con fecha de adquisición del Inventario (vínculo{" "}
                  <code>asset_id</code>).
                  {(allEndpoints ?? []).filter((e) => !e.asset_id).length} endpoint(s) sin vínculo →
                  antigüedad desconocida. La fecha de instalación del agente nunca se usa como
                  sustituto.
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Cumplimiento global:{" "}
                  {compliance
                    ? compliance
                        .map(
                          (c: { business_unit: string; cumplen: number; evaluables: number }) =>
                            `${c.business_unit}: ${c.evaluables ? Math.round((c.cumplen / c.evaluables) * 100) : "—"}%`,
                        )
                        .join(" · ")
                    : "sin datos"}
                  . Denominador: agentes activos con reporte reciente.
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="helpdesk" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Tickets por equipo (relaciones verificadas)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {!ticketStats || ticketStats.length === 0 ? (
                <EmptyState
                  title="Sin tickets vinculados"
                  hint="Solo se cuentan tickets con marcador [endpoint:id] o creados por reglas del agente. No se atribuye ningún ticket sin relación fiable."
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Equipo</TableHead>
                        <TableHead className="text-right">Tickets</TableHead>
                        <TableHead className="text-right">Abiertos</TableHead>
                        <TableHead>Ver</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(
                        ticketStats as {
                          endpoint_id: string;
                          hostname: string;
                          tickets_total: number;
                          tickets_abiertos: number;
                        }[]
                      ).map((t) => (
                        <TableRow key={t.endpoint_id} className="hover:bg-muted/50">
                          <TableCell>
                            <Link
                              className="font-medium text-primary hover:underline"
                              to={`/endpoints/${t.endpoint_id}`}
                            >
                              {t.hostname}
                            </Link>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {t.tickets_total}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {t.tickets_abiertos}
                          </TableCell>
                          <TableCell>
                            <Link
                              className="text-xs text-primary hover:underline"
                              to={`/helpdesk/tickets?search=${encodeURIComponent(t.hostname)}`}
                            >
                              Tickets
                            </Link>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="renovacion" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Candidatos a renovación (priorizado)</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {renewalRows.length === 0 ? (
                <EmptyState
                  title="Sin candidatos"
                  hint="Ningún equipo cumple criterios de renovación con los datos actuales."
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Equipo</TableHead>
                        <TableHead>Motivo</TableHead>
                        <TableHead>Datos faltantes</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {renewalRows.slice(0, 100).map((r) => (
                        <TableRow key={r.e.id} className="hover:bg-muted/50">
                          <TableCell>
                            <Link
                              className="font-medium text-primary hover:underline"
                              to={`/endpoints/${r.e.id}`}
                            >
                              {r.e.hostname}
                            </Link>
                            <div className="text-xs text-muted-foreground">
                              {[r.e.manufacturer, r.e.model].filter(Boolean).join(" ")}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            {[
                              r.eol && "SO fuera de soporte",
                              r.weakHw && `RAM bajo mínimo (${hwMin} GB)`,
                            ]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </TableCell>
                          <TableCell className="max-w-sm text-xs text-muted-foreground">
                            {r.missing.length
                              ? r.missing.join(" · ") +
                                ". Costos de reparación/presupuesto no disponibles en el ITSM: completar antes de presupuestar."
                              : "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
