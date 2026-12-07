import { useState, useMemo } from "react";
import { Search, Monitor, X, RefreshCw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { fetchComputers, fetchRustDeskStats } from "@/services/rustdeskService";
import type { ComputerAsset } from "@/services/rustdeskService";
import ComputerCard from "@/components/rustdesk/ComputerCard";
import RemoteAccessHeader from "@/components/rustdesk/RemoteAccessHeader";
import RustDeskFormDialog from "@/components/rustdesk/RustDeskFormDialog";

const RemoteAccess = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [editingComputer, setEditingComputer] = useState<ComputerAsset | null>(null);

  const {
    data: computers = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["computers"],
    queryFn: fetchComputers,
  });

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["computers-stats"],
    queryFn: fetchRustDeskStats,
  });

  const filteredComputers = useMemo(() => {
    if (!searchTerm) return computers;
    const term = searchTerm.toLowerCase();
    return computers.filter(
      (c) =>
        c.description?.toLowerCase().includes(term) ||
        c.brand?.toLowerCase().includes(term) ||
        c.model?.toLowerCase().includes(term) ||
        c.business_units?.name?.toLowerCase().includes(term) ||
        c.locations?.name?.toLowerCase().includes(term) ||
        c.hostname?.toLowerCase().includes(term) ||
        c.rustdesk_id?.toLowerCase().includes(term),
    );
  }, [computers, searchTerm]);

  const skeletonCards = Array.from({ length: 6 });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
            <Monitor className="h-6 w-6 text-primary" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-bold tracking-tight">Conexión Remota</h2>
            </div>
            <p className="text-muted-foreground">Equipos con RustDesk para soporte remoto</p>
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

      <RemoteAccessHeader
        stats={stats || { total: 0, withRustDesk: 0, withoutRustDesk: 0 }}
        isLoading={statsLoading}
      />

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar por descripción, hostname, ID de RustDesk..."
          className="pl-10 h-11 bg-background"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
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

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {skeletonCards.map((_, i) => (
            <div key={i} className="rounded-xl border p-5 space-y-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
          ))}
        </div>
      ) : filteredComputers.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="h-16 w-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
            <Search className="h-8 w-8 text-muted-foreground/50" />
          </div>
          <h3 className="text-lg font-semibold text-foreground">
            {searchTerm ? "Sin resultados" : "No hay equipos disponibles"}
          </h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm">
            {searchTerm
              ? "Ningún equipo coincide con tu búsqueda. Intenta con otros términos."
              : "No se encontraron equipos de tipo PC o Laptop activos en el inventario."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredComputers.map((computer) => (
            <ComputerCard key={computer.id} computer={computer} onEdit={setEditingComputer} />
          ))}
        </div>
      )}

      <RustDeskFormDialog
        computer={editingComputer}
        open={!!editingComputer}
        onClose={() => setEditingComputer(null)}
      />
    </div>
  );
};

export default RemoteAccess;
