import React, { useState, useEffect, useRef, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  Camera,
  ChevronLeft,
  ClipboardCheck,
  ClipboardList,
  CloudUpload,
  FileText,
  Send,
  Trash2,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchActivityTemplates,
  fetchActivityTemplateItems,
  fetchActivityReportByUserAndDate,
  fetchReportItems,
  fetchReportPhotos,
  saveActivityReport,
  saveReportItems,
  addReportPhoto,
  deleteReportPhoto,
  getReportPhotoPublicUrl,
} from "@/services/activityReportService";
import type { DailyActivityReportPhoto, ActivityReportItemInput } from "@/types/activityReports";

interface ItemState {
  key: string;
  template_item_id: string | null;
  title: string;
  position: number;
  completed: boolean;
  comment: string;
}

const AUTOSAVE_INTERVAL_MS = 30000;

const DailyActivityReportEditor: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const dateParam = searchParams.get("fecha") || "";
  const todayStr = format(new Date(), "yyyy-MM-dd");
  const reportDate = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayStr;

  const [reportId, setReportId] = useState<string | null>(null);
  const [summary, setSummary] = useState("");
  const [templateId, setTemplateId] = useState<string>("none");
  const [items, setItems] = useState<ItemState[]>([]);
  const [existingStatus, setExistingStatus] = useState<"borrador" | "enviado" | null>(null);
  const [isDraftLoaded, setIsDraftLoaded] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [uploading, setUploading] = useState(false);

  const summaryRef = useRef("");
  const itemsRef = useRef<ItemState[]>([]);
  const templateIdRef = useRef<string>("none");
  const reportIdRef = useRef<string | null>(null);
  const loadedDateRef = useRef<string | null>(null);
  const savingRef = useRef(false);

  summaryRef.current = summary;
  itemsRef.current = items;
  templateIdRef.current = templateId;
  reportIdRef.current = reportId;

  const { data: existingReport, isLoading: reportLoading } = useQuery({
    queryKey: ["activity-report-for-date", user?.id, reportDate],
    queryFn: () => (user?.id ? fetchActivityReportByUserAndDate(user.id, reportDate) : null),
    enabled: !!user?.id,
  });

  const { data: templates = [], isLoading: templatesLoading } = useQuery({
    queryKey: ["activity-templates"],
    queryFn: fetchActivityTemplates,
  });

  const { data: templateItems = [], isLoading: templateItemsLoading } = useQuery({
    queryKey: ["activity-template-items", templateId],
    queryFn: () => (templateId !== "none" ? fetchActivityTemplateItems(templateId) : []),
    enabled: templateId !== "none",
  });

  // Cargar reporte existente + sus items/fotos
  useEffect(() => {
    if (!existingReport || loadedDateRef.current === reportDate) return;

    const load = async () => {
      try {
        setReportId(existingReport.id);
        reportIdRef.current = existingReport.id;
        setSummary(existingReport.summary || "");
        summaryRef.current = existingReport.summary || "";
        setExistingStatus(existingReport.status);
        setTemplateId(existingReport.template_id || "none");
        templateIdRef.current = existingReport.template_id || "none";

        if (existingReport.template_id) {
          const existingItems = await fetchReportItems(existingReport.id);
          const itemStates: ItemState[] = existingItems.map((item) => ({
            key: item.template_item_id || item.id,
            template_item_id: item.template_item_id,
            title: item.title,
            position: item.position,
            completed: item.completed,
            comment: item.comment || "",
          }));
          setItems(itemStates);
          itemsRef.current = itemStates;
        }
      } catch (err) {
        console.error("Error cargando reporte:", err);
      } finally {
        loadedDateRef.current = reportDate;
        setIsDraftLoaded(true);
      }
    };

    load();
  }, [existingReport, reportDate]);

  // Si no existe reporte, inicializar estados vacíos
  useEffect(() => {
    if (reportLoading || existingReport || loadedDateRef.current === reportDate) return;
    loadedDateRef.current = reportDate;
    setReportId(null);
    reportIdRef.current = null;
    setSummary("");
    summaryRef.current = "";
    setExistingStatus(null);
    setTemplateId("none");
    templateIdRef.current = "none";
    setItems([]);
    itemsRef.current = [];
    setIsDraftLoaded(true);
  }, [reportLoading, existingReport, reportDate]);

  // Al elegir plantilla, inicializar items si aún no hay ninguno
  useEffect(() => {
    if (templateId === "none") {
      if (templateIdRef.current === "none" && itemsRef.current.length > 0) {
        setItems([]);
        itemsRef.current = [];
      }
      return;
    }
    if (templateItemsLoading) return;
    if (loadedDateRef.current === reportDate && itemsRef.current.length > 0) return;

    const newItems: ItemState[] = templateItems.map((item) => ({
      key: item.id,
      template_item_id: item.id,
      title: item.title,
      position: item.position,
      completed: false,
      comment: "",
    }));
    setItems(newItems);
    itemsRef.current = newItems;
  }, [templateId, templateItems, templateItemsLoading]);

  const { data: photos = [], refetch: refetchPhotos } = useQuery({
    queryKey: ["activity-report-photos-editor", reportId],
    queryFn: () => (reportId ? fetchReportPhotos(reportId) : []),
    enabled: !!reportId,
  });

  // Guardar reporte (borrador) en BD
  const persistDraft = useCallback(async () => {
    if (!user?.id || !isDraftLoaded || savingRef.current) return;

    const currentItems = itemsRef.current;
    const reportItems: ActivityReportItemInput[] = currentItems.map((item) => ({
      template_item_id: item.template_item_id,
      title: item.title,
      position: item.position,
      completed: item.completed,
      comment: item.comment || null,
    }));

    try {
      const saved = await saveActivityReport({
        user_id: user.id,
        report_date: reportDate,
        status: existingStatus === "enviado" ? "enviado" : "borrador",
        summary: summaryRef.current,
        template_id: templateIdRef.current === "none" ? null : templateIdRef.current,
        items: reportItems,
      });

      if (!reportIdRef.current) {
        setReportId(saved.id);
        reportIdRef.current = saved.id;
      }

      await saveReportItems(saved.id, reportItems);

      setLastSavedAt(new Date());
    } catch (err) {
      console.error("Error guardando reporte:", err);
    }
  }, [user?.id, isDraftLoaded, reportDate, existingStatus]);

  // Auto-guardado periódico
  useEffect(() => {
    if (!isDraftLoaded) return;
    const interval = setInterval(() => persistDraft(), AUTOSAVE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [isDraftLoaded, persistDraft]);

  // Guardar al salir
  useEffect(() => {
    if (!isDraftLoaded) return;
    const onBeforeUnload = () => {
      persistDraft();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      persistDraft();
    };
  }, [isDraftLoaded, persistDraft]);

  // Enviar reporte (final)
  const submitMutation = useMutation({
    mutationFn: async () => {
      savingRef.current = true;
      const currentItems = itemsRef.current;
      const reportItems: ActivityReportItemInput[] = currentItems.map((item) => ({
        template_item_id: item.template_item_id,
        title: item.title,
        position: item.position,
        completed: item.completed,
        comment: item.comment || null,
      }));

      const saved = await saveActivityReport({
        user_id: user!.id,
        report_date: reportDate,
        status: "enviado",
        summary: summaryRef.current,
        template_id: templateIdRef.current === "none" ? null : templateIdRef.current,
        items: reportItems,
      });

      await saveReportItems(saved.id, reportItems);
    },
    onSuccess: () => {
      toast.success("Reporte enviado exitosamente");
      queryClient.invalidateQueries({ queryKey: ["activity-reports"] });
      navigate("/reportes");
    },
    onError: (error: Error) => {
      savingRef.current = false;
      toast.error("Error al enviar: " + error.message);
    },
  });

  const updateItem = (key: string, patch: Partial<ItemState>) => {
    setItems((prev) => {
      const next = prev.map((item) => (item.key === key ? { ...item, ...patch } : item));
      itemsRef.current = next;
      return next;
    });
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!reportIdRef.current) {
      toast.error("Guarda primero el reporte antes de adjuntar fotos");
      return;
    }

    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) {
          toast.error(`"${file.name}" no es una imagen`);
          continue;
        }
        await addReportPhoto(reportIdRef.current, file);
      }
      refetchPhotos();
      toast.success("Fotos subidas correctamente");
    } catch (err) {
      console.error("Error subiendo fotos:", err);
      toast.error("Error al subir fotos");
    } finally {
      setUploading(false);
    }
  };

  const handleDeletePhoto = async (photo: DailyActivityReportPhoto) => {
    try {
      await deleteReportPhoto(photo);
      refetchPhotos();
    } catch (err) {
      console.error("Error eliminando foto:", err);
      toast.error("Error al eliminar foto");
    }
  };

  const isLoading = reportLoading || templatesLoading || !isDraftLoaded;

  if (isLoading) {
    return (
      <div className="container mx-auto p-4 md:p-6 space-y-6">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10" />
          <div>
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-48 mt-1" />
          </div>
        </div>
        <Skeleton className="h-24" />
        <Skeleton className="h-4" />
        <div className="space-y-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      </div>
    );
  }

  const completedCount = items.filter((i) => i.completed).length;
  const isReadOnly = existingStatus === "enviado";

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6 animate-fade-in pb-24 md:pb-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate("/reportes")}
            className="shrink-0 mt-1"
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-start gap-3">
            <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <ClipboardList className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Reporte de Actividades</h1>
              <p className="text-muted-foreground">
                {format(new Date(`${reportDate}T12:00:00`), "EEEE, d 'de' MMMM yyyy", {
                  locale: es,
                })}
              </p>
              {existingStatus && (
                <Badge
                  variant="secondary"
                  className={`mt-1 ${
                    existingStatus === "enviado"
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  }`}
                >
                  {existingStatus === "enviado" ? "Enviado" : "Borrador"}
                </Badge>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    persistDraft();
                    toast.success("Avance guardado");
                  }}
                  className="gap-2"
                >
                  <CloudUpload className="h-4 w-4" />
                  <span className="hidden sm:inline">Guardar avance</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Guarda el reporte como borrador</TooltipContent>
            </Tooltip>
            <Button
              onClick={() => submitMutation.mutate()}
              disabled={submitMutation.isPending || isReadOnly}
              size="lg"
              className="gap-2"
            >
              {submitMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Enviando...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  {isReadOnly ? "Reporte Guardado" : "Guardar Reporte"}
                </>
              )}
            </Button>
          </div>
          {lastSavedAt && (
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <CloudUpload className="h-3 w-3" />
              Guardado a las {format(lastSavedAt, "HH:mm:ss")}
            </span>
          )}
        </div>
      </div>

      {/* Summary */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <FileText className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-base">Resumen de Actividades</CardTitle>
              <CardDescription>Describe las actividades realizadas durante el día</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Textarea
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Ej. Se brindó soporte a 5 tickets, se instaló un equipo nuevo en contabilidad..."
            rows={5}
            className="resize-none"
            disabled={isReadOnly}
          />
        </CardContent>
      </Card>

      {/* Checklist */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <ClipboardCheck className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-base">Checklist de Actividades</CardTitle>
              <CardDescription>
                Opcional: selecciona una plantilla y marca las actividades realizadas
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-sm">
            <Label className="text-xs text-muted-foreground mb-1.5 block">Plantilla</Label>
            <Select
              value={templateId}
              onValueChange={(value) => {
                if (value !== templateIdRef.current) {
                  setItems([]);
                  itemsRef.current = [];
                }
                setTemplateId(value);
              }}
              disabled={isReadOnly}
            >
              <SelectTrigger>
                <SelectValue placeholder="Sin plantilla" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin plantilla</SelectItem>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {templateId !== "none" && items.length === 0 && templateItemsLoading && (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          )}

          {items.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm text-muted-foreground">
                  {completedCount} de {items.length} completados
                </p>
              </div>
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.key}
                    className={`rounded-lg border p-4 transition-[background-color,border-color] ${
                      item.completed ? "bg-emerald-500/5 border-emerald-500/30" : "bg-background"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <Checkbox
                        id={`item-${item.key}`}
                        checked={item.completed}
                        onCheckedChange={(checked) =>
                          updateItem(item.key, { completed: !!checked })
                        }
                        disabled={isReadOnly}
                        className="mt-0.5"
                      />
                      <div className="flex-1 min-w-0">
                        <Label
                          htmlFor={`item-${item.key}`}
                          className={`font-medium cursor-pointer break-words ${item.completed ? "line-through text-muted-foreground" : ""}`}
                        >
                          {item.title}
                        </Label>
                        {item.completed && (
                          <div className="mt-2">
                            <Textarea
                              value={item.comment}
                              onChange={(e) => updateItem(item.key, { comment: e.target.value })}
                              placeholder="Comentario/evidencia de esta actividad (opcional)..."
                              rows={2}
                              className="resize-none text-sm"
                              disabled={isReadOnly}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {templateId === "none" && (
            <p className="text-sm text-muted-foreground italic">
              Sin checklist. Puedes agregar uno seleccionando una plantilla.
            </p>
          )}
        </CardContent>
      </Card>

      <Separator />

      {/* Photos */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Camera className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-base">Fotos de Evidencia</CardTitle>
                <CardDescription>Documenta tus actividades con fotografías</CardDescription>
              </div>
            </div>
            {!isReadOnly && (
              <Label
                htmlFor="report-photo-upload"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium cursor-pointer hover:bg-primary/90 disabled:opacity-50"
              >
                {uploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Subiendo...
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4" />
                    Agregar fotos
                  </>
                )}
                <input
                  id="report-photo-upload"
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  disabled={uploading || isReadOnly}
                  onChange={(e) => handleFileUpload(e.target.files)}
                />
              </Label>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {photos.length === 0 ? (
            <p className="text-sm text-muted-foreground italic">No hay fotos adjuntas.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  className="group relative aspect-square rounded-lg overflow-hidden border bg-muted"
                >
                  <a
                    href={getReportPhotoPublicUrl(photo.file_path)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <img
                      src={getReportPhotoPublicUrl(photo.file_path)}
                      alt={photo.file_name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  </a>
                  {!isReadOnly && (
                    <Button
                      variant="destructive"
                      size="icon"
                      className="absolute top-2 right-2 h-7 w-7 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                      onClick={() => handleDeletePhoto(photo)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sticky Send (mobile) */}
      <div className="fixed bottom-0 left-0 right-0 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-background/95 backdrop-blur border-t md:hidden z-50">
        <Button
          onClick={() => submitMutation.mutate()}
          disabled={submitMutation.isPending || isReadOnly}
          className="w-full gap-2"
          size="lg"
        >
          {submitMutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Enviando...
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              {isReadOnly ? "Reporte Guardado" : "Guardar Reporte"}
            </>
          )}
        </Button>
      </div>
    </div>
  );
};

export default DailyActivityReportEditor;
