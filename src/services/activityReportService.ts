import { supabase } from "@/integrations/supabase/client";
import type {
  ActivityReportTemplate,
  ActivityReportTemplateItem,
  DailyActivityReport,
  DailyActivityReportItem,
  DailyActivityReportPhoto,
  SaveActivityReportInput,
  WeeklyReportSummary,
  ExportFormat,
} from "@/types/activityReports";

const PHOTOS_BUCKET = "activity-report-photos";

// ===== Plantillas de checklist =====

export const fetchActivityTemplates = async (): Promise<ActivityReportTemplate[]> => {
  const { data, error } = await supabase
    .from("activity_report_templates" as any)
    .select("*")
    .eq("is_active", true)
    .order("name");

  if (error) throw error;
  return (data as any as ActivityReportTemplate[]) || [];
};

export const fetchActivityTemplateItems = async (
  templateId: string,
): Promise<ActivityReportTemplateItem[]> => {
  const { data, error } = await supabase
    .from("activity_report_template_items" as any)
    .select("*")
    .eq("template_id", templateId)
    .order("position");

  if (error) throw error;
  return (data as any as ActivityReportTemplateItem[]) || [];
};

// ===== Reportes diarios =====

export interface ActivityReportFilters {
  userId?: string;
  fromDate?: string;
  toDate?: string;
}

export const fetchActivityReports = async (
  filters: ActivityReportFilters = {},
): Promise<DailyActivityReport[]> => {
  let query = supabase.from("daily_activity_reports" as any).select(`
      *,
      user_profile:user_id(id, full_name),
      template:template_id(id, name)
    `);

  if (filters.userId) query = query.eq("user_id", filters.userId);
  if (filters.fromDate) query = query.gte("report_date", filters.fromDate);
  if (filters.toDate) query = query.lte("report_date", filters.toDate);

  query = query.order("report_date", { ascending: false });

  const { data, error } = await query;
  if (error) throw error;
  return (data as any as DailyActivityReport[]) || [];
};

export const fetchActivityReportById = async (
  reportId: string,
): Promise<DailyActivityReport | null> => {
  const { data, error } = await supabase
    .from("daily_activity_reports" as any)
    .select(`
      *,
      user_profile:user_id(id, full_name),
      template:template_id(id, name)
    `)
    .eq("id", reportId)
    .maybeSingle();

  if (error) throw error;
  return (data as any as DailyActivityReport) ?? null;
};

export const fetchActivityReportByUserAndDate = async (
  userId: string,
  reportDate: string,
): Promise<DailyActivityReport | null> => {
  const { data, error } = await supabase
    .from("daily_activity_reports" as any)
    .select(`
      *,
      user_profile:user_id(id, full_name),
      template:template_id(id, name)
    `)
    .eq("user_id", userId)
    .eq("report_date", reportDate)
    .maybeSingle();

  if (error) throw error;
  return (data as any as DailyActivityReport) ?? null;
};

export const saveActivityReport = async (
  input: SaveActivityReportInput,
): Promise<DailyActivityReport> => {
  const { data, error } = await supabase
    .from("daily_activity_reports" as any)
    .upsert(
      {
        user_id: input.user_id,
        report_date: input.report_date,
        status: input.status,
        summary: input.summary || null,
        template_id: input.template_id || null,
      },
      { onConflict: "user_id,report_date" },
    )
    .select()
    .single();

  if (error) throw error;
  return data as any as DailyActivityReport;
};

export const saveReportItems = async (
  reportId: string,
  items: SaveActivityReportInput["items"],
): Promise<void> => {
  const { error: deleteError } = await supabase
    .from("daily_activity_report_items" as any)
    .delete()
    .eq("report_id", reportId);

  if (deleteError) throw deleteError;

  if (items.length > 0) {
    const { error } = await supabase.from("daily_activity_report_items" as any).insert(
      items.map((item) => ({
        report_id: reportId,
        template_item_id: item.template_item_id,
        title: item.title,
        position: item.position,
        completed: item.completed,
        comment: item.comment || null,
      })),
    );
    if (error) throw error;
  }
};

