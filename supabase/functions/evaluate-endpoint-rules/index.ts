import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function cmpVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number),
    pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

// Mapa business_unit_id -> client_id para asignar cliente a los tickets automáticos.
// Se llena al inicio de cada invocación; en cada isolate solo se rellena una vez.
const CLIENT_BY_BU = new Map<string, string>();

async function logExec(supabase: any, row: Record<string, unknown>) {
  await supabase.from("endpoint_rule_executions").insert(row);
}

// POST /evaluate-endpoint-rules — invocada por pg_cron o manualmente con service key.
// Evalúa reglas habilitadas, abre alertas agrupadas por (endpoint, regla) y crea/actualiza
// tickets con correlation_key, respetando persistencia y deduplicación.
serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Autorización: solo llamadas con service_role (pg_cron / admin). verify_jwt=false,
  // así que exigimos la service key explícita.
  const auth = req.headers.get("authorization") ?? "";
  if (auth !== `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`) {
    return json({ error: "No autorizado" }, 401);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const results: Array<Record<string, unknown>> = [];

  // Marcar staleness de comunicación (nunca presentar datos viejos como actuales)
  try {
    const staleCut = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const offCut = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
    await supabase
      .from("endpoints")
      .update({ comm_status: "stale" })
      .neq("agent_status", "revoked")
      .lt("last_seen_at", staleCut)
      .gte("last_seen_at", offCut)
      .neq("comm_status", "stale");
    await supabase
      .from("endpoints")
      .update({ comm_status: "offline" })
      .neq("agent_status", "revoked")
      .lt("last_seen_at", offCut)
      .neq("comm_status", "offline");
  } catch (e) {
    console.error("staleness update:", e);
  }

  try {
    const { data: rules } = await supabase.from("endpoint_rules").select("*").eq("enabled", true);
    if (!rules?.length) return json({ ok: true, evaluated: 0, results });

    // Categoría fallback para tickets automáticos
    const { data: cat } = await supabase
      .from("ticket_categories")
      .select("id")
      .ilike("name", "%soporte%")
      .limit(1)
      .maybeSingle();
    const fallbackCategory = cat?.id ?? rules[0]?.category_id ?? null;

    // Precargar clientes por unidad de negocio para asignar cliente a tickets automáticos.
    // Si hay varios clientes en la misma BU se toma el más antiguo (primero por created_at).
    CLIENT_BY_BU.clear();
    try {
      const { data: clients } = await supabase
        .from("helpdesk_clients")
        .select("id, business_unit_id, created_at")
        .order("created_at", { ascending: true });
      for (const c of clients ?? []) {
        if (c.business_unit_id && !CLIENT_BY_BU.has(c.business_unit_id)) {
          CLIENT_BY_BU.set(c.business_unit_id, c.id);
        }
      }
    } catch (e) {
      console.error("carga de clientes por BU:", e);
    }

    for (const rule of rules) {
      try {
        if (rule.rule_code === "OFFLINE") {
          const hours = Number(rule.threshold_json?.offline_hours ?? 48);
          const cutoff = new Date(Date.now() - hours * 3600 * 1000).toISOString();
          const { data: eps } = await supabase
            .from("endpoints")
            .select("id,hostname,serial_number,os_name,business_unit_id,last_seen_at")
            .neq("agent_status", "revoked")
            .lt("last_seen_at", cutoff)
            .limit(200);
          for (const ep of eps ?? []) {
            results.push(
              await handleCondition(
                supabase,
                rule,
                ep,
                {
                  summary: `Sin comunicación desde ${ep.last_seen_at}`,
                  observed: String(ep.last_seen_at),
                  threshold: `>${hours}h sin reportar`,
                },
                fallbackCategory,
              ),
            );
          }
        } else if (rule.rule_code === "LOW_DISK") {
          const minFree = Number(rule.threshold_json?.min_free_pct ?? 10);
          const { data: eps } = await supabase
            .from("endpoints")
            .select("id,hostname,serial_number,os_name,business_unit_id,min_free_pct")
            .neq("agent_status", "revoked")
            .lt("min_free_pct", minFree)
            .limit(200);
          for (const ep of eps ?? []) {
            results.push(
              await handleCondition(
                supabase,
                rule,
                ep,
                {
                  summary: `Espacio libre ${Number(ep.min_free_pct).toFixed(1)}% < ${minFree}%`,
                  observed: `${Number(ep.min_free_pct).toFixed(1)}% libre`,
                  threshold: `${minFree}%`,
                },
                fallbackCategory,
              ),
            );
          }
        } else if (rule.rule_code === "REBOOT_OVERDUE") {
          const maxH = Number(rule.threshold_json?.max_hours ?? 72);
          const { data: eps } = await supabase
            .from("endpoints")
            .select("id,hostname,serial_number,os_name,business_unit_id,last_boot_at")
            .eq("reboot_pending", true)
            .neq("agent_status", "revoked")
            .limit(200);
          for (const ep of eps ?? []) {
            const ageH = ep.last_boot_at
              ? (Date.now() - new Date(ep.last_boot_at).getTime()) / 3600000
              : 9999;
            if (ageH < maxH) continue;
            results.push(
              await handleCondition(
                supabase,
                rule,
                ep,
                {
                  summary: `Reinicio pendiente, uptime ${Math.round(ageH)}h > ${maxH}h`,
                  observed: `${Math.round(ageH)}h`,
                  threshold: `${maxH}h`,
                },
                fallbackCategory,
              ),
            );
          }
        } else if (rule.rule_code === "INSTALL_FAIL_REPEAT") {
          const minF = Number(rule.threshold_json?.min_failures ?? 3);
          const { data: eps } = await supabase
            .from("endpoints")
            .select("id,hostname,serial_number,os_name,business_unit_id,failed_updates_count")
            .neq("agent_status", "revoked")
            .gte("failed_updates_count", minF)
            .limit(200);
          for (const ep of eps ?? []) {
            results.push(
              await handleCondition(
                supabase,
                rule,
                ep,
                {
                  summary: `${ep.failed_updates_count} actualizaciones con error`,
                  observed: String(ep.failed_updates_count),
                  threshold: `>=${minF} fallos`,
                },
                fallbackCategory,
              ),
            );
          }
        } else if (rule.rule_code === "SEC_UPDATE_OVERDUE") {
          const maxDays = Number(rule.threshold_json?.max_age_days ?? 14);
          const cutoff = new Date(Date.now() - maxDays * 86400 * 1000).toISOString();
          const { data: stale } = await supabase
            .from("endpoint_updates")
            .select(
              "endpoint_id,endpoints!inner(id,hostname,serial_number,os_name,business_unit_id),detected_at,title,kb",
            )
            .eq("install_state", "pending")
            .lt("detected_at", cutoff)
            .or(
              "classification.ilike.%secur%,classification.ilike.%segur%,classification.ilike.%critic%,severity.ilike.%critic%",
            )
            .limit(200);
          const seen = new Set<string>();
          for (const row of stale ?? []) {
            const ep: any = (row as any).endpoints;
            if (!ep || seen.has(ep.id)) continue;
            seen.add(ep.id);
            results.push(
              await handleCondition(
                supabase,
                rule,
                ep,
                {
                  summary: `KB ${row.kb ?? "?"} pendiente desde ${row.detected_at}: ${row.title}`,
                  observed: String(row.detected_at),
                  threshold: `>${maxDays} días`,
                },
                fallbackCategory,
              ),
            );
          }
        } else if (rule.rule_code === "AGENT_OUTDATED") {
          const minV = String(rule.threshold_json?.min_version ?? "1.0.0");
          const { data: eps } = await supabase
            .from("endpoints")
            .select("id,hostname,serial_number,os_name,business_unit_id,agent_version")
            .neq("agent_status", "revoked")
            .limit(500);
          for (const ep of eps ?? []) {
            if (!ep.agent_version || cmpVersions(ep.agent_version, minV) >= 0) continue;
            results.push(
              await handleCondition(
                supabase,
                rule,
                ep,
                {
                  summary: `Agente ${ep.agent_version} < mínima ${minV}`,
                  observed: ep.agent_version,
                  threshold: minV,
                },
                fallbackCategory,
              ),
            );
          }
        } else if (rule.rule_code === "HW_CHANGE") {
          const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
          const { data: meas } = await supabase
            .from("endpoint_measurements")
            .select(
              "endpoint_id,endpoints!inner(id,hostname,serial_number,os_name,business_unit_id),payload",
            )
            .eq("kind", "hardware_change")
            .gte("measured_at", since)
            .limit(200);
          for (const m of meas ?? []) {
            const ep: any = (m as any).endpoints;
            results.push(
              await handleCondition(
                supabase,
                rule,
                ep,
                {
                  summary: "Cambio de hardware detectado (solo alerta, sin ticket)",
                  observed: JSON.stringify(m.payload).slice(0, 200),
                  threshold: "validación manual",
                },
                fallbackCategory,
              ),
            );
          }
        }

        // Auto-resolución: si la condición desapareció, resolver alerta abierta (sin cerrar ticket a ciegas:
        // se agrega comentario de verificación y solo se cierra si la política del ticket lo permite).
        await autoResolve(supabase, rule);
      } catch (e) {
        await logExec(supabase, {
          rule_code: rule.rule_code,
          condition_summary: "Error evaluando regla",
          action: "error",
          detail: String(e).slice(0, 2000),
          success: false,
        });
        results.push({ rule: rule.rule_code, action: "error" });
      }
    }

    return json({ ok: true, evaluated: rules.length, results });
  } catch (e) {
    console.error("evaluate-endpoint-rules:", e);
    return json({ error: "Error interno" }, 500);
  }
});

