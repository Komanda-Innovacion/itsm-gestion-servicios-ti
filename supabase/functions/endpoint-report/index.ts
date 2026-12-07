import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-device-id, x-device-secret",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function sha256Hex(text: string): Promise<string> {
  const data = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(data)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const MAX_BODY_BYTES = 512 * 1024;
const MIN_INTERVAL_SEC = 15 * 60; // rate-limit blando: 1 reporte / 15 min por endpoint

// POST /endpoint-report — inventario + estado + updates. Auth: x-device-id + x-device-secret.
serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const deviceId = req.headers.get("x-device-id") ?? "";
  const deviceSecret = req.headers.get("x-device-secret") ?? "";
  if (!deviceId || !deviceSecret)
    return json({ error: "Credenciales de dispositivo requeridas" }, 401);

  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) return json({ error: "Payload demasiado grande" }, 413);
    const body = JSON.parse(raw);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: endpoint, error: epErr } = await supabase
      .from("endpoints")
      .select("*")
      .eq("id", deviceId)
      .single();
    if (epErr || !endpoint) return json({ error: "Dispositivo no registrado" }, 401);
    if (endpoint.agent_status === "revoked" || endpoint.agent_status === "disabled") {
      return json({ error: "Dispositivo revocado o deshabilitado" }, 403);
    }

    const { data: secret } = await supabase
      .from("endpoint_secrets")
      .select("*")
      .eq("endpoint_id", deviceId)
      .maybeSingle();
    if (!secret || secret.revoked) return json({ error: "Credencial inválida" }, 401);
    const ok = (await sha256Hex(deviceSecret)) === secret.secret_hash;
    if (!ok) {
      await supabase
        .from("endpoint_secrets")
        .update({ fail_count: (secret.fail_count ?? 0) + 1 })
        .eq("endpoint_id", deviceId);
      return json({ error: "Credencial inválida" }, 401);
    }

    // Rate limit
    if (endpoint.last_seen_at) {
      const secs = (Date.now() - new Date(endpoint.last_seen_at).getTime()) / 1000;
      if (secs < MIN_INTERVAL_SEC && body.force !== true) {
        return json({
          ok: true,
          throttled: true,
          retry_after_sec: Math.ceil(MIN_INTERVAL_SEC - secs),
        });
      }
    }

    const now = new Date().toISOString();
    const inv = body.inventory ?? {};
    const state = body.state ?? {};
    const drives: Array<Record<string, unknown>> = Array.isArray(body.drives)
      ? body.drives.slice(0, 24)
      : [];
    // Defensa: si el agente envía un solo objeto en vez de arreglo, envolverlo
    const rawUpdates = Array.isArray(body.updates)
      ? body.updates
      : body.updates
        ? [body.updates]
        : [];
    const updates: Array<Record<string, unknown>> = rawUpdates.slice(0, 300);

    // Detección de cambio de hardware (para regla HW_CHANGE)
    const hwSig = JSON.stringify({
      cpu: inv.cpu_model ?? endpoint.cpu_model,
      ram: inv.ram_total_mb ?? endpoint.ram_total_mb,
      m: inv.model ?? endpoint.model,
    });
    const prevSig = JSON.stringify({
      cpu: endpoint.cpu_model,
      ram: endpoint.ram_total_mb,
      m: endpoint.model,
    });
    const hwChanged = endpoint.cpu_model != null && hwSig !== prevSig;

    const minFree = drives.length
      ? Math.min(
          ...drives.map((d) => {
            const t = Number(d.total_gb ?? 0),
              f = Number(d.free_gb ?? 0);
            return t > 0 ? (f / t) * 100 : 100;
          }),
        )
      : (endpoint.min_free_pct ?? null);

    const pendingCount = updates.filter((u) => (u.install_state ?? "pending") === "pending").length;
    const criticalCount = updates.filter(
      (u) =>
        (u.install_state ?? "pending") === "pending" &&
        /critical|crític|security|seguridad/i.test(
          String(u.classification ?? "") + String(u.severity ?? ""),
        ),
    ).length;
    const failedCount = updates.filter((u) => u.install_state === "failed").length;

    await supabase
      .from("endpoints")
      .update({
        hostname: String(inv.hostname ?? endpoint.hostname).slice(0, 128),
        manufacturer: inv.manufacturer
          ? String(inv.manufacturer).slice(0, 128)
          : endpoint.manufacturer,
        model: inv.model ? String(inv.model).slice(0, 128) : endpoint.model,
        system_uuid: inv.system_uuid ?? endpoint.system_uuid,
        serial_number: inv.serial_number ?? endpoint.serial_number,
        domain_workgroup: inv.domain_workgroup
          ? String(inv.domain_workgroup).slice(0, 128)
          : endpoint.domain_workgroup,
        os_name: inv.os_name ?? endpoint.os_name,
        os_edition: inv.os_edition ?? endpoint.os_edition,
        os_version: inv.os_version ?? endpoint.os_version,
        os_build: inv.os_build ?? endpoint.os_build,
        os_arch: inv.os_arch ?? endpoint.os_arch,
        device_type: inv.device_type ?? endpoint.device_type,
        cpu_model: inv.cpu_model ?? endpoint.cpu_model,
        cpu_cores: inv.cpu_cores ?? endpoint.cpu_cores,
        cpu_threads: inv.cpu_threads ?? endpoint.cpu_threads,
        ram_total_mb: inv.ram_total_mb ?? endpoint.ram_total_mb,
        ram_free_mb: inv.ram_free_mb ?? endpoint.ram_free_mb,
        bios_manufacturer: inv.bios_manufacturer ?? endpoint.bios_manufacturer,
        bios_version: inv.bios_version ?? endpoint.bios_version,
        agent_version: body.agent_version ?? endpoint.agent_version,
        last_seen_at: now,
        last_collection_at: body.collected_at ?? now,
        last_boot_at: state.last_boot_at ?? endpoint.last_boot_at,
        pending_updates_count: pendingCount,
        critical_updates_count: criticalCount,
        failed_updates_count: failedCount,
        reboot_pending: Boolean(state.reboot_pending ?? endpoint.reboot_pending),
        min_free_pct: minFree,
        comm_status: "ok",
      })
      .eq("id", deviceId);

    // Drives (upsert)
    for (const d of drives) {
      const letter = String(d.drive_letter ?? "").slice(0, 8);
      if (!letter) continue;
      const total = Number(d.total_gb ?? 0),
        free = Number(d.free_gb ?? 0);
      await supabase.from("endpoint_drives").upsert(
        {
          endpoint_id: deviceId,
          drive_letter: letter,
          label: d.label ? String(d.label).slice(0, 64) : null,
          total_gb: isFinite(total) ? total : null,
          free_gb: isFinite(free) ? free : null,
          used_pct: total > 0 ? ((total - free) / total) * 100 : null,
          drive_type: d.drive_type ? String(d.drive_type).slice(0, 32) : null,
          reported_at: now,
        },
        { onConflict: "endpoint_id,drive_letter" },
      );
    }

    // Updates: upsert por (endpoint, kb, update_id); registra intentos fallidos/instalados
    for (const u of updates) {
      const kb = u.kb ? String(u.kb).slice(0, 32) : null;
      const updateId = u.update_id ? String(u.update_id).slice(0, 128) : null;
      if (!kb && !updateId) continue;
      const state2 = String(u.install_state ?? "pending");
      const { data: existing } = await supabase
        .from("endpoint_updates")
        .select("id,install_state")
        .eq("endpoint_id", deviceId)
        .eq("kb", kb ?? "")
        .eq("update_id", updateId ?? "")
        .maybeSingle();
      if (existing) {
        await supabase
          .from("endpoint_updates")
          .update({
            title: String(u.title ?? "Actualización").slice(0, 512),
            description: u.description ? String(u.description).slice(0, 2000) : null,
            classification: u.classification ? String(u.classification).slice(0, 64) : null,
            severity: u.severity ? String(u.severity).slice(0, 32) : null,
            published_at: u.published_at ?? null,
            install_state: state2,
            install_error: u.install_error ? String(u.install_error).slice(0, 1000) : null,
            last_attempt_at:
              u.last_attempt_at ?? (state2 === "failed" || state2 === "installed" ? now : null),
            reboot_required: Boolean(u.reboot_required ?? false),
            installed_at: state2 === "installed" ? (u.installed_at ?? now) : null,
          })
          .eq("id", existing.id);
        if ((state2 === "failed" || state2 === "installed") && existing.install_state !== state2) {
          await supabase.from("endpoint_update_attempts").insert({
            endpoint_id: deviceId,
            kb,
            update_id: updateId,
            attempted_at: now,
            result: state2 === "installed" ? "installed" : "failed",
            error_code: u.error_code ? String(u.error_code).slice(0, 64) : null,
            error_message: u.install_error ? String(u.install_error).slice(0, 1000) : null,
            reboot_required: Boolean(u.reboot_required ?? false),
          });
        }
      } else {
        await supabase.from("endpoint_updates").insert({
          endpoint_id: deviceId,
          kb,
          update_id: updateId,
          title: String(u.title ?? "Actualización").slice(0, 512),
          description: u.description ? String(u.description).slice(0, 2000) : null,
          classification: u.classification ? String(u.classification).slice(0, 64) : null,
          severity: u.severity ? String(u.severity).slice(0, 32) : null,
          published_at: u.published_at ?? null,
          detected_at: now,
          install_state: state2,
          install_error: u.install_error ? String(u.install_error).slice(0, 1000) : null,
          last_attempt_at: u.last_attempt_at ?? null,
          reboot_required: Boolean(u.reboot_required ?? false),
          installed_at: state2 === "installed" ? (u.installed_at ?? now) : null,
        });
        await supabase.from("endpoint_update_attempts").insert({
          endpoint_id: deviceId,
          kb,
          update_id: updateId,
          attempted_at: now,
          result: "detected",
          reboot_required: Boolean(u.reboot_required ?? false),
        });
      }
    }

    // Heartbeat siempre; disk solo si cambió >1pt o bajo umbral; reboot/hw solo en cambio
    await supabase.from("endpoint_measurements").insert({
      endpoint_id: deviceId,
      measured_at: now,
      kind: "heartbeat",
      payload: {
        agent_version: body.agent_version ?? null,
        pending: pendingCount,
        reboot_pending: Boolean(state.reboot_pending),
      },
    });
    if (hwChanged) {
      await supabase.from("endpoint_measurements").insert({
        endpoint_id: deviceId,
        measured_at: now,
        kind: "hardware_change",
        payload: { before: prevSig, after: hwSig },
      });
    }
    if (state.last_boot_at && state.last_boot_at !== endpoint.last_boot_at) {
      await supabase.from("endpoint_measurements").insert({
        endpoint_id: deviceId,
        measured_at: now,
        kind: "reboot",
        payload: { boot_at: state.last_boot_at },
      });
    }
    if (typeof body.agent_error === "string" && body.agent_error.length > 0) {
      await supabase.from("endpoint_rule_executions").insert({
        rule_code: "AGENT_ERROR",
        endpoint_id: deviceId,
        condition_summary: "Error reportado por el agente",
        action: "error",
        detail: body.agent_error.slice(0, 2000),
        success: false,
      });
    }

    await supabase
      .from("endpoint_secrets")
      .update({ last_used_at: now, fail_count: 0 })
      .eq("endpoint_id", deviceId);

    return json({ ok: true, endpoint_id: deviceId, hw_changed: hwChanged });
  } catch (e) {
    console.error("endpoint-report:", e);
    return json({ error: "Error interno" }, 500);
  }
});
