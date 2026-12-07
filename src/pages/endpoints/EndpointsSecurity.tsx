import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download, ShieldAlert } from "lucide-react";
import { ageBucket, downloadCsv, osSupport } from "@/services/endpointAnalyticsService";
import {
  useAnalyticsEndpoints,
  useAnalyticsSettings,
  useComplianceData,
  useUpdatesAge,
} from "@/hooks/useEndpointAnalytics";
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
  PageHeader,
  SeverityBadge,
  EmptyState,
  TableSkeleton,
  RelativeTime,
} from "@/components/endpoints/endpoint-ui";
import {
  ComplianceStackedCard,
  SimpleBarCard,
} from "@/components/endpoints/analytics/AnalyticsCards";

export default function EndpointsSecurity() {
  const { data: settings } = useAnalyticsSettings();
  const { data: endpoints, isLoading } = useAnalyticsEndpoints();
  const { data: compliance } = useComplianceData();
  const { data: updatesAge } = useUpdatesAge();
  const [eolOnly, setEolOnly] = useState(false);
  const buckets = settings?.updateAgeBuckets ?? [7, 14, 30];

  const eolRows = useMemo(
    () =>
      (endpoints ?? [])
        .map((e) => ({ e, support: osSupport(e.os_name, e.os_build) }))
        .filter((r) => !eolOnly || r.support === "fin_soporte"),
    [endpoints, eolOnly],
  );

  const ageDist = useMemo(() => {
    const init: Record<string, number> = {};
    [
      ...buckets.map((b, i) => (i === 0 ? `0-${b}d` : `${buckets[i - 1] + 1}-${b}d`)),
      `${buckets[buckets.length - 1]}d+`,
      "desconocida",
    ].forEach((k) => {
      init[k] = 0;
    });
    (updatesAge ?? []).forEach((u: { fecha_referencia: string | null; equipos: number }) => {
      init[ageBucket(u.fecha_referencia, buckets)] += Number(u.equipos ?? 0);
    });
    return Object.entries(init).map(([name, value]) => ({ name, value }));
  }, [updatesAge, buckets]);

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Seguridad y cumplimiento"
        description="Cumplimiento por sucursal, antigüedad de pendientes (fecha de publicación o detección, indicada por fila), prioritarias, errores y soporte del SO. La clasificación de seguridad proviene de la fuente, nunca se infiere por antigüedad."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              downloadCsv(
                "seguridad-endpoints.csv",
                eolRows.map((r) => ({
                  hostname: r.e.hostname,
                  os: r.e.os_name ?? "",
                  build: r.e.os_build ?? "",
                  soporte: r.support,
                  pendientes: r.e.pending_updates_count ?? 0,
                  criticas: r.e.critical_updates_count ?? 0,
                  errores: r.e.failed_updates_count ?? 0,
                  ultimo_reporte: r.e.last_seen_at ?? "",
                })),
              )
            }
            aria-label="Exportar a CSV"
          >
            <Download className="mr-2 h-4 w-4" aria-hidden /> CSV
          </Button>
        }
      />

      <ComplianceStackedCard data={(compliance ?? []) as never} />

      <div className="grid gap-4 md:grid-cols-2">
        <SimpleBarCard
          title="Antigüedad de pendientes"
          hint={`Intervalos configurables (${buckets.join("/")} días). Equipos afectados por KB.`}
          data={ageDist}
          to="/endpoints/actualizaciones"
          color="#f59e0b"
        />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4" aria-hidden /> Pendientes por KB (fuente de fecha
              indicada)
            </CardTitle>
          </CardHeader>
          <CardContent className="max-h-80 overflow-auto p-0">
            {!updatesAge || updatesAge.length === 0 ? (
              <EmptyState
                title="Sin pendientes"
                hint="No hay actualizaciones pendientes registradas."
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>KB / Título</TableHead>
                    <TableHead>Severidad</TableHead>
                    <TableHead className="text-right">Equipos</TableHead>
                    <TableHead>Fecha ref.</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(
                    updatesAge as {
                      kb: string | null;
                      title: string;
                      severity: string | null;
                      equipos: number;
                      fecha_referencia: string | null;
                      fuente_fecha: string;
                    }[]
                  )
                    .slice(0, 50)
                    .map((u, i) => (
                      <TableRow key={`${u.kb}-${i}`} className="hover:bg-muted/50">
                        <TableCell>
                          <p className="font-mono text-xs">{u.kb ?? "s/KB"}</p>
                          <p className="max-w-xs truncate text-xs text-muted-foreground">
                            {u.title}
                          </p>
                        </TableCell>
                        <TableCell>
                          <SeverityBadge value={u.severity} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{u.equipos}</TableCell>
                        <TableCell className="whitespace-nowrap text-xs">
                          <RelativeTime iso={u.fecha_referencia} fallback="desconocida" />
                          <span className="ml-1 text-muted-foreground">({u.fuente_fecha})</span>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">Soporte del sistema operativo</CardTitle>
          <Button
            variant={eolOnly ? "default" : "outline"}
            size="sm"
            onClick={() => setEolOnly((v) => !v)}
            aria-pressed={eolOnly}
          >
            {eolOnly ? "Mostrando: fin de soporte" : "Filtrar: fin de soporte"}
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <TableSkeleton />
          ) : eolRows.length === 0 ? (
            <EmptyState
              title="Sin equipos"
              hint="Ningún equipo coincide. Los Windows 10 se marcan fin de soporte general; la cobertura ESU debe validarse equipo por equipo."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Equipo</TableHead>
                    <TableHead>SO</TableHead>
                    <TableHead>Soporte</TableHead>
                    <TableHead className="text-right">Pendientes</TableHead>
                    <TableHead>Errores</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {eolRows.slice(0, 100).map((r) => (
                    <TableRow key={r.e.id} className="hover:bg-muted/50">
                      <TableCell>
                        <Link
                          className="font-medium text-primary hover:underline"
                          to={`/endpoints/${r.e.id}`}
                        >
                          {r.e.hostname}
                        </Link>
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.e.os_name ?? "—"}
                        {r.e.os_build ? (
                          <span className="ml-1 font-mono text-xs text-muted-foreground">
                            ({r.e.os_build})
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            r.support === "fin_soporte"
                              ? "border-destructive/30 bg-destructive/10 text-destructive"
                              : r.support === "soportado"
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                : "border-border bg-muted text-muted-foreground"
                          }
                        >
                          {r.support === "fin_soporte"
                            ? "Fin de soporte"
                            : r.support === "soportado"
                              ? "Soportado"
                              : "Desconocido"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.e.pending_updates_count ?? 0}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.e.failed_updates_count ?? 0}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="p-4 text-xs text-muted-foreground">
                Windows 10 con cobertura ESU aplicable debe validarse: no se asume que todos reciben
                las mismas actualizaciones. Usa este listado para planificar migraciones.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
