import { createClient } from "npm:@supabase/supabase-js@2";
import { parsePaidEvent, verifySignature } from "../_shared/paymongo.ts";

// Called by PayMongo, so there is no user token: the signature is the check.
Deno.serve(async (request) => {
  if (request.method !== "POST")
    return new Response("Method not allowed", { status: 405 });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const secret = Deno.env.get("PAYMONGO_WEBHOOK_SECRET");
  if (!url || !serviceRoleKey || !secret)
    return new Response("Not configured", { status: 503 });

  const raw = await request.text();
  const signature = request.headers.get("Paymongo-Signature") ?? "";
  const now = Math.floor(Date.now() / 1000);
  if (!(await verifySignature(signature, raw, secret, now)))
    return new Response("Bad signature", { status: 401 });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad body", { status: 400 });
  }
  const paid = parsePaidEvent(body);
  if (!paid) {
    console.log("Ignored a PayMongo event");
    return new Response("ignored");
  }

  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false },
  });
  const { data, error } = await admin.rpc("record_checkout_payment", {
    p_session_id: paid.sessionId,
    p_payment_id: paid.paymentId,
    p_amount_centavos: paid.amount,
    p_method: paid.method,
    p_paid_at: paid.paidAt,
  });
  // Retrying cannot fix an unknown session or a wrong amount.
  if (error?.code === "P0002" || error?.code === "22023") {
    console.error("Payment needs a manual check", error.code, paid.sessionId);
    return new Response("not recorded");
  }
  if (error) {
    // A non-2xx answer makes PayMongo retry.
    console.error("record_checkout_payment failed", error.code);
    return new Response("Not recorded", { status: 500 });
  }
  return new Response(String(data));
});
