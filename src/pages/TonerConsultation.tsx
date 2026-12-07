import React, { useState } from "react";
import { Search, Printer, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchTonerTrackingRecordsPage } from "@/services/tonerTrackingService";
import { fetchBusinessUnits } from "@/services/assetService";
import { useDebounce } from "@/hooks/useDebounce";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import TonerConsultationTable from "@/components/toner/TonerConsultationTable";
import TonerTrackingFilters from "@/components/toner/TonerTrackingFilters";
import TonerTrackingDetails from "@/components/toner/TonerTrackingDetails";
import TonerStatusEditor from "@/components/toner/TonerStatusEditor";
import TonerKPICards from "@/components/toner/TonerKPICards";
import { TonerPageSkeleton } from "@/components/toner/TonerPageSkeleton";

const TonerConsultation: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [viewingRecord, setViewingRecord] = useState<any>(null);
  const [editingRecord, setEditingRecord] = useState<any>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [filters, setFilters] = useState({
    businessUnitId: null as string | null,
    status: null as string | null,
  });
  const queryClient = useQueryClient();
  const debouncedSearch = useDebounce(searchTerm, 400);
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "toner_consultation_page_size",
  });

  // Fetch business units for filters
  const { data: businessUnits = [] } = useQuery({
    queryKey: ["businessUnits"],
    queryFn: fetchBusinessUnits,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });

  // Fetch toner tracking records with filters
  const {
    data: recordsPage,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["tonerTracking", filters, debouncedSearch, page, pageSize],
    queryFn: () =>
      fetchTonerTrackingRecordsPage(
        {
          businessUnitId: filters.businessUnitId === "all" ? null : filters.businessUnitId,
          status: filters.status === "all" ? null : filters.status,
          search: debouncedSearch || null,
        },
        { page, pageSize },
      ),
  });

  const records = recordsPage?.data ?? [];
  const totalCount = recordsPage?.totalCount ?? 0;
  const totalPages = recordsPage?.totalPages ?? 0;

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await queryClient.invalidateQueries({ queryKey: ["tonerTracking"] });
    setTimeout(() => setIsRefreshing(false), 500);
  };

  const handleFilterChange = (filterKey: string, value: string | null) => {
    setFilters((prev) => ({
      ...prev,
      [filterKey]: value === "all" ? null : value,
    }));
    resetPage();
  };

  const clearFilters = () => {
    setFilters({
      businessUnitId: null,
      status: null,
    });
    setSearchTerm("");
    resetPage();
  };

  if (isLoading) {
    return <TonerPageSkeleton />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center shadow-lg shadow-primary/20">
            <Printer className="h-5 w-5 text-primary-foreground" />
          </div>
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Consulta de Tóners</h2>
            <p className="text-sm text-muted-foreground">
              Visualiza el seguimiento y rendimiento de tóners
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="gap-2"
        >
          <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
          Actualizar
        </Button>
      </div>

      {/* KPI Cards */}
      <TonerKPICards records={records} />

      {/* Main Table Card */}
      <Card className="animate-fade-in" style={{ animationDelay: "200ms" }}>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center border-b bg-muted/30">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <Search className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="text-base">Registro de Tóners</CardTitle>
          </div>
          <div className="sm:ml-auto flex items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por tóner, impresora, marca..."
                className="pl-9"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  resetPage();
                }}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          <TonerTrackingFilters
            businessUnits={businessUnits}
            filters={filters}
            onFilterChange={handleFilterChange}
            onClearFilters={clearFilters}
          />

          <TonerConsultationTable
            records={records}
            onView={(record) => setViewingRecord(record)}
            onEdit={(record) => setEditingRecord(record)}
            isLoading={false}
          />

          {totalCount > 0 && (
            <div className="mt-4 border-t pt-4">
              <DataPagination
                currentPage={page}
                totalPages={totalPages}
                totalCount={totalCount}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                itemLabel="registros"
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Details Dialog */}
      <TonerTrackingDetails
        open={!!viewingRecord}
        onClose={() => setViewingRecord(null)}
        record={viewingRecord}
      />

      {/* Status Editor Dialog */}
      <TonerStatusEditor
        open={!!editingRecord}
        onClose={() => setEditingRecord(null)}
        record={editingRecord}
        onUpdate={() => {
          refetch();
          setEditingRecord(null);
        }}
      />
    </div>
  );
};

export default TonerConsultation;
