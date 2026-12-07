import React, { useState, useMemo } from "react";
import { Search, Package, Filter, ChevronDown, ChevronUp, X, RefreshCw } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { toast } from "@/hooks/use-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchAssetsPage,
  fetchEquipmentTypes,
  fetchBusinessUnits,
  deleteAsset,
  updateAssetStatus,
} from "@/services/assetService";
import {
  prepareOptimistic,
  removeListItem,
  restoreQueries,
  updateListItem,
} from "@/lib/optimisticUpdate";
import { nowUTC } from "@/config/timezone";
import { useDebounce } from "@/hooks/useDebounce";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import EditAssetForm from "@/components/assets/EditAssetForm";
import AssetTable from "@/components/assets/AssetTable";
import AssetFilters from "@/components/assets/AssetFilters";
import DeactivateAssetDialog from "@/components/assets/DeactivateAssetDialog";
import ViewDeactivationDialog from "@/components/assets/ViewDeactivationDialog";

const ASSETS_QUERY_KEY = ["assets"];

type AssetRecord = { id: string } & Record<string, unknown>;

const AssetLookup: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [editingAsset, setEditingAsset] = useState<any>(null);
  const [deactivatingAsset, setDeactivatingAsset] = useState<any>(null);
  const [viewingDeactivation, setViewingDeactivation] = useState<any>(null);
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [filters, setFilters] = useState({
    equipmentTypeId: null as string | null,
    businessUnitId: null as string | null,
    status: null as string | null,
  });
  const queryClient = useQueryClient();
  const debouncedSearch = useDebounce(searchTerm, 400);
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "assets_page_size",
  });

  const { data: equipmentTypes = [] } = useQuery({
    queryKey: ["equipmentTypes"],
    queryFn: fetchEquipmentTypes,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });

  const { data: businessUnits = [] } = useQuery({
    queryKey: ["businessUnits"],
    queryFn: fetchBusinessUnits,
    staleTime: 3600000, // 1 hour - datos estáticos de catálogo
  });

  const {
    data: assetsPage,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["assets", filters, debouncedSearch, page, pageSize],
    queryFn: () =>
      fetchAssetsPage(
        {
          equipmentTypeId: filters.equipmentTypeId === "all" ? null : filters.equipmentTypeId,
          businessUnitId: filters.businessUnitId === "all" ? null : filters.businessUnitId,
          status: filters.status === "all" ? null : filters.status,
          search: debouncedSearch || null,
        },
        { page, pageSize },
      ),
  });

  const assets = assetsPage?.data ?? [];
  const totalCount = assetsPage?.totalCount ?? 0;
  const totalPages = assetsPage?.totalPages ?? 0;

  const activeFiltersCount = useMemo(() => {
    return Object.values(filters).filter((v) => v !== null && v !== "all").length;
  }, [filters]);

  const handleFilterChange = (filterKey: string, value: string | null) => {
    setFilters((prev) => ({
      ...prev,
      [filterKey]: value === "all" ? null : value,
    }));
    resetPage();
  };

  const clearFilters = () => {
    setFilters({
      equipmentTypeId: null,
      businessUnitId: null,
      status: null,
    });
    setSearchTerm("");
    resetPage();
  };

  const deleteMutation = useMutation({
    mutationFn: deleteAsset,
    onMutate: async (assetId) => {
      const snapshot = await prepareOptimistic(queryClient, ASSETS_QUERY_KEY);
      removeListItem<AssetRecord>(queryClient, ASSETS_QUERY_KEY, assetId);
      return { snapshot };
    },
    onError: (error: any, _assetId, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast({
        title: "Error",
        description: `No se pudo eliminar el activo: ${error.message}`,
        variant: "destructive",
      });
    },
    onSuccess: () => {
      toast({
        title: "Activo eliminado",
        description: "El activo ha sido eliminado exitosamente.",
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ASSETS_QUERY_KEY });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
      reason,
    }: {
      id: string;
      status: string;
      reason?: string;
    }) => updateAssetStatus(id, status, reason),
    onMutate: async ({ id, status, reason }) => {
      const snapshot = await prepareOptimistic(queryClient, ASSETS_QUERY_KEY);

      const patch: Record<string, unknown> = { status };
      if (status === "Inactivo") {
        patch.deactivation_reason = reason ?? null;
        patch.deactivation_date = nowUTC();
      } else if (status === "Activo") {
        patch.deactivation_reason = null;
        patch.deactivation_date = null;
      }

      updateListItem<AssetRecord>(queryClient, ASSETS_QUERY_KEY, id, patch);
      return { snapshot };
    },
    onError: (error: any, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast({
        title: "Error",
        description: `No se pudo actualizar el estado del activo: ${error.message}`,
        variant: "destructive",
      });
    },
    onSuccess: (_data, variables) => {
      const verb = variables.status === "Activo" ? "activado" : "desactivado";
      toast({
        title: `Activo ${verb}`,
        description: `El activo ha sido ${verb} exitosamente.`,
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ASSETS_QUERY_KEY });
    },
  });

  const handleDeleteAsset = (assetId: string) => {
    deleteMutation.mutate(assetId);
  };

  const handleStatusChange = (assetId: string, newStatus: string) => {
    const asset = assets.find((a: any) => a.id === assetId);

    if (newStatus === "Inactivo") {
      setDeactivatingAsset(asset);
      return;
    }

    statusMutation.mutate({ id: assetId, status: newStatus });
  };

  const handleConfirmDeactivation = (reason: string) => {
    if (!deactivatingAsset) return;

    statusMutation.mutate({ id: deactivatingAsset.id, status: "Inactivo", reason });
    setDeactivatingAsset(null);
  };

  const handleViewDeactivation = (asset: any) => {
    setViewingDeactivation(asset);
  };

  // Skeleton loader
  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-12 w-12 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-72" />
          </div>
        </div>
        <Skeleton className="h-[500px] rounded-lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header mejorado */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
            <Package className="h-6 w-6 text-primary" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-bold tracking-tight">Consulta de Equipos</h2>
              <Badge variant="secondary" className="font-mono">
                {totalCount}
              </Badge>
            </div>
            <p className="text-muted-foreground">Consulta y gestiona los equipos registrados</p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          className="gap-2 self-start sm:self-auto"
        >
          <RefreshCw className="h-4 w-4" />
          Actualizar
        </Button>
      </div>

      <Card className="border-0 shadow-md bg-card/50 backdrop-blur-sm">
        <CardContent className="p-6">
          {/* Búsqueda y filtros */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por descripción, serie, marca, modelo..."
                  className="pl-10 h-11 bg-background"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    resetPage();
                  }}
                />
                {searchTerm && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8"
                    onClick={() => setSearchTerm("")}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>

              <Collapsible open={isFiltersOpen} onOpenChange={setIsFiltersOpen}>
                <CollapsibleTrigger asChild>
                  <Button variant="outline" className="gap-2 h-11 shrink-0">
                    <Filter className="h-4 w-4" />
                    Filtros
                    {activeFiltersCount > 0 && (
                      <Badge
                        variant="default"
                        className="ml-1 h-5 w-5 p-0 flex items-center justify-center text-xs"
                      >
                        {activeFiltersCount}
                      </Badge>
                    )}
                    {isFiltersOpen ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </Button>
                </CollapsibleTrigger>
              </Collapsible>
            </div>

            <Collapsible open={isFiltersOpen} onOpenChange={setIsFiltersOpen}>
              <CollapsibleContent>
                <AssetFilters
                  equipmentTypes={equipmentTypes}
                  businessUnits={businessUnits}
                  filters={filters}
                  onFilterChange={handleFilterChange}
                  onClearFilters={clearFilters}
                />
              </CollapsibleContent>
            </Collapsible>
          </div>

          {/* Tabla de activos */}
          <div className="mt-6">
            <AssetTable
              assets={assets}
              onEdit={(asset) => setEditingAsset(asset)}
              onDelete={handleDeleteAsset}
              onStatusChange={handleStatusChange}
              onViewDeactivation={handleViewDeactivation}
            />
          </div>

          {totalCount > 0 && (
            <div className="mt-4 border-t pt-4">
              <DataPagination
                currentPage={page}
                totalPages={totalPages}
                totalCount={totalCount}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                itemLabel="equipos"
              />
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!editingAsset} onOpenChange={() => setEditingAsset(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Editar Activo</DialogTitle>
            <DialogDescription>Modifica la información del activo seleccionado.</DialogDescription>
          </DialogHeader>
          {editingAsset && (
            <EditAssetForm asset={editingAsset} onClose={() => setEditingAsset(null)} />
          )}
        </DialogContent>
      </Dialog>

      <DeactivateAssetDialog
        open={!!deactivatingAsset}
        onClose={() => setDeactivatingAsset(null)}
        onConfirm={handleConfirmDeactivation}
        assetDescription={deactivatingAsset?.description || ""}
        isLoading={statusMutation.isPending}
      />

      <ViewDeactivationDialog
        open={!!viewingDeactivation}
        onClose={() => setViewingDeactivation(null)}
        assetDescription={viewingDeactivation?.description || ""}
        deactivationDate={viewingDeactivation?.deactivation_date}
        deactivationReason={viewingDeactivation?.deactivation_reason}
      />
    </div>
  );
};

export default AssetLookup;
