import React, { useState } from "react";
import { Plus, Search, Printer, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchTonerTrackingRecordsPage,
  deleteTonerTrackingRecord,
} from "@/services/tonerTrackingService";
import { prepareOptimistic, removeListItem, restoreQueries } from "@/lib/optimisticUpdate";
import { fetchBusinessUnits } from "@/services/assetService";
import { useDebounce } from "@/hooks/useDebounce";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import TonerTrackingTable from "@/components/toner/TonerTrackingTable";
import TonerTrackingFilters from "@/components/toner/TonerTrackingFilters";
import TonerTrackingForm from "@/components/toner/TonerTrackingForm";
import TonerTrackingDetails from "@/components/toner/TonerTrackingDetails";
import TonerKPICards from "@/components/toner/TonerKPICards";
import { TonerPageSkeleton } from "@/components/toner/TonerPageSkeleton";

const TONER_QUERY_KEY = ["tonerTracking"];

type TonerRecord = { id: string } & Record<string, unknown>;

const TonerTracking: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [editingRecord, setEditingRecord] = useState<any>(null);
  const [viewingRecord, setViewingRecord] = useState<any>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [filters, setFilters] = useState({
    businessUnitId: null as string | null,
    status: null as string | null,
  });
  const queryClient = useQueryClient();
  const debouncedSearch = useDebounce(searchTerm, 400);
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "toner_tracking_page_size",
  });

  // Fetch business units for filters
  const { data: businessUnits = [] } = useQuery({
    queryKey: ["businessUnits"],
    queryFn: fetchBusinessUnits,
  });

  // Fetch toner tracking records with filters
  const { data: recordsPage, isLoading } = useQuery({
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

  const deleteMutation = useMutation({
    mutationFn: deleteTonerTrackingRecord,
    onMutate: async (recordId) => {
      const snapshot = await prepareOptimistic(queryClient, TONER_QUERY_KEY);
      removeListItem<TonerRecord>(queryClient, TONER_QUERY_KEY, recordId);
      return { snapshot };
    },
    onError: (error: any, _recordId, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast({
        title: "Error",
        description: `No se pudo eliminar el registro: ${error.message}`,
        variant: "destructive",
      });
    },
    onSuccess: () => {
      toast({
        title: "Registro eliminado",
        description: "El registro de seguimiento ha sido eliminado exitosamente.",
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: TONER_QUERY_KEY });
    },
  });

  const handleDeleteRecord = (recordId: string) => {
    deleteMutation.mutate(recordId);
  };

  const handleFormSuccess = () => {
    queryClient.invalidateQueries({ queryKey: ["tonerTracking"] });
    setEditingRecord(null);
    setShowCreateForm(false);
  };

  const handleStatusUpdate = () => {
    queryClient.invalidateQueries({ queryKey: ["tonerTracking"] });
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
            <h2 className="text-2xl font-bold tracking-tight">Control de Tóners</h2>
            <p className="text-sm text-muted-foreground">
              Gestiona el rendimiento y seguimiento de tóners
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </Button>
          <Button onClick={() => setShowCreateForm(true)} className="gap-2">
            <Plus className="h-4 w-4" />
            Nuevo Registro
          </Button>
        </div>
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
            <CardTitle className="text-base">Seguimiento de Tóners</CardTitle>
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

          <TonerTrackingTable
            records={records}
            onEdit={(record) => setEditingRecord(record)}
            onDelete={handleDeleteRecord}
            onView={(record) => setViewingRecord(record)}
            onStatusUpdate={handleStatusUpdate}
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

      {/* Create Form Dialog */}
      <Dialog open={showCreateForm} onOpenChange={setShowCreateForm}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-primary" />
              Nuevo Seguimiento de Tóner
            </DialogTitle>
            <DialogDescription>
              Registra un nuevo tóner para seguimiento de rendimiento.
            </DialogDescription>
          </DialogHeader>
          <TonerTrackingForm
            onSuccess={handleFormSuccess}
            onCancel={() => setShowCreateForm(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Edit Form Dialog */}
      <Dialog open={!!editingRecord} onOpenChange={() => setEditingRecord(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Printer className="h-5 w-5 text-primary" />
              Editar Seguimiento de Tóner
            </DialogTitle>
            <DialogDescription>
              Modifica la información del seguimiento seleccionado.
            </DialogDescription>
          </DialogHeader>
          {editingRecord && (
            <TonerTrackingForm
              record={editingRecord}
              onSuccess={handleFormSuccess}
              onCancel={() => setEditingRecord(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Details Dialog */}
      <TonerTrackingDetails
        open={!!viewingRecord}
        onClose={() => setViewingRecord(null)}
        record={viewingRecord}
      />
    </div>
  );
};

export default TonerTracking;
