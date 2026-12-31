import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRightLeft,
  Laptop,
  MapPin,
  Building2,
  Wrench,
  CalendarDays,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TransferTable } from "@/components/transfers/TransferTable";
import { TransferDetailModal } from "@/components/transfers/TransferDetailModal";
import { transferService } from "@/services/transferService";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useDetalleUbicacion } from "@/contexts/LocationContext";

interface AssetDetailRow {
  id: string;
  description: string;
  brand: string;
  model: string;
  serial_number: string;
  status: string;
  is_transferable: boolean | null;
  hostname: string | null;
  ip_address: string | null;
  operating_system: string | null;
  created_at: string;
  business_units?: { name: string } | null;
  locations?: { name: string } | null;
  equipment_types?: { name: string } | null;
}

export default function AssetDetail() {
  const { id } = useParams<{ id: string }>();
  const { isAdmin, isTechnician } = useAuth();
  const canTransfer = isAdmin || isTechnician;

  const [selectedTransferId, setSelectedTransferId] = useState<string | null>(null);

  const { data: asset, isLoading } = useQuery({
    queryKey: ["asset", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assets")
        .select(`
          id, description, brand, model, serial_number, status, is_transferable,
          hostname, ip_address, operating_system, created_at,
          business_units(name), locations(name), equipment_types(name)
        `)
        .eq("id", id!)
        .single();
      if (error) throw error;
      return data as AssetDetailRow;
    },
    enabled: !!id,
  });

  const { data: history = [], isLoading: historyLoading } = useQuery({
    queryKey: ["assetTransferHistory", id],
    queryFn: () => transferService.getAssetTransferHistory(id!),
    enabled: !!id,
  });

  useDetalleUbicacion(
    asset
      ? {
          etiqueta:
            asset.description ||
            [asset.brand, asset.model].filter(Boolean).join(" ").trim() ||
            asset.serial_number ||
            asset.id,
          copiar: asset.id,
        }
      : null,
  );

  if (isLoading || !asset) {
    return (
      <div className="container mx-auto p-6 space-y-6">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  const isActive = asset.status === "Activo";

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link to="/activos">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <Laptop className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="type-page-title">
              {asset.description || `${asset.brand} ${asset.model}`}
            </h1>
            <p className="type-meta">
              {asset.brand} / {asset.model} · S/N{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                {asset.serial_number}
              </code>
            </p>
          </div>
        </div>
        {canTransfer && isActive && (
          <Button asChild>
            <Link to={`/inventory/transfers/new?asset=${asset.id}`}>
              <ArrowRightLeft className="mr-2 h-4 w-4" />
              Solicitar transferencia
            </Link>
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Información del equipo
            <Badge variant={asset.status === "Activo" ? "default" : "destructive"}>
              {asset.status}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex items-start gap-3">
              <Building2 className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Tipo de equipo
                </p>
                <p className="type-body">{asset.equipment_types?.name ?? "—"}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Building2 className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Unidad de negocio
                </p>
                <p className="type-body">{asset.business_units?.name ?? "—"}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Ubicación</p>
                <p className="type-body">{asset.locations?.name ?? "—"}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Laptop className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Hostname</p>
                <p className="type-body">{asset.hostname ?? "—"}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Laptop className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">IP</p>
                <p className="type-body">{asset.ip_address ?? "—"}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Wrench className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">SO</p>
                <p className="type-body">{asset.operating_system ?? "—"}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CalendarDays className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">Registrado</p>
                <p className="type-body">{new Date(asset.created_at).toLocaleDateString("es-MX")}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ArrowRightLeft className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Transferible
                </p>
                <p className="type-body">
                  {asset.is_transferable === false ? (
                    <Badge variant="secondary">No</Badge>
                  ) : (
                    <Badge className="bg-emerald-600/15 text-emerald-700">Sí</Badge>
                  )}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="historial">
        <TabsList>
          <TabsTrigger value="historial">Historial de transferencias</TabsTrigger>
          <TabsTrigger value="soporte">Soporte</TabsTrigger>
        </TabsList>
        <TabsContent value="historial" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Transferencias del activo</CardTitle>
              <CardDescription>
                Movimientos entre unidades registrados para este equipo.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <TransferTable
                transfers={history}
                onView={(t) => setSelectedTransferId(t.id)}
                isLoading={historyLoading}
                showAssetColumn={false}
              />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="soporte">
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              En construcción: historial de tickets de soporte vinculados a este equipo.
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <TransferDetailModal
        transferId={selectedTransferId}
        onClose={() => setSelectedTransferId(null)}
      />
    </div>
  );
}
