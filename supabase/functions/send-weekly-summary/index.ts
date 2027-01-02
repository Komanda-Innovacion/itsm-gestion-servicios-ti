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
  formatDayMonth,
  toISODate,
  plural,
  pct,
  panel,
  legendRow,
  barRow,
  sentenceCaseTicketTitle,
  executiveSummaryBlock,
  buildPulseCells,
  overdueSection,
  agingSection,
  periodComparisonPanel,
  renderExecutiveReport,
} from "../_shared/report-email.ts";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface WeeklySummaryRequest {
  trigger?: "cron" | "manual";
  preview?: boolean;
  force?: boolean;
  /** Lunes de la semana a resumir (YYYY-MM-DD). Por defecto: semana anterior lun-dom en America/Mexico_City. */
  weekStart?: string;
}

interface WeekRange {
  weekStart: string;
  weekEnd: string;
}

/** Lunes-domingo de la semana ANTERIOR según fecha actual en America/Mexico_City. */
function previousWeekRangeCDMX(now = new Date()): WeekRange {
  const cdmxToday = new Date(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Mexico_City",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now) + "T12:00:00Z",
  );
  const day = cdmxToday.getUTCDay(); // 0=domingo
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const mondayThisWeek = new Date(cdmxToday);
  mondayThisWeek.setUTCDate(cdmxToday.getUTCDate() + diffToMonday);
  const mondayPrev = new Date(mondayThisWeek);
  mondayPrev.setUTCDate(mondayThisWeek.getUTCDate() - 7);
  const sundayPrev = new Date(mondayPrev);
  sundayPrev.setUTCDate(mondayPrev.getUTCDate() + 6);
  return { weekStart: toISODate(mondayPrev), weekEnd: toISODate(sundayPrev) };
}

