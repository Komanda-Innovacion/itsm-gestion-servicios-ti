// Edge Function: subscription-notifications
// Proceso diario (pg_cron 08:00 CDMX) + eventos puntuales + reintento manual.
// Reutiliza Resend (RESEND_API_KEY / FROM_EMAIL) y Slack (SLACK_WEBHOOK_URL)
// tal como están configurados en el proyecto; no crea nuevas integraciones.
//
// Acceso:
// - trigger "cron": service_role o header x-cron-secret (secreto en Vault).
// - trigger "event" / "retry": JWT de usuario con rol admin/owner (y tecnico
//   para eventos; el RLS ya validó la escritura que dispara el evento).
//
// Idempotencia: una fila por (evento, suscripción, fecha objetivo, canal) con
// UNIQUE dedupe_key; cada fallo se reintenta hasta MAX_INTENTOS. Un fallo en
// un canal (o por destinatario) no bloquea al resto.
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { rolDelToken } from "../_shared/jwt-role.ts";
import {
  buildDedupeKey,
  derivarEstado,
  diasEntre,
  formatearMoneda,
  hoyEnZona,
  reglaAplica,
  renderPlantilla,
} from "../../../src/services/subscriptionLogic.ts";
import {
  ETIQUETAS_ESTADO,
  ETIQUETAS_EVENTO,
  ETIQUETAS_PERIODICIDAD,
} from "../../../src/types/subscription.ts";
import {
  accionRecomendada,
  CUERPO_EMAIL_DEFAULT,
  envolverEmailServicios,
} from "../../../src/services/subscriptionEmail.ts";
import type {
  CanalNotificacion,
  ConfigNotificaciones,
  EventoSubscripcion,
  LogNotificacion,
  ReglaNotificacion,
  Suscripcion,
} from "../../../src/types/subscription.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_INTENTOS = 3;
const ZONA_DEFAULT = "America/Mexico_City";

interface Cuerpo {
  trigger?: "cron" | "event" | "retry" | "manual";
  evento?: EventoSubscripcion;
  subscription_id?: string;
  log_id?: string;
  extra?: Record<string, unknown>;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function supabaseService(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw Error("Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY");
  return createClient(url, key, { auth: { persistSession: false } });
}

function supabaseConToken(url: string, token: string): SupabaseClient {
  return createClient(url, Deno.env.get("SUPABASE_ANON_KEY") ?? "", {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
}

function esAdminEscalado(role: string | null): boolean {
  return role === "admin" || role === "owner";
}

// ---------------------------------------------------------------------------
// Entrypoint
// ---------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  let body: Cuerpo;
  try {
    body = await req.json();
  } catch {
    body = { trigger: "cron" };
  }
  const svc = supabaseService();
  const rolLlamador = rolDelToken(req);

  try {
    // --- Autorización ------------------------------------------------------
    if (body.trigger === "event" || body.trigger === "retry" || body.trigger === "manual") {
      const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
      const cliente = supabaseConToken(Deno.env.get("SUPABASE_URL") ?? "", token);
      const { data } = await cliente.auth.getUser();
      if (!data?.user || rolLlamador !== "authenticated") {
        return json({ error: "No autorizado" }, 401);
      }
      const { data: perfil } = await svc
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();
      const rolPerfil = (perfil as { role?: string } | null)?.role ?? null;
      const permitido = esAdminEscalado(rolPerfil) || rolPerfil === "tecnico";
      if (!permitido) return json({ error: "No autorizado" }, 401);
    } else {
      // cron (o sin trigger): exige service_role o el secreto del Vault
      let secretoValido = false;
      if (rolLlamador !== "service_role") {
        const secreto = req.headers.get("x-cron-secret") ?? "";
        const { data: ok, error } = await svc.rpc("verify_cron_subscriptions_secret", {
          candidate: secreto,
        });
        secretoValido = !error && ok === true;
      }
      if (rolLlamador !== "service_role" && !secretoValido) {
        return json({ error: "No autorizado" }, 401);
      }
    }

    // --- Configuración -----------------------------------------------------
    const { data: configData } = await svc
      .from("subscription_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    const config = (configData ?? {
      zona_horaria: ZONA_DEFAULT,
      canal_email: true,
      canal_slack: true,
      eventos_activos: [],
    }) as ConfigNotificaciones;
    const eventosHabilitados = new Set<EventoSubscripcion>(config.eventos_activos ?? []);

    if (body.trigger === "retry" && body.log_id) {
      const r = await reintentarLog(svc, config, body.log_id, eventosHabilitados);
      return json({ trigger: "retry", ...r });
    }

    if (body.trigger === "event" && body.evento && body.subscription_id) {
      const r = await procesarEvento(
        svc,
        config,
        body.evento,
        body.subscription_id,
        eventosHabilitados,
      );
      return json({ trigger: "event", ...r });
    }

    // --- Flujo cron diario -------------------------------------------------
    const hoy = hoyEnZona(config.zona_horaria || ZONA_DEFAULT);
    const { data: runData, error: runError } = await svc
      .from("subscription_cron_runs")
      .upsert(
        { fecha_programada: hoy, estado: "en_proceso" },
        { onConflict: "fecha_programada", ignoreDuplicates: true },
      )
      .select()
      .maybeSingle();

    if (runError) {
      return json(
        { status: "error", error: "No se pudo iniciar la ejecución", detalle: runError },
        500,
      );
    }
    if (!runData) {
      return json({ status: "ya_procesado", fecha: hoy });
    }

    const resumen = await procesarCicloDiario(svc, config, hoy, eventosHabilitados);

    await svc
      .from("subscription_cron_runs")
      .update({
        fin: new Date().toISOString(),
        estado:
          resumen.fallos > 0
            ? resumen.emails_enviados + resumen.slack_enviados > 0
              ? "parcial"
              : "error"
            : "exitoso",
        procesadas: resumen.procesadas,
        alertas_generadas: resumen.alertas_generadas,
        emails_enviados: resumen.emails_enviados,
        slack_enviados: resumen.slack_enviados,
        fallos: resumen.fallos,
        detalle: resumen.detalle,
      })
      .eq("id", runData.id);

    return json({ trigger: "cron", fecha: hoy, ...resumen });
  } catch (error) {
    console.error("Error en subscription-notifications:", error);
    return json({ error: "Error interno", detalle: String(error) }, 500);
  }
});

