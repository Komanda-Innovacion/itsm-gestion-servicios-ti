import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// 1x1 transparent pixel GIF
const TRACKING_PIXEL = new Uint8Array([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00, 0x00, 0xff, 0xff, 0xff,
  0x00, 0x00, 0x00, 0x21, 0xf9, 0x04, 0x01, 0x00, 0x00, 0x00, 0x00, 0x2c, 0x00, 0x00, 0x00, 0x00,
  0x01, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02, 0x44, 0x01, 0x00, 0x3b,
]);

const handler = async (req: Request): Promise<Response> => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const action = url.searchParams.get("action");
    const trackingId = url.searchParams.get("tid");

    if (!trackingId) {
      console.log("No tracking ID provided");
      return new Response(TRACKING_PIXEL, {
        headers: { "Content-Type": "image/gif", ...corsHeaders },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    console.log(`Tracking event: ${action} for ${trackingId}`);

    if (action === "open") {
      // Get the recipient
      const { data: recipient, error } = await supabase
        .from("newsletter_recipients")
        .select("id, newsletter_id, open_count, opened_at")
        .eq("tracking_id", trackingId)
        .single();

      if (error || !recipient) {
        console.error("Recipient not found:", error);
        return new Response(TRACKING_PIXEL, {
          headers: { "Content-Type": "image/gif", ...corsHeaders },
        });
      }

      // Update recipient open stats
      const updateData: any = {
        open_count: (recipient.open_count || 0) + 1,
      };

      // Only set opened_at if it's the first time
      if (!recipient.opened_at) {
        updateData.opened_at = new Date().toISOString();
      }

      const { error: updateRecipientError } = await supabase
        .from("newsletter_recipients")
        .update(updateData)
        .eq("id", recipient.id);

      if (updateRecipientError) {
        console.error("Error updating recipient:", updateRecipientError);
      }

      // Update newsletter open count - only increment on first open
      if (!recipient.opened_at) {
        // Try RPC first, then fallback to direct update
        const { error: rpcError } = await supabase.rpc("increment_newsletter_opens", {
          newsletter_id: recipient.newsletter_id,
        });

        if (rpcError) {
          console.log("RPC not available, updating directly:", rpcError.message);
          // Fallback: update directly
          const { data: newsletter, error: fetchError } = await supabase
            .from("newsletters")
            .select("open_count")
            .eq("id", recipient.newsletter_id)
            .single();

          if (fetchError) {
            console.error("Error fetching newsletter:", fetchError);
          } else if (newsletter) {
            const { error: updateError } = await supabase
              .from("newsletters")
              .update({ open_count: (newsletter.open_count || 0) + 1 })
              .eq("id", recipient.newsletter_id);

            if (updateError) {
              console.error("Error updating newsletter open_count:", updateError);
            } else {
              console.log(
                `Newsletter ${recipient.newsletter_id} open_count updated to ${(newsletter.open_count || 0) + 1}`,
              );
            }
          }
        } else {
          console.log(`Newsletter opens incremented via RPC for ${recipient.newsletter_id}`);
        }
      }

      console.log(
        `Open tracked for recipient ${recipient.id}, first_open: ${!recipient.opened_at}`,
      );
    }

    // Return tracking pixel
    return new Response(TRACKING_PIXEL, {
      headers: {
        "Content-Type": "image/gif",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        ...corsHeaders,
      },
    });
  } catch (error: any) {
    console.error("Error tracking:", error);
    return new Response(TRACKING_PIXEL, {
      headers: { "Content-Type": "image/gif", ...corsHeaders },
    });
  }
};

serve(handler);