function rangeFromMonday(mondayISO: string): WeekRange {
  const monday = new Date(mondayISO + "T12:00:00Z");
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return { weekStart: toISODate(monday), weekEnd: toISODate(sunday) };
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

// Recorre los resultados por páginas de 1000 para no depender de db.max_rows.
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

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    let body: WeeklySummaryRequest = {};
    try {
      body = (await req.json()) as WeeklySummaryRequest;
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

    const range: WeekRange = body.weekStart
      ? rangeFromMonday(body.weekStart)
      : previousWeekRangeCDMX();
    const startISO = `${range.weekStart}T00:00:00`;
    const endExclusiveISO = (() => {
      const d = new Date(range.weekEnd + "T12:00:00Z");
      d.setUTCDate(d.getUTCDate() + 1);
      return `${toISODate(d)}T00:00:00`;
    })();
    const eosTrimestre = (() => {
      const d = new Date(range.weekStart + "T12:00:00Z");
      return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
    })();

    // Config: si está deshabilitado, el cron no envía (manual con force sí).
    const { data: settings } = await supabase
      .from("weekly_summary_settings")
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
          message: "Resumen semanal deshabilitado en configuración.",
        }),
        { headers: { "Content-Type": "application/json", ...corsHeaders } },
      );
    }

    // ---------- Métricas de la semana ----------
    // Todas las consultas son independientes: se ejecutan en paralelo.
    const [
      { data: tickets },
      { data: closedTickets },
      { data: categories },
      { data: surveys },
      { data: maintRecords },
      { data: schedules },
      { count: schedOverdue },
      { data: toners },
      { data: purch },
      { count: assetsNew },
      { data: eosMetricas },
      { data: eosValores },
      { data: eosRocksRiesgo },
    ] = await Promise.all([
      supabase
        .from("tickets")
        .select("id,ticket_number,title,status,priority,category_id,assigned_to,created_at,closed_at,client_id,branch_id,contact_id,asset_id,sla_due_at,policy_tier_snapshot,merged_into,sender_name,sender_email")
        .gte("created_at", startISO)
        .lt("created_at", endExclusiveISO)
        .limit(2000),
      supabase
        .from("tickets")
        .select("id,created_at,closed_at,assigned_to")
        .gte("closed_at", startISO)
        .lt("closed_at", endExclusiveISO)
        .limit(2000),
      supabase.from("ticket_categories").select("id,name"),
      supabase
        .from("ticket_satisfaction_surveys")
        .select("rating")
        .gte("created_at", startISO)
        .lt("created_at", endExclusiveISO)
        .limit(1000),
      supabase
        .from("maintenance_records")
        .select("id,duration_minutes")
        .gte("performed_date", range.weekStart)
        .lte("performed_date", range.weekEnd)
        .limit(2000),
      supabase
        .from("maintenance_schedules")
        .select("id,status")
        .gte("scheduled_date", range.weekStart)
        .lte("scheduled_date", range.weekEnd)
        .limit(2000),
      supabase
        .from("maintenance_schedules")
        .select("id", { count: "exact", head: true })
        .lt("scheduled_date", range.weekStart)
        .in("status", ["pendiente", "en_progreso"]),
      supabase
        .from("toner_tracking")
        .select("id,toner_cost")
        .gte("created_at", startISO)
        .lt("created_at", endExclusiveISO)
        .limit(2000),
      supabase
        .from("purchases")
        .select("id,total_sin_iva")
        .gte("date", range.weekStart)
        .lte("date", range.weekEnd)
        .limit(2000),
      supabase
        .from("assets")
        .select("id", { count: "exact", head: true })
        .gte("created_at", startISO)
        .lt("created_at", endExclusiveISO),
      supabase
        .from("eos_scorecard_metricas")
        .select("id,nombre,unidad,meta,direccion,orden")
        .eq("activo", true)
        .eq("fuente", "auto")
        .order("orden", { ascending: true }),
      supabase
        .from("eos_scorecard_semanas")
        .select("metrica_id,valor,meta")
        .eq("semana_inicio", range.weekStart),
      supabase
        .from("eos_rocks")
        .select("id,titulo,trimestre,estado")
        .eq("trimestre", eosTrimestre)
        .eq("estado", "en_riesgo"),
    ]);

    const openTickets = await fetchAll<TicketLike>(
      supabase
        .from("tickets")
        .select("id,ticket_number,title,status,priority,category_id,assigned_to,created_at,closed_at,client_id,branch_id,contact_id,asset_id,sla_due_at,policy_tier_snapshot,sender_name,sender_email")
        .neq("status", "cerrado"),
    );

    const created = (tickets ?? []) as Array<Record<string, string | null>>;
    const catName = new Map(
      (categories ?? []).map((c: { id: string; name: string }) => [c.id, c.name]),
    );

    const byCategory = new Map<string, number>();
    const byPriority = new Map<string, number>();
    const byStatus = new Map<string, number>();
    for (const t of created) {
      byCategory.set(
        String(t.category_id ?? "sin_categoria"),
        (byCategory.get(String(t.category_id ?? "sin_categoria")) ?? 0) + 1,
      );
      byPriority.set(
        String(t.priority ?? "sin_prioridad"),
        (byPriority.get(String(t.priority ?? "sin_prioridad")) ?? 0) + 1,
      );
      byStatus.set(
        String(t.status ?? "desconocido"),
        (byStatus.get(String(t.status ?? "desconocido")) ?? 0) + 1,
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

    const ratings = ((surveys ?? []) as Array<{ rating: number }>).map((s) => s.rating);
    const avgRating =
      ratings.length > 0
        ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
        : null;

    const maintCount = (maintRecords ?? []).length;
    const durations = ((maintRecords ?? []) as Array<{ duration_minutes: number | null }>)
      .map((r) => r.duration_minutes)
      .filter((d): d is number => typeof d === "number");
    const avgMaintDuration =
      durations.length > 0
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : null;

    const schedTotal = (schedules ?? []).length;
    const schedDone = ((schedules ?? []) as Array<{ status: string }>).filter(
      (s) => s.status === "completado",
    ).length;

    const tonerCount = (toners ?? []).length;
    const tonerCost = ((toners ?? []) as Array<{ toner_cost: number | null }>).reduce(
      (a, t) => a + (t.toner_cost ?? 0),
      0,
    );

    const purchCount = (purch ?? []).length;
    const purchTotal = ((purch ?? []) as Array<{ total_sin_iva: number | null }>).reduce(
      (a, p) => a + (p.total_sin_iva ?? 0),
      0,
    );

    // ---------- Semana previa (comparativas) ----------
    const shiftISO = (iso: string, days: number): string => {
      const d = new Date(iso + "T12:00:00Z");
      d.setUTCDate(d.getUTCDate() + days);
      return toISODate(d);
    };
    const prevStart = shiftISO(range.weekStart, -7);
    const prevEnd = shiftISO(range.weekStart, -1);
    const prevStartISO = `${prevStart}T00:00:00`;
    const prevEndISO = `${shiftISO(range.weekStart, 0)}T00:00:00`;

    const [
      prevCreatedRes,
      prevResolvedRes,
      prevMaintRes,
      prevTonerRes,
      prevPurchRes,
      prevBacklogRes,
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
        .lte("performed_date", prevEnd),
      supabase
        .from("toner_tracking")
        .select("toner_cost")
        .gte("created_at", prevStartISO)
        .lt("created_at", prevEndISO)
        .limit(2000),
      supabase
        .from("purchases")
        .select("total_sin_iva")
        .gte("date", prevStart)
        .lte("date", prevEnd)
        .limit(2000),
      // Backlog al cierre de la semana pasada: creados antes del lunes actual y aún abiertos entonces
      supabase
        .from("tickets")
        .select("id", { count: "exact", head: true })
        .lt("created_at", startISO)
        .or(`closed_at.is.null,closed_at.gte.${startISO}`),
    ]);

    const prevCreated = prevCreatedRes.count ?? 0;
    const prevResolved = prevResolvedRes.count ?? 0;
    const prevMaint = prevMaintRes.count ?? 0;
    const prevBacklog = prevBacklogRes.count;
    const prevTonerRows = (prevTonerRes.data ?? []) as Array<{ toner_cost: number | null }>;
    const prevTonerCost = prevTonerRows.reduce((a, t) => a + (t.toner_cost ?? 0), 0);
    const prevPurchRows = (prevPurchRes.data ?? []) as Array<{ total_sin_iva: number | null }>;
    const prevPurchTotal = prevPurchRows.reduce((a, p) => a + (p.total_sin_iva ?? 0), 0);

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

    const eosValoresMap = new Map(
      ((eosValores ?? []) as Array<{ metrica_id: string; valor: number | null; meta: number | null }>).map(
        (v) => [v.metrica_id, v],
      ),
    );
    const eosMetricasResumen = (
      (eosMetricas ?? []) as Array<{
        id: string;
        nombre: string;
        unidad: string | null;
        meta: number | null;
        direccion: string;
      }>
    ).map((m) => {
      const v = eosValoresMap.get(m.id);
      const meta = v?.meta ?? m.meta ?? null;
      const valor = v?.valor ?? null;
      const enRojo =
        meta !== null &&
        valor !== null &&
        (m.direccion === "menor_mejor" ? Number(valor) > Number(meta) : Number(valor) < Number(meta));
      return { nombre: m.nombre, valor, meta, unidad: m.unidad, enRojo };
    });
    const eosRocksRiesgoList = ((eosRocksRiesgo ?? []) as Array<{ titulo: string }>).map(
      (r) => r.titulo,
    );
    const eos = {
      semana: range.weekStart,
      trimestre: eosTrimestre,
      metricas: eosMetricasResumen,
      metricasEnRojo: eosMetricasResumen.filter((m) => m.enRojo).length,
      rocksEnRiesgo: eosRocksRiesgoList,
    };

    const stats = {
      weekStart: range.weekStart,
      weekEnd: range.weekEnd,
      ticketsCreated: created.length,
      ticketsResolved: (closedTickets ?? []).length,
      backlog: openTickets.length,
      backlogStart: prevBacklog ?? 0,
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
      byStatus: Object.fromEntries(byStatus),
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
        weekStart: prevStart,
        weekEnd: prevEnd,
        ticketsCreated: prevCreated,
        ticketsResolved: prevResolved,
        maintenance: prevMaint,
        tonerChanges: prevTonerRows.length,
        tonerCost: Math.round(prevTonerCost * 100) / 100,
        purchCount: prevPurchRows.length,
        purchTotal: Math.round(prevPurchTotal * 100) / 100,
        backlog: prevBacklog ?? openTickets.length,
      },
      eos,
    };

    const siteUrl = Deno.env.get("PUBLIC_SITE_URL") || "https://ejemplo.com";

    // ---------- Contenido ejecutivo compartido ----------
    const verdict = sections.tickets === false ? "Resumen semanal de operación ITSM." : (() => {
      const c = stats.ticketsCreated;
      const r = stats.ticketsResolved;
      if (c === 0 && r === 0) return "Semana sin movimiento en helpdesk. El backlog se mantiene.";
      if (c === 0) return `Sin tickets nuevos; se resolvieron ${plural(r, "ticket", "tickets")}.`;
      const estado = r >= c ? "la semana cierra al corriente" : "la semana cierra con arrastre";
      return `Se ${c === 1 ? "creó" : "crearon"} ${plural(c, "ticket", "tickets")} y se ${r === 1 ? "resolvió" : "resolvieron"} ${plural(r, "ticket", "tickets")} — ${estado} con un backlog de ${stats.backlog}.`;
    })();

    const preheader = [
      ...(sections.tickets !== false ? [`${stats.ticketsCreated} creados · ${stats.ticketsResolved} resueltos`] : []),
      ...(sections.backlog !== false ? [`backlog ${stats.backlog}`] : []),
      ...(sections.overdue !== false && stats.overdue.count > 0 ? [`${stats.overdue.count} tickets vencidos`] : []),
      ...(sections.maintenance !== false && stats.maintenance.overdue > 0 ? [`${stats.maintenance.overdue} mantenimientos vencidos`] : []),
      ...(sections.toner !== false ? [`${stats.toner.changes} cambios de tóner`] : []),
      ...(sections.purchases !== false ? [`${stats.purchases.count} compras`] : []),
    ].join(" · ") || "Resumen semanal ITSM";

    const resolvedRate = pct(stats.ticketsResolved, stats.ticketsCreated);
    const backlogDelta = stats.backlog - stats.backlogStart;
    const schedRate = pct(stats.maintenance.completed, stats.maintenance.scheduled);
    const fmtRate = (rate: number | null) => (rate === null ? "—" : `${rate}%`);
    const slaRespRate = fmtRate(stats.sla.response.rate);
    const slaResRate = fmtRate(stats.sla.resolution.rate);
    const firstResponseLabel = fmtHoras(stats.firstResponseHours);
    const mttrLabel = mttrHours === null ? "—" : `${mttrHours} h`;
    const priorityOrder: Array<[string, string, string]> = [
      ["critica", "Crítica", THEME.RED],
      ["alta", "Alta", "#f97316"],
      ["media", "Media", THEME.AMBER],
      ["baja", "Baja", THEME.GREEN],
    ];
    const priorityLabel = (key: string) => priorityOrder.find(([k]) => k === key)?.[1] ?? key;
    const priorityColor = (key: string) => priorityOrder.find(([k]) => k === key)?.[2] ?? THEME.SECOND;

    const attention: string[] = [];
    if (sections.overdue !== false && stats.overdue.count > 0)
      attention.push(
        `<b>${stats.overdue.count} ticket${stats.overdue.count === 1 ? "" : "s"} vencido${stats.overdue.count === 1 ? "" : "s"}</b> por SLA requieren atención.`,
      );
    if (sections.maintenance !== false && stats.maintenance.overdue > 0)
      attention.push(
        `<b>${stats.maintenance.overdue} mantenimiento${stats.maintenance.overdue === 1 ? "" : "s"} vencido${stats.maintenance.overdue === 1 ? "" : "s"}</b> requieren reprogramación.`,
      );
    if (sections.tickets !== false && stats.ticketsCreated > 0 && stats.ticketsResolved < stats.ticketsCreated) {
      attention.push(
        `Los resueltos (${stats.ticketsResolved}) quedaron por debajo de los creados (${stats.ticketsCreated}).`,
      );
    }
    if (sections.tickets !== false && stats.ticketsResolved > 0 && stats.surveyCount === 0)
      attention.push("No hubo encuestas de satisfacción esta semana.");
    if (eos.metricasEnRojo > 0)
      attention.push(
        `<b>${eos.metricasEnRojo} métrica(s) automática(s)</b> del Scorecard EOS quedaron en rojo esta semana.`,
      );
    if (eos.rocksEnRiesgo.length > 0)
      attention.push(
        `<b>${eos.rocksEnRiesgo.length} Rock(s) en riesgo</b>: ${eos.rocksEnRiesgo.map(esc).join(", ")}.`,
      );

    const summaryHtml =
      sections.executive_summary !== false
        ? executiveSummaryBlock(
            `${resolvedRate}%`,
            `${stats.ticketsResolved} de ${stats.ticketsCreated} tickets creados se resolvieron en la semana del ${formatDayMonth(range.weekStart)} al ${formatDayMonth(range.weekEnd)}.`,
            avgRating !== null
              ? `Satisfacción: ${avgRating}/5 · ${ratings.length} encuesta${ratings.length === 1 ? "" : "s"}`
              : "",
          )
        : "";

    const pulseBlock = buildPulseCells({
      ticketsCreated: stats.ticketsCreated,
      ticketsResolved: stats.ticketsResolved,
      prevTicketsCreated: stats.prev.ticketsCreated,
      prevTicketsResolved: stats.prev.ticketsResolved,
      backlog: stats.backlog,
      backlogDelta,
      slaResp: slaRespRate,
      slaRes: slaResRate,
      slaRespDetail: `Respuesta ${stats.sla.response.cumplidos}/${stats.sla.response.medibles}`,
      slaResDetail: `Resolución ${stats.sla.resolution.cumplidos}/${stats.sla.resolution.medibles}`,
      mtta: firstResponseLabel,
      mttr: mttrLabel,
      firstResponseCount: stats.firstResponseCount,
      sections,
      periodLabel: "vs periodo anterior",
    });

    // ---------- Prioridad y categoría ----------
    const catMax = Math.max(1, ...topCategories.map((c) => c.count));
    const catBars = topCategories.length
      ? topCategories
          .map((c) => barRow(c.name, c.count, catMax, THEME.INDIGO))
          .join("")
      : `<p style="font-size:13px;color:${THEME.FAINT};margin:0;">Sin tickets esta semana.</p>`;
    const priorityChips = priorityOrder
      .filter(([key]) => (stats.byPriority[key] ?? 0) > 0)
      .map(
        ([key, label, color]) =>
          `<span style="display:inline-block;font-size:12px;color:${THEME.TEXT};background:${THEME.CARD_ALT};border:1px solid ${THEME.CARDBORDER};border-radius:20px;padding:3px 10px;margin:0 6px 6px 0;"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px;"></span>${esc(label)} · <b style="color:${THEME.WHITE};">${stats.byPriority[key]}</b></span>`,
      )
      .join("");
    const otherPriorities = Object.entries(stats.byPriority)
      .filter(([key]) => !priorityOrder.some(([k]) => k === key))
      .map(
        ([key, n]) =>
          `<span style="display:inline-block;font-size:12px;color:${THEME.TEXT};background:${THEME.CARD_ALT};border:1px solid ${THEME.CARDBORDER};border-radius:20px;padding:3px 10px;margin:0 6px 6px 0;">${esc(key)} · <b style="color:${THEME.WHITE};">${n}</b></span>`,
      )
      .join("");
    const priorityLine =
      priorityChips || otherPriorities
        ? `${priorityChips}${otherPriorities}`
        : `<span style="font-size:13px;color:${THEME.FAINT};">Sin tickets esta semana.</span>`;
    const priorityPanel = sections.priority_distribution !== false
      ? panel(
          "Prioridad y categoría",
          String(topCategories[0]?.count ?? 0),
          `Categoría principal: ${esc(topCategories[0]?.name ?? "—")}`,
          `${catBars}<div style="font-size:11px;color:${THEME.FAINT};text-transform:uppercase;letter-spacing:.6px;margin:12px 0 6px 0;">Por prioridad</div><div>${priorityLine}</div>`,
        )
      : "";

    // ---------- Actividad por cliente ----------
    const clientMax = Math.max(1, ...stats.clients.top.map((c) => c.count));
    const clientBars = stats.clients.top.length
      ? stats.clients.top
          .map((c) => barRow(c.name, c.count, clientMax, THEME.INDIGO))
          .join("")
      : `<p style="font-size:13px;color:${THEME.FAINT};margin:0;">Sin actividad de clientes esta semana.</p>`;
    const clientsPanel = sections.client_activity !== false
      ? panel(
          "Actividad por cliente",
          String(stats.clients.totalClients),
          "Clientes con tickets en la semana · top 5 por demanda",
          clientBars,
        )
      : "";

    // ---------- Tickets vencidos ----------
    const overdueByPriorityRows = Object.entries(stats.overdue.byPriority)
      .sort((a, b) => b[1] - a[1])
      .map(([key, count], idx, arr) =>
        legendRow(priorityColor(key), esc(priorityLabel(key)), String(count), idx === arr.length - 1),
      )
      .join("");
    const overdueOldestRows = stats.overdue.oldest
      .map((t, idx) =>
        legendRow(
          THEME.RED,
          `${esc(t.ticketNumber)} · ${esc(sentenceCaseTicketTitle(t.title))}`,
          `${t.daysOverdue} d`,
          idx === stats.overdue.oldest.length - 1,
          `Prioridad ${esc(priorityLabel(t.priority))}`,
        ),
      )
      .join("");
    const overdueInner = stats.overdue.count > 0
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${overdueByPriorityRows}${overdueOldestRows}</table>`
      : "";
    const overduePanel = sections.overdue !== false
      ? overdueSection(stats.overdue.count, overdueInner)
      : "";

    // ---------- Antigüedad de pendientes ----------
    const agingRows = stats.aging.buckets
      .map((b, idx) =>
        legendRow(
          idx >= 4 ? THEME.RED : THEME.INDIGO,
          esc(b.label),
          String(b.count),
          idx === stats.aging.buckets.length - 1,
        ),
      )
      .join("");
    const agingOldestRows = stats.aging.oldest
      .map((t, idx) =>
        legendRow(
          THEME.AMBER,
          `${esc(t.ticketNumber)} · ${esc(sentenceCaseTicketTitle(t.title))}`,
          `${t.daysOpen} d`,
          idx === stats.aging.oldest.length - 1,
          `Prioridad ${esc(priorityLabel(t.priority))}`,
        ),
      )
      .join("");
    const agingInner = stats.backlog > 0
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${agingRows}${agingOldestRows}</table>`
      : "";
    const agingPanel = sections.aging !== false
      ? agingSection(
          stats.backlog,
          stats.aging.averageDays === null ? "—" : `${stats.aging.averageDays} d`,
          agingInner,
        )
      : "";

    // ---------- Incidencias recurrentes ----------
    const recurringRows = stats.recurring.groups
      .slice(0, 5)
      .map((g, idx, arr) =>
        legendRow(
          g.kind === "asset" ? THEME.AMBER : THEME.INDIGO,
          `${g.kind === "asset" ? "Equipo" : "Título"}: ${esc(g.kind === "title" ? sentenceCaseTicketTitle(g.label) : g.label)}`,
          `${g.count}${g.open > 0 ? ` · ${g.open} abierto${g.open === 1 ? "" : "s"}` : ""}`,
          idx === arr.length - 1,
        ),
      )
      .join("");
    const recurringPanel = sections.recurring_incidents !== false
      ? stats.recurring.groups.length
        ? panel(
            "Incidencias recurrentes",
            String(stats.recurring.totalGroups),
            "Grupos con 2 o más incidencias en la semana",
            `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${recurringRows}</table>`,
          )
        : `<p style="font-size:13px;color:${THEME.FAINT};margin:0 0 14px 0;">Sin incidencias recurrentes en la semana.</p>`
      : "";

    // ---------- Mantenimiento ----------
    const maintenancePanel = sections.maintenance !== false
      ? panel(
          "Mantenimiento",
          String(maintCount),
          `${schedRate}% de programados`,
          `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${legendRow(THEME.INDIGO, "Cumplimiento de programados", `${schedRate}% · ${stats.maintenance.completed}/${stats.maintenance.scheduled}`)}
            ${legendRow(THEME.RED, "Vencidos", String(stats.maintenance.overdue))}
            ${legendRow(THEME.INDIGO, "Duración promedio", avgMaintDuration !== null ? `${avgMaintDuration} min` : "—", true)}
          </table>`,
        )
      : "";

    // ---------- Scorecard EOS ----------
    const eosRows = eos.metricas
      .map((m) =>
        legendRow(
          m.enRojo ? THEME.RED : THEME.GREEN,
          esc(m.nombre),
          m.valor === null
            ? "—"
            : `${Math.round(Number(m.valor) * 100) / 100}${m.unidad ? ` ${esc(m.unidad)}` : ""}`,
          false,
          m.meta === null ? "Sin meta definida" : `Meta ${m.meta}`,
        ),
      )
      .join("");
    const eosPanel =
      eos.metricas.length || eos.rocksEnRiesgo.length
        ? panel(
            "Scorecard EOS",
            String(eos.metricasEnRojo),
            `${eos.metricas.length} métricas · ${eos.rocksEnRiesgo.length} Rocks en riesgo`,
            `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              ${eosRows}
              ${legendRow(THEME.RED, "Rocks en riesgo", String(eos.rocksEnRiesgo.length), true)}
            </table>`,
          )
        : "";

    // ---------- Tóner, compras e inventario ----------
    const investmentPanel =
      sections.toner !== false || sections.purchases !== false
        ? panel(
            "Tóner, compras e inventario",
            fmtMoney(
              (sections.purchases !== false ? stats.purchases.total : 0) +
                (sections.toner !== false ? stats.toner.cost : 0),
            ),
            "Inversión total de la semana (compras + tóner)",
            `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              ${sections.toner !== false ? legendRow(THEME.AMBER, "Costo de tóner", `${fmtMoney(stats.toner.cost)} · ${stats.toner.changes} cambios`) : ""}
              ${sections.purchases !== false ? legendRow(THEME.GREEN, "Inversión en compras", `${fmtMoney(stats.purchases.total)} · ${stats.purchases.count} compras`) : ""}
              ${sections.purchases !== false ? legendRow(THEME.INDIGO, "Altas de inventario", String(stats.assetsNew), true) : ""}
            </table>`,
          )
        : "";

    // ---------- Semana actual vs pasada (comparativa explícita por concepto) ----------
    const comparisonRows: Array<{ label: string; current: number; previous: number; unit: string }> = [];
    if (sections.tickets !== false) {
      comparisonRows.push(
        {
          label: "Tickets creados",
          current: stats.ticketsCreated,
          previous: stats.prev.ticketsCreated,
          unit: "creados",
        },
        {
          label: "Tickets resueltos",
          current: stats.ticketsResolved,
          previous: stats.prev.ticketsResolved,
          unit: "resueltos",
        },
      );
    }
    if (sections.maintenance !== false) {
      comparisonRows.push({
        label: "Mantenimientos ejecutados",
        current: stats.maintenance.executed,
        previous: stats.prev.maintenance,
        unit: "ejecutados",
      });
    }
    if (sections.toner !== false) {
      comparisonRows.push({
        label: "Cambios de tóner",
        current: stats.toner.changes,
        previous: stats.prev.tonerChanges,
        unit: "cambios",
      });
    }
    const comparisonPanel = periodComparisonPanel(
      "Semana actual vs pasada",
      `${formatDayMonth(range.weekStart)} al ${formatDayMonth(range.weekEnd)} vs ${formatDayMonth(stats.prev.weekStart)} al ${formatDayMonth(stats.prev.weekEnd)}`,
      comparisonRows,
      "Semana pasada",
      "Semana actual",
    );

    const sectionsHtml = [
      priorityPanel,
      clientsPanel,
      overduePanel,
      agingPanel,
      recurringPanel,
      maintenancePanel,
      eosPanel,
      investmentPanel,
      comparisonPanel,
    ]
      .filter(Boolean)
      .join("\n");

    const html = renderExecutiveReport({
      title: `Resumen semanal · ${formatDayMonth(range.weekStart)} al ${formatDayMonth(range.weekEnd)}`,
      verdict,
      preheader,
      summaryHtml,
      attention,
      pulse: pulseBlock,
      pulseSubtitle: "Indicadores clave de la semana",
      sectionsHtml,
      ctaHref: `${siteUrl}/estadisticas`,
      ctaLabel: "Ver estadísticas",
      footer:
        "Correo automático enviado cada lunes 07:00 (CDMX). Destinatarios: administradores + lista configurada en Configuración → Resumen ITSM email.",
    });

    const stripHtml = (value: string) => value.replace(/<[^>]+>/g, "");
    const text = [
      `KOMANDA · ITSM`,
      `RESUMEN SEMANAL · ${formatDayMonth(range.weekStart)} al ${formatDayMonth(range.weekEnd)}`,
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
        ? [`  - Tickets: ${stats.ticketsCreated} creados · ${stats.ticketsResolved} resueltos (periodo anterior: ${stats.prev.ticketsCreated} creados · ${stats.prev.ticketsResolved} resueltos)`]
        : []),
      ...(sections.backlog !== false
        ? [`  - Backlog al cierre: ${stats.backlog} (${backlogDelta > 0 ? "+" : ""}${backlogDelta} vs periodo anterior)`]
        : []),
      ...(sections.sla !== false
        ? [`  - Cumplimiento SLA: ${slaRespRate} resp · ${slaResRate} res`]
        : []),
      ...(sections.response_times !== false
        ? [`  - Tiempos promedio: MTTA ${firstResponseLabel} · MTTR ${mttrLabel}`]
        : []),
      ...(sections.priority_distribution !== false
        ? [
            ``,
            `PRIORIDAD Y CATEGORÍA:`,
            ...topCategories.map((c) => `  - ${c.name}: ${c.count}`),
            `  - Prioridades: ${Object.entries(stats.byPriority).map(([k, v]) => `${priorityLabel(k)} ${v}`).join(" · ") || "—"}`,
          ]
        : []),
      ...(sections.client_activity !== false
        ? [`ACTIVIDAD POR CLIENTE: ${stats.clients.top.map((c) => `${c.name} ${c.count}`).join(" · ") || "sin actividad"}`]
        : []),
      ...(sections.overdue !== false
        ? stats.overdue.count > 0
          ? [
              ``,
              `TICKETS VENCIDOS POR SLA: ${stats.overdue.count}`,
              ...stats.overdue.oldest.map(
                (t) => `  - ${t.ticketNumber} · ${sentenceCaseTicketTitle(t.title)} · ${t.daysOverdue} d vencido`,
              ),
            ]
          : [``, "TICKETS VENCIDOS POR SLA: 0 tickets vencidos por SLA"]
        : []),
      ...(sections.aging !== false
        ? stats.backlog > 0
          ? [
              ``,
              `ANTIGÜEDAD DE PENDIENTES: promedio ${stats.aging.averageDays === null ? "—" : `${stats.aging.averageDays} días`} · ${stats.aging.buckets.map((b) => `${b.label}: ${b.count}`).join(" · ")}`,
            ]
          : [``, "ANTIGÜEDAD DE PENDIENTES: Operación al corriente: 0 tickets pendientes ✓"]
        : []),
      ...(sections.recurring_incidents !== false
        ? stats.recurring.groups.length
          ? [
              ``,
              `INCIDENCIAS RECURRENTES: ${stats.recurring.totalGroups} grupo(s)`,
              ...stats.recurring.groups.slice(0, 5).map(
                (g) =>
                  `  - ${g.kind === "asset" ? "Equipo" : "Título"}: ${g.kind === "title" ? sentenceCaseTicketTitle(g.label) : g.label} (${g.count}${g.open > 0 ? `, ${g.open} abierto(s)` : ""})`,
              ),
            ]
          : [`INCIDENCIAS RECURRENTES: sin incidencias recurrentes en la semana.`]
        : []),
      ...(sections.maintenance !== false
        ? [`MANTENIMIENTO: ${maintCount} ejecutados · ${stats.maintenance.completed}/${stats.maintenance.scheduled} programados · ${stats.maintenance.overdue} vencidos`]
        : []),
      ...(sections.toner !== false
        ? [`TÓNER: ${tonerCount} cambios · ${fmtMoney(stats.toner.cost)}`]
        : []),
      ...(sections.purchases !== false
        ? [`COMPRAS: ${purchCount} compras · ${fmtMoney(stats.purchases.total)} · ${stats.assetsNew} altas de inventario`]
        : []),
      `EOS: ${eos.metricasEnRojo} métricas automáticas en rojo de ${eos.metricas.length} · ${eos.rocksEnRiesgo.length} Rocks en riesgo (${eos.trimestre})`,
      ...(comparisonRows.length
        ? [
            ``,
            `SEMANA ACTUAL VS PASADA:`,
            ...comparisonRows.map((row) => `  - ${row.current} ${row.unit} vs ${row.previous} periodo anterior`),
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

    // ---------- Destinatarios: admins automáticos + extras ----------
    const { data: admins } = await supabase
      .from("profiles")
      .select("username,full_name,role,is_active")
      .in("role", ["admin", "owner"]); // admin y owner (paridad de acceso)
    const { data: extras } = await supabase
      .from("weekly_summary_recipients")
      .select("email,nombre,activo")
      .eq("activo", true)
      .eq("receives_weekly", true);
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
      await supabase.from("weekly_summary_logs").insert({
        week_start: range.weekStart,
        week_end: range.weekEnd,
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
    const subject = `Resumen semanal ITSM · ${formatDayMonth(range.weekStart)} al ${formatDayMonth(range.weekEnd)}`;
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
        console.error(`Error enviando resumen a ${email}:`, e);
        failed++;
      }
      await new Promise((r) => setTimeout(r, 350));
    }

    await supabase.from("weekly_summary_logs").insert({
      week_start: range.weekStart,
      week_end: range.weekEnd,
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
        weekStart: range.weekStart,
        weekEnd: range.weekEnd,
      }),
      {
        headers: { "Content-Type": "application/json", ...corsHeaders },
      },
    );
  } catch (error) {
    console.error("Error en send-weekly-summary:", error);
    return new Response(JSON.stringify({ success: false, error: (error as Error).message }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
};

serve(handler);