// ---------------------------------------------------------------------------
// Ciclo diario
// ---------------------------------------------------------------------------
async function procesarCicloDiario(
  svc: SupabaseClient,
  config: ConfigNotificaciones,
  hoy: string,
  eventosHabilitados: Set<EventoSubscripcion>,
) {
  const resumen = {
    procesadas: 0,
    alertas_generadas: 0,
    emails_enviados: 0,
    slack_enviados: 0,
    fallos: 0,
    detalle: {} as Record<string, unknown>,
  };

  // 1) Reintentos de envíos fallidos previos (límite MAX_INTENTOS)
  const { data: reintentables } = await svc
    .from("subscription_notification_logs")
    .select("*")
    .eq("estado", "fallido")
    .lt("intentos", MAX_INTENTOS)
    .or(`proximo_reintento.is.null,proximo_reintento.lte.${new Date().toISOString()}`);
  for (const rawLog of reintentables ?? []) {
    const r = await reintentarLog(svc, config, (rawLog as { id: string }).id, eventosHabilitados);
    resumen.alertas_generadas += r.reenviados;
    resumen.emails_enviados += r.enviados;
    resumen.slack_enviados += 0;
    resumen.fallos += r.fallos;
  }

  // 2) Suscripciones activas y relevantes (se excluyen suspendidas/canceladas)
  const { data: subs, error: subsError } = await svc
    .from("subscriptions")
    .select(
      `*, subscription_providers(id, nombre), subscription_categories(id, nombre),
       responsable:profiles!responsable_id(full_name, username),
       business_units(id, name)`,
    )
    .not("estado", "in", '("suspendida","cancelada")');

  if (subsError || !subs) {
    resumen.fallos += 1;
    resumen.detalle.errorConsulta = subsError?.message;
    return resumen;
  }

  // 3) Reglas activas de anticipación / vencimiento
  const { data: reglas } = await svc
    .from("subscription_notification_rules")
    .select("*")
    .eq("activo", true)
    .in("evento", ["proxima_vencer", "vencida"]);

  for (const rawSub of subs) {
    const sub = rawSub as Suscripcion;
    resumen.procesadas += 1;

    // Estado derivado: activa ↔ próxima a vencer ↔ vencida
    const estadoActual = derivarEstado(sub, hoy);
    if (estadoActual !== sub.estado) {
      await svc.from("subscriptions").update({ estado: estadoActual }).eq("id", sub.id);
      sub.estado = estadoActual;
    }

    const dias =
      sub.fecha_vencimiento !== null && sub.fecha_vencimiento !== undefined
        ? diasEntre(hoy, sub.fecha_vencimiento)
        : null;

    for (const rawRegla of (reglas ?? []) as ReglaNotificacion[]) {
      const regla = rawRegla;
      const evento = regla.evento;
      if (!eventosHabilitados.has(evento)) continue;
      if (!reglaAplica(regla, evento, sub, dias)) continue;
      const fechaObjetivo = evento === "proxima_vencer" ? hoy : (sub.fecha_vencimiento ?? hoy);
      await crearYDispatch(svc, config, sub, regla, evento, hoy, fechaObjetivo, resumen);
    }
  }

  // 4) Pagos pendientes con periodo ya vencido → estado 'vencido'
  const { data: pagosVencidos } = await svc
    .from("subscription_payments")
    .update({ pago_status: "vencido" })
    .eq("pago_status", "pendiente")
    .not("periodo_hasta", "is", null)
    .lt("periodo_hasta", hoy)
    .select("id");

  resumen.detalle.pagosMarcadosVencidos = pagosVencidos?.length ?? 0;

  return resumen;
}

