import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { esRolGestorUsuarios } from "../_shared/app-role.ts";

const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") || "*";

const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Security logging function
const logSecurityEvent = async (supabase: any, eventData: any) => {
  try {
    await supabase.from("security_events").insert({
      user_id: eventData.user_id || null,
      event_type: eventData.event_type,
      ip_address: eventData.ip_address || "server",
      user_agent: eventData.user_agent || "admin-function",
      details: eventData.details,
      severity: eventData.severity,
    });
  } catch (error) {
    console.error("Failed to log security event:", error);
  }
};

// Email validation function
const validateEmail = (email: string) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    // Create supabase admin client
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      },
    );

    // Create supabase client for the requesting user
    const authHeader = req.headers.get("Authorization")!;
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
        global: {
          headers: {
            Authorization: authHeader,
          },
        },
      },
    );

    // Verify the requesting user is authenticated
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      await logSecurityEvent(supabaseAdmin, {
        event_type: "unauthorized_access",
        details: { action: "admin_update_user_email_attempt", error: "Unauthorized" },
        severity: "high",
      });

      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check if the requesting user has user-management privileges (admin o owner)
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profileError || !esRolGestorUsuarios(profile?.role)) {
      await logSecurityEvent(supabaseAdmin, {
        user_id: user.id,
        event_type: "unauthorized_access",
        details: {
          action: "admin_update_user_email_attempt",
          error: "Forbidden: Admin or owner access required",
        },
        severity: "high",
      });

      return new Response(JSON.stringify({ error: "Forbidden: Admin or owner access required" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get the target user ID and new email from request body
    const { userId, newEmail } = await req.json();

    if (!userId || !newEmail) {
      return new Response(JSON.stringify({ error: "Missing userId or newEmail" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Validate email format
    if (!validateEmail(newEmail)) {
      return new Response(JSON.stringify({ error: "Formato de email inválido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Update the user's email using admin client
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      email: newEmail,
      email_confirm: true,
    });

    if (updateError) {
      console.error("Error updating user email:", updateError);

      await logSecurityEvent(supabaseAdmin, {
        user_id: user.id,
        event_type: "admin_action",
        details: {
          action: "update_user_email_failed",
          target_user_id: userId,
          target_email: newEmail,
          error: updateError.message,
        },
        severity: "medium",
      });

      return new Response(JSON.stringify({ error: updateError.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Log successful email update
    await logSecurityEvent(supabaseAdmin, {
      user_id: user.id,
      event_type: "admin_action",
      details: {
        action: "update_user_email_success",
        target_user_id: userId,
        target_email: newEmail,
      },
      severity: "medium",
    });

    return new Response(JSON.stringify({ message: "Email actualizado exitosamente" }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Function error:", error);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
