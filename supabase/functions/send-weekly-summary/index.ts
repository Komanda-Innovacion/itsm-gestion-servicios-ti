import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { leerNombreOrganizacion } from "../_shared/organizacion.ts";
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

function toISODate(d: Date): string {
  return d.toISOString().split("T")[0];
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

function formatDayMonth(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const meses = [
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
  return `${d} ${meses[m - 1]} ${y}`;
}

function fmtMoney(n: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(n || 0);
}

function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
    const closedInWeek = created.filter(
      (t) => t.closed_at && t.closed_at >= startISO && (t.closed_at as string) < endExclusiveISO,
    );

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

    // ---------- Semana previa + actividad diaria (comparativas estilo analytics) ----------
    const shiftISO = (iso: string, days: number): string => {
      const d = new Date(iso + "T12:00:00Z");
      d.setUTCDate(d.getUTCDate() + days);
      return toISODate(d);
    };
    const prevStart = shiftISO(range.weekStart, -7);
    const prevEnd = shiftISO(range.weekStart, -1);
    const prevStartISO = `${prevStart}T00:00:00`;
    const prevEndISO = `${shiftISO(range.weekStart, 0)}T00:00:00`;
    const gridStart = shiftISO(range.weekStart, -21); // 4 semanas: 3 previas + actual

    const [
      prevCreatedRes,
      prevResolvedRes,
      prevMaintRes,
      prevTonerRes,
      prevPurchRes,
      dailyRes,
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
      supabase
        .from("tickets")
        .select("created_at")
        .gte("created_at", `${gridStart}T00:00:00`)
        .lt("created_at", endExclusiveISO)
        .limit(3000),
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

    // Matriz 4 semanas × 7 días con tickets creados por día (para la gráfica de puntos)
    const grid: number[][] = Array.from({ length: 4 }, () => Array(7).fill(0));
    const gridBase = new Date(gridStart + "T12:00:00Z").getTime();
    for (const t of (dailyRes.data ?? []) as Array<{ created_at: string | null }>) {
      if (!t.created_at) continue;
      const dayISO = (t.created_at as string).slice(0, 10);
      const diff = Math.round((new Date(dayISO + "T12:00:00Z").getTime() - gridBase) / 86_400_000);
      if (diff >= 0 && diff < 28) grid[Math.floor(diff / 7)][diff % 7] += 1;
    }
    const gridMax = Math.max(1, ...grid.flat());
    const gridWeekLabels = [0, 1, 2, 3].map((w) => {
      const iso = shiftISO(gridStart, w * 7);
      const [, m, d] = iso.split("-").map(Number);
      const meses = [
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
      return `${d} ${meses[m - 1]}`;
    });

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
      activityGrid: grid,
      activityGridMax: gridMax,
      activityGridWeeks: gridWeekLabels,
      eos,
    };

    const siteUrl = Deno.env.get("PUBLIC_SITE_URL") || "https://ejemplo.com";
    const organizacion = await leerNombreOrganizacion();

    // ---------- Plantilla del correo: digest analítico oscuro ----------
    // Tablas + estilos inline (compatible con Gmail / Outlook / Apple Mail).
    // Lenguaje: número grande + delta vs semana pasada + barras + matriz de
    // actividad + comparativa pasado/actual. Sin emojis como iconos.
    const CARD = "#1c1f24";
    const CARDBORDER = "#2e333b";
    const TRACK = "#2e333b";
    const WHITE = "#ffffff";
    const SECOND = "#a7abb3";
    const FAINT = "#6d727b";
    const VIOLET = "#b589d6";
    const CYAN = "#36c5f0";
    const MAGENTA = "#a161c2";
    const TEAL = "#2eb886";
    const GREEN = "#2bac76";
    const RED = "#e01e5a";
    const AMBER = "#f5c542";
    const PAST = "#4a4f57";

    const plural = (n: number, one: string, many: string) =>
      n === 1 ? `1 ${one}` : `${n} ${many}`;
    const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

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

    /** "▲ 5 más / ▼ 3 menos en comparación con la semana pasada" */
    const deltaLine = (cur: number, prev: number, unit: string, goodWhenUp: boolean) => {
      const d = cur - prev;
      if (d === 0)
        return `<span style="color:${FAINT};">— Sin cambios en comparación con la semana pasada</span>`;
      const up = d > 0;
      const good = up === goodWhenUp;
      const color = good ? GREEN : RED;
      return `<span style="color:${color};font-weight:700;">${up ? "▲" : "▼"}</span> <span style="color:${SECOND};">${Math.abs(d)} ${unit} ${up ? "más" : "menos"} en comparación con la semana pasada</span>`;
    };

    const card = (accent: string, title: string, big: string, delta: string, inner: string) => `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;">
        <tr><td style="background:${CARD};border:1px solid ${CARDBORDER};border-radius:12px;padding:20px 22px 18px 22px;">
          <div style="font-size:16px;font-weight:700;color:${WHITE};"><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${accent};margin-right:9px;"></span>${title}</div>
          <div style="font-size:46px;font-weight:700;color:${WHITE};line-height:1.15;margin:10px 0 2px 0;">${big}</div>
          <div style="font-size:13px;margin:0 0 8px 0;">${delta}</div>
          ${inner}
        </td></tr>
      </table>`;

    const legendRow = (dot: string, label: string, right: string, last = false, desc = "") => `
      <tr>
        <td style="padding:9px 0;font-size:13px;color:#c9ccd1;${last ? "" : `border-bottom:1px solid ${CARDBORDER};`}">
          <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${dot};margin-right:9px;"></span>${label}
          ${desc ? `<div style="font-size:11px;color:${FAINT};margin:2px 0 0 18px;">${desc}</div>` : ""}
        </td>
        <td align="right" valign="top" style="font-size:13px;color:${WHITE};font-weight:700;padding:9px 0;white-space:nowrap;${last ? "" : `border-bottom:1px solid ${CARDBORDER};`}">${right}</td>
      </tr>`;

    /** Barra segmentada apilada (partes en % que suman ≤100). */
    const segBar = (parts: Array<{ w: number; color: string }>) => {
      const used = parts.reduce((a, p) => a + p.w, 0);
      const cells = parts
        .map(
          (p) =>
            `<td width="${Math.max(p.w, 0)}%" bgcolor="${p.color}" style="font-size:0;line-height:8px;border-radius:4px;">&nbsp;</td>`,
        )
        .join("");
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:10px 0 4px 0;"><tr>${cells}<td bgcolor="${TRACK}" style="font-size:0;line-height:8px;border-radius:4px;">&nbsp;</td></tr></table>`;
    };

    /** Dos barras comparativas: semana pasada (gris) vs actual (acento). */
    const cmpBars = (past: number, current: number, color: string, fmt: (n: number) => string) => {
      const max = Math.max(1, past, current);
      const bar = (v: number, bg: string) => `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0;"><tr>
          <td width="${pct(v, max)}%" bgcolor="${bg}" style="font-size:0;line-height:12px;border-radius:6px;">&nbsp;</td>
          <td style="font-size:0;line-height:0;">&nbsp;</td>
        </tr></table>`;
      return `
        <div style="font-size:12px;color:${FAINT};margin:10px 0 0 0;">La semana pasada</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td>${bar(past, PAST)}</td>
          <td width="64" align="right" style="font-size:13px;color:${SECOND};padding-left:8px;">${fmt(past)}</td>
        </tr></table>
        <div style="font-size:12px;color:${FAINT};margin:6px 0 0 0;">Semana actual</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td>${bar(current, color)}</td>
          <td width="64" align="right" style="font-size:15px;color:${WHITE};font-weight:700;padding-left:8px;">${fmt(current)}</td>
        </tr></table>`;
    };

    const catMax = Math.max(1, ...topCategories.map((c) => c.count));
    const catBars = topCategories.length
      ? topCategories
          .map(
            (c) => `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0;"><tr>
          <td width="38%" style="font-size:12px;color:${SECOND};padding-right:8px;">${esc(c.name)}</td>
          <td>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
              <td width="${pct(c.count, catMax)}%" bgcolor="${VIOLET}" style="font-size:0;line-height:8px;border-radius:4px;">&nbsp;</td>
              <td style="font-size:0;line-height:0;">&nbsp;</td>
            </tr></table>
          </td>
          <td width="30" align="right" style="font-size:12px;font-weight:700;color:${WHITE};padding-left:8px;">${c.count}</td>
        </tr></table>`,
          )
          .join("")
      : `<p style="font-size:13px;color:${FAINT};">Sin tickets esta semana.</p>`;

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
          `<span style="display:inline-block;font-size:12px;color:#c9ccd1;background:#24282e;border:1px solid ${CARDBORDER};border-radius:20px;padding:3px 10px;margin:0 6px 6px 0;"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px;"></span>${label} · <b style="color:${WHITE};">${stats.byPriority[key]}</b></span>`,
      )
      .join("");
    const otherPriorities = Object.entries(stats.byPriority)
      .filter(([key]) => !priorityOrder.some(([k]) => k === key))
      .map(
        ([key, n]) =>
          `<span style="display:inline-block;font-size:12px;color:#c9ccd1;background:#24282e;border:1px solid ${CARDBORDER};border-radius:20px;padding:3px 10px;margin:0 6px 6px 0;">${esc(key)} · <b style="color:${WHITE};">${n}</b></span>`,
      )
      .join("");
    const priorityLine =
      priorityChips || otherPriorities
        ? `${priorityChips}${otherPriorities}`
        : `<span style="font-size:13px;color:${FAINT};">Sin tickets esta semana.</span>`;

    const schedRate = pct(stats.maintenance.completed, stats.maintenance.scheduled);
    const resolvedRate = pct(stats.ticketsResolved, stats.ticketsCreated);

    // Delta del backlog vs cierre de la semana pasada (menos = bueno)
    const backlogDelta = stats.backlog - stats.backlogStart;
    const backlogDeltaHtml =
      backlogDelta === 0
        ? `<span style="color:${FAINT};">=</span>`
        : `<span style="color:${backlogDelta > 0 ? RED : GREEN};font-weight:700;">${backlogDelta > 0 ? "▲" : "▼"} ${Math.abs(backlogDelta)}</span>`;

    const sdm = (iso: string) => {
      const [, m, d] = iso.split("-").map(Number);
      const meses = [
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
      return `${d} ${meses[m - 1]}`;
    };
    const curMov =
      (sections.tickets !== false ? stats.ticketsCreated + stats.ticketsResolved : 0) +
      (sections.maintenance !== false ? stats.maintenance.executed : 0) +
      (sections.toner !== false ? stats.toner.changes : 0);
    const prevMov =
      (sections.tickets !== false ? stats.prev.ticketsCreated + stats.prev.ticketsResolved : 0) +
      (sections.maintenance !== false ? stats.prev.maintenance : 0) +
      (sections.toner !== false ? stats.prev.tonerChanges : 0);

    // Matriz de actividad: 4 semanas × 7 días (tamaño del punto = tickets del día)
    const dayHeads = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
    const dot = (c: number) =>
      c === 0
        ? `<span style="color:#3a3f47;font-size:11px;">·</span>`
        : `<span style="color:${CYAN};font-size:${8 + Math.round((12 * c) / stats.activityGridMax)}px;line-height:1;">●</span>`;
    const gridTable = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 2px 0;">
        <tr>
          <td width="46"></td>
          ${dayHeads.map((d) => `<td align="center" style="font-size:10px;color:${FAINT};padding-bottom:4px;">${d}</td>`).join("")}
        </tr>
        ${stats.activityGrid
          .map(
            (week: number[], i: number) => `
        <tr>
          <td style="font-size:11px;color:${FAINT};padding:6px 6px 6px 0;white-space:nowrap;">${stats.activityGridWeeks[i]}</td>
          ${week.map((c) => `<td align="center" style="padding:6px 0;">${dot(c)}</td>`).join("")}
        </tr>`,
          )
          .join("")}
      </table>
      <p style="font-size:11px;color:${FAINT};margin:6px 0 0 0;">El tamaño del punto indica los tickets creados ese día.</p>`;

    const fmtRate = (rate: number | null) => (rate === null ? "—" : `${rate}%`);
    const slaRespRate = fmtRate(stats.sla.response.rate);
    const slaResRate = fmtRate(stats.sla.resolution.rate);
    const firstResponseLabel = fmtHoras(stats.firstResponseHours);
    const priorityLabel = (key: string) => priorityOrder.find(([k]) => k === key)?.[1] ?? key;
    const priorityColor = (key: string) => priorityOrder.find(([k]) => k === key)?.[2] ?? SECOND;

    const clientBars = stats.clients.top.length
      ? (() => {
          const max = Math.max(1, ...stats.clients.top.map((c) => c.count));
          return stats.clients.top
            .map(
              (c) => `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0;"><tr>
          <td width="42%" style="font-size:12px;color:${SECOND};padding-right:8px;">${esc(c.name)}</td>
          <td><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td width="${pct(c.count, max)}%" bgcolor="${CYAN}" style="font-size:0;line-height:8px;border-radius:4px;">&nbsp;</td>
            <td style="font-size:0;line-height:0;">&nbsp;</td>
          </tr></table></td>
          <td width="30" align="right" style="font-size:12px;font-weight:700;color:${WHITE};padding-left:8px;">${c.count}</td>
        </tr></table>`,
            )
            .join("");
        })()
      : `<p style="font-size:13px;color:${FAINT};">Sin actividad de clientes esta semana.</p>`;

    const overdueByPriorityRows = Object.entries(stats.overdue.byPriority)
      .sort((a, b) => b[1] - a[1])
      .map(([key, count], idx, arr) =>
        legendRow(priorityColor(key), esc(priorityLabel(key)), String(count), idx === arr.length - 1),
      )
      .join("") || `<tr><td style="font-size:13px;color:${FAINT};padding:6px 0;">Sin tickets vencidos por SLA.</td></tr>`;
    const overdueOldestRows = stats.overdue.oldest
      .map((t, idx) =>
        legendRow(
          RED,
          `${esc(t.ticketNumber)} · ${esc(t.title)}`,
          `${t.daysOverdue} d`,
          idx === stats.overdue.oldest.length - 1,
          `Prioridad ${esc(priorityLabel(t.priority))}`,
        ),
      )
      .join("");
    const agingRows = stats.aging.buckets
      .map((b, idx) =>
        legendRow(idx >= 4 ? RED : CYAN, b.label, String(b.count), idx === stats.aging.buckets.length - 1),
      )
      .join("");
    const agingOldestRows = stats.aging.oldest
      .map((t, idx) =>
        legendRow(
          AMBER,
          `${esc(t.ticketNumber)} · ${esc(t.title)}`,
          `${t.daysOpen} d`,
          idx === stats.aging.oldest.length - 1,
          `Prioridad ${esc(priorityLabel(t.priority))}`,
        ),
      )
      .join("");
    const recurringRows = stats.recurring.groups.slice(0, 5).length
      ? stats.recurring.groups
          .slice(0, 5)
          .map((g, idx, arr) =>
            legendRow(
              g.kind === "asset" ? AMBER : VIOLET,
              `${g.kind === "asset" ? "Equipo" : "Título"}: ${esc(g.label)}`,
              `${g.count}${g.open > 0 ? ` · ${g.open} abierto${g.open === 1 ? "" : "s"}` : ""}`,
              idx === arr.length - 1,
            ),
          )
          .join("")
      : `<tr><td style="font-size:13px;color:${FAINT};padding:6px 0;">Sin incidencias recurrentes en la semana.</td></tr>`;

    const execBullets: string[] = [];
    if (sections.tickets !== false || sections.backlog !== false)
      execBullets.push(
        `<li>Tickets: <b>${stats.ticketsCreated}</b> creados · <b>${stats.ticketsResolved}</b> resueltos (${resolvedRate}%).</li>`,
      );
    if (sections.backlog !== false)
      execBullets.push(
        `<li>Backlog: <b>${stats.backlog}</b> (${backlogDelta > 0 ? `+${backlogDelta}` : backlogDelta} vs inicio).</li>`,
      );
    if (sections.sla !== false)
      execBullets.push(
        `<li>SLA: respuesta <b>${slaRespRate}</b> · resolución <b>${slaResRate}</b>.</li>`,
      );
    if (sections.response_times !== false)
      execBullets.push(
        `<li>Primera respuesta: <b>${firstResponseLabel}</b> · MTTR: <b>${mttrHours === null ? "—" : `${mttrHours} h`}</b>.</li>`,
      );
    if (sections.overdue !== false)
      execBullets.push(`<li>Tickets vencidos: <b>${stats.overdue.count}</b>.</li>`);
    if (sections.aging !== false)
      execBullets.push(
        `<li>Antigüedad promedio de pendientes: <b>${stats.aging.averageDays === null ? "—" : `${stats.aging.averageDays} días`}</b>.</li>`,
      );
    if (sections.recurring_incidents !== false)
      execBullets.push(
        `<li>Incidencias recurrentes: <b>${stats.recurring.totalGroups}</b> grupo${stats.recurring.totalGroups === 1 ? "" : "s"}.</li>`,
      );
    if (sections.client_activity !== false && stats.clients.top[0])
      execBullets.push(
        `<li>Cliente con más actividad: <b>${esc(stats.clients.top[0].name)}</b> (${stats.clients.top[0].count}).</li>`,
      );
    if (sections.maintenance !== false)
      execBullets.push(
        `<li>Mantenimiento: <b>${maintCount}</b> ejecutados · <b>${stats.maintenance.overdue}</b> vencidos.</li>`,
      );
    if (sections.toner !== false || sections.purchases !== false)
      execBullets.push(
        `<li>Inversión (tóner + compras): <b>${fmtMoney((sections.purchases !== false ? stats.purchases.total : 0) + (sections.toner !== false ? stats.toner.cost : 0))}</b>.</li>`,
      );

    const kpiRows = [
      legendRow(VIOLET, "Tasa de resolución", `${resolvedRate}%`),
      legendRow(CYAN, "SLA primera respuesta", slaRespRate),
      legendRow(TEAL, "SLA resolución", slaResRate),
      legendRow(AMBER, "Primera respuesta (MTTA)", firstResponseLabel),
      legendRow(MAGENTA, "Tiempo de resolución (MTTR)", mttrHours === null ? "—" : `${mttrHours} h`),
      legendRow(
        GREEN,
        "Satisfacción",
        avgRating === null ? "sin encuestas" : `${avgRating}/5 · ${ratings.length}`,
        true,
      ),
    ].join("");

    const attention: string[] = [];
    if (sections.overdue !== false && stats.overdue.count > 0)
      attention.push(
        `<b>${stats.overdue.count} ticket${stats.overdue.count === 1 ? "" : "s"} vencido${stats.overdue.count === 1 ? "" : "s"}</b> por SLA requieren atención.`,
      );
    if (sections.maintenance !== false && stats.maintenance.overdue > 0)
      attention.push(
        `<b>${stats.maintenance.overdue} mantenimientos vencidos</b> requieren reprogramación.`,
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

    const eosRows = eos.metricas.length
      ? eos.metricas
          .map((m) =>
            legendRow(
              m.enRojo ? RED : GREEN,
              esc(m.nombre),
              m.valor === null
                ? "—"
                : `${Math.round(Number(m.valor) * 100) / 100}${m.unidad ? ` ${esc(m.unidad)}` : ""}`,
              false,
              m.meta === null ? "Sin meta definida" : `Meta ${m.meta}`,
            ),
          )
          .join("")
      : `<p style="font-size:13px;color:${FAINT};">Sin métricas automáticas configuradas.</p>`;

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<style>
@media only screen and (max-width:480px){
  .content{padding:20px 14px 24px 14px !important;}
  .h1{font-size:21px !important;}
  .big{font-size:38px !important;}
}
</style>
</head>
<body style="margin:0;padding:0;background:#101216;font-family:Arial,Helvetica,sans-serif;color:#c9ccd1;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#101216;">
<tr><td align="center" style="padding:24px 12px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;">
<tr><td style="padding:6px 6px 16px 6px;">
  <div style="font-size:14px;color:${VIOLET};letter-spacing:1.4px;text-transform:uppercase;font-weight:700;">${esc(organizacion)} · ITSM</div>
  <h1 class="h1" style="margin:6px 0 4px 0;font-size:24px;line-height:1.25;color:${WHITE};font-weight:700;">Resumen semanal · ${formatDayMonth(range.weekStart)} al ${formatDayMonth(range.weekEnd)}</h1>
  <p style="margin:8px 0 0 0;font-size:14px;line-height:1.55;color:${SECOND};">${esc(verdict)}</p>
</td></tr>
<tr><td>
  ${sections.executive_summary !== false ? card(VIOLET,
    "Resumen ejecutivo",
    `${resolvedRate}%`,
    `<span style="color:${SECOND};">Tasa de resolución de la semana · vista rápida de la operación</span>`,
    `<ul style="margin:6px 0 0 0;padding-left:18px;font-size:13px;line-height:1.7;color:#c9ccd1;">${execBullets.map((b) => b.replace("<li>", '<li style="margin:2px 0;">')).join("")}</ul>`,
  ) : ""}${sections.kpis !== false ? card(CYAN,
    "KPI principales",
    `${resolvedRate}%`,
    `<span style="color:${SECOND};">Tasa de resolución · indicadores de desempeño</span>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">${kpiRows}</table>`,
  ) : ""}${sections.tickets !== false ? card(    VIOLET,
    "Tickets creados y resueltos",
    String(stats.ticketsCreated),
    deltaLine(stats.ticketsCreated, stats.prev.ticketsCreated, "tickets", false),
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">
      ${legendRow(VIOLET, "Resueltos", `${stats.ticketsResolved} · ${resolvedRate}%`, false, "Casos cerrados durante la semana")}
      ${legendRow(PAST, "Creados vs semana pasada", `${stats.ticketsCreated} vs ${stats.prev.ticketsCreated}`, true)}
    </table>`,
  ) : ""}${sections.backlog !== false ? card(PAST,
    "Movimiento del backlog",
    String(stats.backlog),
    backlogDelta === 0
      ? `<span style="color:${FAINT};">Sin cambios vs inicio de la semana</span>`
      : `<span style="color:${backlogDelta > 0 ? RED : GREEN};font-weight:700;">${backlogDelta > 0 ? "▲" : "▼"} ${Math.abs(backlogDelta)}</span> <span style="color:${SECOND};">vs inicio de la semana</span>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">
      ${legendRow(PAST, "Backlog al inicio", String(stats.backlogStart))}
      ${legendRow(VIOLET, "Tickets creados", String(stats.ticketsCreated))}
      ${legendRow(CYAN, "Tickets resueltos", String(stats.ticketsResolved))}
      ${legendRow(backlogDelta > 0 ? RED : GREEN, "Variación neta", `${backlogDelta > 0 ? "+" : ""}${backlogDelta}`, true)}
    </table>`,
  ) : ""}${sections.sla !== false ? card(TEAL,
    "Cumplimiento de SLA",
    slaRespRate,
    `<span style="color:${SECOND};">Primera respuesta · resolución ${slaResRate}</span>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">
      ${legendRow(TEAL, "Respuesta", `${stats.sla.response.cumplidos}/${stats.sla.response.medibles} · ${slaRespRate}`, false, "Tickets con primera respuesta dentro de su SLA")}
      ${legendRow(CYAN, "Resolución", `${stats.sla.resolution.cumplidos}/${stats.sla.resolution.medibles} · ${slaResRate}`, false, "Tickets cerrados dentro de su SLA")}
      ${legendRow(PAST, "Tickets sin póliza", String(stats.sla.sinPoliza), true, "No medibles contra SLA")}
    </table>`,
  ) : ""}${sections.response_times !== false ? card(AMBER,
    "Primera respuesta y MTTR",
    firstResponseLabel,
    `<span style="color:${SECOND};">Primera respuesta promedio · ${stats.firstResponseCount} ticket${stats.firstResponseCount === 1 ? "" : "s"} con respuesta</span>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">
      ${legendRow(AMBER, "Primera respuesta (MTTA)", firstResponseLabel)}
      ${legendRow(MAGENTA, "Tiempo de resolución (MTTR)", mttrHours === null ? "—" : `${mttrHours} h`)}
      ${legendRow(PAST, "Tickets resueltos", String(stats.ticketsResolved), true)}
    </table>`,
  ) : ""}${sections.priority_distribution !== false ? card(VIOLET,
    "Prioridad y categoría",
    String(topCategories[0]?.count ?? 0),
    `<span style="color:${SECOND};">Categoría principal: ${esc(topCategories[0]?.name ?? "—")}</span>`,
    `<div style="font-size:11px;color:${FAINT};text-transform:uppercase;letter-spacing:.6px;margin:14px 0 2px 0;">Por categoría</div>
    ${catBars}
    <div style="font-size:11px;color:${FAINT};text-transform:uppercase;letter-spacing:.6px;margin:12px 0 6px 0;">Por prioridad</div>
    <div>${priorityLine}</div>`,
  ) : ""}${sections.client_activity !== false ? card(CYAN,
    "Actividad por cliente",
    String(stats.clients.totalClients),
    `<span style="color:${SECOND};">Clientes con tickets en la semana · top 5 por demanda</span>`,
    clientBars,
  ) : ""}${sections.overdue !== false ? card(RED,
    "Tickets vencidos",
    String(stats.overdue.count),
    `<span style="color:${SECOND};">Tickets abiertos con SLA vencido</span>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">${overdueByPriorityRows}${overdueOldestRows}</table>`,
  ) : ""}${sections.aging !== false ? card(AMBER,
    "Antigüedad de pendientes",
    stats.aging.averageDays === null ? "—" : `${stats.aging.averageDays} d`,
    `<span style="color:${SECOND};">Antigüedad promedio de tickets abiertos</span>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">${agingRows}${agingOldestRows}</table>`,
  ) : ""}${sections.recurring_incidents !== false ? card(VIOLET,
    "Incidencias recurrentes",
    String(stats.recurring.totalGroups),
    `<span style="color:${SECOND};">Grupos con 2 o más incidencias en la semana</span>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">${recurringRows}</table>`,
  ) : ""}${sections.daily_activity !== false ? card(    CYAN,
    "Actividad diaria · últimas 4 semanas",
    String(stats.ticketsCreated + stats.prev.ticketsCreated),
    `<span style="color:${SECOND};">Tickets creados por día, esta semana y las 3 anteriores</span>`,
    gridTable,
  ) : ""}${(sections.tickets !== false || sections.maintenance !== false || sections.toner !== false) ? card(    MAGENTA,
    "Semana actual vs pasada",
    String(curMov),
    `<span style="color:${SECOND};">${curMov} movimientos esta semana · ${prevMov} la pasada (${sdm(stats.prev.weekStart)}–${sdm(stats.prev.weekEnd)})</span>`,
    `${sections.tickets !== false ? `<div style="font-size:11px;color:${FAINT};text-transform:uppercase;letter-spacing:.6px;margin:4px 0 0 0;">Tickets creados</div>${cmpBars(stats.prev.ticketsCreated, stats.ticketsCreated, MAGENTA, (n) => String(n))}<div style="font-size:11px;color:${FAINT};text-transform:uppercase;letter-spacing:.6px;margin:10px 0 0 0;">Tickets resueltos</div>${cmpBars(stats.prev.ticketsResolved, stats.ticketsResolved, MAGENTA, (n) => String(n))}` : ""}
    ${sections.maintenance !== false ? `<div style="font-size:11px;color:${FAINT};text-transform:uppercase;letter-spacing:.6px;margin:10px 0 0 0;">Mantenimientos ejecutados</div>${cmpBars(stats.prev.maintenance, stats.maintenance.executed, TEAL, (n) => String(n))}` : ""}
    ${sections.toner !== false ? `<div style="font-size:11px;color:${FAINT};text-transform:uppercase;letter-spacing:.6px;margin:10px 0 0 0;">Cambios de tóner</div>${cmpBars(stats.prev.tonerChanges, stats.toner.changes, AMBER, (n) => String(n))}` : ""}`
  ) : ""}${sections.maintenance !== false ? card(    TEAL,
    "Mantenimiento",
    String(maintCount),
    deltaLine(maintCount, stats.prev.maintenance, "mantenimientos", true),
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">
      ${legendRow(TEAL, "Cumplimiento de programados", `${schedRate}% · ${stats.maintenance.completed}/${stats.maintenance.scheduled}`)}
      ${legendRow(RED, "Vencidos", String(stats.maintenance.overdue))}
      ${legendRow(CYAN, "Duración promedio", avgMaintDuration !== null ? `${avgMaintDuration} min` : "—", true)}
    </table>`,
  ) : ""}${eos.metricas.length || eos.rocksEnRiesgo.length ? card(VIOLET,
    "Scorecard EOS",
    String(eos.metricasEnRojo),
    `<span style="color:${SECOND};">Métricas automáticas en rojo · ${eos.metricas.length} métricas · ${eos.rocksEnRiesgo.length} Rocks en riesgo</span>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">
      ${eosRows}
      ${legendRow(RED, "Rocks en riesgo", String(eos.rocksEnRiesgo.length), true)}
    </table>`,
  ) : ""}${(sections.toner !== false || sections.purchases !== false) ? card(    GREEN,
    "Tóner, compras e inventario",
    fmtMoney((sections.purchases !== false ? stats.purchases.total : 0) + (sections.toner !== false ? stats.toner.cost : 0)),
    `<span style="color:${SECOND};">Inversión total de la semana (compras + tóner)</span>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">
      ${sections.toner !== false ? legendRow(AMBER, "Costo de tóner", `${fmtMoney(stats.toner.cost)} · ${stats.toner.changes} cambios`) : ""}
      ${sections.purchases !== false ? legendRow(GREEN, "Inversión en compras", `${fmtMoney(stats.purchases.total)} · ${stats.purchases.count} compras`) : ""}
      ${sections.purchases !== false ? legendRow(VIOLET, "Altas de inventario", String(stats.assetsNew), true) : ""}
    </table>`,
  ) : ""}  ${
    attention.length
      ? `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;">
    <tr><td style="background:#241d08;border:1px solid #6b5518;border-radius:12px;padding:14px 18px;font-size:13px;color:#e8d9a8;">
      <b style="color:${AMBER};">Requiere atención</b>
      <ul style="margin:6px 0 0 0;padding-left:18px;">${attention.map((a) => `<li style="margin:2px 0;">${a}</li>`).join("")}</ul>
    </td></tr>
  </table>`
      : ""
  }
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 4px 0;">
    <tr><td align="center">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td align="center" bgcolor="#3b82f6" style="border-radius:8px;">
          <a href="${siteUrl}/estadisticas" style="display:inline-block;padding:11px 26px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">Ver estadísticas</a>
        </td>
      </tr></table>
    </td></tr>
  </table>
  <p style="font-size:11px;line-height:1.6;color:${FAINT};margin:14px 6px 0 6px;">Correo automático enviado cada lunes 07:00 (CDMX). Destinatarios: administradores + lista configurada en Configuración → Resumen ITSM email.</p>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;

    const text = [
      `RESUMEN SEMANAL ITSM · ${formatDayMonth(range.weekStart)} al ${formatDayMonth(range.weekEnd)}`,
      verdict,
      ``,
      ...(sections.executive_summary !== false ? [`RESUMEN:`, ...execBullets.map((b) => `  - ${b.replace(/<[^>]+>/g, "").replace(/^\s*/, "")}`)] : []),
      ...(sections.kpis !== false ? [`KPI PRINCIPALES:`, `  - Tasa de resolución: ${resolvedRate}% · SLA respuesta: ${slaRespRate} · SLA resolución: ${slaResRate} · MTTA: ${firstResponseLabel} · MTTR: ${mttrHours === null ? "—" : `${mttrHours} h`}`] : []),
      ...(sections.tickets !== false ? [`TICKETS: ${stats.ticketsCreated} creados (semana pasada: ${stats.prev.ticketsCreated}) · ${stats.ticketsResolved} resueltos / casos cerrados (antes: ${stats.prev.ticketsResolved})`] : []),
      ...(sections.backlog !== false ? [`BACKLOG: ${stats.backlog} actual · inicio ${stats.backlogStart} · variación ${backlogDelta > 0 ? "+" : ""}${backlogDelta}`] : []),
      ...(sections.sla !== false ? [`SLA: respuesta ${stats.sla.response.cumplidos}/${stats.sla.response.medibles} (${slaRespRate}) · resolución ${stats.sla.resolution.cumplidos}/${stats.sla.resolution.medibles} (${slaResRate}) · sin póliza ${stats.sla.sinPoliza}`] : []),
      ...(sections.response_times !== false ? [`PRIMERA RESPUESTA Y MTTR: ${firstResponseLabel} (${stats.firstResponseCount} tickets) · MTTR ${mttrHours === null ? "—" : `${mttrHours} h`}`] : []),
      ...(sections.priority_distribution !== false ? [`PRIORIDAD Y CATEGORÍA:`, ...topCategories.map((c) => `  - ${c.name}: ${c.count}`), `  - Prioridades: ${Object.entries(stats.byPriority).map(([k, v]) => `${priorityLabel(k)} ${v}`).join(" · ") || "—"}`] : []),
      ...(sections.client_activity !== false ? [`ACTIVIDAD POR CLIENTE: ${stats.clients.top.map((c) => `${c.name} ${c.count}`).join(" · ") || "sin actividad"}`] : []),
      ...(sections.overdue !== false ? [`TICKETS VENCIDOS: ${stats.overdue.count}`, ...stats.overdue.oldest.map((t) => `  - ${t.ticketNumber} · ${t.title} · ${t.daysOverdue} d vencido`)] : []),
      ...(sections.aging !== false ? [`ANTIGÜEDAD DE PENDIENTES: promedio ${stats.aging.averageDays === null ? "—" : `${stats.aging.averageDays} días`} · ${stats.aging.buckets.map((b) => `${b.label}: ${b.count}`).join(" · ")}`] : []),
      ...(sections.recurring_incidents !== false ? [`INCIDENCIAS RECURRENTES: ${stats.recurring.totalGroups} grupo(s)`, ...stats.recurring.groups.slice(0, 5).map((g) => `  - ${g.kind === "asset" ? "Equipo" : "Título"}: ${g.label} (${g.count}${g.open > 0 ? `, ${g.open} abierto(s)` : ""})`)] : []),
      ...(sections.maintenance !== false ? [`MANTENIMIENTO: ${maintCount} ejecutados · ${stats.maintenance.completed}/${stats.maintenance.scheduled} programados · ${stats.maintenance.overdue} vencidos`] : []),
      ...(sections.toner !== false ? [`TÓNER: ${tonerCount} cambios · ${fmtMoney(stats.toner.cost)}`] : []),
      ...(sections.purchases !== false ? [`COMPRAS: ${purchCount} compras · ${fmtMoney(stats.purchases.total)} · ${stats.assetsNew} altas de inventario`] : []),
      `EOS: ${eos.metricasEnRojo} métricas automáticas en rojo de ${eos.metricas.length} · ${eos.rocksEnRiesgo.length} Rocks en riesgo (${eos.trimestre})`,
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