async function handleCondition(
  supabase: any,
  rule: any,
  ep: any,
  cond: { summary: string; observed: string; threshold: string },
  fallbackCategory: string | null,
) {
  const correlationKey = `${ep.id}:${rule.rule_code}`;
  const now = new Date().toISOString();

  // Persistencia: no actuar hasta que la condición cumpla persistence_minutes
  const { data: existing } = await supabase
    .from("endpoint_alerts")
    .select("*")
    .eq("correlation_key", correlationKey)
    .eq("status", "open")
    .maybeSingle();
  if (!rule.immediate_security && rule.persistence_minutes > 0) {
    const firstSeen = existing ? new Date(existing.first_seen_at).getTime() : Date.now();
    if (!existing) {
      await supabase.from("endpoint_alerts").insert({
        endpoint_id: ep.id,
        rule_code: rule.rule_code,
        severity: rule.severity,
        observed_value: cond.observed,
        threshold_value: cond.threshold,
        correlation_key: correlationKey,
      });
      await logExec(supabase, {
        rule_code: rule.rule_code,
        endpoint_id: ep.id,
        condition_summary: cond.summary + " (en persistencia)",
        action: "alert_opened",
        detail: `A la espera de ${rule.persistence_minutes} min`,
        success: true,
      });
      return { rule: rule.rule_code, endpoint: ep.hostname, action: "alert_opened_pending" };
    }
    const elapsedMin = (Date.now() - firstSeen) / 60000;
    if (elapsedMin < rule.persistence_minutes) {
      await supabase
        .from("endpoint_alerts")
        .update({ last_seen_at: now, observed_value: cond.observed })
        .eq("id", existing.id);
      return { rule: rule.rule_code, endpoint: ep.hostname, action: "skipped_dedup" };
    }
    await supabase
      .from("endpoint_alerts")
      .update({ last_seen_at: now, observed_value: cond.observed })
      .eq("id", existing.id);
  } else if (!existing) {
    await supabase.from("endpoint_alerts").insert({
      endpoint_id: ep.id,
      rule_code: rule.rule_code,
      severity: rule.severity,
      observed_value: cond.observed,
      threshold_value: cond.threshold,
      correlation_key: correlationKey,
    });
  }

  if (!rule.auto_ticket) {
    await logExec(supabase, {
      rule_code: rule.rule_code,
      endpoint_id: ep.id,
      condition_summary: cond.summary,
      action: "alert_opened",
      detail: "Regla sin auto-ticket",
      success: true,
    });
    return { rule: rule.rule_code, endpoint: ep.hostname, action: "alert_only" };
  }

  // Deduplicación: si ya hay ticket abierto con la misma correlation_key, actualizarlo
  const { data: openTicket } = await supabase
    .from("tickets")
    .select("id,ticket_number")
    .ilike("description", `%[endpoint:${ep.id}][rule:${rule.rule_code}]%`)
    .neq("status", "cerrado")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const link = `/endpoints/${ep.id}`;
  const desc =
    `[endpoint:${ep.id}][rule:${rule.rule_code}]\n` +
    `Equipo: ${ep.hostname} | Serie: ${ep.serial_number ?? "desconocido"} | SO: ${ep.os_name ?? "desconocido"}\n` +
    `Evento: ${cond.summary}\nValor observado: ${cond.observed} | Umbral: ${cond.threshold}\n` +
    `Ficha del endpoint: ${link}`;

  if (openTicket) {
    await supabase.from("ticket_comments").insert({
      ticket_id: openTicket.id,
      comment: `Actualización automática [${rule.rule_code}]: ${cond.summary} (${now})`,
      is_internal: true,
    });
    await logExec(supabase, {
      rule_code: rule.rule_code,
      endpoint_id: ep.id,
      condition_summary: cond.summary,
      action: "ticket_updated",
      ticket_id: openTicket.id,
      detail: openTicket.ticket_number,
      success: true,
    });
    return {
      rule: rule.rule_code,
      endpoint: ep.hostname,
      action: "ticket_updated",
      ticket: openTicket.ticket_number,
    };
  }

  // Cliente: se deriva de la unidad de negocio del endpoint (helpdesk_clients.business_unit_id).
  const clienteId =
    ep.business_unit_id != null ? (CLIENT_BY_BU.get(ep.business_unit_id) ?? null) : null;

  const { data: ticket, error } = await supabase
    .from("tickets")
    .insert({
      title: `[Endpoints/${rule.rule_code}] ${ep.hostname}: ${cond.summary}`.slice(0, 200),
      description: desc,
      status: "nuevo",
      priority: rule.ticket_priority ?? "media",
      category_id: rule.category_id ?? fallbackCategory,
      client_id: clienteId,
      assigned_to: rule.assign_to ?? null,
    })
    .select("id,ticket_number")
    .single();

  if (error || !ticket) {
    await logExec(supabase, {
      rule_code: rule.rule_code,
      endpoint_id: ep.id,
      condition_summary: cond.summary,
      action: "error",
      detail: error?.message ?? "No se pudo crear el ticket",
      success: false,
    });
    return { rule: rule.rule_code, endpoint: ep.hostname, action: "error" };
  }
  await supabase
    .from("endpoint_alerts")
    .update({ ticket_id: ticket.id })
    .eq("correlation_key", correlationKey)
    .eq("status", "open");
  await logExec(supabase, {
    rule_code: rule.rule_code,
    endpoint_id: ep.id,
    condition_summary: cond.summary,
    action: "ticket_created",
    ticket_id: ticket.id,
    detail:
      ticket.ticket_number +
      (clienteId ? "" : " · sin cliente: endpoint sin unidad de negocio o BU sin cliente"),
    success: true,
  });
  return {
    rule: rule.rule_code,
    endpoint: ep.hostname,
    action: "ticket_created",
    ticket: ticket.ticket_number,
  };
}

