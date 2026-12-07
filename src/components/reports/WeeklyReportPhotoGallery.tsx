import React, { useState, useCallback, useEffect } from "react";
import { Camera, X, ChevronLeft, ChevronRight, Download, ImageOff } from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { createLocalDateFromString } from "@/utils/dateUtils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { getReportPhotoPublicUrl } from "@/services/activityReportService";
import type { DailyActivityReport } from "@/types/activityReports";

interface WeeklyReportPhotoGalleryProps {
  dailyReports: DailyActivityReport[];
}

export const WeeklyReportPhotoGallery: React.FC<WeeklyReportPhotoGalleryProps> = ({
  dailyReports,
}) => {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const allPhotos = dailyReports.flatMap((r) =>
    (r.photos || []).map((p) => ({
      ...p,
      user: r.user_profile?.full_name || "Usuario",
      date: r.report_date,
      reportId: r.id,
    })),
  );

  const closeLightbox = useCallback(() => setSelectedIndex(null), []);
  const navigateLightbox = useCallback(
    (direction: "prev" | "next") => {
      setSelectedIndex((prev) => {
        if (prev === null || allPhotos.length === 0) return prev;
        return direction === "prev"
          ? (prev - 1 + allPhotos.length) % allPhotos.length
          : (prev + 1) % allPhotos.length;
      });
    },
    [allPhotos.length],
  );

  useEffect(() => {
    if (selectedIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") navigateLightbox("prev");
      if (e.key === "ArrowRight") navigateLightbox("next");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selectedIndex, closeLightbox, navigateLightbox]);

  if (allPhotos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-12 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <ImageOff className="h-6 w-6 text-muted-foreground" />
        </div>
        <p className="font-medium">Sin fotos de evidencia</p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Las fotos que los técnicos adjunten a sus reportes diarios aparecerán en esta galería.
        </p>
      </div>
    );
  }

  const photo = selectedIndex !== null ? allPhotos[selectedIndex] : null;
  const photoUrl = photo ? getReportPhotoPublicUrl(photo.file_path) : "";

  return (
    <>
      <Card className="border-muted">
        <CardContent className="p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {allPhotos.map((p, index) => {
              const url = getReportPhotoPublicUrl(p.file_path);
              return (
                <button
                  key={p.id}
                  onClick={() => setSelectedIndex(index)}
                  className="group relative aspect-square overflow-hidden rounded-lg border bg-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`Ampliar ${p.file_name}`}
                >
                  <img
                    src={url}
                    alt={p.file_name}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    loading="lazy"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2.5 pt-6 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    <p className="truncate text-xs font-medium text-white">{p.file_name}</p>
                    <p className="truncate text-[11px] text-white/80">{p.user}</p>
                  </div>
                  <Badge
                    variant="secondary"
                    className="absolute left-2 top-2 h-5 bg-black/60 px-1.5 text-[10px] text-white tabular-nums"
                  >
                    {index + 1}/{allPhotos.length}
                  </Badge>
                </button>
              );
            })}
          </div>
          <p className="pt-3 text-center text-xs text-muted-foreground tabular-nums">
            {allPhotos.length} {allPhotos.length > 1 ? "fotos" : "foto"} de evidencia — clic para
            ampliar · ← → para navegar · Esc para cerrar
          </p>
        </CardContent>
      </Card>

      <Dialog
        open={selectedIndex !== null}
        onOpenChange={(o) => {
          if (!o) closeLightbox();
        }}
      >
        <DialogContent
          className="max-w-4xl gap-2 border-0 bg-black/95 p-0 text-white sm:rounded-xl"
          aria-describedby={undefined}
        >
          <DialogTitle className="sr-only">Visualizador de fotos de evidencia</DialogTitle>
          {photo && (
            <div className="relative flex min-h-[60vh] flex-col">
              <div className="flex items-center justify-between gap-2 p-3">
                <Badge variant="secondary" className="bg-white/10 text-xs text-white tabular-nums">
                  {(selectedIndex ?? 0) + 1} / {allPhotos.length}
                </Badge>
                <p className="truncate text-xs text-white/70">
                  {photo.user} ·{" "}
                  {format(createLocalDateFromString(photo.date), "d 'de' MMMM yyyy", {
                    locale: es,
                  })}
                </p>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={closeLightbox}
                  aria-label="Cerrar"
                  className="h-8 w-8 text-white hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>
              <div className="relative flex flex-1 items-center justify-center px-12 pb-2">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => navigateLightbox("prev")}
                  aria-label="Foto anterior"
                  className="absolute left-2 top-1/2 h-10 w-10 -translate-y-1/2 text-white hover:bg-white/10 hover:text-white"
                >
                  <ChevronLeft className="h-7 w-7" />
                </Button>
                <img
                  src={photoUrl}
                  alt={photo.file_name}
                  loading="lazy"
                  className="max-h-[64vh] w-auto max-w-full rounded-lg object-contain"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => navigateLightbox("next")}
                  aria-label="Foto siguiente"
                  className="absolute right-2 top-1/2 h-10 w-10 -translate-y-1/2 text-white hover:bg-white/10 hover:text-white"
                >
                  <ChevronRight className="h-7 w-7" />
                </Button>
              </div>
              <div className="flex flex-col items-center gap-2 p-4 pt-2 text-center">
                <p className="truncate text-sm font-medium">{photo.file_name}</p>
                <a
                  href={photoUrl}
                  download={photo.file_name}
                  className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs font-medium backdrop-blur transition-colors hover:bg-white/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  Descargar original
                </a>
                <p className="flex items-center gap-1.5 text-[11px] text-white/50">
                  <Camera className="h-3 w-3" /> Evidencia del reporte diario
                </p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
