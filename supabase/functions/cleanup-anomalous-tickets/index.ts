import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const supabase = createClient(supabaseUrl, supabaseServiceKey);

Deno.serve(async (req) => {
  try {
    // Get all anomalous tickets (epoch-based)
    const { data: anomalousTickets, error: selectError } = await supabase
      .from("tickets")
      .select("id, ticket_number, title, created_at")
      .like("ticket_number", "TCK-1%")
      .not("ticket_number", "like", "TCK-0%");

    if (selectError) {
      return new Response(
        JSON.stringify({ error: "Error fetching tickets", details: selectError }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    const count = anomalousTickets?.length || 0;

    if (count === 0) {
      return new Response(
        JSON.stringify({
          message: "No anomalous tickets found",
          lastTickets: await getLastTickets(),
        }),
        { headers: { "Content-Type": "application/json" } },
      );
    }

    // Get last valid ticket number before deletion
    const { data: lastValid } = await supabase
      .from("tickets")
      .select("ticket_number")
      .like("ticket_number", "TCK-0%")
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    // Delete anomalous tickets
    const idsToDelete = anomalousTickets.map((t) => t.id);
    const { error: deleteError } = await supabase.from("tickets").delete().in("id", idsToDelete);

    if (deleteError) {
      return new Response(
        JSON.stringify({ error: "Error deleting tickets", details: deleteError }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    // Verify next ticket number
    const { data: nextTicket } = await supabase
      .from("tickets")
      .select("ticket_number")
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    return new Response(
      JSON.stringify({
        message: `Successfully deleted ${count} anomalous tickets`,
        deletedTickets: anomalousTickets.map((t) => t.ticket_number),
        lastValidTicketNumber: lastValid?.ticket_number || "None",
        nextTicketWillBe: nextTicket?.ticket_number
          ? `TCK-${(parseInt(nextTicket.ticket_number.replace("TCK-", "")) + 1).toString().padStart(6, "0")}`
          : "TCK-000001",
      }),
      { headers: { "Content-Type": "application/json" } },
    );
  } catch (error) {
    return new Response(JSON.stringify({ error: "Unexpected error", details: error }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});

async function getLastTickets() {
  const { data } = await supabase
    .from("tickets")
    .select("ticket_number, created_at")
    .order("created_at", { ascending: false })
    .limit(5);
  return data;
}