// ---------------------------------------------------------------------------
// Eventos puntuales (creación, pago, cancelación, cambios…)
// ---------------------------------------------------------------------------
async function procesarEvento(
  svc: SupabaseClient,
  config: ConfigNotificaciones,
  evento: EventoSubscripcion,
  subscriptionId: string,
  eventosHabilitados: Set<EventoSubscripcion>,
): Promise<{
  alertas_generadas: number;
  emails_enviados: number;
  slack_enviados: number;
  fallos: number;
  omitido?: string;
}> {
  const resumen = { alertas_generadas: 0, emails_enviados: 0, slack_enviados: 0, fallos: 0 };
  if (!eventosHabilitados.has(evento)) {
    return { ...resumen, omitido: "evento_deshabilitado" };
  }

  const { data: rawSub } = await svc
    .from("subscriptions")
    .select(
      `*, subscription_providers(id, nombre), subscription_categories(id, nombre),
       responsable:profiles!responsable_id(full_name, username),
       business_units(id, name)`,
    )
    .eq("id", subscriptionId)
    .maybeSingle();
  if (!rawSub) return { ...resumen, omitido: "suscripcion_no_encontrada" };

  const { data: reglasEvento } = await svc
    .from("subscription_notification_rules")
    .select("*")
    .eq("activo", true)
    .eq("evento", evento);

  const hoy = hoyEnZona(config.zona_horaria || ZONA_DEFAULT);
  const reglasExistentes = (reglasEvento ?? []) as ReglaNotificacion[];

  // Sin regla específica para el evento: se usan los canales globales.
  const reglas = reglasExistentes.length
    ? reglasExistentes
    : [
        {
          id: null,
          nombre: "Eventos del módulo",
          evento,
          dias_anticipacion: null,
          categorias: [],
          canales: (config.canal_email && config.canal_slack
            ? ["email", "slack"]
            : config.canal_email
              ? ["email"]
              : config.canal_slack
                ? ["slack"]
                : []) as CanalNotificacion[],
          recipients: [],
          activo: true,
          prioridad: 0,
        } as unknown as ReglaNotificacion,
      ];

  for (const regla of reglas) {
    await crearYDispatch(svc, config, rawSub as Suscripcion, regla, evento, hoy, hoy, resumen);
  }
  return resumen;
}

