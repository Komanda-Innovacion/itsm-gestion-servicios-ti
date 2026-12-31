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
 * Desk. La identidad del solicitante (contacto B2B + sucursal) se resuelve
 * del JWT y de la configuración de sucursales del contacto; nunca se confía
 * en el cuerpo para saltarse el alcance por rol.
 *
 * También permite al personal interno no vinculado como contacto levantar
 * una solicitud de prueba (sin cliente/contacto) para la vista previa.
 *
 * Body (multipart):
 * {
 *   title, description, category_id?, asset_id?, branch_id?,
 *   impacto?, error_mensaje?, acciones_realizadas?, sistema_equipo?,
 *   session_id?, is_test_request?, evidencia?: File[]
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
const STAFF_ROLES = ["admin", "owner", "tecnico", "auditor"];

interface ArchivoValidado {
  file: File;
  bytes: Uint8Array;
}

interface ContactRow {
  id: string;
  full_name: string | null;
  email: string | null;
  account_id: string;
  role: "operator" | "manager" | "corporate" | "billing_approver";
  all_branches_access: boolean;
}

interface ClientRow {
  id: string;
  full_name: string | null;
  email: string | null;
  business_unit_id: string | null;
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

    // 2. Verificar identidad y pertenencia a un contacto/cliente registrado
    const authClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser();
    const user = authData?.user;
    if (authError || !user?.email) return json({ error: "No autenticado" }, 401);

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    const email = user.email.trim();

    const [{ data: contactData }, { data: clientData }] = await Promise.all([
      admin
        .from("contacts")
        .select("id, full_name, email, account_id, role, all_branches_access")
        .ilike("email", email)
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from("helpdesk_clients")
        .select("id, full_name, email, business_unit_id")
        .eq("email", email)
        .maybeSingle(),
    ]);

    const contact = (contactData as ContactRow | null) ?? null;
    const client = (clientData as ClientRow | null) ?? null;

    let staffProfile: { role?: string; full_name?: string | null; username?: string | null } | null =
      null;
    let isInternalTest = false;

    if (!contact && !client) {
      const { data: profile } = await admin
        .from("profiles")
        .select("role, full_name, username")
        .eq("id", user.id)
        .maybeSingle();
      staffProfile = (profile as typeof staffProfile) ?? null;
      const isStaff = STAFF_ROLES.includes(staffProfile?.role ?? "");
      if (!isStaff) {
        return json({ error: "No estás registrado como cliente de soporte" }, 403);
      }
      isInternalTest = true;
    }

    // 3. Parse del form (multipart). Adjuntos viajan como archivos, no base64.
    const form = await req.formData();
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const categoryId = String(form.get("category_id") ?? "") || null;
    const assetId = String(form.get("asset_id") ?? "") || null;
    const requestedBranchId = String(form.get("branch_id") ?? "").trim() || null;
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

    // 4. Resolver sucursal dentro del alcance del contacto/rol.
    let branchId: string | null = null;
    let allowedBranchIds: string[] = [];

    if (contact) {
      const [{ data: cbRows }, { data: accountBranchRows }] = await Promise.all([
        admin.from("contact_branches").select("branch_id").eq("contact_id", contact.id),
        admin.from("branches").select("id").eq("account_id", contact.account_id),
      ]);

      const explicitIds = ((cbRows ?? []) as Array<{ branch_id?: string | null }>)
        .map((row) => row.branch_id)
        .filter((id): id is string => Boolean(id));
      const accountIds = ((accountBranchRows ?? []) as Array<{ id?: string | null }>)
        .map((row) => row.id)
        .filter((id): id is string => Boolean(id));

      if (contact.role === "corporate") {
        allowedBranchIds = accountIds;
      } else if (contact.all_branches_access) {
        allowedBranchIds = Array.from(new Set([...explicitIds, ...accountIds]));
      } else {
        allowedBranchIds = [...explicitIds];
        // Compatibilidad legacy: si el contacto aún no tiene filas en
        // contact_branches pero su helpdesk_clients sí tiene sucursal.
        if (
          allowedBranchIds.length === 0 &&
          client?.business_unit_id &&
          accountIds.includes(client.business_unit_id)
        ) {
          allowedBranchIds.push(client.business_unit_id);
        }
      }

      if (requestedBranchId) {
        if (!allowedBranchIds.includes(requestedBranchId)) {
          return json({ error: "La sucursal seleccionada no está dentro de tu alcance" }, 403);
        }
        branchId = requestedBranchId;
      } else if (
        contact.role !== "corporate" &&
        client?.business_unit_id &&
        allowedBranchIds.includes(client.business_unit_id)
      ) {
        branchId = client.business_unit_id;
      } else if (allowedBranchIds.length > 0) {
        branchId = allowedBranchIds[0];
      }
    } else if (client) {
      const legacyBranchId = client.business_unit_id ?? null;
      allowedBranchIds = legacyBranchId ? [legacyBranchId] : [];
      if (requestedBranchId && !allowedBranchIds.includes(requestedBranchId)) {
        return json({ error: "La sucursal seleccionada no está dentro de tu alcance" }, 403);
      }
      branchId = requestedBranchId ?? legacyBranchId;
    } else if (requestedBranchId) {
      // Solicitud de prueba interna: validar que la sucursal exista.
      const { data: branch } = await admin
        .from("branches")
        .select("id")
        .eq("id", requestedBranchId)
        .maybeSingle();
      if (!branch) return json({ error: "Sucursal inválida" }, 400);
      branchId = requestedBranchId;
    }

    // 5. Validar categoría (opcional)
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

    // 6. Validar activo: debe existir y pertenecer a la sucursal elegida.
    if (assetId) {
      if (!branchId) {
        return json({ error: "Selecciona una sucursal para reportar el equipo afectado" }, 400);
      }
      const { data: assetData } = await admin
        .from("assets")
        .select("id, business_unit_id, description")
        .eq("id", assetId)
        .maybeSingle();

      const asset = assetData as { id: string; business_unit_id: string } | null;
      if (!asset) return json({ error: "Activo no encontrado" }, 400);

      if (asset.business_unit_id !== branchId) {
        return json({ error: "El activo no pertenece a la sucursal seleccionada" }, 403);
      }
    } else if (category?.requires_asset) {
      return json({ error: "Esta categoría requiere indicar el equipo afectado (activo)" }, 400);
    }

    // 7. Prioridad: solo se considera el mapa server-side del impacto; el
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

    // 8. Descripción compuesta con campos por categoría
    const composedDescription = [
      description,
      systemAffected ? `\nSistema / equipo afectado: ${systemAffected}` : "",
      errorMessage ? `\nMensaje de error: ${errorMessage}` : "",
      impact ? `\nImpacto operativo: ${impact}` : "",
      actionsDone ? `\nAcciones ya realizadas: ${actionsDone}` : "",
    ].join("\n");

    // 9. Resolver contexto B2B (póliza/SLA) para la sucursal elegida.
    let calculatedFields: Record<string, unknown> = {};
    if (branchId) {
      try {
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
      } catch (b2bError) {
        console.warn("Error resolviendo contexto B2B para ticket de portal:", b2bError);
      }
    }

    const requesterEmail = contact?.email ?? client?.email ?? email;
    const requesterName =
      contact?.full_name ??
      client?.full_name ??
      staffProfile?.full_name ??
      staffProfile?.username ??
      email;

    // 10. Insert del ticket (genera folio TCK-… vía trigger)
    const { data: ticket, error: ticketError } = await admin
      .from("tickets")
      .insert({
        title,
        description: composedDescription,
        category_id: categoryId,
        asset_id: assetId,
        priority,
        status: "nuevo",
        created_by: user.id,
        sender_email: requesterEmail,
        sender_name: requesterName,
        ...(client?.id ? { client_id: client.id } : {}),
        ...(contact?.id ? { contact_id: contact.id } : {}),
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

    // 11. Historial del ticket
    const { data: profile } = await admin
      .from("profiles")
      .select("full_name, username")
      .eq("id", user.id)
      .maybeSingle();

    const actorName =
      profile?.full_name ?? profile?.username ?? contact?.full_name ?? client?.full_name ?? email;

    await admin.from("ticket_history").insert({
      ticket_id: created.id,
      user_id: user.id,
      actor_nombre: actorName,
      actor_tipo: "usuario",
      accion: "creado",
      detalle: `${isInternalTest ? "Solicitud de prueba" : "Ticket"} ${created.ticket_number} creado desde el Portal de Soporte · Prioridad ${priority}`,
      metadata: {
        canal: "portal",
        ticket_number: created.ticket_number,
        status: created.status,
        priority,
        category_id: categoryId,
        asset_id: assetId,
        branch_id: branchId,
        session_id: sessionId,
        prueba_interna: isInternalTest,
      },
    });

    // 12. Subir adjuntos al bucket privado y registrarlos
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
        actor_nombre: actorName,
        actor_tipo: "usuario",
        accion: "adjunto",
        detalle: `Adjunto: ${f.name} (${(f.size / 1024).toFixed(1)} KB)`,
        metadata: {
          canal: "portal",
          file_name: f.name,
          backend: "supabase",
          prueba_interna: isInternalTest,
        },
      });
    }

    // 13. Notificaciones in-app
    await admin.from("ticket_notifications").insert({
      ticket_id: created.id,
      user_id: user.id,
      type: "created",
      message: `Tu solicitud ${created.ticket_number} fue creada correctamente`,
      metadata: {
        ticket_number: created.ticket_number,
        canal: "portal",
        prueba_interna: isInternalTest,
      },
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
          message: `${isInternalTest ? "Solicitud de prueba" : "Nueva solicitud"} ${created.ticket_number} desde el Portal de Soporte`,
          metadata: {
            ticket_number: created.ticket_number,
            canal: "portal",
            prueba_interna: isInternalTest,
          },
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
      entity_description: `Portal: ${isInternalTest ? "solicitud de prueba" : "solicitud"} ${created.ticket_number} creada por ${user.email}`,
      severity: "INFO",
      additional_data: {
        canal: "portal",
        client_id: client?.id ?? null,
        contact_id: contact?.id ?? null,
        business_unit_id: branchId,
        session_id: sessionId,
        prueba_interna: isInternalTest,
      },
    });

    // 14. Enlace del asistente → ticket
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
        branch_id: branchId,
        is_test_request: isInternalTest,
      },
      client: {
        id: client?.id ?? contact?.id ?? user.id,
        full_name: requesterName,
      },
    });
  } catch (error) {
    console.error("create-portal-ticket error:", error);
    return json({ error: "Error interno creando la solicitud" }, 500);
  }
});
