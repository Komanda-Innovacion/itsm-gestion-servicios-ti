import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/utils/formatters";

type RecentTonersProps = {
  recentToners: any[];
};

const RecentTonersTable: React.FC<RecentTonersProps> = ({ recentToners }) => {
  const getStatusBadge = (status: string) => {
    const statusConfig = {
      en_stock: { label: "En Stock", variant: "default" as const },
      instalado: { label: "Instalado", variant: "secondary" as const },
      agotado: { label: "Agotado", variant: "destructive" as const },
    };

    const config = statusConfig[status as keyof typeof statusConfig] || {
      label: status,
      variant: "default" as const,
    };

    return <Badge variant={config.variant}>{config.label}</Badge>;
  };

  const calculateYield = (finalCounter: number | null, initialCounter: number | null) => {
    if (finalCounter !== null && initialCounter !== null && finalCounter > initialCounter) {
      return (finalCounter - initialCounter).toLocaleString();
    }
    return "N/A";
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Últimos Tóners Comprados</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Descripción Tóner</TableHead>
                <TableHead>Unidad de Negocio</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Fecha de Instalación</TableHead>
                <TableHead>Rendimiento</TableHead>
                <TableHead>Costo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentToners.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No hay registros de tóners
                  </TableCell>
                </TableRow>
              ) : (
                recentToners.map((toner) => (
                  <TableRow key={toner.id}>
                    <TableCell className="font-medium">
                      {toner.toner_description || toner.asset?.description || "N/A"}
                    </TableCell>
                    <TableCell>
                      {toner.business_unit_name || toner.business_units?.name || "N/A"}
                    </TableCell>
                    <TableCell>{getStatusBadge(toner.status)}</TableCell>
                    <TableCell>
                      {toner.installation_date ? formatDate(toner.installation_date) : "N/A"}
                    </TableCell>
                    <TableCell>
                      {calculateYield(toner.final_counter, toner.initial_counter)}
                    </TableCell>
                    <TableCell>
                      {toner.toner_cost ? formatCurrency(parseFloat(toner.toner_cost)) : "N/A"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
};

export default RecentTonersTable;