// ---------------------------------------------------------------------------
// Crear log con dedupe y despachar por canal
// ---------------------------------------------------------------------------
async function crearYDispatch(
  svc: SupabaseClient,
  config: ConfigNotificaciones,
  sub: Suscripcion,
  regla: ReglaNotificacion | null,
  evento: EventoSubscripcion,
  fechaReferencia: string,
  fechaObjetivo: string,
  resumen: {
    alertas_generadas: number;
    emails_enviados: number;
    slack_enviados: number;
    fallos: number;
  },
) {
  resumen.alertas_generadas += 1;
  const canales = (regla?.canales ?? ["email", "slack"]).filter((c) =>
    c === "email" ? config.canal_email : config.canal_slack,
  );

  for (const canal of canales) {
    const { data: log, error: logError } = await svc
      .from("subscription_notification_logs")
      .upsert(
        {
          dedupe_key: buildDedupeKey(evento, canal, sub.id, fechaObjetivo),
          subscription_id: sub.id,
          rule_id: regla?.id ?? null,
          evento,
          canal,
          fecha_objetivo: fechaObjetivo,
          estado: "pendiente",
        },
        { onConflict: "dedupe_key", ignoreDuplicates: true },
      )
      .select()
      .maybeSingle();

    if (logError) {
      console.error("Error insertando log de notificación:", logError);
      resumen.fallos += 1;
      continue;
    }
    if (!log) continue; // dedupe: ya notificado para esta clave

    const resultado = await despacharLog(
      svc,
      config,
      (log as unknown as { id: string }).id,
      sub,
      evento,
    );
    resumen.fallos += resultado.fallos;
    if (canal === "email") resumen.emails_enviados += resultado.enviados;
    else resumen.slack_enviados += resultado.enviados;
    void fechaReferencia;
  }

  // Error de envío de un canal no debe pasar desapercibido: aviso por el otro
  // canal (evento error_notificacion, sin recursión para ese evento).
  if (resumen.fallos > 0 && evento !== "error_notificacion") {
    await notificarErrorEnvio(svc, config, sub, evento, fechaObjetivo);
  }
}

/**
 * Despacha un log ya creado (id). Para email resuelve destinatarios y envía
 * uno por correo; para Slack manda un mensaje por evento.
 */
async function despacharLog(
  svc: SupabaseClient,
  config: ConfigNotificaciones,
  logId: string,
  sub: Suscripcion,
  evento: EventoSubscripcion,
): Promise<{ enviados: number; fallos: number }> {
  const { data: rawLog } = await svc
    .from("subscription_notification_logs")
    .select("*")
    .eq("id", logId)
    .maybeSingle();
  const log = rawLog as unknown as (LogNotificacion & { canal: CanalNotificacion }) | null;
  if (!log) return { enviados: 0, fallos: 1 };

  const intentos = (log.intentos ?? 0) + 1;

  if (log.canal === "slack") {
    const webhook = Deno.env.get("SLACK_WEBHOOK_URL");
    if (!webhook) {
      await svc
        .from("subscription_notification_logs")
        .update({
          estado: "fallido",
          intentos,
          error: "SLACK_WEBHOOK_URL no configurada",
          proximo_reintento: proximoReintento(config, intentos),
        })
        .eq("id", logId);
      return { enviados: 0, fallos: 1 };
    }
    try {
      const resp = await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(construirMensajeSlack(sub, evento)),
      });
      if (!resp.ok) throw new Error(`Slack respondió ${resp.status}: ${await resp.text()}`);
      await svc
        .from("subscription_notification_logs")
        .update({
          estado: "enviado",
          intentos,
          respuesta: `HTTP ${resp.status}`,
          fecha_enviada: new Date().toISOString(),
          error: null,
        })
        .eq("id", logId);
      return { enviados: 1, fallos: 0 };
    } catch (error) {
      await svc
        .from("subscription_notification_logs")
        .update({
          estado: "fallido",
          intentos,
          error: String(error),
          proximo_reintento: proximoReintento(config, intentos),
        })
        .eq("id", logId);
      return { enviados: 0, fallos: 1 };
    }
  }

  // Canal correo (Resend). Un fallo por destinatario no bloquea al resto.
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  if (!resendApiKey) {
    await svc
      .from("subscription_notification_logs")
      .update({
        estado: "fallido",
        intentos,
        error: "RESEND_API_KEY no configurada",
        proximo_reintento: proximoReintento(config, intentos),
      })
      .eq("id", logId);
    return { enviados: 0, fallos: 1 };
  }

  const from = await resolverRemitente(svc, config);
  const resend = new Resend(resendApiKey);
  const { data: plantilla } = await svc
    .from("subscription_notification_templates")
    .select("*")
    .eq("evento", evento)
    .eq("canal", "email")
    .eq("activo", true)
    .maybeSingle();

  const vars = construirVariables(sub, evento);
  const asunto = renderPlantilla(
    (plantilla as { asunto?: string } | null)?.asunto ?? ASUNTOS_DEFAULT[evento],
    vars,
  );
  const contenidoEmail = renderPlantilla(
    (plantilla as { cuerpo?: string } | null)?.cuerpo || CUERPO_EMAIL_DEFAULT,
    vars,
  );
  const html = envolverEmailServicios(contenidoEmail);

  const destinatarios = await resolverDestinatarios(svc, sub, evento);
  let enviados = 0;
  const errores: string[] = [];

  for (const email of destinatarios) {
    try {
      const respuesta = await resend.emails.send({
        from,
        to: [email],
        subject: asunto,
        html,
      });
      if (respuesta.error) throw new Error(respuesta.error.message);
      enviados += 1;
    } catch (error) {
      errores.push(`${email}: ${String(error)}`);
    }
  }

  const exitoTotal = destinatarios.length > 0 && errores.length === 0;
  await svc
    .from("subscription_notification_logs")
    .update({
      estado: exitoTotal ? "enviado" : enviados > 0 ? "enviado" : "fallido",
      intentos,
      respuesta: `${enviados}/${destinatarios.length}`,
      fecha_enviada: enviados > 0 ? new Date().toISOString() : null,
      error: errores.length ? errores.join(" | ").slice(0, 2000) : null,
      destinatario: destinatarios.join(", ").slice(0, 2000),
      proximo_reintento: exitoTotal ? null : proximoReintento(config, intentos),
    })
    .eq("id", logId);

  return { enviados, fallos: errores.length > 0 ? 1 : 0 };
}

