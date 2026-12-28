import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { leerNombreOrganizacion } from "../_shared/organizacion.ts";
import {
  THEME,
  esc,
  fmtMoney,
  formatDayMonthShort,
  formatMonthYear,
  toISODate,
  plural,
  pct,
  deltaLine,
  card,
  legendRow,
  dotMatrix,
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
        .select("id,ticket_number,title,status,priority,category_id,assigned_to,created_at,closed_at")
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

    const { count: backlog } = await supabase
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .neq("status", "cerrado");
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

    // ---------- Desglose semanal del mes + matriz de actividad ----------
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

    const stats = {
      monthStart: range.monthStart,
      monthEnd: range.monthEnd,
      monthLabel: formatMonthYear(range.monthStart),
      ticketsCreated: created.length,
      ticketsResolved: (closedTickets ?? []).length,
      backlog: backlog ?? 0,
      backlogStart: backlogStart ?? 0,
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
    const organizacion = await leerNombreOrganizacion();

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

    const preheader = [
      ...(sections.tickets !== false ? [`${stats.ticketsCreated} creados · ${stats.ticketsResolved} resueltos · backlog ${stats.backlog}`, ...(mttrHours !== null ? [`MTTR ${mttrHours} h`] : [])] : []),
      ...(sections.maintenance !== false && stats.maintenance.overdue > 0 ? [`${stats.maintenance.overdue} mantenimientos vencidos`] : []),
      ...(sections.toner !== false ? [`${stats.toner.changes} cambios de tóner`] : []),
      ...(sections.purchases !== false ? [`${stats.purchases.count} compras`] : []),
    ].join(" · ") || "Reporte mensual ITSM";

    const resolvedRate = pct(stats.ticketsResolved, stats.ticketsCreated);
    const backlogDelta = stats.backlog - stats.backlogStart;
    const backlogDeltaHtml =
      backlogDelta === 0
        ? `<span style="color:${THEME.FAINT};">=</span>`
        : `<span style="color:${backlogDelta > 0 ? THEME.RED : THEME.GREEN};font-weight:700;">${backlogDelta > 0 ? "▲" : "▼"} ${Math.abs(backlogDelta)}</span>`;
    const MOMLBL = "el mes pasado";

    const catMax = Math.max(1, ...topCategories.map((c) => c.count));
    const catBars = topCategories.length
      ? topCategories
          .map(
            (c) => `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0;"><tr>
          <td width="38%" style="font-size:12px;color:${THEME.SECOND};padding-right:8px;">${esc(c.name)}</td>
          <td>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
              <td width="${pct(c.count, catMax)}%" bgcolor="${THEME.VIOLET}" style="font-size:0;line-height:8px;border-radius:4px;">&nbsp;</td>
              <td style="font-size:0;line-height:0;">&nbsp;</td>
            </tr></table>
          </td>
          <td width="30" align="right" style="font-size:12px;font-weight:700;color:${THEME.WHITE};padding-left:8px;">${c.count}</td>
        </tr></table>`,
          )
          .join("")
      : `<p style="font-size:13px;color:${THEME.FAINT};">Sin tickets este mes.</p>`;

    const priorityOrder: Array<[string, string, string]> = [
      ["critica", "Crítica", "#e01e5a"],
      ["alta", "Alta", "#eb6f2e"],
      ["media", "Media", "#f5c542"],
      ["baja", "Baja", "#2bac76"],
    ];
    const priorityChips = priorityOrder
      .filter(([key]) => (stats.byPriority[key] ?? 0) > 0)
      .map(
        ([key, label, color]) =>
          `<span style="display:inline-block;font-size:12px;color:#c9ccd1;background:#24282e;border:1px solid ${THEME.CARDBORDER};border-radius:20px;padding:3px 10px;margin:0 6px 6px 0;"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px;"></span>${label} · <b style="color:${THEME.WHITE};">${stats.byPriority[key]}</b></span>`,
      )
      .join("");
    const otherPriorities = Object.entries(stats.byPriority)
      .filter(([key]) => !priorityOrder.some(([k]) => k === key))
      .map(
        ([key, n]) =>
          `<span style="display:inline-block;font-size:12px;color:#c9ccd1;background:#24282e;border:1px solid ${THEME.CARDBORDER};border-radius:20px;padding:3px 10px;margin:0 6px 6px 0;">${esc(key)} · <b style="color:${THEME.WHITE};">${n}</b></span>`,
      )
      .join("");
    const priorityLine =
      priorityChips || otherPriorities
        ? `${priorityChips}${otherPriorities}`
        : `<span style="font-size:13px;color:${THEME.FAINT};">Sin tickets este mes.</span>`;

    const schedRate = pct(stats.maintenance.completed, stats.maintenance.scheduled);

    const attention: string[] = [];
    if (sections.maintenance !== false && stats.maintenance.overdue > 0)
      attention.push(
        `<b>${stats.maintenance.overdue} mantenimientos vencidos</b> requieren reprogramación.`,
      );
    if (sections.tickets !== false && stats.ticketsCreated > 0 && stats.ticketsResolved < stats.ticketsCreated) {
      attention.push(
        `Los resueltos (${stats.ticketsResolved}) quedaron por debajo de los creados (${stats.ticketsCreated}).`,
      );
    }
    if (sections.tickets !== false && backlogDelta > 0) attention.push(`El backlog creció ${backlogDelta} casos durante el mes.`);
    if (sections.tickets !== false && stats.ticketsResolved > 0 && stats.surveyCount === 0)
      attention.push("No hubo encuestas de satisfacción este mes.");

    const weeksInner = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">
      ${weeks
        .map((w, i) =>
          legendRow(
            THEME.MAGENTA,
            `Semana del ${w.label}`,
            `${w.created} · ${w.resolved}`,
            i === weeks.length - 1,
            "tickets creados · tickets resueltos",
          ),
        )
        .join("")}
    </table>`;

    const trendInner = `
    <div style="font-size:11px;color:${THEME.FAINT};margin:8px 0 2px 0;">Tickets creados y resueltos por mes</div>
    ${trendRows
      .map((r, i) => {
        const isCurrent = i === trendRows.length - 1;
        const color = isCurrent ? THEME.CYAN : THEME.PAST;
        return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0;"><tr>
        <td width="26%" style="font-size:12px;color:${isCurrent ? THEME.WHITE : THEME.SECOND};font-weight:${isCurrent ? "700" : "400"};padding-right:8px;">${monthShort(r.ym + "-01")} ${r.ym.slice(0, 4)}</td>
        <td><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td width="${pct(r.created, trendMax)}%" bgcolor="${color}" style="font-size:0;line-height:8px;border-radius:4px;">&nbsp;</td>
          <td style="font-size:0;line-height:0;">&nbsp;</td>
        </tr></table></td>
        <td width="56" align="right" style="font-size:12px;font-weight:700;color:${THEME.WHITE};padding-left:8px;">${r.created} · ${r.resolved}</td>
      </tr></table>`;
      })
      .join("")}
    <p style="font-size:11px;color:${THEME.FAINT};margin:6px 0 0 0;">Barra = tickets creados · a la derecha: creados · resueltos. El mes en cian es el reportado.</p>`;

    const bodyInner = `
${reportHeader(`${esc(organizacion)} · ITSM`, `Reporte mensual · ${stats.monthLabel}`, verdict)}
<tr><td>
  ${sections.tickets !== false ? card(    THEME.VIOLET,
    "Tickets del mes",
    String(stats.ticketsCreated),
    deltaLine(stats.ticketsCreated, stats.prev.ticketsCreated, "tickets", false, MOMLBL),
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">
      ${legendRow(THEME.VIOLET, "Resueltos", `${stats.ticketsResolved} · ${resolvedRate}%`, false, "Casos cerrados durante el mes")}
      ${legendRow("#4a4f57", "Backlog fin de mes", `${stats.backlog} · ${backlogDeltaHtml}`, false, "Casos abiertos; el delta es contra el inicio del mes")}
      ${legendRow(THEME.CYAN, "MTTR", mttrHours === null ? "—" : `${mttrHours} h`, false, "Tiempo promedio de solución, desde el reporte hasta el cierre")}
      ${legendRow(THEME.AMBER, "Satisfacción", avgRating === null ? "sin encuestas" : `${avgRating}/5 · ${ratings.length}`, true, "Calificación promedio de los usuarios, de 1 a 5")}
    </table>
    <div style="font-size:11px;color:${THEME.FAINT};text-transform:uppercase;letter-spacing:.6px;margin:14px 0 2px 0;">Por categoría</div>
    ${catBars}
    <div style="font-size:11px;color:${THEME.FAINT};text-transform:uppercase;letter-spacing:.6px;margin:12px 0 6px 0;">Por prioridad</div>
    <div>${priorityLine}</div>`,
  ) : ""}${sections.client_activity !== false ? card(    THEME.CYAN,
    "Actividad diaria · " + stats.monthLabel.split(" ")[0],
    String(stats.ticketsCreated),
    `<span style="color:${THEME.SECOND};">Tickets creados por día durante el mes</span>`,
    dotMatrix(grid, gridMax, gridWeekLabels),
  ) : ""}${sections.tickets !== false ? card(    THEME.MAGENTA,
    "Desglose semanal",
    `${stats.ticketsCreated} · ${stats.ticketsResolved}`,
    `<span style="color:${THEME.SECOND};">Creados y resueltos por semana del mes</span>`,
    weeksInner,
  ) : ""}${sections.kpis !== false ? card(    THEME.CYAN,
    "Tendencia · últimos 6 meses",
    `${trendRows[trendRows.length - 1].created} · ${trendRows[trendRows.length - 1].resolved}`,
    `<span style="color:${THEME.SECOND};">Creados y resueltos por mes</span>`,
    trendInner,
  ) : ""}${sections.maintenance !== false ? card(    THEME.TEAL,
    "Mantenimiento",
    String(maintCount),
    deltaLine(maintCount, stats.prev.maintenance, "mantenimientos", true, MOMLBL),
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">
      ${legendRow(THEME.TEAL, "Cumplimiento de programados", `${schedRate}% · ${stats.maintenance.completed}/${stats.maintenance.scheduled}`)}
      ${legendRow(THEME.RED, "Vencidos", String(stats.maintenance.overdue))}
      ${legendRow(THEME.CYAN, "Duración promedio", avgMaintDuration !== null ? `${avgMaintDuration} min` : "—", true)}
    </table>`,
  ) : ""}${(sections.toner !== false || sections.purchases !== false) ? card(    THEME.GREEN,
    "Tóner, compras e inventario",
    fmtMoney((sections.purchases !== false ? stats.purchases.total : 0) + (sections.toner !== false ? stats.toner.cost : 0)),
    deltaLine(
      Math.round((sections.purchases !== false ? stats.purchases.total : 0) + (sections.toner !== false ? stats.toner.cost : 0)),
      Math.round((sections.purchases !== false ? stats.prev.purchTotal : 0) + (sections.toner !== false ? stats.prev.tonerCost : 0)),
      "$ de inversión",
      false,
      MOMLBL,
    ),
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">
      ${sections.toner !== false ? legendRow(THEME.AMBER, "Costo de tóner", `${fmtMoney(stats.toner.cost)} · ${stats.toner.changes} cambios`) : ""}
      ${sections.purchases !== false ? legendRow(THEME.GREEN, "Inversión en compras", `${fmtMoney(stats.purchases.total)} · ${stats.purchases.count} compras`) : ""}
      ${sections.purchases !== false ? legendRow(THEME.VIOLET, "Altas de inventario", String(stats.assetsNew), true) : ""}
    </table>`,
  ) : ""}  ${attentionBox(attention)}
  ${ctaButton(`${siteUrl}/estadisticas`, "Ver estadísticas")}
  <p style="font-size:11px;line-height:1.6;color:${THEME.FAINT};margin:14px 6px 0 6px;">Correo automático enviado el día 1 de cada mes a las 07:00 (CDMX). Destinatarios: administradores + lista configurada en Configuración → Resumen ITSM email.</p>
</td></tr>`;

    const html = emailDocument(preheader, bodyInner);

    const text = [
      `REPORTE MENSUAL ITSM · ${stats.monthLabel}`,
      verdict,
      ``,
      ...(sections.tickets !== false ? [`TICKETS: ${stats.ticketsCreated} creados · ${stats.ticketsResolved} resueltos · backlog ${stats.backlog} · MTTR ${mttrHours === null ? "—" : `${mttrHours} h`}`, ...topCategories.map((c) => `  - ${c.name}: ${c.count}`)] : []),
      ...(sections.tickets !== false ? [`SEMANAS DEL MES (creados · resueltos):`, ...weeks.map((w) => `  - Del ${w.label}: ${w.created} · ${w.resolved}`)] : []),
      ...(sections.kpis !== false ? [`TENDENCIA 6 MESES:`, ...trendRows.map((r) => `  - ${monthShort(r.ym + "-01")} ${r.ym.slice(0, 4)}: ${r.created} · ${r.resolved}`)] : []),
      ...(sections.maintenance !== false ? [`MANTENIMIENTO: ${maintCount} ejecutados · ${stats.maintenance.completed}/${stats.maintenance.scheduled} programados · ${stats.maintenance.overdue} vencidos`] : []),
      ...(sections.toner !== false ? [`TÓNER: ${tonerCount} cambios · ${fmtMoney(stats.toner.cost)}`] : []),
      ...(sections.purchases !== false ? [`COMPRAS: ${purchCount} compras · ${fmtMoney(stats.purchases.total)} · ${stats.assetsNew} altas de inventario`] : []),
      ...(attention.length
        ? [``, `REQUIERE ATENCIÓN:`, ...attention.map((a) => `  - ${a.replace(/<[^>]+>/g, "")}`)]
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
