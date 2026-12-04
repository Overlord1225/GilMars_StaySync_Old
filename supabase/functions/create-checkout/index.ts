import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (status: number, body: Record<string, string>) =>
  Response.json(body, { status, headers: corsHeaders });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS")
    return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST")
    return reply(405, { error: "Method not allowed" });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const paymongoKey = Deno.env.get("PAYMONGO_SECRET_KEY");
  const siteUrl = Deno.env.get("SITE_URL");
  // Test mode only: a live key is refused.
  if (
    !url ||
    !serviceRoleKey ||
    !siteUrl ||
    !paymongoKey?.startsWith("sk_test_")
  )
    return reply(503, { error: "Online payment is not set up" });

  const token = request.headers
    .get("Authorization")
    ?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return reply(401, { error: "Authentication required" });
  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false },
  });
  const {
    data: { user },
  } = await admin.auth.getUser(token);
  if (!user) return reply(401, { error: "Authentication required" });

  const body = await request.json().catch(() => null);
  const { data: row } = await admin
    .from("reservations")
    .select(
      "id, unit_id, guest_id, source, status, check_in, check_out, stay_type, deposit_amount, paid_at",
    )
    .eq("id", String(body?.reservationId ?? ""))
    .maybeSingle();
  // The amount and dates come from the database, never from the browser.
  if (
    !row ||
    row.guest_id !== user.id ||
    row.source !== "staysync" ||
    row.status !== "pending" ||
    row.paid_at ||
    !row.deposit_amount
  )
    return reply(403, { error: "This request cannot be paid" });

  const { data: free, error: availabilityError } = await admin.rpc(
    "check_availability",
    {
      p_unit_id: row.unit_id,
      p_check_in: row.check_in,
      p_check_out: row.check_out,
      p_stay_type: row.stay_type,
    },
  );
  if (availabilityError)
    return reply(500, { error: "Availability check failed" });
  if (!free)
    return reply(409, { error: "Those dates are no longer available" });

  const amount = Math.round(Number(row.deposit_amount) * 100);
  const code = `GM-${row.id.slice(0, 8).toUpperCase()}`;
  const response = await fetch(
    "https://api.paymongo.com/v1/checkout_sessions",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${paymongoKey}:`)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        data: {
          attributes: {
            line_items: [
              { name: "Down payment", amount, currency: "PHP", quantity: 1 },
            ],
            payment_method_types: ["gcash", "card"],
            reference_number: code,
            description: `GilMars down payment ${code}`,
            success_url: `${siteUrl}/my-bookings?paid=${row.id}`,
            cancel_url: `${siteUrl}/my-bookings?payment=cancelled`,
          },
        },
      }),
    },
  );
  const session = await response.json().catch(() => null);
  const sessionId = session?.data?.id;
  const checkoutUrl = session?.data?.attributes?.checkout_url;
  if (!response.ok || !sessionId || !checkoutUrl) {
    console.error(
      "PayMongo checkout failed",
      response.status,
      session?.errors?.[0]?.code,
    );
    return reply(502, { error: "The payment page could not be opened" });
  }

  const { error } = await admin.from("payment_checkouts").insert({
    session_id: sessionId,
    reservation_id: row.id,
    amount_centavos: amount,
  });
  if (error) return reply(500, { error: "The payment could not be started" });
  return reply(200, { url: checkoutUrl });
});
