// Backfill puntual: extrae imágenes inline de tickets.description_html históricos a Cloudinary.
// Reescribe historial — SIN backfill por defecto (decisión del proyecto: solo flujo nuevo).
// Si algún día se autoriza, ejecutar por lotes fuera de horario pico y con dry_run primero.
//
// Invocación (requiere service_role key en header `apikey`):
//   curl -X POST https://<ref>.supabase.co/functions/v1/migrate-ticket-html-to-cloudinary \
//     -H "apikey: $SERVICE_ROLE_KEY" -H "Content-Type: application/json" \
//     -d '{"limit": 5, "offset": 0, "dry_run": true, "min_bytes": 512000}'
//
// Parámetros: limit (default 10, max 50), offset (default 0),
//   dry_run (default true — solo reporta tamaños), min_bytes (default 512000).
// Tras el backfill, correr en SQL Editor: VACUUM (FULL, VERBOSE FALSE) tickets;
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { slimTicketHtml } from "../_shared/slim-html.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  }

  // Guard: solo service_role puede reescribir historial
  if (req.headers.get("apikey") !== Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const limit = Math.min(Number(body.limit) || 10, 50);
    const offset = Number(body.offset) || 0;
    const dryRun = body.dry_run !== false;
    const minBytes = Number(body.min_bytes) || 512000;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // Trae candidatos por tamaño aprox (length en cliente) — paginado por created_at
    const { data: tickets, error } = await supabase
      .from("tickets")
      .select("id, ticket_number, description_html, created_at")
      .not("description_html", "is", null)
      .order("created_at", { ascending: true })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    const results: any[] = [];
    for (const t of tickets || []) {
      const html: string = t.description_html || "";
      const size = html.length;
      if (size < minBytes) {
        results.push({ ticket_number: t.ticket_number, size, skipped: "under min_bytes" });
        continue;
      }
      if (dryRun) {
        const dataUris = (html.match(/src=(["'])data:/gi) || []).length;
        results.push({
          ticket_number: t.ticket_number,
          size,
          data_uris: dataUris,
          skipped: "dry_run",
        });
        continue;
      }
      const slim = await slimTicketHtml(supabase, t.id, html);
      if (slim.changed) {
        const { error: upErr } = await supabase
          .from("tickets")
          .update({ description_html: slim.html })
          .eq("id", t.id);
        results.push({
          ticket_number: t.ticket_number,
          before: size,
          after: slim.html.length,
          inline_images: slim.inlineCount,
          error: upErr?.message || null,
        });
      } else {
        results.push({ ticket_number: t.ticket_number, size, skipped: "no change" });
      }
    }

    return new Response(JSON.stringify({ success: true, dry_run: dryRun, results }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("Backfill error:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
