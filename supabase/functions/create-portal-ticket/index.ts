import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import {
  buildAttachmentStoragePath,
  validateAttachmentFile,
  WEB_ATTACHMENT_POLICY,
} from "../_shared/attachment-policy.ts";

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

const MAX_FILES = 5;

interface ArchivoValidado {
  file: File;
  bytes: Uint8Array;
}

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
    // Validación de servidor con la política compartida (MIME, tamaño,
    // extensión y firma del contenido; perfil web de 20 MB).
    const archivosValidados: ArchivoValidado[] = [];
    for (const f of files) {
      const veredicto = await validateAttachmentFile(f, WEB_ATTACHMENT_POLICY);
      if (!veredicto.ok) {
        return json(
          { error: `${veredicto.message ?? "Archivo no permitido"}: ${f.name}`, code: veredicto.code },
          400,
        );
      }
      const bytes = new Uint8Array(await f.arrayBuffer());
      archivosValidados.push({ file: f, bytes });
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
    function mapIncidentSeverity(impact: string | null): "critical" | "high" | "medium" | "low" {
      switch ((impact ?? "").toLowerCase()) {
        case "critico":
          return "critical";
        case "agenda":
        case "alta":
          return "high";
        case "baja":
          return "low";
        case "media":
        default:
          return "medium";
      }
    }
    const priority = mapPriority(impact);
    const incidentSeverity = mapIncidentSeverity(impact);

    // 7. Descrito compuesto con campos por categoría
    const composedDescription = [
      description,
      systemAffected ? `\nSistema / equipo afectado: ${systemAffected}` : "",
      errorMessage ? `\nMensaje de error: ${errorMessage}` : "",
      impact ? `\nImpacto operativo: ${impact}` : "",
      actionsDone ? `\nAcciones ya realizadas: ${actionsDone}` : "",
    ].join("\n");

    // 8. Resolver contexto B2B (contacto/sucursal/póliza) para que el ticket
    // herede la prioridad calculada y el SLA de la póliza activa (p. ej. VIP).
    // Sin esto el ticket queda en prioridad "media" y "sin póliza".
    const clientRowTyped = clientRow as {
      id: string;
      full_name: string;
      email: string;
      business_unit_id?: string | null;
    } | null;

    let contactId: string | null = null;
    let branchId: string | null = null;
    let calculatedFields: Record<string, unknown> = {};

    try {
      const { data: contactMatch } = await admin
        .from("contacts")
        .select("id, account_id")
        .eq("id", client.id)
        .maybeSingle();

      const resolvedContact =
        contactMatch ??
        (
          await admin
            .from("contacts")
            .select("id, account_id")
            .ilike("email", (clientRowTyped?.email ?? user.email).trim())
            .eq("is_active", true)
            .limit(1)
            .maybeSingle()
        ).data;

      if (resolvedContact?.id) {
        contactId = resolvedContact.id as string;

        const { data: contactBranches } = await admin
          .from("contact_branches")
          .select("branch_id")
          .eq("contact_id", contactId);

        const candidateBranchIds = ((contactBranches || []) as any[])
          .map((row) => row.branch_id as string)
          .filter(Boolean);

        const preferredBranchId = clientRowTyped?.business_unit_id ?? null;
        let chosenBranchId: string | null = null;

        if (preferredBranchId && candidateBranchIds.includes(preferredBranchId)) {
          chosenBranchId = preferredBranchId;
        } else if (candidateBranchIds.length === 1) {
          chosenBranchId = candidateBranchIds[0];
        } else if (candidateBranchIds.length > 1) {
          const { data: policies } = await admin
            .from("service_policies")
            .select("branch_id, start_date, policy_plans!inner(code, priority_weight, is_active)")
            .in("branch_id", candidateBranchIds)
            .eq("status", "active")
            .order("start_date", { ascending: false });

          const activePolicies = ((policies || []) as any[]).filter(
            (p) => p.policy_plans?.is_active !== false,
          );
          if (activePolicies.length > 0) {
            activePolicies.sort(
              (a, b) =>
                (b.policy_plans?.priority_weight ?? 0) - (a.policy_plans?.priority_weight ?? 0),
            );
            chosenBranchId = activePolicies[0].branch_id as string;
          } else {
            chosenBranchId = candidateBranchIds[0];
          }
        } else if (preferredBranchId) {
          // Compatibilidad legacy: el cliente tiene business_unit_id pero no relación B2B explícita.
          chosenBranchId = preferredBranchId;
        }

        if (chosenBranchId) {
          branchId = chosenBranchId;
          const { data: priorityCalc, error: priorityError } = await admin.rpc(
            "calculate_ticket_priority",
            {
              p_branch_id: branchId,
              p_incident_severity: incidentSeverity,
            },
          );

          if (priorityError) {
            console.warn("No se pudo calcular prioridad B2B para ticket de portal:", priorityError);
          } else {
            const calc = Array.isArray(priorityCalc) ? priorityCalc[0] : priorityCalc;
            if (calc) {
              calculatedFields = {
                calculated_priority: calc.calculated_priority,
                sla_due_at: calc.sla_due_at,
                requires_admin_clearance: calc.requires_admin_clearance,
                policy_tier_snapshot: calc.policy_tier,
                incident_severity: incidentSeverity,
              };
            }
          }
        }
      }
    } catch (b2bError) {
      console.warn("Error resolviendo contexto B2B para ticket de portal:", b2bError);
    }

    // 9. Insert del ticket (genera folio TCK-… vía trigger y verifica RLS por service role)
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
        ...(contactId ? { contact_id: contactId } : {}),
        ...(branchId ? { branch_id: branchId } : {}),
        ...calculatedFields,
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
    for (const { file: f, bytes: buf } of archivosValidados) {
      // Ruta canónica construida por el servidor: tickets/<ticket_id>/<uuid>-<nombre>.
      const filePath = buildAttachmentStoragePath(created.id, crypto.randomUUID(), f.name);

      const { error: upErr } = await admin.storage
        .from("ticket-attachments")
        .upload(filePath, buf, { contentType: f.type, upsert: false });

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
