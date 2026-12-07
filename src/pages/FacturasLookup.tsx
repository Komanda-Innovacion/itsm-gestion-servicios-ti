import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import CFDIDropzone from "@/components/ui/CFDIDropzone";
import {
  FileText,
  Plus,
  Search,
  Filter,
  Eye,
  CheckCircle,
  ArrowRightCircle,
  Loader2,
  FileCheck,
  FileUp,
  Link,
  Package,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { toast } from "sonner";
import { useEffect } from "react";
import { useDebounce } from "@/hooks/useDebounce";
import { SearchInput } from "@/components/ui/search-input";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import { getFacturasPaginated } from "@/services/facturaService";
import { prepareOptimistic, prependListItem, removeListItem, restoreQueries } from "@/lib/optimisticUpdate";

const FACTURAS_QUERY_KEY = ["facturas"];

type FacturaRecord = { id: string } & Record<string, unknown>;

const FacturasLookup: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({
    estado: "",
    proveedor: "",
  });
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [linkedPurchase, setLinkedPurchase] = useState<any>(null);
  const [isSearchingPurchase, setIsSearchingPurchase] = useState(false);
  const [newFactura, setNewFactura] = useState({
    folio: "",
    proveedor: "",
    numero_factura: "",
    fecha_factura: format(new Date(), "yyyy-MM-dd"),
    tipo_compra: "equipo",
    monto: 0,
    purchase_id: "",
  });

  useEffect(() => {
    if (isCreateOpen) {
      setNewFactura((prev) => ({
        ...prev,
        fecha_factura: format(new Date(), "yyyy-MM-dd"),
      }));
    }
  }, [isCreateOpen]);

  const {
    data: estados,
    isLoading: isLoadingEstados,
    error: estadosError,
  } = useQuery({
    queryKey: ["factura-estados"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("factura_estados")
        .select("*")
        .order("orden");
      if (error) {
        console.error("Error fetching estados:", error);
        throw error;
      }
      return data || [];
    },
  });

  const debouncedProveedor = useDebounce(filters.proveedor, 400);
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "facturas_page_size",
  });

  useEffect(() => {
    resetPage();
  }, [filters.estado, debouncedProveedor, resetPage]);

  const {
    data: facturasPage,
    isLoading,
    error: facturasError,
  } = useQuery({
    queryKey: ["facturas", filters.estado, debouncedProveedor, page, pageSize],
    queryFn: () =>
      getFacturasPaginated(
        {
          estado: filters.estado || undefined,
          proveedor: debouncedProveedor || undefined,
        },
        { page, pageSize },
      ),
  });

  const facturas = facturasPage?.data ?? [];
  const totalCount = facturasPage?.totalCount ?? 0;
  const totalPages = facturasPage?.totalPages ?? 0;

  const createMutation = useMutation({
    mutationFn: async (facturaData: any) => {
      const { data: estadoInicial } = await (supabase as any)
        .from("factura_estados")
        .select("id")
        .eq("es_inicial", true)
        .single();

      const { data: userData } = await supabase.auth.getUser();

      const year = new Date().getFullYear();
      const randomPart = Math.random().toString(36).substring(2, 10).toUpperCase();
      const folio = facturaData.folio || `FAC-${year}-${randomPart}`;

      const { data, error } = await (supabase as any)
        .from("facturas")
        .insert({
          ...facturaData,
          folio,
          estado_actual_id: estadoInicial?.id,
          usuario_registro_id: userData.user?.id,
          fecha_registro: nowUTC(),
        })
        .select()
        .single();

      if (error) throw error;

      await (supabase as any).from("factura_historial").insert({
        factura_id: data.id,
        estado_anterior_id: null,
        estado_nuevo_id: estadoInicial?.id,
        usuario_id: userData.user?.id,
        timestamp: nowUTC(),
        comentario: "Factura registrada",
      });

      return data;
    },
    onMutate: async (facturaData: any) => {
      const snapshot = await prepareOptimistic(queryClient, FACTURAS_QUERY_KEY);
      const tempId = `optimistic-${Date.now()}`;

      prependListItem<FacturaRecord>(queryClient, FACTURAS_QUERY_KEY, {
        id: tempId,
        ...facturaData,
        folio: facturaData.folio || `FAC-${new Date().getFullYear()}-${tempId.slice(-8).toUpperCase()}`,
        fecha_registro: nowUTC(),
        purchases: linkedPurchase
          ? { invoice: linkedPurchase.invoice, suppliers: { name: linkedPurchase.supplier_name } }
          : null,
      });

      return { snapshot, tempId };
    },
    onSuccess: (data: any, _variables, context) => {
      if (context?.tempId) {
        removeListItem<FacturaRecord>(queryClient, FACTURAS_QUERY_KEY, context.tempId);
        if (data?.id) prependListItem<FacturaRecord>(queryClient, FACTURAS_QUERY_KEY, data);
      }
      toast.success("Factura registrada correctamente");
      setIsCreateOpen(false);
      resetNewFactura();
    },
    onError: (error: any, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      console.error("Error creating factura:", error);
      toast.error("Error al registrar factura: " + error.message);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: FACTURAS_QUERY_KEY });
    },
  });

  const resetNewFactura = () => {
    setNewFactura({
      folio: "",
      proveedor: "",
      numero_factura: "",
      fecha_factura: "",
      tipo_compra: "equipo",
      monto: 0,
      purchase_id: "",
    });
    setLinkedPurchase(null);
  };

  const searchPurchaseByInvoice = async (invoiceNumber: string) => {
    if (!invoiceNumber || invoiceNumber.length < 3) {
      setLinkedPurchase(null);
      return;
    }

    setIsSearchingPurchase(true);
    try {
      const { data: purchase, error } = await (supabase as any)
        .from("purchases")
        .select("*, suppliers(name), assets(*)")
        .ilike("invoice", `%${invoiceNumber}%`)
        .limit(1)
        .single();

      if (purchase && !error) {
        setLinkedPurchase(purchase);
        setNewFactura((prev) => ({
          ...prev,
          purchase_id: purchase.id,
          proveedor: purchase.suppliers?.name || prev.proveedor,
        }));
        toast.info(`Compra encontrada: ${purchase.invoice}`);
      } else {
        setLinkedPurchase(null);
      }
    } catch (err) {
      console.error("Error searching purchase:", err);
      setLinkedPurchase(null);
    } finally {
      setIsSearchingPurchase(false);
    }
  };

  const debouncedNumeroFactura = useDebounce(newFactura.numero_factura, 500);

  useEffect(() => {
    if (debouncedNumeroFactura) {
      searchPurchaseByInvoice(debouncedNumeroFactura);
    } else {
      setLinkedPurchase(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedNumeroFactura]);

  const handleCFDIExtracted = (data: any) => {
    const year = new Date().getFullYear();
    const generatedFolio = data.uuid
      ? `FAC-${year}-${data.uuid.substring(0, 8).toUpperCase()}`
      : "";

    setNewFactura((prev) => ({
      ...prev,
      folio: generatedFolio || prev.folio,
      proveedor: data.nombreEmisor || prev.proveedor,
      numero_factura: data.numeroFactura || prev.numero_factura,
      fecha_factura: data.fecha ? data.fecha.split("T")[0] : prev.fecha_factura,
      monto: data.total || prev.monto,
    }));
    toast.success("Datos del CFDI extraídos correctamente");
  };

  console.log("Facturas:", facturas);
  console.log("Estados:", estados);
  console.log("Error facturas:", facturasError);
  console.log("Error estados:", estadosError);

  const getEstadoColor = (estadoNombre: string) => {
    switch (estadoNombre) {
      case "registrada_ti":
        return "bg-blue-500";
      case "validada":
        return "bg-amber-500";
      case "pendiente_entrega":
        return "bg-orange-500";
      case "entregada":
        return "bg-purple-500";
      case "confirmada":
        return "bg-green-500";
      default:
        return "bg-gray-500";
    }
  };

  const getEstadoLabel = (estadoNombre: string) => {
    switch (estadoNombre) {
      case "registrada_ti":
        return "Registrada TI";
      case "validada":
        return "Validada";
      case "pendiente_entrega":
        return "Pendiente Entrega";
      case "entregada":
        return "Entregada";
      case "confirmada":
        return "Confirmada";
      default:
        return estadoNombre;
    }
  };

  return (
    <div className="container mx-auto py-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FileText className="h-6 w-6" />
            Control de Facturas
          </h1>
          <p className="text-muted-foreground">
            Trazabilidad de facturas desde TI hacia Administración
          </p>
        </div>
        <Button onClick={() => setIsCreateOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Nueva Factura
        </Button>
      </div>

      {/* Filtros */}
      <Card className="mb-6">
        <CardContent className="pt-4">
          <div className="flex gap-4 flex-wrap">
            <div className="flex-1 min-w-[200px]">
              <Label>Estado</Label>
              <Select
                value={filters.estado || "all"}
                onValueChange={(v) => setFilters((f) => ({ ...f, estado: v === "all" ? "" : v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Todos los estados" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {estados?.map((estado) => (
                    <SelectItem key={estado.id} value={estado.nombre}>
                      {getEstadoLabel(estado.nombre)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1 min-w-[200px]">
              <Label>Proveedor</Label>
              <SearchInput
                placeholder="Buscar proveedor..."
                value={filters.proveedor}
                onChange={(proveedor) => setFilters((f) => ({ ...f, proveedor }))}
                delay={400}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Lista de facturas */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      ) : facturas?.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground">No hay facturas registradas</p>
            <Button className="mt-4" onClick={() => setIsCreateOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Registrar primera factura
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {facturas?.map((factura) => (
            <Card
              key={factura.id}
              className="hover:shadow-md transition-shadow cursor-pointer"
              onClick={() => navigate(`/facturas/${factura.id}`)}
            >
              <CardContent className="flex items-center justify-between py-4">
                <div className="flex items-center gap-4">
                  <div className="bg-primary/10 p-3 rounded-lg">
                    <FileText className="h-6 w-6 text-primary" />
                  </div>
                  <div>
                    <p className="font-semibold">{factura.folio}</p>
                    <p className="text-sm text-muted-foreground">{factura.proveedor}</p>
                    <p className="text-xs text-muted-foreground">
                      Factura: {factura.numero_factura} •{" "}
                      {format(new Date(factura.fecha_factura), "dd MMM yyyy", { locale: es })}
                    </p>
                    {factura.purchases && (
                      <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1 mt-1">
                        <Link className="h-3 w-3" />
                        Vinculada a compra: {factura.purchases?.invoice}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="font-semibold">
                      ${factura.monto.toLocaleString("es-MX", { minimumFractionDigits: 2 })}
                    </p>
                    <Badge
                      className={getEstadoColor(
                        estados?.find((e) => e.id === factura.estado_actual_id)?.nombre || "",
                      )}
                    >
                      {getEstadoLabel(
                        estados?.find((e) => e.id === factura.estado_actual_id)?.nombre ||
                          "Desconocido",
                      )}
                    </Badge>
                  </div>
                  <Eye className="h-5 w-5 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {!isLoading && totalCount > 0 && (
        <div className="mt-6 rounded-lg border bg-card p-4">
          <DataPagination
            currentPage={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="facturas"
          />
        </div>
      )}

      {/* Dialog para crear factura */}
      <Dialog
        open={isCreateOpen}
        onOpenChange={(open) => {
          setIsCreateOpen(open);
          if (!open) resetNewFactura();
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Nueva Factura</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="mb-2 block">Importar desde CFDI (XML)</Label>
              <CFDIDropzone onDataExtracted={handleCFDIExtracted} />
            </div>

            <div className="border-t pt-4">
              <Label className="mb-2 block text-sm text-muted-foreground">
                O ingresa los datos manualmente
              </Label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>Proveedor *</Label>
                <Input
                  value={newFactura.proveedor}
                  onChange={(e) => setNewFactura((f) => ({ ...f, proveedor: e.target.value }))}
                  placeholder="Nombre del proveedor"
                />
              </div>
              <div>
                <Label>Número de Factura *</Label>
                <Input
                  value={newFactura.numero_factura}
                  onChange={(e) => setNewFactura((f) => ({ ...f, numero_factura: e.target.value }))}
                  placeholder="Ej: FAC-2026-001"
                />
                {isSearchingPurchase && (
                  <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Buscando compra relacionada...
                  </p>
                )}
                {linkedPurchase && (
                  <div className="mt-2 p-2 bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 rounded-lg">
                    <p className="text-sm font-medium text-green-700 dark:text-green-400 flex items-center gap-1">
                      <Link className="h-4 w-4" />
                      Compra vinculada encontrada
                    </p>
                    <p className="text-xs text-green-600 dark:text-green-500 mt-1">
                      Factura: {linkedPurchase.invoice} | Proveedor:{" "}
                      {linkedPurchase.suppliers?.name || "N/A"} | Activos:{" "}
                      {linkedPurchase.assets?.length || 0}
                    </p>
                  </div>
                )}
              </div>
              <div>
                <Label>Fecha de Factura *</Label>
                <Input
                  type="date"
                  value={newFactura.fecha_factura}
                  onChange={(e) => setNewFactura((f) => ({ ...f, fecha_factura: e.target.value }))}
                />
              </div>
              <div>
                <Label>Tipo de Compra</Label>
                <Select
                  value={newFactura.tipo_compra}
                  onValueChange={(v) => setNewFactura((f) => ({ ...f, tipo_compra: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="equipo">Equipo</SelectItem>
                    <SelectItem value="consumible">Consumible</SelectItem>
                    <SelectItem value="refaccion">Refacción</SelectItem>
                    <SelectItem value="componente">Componente</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-2">
                <Label>Monto *</Label>
                <Input
                  type="number"
                  value={newFactura.monto}
                  onChange={(e) =>
                    setNewFactura((f) => ({ ...f, monto: parseFloat(e.target.value) || 0 }))
                  }
                  placeholder="0.00"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => createMutation.mutate(newFactura)}
              disabled={
                !newFactura.proveedor ||
                !newFactura.numero_factura ||
                !newFactura.fecha_factura ||
                createMutation.isPending
              }
            >
              {createMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Registrando...
                </>
              ) : (
                <>
                  <FileCheck className="h-4 w-4 mr-2" />
                  Registrar Factura
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FacturasLookup;