async function autoResolve(supabase: any, rule: any) {
  // Marca resolved las alertas abiertas cuya condición ya no aplica (heurística por regla).
  // El ticket asociado recibe un comentario de verificación; no se cierra automáticamente
  // salvo que ya esté resuelto por un técnico (respeto a políticas del Help Desk).
  const { data: open } = await supabase
    .from("endpoint_alerts")
    .select("id,endpoint_id,ticket_id,correlation_key")
    .eq("rule_code", rule.rule_code)
    .eq("status", "open")
    .limit(200);
  if (!open?.length) return;
  for (const a of open) {
    const { data: ep } = await supabase
      .from("endpoints")
      .select("*")
      .eq("id", a.endpoint_id)
      .maybeSingle();
    if (!ep) continue;
    let healthy = false;
    if (rule.rule_code === "LOW_DISK")
      healthy = Number(ep.min_free_pct ?? 0) >= Number(rule.threshold_json?.min_free_pct ?? 10);
    else if (rule.rule_code === "OFFLINE") {
      const h = (Date.now() - new Date(ep.last_seen_at ?? 0).getTime()) / 3600000;
      healthy = h < Number(rule.threshold_json?.offline_hours ?? 48);
    } else if (rule.rule_code === "REBOOT_OVERDUE") healthy = !ep.reboot_pending;
    else if (rule.rule_code === "INSTALL_FAIL_REPEAT")
      healthy =
        Number(ep.failed_updates_count ?? 0) < Number(rule.threshold_json?.min_failures ?? 3);
    else if (rule.rule_code === "AGENT_OUTDATED") healthy = !ep.agent_version;
    if (!healthy) continue;
    await supabase
      .from("endpoint_alerts")
      .update({ status: "resolved", resolved_at: new Date().toISOString() })
      .eq("id", a.id);
    if (a.ticket_id) {
      await supabase.from("ticket_comments").insert({
        ticket_id: a.ticket_id,
        comment: `Verificación automática [${rule.rule_code}]: la condición desapareció en el endpoint. Validar antes de cerrar.`,
        is_internal: true,
      });
    }
    await logExec(supabase, {
      rule_code: rule.rule_code,
      endpoint_id: a.endpoint_id,
      condition_summary: "Condición normalizada",
      action: "ticket_resolved",
      ticket_id: a.ticket_id,
      detail: "Alerta resuelta; ticket pendiente de validación humana",
      success: true,
    });
  }
}
