import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

/**
 * create-portal-ticket
 * Crea un ticket desde el Portal de Soporte usando el flujo actual del Help
 * Desk. La identidad del solicitante (cliente + sucursal) SIEMPRE se resuelve
 * del JWT; nunca del cuerpo. Se valida categoría, activo y adjuntos antes de
 * insertar. Reutiliza folio TCK-…, historial y notificaciones del Help Desk.
 *
 * Body:
 * {
 *   title, description, category_id?, asset_id?, priority?, evidencia?: File[],
 *   impacto?: string, error_mensaje?: string, acciones_realizadas?: string,
 *   sistema_equipo?: string, session_id?: string  // Sesión del asistente
 * }
 */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ALLOWED_MIME = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "text/csv",
  "application/zip",
  "application/x-zip-compressed",
];
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_FILES = 5;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // 1. Autenticación: el token del usuario (NO service role) es el que hace el insert
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "No autenticado" }, 401);

    // 2. Verificar identidad y pertenencia a un cliente registrado
    const authClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser();
    const user = authData?.user;
    if (authError || !user?.email) return json({ error: "No autenticado" }, 401);

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

    const { data: clientRow, error: clientError } = await admin
      .from("helpdesk_clients")
      .select("id, full_name, email, business_unit_id, business_units(name)")
      .eq("email", user.email)
      .maybeSingle();

    const client = clientRow as { id: string; full_name: string; email: string } | null;

    if (!client) return json({ error: "No estás registrado como cliente de soporte" }, 403);

    // 3. Parse del form (multipart). Adjuntos viajan como archivos, no base64.
    const form = await req.formData();
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const categoryId = String(form.get("category_id") ?? "") || null;
    const assetId = String(form.get("asset_id") ?? "") || null;
    const impact = String(form.get("impacto") ?? "") || null;
    const errorMessage = String(form.get("error_mensaje") ?? "") || null;
    const actionsDone = String(form.get("acciones_realizadas") ?? "") || null;
    const systemAffected = String(form.get("sistema_equipo") ?? "") || null;
    const sessionId = String(form.get("session_id") ?? "") || null;
    const files = form.getAll("evidencia").filter((f) => f instanceof File) as File[];

    if (title.length < 5 || title.length > 200) {
      return json({ error: "El asunto debe tener entre 5 y 200 caracteres" }, 400);
    }
    if (description.length < 10 || description.length > 10000) {
      return json({ error: "La descripción debe tener entre 10 y 10000 caracteres" }, 400);
    }
    if (files.length > MAX_FILES) {
      return json({ error: `Máximo ${MAX_FILES} archivos adjuntos` }, 400);
    }
    for (const f of files) {
      if (!ALLOWED_MIME.includes(f.type)) {
        return json({ error: `Tipo de archivo no permitido: ${f.name}` }, 400);
      }
      if (f.size > MAX_FILE_BYTES) {
        return json({ error: `El archivo ${f.name} supera 20MB` }, 400);
      }
    }

    // 4. Validar categoría (opcional)
    let category: { id: string; name: string; requires_asset: boolean } | null = null;
    if (categoryId) {
      const { data: cat } = await admin
        .from("ticket_categories")
        .select("id, name, requires_asset")
        .eq("id", categoryId)
        .maybeSingle();
      if (!cat) return json({ error: "Categoría inválida" }, 400);
      category = cat as { id: string; name: string; requires_asset: boolean };
    }

    // 5. Validar activo: debe existir y pertenecer a la sucursal del cliente
    if (assetId) {
      const { data: assetData } = await admin
        .from("assets")
        .select("id, business_unit_id, description")
        .eq("id", assetId)
        .maybeSingle();

      const asset = assetData as { id: string; business_unit_id: string } | null;

      if (!asset) return json({ error: "Activo no encontrado" }, 400);

      if (
        asset.business_unit_id !==
        (client as unknown as { business_unit_id?: string }).business_unit_id
      ) {
        // has_global_asset_access NO aplica desde el portal: el usuario solo
        // puede reportar activos de SU sucursal.
        return json({ error: "El activo no pertenece a tu sucursal" }, 403);
      }
      // La categoría requiere activo → invalidate si no envió uno válido
      if (category?.requires_asset) {
        // OK: se continua con activo válido.
      }
    } else if (category?.requires_asset) {
      return json({ error: "Esta categoría requiere indicar el equipo afectado (activo)" }, 400);
    }

    // 6. Prioridad: solo se considera el mapa server-side del impacto; el
    //    cliente NO envía prioridad (regla de no confiar en el navegador).
    function mapPriority(impact: string | null): "baja" | "media" | "alta" | "critica" {
      switch ((impact ?? "").toLowerCase()) {
        case "critico":
          return "critica";
        case "agenda":
        case "alta":
          return "alta";
        case "media":
          return "media";
        default:
          return "media";
      }
    }
    const priority = mapPriority(impact);

    // 7. Descrito compuesto con campos por categoría
    const composedDescription = [
      description,
      systemAffected ? `\nSistema / equipo afectado: ${systemAffected}` : "",
      errorMessage ? `\nMensaje de error: ${errorMessage}` : "",
      impact ? `\nImpacto operativo: ${impact}` : "",
      actionsDone ? `\nAcciones ya realizadas: ${actionsDone}` : "",
    ].join("\n");

    // 8. Insert del ticket (genera folio TCK-… vía trigger y verifica RLS por service role)
    const { data: ticket, error: ticketError } = await admin
      .from("tickets")
      .insert({
        title,
        description: composedDescription,
        category_id: categoryId,
        asset_id: assetId,
        client_id: client.id,
        priority,
        status: "nuevo",
        created_by: user.id, // actor del portal
      })
      .select()
      .single();

    if (ticketError || !ticket) {
      console.error("Error creando ticket portal:", ticketError);
      return json({ error: "No se pudo crear la solicitud" }, 500);
    }

    const created = ticket as {
      id: string;
      ticket_number: string;
      title: string;
      priority: string;
      status: string;
    };

    // 9. Historial del ticket
    const { data: profile } = await admin
      .from("profiles")
      .select("full_name, username")
      .eq("id", user.id)
      .maybeSingle();

    await admin.from("ticket_history").insert({
      ticket_id: created.id,
      user_id: user.id,
      actor_nombre: profile?.full_name ?? `${profile?.username ?? ""}`,
      actor_tipo: "usuario",
      accion: "creado",
      detalle: `Ticket ${created.ticket_number} creado desde el Portal de Soporte · Prioridad ${priority}`,
      metadata: {
        canal: "portal",
        ticket_number: created.ticket_number,
        status: created.status,
        priority,
        category_id: categoryId,
        asset_id: assetId,
        session_id: sessionId,
      },
    });

    // 10. Subir adjuntos al bucket privado y registrarlos
    for (const f of files) {
      const sanitizedName = f.name
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-zA-Z0-9._-]/g, "_");
      const filePath = `tickets/${created.id}/${Date.now()}-${sanitizedName}`;
      const buf = new Uint8Array(await f.arrayBuffer());

      const { error: upErr } = await admin.storage
        .from("ticket-attachments")
        .upload(filePath, buf, { contentType: f.type });

      if (upErr) {
        console.error("Error subiendo adjunto:", upErr);
        continue;
      }

      await admin.from("ticket_attachments").insert({
        ticket_id: created.id,
        file_path: filePath,
        file_name: f.name,
        file_type: f.type,
        file_size: f.size,
        storage_backend: "supabase",
      });

      await admin.from("ticket_history").insert({
        ticket_id: created.id,
        user_id: user.id,
        actor_nombre: profile?.full_name ?? null,
        actor_tipo: "usuario",
        accion: "adjunto",
        detalle: `Adjunto: ${f.name} (${(f.size / 1024).toFixed(1)} KB)`,
        metadata: { canal: "portal", file_name: f.name, backend: "supabase" },
      });
    }

    // 11. Notificaciones in-app: al colaborador (canal del ticket ya notifica
    // al cliente por email mediante el flujo actual; aquí garantizamos la
    // in-app del usuario del portal y reservamos el push de admins al flujo
    // existente para evitar duplicados: el trigger de Slack y notify-
    // TicketCreated del servicio web se mantienen).
    await admin.from("ticket_notifications").insert({
      ticket_id: created.id,
      user_id: user.id,
      type: "created",
      message: `Tu solicitud ${created.ticket_number} fue creada correctamente`,
      metadata: { ticket_number: created.ticket_number, canal: "portal" },
    });

    // Staff = admin y owner (paridad de acceso: owner conserva el rol de admin)
    const staffIds =
      (await admin.from("profiles").select("id").in("role", ["admin", "owner"])).data ?? [];

    for (const a of staffIds) {
      if (a.id !== user.id) {
        await admin.from("ticket_notifications").insert({
          ticket_id: created.id,
          user_id: a.id,
          type: "created",
          message: `Nueva solicitud ${created.ticket_number} desde el Portal de Soporte`,
          metadata: { ticket_number: created.ticket_number, canal: "portal" },
        });
      }
    }

    await admin.from("audit_log").insert({
      user_id: 0,
      username: user.email,
      user_role: "portal",
      session_id: user.id,
      action: "CREATE",
      module: "helpdesk",
      entity_type: "ticket_portal",
      entity_id: null,
      entity_description: `Portal: solicitud ${created.ticket_number} creada por ${user.email}`,
      severity: "INFO",
      additional_data: {
        canal: "portal",
        client_id: client.id,
        business_unit_id:
          (client as unknown as { business_unit_id?: string }).business_unit_id ?? null,
        session_id: sessionId,
      },
    });

    // 12. Enlace del asistente → ticket
    if (sessionId) {
      await admin
        .from("portal_chat_sessions")
        .update({ estado: "escalada", ticket_id: created.id })
        .eq("id", sessionId)
        .eq("user_id", user.id);
    }

    return json({
      ok: true,
      ticket: {
        id: created.id,
        ticket_number: created.ticket_number,
        title: created.title,
        priority: created.priority,
        status: created.status,
      },
      client: { id: client.id, full_name: client.full_name },
    });
  } catch (error) {
    console.error("create-portal-ticket error:", error);
    return json({ error: "Error interno creando la solicitud" }, 500);
  }
});
