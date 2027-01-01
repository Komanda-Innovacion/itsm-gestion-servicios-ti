import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BarChart3,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Lightbulb,
  TrendingUp,
  Wand2,
  Loader2,
} from "lucide-react";
import { useCategoryAccuracy } from "@/hooks/useTicketCorrection";
import { supabase } from "@/integrations/supabase/client";

interface CategoryAccuracy {
  categoria_id: string;
  categoria_nombre: string;
  total_tickets: number;
  correcciones: number;
  precision_pct: number;
}

export function CategoryAccuracyDashboard() {
  const { data: accuracyData, isLoading, refetch, isRefetching } = useCategoryAccuracy();
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [suggestedKeywords, setSuggestedKeywords] = useState<
    { palabra: string; frecuencia: number }[]
  >([]);
  const [loadingKeywords, setLoadingKeywords] = useState(false);
  const [applyingKeywords, setApplyingKeywords] = useState(false);
  const [applyResult, setApplyResult] = useState<
    { categoria_nombre: string; keywords_agregadas: number }[] | null
  >(null);

  const handleCategoryClick = async (categoriaId: string) => {
    setSelectedCategory(categoriaId);
    setLoadingKeywords(true);
    try {
      const { data, error } = await (supabase as any).rpc("get_suggested_keywords_for_category", {
        p_categoria_id: categoriaId,
      });
      if (!error && data) {
        setSuggestedKeywords(data);
      }
    } catch (err) {
      console.error("Error fetching keywords:", err);
      setSuggestedKeywords([]);
    }
    setLoadingKeywords(false);
  };

  const handleApplyKeywords = async () => {
    setApplyingKeywords(true);
    setApplyResult(null);
    try {
      const { data, error } = await (supabase as any).rpc("apply_suggested_keywords", {
        p_min_frecuencia: 2,
      });
      if (!error && data) {
        setApplyResult(data);
        refetch();
      }
    } catch (err) {
      console.error("Error applying keywords:", err);
    }
    setApplyingKeywords(false);
  };

  const getAccuracyColor = (pct: number) => {
    if (pct >= 80) return "text-green-600";
    if (pct >= 50) return "text-amber-600";
    return "text-red-600";
  };

  const getAccuracyIcon = (pct: number) => {
    if (pct >= 80) return <CheckCircle2 className="h-5 w-5 text-green-600" />;
    if (pct >= 50) return <AlertCircle className="h-5 w-5 text-amber-600" />;
    return <XCircle className="h-5 w-5 text-red-600" />;
  };

  const getBarWidth = (pct: number) => {
    return `${Math.min(pct, 100)}%`;
  };

  const getBarColor = () => "bg-indigo-500";

  const totalTickets =
    accuracyData?.reduce(
      (sum: number, cat: CategoryAccuracy) => sum + (cat.total_tickets || 0),
      0,
    ) || 0;
  const totalCorrections =
    accuracyData?.reduce(
      (sum: number, cat: CategoryAccuracy) => sum + (cat.correcciones || 0),
      0,
    ) || 0;
  const avgPrecision =
    totalTickets > 0 ? Math.round(((totalTickets - totalCorrections) / totalTickets) * 100) : 100;

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Tickets</CardDescription>
            <CardTitle className="text-3xl tabular-nums">{totalTickets}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Correcciones</CardDescription>
            <CardTitle className="text-3xl tabular-nums text-amber-400">{totalCorrections}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Precisión Promedio</CardDescription>
            <CardTitle className={`text-3xl tabular-nums ${getAccuracyColor(avgPrecision)}`}>
              {avgPrecision}%
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Auto-apply suggested keywords */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Wand2 className="h-5 w-5" />
              Auto-aplicar Keywords desde Correcciones
            </CardTitle>
            <CardDescription>
              Extrae palabras frecuentes de tickets corregidos y las agrega automáticamente a las
              categorías
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleApplyKeywords}
            disabled={applyingKeywords || totalCorrections === 0}
          >
            {applyingKeywords ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Wand2 className="h-4 w-4 mr-2" />
            )}
            Aplicar Keywords
          </Button>
        </CardHeader>
        {applyResult && applyResult.length > 0 && (
          <CardContent>
            {(() => {
              const added = applyResult.filter((r) => r.keywords_agregadas > 0);
              const totalNew = added.reduce((s, r) => s + r.keywords_agregadas, 0);

              if (totalNew === 0) {
                return (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                    <CheckCircle2 className="h-4 w-4 text-green-500" />
                    No se agregaron keywords nuevas (todas ya estaban aplicadas).
                  </div>
                );
              }

              return (
                <div className="space-y-3">
                  <div className="text-sm font-medium">
                    Se agregaron <span className="text-green-600 tabular-nums">{totalNew}</span> keywords nuevas
                    en <span className="text-green-600 tabular-nums">{added.length}</span> categorías.
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto">
                    {added.map((r, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between text-sm py-1 px-2 rounded border bg-muted/30"
                      >
                        <span className="font-medium truncate">{r.categoria_nombre}</span>
                        <Badge
                          variant="outline"
                          className="ml-2 border-indigo-500/20 bg-indigo-500/10 tabular-nums text-indigo-300"
                        >
                          +{r.keywords_agregadas}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </CardContent>
        )}
      </Card>

      {/* Accuracy by Category */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Precisión por Categoría
            </CardTitle>
            <CardDescription>
              Muestra la precisión de la IA al clasificar tickets por categoría
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching}>
            <RefreshCw className={`h-4 w-4 mr-2 ${isRefetching ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : accuracyData?.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <BarChart3 className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No hay datos de precisión disponibles</p>
              <p className="type-body">Las métricas aparecerán cuando se registren correcciones</p>
            </div>
          ) : (
            <div className="space-y-4">
              {accuracyData?.map((cat: CategoryAccuracy) => (
                <div
                  key={cat.categoria_id}
                  className={`p-4 rounded-lg border transition-colors cursor-pointer hover:bg-muted/50 ${
                    selectedCategory === cat.categoria_id ? "border-indigo-500/40 bg-indigo-500/[0.06]" : ""
                  }`}
                  onClick={() => handleCategoryClick(cat.categoria_id)}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      {getAccuracyIcon(cat.precision_pct)}
                      <span className="font-medium">{cat.categoria_nombre}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm tabular-nums text-muted-foreground">
                        {cat.total_tickets - cat.correcciones}/{cat.total_tickets}
                      </span>
                      <Badge
                        variant="outline"
                        className={`tabular-nums ${getAccuracyColor(cat.precision_pct)}`}
                      >
                        {cat.precision_pct}%
                      </Badge>
                    </div>
                  </div>
                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full ${getBarColor()} transition-all`}
                      style={{ width: getBarWidth(cat.precision_pct) }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Suggested Keywords */}
      {selectedCategory && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lightbulb className="h-5 w-5 text-amber-500" />
              Palabras Sugeridas
            </CardTitle>
            <CardDescription>
              Palabras frecuentes en tickets corregidos a esta categoría
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loadingKeywords ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            ) : suggestedKeywords.length === 0 ? (
              <div className="text-center py-6 text-muted-foreground">
                <TrendingUp className="h-10 w-10 mx-auto mb-2 opacity-50" />
                <p>No hay suficientes datos para sugerir palabras clave</p>
                <p className="type-body">Se necesitan más correcciones para generar sugerencias</p>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {suggestedKeywords.map((kw, idx) => (
                  <Badge key={idx} variant="secondary" className="py-1.5 px-3 text-sm tabular-nums">
                    "{kw.palabra}" ({kw.frecuencia} veces)
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
