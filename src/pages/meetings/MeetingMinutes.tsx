import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { prepareOptimistic, removeListItem, restoreQueries } from "@/lib/optimisticUpdate";

const MEETING_MINUTES_QUERY_KEY = ["meeting-minutes"];
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { meetingMinutesService } from "@/services/meetingMinutesService";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, Search, FileText, Calendar, Users, Trash2, Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import type { MeetingMinutesFilters } from "@/types/meetings";

const statusBadge: Record<
  string,
  { label: string; variant: "secondary" | "default" | "outline" | "destructive" }
> = {
  borrador: { label: "Borrador", variant: "secondary" },
  publicada: { label: "Publicada", variant: "default" },
  firmada: { label: "Firmada", variant: "outline" },
};

export default function MeetingMinutes() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("todas");
  const [seriesFilter, setSeriesFilter] = useState("all");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "meeting_minutes_page_size",
  });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    resetPage();
  }, [debouncedSearch, statusFilter, seriesFilter, resetPage]);

  const { data: series = [] } = useQuery({
    queryKey: ["meeting-series"],
    queryFn: () => meetingMinutesService.fetchSeries(),
  });

  const filters: MeetingMinutesFilters = {
    search: debouncedSearch || undefined,
    status: statusFilter === "todas" ? undefined : (statusFilter as any),
    series_id: seriesFilter === "all" ? undefined : seriesFilter,
  };

  const {
    data: meetingsPage,
    isLoading,
  } = useQuery({
    queryKey: ["meeting-minutes", debouncedSearch, statusFilter, seriesFilter, page, pageSize],
    queryFn: () => meetingMinutesService.fetchPage(filters, { page, pageSize }),
  });

  const meetings = meetingsPage?.data ?? [];
  const totalCount = meetingsPage?.totalCount ?? 0;
  const totalPages = meetingsPage?.totalPages ?? 0;

  const deleteMutation = useMutation({
    mutationFn: (id: string) => meetingMinutesService.delete(id),
    onMutate: async (id) => {
      const snapshot = await prepareOptimistic(queryClient, MEETING_MINUTES_QUERY_KEY);
      removeListItem<{ id: string }>(queryClient, MEETING_MINUTES_QUERY_KEY, id);
      return { snapshot };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: MEETING_MINUTES_QUERY_KEY });
      toast.success("Minuta eliminada");
      setDeleteId(null);
    },
    onError: (error: any, _id, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error(error.message || "Error al eliminar la minuta");
      setDeleteId(null);
    },
  });

  const canCreate = isAdmin;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Minutas / Actas de Reuniones</h1>
          <p className="text-muted-foreground">Registro y seguimiento de reuniones</p>
        </div>
        {canCreate && (
          <Button onClick={() => navigate("/gestion/minutas/nueva")}>
            <Plus className="h-4 w-4 mr-1" /> Nueva Minuta
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Filtros</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            <div className="flex-1 min-w-[200px]">
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por título..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8"
                />
              </div>
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todos los estados</SelectItem>
                <SelectItem value="borrador">Borrador</SelectItem>
                <SelectItem value="publicada">Publicada</SelectItem>
                <SelectItem value="firmada">Firmada</SelectItem>
              </SelectContent>
            </Select>
            <Select value={seriesFilter} onValueChange={setSeriesFilter}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Todas las series" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las series</SelectItem>
                {series.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : meetings.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
            <FileText className="h-12 w-12" />
            <p className="text-lg font-medium">No hay minutas registradas</p>
            <p className="text-sm">Crea la primera minuta para comenzar.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {meetings.map((meeting) => {
            const status = statusBadge[meeting.status] || statusBadge.borrador;
            return (
              <Card
                key={meeting.id}
                className="cursor-pointer hover:bg-accent/50 transition-colors"
                onClick={() => navigate(`/gestion/minutas/${meeting.id}`)}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium truncate">{meeting.title}</h3>
                      <div className="flex flex-wrap items-center gap-3 mt-2 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {format(new Date(meeting.date), "dd MMM yyyy", { locale: es })}
                        </span>
                        {meeting.attendees && (
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" />
                            {meeting.attendees.length} asistentes
                          </span>
                        )}
                        {meeting.series?.name && (
                          <Badge variant="outline" className="text-xs">
                            {meeting.series.name}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={status.variant}>{status.label}</Badge>
                      {isAdmin && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteId(meeting.id);
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {!isLoading && totalCount > 0 && (
        <Card>
          <CardContent className="p-4">
            <DataPagination
              currentPage={page}
              totalPages={totalPages}
              totalCount={totalCount}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="minutas"
            />
          </CardContent>
        </Card>
      )}

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar minuta?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. Se eliminará la minuta junto con todos sus datos
              asociados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (deleteId) deleteMutation.mutate(deleteId);
              }}
              disabled={deleteMutation.isPending}
              className="bg-destructive hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" /> Eliminando...
                </>
              ) : (
                "Eliminar"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
