import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { rolDelToken } from "../_shared/jwt-role.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

interface Newsletter {
  id: string;
  title: string;
  scheduled_at: string;
}

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  console.log("Processing scheduled newsletters...");

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Autorización: service_role (llamada desde backend/manual) o secreto del cron.
    // Antes era invocable con la anon key (pública) sin validación.
    const rol = rolDelToken(req);
    let autorizado = rol === "service_role";

    if (!autorizado) {
      const secreto = req.headers.get("x-cron-secret") ?? "";
      if (secreto) {
        const { data, error } = await supabase.rpc("verify_cron_newsletter_secret", {
          candidate: secreto,
        });
        autorizado = !error && data === true;
      }
    }

    if (!autorizado) {
      return new Response(JSON.stringify({ error: "No autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Find newsletters that are scheduled and due to be sent
    const now = new Date().toISOString();
    console.log(`Checking for newsletters scheduled before: ${now}`);

    const { data: scheduledNewsletters, error: fetchError } = await supabase
      .from("newsletters")
      .select("id, title, scheduled_at")
      .eq("status", "scheduled")
      .lte("scheduled_at", now);

    if (fetchError) {
      console.error("Error fetching scheduled newsletters:", fetchError);
      throw fetchError;
    }

    if (!scheduledNewsletters || scheduledNewsletters.length === 0) {
      console.log("No scheduled newsletters to process");
      return new Response(
        JSON.stringify({
          success: true,
          message: "No newsletters to process",
          processed: 0,
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 200,
        },
      );
    }

    console.log(`Found ${scheduledNewsletters.length} newsletters to send`);

    const results = [];

    for (const newsletter of scheduledNewsletters as Newsletter[]) {
      console.log(`Processing newsletter: ${newsletter.id} - "${newsletter.title}"`);

      try {
        // Call the send-newsletter function
        const sendResponse = await fetch(`${supabaseUrl}/functions/v1/send-newsletter`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${supabaseServiceKey}`,
          },
          body: JSON.stringify({ newsletterId: newsletter.id }),
        });

        if (!sendResponse.ok) {
          const errorText = await sendResponse.text();
          console.error(`Failed to send newsletter ${newsletter.id}:`, errorText);
          results.push({
            id: newsletter.id,
            title: newsletter.title,
            success: false,
            error: errorText,
          });
        } else {
          const sendResult = await sendResponse.json();
          console.log(`Newsletter ${newsletter.id} sent successfully:`, sendResult);
          results.push({
            id: newsletter.id,
            title: newsletter.title,
            success: true,
            sent: sendResult.sent,
            failed: sendResult.failed,
          });
        }
      } catch (sendError) {
        console.error(`Error sending newsletter ${newsletter.id}:`, sendError);

        // Revert to draft status on error so it can be retried
        await supabase
          .from("newsletters")
          .update({ status: "draft", scheduled_at: null })
          .eq("id", newsletter.id);

        results.push({
          id: newsletter.id,
          title: newsletter.title,
          success: false,
          error: sendError.message,
        });
      }
    }

    const successCount = results.filter((r) => r.success).length;
    const failCount = results.filter((r) => !r.success).length;

    console.log(`Processing complete. Success: ${successCount}, Failed: ${failCount}`);

    return new Response(
      JSON.stringify({
        success: true,
        message: `Processed ${results.length} newsletters`,
        processed: results.length,
        successful: successCount,
        failed: failCount,
        results,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      },
    );
  } catch (error) {
    console.error("Error processing scheduled newsletters:", error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      },
    );
  }
});