/** Reintentar un log fallido: reconstruye el contenido con el estado actual. */
async function reintentarLog(
  svc: SupabaseClient,
  config: ConfigNotificaciones,
  logId: string,
  _eventosHabilitados: Set<EventoSubscripcion>,
): Promise<{ reenviados: number; enviados: number; fallos: number; mensaje?: string }> {
  const { data: rawLog } = await svc
    .from("subscription_notification_logs")
    .select("*")
    .eq("id", logId)
    .maybeSingle();
  const log = rawLog as unknown as (LogNotificacion & { canal: CanalNotificacion }) | null;
  if (!log) return { reenviados: 0, enviados: 0, fallos: 1, mensaje: "log_no_encontrado" };
  if (log.estado === "enviado")
    return { reenviados: 0, enviados: 0, fallos: 0, mensaje: "ya_enviado" };
  if (!log.subscription_id) {
    return { reenviados: 0, enviados: 0, fallos: 1, mensaje: "log_sin_suscripcion" };
  }

  const { data: rawSub } = await svc
    .from("subscriptions")
    .select(
      `*, subscription_providers(id, nombre), subscription_categories(id, nombre),
       responsable:profiles!responsable_id(full_name, username),
       business_units(id, name)`,
    )
    .eq("id", log.subscription_id)
    .maybeSingle();
  if (!rawSub) {
    return { reenviados: 0, enviados: 0, fallos: 1, mensaje: "suscripcion_no_encontrada" };
  }

  const r = await despacharLog(svc, config, logId, rawSub as Suscripcion, log.evento);
  return { reenviados: 1, enviados: r.enviados, fallos: r.fallos };
}

// ---------------------------------------------------------------------------
// Soporte
// ---------------------------------------------------------------------------
function proximoReintento(config: ConfigNotificaciones, intentos: number): string {
  const ahora = Date.now();
  const esperaMs = Math.min(intentos, 3) * 30 * 60 * 1000; // 30 min, 1 h, 1.5 h
  const siguiente = new Date(ahora + esperaMs).toISOString();
  void config;
  return siguiente;
}

