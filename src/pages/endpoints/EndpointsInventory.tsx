import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, X, SearchX, ChevronLeft, ChevronRight } from "lucide-react";
import { useEndpoints } from "@/hooks/useEndpointQueries";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  CommStatusBadge,
  RelativeTime,
  TableSkeleton,
  EmptyState,
  ClearFiltersButton,
  formatGB,
} from "@/components/endpoints/endpoint-ui";
import type { Endpoint } from "@/types/endpoints";

const COMM_OPTIONS = [
  { value: "all", label: "Todos los estados" },
  { value: "ok", label: "En línea" },
  { value: "stale", label: "Intermitente" },
  { value: "offline", label: "Desconectado" },
  { value: "never_seen", label: "Sin datos" },
];

function UpdatesCell({ e }: { e: Endpoint }) {
  const n = e.pending_updates_count ?? 0;
  if (n === 0 && !e.reboot_pending) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {n > 0 && (
        <Badge
          variant="outline"
          className="border-amber-500/30 bg-amber-500/10 font-medium tabular-nums text-amber-700 dark:text-amber-400"
        >
          {n} pendientes
        </Badge>
      )}
      {e.reboot_pending && (
        <Badge
          variant="outline"
          className="border-sky-500/30 bg-sky-500/10 font-medium text-sky-700 dark:text-sky-400"
        >
          Reinicio
        </Badge>
      )}
    </span>
  );
}

export default function EndpointsInventory() {
  const [params] = useSearchParams();
  const [search, setSearch] = useState("");
  const [comm, setComm] = useState<string>(params.get("comm") ?? "all");
  const [page, setPage] = useState(1);
  const hasFilters = search !== "" || comm !== "all";

  const { data: endpointsData, isLoading } = useEndpoints({
    search: search || undefined,
    commStatus: comm === "all" ? undefined : comm,
    page,
    pageSize: 20,
  });
  const endpoints = endpointsData?.data ?? [];

  const clearAll = () => {
    setSearch("");
    setComm("all");
    setPage(1);
  };

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Inventario de endpoints"
        description={
          endpointsData
            ? `${endpointsData.totalCount} equipo${endpointsData.totalCount === 1 ? "" : "s"} registrados`
            : "Equipos Windows enrolados por el agente"
        }
      />

      <div className="sticky top-0 z-10 -mx-4 border-b bg-background/85 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              placeholder="Buscar hostname, serie o modelo…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-11 pl-9 pr-9"
              aria-label="Buscar endpoints"
            />
            {search && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                aria-label="Limpiar búsqueda"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
          <Select
            value={comm}
            onValueChange={(v) => {
              setComm(v);
              setPage(1);
            }}
            aria-label="Filtrar por estado de comunicación"
          >
            <SelectTrigger className="h-11 w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COMM_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hasFilters && <ClearFiltersButton onClick={clearAll} />}
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <TableSkeleton />
          ) : endpoints.length === 0 ? (
            <EmptyState
              title="Sin endpoints"
              hint={
                hasFilters
                  ? "Ningún equipo coincide con los filtros."
                  : "Aún no hay equipos enrolados. Genera un token en Reglas e instala el agente."
              }
              action={hasFilters ? <ClearFiltersButton onClick={clearAll} /> : undefined}
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <Table>
                  <TableHeader className="sticky top-0 bg-card">
                    <TableRow>
                      <TableHead>Equipo</TableHead>
                      <TableHead>Serie</TableHead>
                      <TableHead>Sistema</TableHead>
                      <TableHead className="text-right">RAM</TableHead>
                      <TableHead>Último reporte</TableHead>
                      <TableHead>Actualizaciones</TableHead>
                      <TableHead>Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {endpoints.map((e) => (
                      <TableRow key={e.id} className="hover:bg-muted/50">
                        <TableCell>
                          <Link
                            className="font-medium text-primary hover:underline"
                            to={`/endpoints/${e.id}`}
                          >
                            {e.hostname}
                          </Link>
                          <div className="text-xs text-muted-foreground">
                            {[e.manufacturer, e.model].filter(Boolean).join(" ") || "—"}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {e.serial_number ?? "—"}
                        </TableCell>
                        <TableCell>
                          {e.os_name ?? <span className="text-muted-foreground">—</span>}
                          {e.os_build && (
                            <span className="ml-1 font-mono text-xs text-muted-foreground">
                              ({e.os_build})
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatGB(e.ram_total_mb)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm">
                          <RelativeTime iso={e.last_seen_at} />
                        </TableCell>
                        <TableCell>
                          <UpdatesCell e={e} />
                        </TableCell>
                        <TableCell>
                          <CommStatusBadge status={e.comm_status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <ul className="divide-y md:hidden">
                {endpoints.map((e) => (
                  <li key={e.id}>
                    <Link
                      to={`/endpoints/${e.id}`}
                      className="flex items-center justify-between gap-3 p-4"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{e.hostname}</p>
                        <p className="text-xs text-muted-foreground">
                          <RelativeTime iso={e.last_seen_at} />
                        </p>
                      </div>
                      <CommStatusBadge status={e.comm_status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </CardContent>
      </Card>

      {(data?.totalPages ?? 1) > 1 && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm tabular-nums text-muted-foreground">
            Página {page} de {data?.totalPages} · {data?.total} equipos
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              aria-label="Página anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              disabled={page >= (data?.totalPages ?? 1)}
              onClick={() => setPage((p) => p + 1)}
              aria-label="Página siguiente"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
