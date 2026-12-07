import { Link } from "react-router-dom";
import { CheckCircle2, XCircle } from "lucide-react";
import { useRuleExecutions } from "@/hooks/useEndpointQueries";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  PageHeader,
  ActionBadge,
  RelativeTime,
  TableSkeleton,
  EmptyState,
} from "@/components/endpoints/endpoint-ui";
import { cn } from "@/lib/utils";

export default function EndpointsAudit() {
  const { data, isLoading } = useRuleExecutions();
  const rows = data ?? [];

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Auditoría de automatización"
        description="Qué regla se ejecutó, en qué equipo, qué condición detectó y qué resultado produjo."
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ejecuciones recientes</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <TableSkeleton />
          ) : rows.length === 0 ? (
            <EmptyState
              title="Sin ejecuciones"
              hint="El evaluador corre cada hora. Si permanece vacío, revisa que el job de pg_cron esté activo y que haya endpoints reportando."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-card">
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Equipo</TableHead>
                    <TableHead>Regla</TableHead>
                    <TableHead>Condición</TableHead>
                    <TableHead>Acción</TableHead>
                    <TableHead>Resultado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((e: any) => (
                    <TableRow key={e.id} className="hover:bg-muted/50">
                      <TableCell className="whitespace-nowrap text-sm">
                        <RelativeTime iso={e.executed_at} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {e.endpoint_id ? (
                          <Link
                            className="font-medium text-primary hover:underline"
                            to={`/endpoints/${e.endpoint_id}`}
                          >
                            {e.endpoints?.hostname ?? e.endpoint_id.slice(0, 8)}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs">
                        {e.rule_code}
                      </TableCell>
                      <TableCell className="max-w-md">
                        <p className="truncate" title={e.condition_summary}>
                          {e.condition_summary}
                        </p>
                      </TableCell>
                      <TableCell>
                        <ActionBadge action={e.action} />
                      </TableCell>
                      <TableCell className="max-w-xs">
                        <p
                          className={cn(
                            "flex items-center gap-1.5 text-sm",
                            e.success
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-destructive",
                          )}
                        >
                          {e.success ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0" aria-hidden />
                          )}
                          <span className="truncate" title={e.detail ?? ""}>
                            {e.success ? "OK" : "Error"}
                            {e.detail ? ` · ${e.detail}` : ""}
                          </span>
                        </p>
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