async function resolverRemitente(
  svc: SupabaseClient,
  config: ConfigNotificaciones,
): Promise<string> {
  const env = Deno.env.get("FROM_EMAIL") || "soporte@grupohorizonte.mx";
  if (!config.default_sender_id) return env;
  const { data } = await svc
    .from("subscription_senders")
    .select("direccion")
    .eq("id", config.default_sender_id)
    .eq("activo", true)
    .maybeSingle();
  return (data as { direccion?: string } | null)?.direccion || env;
}

/**
 * Destinatarios por evento: rule recipients → tabla de destinatarios →
 * admins (profiles.username con '@') + responsable del servicio.
 */
async function resolverDestinatarios(
  svc: SupabaseClient,
  sub: Suscripcion,
  evento: EventoSubscripcion,
): Promise<string[]> {
  const emails: string[] = [];

  const { data: rawRecips } = await svc
    .from("subscription_recipients")
    .select("*")
    .eq("activo", true);
  const activos = (rawRecips ?? []) as Array<{
    email: string;
    tipos_evento: EventoSubscripcion[];
    categorias: string[];
  }>;

  for (const r of activos) {
    const eventoOk = r.tipos_evento.length === 0 || r.tipos_evento.includes(evento);
    const catOk =
      r.categorias.length === 0 || (sub.categoria_id && r.categorias.includes(sub.categoria_id));
    if (eventoOk && catOk) emails.push(r.email);
  }

  if (emails.length === 0) {
    const { data: rawAdmins } = await svc
      .from("profiles")
      .select("username")
      .in("role", ["admin", "owner"]);
    ((rawAdmins ?? []) as Array<{ username?: string }>).forEach((a) => {
      if (a.username?.includes("@")) emails.push(a.username);
    });
  }

  const responsable = sub.responsable as { username?: string } | { username?: string }[] | null;
  const emailResponsable =
    Array.isArray(responsable) || responsable === null
      ? Array.isArray(responsable)
        ? responsable[0]?.username
        : undefined
      : responsable.username;
  if (emailResponsable?.includes("@") && !emails.includes(emailResponsable)) {
    emails.push(emailResponsable);
  }

  return [...new Set(emails)];
}

function nombreRelacion(rel: unknown): string {
  if (!rel) return "—";
  if (Array.isArray(rel)) return nombreRelacion(rel[0]);
  const item = rel as { nombre?: string; razon_social?: string } | null;
  return item?.nombre || item?.razon_social || "—";
}

function construirVariables(sub: Suscripcion, evento: EventoSubscripcion): Record<string, string> {
  const base = "https://sistemas.grupohorizonte.mx";
  const diasRestantes = sub.fecha_vencimiento
    ? diasEntre(hoyEnZona(ZONA_DEFAULT), sub.fecha_vencimiento)
    : null;
  const responsable = sub.responsable as { full_name?: string; username?: string } | null;
  const vencimiento = sub.fecha_vencimiento ?? "No definido";
  return {
    nombre: sub.nombre || "—",
    proveedor: nombreRelacion(sub.subscription_providers),
    categoria: nombreRelacion(sub.subscription_categories),
    vencimiento,
    dias_restantes:
      diasRestantes === null
        ? "—"
        : diasRestantes >= 0
          ? String(diasRestantes)
          : `${Math.abs(diasRestantes)} días vencida`,
    importe: `${formatearMoneda(Number(sub.importe) || 0, sub.moneda || "MXN")} (${ETIQUETAS_PERIODICIDAD[sub.periodicidad] ?? sub.periodicidad})`,
    periodicidad: ETIQUETAS_PERIODICIDAD[sub.periodicidad] ?? "—",
    responsable: responsable?.full_name || responsable?.username || "Sin asignar",
    estado: ETIQUETAS_ESTADO[sub.estado],
    evento: ETIQUETAS_EVENTO[evento],
    url: `${base}/servicios/suscripciones/${sub.id}`,
    accion: accionRecomendada(evento, diasRestantes),
  };
}

