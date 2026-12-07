import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { endpointService } from "@/services/endpointService";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PageHeader,
  SeverityBadge,
  UpdateStateBadge,
  RelativeTime,
  TableSkeleton,
  EmptyState,
} from "@/components/endpoints/endpoint-ui";

export default function EndpointsUpdates() {
  const [state, setState] = useState<string>("pending");
  const { data, isLoading } = useQuery({
    queryKey: ["endpoint-all-updates", state],
    queryFn: async () => {
      if (state === "all") {
        const { data: endpoints } = await endpointService.fetchEndpoints({ pageSize: 100 });
        const all: any[] = [];
        for (const e of endpoints.slice(0, 20)) {
          const u = await endpointService.fetchUpdates(e.id);
          all.push(...u.map((x: any) => ({ ...x, endpoints: e })));
        }
        return all;
      }
      return endpointService.fetchAllPendingUpdates();
    },
  });
  const rows = data ?? [];

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Actualizaciones"
        description="Qué detectó Windows Update en cada equipo y qué se verificó como instalado."
        actions={
          <Select value={state} onValueChange={setState} aria-label="Filtrar por estado">
            <SelectTrigger className="h-11 w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pending">Pendientes (detectadas)</SelectItem>
              <SelectItem value="all">Muestra por equipo</SelectItem>
            </SelectContent>
          </Select>
        }
      />

      <Alert>
        <Info className="h-4 w-4" aria-hidden />
        <AlertDescription>
          «Detectada» = disponible, <strong>no</strong> instalada. La instalación solo se marca
          cuando el agente la verifica. La criticidad usa la clasificación de la fuente, nunca la
          antigüedad.
        </AlertDescription>
      </Alert>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <TableSkeleton />
          ) : rows.length === 0 ? (
            <EmptyState
              title="Sin actualizaciones"
              hint="Ninguna pendiente registrada con este filtro."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-card">
                  <TableRow>
                    <TableHead>KB</TableHead>
                    <TableHead>Título</TableHead>
                    <TableHead>Equipo</TableHead>
                    <TableHead>Clasificación</TableHead>
                    <TableHead>Detectada</TableHead>
                    <TableHead>Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((u: any) => (
                    <TableRow
                      key={u.id ?? `${u.endpoints?.id}-${u.kb}`}
                      className="hover:bg-muted/50"
                    >
                      <TableCell className="font-mono text-xs whitespace-nowrap">
                        {u.kb ?? "—"}
                      </TableCell>
                      <TableCell className="max-w-md">
                        <p className="truncate font-medium" title={u.title}>
                          {u.title}
                        </p>
                        {u.install_error && (
                          <p
                            className="truncate font-mono text-xs text-destructive"
                            title={u.install_error}
                          >
                            {u.install_error}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {u.endpoints ? (
                          <Link
                            className="text-primary hover:underline"
                            to={`/endpoints/${u.endpoints.id}`}
                          >
                            {u.endpoints.hostname}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>
                        <SeverityBadge value={u.classification} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        <RelativeTime iso={u.detected_at} />
                      </TableCell>
                      <TableCell>
                        <UpdateStateBadge state={u.install_state} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
