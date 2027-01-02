import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  calcularActividadClientes,
  calcularIncidenciasRecurrentes,
  calcularPrimeraRespuesta,
  calcularVencidosYAntiguedad,
  evaluarSlaPeriodo,
  fmtHoras,
  type TicketLike,
} from "../_shared/report-metrics.ts";
import {
  fetchAssetLabels,
  fetchClientLookup,
  fetchFirstResponseByTicket,
  fetchSlaContext,
} from "../_shared/report-data.ts";
import {
  THEME,
  esc,
  fmtMoney,
  formatDayMonthShort,
  formatMonthYear,
  toISODate,
  plural,
  pct,
  panel,
  barRow,
  sentenceCaseTicketTitle,
  attentionBox,
  ctaButton,
  reportHeader,
  emailDocument,
} from "../_shared/report-email.ts";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Recorre los resultados del query por páginas de 1000 y regresa TODAS las filas
// del rango. Necesario porque PostgREST recorta a db.max_rows (1000 filas): los
// recuentos y sumatorios del reporte deben cubrir el mes completo.
type PagedQueryBuilder<T> = {
  range: (from: number, to: number) => PromiseLike<{ data: Array<T> | null }>;
};

async function fetchAll<T>(query: PagedQueryBuilder<T>): Promise<Array<T>> {
  const PAGE = 1000;
  const rows: Array<T> = [];
  for (let from = 0; ; from += PAGE) {
    const { data } = await query.range(from, from + PAGE - 1);
    if (!data) break;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows;
}

interface MonthlyReportRequest {
  trigger?: "cron" | "manual";
  preview?: boolean;
  force?: boolean;
  /** Primer día del mes a reportar (YYYY-MM-DD). Por defecto: mes calendario anterior en America/Mexico_City. */
  monthStart?: string;
}

interface MonthRange {
  monthStart: string; // YYYY-MM-01
  monthEnd: string; // último día del mes
}

const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];
const monthShort = (monthStartISO: string) => {
  const [, m] = monthStartISO.split("-").map(Number);
  return MESES_CORTOS[m - 1];
};

