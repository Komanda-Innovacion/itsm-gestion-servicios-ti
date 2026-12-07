import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  fetchPurchases,
  PurchaseFilters,
  PaginationParams,
  fetchMonthlyStats,
} from "@/services/purchaseService";
import PurchaseFiltersComponent from "@/components/purchases/PurchaseFilters";
import PurchaseTable from "@/components/purchases/PurchaseTable";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  ChevronLeft,
  ChevronRight,
  ShoppingCart,
  Filter,
  Package,
  Plus,
  TrendingUp,
  DollarSign,
  FileText,
  RefreshCw,
  Download,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/utils/formatters";

const PurchaseLookup: React.FC = () => {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [filters, setFilters] = useState<PurchaseFilters>({
    businessUnitId: "",
    invoice: "",
    supplierId: "",
    equipmentTypeId: "",
  });
  const [pagination, setPagination] = useState<PaginationParams>({
    page: 1,
    pageSize: 20,
  });

  const {
    data: purchasesResponse,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["purchases", filters, pagination],
    queryFn: () =>
      fetchPurchases(
        {
          ...filters,
          businessUnitId: filters.businessUnitId === "all" ? "" : filters.businessUnitId,
          supplierId: filters.supplierId === "all" ? "" : filters.supplierId,
          equipmentTypeId: filters.equipmentTypeId === "all" ? "" : filters.equipmentTypeId,
        },
        pagination,
      ),
    staleTime: 5 * 60 * 1000,
  });

  // Fetch monthly stats for KPI cards
  const { data: monthlyStats, isLoading: isLoadingStats } = useQuery({
    queryKey: ["purchaseMonthlyStats"],
    queryFn: () => fetchMonthlyStats(),
    staleTime: 5 * 60 * 1000,
  });

  const handleFilterChange = (filterData: PurchaseFilters) => {
    setFilters(filterData);
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const handlePageChange = (newPage: number) => {
    setPagination((prev) => ({ ...prev, page: newPage }));
  };

  const handlePageSizeChange = (newPageSize: string) => {
    setPagination({ page: 1, pageSize: Number(newPageSize) });
  };

  const purchases = purchasesResponse?.data || [];
  const totalPages = purchasesResponse?.totalPages || 1;
  const totalCount = purchasesResponse?.totalCount || 0;
  const currentPage = purchasesResponse?.currentPage || 1;

  // Count active filters
  const activeFiltersCount = [
    filters.businessUnitId && filters.businessUnitId !== "all",
    filters.invoice,
    filters.supplierId && filters.supplierId !== "all",
    filters.equipmentTypeId && filters.equipmentTypeId !== "all",
    filters.startDate,
    filters.endDate,
  ].filter(Boolean).length;

  // Calculate totals from current page
  const currentPageTotal = purchases.reduce(
    (sum: number, p: any) => sum + (p.total_sin_iva || 0),
    0,
  );

  return (
    <div className="container mx-auto py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between animate-fade-in">
        <div className="flex items-start gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/10 shadow-sm">
            <ShoppingCart className="h-7 w-7 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text">
              Consulta de Compras
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Gestiona y visualiza el historial de compras registradas
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-2"
          >
            <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
            <span className="hidden sm:inline">Actualizar</span>
          </Button>
          {isAdmin && (
            <Button onClick={() => navigate("/compras")} className="gap-2 shadow-md">
              <Plus className="h-4 w-4" />
              Nueva Compra
            </Button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div
        className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-in"
        style={{ animationDelay: "100ms" }}
      >
        <Card className="border-0 shadow-md bg-gradient-to-br from-blue-500/10 via-background to-background">
          <CardContent className="p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs sm:text-sm text-muted-foreground font-medium">
                  Total Registros
                </p>
                {isLoadingStats ? (
                  <Skeleton className="h-8 w-20 mt-1" />
                ) : (
                  <p className="text-2xl sm:text-3xl font-bold text-foreground mt-1">
                    {totalCount.toLocaleString()}
                  </p>
                )}
              </div>
              <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
                <Package className="h-5 w-5 sm:h-6 sm:w-6 text-blue-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-md bg-gradient-to-br from-emerald-500/10 via-background to-background">
          <CardContent className="p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs sm:text-sm text-muted-foreground font-medium">
                  Inversión Mes
                </p>
                {isLoadingStats ? (
                  <Skeleton className="h-8 w-24 mt-1" />
                ) : (
                  <p className="text-xl sm:text-2xl font-bold text-foreground mt-1 truncate">
                    {formatCurrency(monthlyStats?.totalInvestment || 0)}
                  </p>
                )}
              </div>
              <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                <DollarSign className="h-5 w-5 sm:h-6 sm:w-6 text-emerald-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-md bg-gradient-to-br from-violet-500/10 via-background to-background">
          <CardContent className="p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs sm:text-sm text-muted-foreground font-medium">Compras Mes</p>
                {isLoadingStats ? (
                  <Skeleton className="h-8 w-16 mt-1" />
                ) : (
                  <p className="text-2xl sm:text-3xl font-bold text-foreground mt-1">
                    {monthlyStats?.purchaseCount || 0}
                  </p>
                )}
              </div>
              <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl bg-violet-500/10 flex items-center justify-center">
                <TrendingUp className="h-5 w-5 sm:h-6 sm:w-6 text-violet-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-md bg-gradient-to-br from-amber-500/10 via-background to-background">
          <CardContent className="p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs sm:text-sm text-muted-foreground font-medium">
                  Página Actual
                </p>
                <p className="text-xl sm:text-2xl font-bold text-foreground mt-1 truncate">
                  {formatCurrency(currentPageTotal)}
                </p>
              </div>
              <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl bg-amber-500/10 flex items-center justify-center">
                <FileText className="h-5 w-5 sm:h-6 sm:w-6 text-amber-500" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters Card - Collapsible */}
      <Card
        className="overflow-hidden border shadow-sm animate-fade-in"
        style={{ animationDelay: "200ms" }}
      >
        <Collapsible open={filtersOpen} onOpenChange={setFiltersOpen}>
          <CollapsibleTrigger asChild>
            <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center">
                    <Filter className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-medium">Filtros de búsqueda</CardTitle>
                    <CardDescription className="text-xs">
                      Refina tu búsqueda de compras
                    </CardDescription>
                  </div>
                  {activeFiltersCount > 0 && (
                    <Badge className="rounded-full h-6 w-6 p-0 flex items-center justify-center text-xs font-bold bg-primary">
                      {activeFiltersCount}
                    </Badge>
                  )}
                </div>
                <ChevronRight
                  className={cn(
                    "h-5 w-5 text-muted-foreground transition-transform duration-300",
                    filtersOpen && "rotate-90",
                  )}
                />
              </div>
            </CardHeader>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <CardContent className="pt-0 pb-5 border-t">
              <PurchaseFiltersComponent onFilterChange={handleFilterChange} />
            </CardContent>
          </CollapsibleContent>
        </Collapsible>
      </Card>

      {/* Results Card */}
      <Card
        className="overflow-hidden border shadow-sm animate-fade-in"
        style={{ animationDelay: "300ms" }}
      >
        <CardHeader className="border-b bg-muted/30 py-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <ShoppingCart className="h-4 w-4 text-primary" />
              </div>
              <div>
                <CardTitle className="text-base font-medium">Listado de Compras</CardTitle>
                <CardDescription className="text-xs">
                  {purchases.length > 0
                    ? `Mostrando ${(currentPage - 1) * pagination.pageSize + 1}-${Math.min(currentPage * pagination.pageSize, totalCount)} de ${totalCount}`
                    : "Sin resultados"}
                </CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground whitespace-nowrap">Mostrar:</span>
              <Select value={String(pagination.pageSize)} onValueChange={handlePageSizeChange}>
                <SelectTrigger className="w-[80px] h-9 bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="20">20</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <PurchaseTable
            purchases={purchases}
            isLoading={isLoading}
            isError={isError}
            isAdmin={isAdmin}
            onRefresh={refetch}
          />

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 border-t bg-muted/20">
              <div className="text-sm text-muted-foreground order-2 sm:order-1">
                Página <span className="font-semibold text-foreground">{currentPage}</span> de{" "}
                <span className="font-semibold text-foreground">{totalPages}</span>
              </div>
              <div className="flex items-center gap-1.5 order-1 sm:order-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(1)}
                  disabled={currentPage <= 1}
                  className="hidden sm:flex h-9 w-9 p-0"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <ChevronLeft className="h-4 w-4 -ml-2" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage <= 1}
                  className="h-9 px-3 gap-1"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span className="hidden xs:inline">Anterior</span>
                </Button>

                {/* Page numbers */}
                <div className="flex items-center gap-1 mx-1">
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    let pageNum;
                    if (totalPages <= 5) {
                      pageNum = i + 1;
                    } else if (currentPage <= 3) {
                      pageNum = i + 1;
                    } else if (currentPage >= totalPages - 2) {
                      pageNum = totalPages - 4 + i;
                    } else {
                      pageNum = currentPage - 2 + i;
                    }

                    return (
                      <Button
                        key={pageNum}
                        variant={pageNum === currentPage ? "default" : "ghost"}
                        size="sm"
                        onClick={() => handlePageChange(pageNum)}
                        className={cn(
                          "h-9 w-9 p-0 font-semibold",
                          pageNum === currentPage && "pointer-events-none shadow-md",
                        )}
                      >
                        {pageNum}
                      </Button>
                    );
                  })}
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage >= totalPages}
                  className="h-9 px-3 gap-1"
                >
                  <span className="hidden xs:inline">Siguiente</span>
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(totalPages)}
                  disabled={currentPage >= totalPages}
                  className="hidden sm:flex h-9 w-9 p-0"
                >
                  <ChevronRight className="h-4 w-4" />
                  <ChevronRight className="h-4 w-4 -ml-2" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default PurchaseLookup;
