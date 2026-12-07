import React, { useState } from "react";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  FileText,
  Pencil,
  Trash2,
  Plus,
  RefreshCw,
  ExternalLink,
  MoreHorizontal,
  Calendar,
  Building2,
  Truck,
  ShoppingBag,
  Receipt,
} from "lucide-react";
import { createLocalDateFromString } from "@/utils/dateUtils";
import { formatCurrency } from "@/utils/formatters";
import { getInvoiceFileUrl } from "@/utils/fileUpload";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { deletePurchase } from "@/services/purchaseService";
import { useQueryClient } from "@tanstack/react-query";
import { prepareOptimistic, removeListItem, restoreQueries } from "@/lib/optimisticUpdate";

const PURCHASES_QUERY_KEY = ["purchases"];
import { useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface Purchase {
  id: string;
  date: string;
  invoice: string;
  supplier_id?: string;
  suppliers?: {
    name: string;
  };
  assets?: {
    business_unit_id?: string;
    business_units?: {
      name: string;
    };
    equipment_type_id?: string;
    equipment_types?: {
      name: string;
    };
    description?: string;
  }[];
  total_sin_iva: number;
  invoice_files?: {
    id: string;
    file_name: string;
    file_path: string;
    file_type: string;
    file_size: number;
    storage_backend?: "supabase" | "cloudinary" | null;
    external_url?: string | null;
  }[];
  facturas?: {
    id: string;
    folio: string;
    numero_factura: string;
    monto: number;
    fecha_factura: string;
    factura_estados?: {
      nombre: string;
    };
  }[];
}

interface PurchaseTableProps {
  purchases: Purchase[];
  isLoading: boolean;
  isError: boolean;
  isAdmin: boolean;
  onRefresh?: () => void;
}

const PurchaseTable: React.FC<PurchaseTableProps> = ({
  purchases,
  isLoading,
  isError,
  isAdmin,
  onRefresh,
}) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [purchaseToDelete, setPurchaseToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleViewInvoice = (purchase: Purchase) => {
    if (purchase.invoice_files && purchase.invoice_files.length > 0) {
      const url = getInvoiceFileUrl(purchase.invoice_files[0]);
      window.open(url, "_blank");
    } else {
      toast({
        title: "Sin factura",
        description: "No hay archivos adjuntos para esta compra.",
        variant: "destructive",
      });
    }
  };

  function handleEditPurchase(purchaseId: string) {
    navigate(`/compras?id=${purchaseId}`);
  }

  function handleAttachFiles(purchaseId: string) {
    navigate(`/compras?id=${purchaseId}&files=true`);
  }

  async function handleDeletePurchase() {
    if (!purchaseToDelete) return;
    setIsDeleting(true);
    const purchaseId = purchaseToDelete;
    try {
      const snapshot = await prepareOptimistic(queryClient, PURCHASES_QUERY_KEY);
      removeListItem<{ id: string }>(queryClient, PURCHASES_QUERY_KEY, purchaseId);
      try {
        await deletePurchase(purchaseId);
        toast({
          title: "Compra eliminada",
          description: "La compra ha sido eliminada correctamente.",
        });
        queryClient.invalidateQueries({ queryKey: PURCHASES_QUERY_KEY, exact: false });
        onRefresh?.();
      } catch (error) {
        restoreQueries(queryClient, snapshot);
        toast({
          title: "Error",
          description: "No se pudo eliminar la compra.",
          variant: "destructive",
        });
      }
    } finally {
      setIsDeleting(false);
      setPurchaseToDelete(null);
    }
  }

  const SkeletonRow = () => (
    <TableRow className="border-b border-border/50">
      <TableCell>
        <Skeleton className="h-5 w-24" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-5 w-28" />
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <Skeleton className="h-5 w-48" />
      </TableCell>
      <TableCell className="hidden lg:table-cell">
        <Skeleton className="h-5 w-32" />
      </TableCell>
      <TableCell className="hidden xl:table-cell">
        <Skeleton className="h-6 w-24 rounded-full" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-5 w-24" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-8 w-8 rounded-lg" />
      </TableCell>
      {isAdmin && (
        <TableCell>
          <Skeleton className="h-8 w-8 rounded-lg" />
        </TableCell>
      )}
    </TableRow>
  );

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4">
        <div className="h-16 w-16 rounded-2xl bg-destructive/10 flex items-center justify-center mb-6">
          <RefreshCw className="h-8 w-8 text-destructive" />
        </div>
        <h3 className="font-semibold text-xl mb-2">Error al cargar los datos</h3>
        <p className="text-muted-foreground text-sm text-center mb-6 max-w-md">
          No se pudieron cargar las compras. Por favor, verifica tu conexión e intenta nuevamente.
        </p>
        {onRefresh && (
          <Button onClick={onRefresh} variant="outline" size="lg" className="gap-2">
            <RefreshCw className="h-4 w-4" />
            Reintentar
          </Button>
        )}
      </div>
    );
  }

  if (!isLoading && purchases.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4">
        <div className="h-16 w-16 rounded-2xl bg-muted flex items-center justify-center mb-6">
          <ShoppingBag className="h-8 w-8 text-muted-foreground" />
        </div>
        <h3 className="font-semibold text-xl mb-2">No se encontraron compras</h3>
        <p className="text-muted-foreground text-sm text-center max-w-md">
          No hay registros que coincidan con los filtros seleccionados. Intenta ajustar los
          criterios de búsqueda.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40 border-b-2 border-border">
              <TableHead className="font-semibold text-foreground/80">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  Fecha
                </div>
              </TableHead>
              <TableHead className="font-semibold text-foreground/80">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  Factura
                </div>
              </TableHead>
              <TableHead className="font-semibold text-foreground/80 hidden md:table-cell">
                Descripción
              </TableHead>
              <TableHead className="font-semibold text-foreground/80 hidden lg:table-cell">
                <div className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-muted-foreground" />
                  Proveedor
                </div>
              </TableHead>
              <TableHead className="font-semibold text-foreground/80 hidden xl:table-cell">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-muted-foreground" />
                  Unidad
                </div>
              </TableHead>
              <TableHead className="font-semibold text-foreground/80 text-right">Total</TableHead>
              <TableHead className="font-semibold text-foreground/80 text-center w-[70px]">
                Factura
              </TableHead>
              <TableHead className="font-semibold text-foreground/80 text-center w-[70px]">
                PDF
              </TableHead>
              {isAdmin && (
                <TableHead className="font-semibold text-foreground/80 text-center w-[70px]">
                  Acciones
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading
              ? Array.from({ length: 5 }).map((_, index) => <SkeletonRow key={index} />)
              : purchases.map((purchase, index) => {
                  const hasFiles = purchase.invoice_files && purchase.invoice_files.length > 0;

                  return (
                    <TableRow
                      key={purchase.id}
                      className={cn(
                        "group transition-colors duration-150 hover:bg-muted/60 border-b border-border/50",
                        index % 2 === 0 ? "bg-background" : "bg-muted/20",
                      )}
                      style={{ animationDelay: `${index * 30}ms` }}
                    >
                      <TableCell className="font-medium whitespace-nowrap py-4">
                        <div className="flex items-center gap-2">
                          <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                            <Calendar className="h-4 w-4 text-primary" />
                          </div>
                          <span>
                            {createLocalDateFromString(purchase.date).toLocaleDateString("es-MX", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="py-4">
                        <div>
                          <div className="font-semibold text-foreground">{purchase.invoice}</div>
                          <div className="text-xs text-muted-foreground md:hidden truncate max-w-[150px]">
                            {purchase.assets?.[0]?.description || "Sin descripción"}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="hidden md:table-cell py-4">
                        <div
                          className="max-w-[220px] truncate text-muted-foreground"
                          title={purchase.assets?.[0]?.description}
                        >
                          {purchase.assets?.[0]?.description || (
                            <span className="italic">Sin descripción</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="hidden lg:table-cell py-4">
                        {purchase.suppliers?.name ? (
                          <div className="flex items-center gap-2">
                            <div className="h-6 w-6 rounded-md bg-muted flex items-center justify-center">
                              <Truck className="h-3 w-3 text-muted-foreground" />
                            </div>
                            <span className="text-muted-foreground">{purchase.suppliers.name}</span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground/50">—</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden xl:table-cell py-4">
                        {purchase.assets?.[0]?.business_units?.name ? (
                          <Badge
                            variant="secondary"
                            className="font-medium bg-primary/10 text-primary border-0 hover:bg-primary/20"
                          >
                            {purchase.assets[0].business_units.name}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground/50">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right py-4">
                        <span className="font-bold text-lg tabular-nums text-foreground">
                          {formatCurrency(purchase.total_sin_iva)}
                        </span>
                      </TableCell>
                      <TableCell className="text-center py-4">
                        {purchase.facturas && purchase.facturas.length > 0 ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9 rounded-lg text-green-600 hover:text-green-700 hover:bg-green-500/10 hover:scale-110 transition-[transform,color,background-color]"
                                onClick={() => navigate(`/facturas/${purchase.facturas[0].id}`)}
                              >
                                <Receipt className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="left">
                              <div className="text-left">
                                <p className="font-medium">Folio: {purchase.facturas[0].folio}</p>
                                <p className="text-xs text-muted-foreground">
                                  ${purchase.facturas[0].monto.toLocaleString("es-MX")}
                                </p>
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        ) : (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9 rounded-lg text-muted-foreground/40 cursor-not-allowed"
                                disabled
                              >
                                <Receipt className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="left">Sin factura vinculada</TooltipContent>
                          </Tooltip>
                        )}
                      </TableCell>
                      <TableCell className="text-center py-4">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className={cn(
                                "h-9 w-9 rounded-lg transition-[transform,color,background-color]",
                                hasFiles
                                  ? "text-primary hover:text-primary hover:bg-primary/10 hover:scale-110"
                                  : "text-muted-foreground/40 cursor-not-allowed",
                              )}
                              onClick={() => hasFiles && handleViewInvoice(purchase)}
                              disabled={!hasFiles}
                            >
                              {hasFiles ? (
                                <ExternalLink className="h-4 w-4" />
                              ) : (
                                <FileText className="h-4 w-4" />
                              )}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="left">
                            {hasFiles ? "Ver factura adjunta" : "Sin factura adjunta"}
                          </TooltipContent>
                        </Tooltip>
                      </TableCell>
                      {isAdmin && (
                        <TableCell className="text-center py-4">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9 rounded-lg opacity-0 group-hover:opacity-100 transition-[opacity,background-color] data-[state=open]:opacity-100 hover:bg-muted"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="end"
                              className="w-[180px] bg-background border shadow-lg"
                            >
                              <DropdownMenuItem
                                onClick={() => handleEditPurchase(purchase.id)}
                                className="gap-2 cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                                Editar compra
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => handleAttachFiles(purchase.id)}
                                className="gap-2 cursor-pointer"
                              >
                                <Plus className="h-4 w-4" />
                                Adjuntar archivos
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => setPurchaseToDelete(purchase.id)}
                                className="text-destructive focus:text-destructive gap-2 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                                Eliminar
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
          </TableBody>
        </Table>
      </div>

      <AlertDialog
        open={purchaseToDelete !== null}
        onOpenChange={(isOpen) => !isOpen && setPurchaseToDelete(null)}
      >
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className="h-10 w-10 rounded-xl bg-destructive/10 flex items-center justify-center">
                <Trash2 className="h-5 w-5 text-destructive" />
              </div>
              <AlertDialogTitle className="text-xl">¿Eliminar compra?</AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-muted-foreground">
              Esta acción no se puede deshacer. La compra y todos sus archivos asociados serán
              eliminados permanentemente del sistema.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-0">
            <AlertDialogCancel disabled={isDeleting} className="mt-0">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeletePurchase}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 gap-2"
              disabled={isDeleting}
            >
              {isDeleting ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Eliminando...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4" />
                  Eliminar
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default PurchaseTable;
