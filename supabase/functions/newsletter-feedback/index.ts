import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface FeedbackRequest {
  trackingId: string;
  rating?: number;
  feedback?: string;
  ticketAvoided?: boolean;
  wasHelpful?: boolean;
}

const handler = async (req: Request): Promise<Response> => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    if (req.method === "GET") {
      // Get newsletter info for the feedback page
      const url = new URL(req.url);
      const trackingId = url.searchParams.get("tid");

      if (!trackingId) {
        return new Response(JSON.stringify({ error: "Tracking ID required" }), {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }

      // Get recipient and newsletter info
      const { data: recipient, error: recipientError } = await supabase
        .from("newsletter_recipients")
        .select(`
          id,
          full_name,
          newsletter_id,
          newsletters (
            id,
            title,
            subject
          )
        `)
        .eq("tracking_id", trackingId)
        .single();

      if (recipientError || !recipient) {
        return new Response(JSON.stringify({ error: "Invalid tracking ID" }), {
          status: 404,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }

      // Check if feedback already submitted
      const { data: existingFeedback } = await supabase
        .from("newsletter_feedback")
        .select("id")
        .eq("tracking_id", trackingId)
        .single();

      return new Response(
        JSON.stringify({
          recipient: {
            id: recipient.id,
            full_name: recipient.full_name,
          },
          newsletter: recipient.newsletters,
          alreadySubmitted: !!existingFeedback,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } },
      );
    }

    if (req.method === "POST") {
      const { trackingId, rating, feedback, ticketAvoided, wasHelpful }: FeedbackRequest =
        await req.json();

      if (!trackingId) {
        return new Response(JSON.stringify({ error: "Tracking ID required" }), {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }

      // Get recipient info
      const { data: recipient, error: recipientError } = await supabase
        .from("newsletter_recipients")
        .select("id, newsletter_id")
        .eq("tracking_id", trackingId)
        .single();

      if (recipientError || !recipient) {
        return new Response(JSON.stringify({ error: "Invalid tracking ID" }), {
          status: 404,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }

      // Check if feedback already submitted
      const { data: existingFeedback } = await supabase
        .from("newsletter_feedback")
        .select("id")
        .eq("tracking_id", trackingId)
        .single();

      if (existingFeedback) {
        return new Response(JSON.stringify({ error: "Feedback already submitted" }), {
          status: 409,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }

      // Insert feedback
      const { error: insertError } = await supabase.from("newsletter_feedback").insert({
        newsletter_id: recipient.newsletter_id,
        recipient_id: recipient.id,
        tracking_id: trackingId,
        rating,
        feedback,
        ticket_avoided: ticketAvoided,
        was_helpful: wasHelpful,
      });

      if (insertError) {
        console.error("Failed to insert feedback:", insertError);
        return new Response(JSON.stringify({ error: "Failed to save feedback" }), {
          status: 500,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }

      console.log(`Feedback saved for tracking ID: ${trackingId}`);

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (error: any) {
    console.error("Error handling feedback:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
};

serve(handler);
