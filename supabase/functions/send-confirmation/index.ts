import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status, headers: corsHeaders });
}

type Data = {
  email: string;
  name: string;
  reference: string;
  room: string;
  stay_type: string;
  check_in: string;
  check_out: string;
  guests: number;
  paid: number;
  total: number;
};

const peso = (value: number) => `₱${value.toLocaleString("en-PH")}`;
const day = (value: string) =>
  new Intl.DateTimeFormat("en-PH", {
    dateStyle: "full",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));

// Hours and fees mirror src/lib/policies.ts.
function message(data: Data) {
  const dates =
    data.stay_type === "day_tour"
      ? [`Day tour: ${day(data.check_in)}, 8:00 AM to 5:00 PM`]
      : [
          `Check-in: ${day(data.check_in)}, 2:00 PM`,
          `Check-out: ${day(data.check_out)}, 12:00 noon`,
        ];
  return [
    `Hello ${data.name},`,
    "",
    "Your GilMars reservation is confirmed.",
    "",
    `Reference: ${data.reference}`,
    `Unit: ${data.room}`,
    ...dates,
    `Guests: ${data.guests}`,
    "",
    `Stay total: ${peso(data.total)}`,
    `Down payment received: ${peso(data.paid)}`,
    `Balance due on or before check-in: ${peso(data.total - data.paid)}`,
    "Security deposit collected at check-in: ₱500",
    "Cleaning fee, only if the unit is left dirty: ₱500",
    "",
    "GilMars",
    "gilmarsairbnb@gmail.com",
  ].join("\n");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS")
    return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST")
    return reply(405, { error: "Method not allowed" });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const gmailUser = Deno.env.get("GMAIL_USER");
  const gmailPassword = Deno.env.get("GMAIL_APP_PASSWORD");
  const token = request.headers
    .get("Authorization")
    ?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!url || !serviceRoleKey || !token)
    return reply(401, { error: "Authentication required" });

  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false },
  });
  const {
    data: { user },
  } = await admin.auth.getUser(token);
  if (!user) return reply(401, { error: "Authentication required" });
  const { data: actor } = await admin
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (!actor?.is_active || !["admin", "super_admin"].includes(actor.role))
    return reply(403, { error: "Admin access required" });

  if (!gmailUser || !gmailPassword)
    return reply(503, { error: "Email is not set up" });

  const input = await request.json().catch(() => null);
  const id = input?.reservationId;
  if (typeof id !== "string")
    return reply(400, { error: "Invalid request body" });

  const { data, error } = await admin.rpc("confirmation_email_data", {
    p_reservation_id: id,
  });
  if (error || !data)
    return reply(404, { error: "No confirmed guest reservation found" });
  const details = data as Data;

  // Claim first so two clicks cannot send two emails.
  const stale = new Date(Date.now() - 2 * 60_000).toISOString();
  await admin
    .from("reservation_emails")
    .delete()
    .eq("reservation_id", id)
    .is("sent_at", null)
    .lt("claimed_at", stale);
  const claim = await admin
    .from("reservation_emails")
    .insert({ reservation_id: id });
  if (claim.error)
    return reply(409, { error: "The email was already sent or is sending" });

  try {
    // Supabase blocks ports 25 and 587.
    await nodemailer
      .createTransport({
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        auth: { user: gmailUser, pass: gmailPassword },
      })
      .sendMail({
        from: { name: "GilMars", address: gmailUser },
        to: details.email,
        subject: `Reservation confirmed: ${details.reference}`,
        text: message(details),
      });
  } catch (cause) {
    console.error("send-confirmation failed", cause);
    await admin.from("reservation_emails").delete().eq("reservation_id", id);
    return reply(502, { error: "The email could not be sent" });
  }

  await admin
    .from("reservation_emails")
    .update({ sent_at: new Date().toISOString() })
    .eq("reservation_id", id);
  return reply(200, { sent: true });
});