/** Mes calendario ANTERIOR según fecha actual en America/Mexico_City. */
function previousMonthRangeCDMX(now = new Date()): MonthRange {
  const cdmxToday = new Date(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Mexico_City",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now) + "T12:00:00Z",
  );
  let y = cdmxToday.getUTCFullYear();
  let m = cdmxToday.getUTCMonth(); // 0-based
  m -= 1;
  if (m < 0) {
    m = 11;
    y -= 1;
  }
  const monthStart = `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)); // día 0 del mes siguiente
  return { monthStart, monthEnd: toISODate(lastDay) };
}

function rangeFromMonthStart(monthStartISO: string): MonthRange {
  const [y, m] = monthStartISO.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)); // día 0 del mes siguiente (m es 1-based aquí)
  return { monthStart: `${monthStartISO.slice(0, 7)}-01`, monthEnd: toISODate(lastDay) };
}

/** Primer día de hace N meses (a partir de un YYYY-MM-01). */
function shiftMonths(monthStartISO: string, n: number): string {
  const [y, m] = monthStartISO.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return toISODate(d);
}

async function requireAdmin(
  req: Request,
  supabaseAdmin: ReturnType<typeof createClient>,
): Promise<string | null> {
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseAnon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("ANON_KEY") ?? "";
  if (!supabaseAnon) return null;
  const userClient = createClient(supabaseUrl, supabaseAnon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: userData } = await userClient.auth.getUser();
  const userId = userData?.user?.id;
  if (!userId) return null;
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();
  const role = (profile as { role?: string } | null)?.role;
  if (role !== "admin" && role !== "owner") return null;
  return userId;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    let body: MonthlyReportRequest = {};
    try {
      body = (await req.json()) as MonthlyReportRequest;
    } catch {
      body = { trigger: "cron" };
    }
    const isManual = body.trigger === "manual";

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    if (isManual) {
      const adminId = await requireAdmin(req, supabase);
      if (!adminId) {
        return new Response(
          JSON.stringify({ success: false, error: "No autorizado: se requiere rol admin u owner." }),
          {
            status: 403,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          },
        );
      }
    }

    const range: MonthRange = body.monthStart
      ? rangeFromMonthStart(body.monthStart)
      : previousMonthRangeCDMX();
    const startISO = `${range.monthStart}T00:00:00`;
    const endExclusiveISO = (() => {
      const d = new Date(range.monthEnd + "T12:00:00Z");
      d.setUTCDate(d.getUTCDate() + 1);
      return `${toISODate(d)}T00:00:00`;
    })();

    // Config: si está deshabilitado, el cron no envía (manual con force sí).
    const { data: settings } = await supabase
      .from("monthly_report_settings")
      .select("enabled, sections")
      .eq("id", 1)
      .single();
    const sections = (settings as { sections?: Record<string, boolean> } | null)?.sections ?? {};
    const enabled = (settings as { enabled?: boolean } | null)?.enabled !== false;
    if (!enabled && !body.preview && !(isManual && body.force)) {
      return new Response(
        JSON.stringify({
          success: true,
          sent: 0,
          skipped: true,
          message: "Reporte mensual deshabilitado en configuración.",
        }),
        { headers: { "Content-Type": "application/json", ...corsHeaders } },
      );
    }

    // ---------- Métricas del mes ----------
    const created: Array<Record<string, string | null>> = await fetchAll(
      supabase
        .from("tickets")
        .select("id,ticket_number,title,status,priority,category_id,assigned_to,created_at,closed_at,client_id,branch_id,contact_id,asset_id,sla_due_at,policy_tier_snapshot,merged_into,sender_name,sender_email")
        .gte("created_at", startISO)
        .lt("created_at", endExclusiveISO),
    );

    const closedTickets = await fetchAll(
      supabase
        .from("tickets")
        .select("id,created_at,closed_at,assigned_to")
        .gte("closed_at", startISO)
        .lt("closed_at", endExclusiveISO),
    );

    const openTickets = await fetchAll<TicketLike>(
      supabase
        .from("tickets")
        .select("id,ticket_number,title,status,priority,category_id,assigned_to,created_at,closed_at,client_id,branch_id,contact_id,asset_id,sla_due_at,policy_tier_snapshot,sender_name,sender_email")
        .neq("status", "cerrado"),
    );
    // Backlog al INICIO del mes: creados antes del mes y aún abiertos entonces
    const { count: backlogStart } = await supabase
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .lt("created_at", startISO)
      .or(`closed_at.is.null,closed_at.gte.${startISO}`);

    const { data: categories } = await supabase.from("ticket_categories").select("id,name");
    const catName = new Map(
      (categories ?? []).map((c: { id: string; name: string }) => [c.id, c.name]),
    );

    const byCategory = new Map<string, number>();
    const byPriority = new Map<string, number>();
    for (const t of created) {
      byCategory.set(
        String(t.category_id ?? "sin_categoria"),
        (byCategory.get(String(t.category_id ?? "sin_categoria")) ?? 0) + 1,
      );
      byPriority.set(
        String(t.priority ?? "sin_prioridad"),
        (byPriority.get(String(t.priority ?? "sin_prioridad")) ?? 0) + 1,
      );
    }
    const topCategories = [...byCategory.entries()]
      .map(([id, count]) => ({ name: catName.get(id) ?? "Sin categoría", count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    let mttrHours: number | null = null;
    const resolved = (
      (closedTickets ?? []) as Array<{ created_at: string | null; closed_at: string | null }>
    ).filter((t) => t.created_at && t.closed_at);
    if (resolved.length > 0) {
      const totalMs = resolved.reduce(
        (acc, t) =>
          acc +
          (new Date(t.closed_at as string).getTime() - new Date(t.created_at as string).getTime()),
        0,
      );
      mttrHours = Math.round((totalMs / resolved.length / 3_600_000) * 10) / 10;
    }

    const ratings = (
      (await fetchAll(
        supabase
          .from("ticket_satisfaction_surveys")
          .select("rating")
          .gte("created_at", startISO)
          .lt("created_at", endExclusiveISO),
      )) as Array<{ rating: number }>
    ).map((s) => s.rating);
    const avgRating =
      ratings.length > 0
        ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
        : null;

    const maintRecords = (await fetchAll(
      supabase
        .from("maintenance_records")
        .select("id,duration_minutes")
        .gte("performed_date", range.monthStart)
        .lte("performed_date", range.monthEnd),
    )) as Array<{ duration_minutes: number | null }>;
    const maintCount = (maintRecords ?? []).length;
    const durations = ((maintRecords ?? []) as Array<{ duration_minutes: number | null }>)
      .map((r) => r.duration_minutes)
      .filter((d): d is number => typeof d === "number");
    const avgMaintDuration =
      durations.length > 0
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : null;

    const schedules = (await fetchAll(
      supabase
        .from("maintenance_schedules")
        .select("id,status")
        .gte("scheduled_date", range.monthStart)
        .lte("scheduled_date", range.monthEnd),
    )) as Array<{ status: string }>;
    const schedTotal = (schedules ?? []).length;
    const schedDone = ((schedules ?? []) as Array<{ status: string }>).filter(
      (s) => s.status === "completado",
    ).length;
    const { count: schedOverdue } = await supabase
      .from("maintenance_schedules")
      .select("id", { count: "exact", head: true })
      .lt("scheduled_date", range.monthStart)
      .in("status", ["pendiente", "en_progreso"]);

    const toners = (await fetchAll(
      supabase
        .from("toner_tracking")
        .select("id,toner_cost")
        .gte("created_at", startISO)
        .lt("created_at", endExclusiveISO),
    )) as Array<{ toner_cost: number | null }>;
    const tonerCount = (toners ?? []).length;
    const tonerCost = ((toners ?? []) as Array<{ toner_cost: number | null }>).reduce(
      (a, t) => a + (t.toner_cost ?? 0),
      0,
    );

    const purch = (await fetchAll(
      supabase
        .from("purchases")
        .select("id,total_sin_iva")
        .gte("date", range.monthStart)
        .lte("date", range.monthEnd),
    )) as Array<{ total_sin_iva: number | null }>;
    const purchCount = (purch ?? []).length;
    const purchTotal = ((purch ?? []) as Array<{ total_sin_iva: number | null }>).reduce(
      (a, p) => a + (p.total_sin_iva ?? 0),
      0,
    );

    const { count: assetsNew } = await supabase
      .from("assets")
      .select("id", { count: "exact", head: true })
      .gte("created_at", startISO)
      .lt("created_at", endExclusiveISO);

    // ---------- Mes anterior (deltas MoM) + tendencia 6 meses ----------
    const prevStart = shiftMonths(range.monthStart, -1);
    const prevEnd = range.monthStart; // día antes del inicio = último día del mes previo
    const prevStartISO = `${prevStart}T00:00:00`;
    const prevEndISO = startISO;

    const [
      prevCreatedRes,
      prevResolvedRes,
      prevMaintRes,
      prevTonerRows,
      prevPurchRows,
    ] = await Promise.all([
      supabase
        .from("tickets")
        .select("id", { count: "exact", head: true })
        .gte("created_at", prevStartISO)
        .lt("created_at", prevEndISO),
      supabase
        .from("tickets")
        .select("id", { count: "exact", head: true })
        .gte("closed_at", prevStartISO)
        .lt("closed_at", prevEndISO),
      supabase
        .from("maintenance_records")
        .select("id", { count: "exact", head: true })
        .gte("performed_date", prevStart)
        .lt("performed_date", prevEnd),
      fetchAll(
        supabase
          .from("toner_tracking")
          .select("toner_cost")
          .gte("created_at", prevStartISO)
          .lt("created_at", prevEndISO),
      ),
      fetchAll(
        supabase
          .from("purchases")
          .select("total_sin_iva")
          .gte("date", prevStart)
          .lt("date", prevEnd),
      ),
    ]);

    const prevCreated = prevCreatedRes.count ?? 0;
    const prevResolved = prevResolvedRes.count ?? 0;
    const prevMaint = prevMaintRes.count ?? 0;
    const prevTonerCost = prevTonerRows.reduce(
      (a, t) => a + (t as { toner_cost: number | null }).toner_cost,
      0,
    );
    const prevPurchTotal = prevPurchRows.reduce(
      (a, p) => a + (p as { total_sin_iva: number | null }).total_sin_iva,
      0,
    );

    // Bucketing de la tendencia: conteos por mes con head count (sin límite de filas).
    // Nota: NO usar select(...) + limit(), porque PostgREST trunca en db.max_rows (1000)
    // y varios meses salían con números incorrectos.
    const trendRows: Array<{ ym: string; created: number; resolved: number }> = await Promise.all(
      Array.from({ length: 6 }, (_, idx) => {
        const i = 5 - idx; // 5 = mes más antiguo, 0 = mes reportado
        const ms = shiftMonths(range.monthStart, -i);
        const me = shiftMonths(ms, 1);
        return Promise.all([
          supabase
            .from("tickets")
            .select("id", { count: "exact", head: true })
            .gte("created_at", `${ms}T00:00:00`)
            .lt("created_at", `${me}T00:00:00`),
          supabase
            .from("tickets")
            .select("id", { count: "exact", head: true })
            .gte("closed_at", `${ms}T00:00:00`)
            .lt("closed_at", `${me}T00:00:00`),
        ]).then(([c, r]) => ({
          ym: ms.slice(0, 7),
          created: c.count ?? 0,
          resolved: r.count ?? 0,
        }));
      }),
    );
    const trendMax = Math.max(1, ...trendRows.map((r) => r.created));

    // ---------- Datos semanales de apoyo (se conservan en el snapshot; no se renderizan en el correo) ----------
    const monthBase = new Date(range.monthStart + "T12:00:00Z").getTime();
    const dayOfMonth = (iso: string) =>
      Math.round((new Date(iso.slice(0, 10) + "T12:00:00Z").getTime() - monthBase) / 86_400_000);
    const daysInMonth = dayOfMonth(range.monthEnd) + 1; // e.g. 31 para octubre

    // Semanas (lunes-domingo) que se solapan con el mes
    const firstDayDow = new Date(range.monthStart + "T12:00:00Z").getUTCDay(); // 0=domingo
    const firstMondayOffset = firstDayDow === 0 ? -6 : 1 - firstDayDow; // día del mes (0-based) del primer lunes
    const weeks: Array<{ mondayOffset: number; created: number; resolved: number; label: string }> =
      [];
    for (let off = firstMondayOffset; off < daysInMonth; off += 7) {
      const mondayISO = toISODate(new Date(monthBase + off * 86_400_000));
      weeks.push({
        mondayOffset: off,
        created: 0,
        resolved: 0,
        label: formatDayMonthShort(mondayISO),
      });
    }
    for (const t of created) {
      if (!t.created_at) continue;
      const d = dayOfMonth(t.created_at as string);
      const wi = Math.floor((d - firstMondayOffset) / 7);
      if (weeks[wi]) weeks[wi].created += 1;
    }
    for (const t of resolved) {
      if (!t.closed_at) continue;
      const d = dayOfMonth((t.closed_at as string).slice(0, 10));
      const wi = Math.floor((d - firstMondayOffset) / 7);
      if (weeks[wi]) weeks[wi].resolved += 1;
    }

    // Matriz de actividad: semanas × 7 días (solo días dentro del mes)
    const grid: number[][] = weeks.map(() => Array(7).fill(0));
    for (const t of created) {
      if (!t.created_at) continue;
      const d = dayOfMonth(t.created_at as string);
      if (d < 0 || d >= daysInMonth) continue;
      const wi = Math.floor((d - firstMondayOffset) / 7);
      const di = d - firstMondayOffset - wi * 7; // 0=lunes
      if (wi >= 0 && wi < grid.length && di >= 0 && di < 7) grid[wi][di] += 1;
    }
    const gridMax = Math.max(1, ...grid.flat());
    const gridWeekLabels = weeks.map((w) => w.label);

    const ticketRows = created as unknown as TicketLike[];
    const [firstResponseByTicket, slaContext, clientLookup] = await Promise.all([
      fetchFirstResponseByTicket(supabase, ticketRows.map((t) => t.id)),
      fetchSlaContext(supabase),
      fetchClientLookup(supabase, [...ticketRows, ...openTickets]),
    ]);
    const assetLabels = await fetchAssetLabels(supabase, ticketRows);
    const firstResponse = calcularPrimeraRespuesta(ticketRows, firstResponseByTicket);
    const sla = evaluarSlaPeriodo(
      ticketRows,
      firstResponseByTicket,
      slaContext.planes,
      slaContext.polizas,
    );
    const { overdue, aging } = calcularVencidosYAntiguedad(openTickets);
    const recurring = calcularIncidenciasRecurrentes(ticketRows, assetLabels);
    const clients = calcularActividadClientes(ticketRows, clientLookup);

    const stats = {
      monthStart: range.monthStart,
      monthEnd: range.monthEnd,
      monthLabel: formatMonthYear(range.monthStart),
      ticketsCreated: created.length,
      ticketsResolved: (closedTickets ?? []).length,
      backlog: openTickets.length,
      backlogStart: backlogStart ?? 0,
      firstResponseHours: firstResponse.averageHours,
      firstResponseCount: firstResponse.count,
      sla,
      overdue,
      aging,
      recurring,
      clients,
      mttrHours,
      avgRating,
      surveyCount: ratings.length,
      topCategories,
      byPriority: Object.fromEntries(byPriority),
      weeklyBreakdown: weeks.map((w) => ({
        label: w.label,
        created: w.created,
        resolved: w.resolved,
      })),
      trend: trendRows,
      maintenance: {
        executed: maintCount,
        avgDurationMin: avgMaintDuration,
        scheduled: schedTotal,
        completed: schedDone,
        overdue: schedOverdue ?? 0,
      },
      toner: { changes: tonerCount, cost: Math.round(tonerCost * 100) / 100 },
      purchases: { count: purchCount, total: Math.round(purchTotal * 100) / 100 },
      assetsNew: assetsNew ?? 0,
      prev: {
        monthStart: prevStart,
        ticketsCreated: prevCreated,
        ticketsResolved: prevResolved,
        maintenance: prevMaint,
        tonerChanges: prevTonerRows.length,
        tonerCost: Math.round(prevTonerCost * 100) / 100,
        purchCount: prevPurchRows.length,
        purchTotal: Math.round(prevPurchTotal * 100) / 100,
      },
      activityGrid: grid,
      activityGridMax: gridMax,
      activityGridWeeks: gridWeekLabels,
    };

    const siteUrl = Deno.env.get("PUBLIC_SITE_URL") || "https://ejemplo.com";

    // ---------- Contenido ----------
    const verdict = sections.tickets === false ? "Reporte mensual de operación ITSM." : (() => {
      const c = stats.ticketsCreated;
      const r = stats.ticketsResolved;
      if (c === 0 && r === 0) return "Mes sin movimiento en helpdesk. El backlog se mantiene.";
      if (c === 0)
        return `Sin tickets nuevos; se resolvieron ${plural(r, "ticket", "tickets")} en el mes.`;
      const estado = r >= c ? "el mes cierra al corriente" : "el mes cierra con arrastre";
      return `Se ${c === 1 ? "creó" : "crearon"} ${plural(c, "ticket", "tickets")} y se ${r === 1 ? "resolvió" : "resolvieron"} ${plural(r, "ticket", "tickets")} — ${estado} con un backlog de ${stats.backlog}.`;
    })();

    const resolvedRate = pct(stats.ticketsResolved, stats.ticketsCreated);
    const backlogDelta = stats.backlog - stats.backlogStart;
    const mttrLabel = mttrHours === null ? "—" : `${mttrHours} h`;

    const preheader = [
      ...(sections.tickets !== false
        ? [`${stats.ticketsCreated} creados · ${stats.ticketsResolved} resueltos (${resolvedRate}%)`]
        : []),
      ...(sections.backlog !== false ? [`backlog ${stats.backlog}`] : []),
      ...(sections.overdue !== false && stats.overdue.count > 0
        ? [`${stats.overdue.count} vencidos por SLA`]
        : []),
    ].join(" · ") || "Reporte mensual ITSM";

    const schedRate = pct(stats.maintenance.completed, stats.maintenance.scheduled);
    const fmtRate = (rate: number | null) => (rate === null ? "—" : `${rate}%`);
    const slaRespRate = fmtRate(stats.sla.response.rate);
    const slaResRate = fmtRate(stats.sla.resolution.rate);
    const firstResponseLabel = fmtHoras(stats.firstResponseHours);
    const priorityOrder: Array<[string, string, string]> = [
      ["critica", "Crítica", THEME.RED],
      ["alta", "Alta", "#f97316"],
      ["media", "Media", THEME.AMBER],
      ["baja", "Baja", THEME.GREEN],
    ];
    const priorityLabel = (key: string) => priorityOrder.find(([k]) => k === key)?.[1] ?? key;
    const priorityColor = (key: string) => priorityOrder.find(([k]) => k === key)?.[2] ?? THEME.SECOND;

    const varianceHtml = (d: number, goodWhenUp: boolean, label = "vs mes pasado") => {
      if (d === 0) return `<span style="color:${THEME.FAINT};">Sin cambios ${label}</span>`;
      const good = d > 0 === goodWhenUp;
      return `<span style="color:${good ? THEME.GREEN : THEME.RED};font-weight:700;">${d > 0 ? "▲" : "▼"} ${Math.abs(d)}</span> <span style="color:${THEME.SECOND};">${label}</span>`;
    };

    // ---------- Bloque 1: Resumen ejecutivo + Requiere atención ----------
    const summaryBlock = sections.executive_summary !== false
      ? `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;">
    <tr><td bgcolor="${THEME.CARD}" style="background-color:${THEME.CARD};border:1px solid ${THEME.CARDBORDER};border-radius:12px;padding:20px 22px;">
      <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${THEME.INDIGO_SOFT};">Resumen ejecutivo</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;"><tr>
        <td width="34%" valign="top">
          <div style="font-size:44px;font-weight:700;line-height:1.05;color:${THEME.WHITE};">${resolvedRate}%</div>
          <div style="font-size:12px;color:${THEME.SECOND};margin-top:4px;">Tasa de resolución</div>
        </td>
        <td valign="middle" style="padding-left:18px;font-size:13px;line-height:1.6;color:${THEME.TEXT};">
          ${stats.ticketsResolved} de ${stats.ticketsCreated} tickets creados se resolvieron en ${esc(stats.monthLabel)}.
          ${avgRating !== null ? `<div style="font-size:12px;color:${THEME.SECOND};margin-top:6px;">Satisfacción: ${avgRating}/5 · ${stats.surveyCount} encuesta${stats.surveyCount === 1 ? "" : "s"}</div>` : ""}
        </td>
      </tr></table>
    </td></tr>
  </table>` : "";

    const attention: string[] = [];
    if (sections.overdue !== false && stats.overdue.count > 0)
      attention.push(
        `<b>${stats.overdue.count} ticket${stats.overdue.count === 1 ? "" : "s"} vencido${stats.overdue.count === 1 ? "" : "s"} por SLA</b> requieren atención.`,
      );
    if (sections.maintenance !== false && stats.maintenance.overdue > 0)
      attention.push(
        `<b>${stats.maintenance.overdue} mantenimiento${stats.maintenance.overdue === 1 ? "" : "s"} vencido${stats.maintenance.overdue === 1 ? "" : "s"}</b> requieren reprogramación.`,
      );
    if (sections.backlog !== false && backlogDelta > 0)
      attention.push(
        `El backlog creció <b>${backlogDelta}</b> caso${backlogDelta === 1 ? "" : "s"} durante el mes (${stats.backlogStart} → ${stats.backlog}).`,
      );
    if (sections.tickets !== false && stats.ticketsResolved > 0 && stats.surveyCount === 0)
      attention.push("Encuestas de satisfacción pendientes: no se registraron respuestas este mes.");

    // ---------- Bloque 2: Pulso operativo (grid 2x2) ----------
    const pulseCell = (label: string, value: string, meta: string) => `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${THEME.CARD_ALT}" style="background-color:${THEME.CARD_ALT};border:1px solid ${THEME.CARDBORDER};border-radius:10px;">
          <tr><td style="padding:12px 14px;">
            <div style="font-size:10px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:${THEME.FAINT};">${esc(label)}</div>
            <div style="font-size:18px;font-weight:700;line-height:1.25;color:${THEME.WHITE};margin-top:4px;">${value}</div>
            <div style="font-size:11px;line-height:1.45;color:${THEME.SECOND};margin-top:4px;">${meta}</div>
          </td></tr>
        </table>`;

    const pulseCells: string[] = [];
    if (sections.tickets !== false) {
      pulseCells.push(
        pulseCell(
          "Creados vs Resueltos",
          `${stats.ticketsCreated} / ${stats.ticketsResolved}`,
          `${varianceHtml(stats.ticketsCreated - stats.prev.ticketsCreated, false)} · ${stats.ticketsResolved} cerrados`,
        ),
      );
    }
    if (sections.backlog !== false) {
      pulseCells.push(
        pulseCell(
          "Backlog actual",
          String(stats.backlog),
          `${varianceHtml(backlogDelta, false, "vs inicio")} · inicio ${stats.backlogStart}`,
        ),
      );
    }
    if (sections.sla !== false) {
      pulseCells.push(
        pulseCell(
          "Cumplimiento SLA",
          `${slaRespRate} resp · ${slaResRate} res`,
          `Respuesta ${stats.sla.response.cumplidos}/${stats.sla.response.medibles} · resolución ${stats.sla.resolution.cumplidos}/${stats.sla.resolution.medibles}`,
        ),
      );
    }
    if (sections.response_times !== false) {
      pulseCells.push(
        pulseCell(
          "Tiempos promedio",
          `MTTA ${firstResponseLabel} · MTTR ${mttrLabel}`,
          `${stats.firstResponseCount} ticket${stats.firstResponseCount === 1 ? "" : "s"} con primera respuesta`,
        ),
      );
    }

    const pulseRows: string[] = [];
    for (let i = 0; i < pulseCells.length; i += 2) {
      pulseRows.push(`
      <tr>
        <td width="50%" valign="top" style="padding:0 6px 12px 0;">${pulseCells[i]}</td>
        <td width="50%" valign="top" style="padding:0 0 12px 6px;">${pulseCells[i + 1] ?? "&nbsp;"}</td>
      </tr>`);
    }
    const pulseBlock = pulseCells.length
      ? `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;">
    <tr><td bgcolor="${THEME.CARD}" style="background-color:${THEME.CARD};border:1px solid ${THEME.CARDBORDER};border-radius:12px;padding:18px 20px 8px 20px;">
      <div style="font-size:15px;font-weight:700;color:${THEME.WHITE};"><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background-color:${THEME.INDIGO};margin-right:9px;"></span>Pulso operativo</div>
      <div style="font-size:12px;color:${THEME.FAINT};margin:3px 0 12px 18px;">Indicadores clave del mes</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${pulseRows.join("")}</table>
    </td></tr>
  </table>` : "";

    // ---------- Bloque 3: Demanda por categoría y Top 5 clientes ----------
    const catMax = Math.max(1, ...topCategories.map((c) => c.count));
    const catShown = topCategories.reduce((acc, c) => acc + c.count, 0);
    const catBars = topCategories.length
      ? topCategories
          .map((c) => barRow(c.name, c.count, catMax, THEME.INDIGO))
          .join("")
      : `<p style="font-size:13px;color:${THEME.FAINT};margin:0;">Sin tickets este mes.</p>`;
    const categoryPanel = sections.priority_distribution !== false
      ? panel(
          "Demanda por categoría",
          String(catShown),
          catShown === stats.ticketsCreated
            ? `${stats.ticketsCreated} tickets creados · por categoría`
            : `${catShown} de ${stats.ticketsCreated} tickets creados · principales categorías`,
          catBars,
        )
      : "";

    const clientMax = Math.max(1, ...stats.clients.top.map((c) => c.count));
    const clientShown = stats.clients.top.reduce((acc, c) => acc + c.count, 0);
    const clientBars = stats.clients.top.length
      ? stats.clients.top
          .map((c) => barRow(c.name, c.count, clientMax, THEME.INDIGO))
          .join("")
      : `<p style="font-size:13px;color:${THEME.FAINT};margin:0;">Sin actividad de clientes este mes.</p>`;
    const clientsPanel = sections.client_activity !== false
      ? panel(
          "Top 5 clientes",
          String(clientShown),
          `${stats.clients.totalClients} cliente${stats.clients.totalClients === 1 ? "" : "s"} con actividad · tickets de los ${stats.clients.top.length} principales`,
          clientBars,
        )
      : "";

    // ---------- Bloque 4: Tickets vencidos por SLA + Mantenimiento/Inventario ----------
    const overdueRows = stats.overdue.oldest.slice(0, 5).map((t, idx, arr) => {
      const last = idx === arr.length - 1;
      const border = last ? "" : `border-bottom:1px solid ${THEME.CARDBORDER};`;
      return `
      <tr>
        <td style="padding:9px 0;font-size:13px;line-height:1.4;color:${THEME.TEXT};${border}">
          <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background-color:${priorityColor(t.priority)};margin-right:8px;"></span>
          <span style="color:${THEME.WHITE};font-weight:700;">${esc(t.ticketNumber)}</span>
          <span style="color:${THEME.SECOND};"> · ${esc(sentenceCaseTicketTitle(t.title))}</span>
          <div style="font-size:11px;color:${THEME.FAINT};margin:2px 0 0 16px;">Prioridad ${esc(priorityLabel(t.priority))}</div>
        </td>
        <td align="right" valign="top" style="padding:9px 0 9px 10px;font-size:13px;font-weight:700;color:${THEME.RED};white-space:nowrap;${border}">${t.daysOverdue} d</td>
      </tr>`;
    }).join("");
    const overdueInner = stats.overdue.oldest.length
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${overdueRows}</table>`
      : `<p style="font-size:13px;color:${THEME.FAINT};margin:0;">Sin tickets vencidos por SLA.</p>`;
    const overduePanel = sections.overdue !== false
      ? panel(
          "Tickets vencidos por SLA",
          String(stats.overdue.count),
          stats.overdue.count > 0 ? "Top 5 más urgentes" : "Sin tickets vencidos",
          overdueInner,
        )
      : "";

    const opsCellHtml = (title: string, big: string, meta: string) => `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${THEME.CARD_ALT}" style="background-color:${THEME.CARD_ALT};border:1px solid ${THEME.CARDBORDER};border-radius:10px;">
          <tr><td style="padding:12px 14px;">
            <div style="font-size:10px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:${THEME.FAINT};">${esc(title)}</div>
            <div style="font-size:17px;font-weight:700;color:${THEME.WHITE};margin-top:3px;">${big}</div>
            <div style="font-size:11px;line-height:1.45;color:${THEME.SECOND};margin-top:3px;">${meta}</div>
          </td></tr>
        </table>`;

    const opsCells: Array<{ title: string; big: string; meta: string }> = [];
    if (sections.maintenance !== false) {
      opsCells.push({
        title: "Mantenimiento",
        big: `${maintCount} ejecutados`,
        meta: `${schedRate}% de programados (${stats.maintenance.completed}/${stats.maintenance.scheduled}) · ${stats.maintenance.overdue} vencidos${avgMaintDuration !== null ? ` · ${avgMaintDuration} min prom.` : ""}`,
      });
    }
    if (sections.toner !== false || sections.purchases !== false) {
      const investTotal =
        (sections.purchases !== false ? stats.purchases.total : 0) +
        (sections.toner !== false ? stats.toner.cost : 0);
      const investParts = [
        ...(sections.toner !== false
          ? [`${stats.toner.changes} cambio${stats.toner.changes === 1 ? "" : "s"} de tóner (${fmtMoney(stats.toner.cost)})`]
          : []),
        ...(sections.purchases !== false
          ? [`${stats.purchases.count} compra${stats.purchases.count === 1 ? "" : "s"} (${fmtMoney(stats.purchases.total)})`]
          : []),
        ...(sections.purchases !== false
          ? [`${stats.assetsNew} alta${stats.assetsNew === 1 ? "" : "s"} de inventario`]
          : []),
      ];
      opsCells.push({
        title: "Inversión / Tóner",
        big: fmtMoney(investTotal),
        meta: investParts.join(" · "),
      });
    }
    const opsBlock = opsCells.length
      ? `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;">
    <tr>
      ${opsCells
        .map(
          (cell, idx) =>
            `<td width="${opsCells.length === 1 ? "100%" : "50%"}" valign="top" style="padding:${opsCells.length === 1 ? "0" : idx === 0 ? "0 6px 0 0" : "0 0 0 6px"};">${opsCellHtml(cell.title, cell.big, cell.meta)}</td>`,
        )
        .join("")}
    </tr>
  </table>` : "";

    // ---------- Bloque 5: Tendencia últimos 6 meses ----------
    const trendCurrent = trendRows[trendRows.length - 1] ?? {
      ym: range.monthStart.slice(0, 7),
      created: 0,
      resolved: 0,
    };
    const trendInner = `
    <div style="font-size:11px;color:${THEME.FAINT};margin:0 0 2px 0;">Tickets creados y resueltos por mes</div>
    ${trendRows
      .map((r, i) => {
        const isCurrent = i === trendRows.length - 1;
        const color = isCurrent ? THEME.INDIGO : THEME.PAST;
        const label = `${monthShort(r.ym + "-01")} ${r.ym.slice(0, 4)}`;
        return barRow(label, r.created, trendMax, color, `${r.created} · ${r.resolved}`);
      })
      .join("")}
    <p style="font-size:11px;color:${THEME.FAINT};margin:6px 0 0 0;">Barra = tickets creados · a la derecha: creados · resueltos. El mes en índigo es el reportado.</p>`;
    const trendPanel = sections.kpis !== false
      ? panel(
          "Tendencia · últimos 6 meses",
          `${trendCurrent.created} · ${trendCurrent.resolved}`,
          "Creados y resueltos por mes",
          trendInner,
        )
      : "";

    const bodyInner = `
${reportHeader("KOMANDA · ITSM", `Reporte mensual · ${stats.monthLabel}`, verdict)}
<tr><td>
  ${summaryBlock}
  ${attentionBox(attention)}
  ${pulseBlock}
  ${categoryPanel}
  ${clientsPanel}
  ${overduePanel}
  ${opsBlock}
  ${trendPanel}
  ${ctaButton(`${siteUrl}/estadisticas`, "Ver estadísticas", THEME.INDIGO)}
  <p style="font-size:11px;line-height:1.6;color:${THEME.FAINT};margin:14px 6px 0 6px;">Correo automático enviado el día 1 de cada mes a las 07:00 (CDMX). Destinatarios: administradores + lista configurada en Configuración → Resumen ITSM email.</p>
</td></tr>`;

    const html = emailDocument(preheader, bodyInner);

    const stripHtml = (s: string) => s.replace(/<[^>]+>/g, "");
    const text = [
      `KOMANDA · ITSM`,
      `REPORTE MENSUAL · ${stats.monthLabel}`,
      verdict,
      ``,
      ...(sections.executive_summary !== false
        ? [`RESUMEN EJECUTIVO: tasa de resolución ${resolvedRate}% · ${stats.ticketsResolved} de ${stats.ticketsCreated} tickets creados resueltos`]
        : []),
      ...(attention.length
        ? [`REQUIERE ATENCIÓN:`, ...attention.map((a) => `  - ${stripHtml(a)}`)]
        : []),
      ``,
      `PULSO OPERATIVO:`,
      ...(sections.tickets !== false
        ? [`  - Creados vs resueltos: ${stats.ticketsCreated} / ${stats.ticketsResolved} (mes pasado: ${stats.prev.ticketsCreated})`]
        : []),
      ...(sections.backlog !== false
        ? [`  - Backlog actual: ${stats.backlog} (inicio ${stats.backlogStart}, variación ${backlogDelta > 0 ? "+" : ""}${backlogDelta})`]
        : []),
      ...(sections.sla !== false
        ? [`  - Cumplimiento SLA: respuesta ${slaRespRate} · resolución ${slaResRate}`]
        : []),
      ...(sections.response_times !== false
        ? [`  - Tiempos promedio: MTTA ${firstResponseLabel} · MTTR ${mttrLabel}`]
        : []),
      ...(sections.priority_distribution !== false
        ? [``, `DEMANDA POR CATEGORÍA:`, ...topCategories.map((c) => `  - ${c.name}: ${c.count}`)]
        : []),
      ...(sections.client_activity !== false
        ? [``, `TOP 5 CLIENTES:`, ...stats.clients.top.map((c) => `  - ${c.name}: ${c.count}`)]
        : []),
      ...(sections.overdue !== false
        ? [
            ``,
            `TICKETS VENCIDOS POR SLA: ${stats.overdue.count}`,
            ...stats.overdue.oldest.map(
              (t) => `  - ${t.ticketNumber} · ${sentenceCaseTicketTitle(t.title)} · ${t.daysOverdue} d vencido`,
            ),
          ]
        : []),
      ...(sections.maintenance !== false || sections.toner !== false || sections.purchases !== false
        ? [
            ``,
            `MANTENIMIENTO E INVERSIÓN:`,
            ...(sections.maintenance !== false
              ? [`  - Mantenimiento: ${maintCount} ejecutados · ${schedRate}% programados · ${stats.maintenance.overdue} vencidos`]
              : []),
            ...(sections.toner !== false
              ? [`  - Tóner: ${stats.toner.changes} cambios · ${fmtMoney(stats.toner.cost)}`]
              : []),
            ...(sections.purchases !== false
              ? [`  - Compras: ${stats.purchases.count} · ${fmtMoney(stats.purchases.total)} · ${stats.assetsNew} altas de inventario`]
              : []),
          ]
        : []),
      ...(sections.kpis !== false
        ? [
            ``,
            `TENDENCIA ÚLTIMOS 6 MESES:`,
            ...trendRows.map(
              (r) => `  - ${monthShort(r.ym + "-01")} ${r.ym.slice(0, 4)}: ${r.created} · ${r.resolved}`,
            ),
            `  El mes en índigo es el reportado.`,
          ]
        : []),
      ``,
      `Ver estadísticas: ${siteUrl}/estadisticas`,
    ].join("\n");

    if (body.preview) {
      return new Response(JSON.stringify({ success: true, preview: true, stats, html }), {
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    // ---------- Destinatarios: admins automáticos + extras (misma lista que el semanal) ----------
    // admin y owner (paridad de acceso) reciben el reporte automático.
    const { data: admins } = await supabase
      .from("profiles")
      .select("username,full_name,role,is_active")
      .in("role", ["admin", "owner"]);
    const { data: extras } = await supabase
      .from("weekly_summary_recipients")
      .select("email,nombre,activo")
      .eq("activo", true)
      .eq("receives_monthly", true);
    const emails = new Map<string, string>();
    for (const a of (admins ?? []) as Array<{
      username: string | null;
      full_name: string | null;
      is_active: boolean | null;
    }>) {
      if (a.is_active === false) continue;
      const email = (a.username ?? "").trim().toLowerCase();
      if (email.includes("@")) emails.set(email, a.full_name ?? "");
    }
    for (const e of (extras ?? []) as Array<{ email: string; nombre: string | null }>) {
      const email = (e.email ?? "").trim().toLowerCase();
      if (email.includes("@") && !emails.has(email)) emails.set(email, e.nombre ?? "");
    }
    const recipients = [...emails.keys()];

    if (recipients.length === 0) {
      await supabase.from("monthly_report_logs").insert({
        month_start: range.monthStart,
        month_end: range.monthEnd,
        recipients: [],
        status: "skipped",
        sent_count: 0,
        failed_count: 0,
        error: "Sin destinatarios (no hay admins activos ni extras configurados)",
        stats_snapshot: stats,
      });
      return new Response(
        JSON.stringify({ success: true, sent: 0, message: "Sin destinatarios." }),
        {
          headers: { "Content-Type": "application/json", ...corsHeaders },
        },
      );
    }

    const fromAddress = `Gestión TI ITSM <${Deno.env.get("FROM_EMAIL") || "soporte@ejemplo.com"}>`;
    const subject = `Reporte mensual ITSM · ${stats.monthLabel}`;
    let sent = 0;
    let failed = 0;
    for (const email of recipients) {
      try {
        const { error } = await resend.emails.send({
          from: fromAddress,
          to: [email],
          subject,
          html,
          text,
        });
        if (error) throw new Error(typeof error === "string" ? error : JSON.stringify(error));
        sent++;
      } catch (e) {
        console.error(`Error enviando reporte mensual a ${email}:`, e);
        failed++;
      }
      await new Promise((r) => setTimeout(r, 350));
    }

    await supabase.from("monthly_report_logs").insert({
      month_start: range.monthStart,
      month_end: range.monthEnd,
      recipients,
      status: failed === 0 ? "sent" : sent === 0 ? "failed" : "partial",
      sent_count: sent,
      failed_count: failed,
      stats_snapshot: stats,
    });

    return new Response(
      JSON.stringify({
        success: failed === 0,
        sent,
        failed,
        monthStart: range.monthStart,
        monthEnd: range.monthEnd,
      }),
      { headers: { "Content-Type": "application/json", ...corsHeaders } },
    );
  } catch (error) {
    console.error("Error en send-monthly-report:", error);
    return new Response(JSON.stringify({ success: false, error: (error as Error).message }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
};

serve(handler);
