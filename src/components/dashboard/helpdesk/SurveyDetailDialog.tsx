import { useState, useMemo } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Star, Search, Filter, AlertCircle, MessageSquare, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SurveyDetail } from "@/services/satisfactionSurveyService";

interface SurveyDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  surveys: SurveyDetail[];
  dateRange?: { startDate: string; endDate: string };
}

type RatingFilter = "all" | "low" | "medium" | "high" | "with-feedback";

export function SurveyDetailDialog({
  open,
  onOpenChange,
  surveys,
  dateRange,
}: SurveyDetailDialogProps) {
  const [search, setSearch] = useState("");
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>("all");

  const filteredSurveys = useMemo(() => {
    let filtered = [...surveys];

    // Apply search filter
    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(
        (s) =>
          s.clientName.toLowerCase().includes(searchLower) ||
          s.clientEmail.toLowerCase().includes(searchLower) ||
          s.ticketNumber.toLowerCase().includes(searchLower) ||
          s.ticketTitle.toLowerCase().includes(searchLower) ||
          (s.feedback && s.feedback.toLowerCase().includes(searchLower)),
      );
    }

    // Apply rating filter
    switch (ratingFilter) {
      case "low":
        filtered = filtered.filter((s) => s.rating <= 2);
        break;
      case "medium":
        filtered = filtered.filter((s) => s.rating === 3);
        break;
      case "high":
        filtered = filtered.filter((s) => s.rating >= 4);
        break;
      case "with-feedback":
        filtered = filtered.filter((s) => s.feedback && s.feedback.trim() !== "");
        break;
    }

    // Sort by date descending
    return filtered.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [surveys, search, ratingFilter]);

  // Summary stats
  const summary = useMemo(() => {
    const total = surveys.length;
    const withFeedback = surveys.filter((s) => s.feedback && s.feedback.trim() !== "").length;
    const needsAttention = surveys.filter((s) => s.rating <= 2).length;
    return { total, withFeedback, needsAttention };
  }, [surveys]);

  const renderStars = (rating: number) => {
    return (
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`h-3.5 w-3.5 ${
              star <= rating ? "text-yellow-500 fill-yellow-500" : "text-muted-foreground/30"
            }`}
          />
        ))}
      </div>
    );
  };

  const getRatingIndicator = (rating: number) => {
    if (rating <= 2) return { color: "bg-red-500", label: "Requiere atención" };
    if (rating === 3) return { color: "bg-yellow-500", label: "Neutral" };
    return { color: "bg-green-500", label: "Satisfecho" };
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Star className="h-5 w-5 text-yellow-500 fill-yellow-500" />
            Detalle de Encuestas de Satisfacción
          </DialogTitle>
          {dateRange && (
            <p className="text-sm text-muted-foreground">
              Período: {format(new Date(dateRange.startDate), "dd/MM/yyyy", { locale: es })} -{" "}
              {format(new Date(dateRange.endDate), "dd/MM/yyyy", { locale: es })}
            </p>
          )}
        </DialogHeader>

        {/* Summary badges */}
        <div className="flex flex-wrap gap-2 py-2">
          <Badge variant="outline" className="gap-1">
            Total: {summary.total}
          </Badge>
          <Badge variant="outline" className="gap-1">
            <MessageSquare className="h-3 w-3" />
            Con comentarios: {summary.withFeedback}
          </Badge>
          {summary.needsAttention > 0 && (
            <Badge variant="destructive" className="gap-1">
              <AlertCircle className="h-3 w-3" />
              Requieren atención: {summary.needsAttention}
            </Badge>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por cliente, ticket o comentario..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
            {search && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6"
                onClick={() => setSearch("")}
              >
                <X className="h-3 w-3" />
              </Button>
            )}
          </div>
          <Select value={ratingFilter} onValueChange={(v) => setRatingFilter(v as RatingFilter)}>
            <SelectTrigger className="w-full sm:w-[180px]">
              <Filter className="h-4 w-4 mr-2" />
              <SelectValue placeholder="Filtrar por..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              <SelectItem value="low">⭐ Insatisfechos (1-2)</SelectItem>
              <SelectItem value="medium">⭐⭐⭐ Neutrales (3)</SelectItem>
              <SelectItem value="high">⭐⭐⭐⭐ Satisfechos (4-5)</SelectItem>
              <SelectItem value="with-feedback">💬 Con comentarios</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Survey list */}
        <div className="flex-1 min-h-0 overflow-y-auto -mx-6 px-6">
          {filteredSurveys.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Star className="h-12 w-12 mb-4 opacity-20" />
              <p className="font-medium">No se encontraron encuestas</p>
              <p className="text-sm">
                {surveys.length === 0
                  ? "No hay encuestas en el período seleccionado"
                  : "Intenta ajustar los filtros de búsqueda"}
              </p>
            </div>
          ) : (
            <div className="space-y-3 pb-4">
              {filteredSurveys.map((survey) => {
                const indicator = getRatingIndicator(survey.rating);
                return (
                  <div
                    key={survey.id}
                    className={`p-4 rounded-lg border transition-colors ${
                      survey.rating <= 2
                        ? "border-red-200 bg-red-50/50 dark:border-red-900/50 dark:bg-red-950/20"
                        : survey.rating === 3
                          ? "border-yellow-200 bg-yellow-50/50 dark:border-yellow-900/50 dark:bg-yellow-950/20"
                          : "border-border bg-card"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <div className={`h-2 w-2 rounded-full ${indicator.color}`} />
                          <span className="text-sm font-medium">
                            {format(new Date(survey.createdAt), "dd/MM/yyyy HH:mm", { locale: es })}
                          </span>
                          <Badge variant="secondary" className="text-xs">
                            {survey.ticketNumber}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1 truncate">
                          {survey.ticketTitle}
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          <span className="font-medium text-sm">{survey.clientName}</span>
                          <span className="text-xs text-muted-foreground">
                            {survey.clientEmail}
                          </span>
                        </div>
                        {survey.feedback && (
                          <div className="mt-3 p-3 bg-muted/50 rounded-md">
                            <p className="text-sm italic">"{survey.feedback}"</p>
                          </div>
                        )}
                      </div>
                      <div className="flex sm:flex-col items-center sm:items-end gap-2">
                        {renderStars(survey.rating)}
                        <span className="text-xs text-muted-foreground">{survey.rating}/5</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
