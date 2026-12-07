import React from "react";
import { useNavigate } from "react-router-dom";
import { Edit, MoreHorizontal, Search, Trash, Power, Eye, ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface AssetTableProps {
  assets: any[];
  onEdit: (asset: any) => void;
  onDelete: (assetId: string) => void;
  onStatusChange: (assetId: string, newStatus: string) => void;
  onViewDeactivation?: (asset: any) => void;
}

const AssetTable: React.FC<AssetTableProps> = ({
  assets,
  onEdit,
  onDelete,
  onStatusChange,
  onViewDeactivation,
}) => {
  const navigate = useNavigate();

  if (assets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="h-16 w-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
          <Search className="h-8 w-8 text-muted-foreground/50" />
        </div>
        <h3 className="text-lg font-semibold text-foreground">No se encontraron equipos</h3>
        <p className="text-sm text-muted-foreground mt-1 max-w-sm">
          No hay equipos que coincidan con tu búsqueda. Intenta ajustar los filtros o términos de
          búsqueda.
        </p>
      </div>
    );
  }

  const handleStatusClick = (asset: any) => {
    if (asset.status === "Inactivo" && onViewDeactivation) {
      onViewDeactivation(asset);
    }
  };

  return (
    <TooltipProvider>
      <div className="rounded-lg border border-border/50 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/30 hover:bg-muted/30">
              <TableHead className="font-semibold">Tipo</TableHead>
              <TableHead className="font-semibold">Descripción</TableHead>
              <TableHead className="font-semibold hidden md:table-cell">Marca / Modelo</TableHead>
              <TableHead className="font-semibold hidden lg:table-cell">N° Serie</TableHead>
              <TableHead className="font-semibold">Estado</TableHead>
              <TableHead className="font-semibold hidden lg:table-cell">Ubicación</TableHead>
              <TableHead className="font-semibold hidden sm:table-cell">Unidad</TableHead>
              <TableHead className="font-semibold text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {assets.map((asset: any, index: number) => (
              <TableRow
                key={asset.id}
                className={index % 2 === 0 ? "bg-background" : "bg-muted/20"}
              >
                <TableCell className="font-medium">
                  <Badge variant="outline" className="font-normal">
                    {asset.equipment_types?.name || "-"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="space-y-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="font-medium cursor-default line-clamp-1">
                          {asset.description}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>{asset.description}</p>
                      </TooltipContent>
                    </Tooltip>
                    <div className="text-xs text-muted-foreground md:hidden">
                      {asset.brand} / {asset.model}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <span className="text-sm">
                    {asset.brand} / {asset.model}
                  </span>
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <code className="text-xs bg-muted px-1.5 py-0.5 rounded font-mono">
                    {asset.serial_number}
                  </code>
                </TableCell>
                <TableCell>
                  <Badge
                    variant={asset.status === "Activo" ? "default" : "destructive"}
                    className={`cursor-pointer ${asset.status === "Inactivo" ? "hover:bg-destructive/80" : ""}`}
                    onClick={() => handleStatusClick(asset)}
                    title={asset.status === "Inactivo" ? "Ver información de baja" : ""}
                  >
                    {asset.status}
                  </Badge>
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <span className="text-sm text-muted-foreground">
                    {asset.locations?.name || "-"}
                  </span>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <span className="text-sm">{asset.business_units?.name || "-"}</span>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => navigate(`/activos/${asset.id}`)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Ver ficha del activo</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => onEdit(asset)}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Editar</TooltipContent>
                    </Tooltip>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuLabel>Acciones</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => onEdit(asset)}>
                          <Edit className="mr-2 h-4 w-4" />
                          Editar activo
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => navigate(`/activos/${asset.id}`)}>
                          <Eye className="mr-2 h-4 w-4" />
                          Ver ficha del activo
                        </DropdownMenuItem>
                        {asset.status === "Activo" && asset.is_transferable !== false && (
                          <DropdownMenuItem
                            onClick={() => navigate(`/inventory/transfers/new?asset=${asset.id}`)}
                          >
                            <ArrowLeftRight className="mr-2 h-4 w-4" />
                            Transferencia
                          </DropdownMenuItem>
                        )}
                        {asset.status === "Inactivo" && onViewDeactivation && (
                          <DropdownMenuItem onClick={() => onViewDeactivation(asset)}>
                            <Eye className="mr-2 h-4 w-4" />
                            Ver baja
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={() =>
                            onStatusChange(
                              asset.id,
                              asset.status === "Activo" ? "Inactivo" : "Activo",
                            )
                          }
                        >
                          <Power className="mr-2 h-4 w-4" />
                          {asset.status === "Activo" ? "Dar de baja" : "Reactivar"}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive focus:bg-destructive/10"
                          onClick={() => onDelete(asset.id)}
                        >
                          <Trash className="mr-2 h-4 w-4" />
                          Eliminar
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </TooltipProvider>
  );
};

export default AssetTable;
