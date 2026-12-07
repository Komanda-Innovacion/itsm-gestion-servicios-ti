import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { autorizarLlamada, respuestaNoAutorizado } from "../_shared/edge-auth.ts";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

function normalizeFromAddress(input: string): string {
  let value = (input ?? "").trim().replace(/\r?\n/g, " ");

  // Common mistake when storing secrets: wrapping value in quotes
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }

  // If multiple addresses were pasted, keep the first one
  if (value.includes(",")) {
    value = value.split(",")[0].trim();
  }

  return value;
}

function isValidFromAddress(value: string): boolean {
  // Resend accepts either:
  // - email@example.com
  // - Name <email@example.com>
  const emailOnly = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
  const nameAndEmail = /^.+<\s*[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+\s*>$/;

  return emailOnly.test(value) || nameAndEmail.test(value);
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface SendNewsletterRequest {
  newsletterId: string;
}

const handler = async (req: Request): Promise<Response> => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Envío masivo: sin esta comprobación cualquiera con la URL podía disparar
  // una newsletter completa a la lista de destinatarios. El cron interno
  // (`process-scheduled-newsletters`) llama con la service role key y pasa.
  const autorizacion = await autorizarLlamada(req);
  if (!autorizacion.autorizado) {
    console.warn(`[send-newsletter] Rechazado: rol=${autorizacion.rol ?? "sin token"}`);
    return respuestaNoAutorizado(corsHeaders);
  }

  try {
    const rawFromAddress =
      Deno.env.get("NEWSLETTER_FROM") || "Mesa de Ayuda TI <noreply@resend.dev>";
    const fromAddress = normalizeFromAddress(rawFromAddress);

    if (!isValidFromAddress(fromAddress)) {
      console.error(
        "Invalid NEWSLETTER_FROM format. Expected 'email@domain.com' or 'Name <email@domain.com>'.",
      );

      return new Response(
        JSON.stringify({
          error:
            "Configuración inválida del remitente (NEWSLETTER_FROM). Usa el formato: 'email@dominio.com' o 'Nombre <email@dominio.com>' y evita comillas.",
          success: false,
          sent: 0,
          failed: 0,
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        },
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { newsletterId }: SendNewsletterRequest = await req.json();

    if (!newsletterId) {
      throw new Error("Newsletter ID is required");
    }

    console.log(`Starting to send newsletter: ${newsletterId}`);

    // Get the newsletter
    const { data: newsletter, error: newsletterError } = await supabase
      .from("newsletters")
      .select("*")
      .eq("id", newsletterId)
      .single();

    if (newsletterError || !newsletter) {
      throw new Error(`Newsletter not found: ${newsletterError?.message}`);
    }

    // NOTE:
    // - We include both 'pending' and 'failed' recipients so admins can retry after a partial failure
    //   (e.g. invalid sender / domain not verified).
    // - We fetch recipients BEFORE setting the newsletter to 'sending' to avoid leaving it stuck in
    //   'sending' when there are no eligible recipients.
    const eligibleRecipientStatuses = ["pending", "failed"] as const;

    // Get eligible recipients (pending + failed)
    const { data: recipients, error: recipientsError } = await supabase
      .from("newsletter_recipients")
      .select("*")
      .eq("newsletter_id", newsletterId)
      .in("status", eligibleRecipientStatuses as unknown as string[]);

    if (recipientsError) {
      throw new Error(`Failed to get recipients: ${recipientsError.message}`);
    }

    if (!recipients || recipients.length === 0) {
      // Recover from previous stuck state
      if (newsletter.status === "sending") {
        await supabase.from("newsletters").update({ status: "draft" }).eq("id", newsletterId);
      }

      return new Response(
        JSON.stringify({
          error:
            "No hay destinatarios pendientes o fallidos para este newsletter. Agrega destinatarios o reintenta más tarde.",
          success: false,
          sent: 0,
          failed: 0,
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        },
      );
    }

    // If it was previously marked as 'sent', we still allow retry for failed recipients.
    // We keep the protection by only ever sending to recipients in eligible statuses.

    // Update newsletter status to sending (only after we know there is work to do)
    await supabase.from("newsletters").update({ status: "sending" }).eq("id", newsletterId);

    console.log(`Sending to ${recipients.length} recipients`);

    const baseUrl = Deno.env.get("PUBLIC_SITE_URL") || "https://sistemas.grupohorizonte.mx";
    let successCount = 0;
    let failCount = 0;

    // Send emails to each recipient
    for (const recipient of recipients) {
      try {
        // Create tracking pixel URL
        const trackingPixelUrl = `${supabaseUrl}/functions/v1/newsletter-tracking?action=open&tid=${recipient.tracking_id}`;

        // Create feedback URL
        const feedbackUrl = `${baseUrl}/newsletter-feedback?tid=${recipient.tracking_id}`;

        // Build the email HTML with tracking pixel and feedback link
        // CSS matches exactly the Tailwind prose classes used in the preview:
        // prose prose-sm [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-4
        // [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mb-3
        // [&_h3]:text-lg [&_h3]:font-medium [&_h3]:mb-2
        // [&_p]:mb-4 [&_p:last-child]:mb-0
        const emailHtml = `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <style>
              /* Reset styles for email clients */
              body, p, h1, h2, h3, h4, h5, h6, ul, ol, li, div, span { margin: 0; padding: 0; }
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.625; color: #374151; font-size: 14px; background-color: #f3f4f6; }
              
              .email-wrapper { background-color: #f3f4f6; padding: 20px 0; }
              .container { max-width: 600px; margin: 0 auto; background: #ffffff; }
              
              .header { background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); color: white; padding: 30px; text-align: center; }
              .header h1 { margin: 0 !important; padding: 0 !important; font-size: 20px !important; font-weight: 700; line-height: 1.4; }
              
              /* Content area - matching prose prose-sm exactly */
              .content { background: #ffffff; padding: 24px 30px; }
              
              /* Images - responsive */
              .content img { max-width: 100% !important; height: auto !important; display: block; margin: 0 auto 16px auto; border-radius: 8px; }
              
              /* Headings - matching Tailwind prose-sm sizes */
              /* h1: text-2xl = 24px, font-bold, mb-4 = 16px */
              .content h1 { font-size: 24px !important; font-weight: 700 !important; margin: 0 0 16px 0 !important; padding: 0 !important; color: #111827; line-height: 1.3; }
              
              /* h2: text-xl = 20px, font-semibold, mb-3 = 12px */
              .content h2 { font-size: 20px !important; font-weight: 600 !important; margin: 0 0 12px 0 !important; padding: 0 !important; color: #1f2937; line-height: 1.3; }
              
              /* h3: text-lg = 18px, font-medium, mb-2 = 8px */
              .content h3 { font-size: 18px !important; font-weight: 500 !important; margin: 0 0 8px 0 !important; padding: 0 !important; color: #374151; line-height: 1.4; }
              
              /* Paragraphs - mb-4 = 16px, last-child mb-0 */
              .content p { margin: 0 0 16px 0 !important; padding: 0 !important; font-size: 14px; line-height: 1.625; color: #374151; }
              .content p:last-child { margin-bottom: 0 !important; }
              
              /* Lists */
              .content ul, .content ol { margin: 0 0 16px 0 !important; padding-left: 24px !important; }
              .content li { margin: 4px 0 !important; padding: 0 !important; font-size: 14px; line-height: 1.625; }
              .content ul:last-child, .content ol:last-child { margin-bottom: 0 !important; }
              
              /* Links */
              .content a { color: #6366f1; text-decoration: underline; }
              
              /* Blockquotes */
              .content blockquote { border-left: 4px solid #e5e7eb; padding-left: 16px; margin: 0 0 16px 0 !important; color: #6b7280; font-style: italic; }
              
              /* Code */
              .content code { background: #f3f4f6; padding: 2px 6px; border-radius: 4px; font-size: 13px; font-family: ui-monospace, monospace; }
              .content pre { background: #1f2937; color: #f9fafb; padding: 16px; border-radius: 8px; margin: 0 0 16px 0 !important; overflow-x: auto; }
              .content pre code { background: transparent; padding: 0; }
              
              /* Strong and emphasis */
              .content strong { font-weight: 600; color: #111827; }
              .content em { font-style: italic; }
              
              /* Horizontal rules */
              .content hr { border: none; border-top: 1px solid #e5e7eb; margin: 24px 0 !important; }
              
              .footer { background: #f9fafb; padding: 24px 30px; text-align: center; border-top: 1px solid #e5e7eb; }
              .footer p { margin: 0 !important; padding: 0 !important; }
              .feedback-btn { display: inline-block; background: #6366f1; color: white !important; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin-top: 12px; font-weight: 500; font-size: 14px; }
            </style>
          </head>
          <body>
            <div class="email-wrapper">
              <div class="container">
                <div class="header">
                  <h1>${newsletter.title}</h1>
                </div>
                <div class="content">
                  ${newsletter.content}
                </div>
                <div class="footer">
                  <p style="color: #6b7280; font-size: 14px;">
                    ¿Te fue útil esta información?
                  </p>
                  <a href="${feedbackUrl}" class="feedback-btn">
                    Danos tu opinión
                  </a>
                  <p style="margin-top: 20px !important; color: #9ca3af; font-size: 12px;">
                    Grupo Horizonte - Mesa de Ayuda TI
                  </p>
                </div>
              </div>
            </div>
            <img src="${trackingPixelUrl}" width="1" height="1" style="display:none;" alt="" />
          </body>
          </html>
        `;

        // Retry logic with exponential backoff for rate limiting
        let attempts = 0;
        const maxAttempts = 3;
        let emailSent = false;

        while (attempts < maxAttempts && !emailSent) {
          try {
            const emailResponse = await resend.emails.send({
              from: fromAddress,
              to: [recipient.email],
              subject: newsletter.subject,
              html: emailHtml,
            });

            if (emailResponse?.error) {
              const statusCode = emailResponse.error.statusCode;

              // Check for rate limit error (429)
              if (statusCode === 429) {
                attempts++;
                if (attempts < maxAttempts) {
                  const backoffDelay = 1000 * attempts; // 1s, 2s, 3s
                  console.log(
                    `Rate limited for ${recipient.email}, waiting ${backoffDelay}ms before retry ${attempts}/${maxAttempts}...`,
                  );
                  await new Promise((resolve) => setTimeout(resolve, backoffDelay));
                  continue;
                }
              }

              throw new Error(
                `Resend error (${statusCode ?? "unknown"}): ${emailResponse.error.message}`,
              );
            }

            console.log(`Email sent to ${recipient.email}:`, emailResponse);

            // Update recipient status
            await supabase
              .from("newsletter_recipients")
              .update({
                status: "sent",
                sent_at: new Date().toISOString(),
              })
              .eq("id", recipient.id);

            successCount++;
            emailSent = true;
          } catch (retryError: any) {
            // Check if it's a rate limit error that we should retry
            if (retryError.message?.includes("429") && attempts < maxAttempts - 1) {
              attempts++;
              const backoffDelay = 1000 * attempts;
              console.log(
                `Rate limited for ${recipient.email}, waiting ${backoffDelay}ms before retry ${attempts}/${maxAttempts}...`,
              );
              await new Promise((resolve) => setTimeout(resolve, backoffDelay));
              continue;
            }
            throw retryError;
          }
        }

        if (!emailSent) {
          throw new Error(`Failed to send after ${maxAttempts} attempts due to rate limiting`);
        }

        // Delay between emails to respect Resend rate limit (2 requests/second)
        await new Promise((resolve) => setTimeout(resolve, 550));
      } catch (emailError: any) {
        console.error(`Failed to send to ${recipient.email}:`, emailError);

        await supabase
          .from("newsletter_recipients")
          .update({ status: "failed" })
          .eq("id", recipient.id);

        failCount++;

        // Still add delay after failures to avoid hammering the API
        await new Promise((resolve) => setTimeout(resolve, 550));
      }
    }

    // Update newsletter with final status and counts
    const { count: sentRecipientsCount, error: sentCountError } = await supabase
      .from("newsletter_recipients")
      .select("*", { count: "exact", head: true })
      .eq("newsletter_id", newsletterId)
      .eq("status", "sent");

    if (sentCountError) {
      console.warn(
        `Failed to compute sent recipients count for ${newsletterId}: ${sentCountError.message}`,
      );
    }

    const totalSent = sentRecipientsCount ?? successCount;
    const nowIso = new Date().toISOString();
    const finalStatus = failCount === 0 ? "sent" : "draft";

    await supabase
      .from("newsletters")
      .update({
        status: finalStatus,
        // Keep existing sent_at if it already exists. Otherwise set it when at least one recipient was sent.
        sent_at: totalSent > 0 ? (newsletter.sent_at ?? nowIso) : null,
        recipients_count: totalSent,
      })
      .eq("id", newsletterId);

    console.log(`Newsletter sent. Success: ${successCount}, Failed: ${failCount}`);

    const allOk = failCount === 0;
    return new Response(
      JSON.stringify(
        allOk
          ? { success: true, sent: successCount, failed: failCount }
          : {
              error:
                "Algunos correos no pudieron enviarse. Revisa el remitente (dominio verificado en Resend) y vuelve a intentar.",
              success: false,
              sent: successCount,
              failed: failCount,
            },
      ),
      {
        status: allOk ? 200 : 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      },
    );
  } catch (error: any) {
    console.error("Error sending newsletter:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
};

serve(handler);
