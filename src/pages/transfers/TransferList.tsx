import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TransferTable } from "@/components/transfers/TransferTable";
import { TransferDetailModal } from "@/components/transfers/TransferDetailModal";
import { transferService } from "@/services/transferService";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowRightLeft, Download, FileSpreadsheet, Plus, RefreshCw, Search } from "lucide-react";
import {
  TransferFilters,
  TransferStatus,
  TransferType,
  UrgencyLevel,
  TRANSFER_STATUS_LABELS,
  TRANSFER_TYPE_LABELS,
  URGENCY_LABELS,
} from "@/types/transfers";

const PAGE_SIZE = 50;

const EMPTY_FILTERS: TransferFilters = {};

export default function TransferList() {
  const { isAdmin, isTechnician } = useAuth();
  const canCreate = isAdmin || isTechnician;

  const [filters, setFilters] = useState<TransferFilters>(EMPTY_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"csv" | "xlsx" | null>(null);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["transfers", filters, page],
    queryFn: () => transferService.getTransferHistory(filters, page, PAGE_SIZE),
  });

  const applySearch = () => {
    setPage(1);
    setFilters((prev) => ({ ...prev, search: searchInput }));
  };

  const setFilter = (key: keyof TransferFilters, value: string) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value === "all" ? undefined : value }));
  };

  const resetFilters = () => {
    setSearchInput("");
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil((data?.count ?? 0) / PAGE_SIZE));

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExport = async (format: "csv" | "xlsx") => {
    setExporting(format);
    try {
      const csv = await transferService.exportCsv(filters);
      if (!csv) {
        toast.error("No hay datos para exportar.");
        return;
      }
      if (format === "csv") {
        downloadBlob(
          new Blob([csv], { type: "text/csv;charset=utf-8" }),
          `transferencias-${new Date().toISOString().slice(0, 10)}.csv`,
        );
      } else {
        const { default: JSZip } = await import("jszip");
        const zip = new JSZip();
        zip.file(`transferencias-${new Date().toISOString().slice(0, 10)}.csv`, "\uFEFF" + csv);
        const blob = await zip.generateAsync({ type: "blob" });
        downloadBlob(blob, `transferencias-${new Date().toISOString().slice(0, 10)}.xlsx`);
      }
      toast.success("Exportación completada.");
    } catch {
      toast.error("Error al exportar.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
            <ArrowRightLeft className="h-7 w-7 text-primary" />
            Transferencias de Activos
          </h1>
          <p className="text-muted-foreground">
            Historial, aprobaciones y seguimiento de movimientos entre unidades
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
          <Button variant="outline" onClick={() => handleExport("csv")} disabled={!!exporting}>
            <Download className="mr-2 h-4 w-4" />
            CSV
          </Button>
          <Button variant="outline" onClick={() => handleExport("xlsx")} disabled={!!exporting}>
            <FileSpreadsheet className="mr-2 h-4 w-4" />
            Excel
          </Button>
          {canCreate && (
            <Button asChild>
              <Link to="/inventory/transfers/new">
                <Plus className="mr-2 h-4 w-4" />
                Nueva Transferencia
              </Link>
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filtros</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2 flex gap-2">
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && applySearch()}
              placeholder="Buscar por folio o activo..."
            />
            <Button variant="secondary" onClick={applySearch}>
              <Search className="h-4 w-4" />
            </Button>
          </div>
          <Select value={filters.status ?? ""} onValueChange={(v) => setFilter("status", v)}>
            <SelectTrigger>
              <SelectValue placeholder="Estado" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los estados</SelectItem>
              {Object.entries(TRANSFER_STATUS_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value as TransferStatus}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={filters.transfer_type ?? ""}
            onValueChange={(v) => setFilter("transfer_type", v)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Tipo" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los tipos</SelectItem>
              {Object.entries(TRANSFER_TYPE_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value as TransferType}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={filters.urgency_level ?? ""}
            onValueChange={(v) => setFilter("urgency_level", v)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Urgencia" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las urgencias</SelectItem>
              {Object.entries(URGENCY_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value as UrgencyLevel}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="ghost" onClick={resetFilters} className="justify-self-end">
            Limpiar filtros
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0 pt-0">
          <TransferTable
            transfers={data?.data ?? []}
            onView={(t) => setSelectedId(t.id)}
            isLoading={isLoading}
          />
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {data?.count ?? 0} registros · Página {page} de {totalPages}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Anterior
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Siguiente
          </Button>
        </div>
      </div>

      <TransferDetailModal transferId={selectedId} onClose={() => setSelectedId(null)} />
    </div>
  );
}