const ASUNTOS_DEFAULT: Record<EventoSubscripcion, string> = {
  suscripcion_creada: "[ITSM] Nueva suscripción registrada: {{nombre}}",
  proxima_vencer: "[ITSM] Renovación próxima: {{nombre}}",
  vencida: "[ITSM] Servicio vencido: {{nombre}}",
  renovacion_confirmada: "[ITSM] Renovación confirmada: {{nombre}}",
  pago_registrado: "[ITSM] Pago registrado: {{nombre}}",
  pago_pendiente: "[ITSM] Pago pendiente: {{nombre}}",
  pago_vencido: "[ITSM] Pago vencido: {{nombre}}",
  cancelada: "[ITSM] Servicio cancelado: {{nombre}}",
  cambio_proveedor: "[ITSM] Cambio de proveedor: {{nombre}}",
  cambio_importe: "[ITSM] Cambio de importe: {{nombre}}",
  error_notificacion: "[ITSM] Notificación pendiente: {{nombre}}",
};

function construirMensajeSlack(sub: Suscripcion, evento: EventoSubscripcion) {
  const vars = construirVariables(sub, evento);
  return {
    blocks: [
      {
        type: "header",
        text: { type: "plain_text", text: `🔔 ${ETIQUETAS_EVENTO[evento]}: ${sub.nombre}` },
      },
      {
        type: "section",
        fields: [
          { type: "mrkdwn", text: `*Proveedor:*\n${vars.proveedor}` },
          { type: "mrkdwn", text: `*Categoría:*\n${vars.categoria}` },
          { type: "mrkdwn", text: `*Vencimiento:*\n${vars.vencimiento}` },
          { type: "mrkdwn", text: `*Días restantes:*\n${vars.dias_restantes}` },
          { type: "mrkdwn", text: `*Renovación:*\n${vars.importe}` },
          { type: "mrkdwn", text: `*Responsable:*\n${vars.responsable}` },
        ],
      },
      {
        type: "section",
        text: { type: "mrkdwn", text: `> ${vars.accion}` },
      },
      {
        type: "actions",
        elements: [
          {
            type: "button",
            text: { type: "plain_text", text: "Ver registro en el ITSM" },
            url: vars.url,
          },
        ],
      },
    ],
  };
}

/** Aviso de fallos de envío por el otro canal (email fallido → aviso Slack). */
async function notificarErrorEnvio(
  svc: SupabaseClient,
  config: ConfigNotificaciones,
  sub: Suscripcion,
  evento: EventoSubscripcion,
  fechaObjetivo: string,
) {
  if (!config.eventos_activos.includes("error_notificacion") || !config.canal_slack) return;
  const webhook = Deno.env.get("SLACK_WEBHOOK_URL");
  if (!webhook) return;
  const { data: raw } = await svc
    .from("subscription_notification_logs")
    .upsert(
      {
        dedupe_key: buildDedupeKey("error_notificacion", "slack", sub.id, fechaObjetivo),
        subscription_id: sub.id,
        evento: "error_notificacion",
        canal: "slack",
        fecha_objetivo: fechaObjetivo,
        estado: "pendiente",
      },
      { onConflict: "dedupe_key", ignoreDuplicates: true },
    )
    .select()
    .maybeSingle();
  if (!raw) return;
  try {
    const resp = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        construirMensajeSlack(
          {
            ...sub,
            nombre: `Fallo de notificación — revisar centro de notificaciones (${evento})`,
          } as Suscripcion,
          "error_notificacion",
        ),
      ),
    });
    if (resp.ok) {
      await svc
        .from("subscription_notification_logs")
        .update({
          estado: "enviado",
          respuesta: `HTTP ${resp.status}`,
          fecha_enviada: new Date().toISOString(),
          intentos: (raw as { intentos?: number }).intentos ? 1 : 1,
        })
        .eq("id", (raw as { id: string }).id);
    } else {
      await svc
        .from("subscription_notification_logs")
        .update({
          estado: "fallido",
          error: `Slack respondió ${resp.status}`,
          intentos: 1,
          proximo_reintento: proximoReintento(config, 1),
        })
        .eq("id", (raw as { id: string }).id);
    }
  } catch (error) {
    await svc
      .from("subscription_notification_logs")
      .update({
        estado: "fallido",
        error: String(error),
        intentos: 1,
        proximo_reintento: proximoReintento(config, 1),
      })
      .eq("id", (raw as { id: string }).id);
  }
}