export const fetchReportItems = async (reportId: string): Promise<DailyActivityReportItem[]> => {
  const { data, error } = await supabase
    .from("daily_activity_report_items" as any)
    .select("*")
    .eq("report_id", reportId)
    .order("position");

  if (error) throw error;
  return (data as any as DailyActivityReportItem[]) || [];
};

export const deleteActivityReport = async (reportId: string): Promise<void> => {
  const photos = await fetchReportPhotos(reportId);
  if (photos.length > 0) {
    await supabase.storage.from(PHOTOS_BUCKET).remove(photos.map((p) => p.file_path));
  }
  const { error } = await supabase
    .from("daily_activity_reports" as any)
    .delete()
    .eq("id", reportId);
  if (error) throw error;
};

// ===== Fotos =====

export const fetchReportPhotos = async (reportId: string): Promise<DailyActivityReportPhoto[]> => {
  const { data, error } = await supabase
    .from("daily_activity_report_photos" as any)
    .select("*")
    .eq("report_id", reportId)
    .order("uploaded_at", { ascending: false });

  if (error) throw error;
  return (data as any as DailyActivityReportPhoto[]) || [];
};

export const addReportPhoto = async (
  reportId: string,
  file: File,
): Promise<DailyActivityReportPhoto> => {
  const sanitizedName = file.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_");
  const fileName = `${Date.now()}-${sanitizedName}`;
  const filePath = `reports/${reportId}/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from(PHOTOS_BUCKET)
    .upload(filePath, file, { upsert: true });

  if (uploadError) throw uploadError;

  const { data, error } = await supabase
    .from("daily_activity_report_photos" as any)
    .insert({
      report_id: reportId,
      file_path: filePath,
      file_name: file.name,
      file_type: file.type,
      file_size: file.size,
    })
    .select()
    .single();

  if (error) {
    await supabase.storage.from(PHOTOS_BUCKET).remove([filePath]);
    throw error;
  }

  return data as any as DailyActivityReportPhoto;
};

export const deleteReportPhoto = async (photo: DailyActivityReportPhoto): Promise<void> => {
  await supabase.storage.from(PHOTOS_BUCKET).remove([photo.file_path]);
  const { error } = await supabase
    .from("daily_activity_report_photos" as any)
    .delete()
    .eq("id", photo.id);
  if (error) throw error;
};

export const getReportPhotoPublicUrl = (filePath: string): string => {
  const { data } = supabase.storage.from(PHOTOS_BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
};

export const getWeekRange = (date: Date): { weekStart: string; weekEnd: string } => {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);
  return {
    weekStart: monday.toISOString().split("T")[0],
    weekEnd: sunday.toISOString().split("T")[0],
  };
};

export const fetchWeeklyActivityReports = async (
  weekStart: string,
  userId?: string,
): Promise<DailyActivityReport[]> => {
  const weekEnd = (() => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + 6);
    return d.toISOString().split("T")[0];
  })();

  let query = supabase
    .from("daily_activity_reports" as any)
    .select(`
      *,
      user_profile:user_id(id, full_name),
      template:template_id(id, name)
    `)
    .gte("report_date", weekStart)
    .lte("report_date", weekEnd);

  if (userId) {
    query = query.eq("user_id", userId);
  }

  query = query.order("report_date", { ascending: true });

  const { data, error } = await query;
  if (error) throw error;

  const reports = (data as any as DailyActivityReport[]) || [];

  return reports.sort((a, b) => {
    const dateA = a.report_date;
    const dateB = b.report_date;
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    const nameA = a.user_profile?.full_name || "";
    const nameB = b.user_profile?.full_name || "";
    return nameA.localeCompare(nameB);
  });
};

export const aggregateWeeklyReport = (
  reports: DailyActivityReport[],
  weekStart: string,
  weekEnd: string,
  userId?: string,
): WeeklyReportSummary => {
  const userReports = userId ? reports.filter((r) => r.user_id === userId) : reports;
  const user = userReports[0]?.user_profile;

  const totalReports = userReports.length;
  const sentReports = userReports.filter((r) => r.status === "enviado").length;
  const draftReports = userReports.filter((r) => r.status === "borrador").length;

  let totalChecklistItems = 0;
  let completedChecklistItems = 0;
  const summaries: { date: string; user: string; text: string }[] = [];
  let totalPhotos = 0;

  userReports.forEach((report) => {
    const items = report.items || [];
    totalChecklistItems += items.length;
    completedChecklistItems += items.filter((i) => i.completed).length;
    if (report.summary) {
      summaries.push({
        date: report.report_date,
        user: report.user_profile?.full_name || "Usuario",
        text: report.summary,
      });
    }
    totalPhotos += (report.photos || []).length;
  });

  const completionRate =
    totalChecklistItems > 0 ? Math.round((completedChecklistItems / totalChecklistItems) * 100) : 0;

  return {
    weekStart,
    weekEnd,
    userId,
    userName: user?.full_name || "Equipo",
    totalReports,
    sentReports,
    draftReports,
    totalChecklistItems,
    completedChecklistItems,
    completionRate,
    summaries,
    totalPhotos,
    dailyReports: userReports,
  };
};

export const exportWeeklyReport = async (
  summary: WeeklyReportSummary,
  format: ExportFormat,
): Promise<Blob> => {
  switch (format) {
    case "pdf":
      return exportWeeklyReportPDF(summary);
    case "excel":
      return exportWeeklyReportExcel(summary);
    case "html":
      return exportWeeklyReportHTML(summary);
    default:
      throw new Error(`Formato no soportado: ${format}`);
  }
};

const BRAND: [number, number, number] = [37, 99, 235];
const INK: [number, number, number] = [17, 24, 39];
const MUTED: [number, number, number] = [107, 114, 128];
const SENT_RATE = (s: WeeklyReportSummary) =>
  s.totalReports > 0 ? Math.round((s.sentReports / s.totalReports) * 100) : 0;

const exportWeeklyReportPDF = async (summary: WeeklyReportSummary): Promise<Blob> => {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  let y = 0;

  const footer = () => {
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.setFont("helvetica", "normal");
      doc.text(
        `Tech Pulse · Informe semanal · Página ${i}/${pages} · Generado ${formatDateTimeES(new Date())}`,
        pageWidth / 2,
        pageHeight - 8,
        { align: "center" },
      );
    }
  };

  // Cover band
  doc.setFillColor(...BRAND);
  doc.rect(0, 0, pageWidth, 42, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(19);
  doc.setFont("helvetica", "bold");
  doc.text("Informe Semanal de Actividades", pageWidth / 2, 16, { align: "center" });
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.text(
    `${formatDateES(summary.weekStart)}  —  ${formatDateES(summary.weekEnd)}`,
    pageWidth / 2,
    24,
    { align: "center" },
  );
  doc.setFontSize(10);
  doc.text(
    `Equipo: ${summary.userName}   ·   Generado: ${formatDateTimeES(new Date())}`,
    pageWidth / 2,
    31,
    { align: "center" },
  );
  y = 50;

  const sectionTitle = (title: string) => {
    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    doc.setTextColor(...INK);
    doc.setFontSize(13);
    doc.setFont("helvetica", "bold");
    doc.text(title, margin, y);
    doc.setDrawColor(...BRAND);
    doc.setLineWidth(0.8);
    doc.line(margin, y + 2, margin + 52, y + 2);
    y += 9;
  };

  // KPI hero table (4 filas, sin duplicados)
  autoTable(doc, {
    startY: y,
    head: [["Indicador", "Valor", "Detalle"]],
    body: [
      [
        "Cobertura",
        `${new Set(summary.dailyReports.map((r) => r.report_date)).size}/7 días`,
        `${summary.totalReports} reportes · ${summary.sentReports} enviados · ${summary.draftReports} borradores`,
      ],
      [
        "Tasa de envío",
        `${SENT_RATE(summary)}%`,
        `${summary.sentReports} de ${summary.totalReports} reportes enviados`,
      ],
      [
        "Avance checklist",
        `${summary.completionRate}%`,
        `${summary.completedChecklistItems} de ${summary.totalChecklistItems} actividades`,
      ],
      [
        "Evidencia",
        `${summary.totalPhotos} fotos`,
        summary.totalPhotos === 0 ? "Sin evidencia fotográfica" : "Adjuntas en reportes diarios",
      ],
    ],
    theme: "grid",
    headStyles: { fillColor: BRAND, textColor: 255, fontSize: 10 },
    styles: { fontSize: 9.5, cellPadding: 3, textColor: INK },
    columnStyles: {
      0: { fontStyle: "bold", cellWidth: 38 },
      1: { cellWidth: 30, halign: "center" },
    },
    margin: { left: margin, right: margin },
  });

  y = (doc as any).lastAutoTable.finalY + 10;

  // Resúmenes diarios
  if (summary.summaries.length > 0) {
    sectionTitle(`Resúmenes del equipo (${summary.summaries.length})`);
    summary.summaries.forEach((s) => {
      if (y > 262) {
        doc.addPage();
        y = 20;
      }
      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...INK);
      doc.text(`${formatDateES(s.date)} — ${s.user}`, margin, y);
      y += 5;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(55, 65, 81);
      const lines = doc.splitTextToSize(s.text, pageWidth - margin * 2);
      doc.text(lines, margin, y);
      y += lines.length * 5 + 5;
    });
    y += 3;
  }

  // Checklist agregado por actividad
  const allItems = summary.dailyReports.flatMap((r) =>
    (r.items || []).map((i) => ({
      title: i.title,
      completed: i.completed,
      user: r.user_profile?.full_name || "Usuario",
      date: r.report_date,
      comment: i.comment,
    })),
  );

  if (allItems.length > 0) {
    if (y > 230) {
      doc.addPage();
      y = 20;
    }
    sectionTitle("Checklist consolidado");
    const grouped = allItems.reduce(
      (acc, item) => {
        if (!acc[item.title]) acc[item.title] = [];
        acc[item.title].push(item);
        return acc;
      },
      {} as Record<string, typeof allItems>,
    );

    Object.entries(grouped).forEach(([title, items]) => {
      if (y > 262) {
        doc.addPage();
        y = 20;
      }
      const completed = items.filter((i) => i.completed).length;
      const total = items.length;
      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...INK);
      doc.text(
        `${title}  (${completed}/${total} · ${Math.round((completed / total) * 100)}%)`,
        margin,
        y,
      );
      y += 5.5;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      items.forEach((item) => {
        if (y > 268) {
          doc.addPage();
          y = 20;
        }
        doc.setTextColor(...(item.completed ? [22, 163, 74] : [180, 83, 9]));
        doc.text(item.completed ? "✓" : "○", margin + 2, y);
        doc.setTextColor(55, 65, 81);
        doc.text(
          `${item.user} — ${formatDateES(item.date)}${item.completed ? "" : " (pendiente)"}`,
          margin + 8,
          y,
        );
        y += 4.5;
        if (item.comment) {
          const lines = doc.splitTextToSize(`“${item.comment}”`, pageWidth - margin * 2 - 12);
          doc.setTextColor(...MUTED);
          doc.text(lines, margin + 8, y);
          y += lines.length * 4 + 1;
        }
        y += 1.5;
      });
      y += 3;
    });
  }

  // Nota de cobertura cuando no hay datos
  if (summary.totalReports === 0) {
    sectionTitle("Sin actividad registrada");
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MUTED);
    doc.text("No se registraron reportes diarios en esta semana.", margin, y);
  }

  footer();
  return doc.output("blob");
};

const exportWeeklyReportExcel = async (summary: WeeklyReportSummary): Promise<Blob> => {
  const XLSX = await import("xlsx");

  const wb = XLSX.utils.book_new();
  const generatedAt = formatDateTimeES(new Date());
  const weekRange = `${formatDateES(summary.weekStart)} - ${formatDateES(summary.weekEnd)}`;

  const styleSheet = (ws: XLSX.WorkSheet, widths: number[], headerRows = 5) => {
    ws["!cols"] = widths.map((wch) => ({ wch }));
    ws["!autofilter"] = { ref: ws["!ref"] as string };
    ws["!freeze"] = {
      xSplit: 0,
      ySplit: headerRows,
      topLeftCell: `A${headerRows + 1}`,
      activePane: "bottomLeft",
      state: "frozen",
    };
    return ws;
  };

  // Hoja 1: Resumen
  const resumenData = [
    ["INFORME SEMANAL DE ACTIVIDADES — ITSM"],
    ["Semana", weekRange],
    ["Equipo", summary.userName],
    ["Generado", generatedAt],
    [],
    ["Indicador", "Valor", "Detalle"],
    [
      "Cobertura",
      `${new Set(summary.dailyReports.map((r) => r.report_date)).size}/7 días`,
      `${summary.totalReports} reportes · ${summary.sentReports} enviados · ${summary.draftReports} borradores`,
    ],
    [
      "Tasa de envío",
      `${SENT_RATE(summary)}%`,
      `${summary.sentReports} de ${summary.totalReports}`,
    ],
    [
      "Avance checklist",
      `${summary.completionRate}%`,
      `${summary.completedChecklistItems} de ${summary.totalChecklistItems}`,
    ],
    [
      "Fotos evidencia",
      summary.totalPhotos,
      summary.totalPhotos === 0 ? "Sin evidencia" : "Adjuntas en reportes",
    ],
  ];
  const wsResumen = styleSheet(XLSX.utils.aoa_to_sheet(resumenData), [22, 18, 60], 6);
  XLSX.utils.book_append_sheet(wb, wsResumen, "Resumen");

  // Hoja 2: Reportes Diarios
  const dailyData = [
    [`Reportes diarios — ${weekRange}`],
    [`Equipo: ${summary.userName} · Generado: ${generatedAt}`],
    [],
    ["Fecha", "Usuario", "Estado", "Resumen", "Avance", "Completados", "Total", "%", "Fotos"],
    ...summary.dailyReports.map((r) => {
      const total = (r.items || []).length;
      const done = (r.items || []).filter((i) => i.completed).length;
      return [
        formatDateES(r.report_date),
        r.user_profile?.full_name || "N/A",
        r.status === "enviado" ? "Enviado" : "Borrador",
        r.summary || "Sin resumen",
        total > 0 ? `${done}/${total}` : "Sin actividades",
        done,
        total,
        total > 0 ? Math.round((done / total) * 100) / 100 : null,
        (r.photos || []).length,
      ];
    }),
  ];
  const wsDiarios = styleSheet(
    XLSX.utils.aoa_to_sheet(dailyData),
    [28, 22, 12, 40, 14, 12, 10, 8, 8],
    4,
  );
  XLSX.utils.book_append_sheet(wb, wsDiarios, "Reportes Diarios");

  // Hoja 3: Checklist Consolidado
  const allItems = summary.dailyReports.flatMap((r) =>
    (r.items || []).map((i) => ({
      Ítem: i.title,
      Usuario: r.user_profile?.full_name || "Usuario",
      Fecha: formatDateES(r.report_date),
      Estado: i.completed ? "Completado" : "Pendiente",
      Comentario: i.comment || "",
    })),
  );
  if (allItems.length > 0) {
    const wsChecklist = XLSX.utils.json_to_sheet(allItems);
    XLSX.utils.book_append_sheet(wb, wsChecklist, "Checklist");
  }

  // Hoja 4: Resúmenes
  if (summary.summaries.length > 0) {
    const summariesData = summary.summaries.map((s) => ({
      Fecha: formatDateES(s.date),
      Usuario: s.user,
      Resumen: s.text,
    }));
    const wsSummaries = XLSX.utils.json_to_sheet(summariesData);
    XLSX.utils.book_append_sheet(wb, wsSummaries, "Resúmenes");
  }

  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  return new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
};

const exportWeeklyReportHTML = async (summary: WeeklyReportSummary): Promise<Blob> => {
  const activeDays = new Set(summary.dailyReports.map((r) => r.report_date)).size;
  const sentRate = SENT_RATE(summary);
  const html = `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Informe Semanal - ${escapeHtml(summary.userName)} - ${escapeHtml(summary.weekStart)}</title>
  <style>
    :root { --brand: #2563eb; --ink: #111827; --muted: #6b7280; --line: #e5e7eb; --bg: #f9fafb; --ok: #16a34a; --warn: #d97706; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 0; color: var(--ink); background: #fff; }
    .cover { background: linear-gradient(135deg, #1d4ed8, #2563eb); color: #fff; padding: 36px 24px; text-align: center; }
    .cover h1 { margin: 0 0 6px; font-size: 26px; }
    .cover .meta { opacity: .9; font-size: 13px; line-height: 1.7; }
    .container { max-width: 860px; margin: 0 auto; padding: 24px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin: 20px 0 8px; }
    .kpi { background: var(--bg); border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; }
    .kpi-value { font-size: 26px; font-weight: 800; color: var(--brand); font-variant-numeric: tabular-nums; }
    .kpi-label { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: .6px; margin-top: 2px; }
    .kpi-sub { font-size: 12px; color: var(--muted); margin-top: 4px; font-variant-numeric: tabular-nums; }
    .bar { height: 6px; border-radius: 9999px; background: #e5e7eb; margin-top: 8px; overflow: hidden; }
    .bar > div { height: 100%; background: var(--brand); border-radius: 9999px; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0 8px; font-size: 13px; }
    th, td { border: 1px solid var(--line); padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: #f3f4f6; font-weight: 600; color: #374151; }
    tr:nth-child(even) td { background: #fafafa; }
    .badge { display: inline-block; padding: 2px 10px; border-radius: 9999px; font-size: 11px; font-weight: 700; }
    .badge-sent { background: #d1fae5; color: #065f46; }
    .badge-draft { background: #fef3c7; color: #92400e; }
    .section-title { font-size: 17px; font-weight: 700; margin: 28px 0 6px; padding-bottom: 8px; border-bottom: 3px solid var(--brand); }
    .section-sub { font-size: 12px; color: var(--muted); margin-bottom: 12px; }
    .summary-item { margin-bottom: 12px; padding: 14px; background: var(--bg); border: 1px solid var(--line); border-radius: 10px; }
    .summary-header { display: flex; gap: 10px; flex-wrap: wrap; font-size: 13px; margin-bottom: 8px; align-items: baseline; }
    .summary-date { font-weight: 700; color: #374151; text-transform: capitalize; }
    .summary-user { color: var(--muted); }
    .summary-text { white-space: pre-wrap; font-size: 13px; line-height: 1.65; }
    .checklist-group { margin-bottom: 14px; border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; }
    .checklist-title { font-weight: 700; margin-bottom: 8px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .checklist-rate { font-weight: 400; color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
    .checklist-item { display: flex; align-items: flex-start; gap: 8px; margin: 5px 0; font-size: 13px; }
    .checklist-status { flex-shrink: 0; font-weight: 700; }
    .checklist-status.completed { color: var(--ok); }
    .checklist-status.pending { color: var(--warn); }
    .checklist-meta { color: var(--muted); font-size: 12px; }
    .checklist-comment { margin: 4px 0 4px 24px; padding-left: 10px; border-left: 2px solid var(--line); font-style: italic; color: #4b5563; font-size: 12px; }
    .footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid var(--line); font-size: 11px; color: var(--muted); text-align: center; }
    @media print {
      .cover { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .container { max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="cover">
    <h1>Informe Semanal de Actividades</h1>
    <div class="meta">
      ${escapeHtml(formatDateES(summary.weekStart))} — ${escapeHtml(formatDateES(summary.weekEnd))}<br>
      Equipo: ${escapeHtml(summary.userName)} · Generado: ${escapeHtml(formatDateTimeES(new Date()))}
    </div>
  </div>
  <div class="container">
    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-value">${activeDays}/7</div><div class="kpi-label">Cobertura</div><div class="kpi-sub">${summary.totalReports} reportes · ${summary.sentReports} enviados</div><div class="bar"><div style="width:${Math.round((activeDays / 7) * 100)}%"></div></div></div>
      <div class="kpi"><div class="kpi-value">${sentRate}%</div><div class="kpi-label">Tasa de envío</div><div class="kpi-sub">${summary.sentReports} de ${summary.totalReports} · ${summary.draftReports} borradores</div><div class="bar"><div style="width:${sentRate}%"></div></div></div>
      <div class="kpi"><div class="kpi-value">${summary.completionRate}%</div><div class="kpi-label">Avance checklist</div><div class="kpi-sub">${summary.completedChecklistItems} de ${summary.totalChecklistItems} actividades</div><div class="bar"><div style="width:${summary.completionRate}%"></div></div></div>
      <div class="kpi"><div class="kpi-value">${summary.totalPhotos}</div><div class="kpi-label">Fotos evidencia</div><div class="kpi-sub">${summary.totalPhotos === 0 ? "Sin evidencia fotográfica" : "Adjuntas en reportes diarios"}</div></div>
    </div>

    <h2 class="section-title">Reportes diarios (${summary.dailyReports.length})</h2>
    <p class="section-sub">Detalle día por día con estado, avance de checklist y evidencia.</p>
    <table>
      <thead><tr><th>Fecha</th><th>Técnico</th><th>Estado</th><th>Resumen</th><th>Avance</th><th>Fotos</th></tr></thead>
      <tbody>
        ${summary.dailyReports
          .map((r) => {
            const total = (r.items || []).length;
            const done = (r.items || []).filter((i) => i.completed).length;
            return `
          <tr>
            <td>${escapeHtml(formatDateES(r.report_date))}</td>
            <td>${escapeHtml(r.user_profile?.full_name || "N/A")}</td>
            <td><span class="badge ${r.status === "enviado" ? "badge-sent" : "badge-draft"}">${r.status === "enviado" ? "Enviado" : "Borrador"}</span></td>
            <td>${escapeHtml(r.summary || "Sin resumen")}</td>
            <td>${total > 0 ? `${done}/${total} · ${Math.round((done / total) * 100)}%` : "Sin actividades"}</td>
            <td>${(r.photos || []).length}</td>
          </tr>`;
          })
          .join("")}
      </tbody>
    </table>

    ${
      summary.summaries.length > 0
        ? `
    <h2 class="section-title">Resúmenes del equipo (${summary.summaries.length})</h2>
    <p class="section-sub">Texto libre escrito por cada técnico en su reporte diario.</p>
    ${summary.summaries
      .map(
        (s) => `
      <div class="summary-item">
        <div class="summary-header">
          <span class="summary-date">${escapeHtml(formatDateES(s.date))}</span>
          <span class="summary-user">${escapeHtml(s.user)}</span>
        </div>
        <div class="summary-text">${escapeHtml(s.text)}</div>
      </div>
    `,
      )
      .join("")}
    `
        : ""
    }

    <h2 class="section-title">Checklist consolidado</h2>
    <p class="section-sub">Actividades agrupadas por nombre con responsable, fecha y comentarios.</p>
    ${(() => {
      const allItems = summary.dailyReports.flatMap((r) =>
        (r.items || []).map((i) => ({
          title: i.title,
          completed: i.completed,
          user: r.user_profile?.full_name || "Usuario",
          date: r.report_date,
          comment: i.comment,
        })),
      );
      if (allItems.length === 0)
        return '<p class="section-sub">Sin actividades registradas esta semana.</p>';
      const grouped = allItems.reduce(
        (acc, item) => {
          if (!acc[item.title]) acc[item.title] = [];
          acc[item.title].push(item);
          return acc;
        },
        {} as Record<string, typeof allItems>,
      );
      return Object.entries(grouped)
        .map(([title, items]) => {
          const done = items.filter((i) => i.completed).length;
          const rate = Math.round((done / items.length) * 100);
          return `
        <div class="checklist-group">
          <div class="checklist-title">${escapeHtml(title)} <span class="checklist-rate">${done}/${items.length} · ${rate}%</span></div>
          ${items
            .map(
              (item) => `
            <div class="checklist-item">
              <span class="checklist-status ${item.completed ? "completed" : "pending"}">${item.completed ? "✓" : "○"}</span>
              <span>${escapeHtml(item.user)} <span class="checklist-meta">· ${escapeHtml(formatDateES(item.date))}${item.completed ? "" : " · pendiente"}</span></span>
            </div>
            ${item.comment ? `<div class="checklist-comment">“${escapeHtml(item.comment)}”</div>` : ""}
          `,
            )
            .join("")}
        </div>`;
        })
        .join("");
    })()}
    <div class="footer">Tech Pulse · Informe generado el ${escapeHtml(formatDateTimeES(new Date()))} · Semana ${escapeHtml(summary.weekStart)} al ${escapeHtml(summary.weekEnd)}</div>
  </div>
</body>
</html>
  `.trim();

  return new Blob([html], { type: "text/html" });
};

const formatDateES = (dateStr: string): string => {
  const d = new Date(`${dateStr}T12:00:00`);
  return d.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const formatDateTimeES = (date: Date): string => {
  return date.toLocaleString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const escapeHtml = (text: string): string => {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};
