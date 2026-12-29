/**
 * upload-ticket-attachment
 *
 * Punto de entrada **único** para cargar adjuntos de tickets desde la web.
 *
 * Por qué existe: hasta ahora el navegador subía el archivo directamente al
 * bucket `ticket-attachments` con la sesión del usuario y la validación de
 * MIME/tamaño/extensión/firma vivía **solo en el cliente**. La política de
 * Storage (`storage.objects`) admitía cualquier objeto para un usuario
 * autenticado, de modo que un `POST /storage/v1/object/ticket-attachments/…`
 * con un ejecutable era aceptado por el servidor. Este endpoint cierra ese
 * bypass: toda escritura pasa por aquí y se valida en el servidor.
 *
 * Este archivo es solo el **adaptador**: aporta las dependencias de Deno y de
 * Supabase. La decisión de seguridad (orden de las comprobaciones, qué se
 * rechaza y qué se escribe antes de qué) vive en
 * `_shared/attachment-upload.ts`, que sí está cubierta por pruebas.
 *
 * Orden de operaciones (el `service_role` NO es atajo de autorización):
 *   1. `autorizarLlamada()` → exige rol `authenticated` con sesión validada
 *      contra Auth; rechaza `anon` (la anon key es pública).
 *   2. `portal_can_view_ticket(ticket_id)` **con el JWT del propio usuario**:
 *      la base de datos decide si el usuario puede ver ese ticket. Es la
 *      misma regla que aplican las políticas RLS de `tickets`,
 *      `ticket_attachments` y `storage.objects`.
 *   3. Existencia del ticket (un staff es autorizado sobre cualquier id, así
 *      que hay que comprobar que el ticket exista).
 *   4. Política de adjuntos en el servidor (perfil web): MIME, tamaño,
 *      extensión y firma del contenido.
 *   5. Ruta construida por el servidor (UUID + nombre saneado): el cliente no
 *      controla la clave ni puede sobrescribir otro objeto.
 *   6. Subida (`upsert: false`) y registro en `ticket_attachments`. Si el
 *      registro falla, el objeto se borra: nunca queda un archivo huérfano.
 *
 * Body (multipart/form-data):
 *   ticket_id  uuid    obligatorio
 *   backend    texto   "supabase" (por defecto) | "cloudinary"
 *   file       archivo un solo archivo, obligatorio
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { autorizarLlamada, respuestaNoAutorizado } from "../_shared/edge-auth.ts";
import {
  ejecutarCargaAdjunto,
  type BackendAdjunto,
  type ContextoCarga,
} from "../_shared/attachment-upload.ts";
import {
  destroyCloudinaryAsset,
  getCloudinaryConfig,
  uploadToCloudinary,
} from "../_shared/cloudinary-upload.ts";
import { sanitizeStorageSegment } from "../_shared/attachment-policy.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const BUCKET = "ticket-attachments";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Método no permitido" }, 405);
  }

  try {
    // ── 1. Identidad ───────────────────────────────────────────────────────
    // `verify_jwt = true` (config.toml) ya validó la firma del token; aquí se
    // exige rol `authenticated` y sesión viva. `anon` y `service_role` no
    // sirven para este endpoint: es un punto de entrada de usuario.
    const autorizacion = await autorizarLlamada(req);
    if (!autorizacion.autorizado || autorizacion.rol !== "authenticated" || !autorizacion.userId) {
      return respuestaNoAutorizado(corsHeaders);
    }
    const userId = autorizacion.userId;

    // ── 2. Entrada ─────────────────────────────────────────────────────────
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return json({ error: "Cuerpo inválido: se esperaba multipart/form-data" }, 400);
    }
    const ticketId = String(form.get("ticket_id") ?? "").trim();
    const backendSolicitado = String(form.get("backend") ?? "supabase");
    const archivo = form.get("file");

    if (!(archivo instanceof File)) {
      return json({ error: "Archivo requerido" }, 400);
    }

    const bytes = new Uint8Array(await archivo.arrayBuffer());

    // ── 3. Autorización sobre el ticket (la decide la base de datos) ──────
    // Se invoca el helper con el JWT del propio usuario: dentro, `auth.uid()`
    // y `auth.jwt()` toman los claims de esta petición, de modo que el
    // veredicto es idéntico al que aplican las políticas RLS.
    const clienteUsuario = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

    const contexto: ContextoCarga = {
      userId,
      rol: autorizacion.rol,

      async puedeVerTicket(id: string): Promise<boolean> {
        const { data, error } = await clienteUsuario.rpc("portal_can_view_ticket", {
          p_ticket_id: id,
        });
        if (error) return false;
        return data === true || (Array.isArray(data) && data[0] === true);
      },

      async ticketExiste(id: string): Promise<boolean> {
        const { data } = await admin.from("tickets").select("id").eq("id", id).maybeSingle();
        return Boolean(data);
      },

      async subir({ ruta, bytes: contenido, mime, fileName, ticketId: id, backend }) {
        if (backend === "cloudinary") {
          const cfg = getCloudinaryConfig();
          if (!cfg) return null;
          const subida = await uploadToCloudinary(
            cfg,
            `itsm-images/tickets/${id}`,
            sanitizeStorageSegment(fileName),
            contenido,
            mime,
          );
          if (!subida) return null;
          return {
            filePath: subida.publicId,
            externalUrl: subida.publicUrl,
            size: subida.size,
          };
        }

        const { error: uploadError } = await admin.storage
          .from(BUCKET)
          .upload(ruta, contenido, { contentType: mime, upsert: false });
        if (uploadError) {
          console.error("[upload-ticket-attachment] Error subiendo el adjunto:", uploadError.message);
          return null;
        }
        return { filePath: ruta, externalUrl: null, size: contenido.length };
      },

      async registrar(fila) {
        const { data, error } = await admin
          .from("ticket_attachments")
          .insert(fila)
          .select()
          .single();
        if (error || !data) {
          console.error("[upload-ticket-attachment] Error registrando el adjunto:", error?.message);
          return null;
        }
        return {
          id: data.id,
          ticket_id: data.ticket_id,
          file_path: data.file_path,
          file_name: data.file_name,
          file_type: data.file_type,
          file_size: data.file_size,
          storage_backend: data.storage_backend as BackendAdjunto,
          external_url: data.external_url ?? null,
        };
      },

      async eliminar(filePath: string, backend: BackendAdjunto) {
        if (backend === "cloudinary") {
          const cfg = getCloudinaryConfig();
          if (cfg) await destroyCloudinaryAsset(cfg, filePath);
          return;
        }
        await admin.storage.from(BUCKET).remove([filePath]);
      },

      async registrarHistorial({ ticketId: id, userId: actor, fileName, fileSize, backend }) {
        const { data: perfil } = await admin
          .from("profiles")
          .select("full_name, username")
          .eq("id", actor)
          .maybeSingle();
        await admin.from("ticket_history").insert({
          ticket_id: id,
          user_id: actor,
          actor_nombre: perfil?.full_name ?? perfil?.username ?? null,
          actor_tipo: "usuario",
          accion: "adjunto",
          detalle: `Adjunto: ${fileName} (${(fileSize / 1024).toFixed(1)} KB)`,
          metadata: { canal: "web", file_name: fileName, file_size: fileSize, backend },
        });
      },
    };

    // ── 4. Decisión de seguridad (módulo compartido y testeado) ────────────
    const resultado = await ejecutarCargaAdjunto(contexto, {
      ticketId,
      backend: backendSolicitado,
      fileName: archivo.name,
      fileType: archivo.type,
      bytes,
    });

    if (!resultado.ok) {
      return json(
        { error: resultado.error, ...(resultado.code ? { code: resultado.code } : {}) },
        resultado.status,
      );
    }

    return json({ ok: true, attachment: resultado.attachment });
  } catch (error) {
    console.error("[upload-ticket-attachment] Error:", error);
    return json({ error: "Error interno subiendo el adjunto" }, 500);
  }
});
