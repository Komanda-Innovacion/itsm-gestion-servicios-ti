import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import {
  Search,
  ArrowRight,
  Calendar,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Loader2,
} from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { acuerdoService } from "@/services/acuerdoService";

export function CumplimientoMinutasDashboard() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  const { data: minutas = [], isLoading } = useQuery({
    queryKey: ["cumplimiento-por-minuta"],
    queryFn: () => acuerdoService.getCumplimientoPorMinuta(),
  });

  const filtered = search
    ? minutas.filter((m) => m.minuta_titulo.toLowerCase().includes(search.toLowerCase()))
    : minutas;

  const totalMinutas = minutas.length;
  const totalAcuerdos = minutas.reduce((s, m) => s + m.total_acuerdos, 0);
  const totalCompletados = minutas.reduce((s, m) => s + m.completados, 0);
  const totalVencidos = minutas.reduce((s, m) => s + m.vencidos, 0);
  const cumplimientoGlobal =
    totalAcuerdos > 0 ? Math.round((totalCompletados / totalAcuerdos) * 100) : 0;

  const getCumplimientoColor = (pct: number) => {
    if (pct >= 80) return "text-green-600";
    if (pct >= 50) return "text-yellow-600";
    return "text-red-600";
  };

  const getCumplimientoBarColor = (pct: number) => {
    if (pct >= 80) return "bg-green-500";
    if (pct >= 50) return "bg-yellow-500";
    return "bg-red-500";
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-6">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="text-center p-4 rounded-lg bg-primary/5">
              <p className="text-3xl font-bold">{totalMinutas}</p>
              <p className="text-sm text-muted-foreground">Minutas con acuerdos</p>
            </div>
            <div className="text-center p-4 rounded-lg bg-primary/5">
              <p className="text-3xl font-bold">{totalAcuerdos}</p>
              <p className="text-sm text-muted-foreground">Total acuerdos</p>
            </div>
            <div className="text-center p-4 rounded-lg bg-green-50 dark:bg-green-950/20">
              <p className="text-3xl font-bold text-green-600">{totalCompletados}</p>
              <p className="text-sm text-muted-foreground">Completados</p>
            </div>
            <div className="text-center p-4 rounded-lg bg-red-50 dark:bg-red-950/20">
              <p className="text-3xl font-bold text-red-600">{totalVencidos}</p>
              <p className="text-sm text-muted-foreground">Vencidos</p>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium">Cumplimiento global</p>
              <span className={`text-2xl font-bold ${getCumplimientoColor(cumplimientoGlobal)}`}>
                {cumplimientoGlobal}%
              </span>
            </div>
            <Progress
              value={cumplimientoGlobal}
              className={`h-3 ${getCumplimientoBarColor(cumplimientoGlobal)}`}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar minuta..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="text-center py-12 text-muted-foreground">
            {search
              ? "No se encontraron minutas con ese nombre"
              : "No hay minutas con acuerdos registrados"}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((m) => {
            const colorClass = getCumplimientoColor(m.porcentaje_cumplimiento);
            const barColorClass = getCumplimientoBarColor(m.porcentaje_cumplimiento);

            return (
              <Card key={m.minuta_id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                        <p className="font-medium truncate">{m.minuta_titulo}</p>
                      </div>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {m.minuta_fecha
                            ? format(new Date(m.minuta_fecha), "dd/MM/yyyy", { locale: es })
                            : "—"}
                        </span>
                        <span className="flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3 text-green-500" />
                          {m.completados} completados
                        </span>
                        {m.vencidos > 0 && (
                          <span className="flex items-center gap-1 text-red-500">
                            <AlertTriangle className="h-3 w-3" />
                            {m.vencidos} vencidos
                          </span>
                        )}
                        {m.en_proceso > 0 && (
                          <span className="flex items-center gap-1 text-blue-500">
                            <Clock className="h-3 w-3" />
                            {m.en_proceso} en proceso
                          </span>
                        )}
                        <span>{m.pendientes} pendientes</span>
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <Progress
                          value={m.porcentaje_cumplimiento}
                          className={`h-2 flex-1 ${barColorClass}`}
                        />
                        <span className={`text-sm font-bold w-12 text-right ${colorClass}`}>
                          {m.porcentaje_cumplimiento}%
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="outline" className="text-xs">
                        {m.total_acuerdos} acuerdos
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => navigate(`/gestion/minutas/${m.minuta_id}`)}
                      >
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
