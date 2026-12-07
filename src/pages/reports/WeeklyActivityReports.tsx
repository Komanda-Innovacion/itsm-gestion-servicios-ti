import React, { useState, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  CalendarDays,
  RefreshCw,
  Users,
  User,
  Download,
  FileText,
  Camera,
  ClipboardCheck,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useWeeklyReports } from "@/hooks/useWeeklyReports";
import { WeeklyReportStatsCards } from "@/components/reports/WeeklyReportStatsCards";
import { WeeklyReportDailyTable } from "@/components/reports/WeeklyReportDailyTable";
import { WeeklyReportChecklist } from "@/components/reports/WeeklyReportChecklist";
import { WeeklyReportSummaries } from "@/components/reports/WeeklyReportSummaries";
import { WeeklyReportPhotoGallery } from "@/components/reports/WeeklyReportPhotoGallery";
import { ExportDropdown } from "@/components/reports/ExportDropdown";
import { getWeekRange } from "@/services/activityReportService";
import { cn } from "@/lib/utils";

type WeeklyTab = "resumen" | "diario" | "checklist" | "resumenes" | "fotos";

const WeeklyActivityReports: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { isAdmin, isTechnician, user } = useAuth();

  const today = new Date();
  const { weekStart: defaultWeekStart } = getWeekRange(today);
  const [weekStart, setWeekStart] = useState(defaultWeekStart);
  const [selectedUserId, setSelectedUserId] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<WeeklyTab>("resumen");

  const canAccess = isAdmin || isTechnician;
  const effectiveUserId =
    selectedUserId !== "all" && isAdmin ? selectedUserId : isAdmin ? "all" : user?.id;

  const {
    dailyReports,
    weeklySummary,
    isLoading,
    error,
    refetch,
    exportReport,
    isExporting,
    navigateWeek,
    canViewAll,
  } = useWeeklyReports(weekStart, effectiveUserId);

  const handleWeekChange = useCallback(
    (direction: "prev" | "next") => {
      const newWeekStart = navigateWeek(direction);
      setWeekStart(newWeekStart);
      if (selectedUserId !== "all") {
        setSelectedUserId("all");
      }
    },
    [navigateWeek, selectedUserId],
  );

  const handleToday = useCallback(() => {
    const { weekStart: currentWeekStart } = getWeekRange(new Date());
    setWeekStart(currentWeekStart);
    if (selectedUserId !== "all") setSelectedUserId("all");
  }, [selectedUserId]);

  const handleExport = (format: "pdf" | "excel" | "html") => {
    if (!weeklySummary) {
      toast({ description: "No hay datos para exportar en esta semana.", variant: "destructive" });
      return;
    }
    exportReport(format);
  };

  const weekEnd = useMemo(() => {
    const d = new Date(weekStart + "T12:00:00");
    d.setDate(d.getDate() + 6);
    return d.toISOString().split("T")[0];
  }, [weekStart]);

  const weekLabel = `${format(new Date(weekStart + "T12:00:00"), "d 'de' MMMM", { locale: es })} - ${format(new Date(weekEnd + "T12:00:00"), "d 'de' MMMM yyyy", { locale: es })}`;

  const userOptions = useMemo(
    () =>
      Array.from(new Map(dailyReports.map((r) => [r.user_id, r.user_profile])).values()).filter(
        Boolean,
      ),
    [dailyReports],
  );

  const totalPhotos = useMemo(
    () => dailyReports.reduce((acc, r) => acc + (r.photos?.length ?? 0), 0),
    [dailyReports],
  );
  const activeDays = useMemo(
    () => new Set(dailyReports.map((r) => r.report_date)).size,
    [dailyReports],
  );

  if (!canAccess) {
    return (
      <div className="container mx-auto p-4 md:p-6">
        <Card>
          <CardContent className="py-12 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <CalendarDays className="h-6 w-6 text-muted-foreground" />
            </div>
            <p className="font-medium">Acceso restringido</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Solo los administradores y técnicos pueden acceder a los informes semanales.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="container mx-auto space-y-6 p-4 md:p-6">
        <div className="flex items-center gap-3">
          <Skeleton className="h-12 w-12 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
        </div>
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto p-4 md:p-6">
        <Card className="border-destructive">
          <CardContent className="py-12 text-center">
            <p className="font-medium text-destructive">Error al cargar el informe semanal</p>
            <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
            <Button onClick={() => refetch()} className="mt-4 gap-2">
              <RefreshCw className="h-4 w-4" />
              Reintentar
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto space-y-6 p-4 md:p-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/reportes")}
              className="shrink-0"
              aria-label="Volver a reportes"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 shrink-0">
              <Calendar className="h-6 w-6 text-primary" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight">Informe Semanal</h1>
                <Badge variant="secondary" className="bg-primary/10 text-primary">
                  {activeDays}/7 días
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Resumen consolidado de reportes diarios de actividad
              </p>
            </div>
          </div>

          {weeklySummary && (
            <ExportDropdown
              onExport={handleExport}
              isExporting={isExporting}
              disabled={!weeklySummary}
              weekLabel={weekLabel}
            />
          )}
        </div>

        {/* Week navigator bar */}
        <Card className="border-muted">
          <CardContent className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div className="flex items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => handleWeekChange("prev")}
                    aria-label="Semana anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Semana anterior</TooltipContent>
              </Tooltip>

              <div className="flex min-w-0 items-center gap-2.5 rounded-lg bg-muted px-3 py-2 sm:px-4">
                <Calendar className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="truncate text-sm font-medium tabular-nums">{weekLabel}</span>
              </div>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => handleWeekChange("next")}
                    aria-label="Semana siguiente"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Semana siguiente</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleToday}
                    className="gap-1.5 text-xs"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Hoy
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Volver a esta semana</TooltipContent>
              </Tooltip>
            </div>

            {canViewAll && (
              <div className="flex items-center gap-2">
                <Label className="hidden text-xs text-muted-foreground md:block">
                  Filtrar por técnico
                </Label>
                <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                  <SelectTrigger className="h-10 w-full sm:w-52">
                    <SelectValue placeholder="Todo el equipo" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-muted-foreground" />
                        <span>Todo el equipo</span>
                      </div>
                    </SelectItem>
                    {userOptions.map((profile) => (
                      <SelectItem key={profile?.id || ""} value={profile?.id || ""}>
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-muted-foreground" />
                          <span>{profile?.full_name || "Usuario"}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Hero stats */}
      {weeklySummary && <WeeklyReportStatsCards summary={weeklySummary} activeDays={activeDays} />}

      {/* Tabs — single controlled instance */}
      <Card>
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as WeeklyTab)}
          className="w-full"
        >
          <CardHeader className="pb-2">
            <div className="overflow-x-auto">
              <TabsList className="inline-flex h-auto w-full justify-start gap-1 bg-muted/60 p-1 sm:grid sm:grid-cols-5">
                <TabsTrigger
                  value="resumen"
                  className="gap-1.5 px-3 py-2 text-xs sm:text-sm data-[state=active]:bg-background data-[state=active]:shadow-sm"
                >
                  <FileText className="h-4 w-4" />
                  Resumen
                </TabsTrigger>
                <TabsTrigger
                  value="diario"
                  className="gap-1.5 px-3 py-2 text-xs sm:text-sm data-[state=active]:bg-background data-[state=active]:shadow-sm"
                >
                  <CalendarDays className="h-4 w-4" />
                  Diario
                  <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[11px] tabular-nums">
                    {dailyReports.length}
                  </Badge>
                </TabsTrigger>
                <TabsTrigger
                  value="checklist"
                  className="gap-1.5 px-3 py-2 text-xs sm:text-sm data-[state=active]:bg-background data-[state=active]:shadow-sm"
                >
                  <ClipboardCheck className="h-4 w-4" />
                  Checklist
                  {weeklySummary && (
                    <Badge
                      variant="secondary"
                      className={cn(
                        "ml-1 h-5 px-1.5 text-[11px] tabular-nums",
                        weeklySummary.completionRate === 100
                          ? "bg-emerald-500/15 text-emerald-700"
                          : "bg-amber-500/15 text-amber-700",
                      )}
                    >
                      {weeklySummary.completionRate}%
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="resumenes"
                  className="gap-1.5 px-3 py-2 text-xs sm:text-sm data-[state=active]:bg-background data-[state=active]:shadow-sm"
                >
                  <FileText className="h-4 w-4" />
                  Resúmenes
                  {weeklySummary && (
                    <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[11px] tabular-nums">
                      {weeklySummary.summaries.length}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="fotos"
                  className="gap-1.5 px-3 py-2 text-xs sm:text-sm data-[state=active]:bg-background data-[state=active]:shadow-sm"
                >
                  <Camera className="h-4 w-4" />
                  Fotos
                  <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[11px] tabular-nums">
                    {totalPhotos}
                  </Badge>
                </TabsTrigger>
              </TabsList>
            </div>
          </CardHeader>
          <CardContent>
            <TabsContent value="resumen" className="mt-2 space-y-6">
              {weeklySummary && (
                <div className="space-y-6">
                  <div className="grid gap-4 md:grid-cols-3">
                    <Card className="border-muted">
                      <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                            <Users className="h-5 w-5 text-primary" />
                          </div>
                          <div>
                            <p className="text-sm text-muted-foreground">Técnicos activos</p>
                            <p className="text-2xl font-bold tabular-nums">
                              {new Set(dailyReports.map((r) => r.user_id)).size}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 flex -space-x-2">
                          {Array.from(
                            new Map(dailyReports.map((r) => [r.user_id, r.user_profile])).values(),
                          )
                            .slice(0, 5)
                            .map((p, i) => (
                              <Avatar
                                key={p?.id ?? i}
                                className="h-7 w-7 border-2 border-background"
                              >
                                <AvatarFallback className="text-[11px] font-semibold">
                                  {p?.full_name?.[0] ?? "?"}
                                </AvatarFallback>
                              </Avatar>
                            ))}
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="border-muted">
                      <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10">
                            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                          </div>
                          <div className="flex-1">
                            <p className="text-sm text-muted-foreground">Avance checklist</p>
                            <p className="text-2xl font-bold tabular-nums text-emerald-600">
                              {weeklySummary.completionRate}%
                            </p>
                          </div>
                        </div>
                        <Progress value={weeklySummary.completionRate} className="mt-3 h-2" />
                        <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                          {weeklySummary.completedChecklistItems} de{" "}
                          {weeklySummary.totalChecklistItems} actividades
                        </p>
                      </CardContent>
                    </Card>
                    <Card className="border-muted">
                      <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/10">
                            <Calendar className="h-5 w-5 text-blue-600" />
                          </div>
                          <div className="flex-1">
                            <p className="text-sm text-muted-foreground">Cobertura semanal</p>
                            <p className="text-2xl font-bold tabular-nums">
                              {activeDays}{" "}
                              <span className="text-base font-medium text-muted-foreground">
                                / 7 días
                              </span>
                            </p>
                          </div>
                        </div>
                        <Progress value={(activeDays / 7) * 100} className="mt-3 h-2" />
                        <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                          {weeklySummary.sentReports} enviados · {weeklySummary.draftReports}{" "}
                          borradores
                        </p>
                      </CardContent>
                    </Card>
                  </div>

                  {weeklySummary.summaries.length > 0 && (
                    <div>
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="flex items-center gap-2 text-base font-semibold">
                          <FileText className="h-4 w-4 text-muted-foreground" />
                          Últimos resúmenes
                        </h3>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setActiveTab("resumenes")}
                          className="text-xs"
                        >
                          Ver todos
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <div className="space-y-2">
                        {weeklySummary.summaries
                          .slice(-3)
                          .reverse()
                          .map((s, index) => (
                            <Card
                              key={`${s.date}-${s.user}-${index}`}
                              className="border-muted bg-muted/20"
                            >
                              <CardContent className="p-3">
                                <div className="mb-1 flex flex-wrap items-center gap-2">
                                  <Avatar className="h-6 w-6">
                                    <AvatarFallback className="text-[11px] font-semibold">
                                      {s.user?.[0] || "?"}
                                    </AvatarFallback>
                                  </Avatar>
                                  <span className="text-sm font-medium">{s.user}</span>
                                  <Badge
                                    variant="secondary"
                                    className="bg-blue-500/10 text-xs text-blue-700"
                                  >
                                    {format(new Date(s.date + "T12:00:00"), "EEEE d 'de' MMMM", {
                                      locale: es,
                                    })}
                                  </Badge>
                                </div>
                                <p className="line-clamp-2 text-sm text-muted-foreground">
                                  {s.text}
                                </p>
                              </CardContent>
                            </Card>
                          ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </TabsContent>

            <TabsContent value="diario" className="mt-2">
              <WeeklyReportDailyTable dailyReports={dailyReports} />
            </TabsContent>

            <TabsContent value="checklist" className="mt-2">
              <WeeklyReportChecklist dailyReports={dailyReports} />
            </TabsContent>

            <TabsContent value="resumenes" className="mt-2">
              {weeklySummary && <WeeklyReportSummaries summary={weeklySummary} />}
            </TabsContent>

            <TabsContent value="fotos" className="mt-2">
              <WeeklyReportPhotoGallery dailyReports={dailyReports} />
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>

      <Card className="border-muted bg-muted/30">
        <CardContent className="flex flex-col gap-1 p-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>Semana calculada de lunes a domingo · Zona horaria CDMX</span>
          <span className="tabular-nums">
            {dailyReports.length} reportes · {totalPhotos} fotos ·{" "}
            {weeklySummary?.totalChecklistItems ?? 0} actividades
          </span>
        </CardContent>
      </Card>
    </div>
  );
};

export default WeeklyActivityReports;
